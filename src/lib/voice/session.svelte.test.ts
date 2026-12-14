import { afterEach, describe, expect, it, vi } from 'vitest';
import { mock } from '../../mocks/handlers';
import { dropVoiceClients } from '../../mocks/voice';
import { VoiceSession, type AudioFormat, type OpenMic } from './session.svelte';

type Played = { bytes: number; format: AudioFormat };

function fakes() {
	const played: Played[] = [];
	const player = {
		play: (pcm: Uint8Array, format: AudioFormat) => played.push({ bytes: pcm.length, format }),
		stop: vi.fn()
	};
	const micStopped = vi.fn();
	// The fake microphone sends two 100 ms chunks of silence at once.
	const openMic = vi.fn<OpenMic>((onChunk) => {
		onChunk(new Uint8Array(3200));
		onChunk(new Uint8Array(3200));
		return Promise.resolve({ stop: micStopped });
	});
	return { played, player, openMic, micStopped };
}

let session: VoiceSession | undefined;
const timers: ReturnType<typeof setInterval>[] = [];
afterEach(() => {
	session?.close();
	timers.splice(0).forEach(clearInterval);
});

function start(f = fakes(), onEnded = vi.fn()) {
	session = new VoiceSession({ player: f.player, openMic: f.openMic, onEnded, reconnectMs: 10 });
	session.connect();
	return { s: session, ...f, onEnded };
}

// The states the page goes through, without repeats.
function track(s: VoiceSession) {
	const seen: string[] = [];
	timers.push(
		setInterval(() => {
			if (seen.at(-1) !== s.state) seen.push(s.state);
		}, 1)
	);
	return seen;
}

describe('VoiceSession', () => {
	it('connects and says hello as a browser', async () => {
		const { s } = start();
		expect(s.state).toBe('connecting');
		await vi.waitFor(() => expect(s.state).toBe('idle'));
	});

	it('records, then shows and plays the answer', async () => {
		const { s, played, micStopped } = start();
		await vi.waitFor(() => expect(s.state).toBe('idle'));
		const seen = track(s);

		await s.startTalking();
		await vi.waitFor(() => expect(s.state).toBe('listening'));
		await s.stopTalking();
		await vi.waitFor(() => expect(seen).toContain('speaking'));
		await vi.waitFor(() => expect(s.state).toBe('idle'));

		expect(micStopped).toHaveBeenCalled();
		expect(s.answers).toHaveLength(1);
		expect(s.answers[0].text).toBe('Of course, Master. This is a mock answer from Alfred.');
		expect(played.length).toBeGreaterThan(0);
		expect(played[0].format).toEqual({ rate: 16000, width: 2, channels: 1 });
	});

	it('shows a missing model as an error and goes back to ready', async () => {
		mock.settings.models.fullModel = null;
		const { s } = start();
		await vi.waitFor(() => expect(s.state).toBe('idle'));
		await s.startTalking();
		await s.stopTalking();
		await vi.waitFor(() => expect(s.error?.code).toBe('not_configured'));
		expect(s.state).toBe('idle');
		expect(s.answers).toHaveLength(0);
	});

	it('stops Alfred at once when you talk while he speaks (barge-in)', async () => {
		const { s, player } = start();
		await vi.waitFor(() => expect(s.state).toBe('idle'));
		await s.startTalking();
		await s.stopTalking();
		await vi.waitFor(() => expect(s.state).toBe('speaking'));

		await s.startTalking();
		expect(player.stop).toHaveBeenCalled();
		await vi.waitFor(() => expect(s.state).toBe('listening'));
	});

	// Bug: releasing twice (e.g. pointer and key) sent audio-stop twice, so two answers interleaved.
	it('ends a recording only once when released twice', async () => {
		const { s, micStopped } = start();
		await vi.waitFor(() => expect(s.state).toBe('idle'));
		await s.startTalking();
		void s.stopTalking();
		void s.stopTalking();
		await vi.waitFor(() => expect(s.answers[0]?.text).toMatch(/Alfred\.$/));
		await vi.waitFor(() => expect(s.state).toBe('idle'));
		expect(s.answers.map((a) => a.text)).toEqual([
			'Of course, Master. This is a mock answer from Alfred.'
		]);
		expect(micStopped).toHaveBeenCalledTimes(1); // so audio-stop went out once
	});

	it('reports a blocked microphone and sends nothing', async () => {
		const f = fakes();
		f.openMic.mockRejectedValue(new Error('Microphone blocked.'));
		const { s } = start(f);
		await vi.waitFor(() => expect(s.state).toBe('idle'));
		await s.startTalking();
		expect(s.error).toEqual({ code: 'microphone', message: 'Microphone blocked.' });
		expect(s.state).toBe('idle');
	});

	it('reconnects after the connection drops', async () => {
		const { s, onEnded } = start();
		await vi.waitFor(() => expect(s.state).toBe('idle'));
		const seen = track(s);
		dropVoiceClients(4000);
		await vi.waitFor(() =>
			expect(seen.slice(seen.indexOf('connecting'))).toEqual(['connecting', 'idle'])
		);
		expect(onEnded).not.toHaveBeenCalled();
	});

	// The server closes with 1000 when the session ends (logout); the page then checks the login.
	it('does not reconnect after a clean close', async () => {
		const { s, onEnded } = start();
		await vi.waitFor(() => expect(s.state).toBe('idle'));
		dropVoiceClients(1000);
		await vi.waitFor(() => expect(onEnded).toHaveBeenCalled());
		expect(s.state).toBe('offline');
	});
});
