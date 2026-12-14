import { decodeEvent, encodeEvent } from './wyoming';

// Push-to-talk over the voice WebSocket (PROTOCOL.md 1.1, 4 and 5).

export type AudioFormat = { rate: number; width: number; channels: number };
export type VoiceState = 'connecting' | 'idle' | 'listening' | 'thinking' | 'speaking' | 'offline';
export type Answer = { text: string; at: number }; // at: ms since epoch, when it started

/** Plays Alfred's voice; stop() ends it at once (barge-in). */
export interface Player {
	play(pcm: Uint8Array, format: AudioFormat): void;
	stop(): void;
}
/** Starts the microphone; it calls onChunk with 16 kHz 16-bit mono PCM until stopped. */
export type OpenMic = (onChunk: (pcm: Uint8Array) => void) => Promise<{ stop(): Promise<void> }>;

export const MIC_FORMAT: AudioFormat = { rate: 16000, width: 2, channels: 1 };
const PROTOCOL = '0.1.0';
const MAX_RECONNECT_MS = 10_000;

type Options = {
	player: Player;
	openMic: OpenMic;
	/** Called after a clean close (1000): the session ended, e.g. logout. */
	onEnded?: () => void;
	/** First reconnect delay; doubles up to 10 s. */
	reconnectMs?: number;
	url?: string;
};

export class VoiceSession {
	state = $state<VoiceState>('connecting');
	answers = $state<Answer[]>([]);
	error = $state<{ code: string; message: string } | null>(null);

	#opts: Options;
	#ws: WebSocket | null = null;
	#closed = false;
	#retryMs: number;
	#retryTimer: ReturnType<typeof setTimeout> | undefined;
	#mic: { stop(): Promise<void> } | null = null;
	// Start and stop run one after the other, so a quick release, a second release or a press
	// during the permission prompt can never overlap (overlaps sent audio-stop twice).
	#queue: Promise<void> = Promise.resolve();
	#current: Answer | null = null; // the answer that is streaming in
	#ttsFormat: AudioFormat = MIC_FORMAT;

	constructor(opts: Options) {
		this.#opts = opts;
		this.#retryMs = opts.reconnectMs ?? 1000;
	}

	connect() {
		this.#closed = false;
		this.state = 'connecting';
		const url =
			this.#opts.url ??
			`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/v1/voice`;
		const ws = new WebSocket(url);
		ws.binaryType = 'arraybuffer';
		this.#ws = ws;
		ws.onopen = () =>
			this.#send('alfred-hello', {
				protocol: PROTOCOL,
				device: { type: 'browser', capabilities: ['audio-in', 'audio-out'] }
			});
		ws.onmessage = (m: MessageEvent<unknown>) => {
			// Browsers give an ArrayBuffer (binaryType); the test mock gives a Uint8Array.
			if (typeof m.data !== 'string' && !(m.data instanceof Blob))
				this.#onEvent(m.data as ArrayBuffer);
		};
		ws.onclose = (e: CloseEvent) => {
			if (this.#ws !== ws || this.#closed) return;
			this.#ws = null;
			void this.#enqueue(() => this.#stopMic());
			this.#opts.player.stop();
			if (e.code === 1000) {
				this.state = 'offline';
				this.#opts.onEnded?.();
				return;
			}
			this.state = 'connecting';
			this.#retryTimer = setTimeout(() => this.connect(), this.#retryMs);
			this.#retryMs = Math.min(this.#retryMs * 2, MAX_RECONNECT_MS);
		};
	}

	close() {
		this.#closed = true;
		clearTimeout(this.#retryTimer);
		void this.#enqueue(() => this.#stopMic());
		this.#opts.player.stop();
		this.#ws?.close(1000);
		this.#ws = null;
	}

	/** Starts a recording; while Alfred speaks it interrupts him (barge-in). */
	startTalking(): Promise<void> {
		if (!this.#ws || this.state === 'connecting' || this.state === 'offline') {
			return Promise.resolve();
		}
		this.error = null;
		this.#opts.player.stop(); // at once, not after the queue
		return this.#enqueue(async () => {
			if (this.#mic) return; // already recording (e.g. key repeat with a pointer)
			let mic: Awaited<ReturnType<OpenMic>> | undefined;
			try {
				mic = await this.#opts.openMic((pcm) => {
					if (this.#mic === mic) this.#send('audio-chunk', MIC_FORMAT, pcm);
				});
			} catch (err) {
				this.error = {
					code: 'microphone',
					message: err instanceof Error ? err.message : String(err)
				};
				return;
			}
			this.#send('audio-start', MIC_FORMAT);
			this.#mic = mic;
			this.#current = null;
		});
	}

	/** Ends the recording; the server then answers. Calling it again does nothing. */
	stopTalking(): Promise<void> {
		return this.#enqueue(async () => {
			if (!this.#mic) return;
			await this.#stopMic(); // flushes the last chunk first
			this.#send('audio-stop');
		});
	}

	#enqueue(step: () => Promise<void>): Promise<void> {
		const run = this.#queue.then(step);
		this.#queue = run.catch(() => {}); // one failed step must not block the next
		return run;
	}

	async #stopMic() {
		const mic = this.#mic;
		if (!mic) return;
		try {
			await mic.stop();
		} finally {
			this.#mic = null;
		}
	}

	#send(type: string, data?: object, payload?: Uint8Array) {
		if (this.#ws?.readyState === WebSocket.OPEN) this.#ws.send(encodeEvent(type, data, payload));
	}

	#onEvent(msg: ArrayBuffer | ArrayBufferView) {
		let ev;
		try {
			ev = decodeEvent(msg);
		} catch {
			return; // a broken event from the server is ignored
		}
		const d = ev.data;
		switch (ev.type) {
			case 'alfred-welcome':
				this.#retryMs = this.#opts.reconnectMs ?? 1000;
				this.state = 'idle';
				break;
			case 'alfred-state':
				if (typeof d.state === 'string') this.state = d.state as VoiceState;
				break;
			case 'alfred-text':
				if (typeof d.delta !== 'string') break;
				if (!this.#current) {
					this.answers.push({ text: '', at: Date.now() });
					this.#current = this.answers[this.answers.length - 1]; // the reactive proxy
				}
				this.#current.text += d.delta;
				break;
			case 'audio-start':
				this.#ttsFormat = audioFormat(d) ?? this.#ttsFormat;
				break;
			case 'audio-chunk':
				this.#opts.player.play(ev.payload, audioFormat(d) ?? this.#ttsFormat);
				break;
			case 'error':
				this.error = {
					code: typeof d.code === 'string' ? d.code : 'error',
					message: typeof d.message === 'string' ? d.message : 'Something went wrong.'
				};
				break;
			// Unknown events are ignored (PROTOCOL.md 2).
		}
	}
}

function audioFormat(d: Record<string, unknown>): AudioFormat | null {
	const { rate, width, channels } = d;
	return typeof rate === 'number' && typeof width === 'number' && typeof channels === 'number'
		? { rate, width, channels }
		: null;
}
