import { describe, expect, it } from 'vitest';
import { level, micError, pcmToFloat } from './audio';

const pcm = (...samples: number[]) => {
	const view = new DataView(new ArrayBuffer(samples.length * 2));
	samples.forEach((s, i) => view.setInt16(i * 2, s, true));
	return new Uint8Array(view.buffer);
};

describe('pcmToFloat', () => {
	it('turns 16-bit little-endian PCM into -1…1, one array per channel', () => {
		expect(pcmToFloat(pcm(0, 16384, -32768, 32767), 1)).toEqual([
			new Float32Array([0, 0.5, -1, 32767 / 32768])
		]);
		expect(pcmToFloat(pcm(1, 2, 3, 4), 2).map((c) => [...c].map((x) => x * 32768))).toEqual([
			[1, 3],
			[2, 4]
		]);
	});
});

describe('level', () => {
	it('is 0 for silence and near 1 for a full-scale signal', () => {
		expect(level(pcm(0, 0, 0))).toBe(0);
		expect(level(pcm(32767, -32768, 32767, -32768))).toBeGreaterThan(0.99);
		expect(level(new Uint8Array())).toBe(0);
	});
});

describe('micError', () => {
	it.each([
		['NotAllowedError', 'Microphone blocked. Allow microphone access in your browser.'],
		['NotFoundError', 'No microphone found. Connect one and try again.'],
		['NotReadableError', 'The microphone is busy or failed. Close other apps that use it.']
	])('%s', (name, text) => {
		expect(micError(new DOMException('x', name)).message).toBe(text);
	});

	it('keeps other messages', () => {
		expect(micError(new Error('odd')).message).toBe('odd');
	});
});
