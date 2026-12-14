import { fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { describe, expect, it, vi } from 'vitest';
import { mock } from '../../mocks/handlers';
import Page from './+page.svelte';

// jsdom has no audio: a microphone that sends one chunk of silence, a player that only counts.
const audio = vi.hoisted(() => ({ played: 0, micOpen: 0, micError: null as Error | null }));
vi.mock('#lib/voice/audio.ts', () => ({
	openMic: (onChunk: (pcm: Uint8Array) => void) => {
		if (audio.micError) return Promise.reject(audio.micError);
		audio.micOpen++;
		onChunk(new Uint8Array(3200));
		return Promise.resolve({ stop: () => Promise.resolve() });
	},
	PcmPlayer: class {
		resume = () => Promise.resolve();
		play = () => audio.played++;
		stop = () => {};
		close = () => {};
	}
}));

const button = () => screen.getByRole('button', { name: /hold to talk/i });
const status = () => screen.getByRole('status');

async function ready() {
	render(Page);
	await waitFor(() => expect(status()).toHaveTextContent('Ready'));
}

describe('Talk page', () => {
	it('connects and shows the empty state', async () => {
		await ready();
		expect(screen.getByRole('heading', { name: 'Talk' })).toBeInTheDocument();
		expect(screen.getByText('Ask Alfred something')).toBeInTheDocument();
	});

	it('records while the button is held and shows the answer', async () => {
		audio.played = 0;
		await ready();
		await fireEvent.pointerDown(button());
		await waitFor(() => expect(status()).toHaveTextContent('Listening'));
		await fireEvent.pointerUp(button());
		await waitFor(() => expect(status()).toHaveTextContent('Speaking'));
		await waitFor(() => expect(status()).toHaveTextContent('Ready'));

		const list = screen.getByRole('list', { name: 'Answers' });
		expect(
			within(list).getByText('Of course, Master. This is a mock answer from Alfred.')
		).toBeInTheDocument();
		expect(audio.played).toBeGreaterThan(0);
	});

	it('records while Space is held', async () => {
		await ready();
		await fireEvent.keyDown(window, { code: 'Space', key: ' ' });
		await waitFor(() => expect(status()).toHaveTextContent('Listening'));
		await fireEvent.keyUp(window, { code: 'Space', key: ' ' });
		await waitFor(() => expect(screen.getByRole('list', { name: 'Answers' })).toBeInTheDocument());
	});

	it('does not take Space while typing in a field', async () => {
		audio.micOpen = 0;
		await ready();
		const input = document.body.appendChild(document.createElement('input'));
		await fireEvent.keyDown(input, { code: 'Space', key: ' ' });
		expect(audio.micOpen).toBe(0);
		input.remove();
	});

	it('explains a missing model with a link to Settings', async () => {
		mock.settings.models.fullModel = null;
		await ready();
		await fireEvent.pointerDown(button());
		await waitFor(() => expect(status()).toHaveTextContent('Listening'));
		await fireEvent.pointerUp(button());
		const alert = await screen.findByRole('alert');
		expect(alert).toHaveTextContent('No full model set. Choose one in Settings.');
		expect(within(alert).getByRole('link', { name: 'Settings' })).toHaveAttribute(
			'href',
			'/settings'
		);
	});

	it('explains a blocked microphone', async () => {
		audio.micError = new Error('Microphone blocked. Allow microphone access in your browser.');
		await ready();
		await fireEvent.pointerDown(button());
		expect(await screen.findByRole('alert')).toHaveTextContent('Microphone blocked.');
		audio.micError = null;
	});
});
