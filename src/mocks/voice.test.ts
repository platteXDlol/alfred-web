import { describe, expect, it } from 'vitest';
import { decodeEvent, encodeEvent } from '../lib/voice/wyoming';

// Talks to the mocked voice socket directly, like a device would.
async function connect() {
	const ws = new WebSocket(`ws://${location.host}/api/v1/voice`);
	ws.binaryType = 'arraybuffer';
	const events: string[] = [];
	ws.onmessage = (m: MessageEvent<ArrayBuffer>) => {
		const ev = decodeEvent(m.data);
		events.push(ev.type === 'alfred-text' ? `text:${String(ev.data.delta)}` : ev.type);
	};
	await new Promise((r) => (ws.onopen = r));
	ws.send(encodeEvent('alfred-hello', { protocol: '0.1.0', device: { type: 'browser' } }));
	return { ws, events, send: (type: string, data?: object) => ws.send(encodeEvent(type, data)) };
}

describe('voice socket mock', () => {
	// Like alfred-server (devicelink session): audio-stop without a recording is ignored.
	it('answers a recording once, even when audio-stop comes twice', async () => {
		const { ws, events, send } = await connect();
		send('audio-start', { rate: 16000, width: 2, channels: 1 });
		send('audio-stop');
		send('audio-stop');
		await new Promise((r) => setTimeout(r, 300));
		ws.close();
		expect(events.filter((e) => e === 'text:Alfred.')).toHaveLength(1);
	});
});
