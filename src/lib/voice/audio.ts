// Browser audio for push-to-talk: microphone as 16 kHz 16-bit mono PCM, and gap-free playback
// of Alfred's PCM chunks. Adapted from whoming-slowcore web/src/audio-stream.ts.
import { MIC_FORMAT, type AudioFormat, type OpenMic, type Player } from './session.svelte';

// Converts the microphone's float samples to 16-bit PCM in 100 ms packets.
const captureProcessor = `
class Capture extends AudioWorkletProcessor {
	constructor() {
		super();
		this.samples = new Float32Array(Math.round(sampleRate / 10));
		this.used = 0;
		this.port.onmessage = ({ data }) => {
			if (data === 'stop') { this.flush(); this.stopped = true; this.port.postMessage('stopped'); }
		};
	}
	flush() {
		if (!this.used) return;
		const view = new DataView(new ArrayBuffer(this.used * 2));
		for (let i = 0; i < this.used; i++) {
			const s = Math.max(-1, Math.min(1, this.samples[i]));
			view.setInt16(i * 2, Math.round(s * (s < 0 ? 32768 : 32767)), true);
		}
		this.port.postMessage(view.buffer, [view.buffer]);
		this.used = 0;
	}
	process(inputs) {
		if (this.stopped) return false;
		for (const s of inputs[0]?.[0] ?? []) {
			this.samples[this.used++] = s;
			if (this.used === this.samples.length) this.flush();
		}
		return true;
	}
}
registerProcessor('alfred-capture', Capture);
`;

/** 16-bit little-endian PCM → one Float32Array (-1…1) per channel. */
export function pcmToFloat(pcm: Uint8Array, channels: number): Float32Array<ArrayBuffer>[] {
	const view = new DataView(pcm.buffer, pcm.byteOffset, pcm.byteLength);
	const frames = Math.floor(pcm.byteLength / 2 / channels);
	return Array.from({ length: channels }, (_, c) => {
		const out = new Float32Array(frames);
		for (let f = 0; f < frames; f++) out[f] = view.getInt16((f * channels + c) * 2, true) / 32768;
		return out;
	});
}

/** Loudness of 16-bit PCM from 0 (silence) to 1 (full scale), for the talk button's ring. */
export function level(pcm: Uint8Array): number {
	const n = Math.floor(pcm.byteLength / 2);
	if (!n) return 0;
	const view = new DataView(pcm.buffer, pcm.byteOffset, pcm.byteLength);
	let sum = 0;
	for (let i = 0; i < n; i++) sum += (view.getInt16(i * 2, true) / 32768) ** 2;
	return Math.min(1, Math.sqrt(sum / n));
}

/** A plain-language error for a failed getUserMedia. */
export function micError(err: unknown): Error {
	const name = err instanceof DOMException ? err.name : '';
	const text: Record<string, string> = {
		NotAllowedError: 'Microphone blocked. Allow microphone access in your browser.',
		NotFoundError: 'No microphone found. Connect one and try again.',
		NotReadableError: 'The microphone is busy or failed. Close other apps that use it.'
	};
	return new Error(text[name] ?? (err instanceof Error ? err.message : String(err)));
}

/** Plays PCM chunks back to back; created on a click so the browser allows sound. */
export class PcmPlayer implements Player {
	#ctx = new AudioContext();
	#sources = new Set<AudioBufferSourceNode>();
	#next = 0;

	resume() {
		return this.#ctx.resume();
	}

	play(pcm: Uint8Array, { rate, width, channels }: AudioFormat) {
		if (width !== 2 || channels < 1 || rate < 8000 || pcm.byteLength < 2 * channels) return;
		const data = pcmToFloat(pcm, channels);
		const buffer = this.#ctx.createBuffer(channels, data[0].length, rate);
		data.forEach((d, c) => buffer.copyToChannel(d, c));
		const source = this.#ctx.createBufferSource();
		source.buffer = buffer;
		source.connect(this.#ctx.destination);
		source.onended = () => this.#sources.delete(source);
		this.#sources.add(source);
		// A small lead keeps chunks that arrive late from clicking.
		const start = Math.max(this.#ctx.currentTime + 0.05, this.#next);
		source.start(start);
		this.#next = start + buffer.duration;
	}

	stop() {
		for (const s of this.#sources) s.stop();
		this.#sources.clear();
		this.#next = 0;
	}

	close() {
		this.stop();
		void this.#ctx.close();
	}
}

/** Opens the microphone; needs HTTPS or localhost. Rejects with a plain-language error. */
export const openMic: OpenMic = async (onChunk) => {
	if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
		throw new Error('The microphone needs HTTPS or localhost.');
	}
	const stream = await navigator.mediaDevices
		.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } })
		.catch((err: unknown) => {
			throw micError(err);
		});
	// The browser resamples the microphone to 16 kHz (owner decision W10).
	const ctx = new AudioContext({ sampleRate: MIC_FORMAT.rate });
	await ctx.resume(); // a context may start suspended; the press on the talk button allows it
	const url = URL.createObjectURL(new Blob([captureProcessor], { type: 'text/javascript' }));
	try {
		await ctx.audioWorklet.addModule(url);
	} finally {
		URL.revokeObjectURL(url);
	}
	const source = ctx.createMediaStreamSource(stream);
	const node = new AudioWorkletNode(ctx, 'alfred-capture', { channelCount: 1 });
	let stopped: (() => void) | undefined;
	node.port.onmessage = ({ data }: MessageEvent<unknown>) => {
		if (data === 'stopped') stopped?.();
		else if (data instanceof ArrayBuffer) onChunk(new Uint8Array(data));
	};
	// Silent (the worklet writes no output). Chrome runs it without this; kept like slowcore for
	// browsers that only process nodes connected to the output. Untested outside Chrome.
	source.connect(node).connect(ctx.destination);
	return {
		async stop() {
			// Wait for the last packet (at most 1 s), then release the microphone.
			await new Promise<void>((resolve) => {
				stopped = resolve;
				setTimeout(resolve, 1000);
				node.port.postMessage('stop');
			});
			source.disconnect();
			node.disconnect();
			stream.getTracks().forEach((t) => t.stop());
			await ctx.close();
		}
	};
};
