import { fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { http, mock } from '../../mocks/handlers';
import { server } from '../../mocks/node';
import Page from './+page.svelte';

const section = async (name: string) => within(await screen.findByRole('region', { name }));
const type = (el: HTMLElement, value: string) => fireEvent.input(el, { target: { value } });

describe('settings page', () => {
	it('shows an error with retry when the settings cannot be loaded', async () => {
		server.use(http.get('/settings', () => HttpResponse.error()));
		render(Page);
		expect(await screen.findByRole('alert')).toHaveTextContent('Could not load settings');
		server.resetHandlers();
		await fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
		expect(await screen.findByRole('region', { name: 'Assistant' })).toBeInTheDocument();
	});
});

const group = async (name: string) => within(await screen.findByRole('group', { name }));
const choose = (el: HTMLElement, value: string) => fireEvent.change(el, { target: { value } });

describe('models', () => {
	it('shows the saved choices with the models each provider offers', async () => {
		render(Page);
		const fast = await group('Fast model');
		expect(fast.getByLabelText('Provider')).toHaveValue('prov_ollama');
		expect(fast.getByLabelText('Provider')).toHaveAccessibleDescription(/short commands/);
		await waitFor(() => expect(fast.getByLabelText('Model')).toHaveValue('llama3.2:3b'));
		expect(fast.getByRole('option', { name: 'qwen2.5:14b' })).toBeInTheDocument();
		const tts = await group('Text to speech');
		await waitFor(() => expect(tts.getByLabelText('Voice')).toHaveValue('bm_george'));
		expect(tts.getByRole('option', { name: 'af_heart' })).toBeInTheDocument();
	});

	it('loads the models of another provider and saves the choice', async () => {
		render(Page);
		const full = await group('Full model');
		await choose(full.getByLabelText('Provider'), 'prov_ollama');
		const model = await full.findByRole('option', { name: 'qwen2.5:14b' });
		expect(full.getByLabelText('Model')).toHaveValue('');
		await choose(full.getByLabelText('Model'), model.getAttribute('value')!);
		await fireEvent.click(screen.getByRole('button', { name: 'Save Models' }));
		await waitFor(() =>
			expect(mock.settings.models.fullModel).toEqual({
				providerId: 'prov_ollama',
				model: 'qwen2.5:14b'
			})
		);
	});

	it('turns a model off', async () => {
		render(Page);
		const full = await group('Full model');
		await choose(full.getByLabelText('Provider'), '');
		expect(full.queryByLabelText('Model')).not.toBeInTheDocument();
		await fireEvent.click(screen.getByRole('button', { name: 'Save Models' }));
		await waitFor(() => expect(mock.settings.models.fullModel).toBeNull());
	});

	it('asks for a model before saving', async () => {
		render(Page);
		const full = await group('Full model');
		await choose(full.getByLabelText('Provider'), 'prov_ollama');
		await fireEvent.click(screen.getByRole('button', { name: 'Save Models' }));
		expect(full.getByText('Choose a model.')).toBeInTheDocument();
		expect(await full.findByLabelText('Model')).toHaveAccessibleDescription(/Choose a model/);
		expect(mock.settings.models.fullModel?.providerId).toBe('prov_anthropic');
	});

	it('lets you type the model when the provider cannot list them', async () => {
		render(Page);
		const stt = await group('Speech to text');
		await choose(stt.getByLabelText('Provider'), 'prov_gpu');
		const model = await stt.findByRole('textbox', { name: 'Model' });
		expect(model).toHaveAccessibleDescription(/Cannot reach the provider.*Type the model name/);
		await type(model, 'whisper-large');
		await fireEvent.click(screen.getByRole('button', { name: 'Save Models' }));
		await waitFor(() =>
			expect(mock.settings.models.speechToText).toEqual({
				providerId: 'prov_gpu',
				model: 'whisper-large'
			})
		);
	});
});

describe('assistant', () => {
	it('shows the saved name and form of address with help texts', async () => {
		render(Page);
		const s = await section('Assistant');
		expect(s.getByLabelText('Name')).toHaveValue('Alfred');
		expect(s.getByLabelText('Name')).toHaveAccessibleDescription(/what you call/i);
		expect(s.getByLabelText('Form of address')).toHaveValue('Master');
		expect(s.getByLabelText('Form of address')).toHaveAccessibleDescription(/how .* calls you/i);
	});

	it('saves only after a change and says so', async () => {
		render(Page);
		const s = await section('Assistant');
		const save = s.getByRole('button', { name: 'Save Assistant' });
		expect(save).toBeDisabled();
		await type(s.getByLabelText('Form of address'), 'Sir');
		expect(save).toBeEnabled();
		await fireEvent.click(save);
		expect(await s.findByText('Saved')).toBeInTheDocument();
		expect(mock.settings.formOfAddress).toBe('Sir');
		expect(save).toBeDisabled();
	});

	it('shows server errors at the field', async () => {
		render(Page);
		const s = await section('Assistant');
		await type(s.getByLabelText('Name'), ' ');
		await fireEvent.click(s.getByRole('button', { name: 'Save Assistant' }));
		await waitFor(() =>
			expect(s.getByLabelText('Name')).toHaveAccessibleDescription(/1 to 40 characters/)
		);
	});

	it('says so when the server is not reachable', async () => {
		server.use(http.patch('/settings', () => HttpResponse.error()));
		render(Page);
		const s = await section('Assistant');
		await type(s.getByLabelText('Name'), 'Jarvis');
		await fireEvent.click(s.getByRole('button', { name: 'Save Assistant' }));
		expect(await s.findByRole('alert')).toHaveTextContent('Server not reachable');
	});
});
