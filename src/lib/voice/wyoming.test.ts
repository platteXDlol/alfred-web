import { describe, expect, it } from 'vitest';
import { decodeEvent, encodeEvent } from './wyoming';

const bytes = (s: string) => new TextEncoder().encode(s);
const join = (...parts: Uint8Array[]) => {
	const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
	let i = 0;
	for (const p of parts) out.set(p, (i += p.length) - p.length);
	return out;
};

describe('Wyoming events (PROTOCOL.md 2)', () => {
	it('encodes a header line and the payload in one message', () => {
		const msg = encodeEvent('audio-chunk', { rate: 16000 }, new Uint8Array([1, 2, 3, 4]));
		const text = new TextDecoder().decode(msg);
		const header: unknown = JSON.parse(text.slice(0, text.indexOf('\n')));
		expect(header).toEqual({ type: 'audio-chunk', data: { rate: 16000 }, payload_length: 4 });
		expect([...msg.slice(-4)]).toEqual([1, 2, 3, 4]);
	});

	it('leaves out data and payload_length when there are none', () => {
		expect(new TextDecoder().decode(encodeEvent('audio-stop'))).toBe('{"type":"audio-stop"}\n');
	});

	it('decodes what it encodes', () => {
		const ev = decodeEvent(encodeEvent('audio-chunk', { rate: 22050 }, new Uint8Array([9, 8])));
		expect(ev.type).toBe('audio-chunk');
		expect(ev.data).toEqual({ rate: 22050 });
		expect([...ev.payload]).toEqual([9, 8]);
	});

	it('merges extra data after the header over data', () => {
		const msg = join(
			bytes('{"type":"alfred-text","data":{"delta":"a","x":1},"data_length":13}\n'),
			bytes('{"delta":"b"}')
		);
		expect(decodeEvent(msg.buffer).data).toEqual({ delta: 'b', x: 1 });
	});

	it.each([
		['no newline', bytes('{"type":"x"}')],
		['no type', bytes('{"data":{}}\n')],
		['payload shorter than announced', bytes('{"type":"x","payload_length":5}\nab')]
	])('rejects a broken event: %s', (_, msg) => {
		expect(() => decodeEvent(msg)).toThrow();
	});
});
