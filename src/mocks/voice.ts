import { ws } from 'msw';
import { decodeEvent, encodeEvent } from '../lib/voice/wyoming';
import { mock } from './handlers';

// Mock of the voice WebSocket (PROTOCOL.md 1.1 and 5). Behaviour mirrors alfred-server
// (internal/devicelink, internal/turn): a short answer streamed as text, then a tone as speech.
const voice = ws.link(/\/api\/v1\/voice$/);
const clients = new Set<{ close(code?: number, reason?: string): void }>();

// Pause between turn steps: short in tests, longer in pnpm dev so each state can be seen.
const STEP_MS = import.meta.env.MODE === 'test' ? 20 : 400;
const TTS = { rate: 16000, width: 2, channels: 1 };

/** Closes every open voice socket: 1000 like a logout, other codes like a dropped network. */
export function dropVoiceClients(code: number) {
	for (const c of clients) c.close(code);
	clients.clear();
}

// 0.6 s of a quiet 440 Hz tone in 100 ms chunks, as 16-bit little-endian PCM.
function tone(): Uint8Array[] {
	const chunk = TTS.rate / 10;
	return Array.from({ length: 6 }, (_, c) => {
		const pcm = new DataView(new ArrayBuffer(chunk * 2));
		for (let i = 0; i < chunk; i++) {
			const t = (c * chunk + i) / TTS.rate;
			pcm.setInt16(i * 2, Math.round(Math.sin(2 * Math.PI * 440 * t) * 3000), true);
		}
		return new Uint8Array(pcm.buffer);
	});
}

export const voiceHandler = voice.addEventListener('connection', ({ client }) => {
	clients.add(client);
	const send = (type: string, data?: object, payload?: Uint8Array) =>
		client.send(encodeEvent(type, data, payload));
	const state = (s: string) => send('alfred-state', { state: s });
	let timers: ReturnType<typeof setTimeout>[] = [];
	let speaking = false;
	let recording = false;
	const later = (steps: number, fn: () => void) => timers.push(setTimeout(fn, steps * STEP_MS));

	function answer() {
		const { assistantName, formOfAddress, models } = mock.settings;
		state('thinking');
		if (!models.fullModel) {
			later(1, () => {
				send('error', {
					code: 'not_configured',
					message: 'No full model set. Choose one in Settings.'
				});
				state('idle');
			});
			return;
		}
		const text = `Of course, ${formOfAddress || 'sir'}. This is a mock answer from ${assistantName}.`;
		const words = text.split(/(?<= )/);
		words.forEach((w, i) => later(1 + i * 0.25, () => send('alfred-text', { delta: w })));
		later(2, () => {
			speaking = true;
			state('speaking');
			send('audio-start', TTS);
		});
		tone().forEach((pcm, i) => later(2 + i * 0.25, () => send('audio-chunk', TTS, pcm)));
		later(4, () => {
			speaking = false;
			send('audio-stop');
			state('idle');
		});
	}

	client.addEventListener('message', (event) => {
		if (typeof event.data === 'string' || event.data instanceof Blob) return;
		const ev = decodeEvent(event.data);
		switch (ev.type) {
			case 'alfred-hello':
				send('alfred-welcome', {
					deviceId: 'brw_mock',
					protocol: '0.1.0',
					assistantName: mock.settings.assistantName
				});
				break;
			case 'audio-start':
				// Barge-in: a new recording stops the running answer.
				timers.forEach(clearTimeout);
				timers = [];
				if (speaking) send('audio-stop');
				speaking = false;
				recording = true;
				state('listening');
				break;
			case 'audio-stop':
				if (!recording) break; // like alfred-server: nothing is being recorded
				recording = false;
				answer();
				break;
		}
	});
	client.addEventListener('close', () => {
		timers.forEach(clearTimeout);
		clients.delete(client);
	});
});
