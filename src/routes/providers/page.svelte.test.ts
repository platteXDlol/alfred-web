import { fireEvent, render, screen, within } from '@testing-library/svelte';
import { HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { http, resetMock } from '../../mocks/handlers';
import { server } from '../../mocks/node';
import Page from './+page.svelte';

const row = async (name: string) =>
	(await screen.findByText(name, { selector: '.name' })).closest('tr')!;

describe('providers page', () => {
	it('lists each provider with kind, address, key state and test state', async () => {
		render(Page);
		const ollama = within(await row('Ollama (local)'));
		expect(ollama.getByText('OpenAI-compatible')).toBeInTheDocument();
		expect(ollama.getByText('http://ollama:11434/v1')).toBeInTheDocument();
		expect(ollama.getByText('None')).toBeInTheDocument();
		expect(ollama.getByText('Not tested yet')).toBeInTheDocument();
		const anthropic = within(await row('Anthropic'));
		expect(anthropic.getByText('Anthropic-compatible')).toBeInTheDocument();
		expect(anthropic.getByText('Saved')).toBeInTheDocument();
	});

	it('tests a provider and shows what it found', async () => {
		render(Page);
		const ollama = within(await row('Ollama (local)'));
		await fireEvent.click(ollama.getByRole('button', { name: 'Test Ollama (local)' }));
		expect(ollama.getByText('Testing…')).toBeInTheDocument();
		expect(await ollama.findByText('Connected · 3 models, 0 voices')).toBeInTheDocument();

		const show = ollama.getByRole('button', { name: 'Models of Ollama (local)' });
		expect(show).toHaveAttribute('aria-expanded', 'false');
		await fireEvent.click(show);
		expect(show).toHaveAttribute('aria-expanded', 'true');
		const details = document.getElementById(show.getAttribute('aria-controls')!)!;
		expect(within(details).getByText('qwen2.5:14b')).toBeInTheDocument();
		expect(within(details).getByText('No voices found.')).toBeInTheDocument();
	});

	it('lists the voices a provider offers', async () => {
		render(Page);
		const speaches = within(await row('Speaches (local voice)'));
		await fireEvent.click(speaches.getByRole('button', { name: 'Test Speaches (local voice)' }));
		await fireEvent.click(
			await speaches.findByRole('button', { name: 'Models of Speaches (local voice)' })
		);
		expect(screen.getByText('bm_george')).toBeInTheDocument();
	});

	it('shows why a test failed', async () => {
		render(Page);
		const gpu = within(await row('GPU box'));
		await fireEvent.click(gpu.getByRole('button', { name: 'Test GPU box' }));
		expect(await gpu.findByText(/Cannot reach the provider/)).toBeInTheDocument();
		expect(gpu.queryByRole('button', { name: /Models of/ })).not.toBeInTheDocument();
	});

	it('says so when the test request itself fails', async () => {
		server.use(http.post('/providers/{id}/test', () => HttpResponse.error()));
		render(Page);
		const ollama = within(await row('Ollama (local)'));
		await fireEvent.click(ollama.getByRole('button', { name: 'Test Ollama (local)' }));
		expect(await ollama.findByText('Test failed: server not reachable.')).toBeInTheDocument();
	});

	it('shows loading first', () => {
		render(Page);
		expect(screen.getByRole('status')).toHaveTextContent('Loading');
	});

	it('shows an empty state with an add button when there are no providers', async () => {
		resetMock({ providers: [] });
		render(Page);
		expect(await screen.findByRole('heading', { name: 'No providers yet' })).toBeInTheDocument();
		expect(screen.queryByRole('table')).not.toBeInTheDocument();
		expect(screen.getAllByRole('button', { name: 'Add provider' }).length).toBeGreaterThan(0);
	});

	it('shows an error with retry when loading fails', async () => {
		server.use(http.get('/providers', () => HttpResponse.error()));
		render(Page);
		expect(await screen.findByRole('alert')).toHaveTextContent('Could not load providers');
		server.resetHandlers();
		await fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
		expect(await row('Ollama (local)')).toBeInTheDocument();
	});
});
