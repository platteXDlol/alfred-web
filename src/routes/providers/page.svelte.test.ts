import { fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { http, mock, resetMock } from '../../mocks/handlers';
import { server } from '../../mocks/node';
import Page from './+page.svelte';

async function openAdd() {
	await fireEvent.click(await screen.findByRole('button', { name: 'Add provider' }));
	return within(screen.getByRole('dialog', { name: 'Add provider' }));
}

// Only one dialog is open at a time, so labels are unique on the page.
async function fill(fields: Record<string, string>) {
	for (const [label, value] of Object.entries(fields)) {
		const el = screen.getByLabelText(label);
		await (el.tagName === 'SELECT'
			? fireEvent.change(el, { target: { value } })
			: fireEvent.input(el, { target: { value } }));
	}
}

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

	it('adds a provider and never shows the key again', async () => {
		render(Page);
		const dialog = await openAdd();
		await fill({
			Name: 'Kitchen GPU',
			Kind: 'anthropic-compatible',
			'Base URL': 'https://llm.example.com/',
			'API key (optional)': 'sk-secret'
		});
		await fireEvent.click(dialog.getByRole('button', { name: 'Save provider' }));

		const added = within(await row('Kitchen GPU'));
		expect(added.getByText('Anthropic-compatible')).toBeInTheDocument();
		expect(added.getByText('https://llm.example.com')).toBeInTheDocument();
		expect(added.getByText('Saved')).toBeInTheDocument();
		expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
		expect(document.body.innerHTML).not.toContain('sk-secret');
		expect(mock.providers.at(-1)).toMatchObject({ name: 'Kitchen GPU', hasApiKey: true });
	});

	it('explains the fields and shows server errors at the right field', async () => {
		render(Page);
		const dialog = await openAdd();
		expect(dialog.getByLabelText('Name')).toHaveFocus();
		expect(dialog.getByLabelText('Kind')).toHaveAccessibleDescription(/OpenAI format/);
		expect(dialog.getByLabelText('API key (optional)')).toHaveAccessibleDescription(
			/never shown again/
		);
		await fill({ Name: 'Box', 'Base URL': 'localhost:8000' });
		await fireEvent.click(dialog.getByRole('button', { name: 'Save provider' }));
		expect(await dialog.findByText('Must start with http:// or https://.')).toBeInTheDocument();
		expect(dialog.getByLabelText('Base URL')).toHaveAccessibleDescription(/Must start with http/);
		expect(dialog.getByLabelText('Base URL')).toHaveValue('localhost:8000');
		expect(mock.providers.some((p) => p.name === 'Box')).toBe(false);
	});

	it('adds the first provider from the empty state', async () => {
		resetMock({ providers: [] });
		render(Page);
		const dialog = await openAdd();
		await fill({ Name: 'Ollama', 'Base URL': 'http://ollama:11434/v1' });
		await fireEvent.click(dialog.getByRole('button', { name: 'Save provider' }));
		expect(await row('Ollama')).toBeInTheDocument();
		expect(screen.queryByText('No providers yet')).not.toBeInTheDocument();
	});

	it('closes without saving on cancel', async () => {
		render(Page);
		const before = mock.providers.length;
		const dialog = await openAdd();
		await fill({ Name: 'Nope', 'Base URL': 'http://nope' });
		await fireEvent.click(dialog.getByRole('button', { name: 'Cancel' }));
		expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
		expect(mock.providers.length).toBe(before);
	});

	it('keeps the form when the server cannot be reached', async () => {
		server.use(http.post('/providers', () => HttpResponse.error()));
		render(Page);
		const dialog = await openAdd();
		await fill({ Name: 'Box', 'Base URL': 'http://box' });
		await fireEvent.click(dialog.getByRole('button', { name: 'Save provider' }));
		expect(await dialog.findByRole('alert')).toHaveTextContent('Server not reachable');
		expect(dialog.getByLabelText('Name')).toHaveValue('Box');
	});

	it('edits name and address, keeps the stored key and shows kind read-only', async () => {
		render(Page);
		const anthropic = within(await row('Anthropic'));
		await fireEvent.click(anthropic.getByRole('button', { name: 'Edit Anthropic' }));
		const dialog = within(screen.getByRole('dialog', { name: 'Edit provider' }));
		expect(dialog.getByLabelText('Name')).toHaveValue('Anthropic');
		expect(dialog.getByLabelText('Base URL')).toHaveValue('https://api.anthropic.com');
		expect(dialog.queryByRole('combobox')).not.toBeInTheDocument();
		expect(dialog.getByText('Anthropic-compatible')).toBeInTheDocument();
		expect(dialog.getByLabelText('New API key')).toHaveAccessibleDescription(
			/Leave empty to keep the stored key/
		);

		await fill({ Name: 'Claude', 'Base URL': 'https://proxy.example.com' });
		await fireEvent.click(dialog.getByRole('button', { name: 'Save provider' }));
		const edited = within(await row('Claude'));
		expect(edited.getByText('https://proxy.example.com')).toBeInTheDocument();
		expect(edited.getByText('Saved')).toBeInTheDocument();
		expect(mock.providers.find((p) => p.id === 'prov_anthropic')?.hasApiKey).toBe(true);
	});

	it('removes the stored key only on save', async () => {
		render(Page);
		const anthropic = within(await row('Anthropic'));
		await fireEvent.click(anthropic.getByRole('button', { name: 'Edit Anthropic' }));
		const dialog = within(screen.getByRole('dialog', { name: 'Edit provider' }));
		await fireEvent.click(dialog.getByRole('checkbox', { name: 'Remove the stored key' }));
		expect(dialog.getByLabelText('New API key')).toBeDisabled();
		expect(mock.providers.find((p) => p.id === 'prov_anthropic')?.hasApiKey).toBe(true);
		await fireEvent.click(dialog.getByRole('button', { name: 'Save provider' }));
		expect(await anthropic.findByText('None')).toBeInTheDocument();
		expect(mock.providers.find((p) => p.id === 'prov_anthropic')?.hasApiKey).toBe(false);
	});

	it('adds a key to a provider without one and resets its test result', async () => {
		render(Page);
		const ollama = within(await row('Ollama (local)'));
		await fireEvent.click(ollama.getByRole('button', { name: 'Test Ollama (local)' }));
		await ollama.findByText(/Connected/);
		await fireEvent.click(ollama.getByRole('button', { name: 'Edit Ollama (local)' }));
		const dialog = within(screen.getByRole('dialog', { name: 'Edit provider' }));
		expect(dialog.queryByRole('checkbox')).not.toBeInTheDocument();
		await fill({ 'API key (optional)': 'sk-new' });
		await fireEvent.click(dialog.getByRole('button', { name: 'Save provider' }));
		expect(await ollama.findByText('Saved')).toBeInTheDocument();
		expect(ollama.getByText('Not tested yet')).toBeInTheDocument();
	});

	it('removes a provider after a confirmation that names it', async () => {
		render(Page);
		const ollama = within(await row('Ollama (local)'));
		await fireEvent.click(ollama.getByRole('button', { name: 'Edit Ollama (local)' }));
		const dialog = within(screen.getByRole('dialog', { name: 'Edit provider' }));
		await fireEvent.click(dialog.getByRole('button', { name: 'Remove provider' }));
		expect(dialog.getByText(/Remove Ollama \(local\)\?/)).toBeInTheDocument();
		expect(dialog.getByRole('button', { name: 'Back' })).toHaveFocus();
		expect(mock.providers.some((p) => p.id === 'prov_ollama')).toBe(true);

		await fireEvent.click(dialog.getByRole('button', { name: 'Remove' }));
		await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
		expect(screen.queryByText('Ollama (local)', { selector: '.name' })).not.toBeInTheDocument();
		expect(mock.providers.some((p) => p.id === 'prov_ollama')).toBe(false);
	});

	it('goes back to the form without removing', async () => {
		render(Page);
		const ollama = within(await row('Ollama (local)'));
		await fireEvent.click(ollama.getByRole('button', { name: 'Edit Ollama (local)' }));
		const dialog = within(screen.getByRole('dialog', { name: 'Edit provider' }));
		await fireEvent.click(dialog.getByRole('button', { name: 'Remove provider' }));
		await fireEvent.click(dialog.getByRole('button', { name: 'Back' }));
		expect(dialog.getByLabelText('Name')).toHaveValue('Ollama (local)');
		expect(mock.providers.some((p) => p.id === 'prov_ollama')).toBe(true);
	});

	it('explains why a provider that is still in use cannot be removed', async () => {
		const message = 'Ollama (local) is still used for the fast model. Pick another model first.';
		server.use(
			http.delete('/providers/{id}', ({ response }) =>
				response(409).json({ code: 'provider_in_use', message })
			)
		);
		render(Page);
		const ollama = within(await row('Ollama (local)'));
		await fireEvent.click(ollama.getByRole('button', { name: 'Edit Ollama (local)' }));
		const dialog = within(screen.getByRole('dialog', { name: 'Edit provider' }));
		await fireEvent.click(dialog.getByRole('button', { name: 'Remove provider' }));
		await fireEvent.click(dialog.getByRole('button', { name: 'Remove' }));
		expect(await dialog.findByRole('alert')).toHaveTextContent(message);
		expect(await row('Ollama (local)')).toBeInTheDocument();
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
