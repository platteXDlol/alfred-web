import { fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { http, mock } from '../../mocks/handlers';
import { server } from '../../mocks/node';
import Page from './+page.svelte';

vi.mock('$app/navigation', () => ({
	replaceState: (url: string) => history.replaceState(null, '', url)
}));

// Hidden tab panels are not in the accessibility tree, so open the tab first.
const section = async (name: string) => {
	await fireEvent.click(await screen.findByRole('tab', { name }));
	return within(screen.getByRole('tabpanel', { name }));
};
const type = (el: HTMLElement, value: string) => fireEvent.input(el, { target: { value } });

describe('tabs', () => {
	afterEach(() => history.replaceState(null, '', '/'));

	it('shows one section at a time', async () => {
		render(Page);
		const tabs = await screen.findAllByRole('tab');
		expect(tabs.map((t) => t.textContent?.trim())).toEqual([
			'Assistant',
			'Memory & conversation',
			'Models',
			'Home Assistant',
			'Web search'
		]);
		expect(tabs[0]).toHaveAttribute('aria-selected', 'true');
		expect(screen.getByRole('tabpanel', { name: 'Assistant' })).toBeInTheDocument();
		expect(screen.queryByRole('tabpanel', { name: 'Models' })).not.toBeInTheDocument();
		await fireEvent.click(tabs[2]);
		expect(tabs[2]).toHaveAttribute('aria-selected', 'true');
		expect(screen.getByRole('tabpanel', { name: 'Models' })).toBeInTheDocument();
		expect(screen.queryByRole('tabpanel', { name: 'Assistant' })).not.toBeInTheDocument();
	});

	it('moves between tabs with the arrow keys, Home and End', async () => {
		render(Page);
		const tabs = await screen.findAllByRole('tab');
		expect(tabs.map((t) => t.tabIndex)).toEqual([0, -1, -1, -1, -1]);
		tabs[0].focus();
		await fireEvent.keyDown(tabs[0], { key: 'ArrowRight' });
		expect(tabs[1]).toHaveFocus();
		expect(tabs[1]).toHaveAttribute('aria-selected', 'true');
		await fireEvent.keyDown(tabs[1], { key: 'End' });
		expect(tabs[4]).toHaveFocus();
		await fireEvent.keyDown(tabs[4], { key: 'ArrowRight' });
		expect(tabs[0]).toHaveFocus();
		await fireEvent.keyDown(tabs[0], { key: 'ArrowLeft' });
		expect(tabs[4]).toHaveFocus();
		await fireEvent.keyDown(tabs[4], { key: 'Home' });
		expect(tabs[0]).toHaveFocus();
	});

	it('keeps unsaved changes when switching tabs', async () => {
		render(Page);
		const s = await section('Assistant');
		await type(s.getByLabelText('Name'), 'Jarvis');
		await section('Models');
		expect((await section('Assistant')).getByLabelText('Name')).toHaveValue('Jarvis');
	});

	it('remembers the open tab in the address', async () => {
		history.replaceState(null, '', '#web-search');
		render(Page);
		expect(await screen.findByRole('tab', { name: 'Web search' })).toHaveAttribute(
			'aria-selected',
			'true'
		);
		await section('Home Assistant');
		expect(location.hash).toBe('#home-assistant');
	});
});

describe('settings page', () => {
	it('shows an error with retry when the settings cannot be loaded', async () => {
		server.use(http.get('/settings', () => HttpResponse.error()));
		render(Page);
		expect(await screen.findByRole('alert')).toHaveTextContent('Could not load settings');
		server.resetHandlers();
		await fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
		expect(await screen.findByRole('tabpanel', { name: 'Assistant' })).toBeInTheDocument();
	});
});

const group = async (name: string) =>
	within((await section('Models')).getByRole('group', { name }));
const choose = (el: HTMLElement, value: string) => fireEvent.change(el, { target: { value } });

describe('models', () => {
	it('shows the saved choices with the models each provider offers', async () => {
		render(Page);
		const fast = await group('Fast model');
		expect(fast.getByLabelText('Provider')).toHaveValue('prov_ollama');
		expect(screen.getByRole('group', { name: 'Fast model' })).toHaveAccessibleDescription(
			/short commands/
		);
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
		expect(model).toHaveAccessibleDescription(
			/Cannot reach the provider.*no such host\. Type the model name/
		);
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

describe('fast model answers', () => {
	it('shows the saved choice and saves a change with the models', async () => {
		render(Page);
		const s = await section('Models');
		const box = s.getByRole('checkbox', { name: /Fast model may answer small talk itself/ });
		expect(box).toBeChecked();
		expect(box).toHaveAccessibleDescription(/first sentence of a conversation.*full model/);
		await fireEvent.click(box);
		await fireEvent.click(screen.getByRole('button', { name: 'Save Models' }));
		await waitFor(() => expect(mock.settings.models.fastModelAnswers).toBe(false));
		expect(mock.settings.models.fastModel?.model).toBe('llama3.2:3b');
	});
});

describe('full model thinking', () => {
	it('shows the saved choice and saves a change with the models', async () => {
		render(Page);
		const s = await section('Models');
		const box = s.getByRole('checkbox', { name: /Full model also thinks about tool results/ });
		expect(box).not.toBeChecked();
		expect(box).toHaveAccessibleDescription(/always think before it chooses a tool.*later/);
		await fireEvent.click(box);
		await fireEvent.click(screen.getByRole('button', { name: 'Save Models' }));
		await waitFor(() => expect(mock.settings.models.fullModelThinking).toBe(true));
		expect(mock.settings.models.fullModel?.model).toBe('claude-sonnet-4-5');
	});
});

describe('context size', () => {
	const save = () => screen.getByRole('button', { name: 'Save Models' });

	it('shows, changes and clears the context size per language model', async () => {
		render(Page);
		const s = await section('Models');
		const fast = s.getByLabelText('Fast model context size');
		const full = s.getByLabelText('Full model context size');
		expect(fast).toHaveValue('4096');
		expect(full).toHaveValue('');
		expect(full).toHaveAccessibleDescription(/Empty: Alfred asks the provider/);
		await type(fast, '');
		await type(full, '16000');
		await fireEvent.click(save());
		await waitFor(() => expect(mock.settings.models.fullModel?.contextTokens).toBe(16000));
		expect(mock.settings.models.fastModel).toEqual({
			providerId: 'prov_ollama',
			model: 'llama3.2:3b'
		});
	});

	it('keeps the context size when saving other model changes', async () => {
		render(Page);
		const s = await section('Models');
		await fireEvent.click(s.getByRole('checkbox', { name: /small talk/ }));
		await fireEvent.click(save());
		await waitFor(() => expect(mock.settings.models.fastModelAnswers).toBe(false));
		expect(mock.settings.models.fastModel?.contextTokens).toBe(4096);
	});

	it('checks the range before saving', async () => {
		render(Page);
		const s = await section('Models');
		await type(s.getByLabelText('Fast model context size'), '100');
		await fireEvent.click(save());
		expect(s.getByLabelText('Fast model context size')).toHaveAccessibleDescription(
			/512 to 2000000/
		);
		expect(mock.settings.models.fastModel?.contextTokens).toBe(4096);
	});
});

describe('memory and conversation', () => {
	const save = () => screen.getByRole('button', { name: 'Save Memory & conversation' });

	it('shows and saves the memory size and the conversation window', async () => {
		render(Page);
		const s = await section('Memory & conversation');
		const size = s.getByLabelText('Memory size');
		const window = s.getByLabelText('Conversation window (minutes)');
		expect(size).toHaveValue('small');
		expect(size).toHaveAccessibleDescription(/deletes nothing/);
		expect(window).toHaveValue('15');
		await choose(size, 'medium');
		await type(window, '30');
		await fireEvent.click(save());
		await waitFor(() => expect(mock.settings.memorySize).toBe('medium'));
		expect(mock.settings.sessionIdleMinutes).toBe(30);
	});

	it.each(['0', '121', '1.5', ''])('rejects %j minutes before saving', async (value) => {
		render(Page);
		const s = await section('Memory & conversation');
		await type(s.getByLabelText('Conversation window (minutes)'), value);
		await fireEvent.click(save());
		expect(s.getByLabelText('Conversation window (minutes)')).toHaveAccessibleDescription(
			/1 to 120/
		);
		expect(mock.settings.sessionIdleMinutes).toBe(15);
	});
});

describe('home assistant', () => {
	const save = () => screen.getByRole('button', { name: 'Save Home Assistant' });

	it('shows the address and that a token is saved, never the token', async () => {
		render(Page);
		const s = await section('Home Assistant');
		expect(s.getByLabelText('Address')).toHaveValue('http://homeassistant.local:8123');
		expect(s.getByLabelText('Address')).toHaveAccessibleDescription(/8123/);
		expect(s.getByLabelText('New access token')).toHaveValue('');
		expect(s.getByLabelText('New access token')).toHaveAccessibleDescription(/Saved/);
	});

	it('tests the saved connection', async () => {
		render(Page);
		const s = await section('Home Assistant');
		await fireEvent.click(s.getByRole('button', { name: 'Test Home Assistant' }));
		expect(await s.findByText(/Connected to Home Assistant/)).toBeInTheDocument();
	});

	it('asks to save before testing changed values', async () => {
		render(Page);
		const s = await section('Home Assistant');
		const test = () => s.getByRole('button', { name: 'Test Home Assistant' });
		await fireEvent.click(test());
		await s.findByText(/Connected to Home Assistant/);
		await type(s.getByLabelText('Address'), 'http://ha.invalid:8123');
		expect(test()).toBeDisabled();
		expect(s.getByText('Save first to test the new values.')).toBeInTheDocument();
		await fireEvent.click(save());
		await waitFor(() => expect(test()).toBeEnabled());
		expect(s.queryByText(/Connected to Home Assistant/)).not.toBeInTheDocument();
		await fireEvent.click(test());
		expect(await s.findByText(/Cannot reach ha.invalid/)).toBeInTheDocument();
	});

	it('replaces the token and clears the field', async () => {
		mock.settings.homeAssistant.hasToken = false;
		render(Page);
		const s = await section('Home Assistant');
		await type(s.getByLabelText('Access token'), 'secret-token');
		await fireEvent.click(save());
		expect(await s.findByLabelText('New access token')).toHaveValue('');
		expect(mock.settings.homeAssistant.hasToken).toBe(true);
	});

	it('removes the token and the address', async () => {
		render(Page);
		const s = await section('Home Assistant');
		await type(s.getByLabelText('Address'), '');
		await fireEvent.click(s.getByLabelText('Remove the stored access token'));
		await fireEvent.click(save());
		await waitFor(() =>
			expect(mock.settings.homeAssistant).toEqual({ url: null, hasToken: false })
		);
	});

	it('says so when the test request itself fails', async () => {
		server.use(http.post('/settings/home-assistant/test', () => HttpResponse.error()));
		render(Page);
		const s = await section('Home Assistant');
		await fireEvent.click(s.getByRole('button', { name: 'Test Home Assistant' }));
		expect(await s.findByText('Test failed: server not reachable.')).toBeInTheDocument();
	});
});

describe('web search', () => {
	const save = () => screen.getByRole('button', { name: 'Save Web search' });

	it('shows SearXNG with its address and no key field', async () => {
		render(Page);
		const s = await section('Web search');
		expect(s.getByLabelText('Search service')).toHaveValue('searxng');
		expect(s.getByLabelText('Search service')).toHaveAccessibleDescription(/looks things up/);
		expect(s.getByLabelText('SearXNG address')).toHaveValue('http://searxng:8080');
		expect(s.queryByLabelText(/API key/)).not.toBeInTheDocument();
	});

	it('switches to Brave with a key and keeps the old address stored', async () => {
		render(Page);
		const s = await section('Web search');
		await choose(s.getByLabelText('Search service'), 'brave');
		expect(s.queryByLabelText('SearXNG address')).not.toBeInTheDocument();
		await type(s.getByLabelText('API key'), 'brave-key');
		await fireEvent.click(save());
		await waitFor(() =>
			expect(mock.settings.search).toEqual({
				kind: 'brave',
				url: 'http://searxng:8080',
				hasApiKey: true
			})
		);
		expect(s.getByLabelText('New API key')).toHaveValue('');
	});

	it('turns web search off', async () => {
		render(Page);
		const s = await section('Web search');
		await choose(s.getByLabelText('Search service'), '');
		expect(s.queryByLabelText('SearXNG address')).not.toBeInTheDocument();
		await fireEvent.click(save());
		await waitFor(() => expect(mock.settings.search.kind).toBeNull());
	});

	it('tests the saved search service', async () => {
		render(Page);
		const s = await section('Web search');
		await fireEvent.click(s.getByRole('button', { name: 'Test Web search' }));
		expect(await s.findByText(/Search works/)).toBeInTheDocument();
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

	it('chooses the answer language and back to automatic', async () => {
		render(Page);
		const s = await section('Assistant');
		const language = s.getByLabelText('Answer language');
		expect(language).toHaveValue('');
		expect(language).toHaveAccessibleDescription(/language you speak/);
		await choose(language, 'de');
		await fireEvent.click(s.getByRole('button', { name: 'Save Assistant' }));
		await waitFor(() => expect(mock.settings.language).toBe('de'));
		await choose(language, '');
		await fireEvent.click(s.getByRole('button', { name: 'Save Assistant' }));
		await waitFor(() => expect(mock.settings.language).toBeNull());
	});

	it('keeps a language that is not in the list', async () => {
		mock.settings.language = 'nl';
		render(Page);
		const s = await section('Assistant');
		expect(s.getByLabelText('Answer language')).toHaveValue('nl');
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

describe('weather location', () => {
	it('shows the saved place with its country and where the weather comes from', async () => {
		render(Page);
		const s = await section('Assistant');
		const place = s.getByLabelText('Location for the weather');
		expect(place).toHaveValue('Zürich');
		expect(place).toHaveAccessibleDescription(/Found: Zürich, Switzerland/);
		expect(place).toHaveAccessibleDescription(/Home Assistant/);
	});

	it('saves a new place and shows the place found', async () => {
		render(Page);
		const s = await section('Assistant');
		const place = s.getByLabelText('Location for the weather');
		await type(place, 'berlin');
		await fireEvent.click(s.getByRole('button', { name: 'Save Assistant' }));
		await waitFor(() => expect(place).toHaveValue('Berlin'));
		expect(place).toHaveAccessibleDescription(/Found: Berlin, Germany/);
		expect(mock.settings.weatherLocation?.name).toBe('Berlin');
		expect(s.getByRole('button', { name: 'Save Assistant' })).toBeDisabled();
	});

	it('shows an unknown place at the field and keeps the saved one', async () => {
		render(Page);
		const s = await section('Assistant');
		const place = s.getByLabelText('Location for the weather');
		await type(place, 'Atlantis-nowhere');
		await fireEvent.click(s.getByRole('button', { name: 'Save Assistant' }));
		await waitFor(() => expect(place).toHaveAttribute('aria-invalid', 'true'));
		expect(mock.settings.weatherLocation?.name).toBe('Zürich');
	});

	it('clears the place when the field is emptied', async () => {
		render(Page);
		const s = await section('Assistant');
		const place = s.getByLabelText('Location for the weather');
		await type(place, ' ');
		await fireEvent.click(s.getByRole('button', { name: 'Save Assistant' }));
		await waitFor(() => expect(mock.settings.weatherLocation).toBeNull());
		expect(place).toHaveAccessibleDescription(/No location set/);
	});

	it('does not look the place up again when something else changes', async () => {
		let sent: unknown;
		server.events.on('request:start', ({ request }) => {
			if (request.method === 'PATCH')
				void request
					.clone()
					.json()
					.then((b: unknown) => {
						sent = b;
					});
		});
		render(Page);
		const s = await section('Assistant');
		await type(s.getByLabelText('Form of address'), 'Sir');
		await fireEvent.click(s.getByRole('button', { name: 'Save Assistant' }));
		await waitFor(() => expect(mock.settings.formOfAddress).toBe('Sir'));
		expect(sent).not.toHaveProperty('weatherLocation');
		server.events.removeAllListeners();
	});
});

describe('personalities', () => {
	const list = async () =>
		within(await screen.findByRole('region', { name: 'Your personalities' }));
	const dialog = () => within(screen.getByRole('dialog'));
	const PIRATE = 'pers_r8m2k6w1q9zt';

	it('offers the presets and the saved personalities, with a description', async () => {
		render(Page);
		const s = await section('Assistant');
		const choice = s.getByLabelText('Personality');
		expect(choice).toHaveValue('butler');
		expect(choice).toHaveAccessibleDescription(/classic english butler/i);
		const options = within(choice)
			.getAllByRole('option')
			.map((o) => o.textContent);
		expect(options).toEqual(['Butler', 'Friendly', 'Brief', 'Pirate', 'Coach']);
		await choose(choice, PIRATE);
		expect(choice).toHaveAccessibleDescription(/cheerful pirate/i);
	});

	it('chooses a saved personality and back to a preset', async () => {
		render(Page);
		const s = await section('Assistant');
		await choose(s.getByLabelText('Personality'), PIRATE);
		await fireEvent.click(s.getByRole('button', { name: 'Save Assistant' }));
		await waitFor(() =>
			expect(mock.settings.personality).toEqual({ preset: 'custom', customId: PIRATE })
		);
		await choose(s.getByLabelText('Personality'), 'friendly');
		await fireEvent.click(s.getByRole('button', { name: 'Save Assistant' }));
		await waitFor(() => expect(mock.settings.personality.preset).toBe('friendly'));
	});

	it('shows the saved choice', async () => {
		mock.settings.personality = { preset: 'custom', customId: PIRATE };
		render(Page);
		const s = await section('Assistant');
		expect(s.getByLabelText('Personality')).toHaveValue(PIRATE);
	});

	it('adds a personality to the list and the choice', async () => {
		render(Page);
		const s = await section('Assistant');
		await fireEvent.click((await list()).getByRole('button', { name: 'Add personality' }));
		const d = dialog();
		const text = d.getByLabelText('Description');
		expect(text.tagName).toBe('TEXTAREA');
		expect(text).toHaveAttribute('maxlength', '2000');
		await type(d.getByLabelText('Name'), 'Robot');
		await type(text, 'A friendly robot.');
		await fireEvent.click(d.getByRole('button', { name: 'Save personality' }));
		expect(await (await list()).findByText('Robot')).toBeInTheDocument();
		expect(mock.personalities.at(-1)).toMatchObject({ name: 'Robot', text: 'A friendly robot.' });
		expect(s.getByRole('option', { name: 'Robot' })).toBeInTheDocument();
	});

	it('asks for a name and a description, and shows a taken name at the field', async () => {
		render(Page);
		await section('Assistant');
		await fireEvent.click((await list()).getByRole('button', { name: 'Add personality' }));
		const d = dialog();
		await fireEvent.click(d.getByRole('button', { name: 'Save personality' }));
		expect(d.getByLabelText('Name')).toHaveAccessibleDescription(/enter a name/i);
		expect(d.getByLabelText('Description')).toHaveAccessibleDescription(/describe/i);
		expect(d.getByLabelText('Description')).toHaveAttribute('aria-invalid', 'true');
		await type(d.getByLabelText('Name'), 'pirate');
		await type(d.getByLabelText('Description'), 'x');
		await fireEvent.click(d.getByRole('button', { name: 'Save personality' }));
		await waitFor(() =>
			expect(d.getByLabelText('Name')).toHaveAccessibleDescription(/another name/i)
		);
		expect(mock.personalities).toHaveLength(2);
	});

	it('edits a personality', async () => {
		render(Page);
		await section('Assistant');
		await fireEvent.click((await list()).getByRole('button', { name: 'Edit Pirate' }));
		const d = dialog();
		expect(d.getByLabelText('Description')).toHaveValue(
			'A cheerful pirate who still answers precisely.'
		);
		await type(d.getByLabelText('Description'), 'A grumpy pirate.');
		await fireEvent.click(d.getByRole('button', { name: 'Save personality' }));
		expect(await (await list()).findByText('A grumpy pirate.')).toBeInTheDocument();
		expect(mock.personalities[0].text).toBe('A grumpy pirate.');
	});

	it('deletes the active personality, and Alfred is the butler again', async () => {
		mock.settings.personality = { preset: 'custom', customId: PIRATE };
		render(Page);
		const s = await section('Assistant');
		await fireEvent.click((await list()).getByRole('button', { name: 'Delete Pirate' }));
		const d = dialog();
		expect(d.getByText(/butler again/)).toBeInTheDocument();
		await fireEvent.click(d.getByRole('button', { name: 'Delete' }));
		await waitFor(() =>
			expect(within(s.getByLabelText('Personality')).queryByText('Pirate')).toBeNull()
		);
		expect(s.getByLabelText('Personality')).toHaveValue('butler');
		expect(mock.settings.personality).toEqual({ preset: 'butler', customId: null });
	});
});

describe('custom voices', () => {
	const voices = async () => within(await screen.findByRole('region', { name: 'Custom voices' }));
	const dialog = () => within(screen.getByRole('dialog'));
	const pick = (input: HTMLElement, file: File) =>
		fireEvent.change(input, { target: { files: [file] } });
	const clip = (bytes = 4000) =>
		new File([new Uint8Array(bytes)], 'butler.wav', { type: 'audio/wav' });

	it('lists the voices with length and reference text', async () => {
		render(Page);
		await section('Models');
		const list = await voices();
		const row = within(list.getByText('Butler').closest('tr')!);
		expect(row.getByText('12.4 s')).toBeInTheDocument();
		expect(row.getByText(/Dinner is served/)).toBeInTheDocument();
		expect(list.getByText('Grandma')).toBeInTheDocument();
	});

	it('uploads a recording with a name and shows it in the list and the voice choice', async () => {
		render(Page);
		await section('Models');
		await fireEvent.click((await voices()).getByRole('button', { name: 'Add voice' }));
		const d = dialog();
		await type(d.getByLabelText('Name'), 'Jeeves');
		await pick(d.getByLabelText('Recording'), clip());
		await type(d.getByLabelText('Reference text'), 'Very good, sir.');
		await fireEvent.click(d.getByRole('button', { name: 'Save voice' }));
		expect(await (await voices()).findByText('Jeeves')).toBeInTheDocument();
		expect(mock.voices.at(-1)).toMatchObject({ name: 'Jeeves', referenceText: 'Very good, sir.' });
		const tts = await group('Text to speech');
		await waitFor(() =>
			expect(tts.getByRole('option', { name: 'Jeeves (custom)' })).toBeInTheDocument()
		);
	});

	it('shows why a recording was refused and stores nothing', async () => {
		render(Page);
		await section('Models');
		await fireEvent.click((await voices()).getByRole('button', { name: 'Add voice' }));
		const d = dialog();
		await type(d.getByLabelText('Name'), 'Short');
		await pick(d.getByLabelText('Recording'), clip(10));
		await fireEvent.click(d.getByRole('button', { name: 'Save voice' }));
		await waitFor(() =>
			expect(d.getByLabelText('Recording')).toHaveAccessibleDescription(/at least 5 seconds long/)
		);
		expect(mock.voices).toHaveLength(2);
	});

	it('asks for a name and a recording before uploading', async () => {
		render(Page);
		await section('Models');
		await fireEvent.click((await voices()).getByRole('button', { name: 'Add voice' }));
		const d = dialog();
		await fireEvent.click(d.getByRole('button', { name: 'Save voice' }));
		expect(d.getByLabelText('Name')).toHaveAccessibleDescription(/Enter a name/);
		expect(d.getByLabelText('Recording')).toHaveAccessibleDescription(/Choose or record/);
	});

	it('renames a voice and corrects its reference text', async () => {
		render(Page);
		await section('Models');
		const row = within((await voices()).getByText('Butler').closest('tr')!);
		await fireEvent.click(row.getByRole('button', { name: 'Edit Butler' }));
		const d = dialog();
		await type(d.getByLabelText('Name'), 'Butler (evening)');
		await type(d.getByLabelText('Reference text'), 'Good evening.');
		await fireEvent.click(d.getByRole('button', { name: 'Save voice' }));
		expect(await (await voices()).findByText('Butler (evening)')).toBeInTheDocument();
		expect(mock.voices[0]).toMatchObject({
			name: 'Butler (evening)',
			referenceText: 'Good evening.'
		});
	});

	it('uses a custom voice for text to speech', async () => {
		render(Page);
		const tts = await group('Text to speech');
		const id = mock.voices[1].id;
		await waitFor(() => tts.getByRole('option', { name: 'Grandma (custom)' }));
		await choose(tts.getByLabelText('Voice'), `custom:${id}`);
		await fireEvent.click(screen.getByRole('button', { name: 'Save Models' }));
		await waitFor(() =>
			expect(mock.settings.models.textToSpeech).toEqual({
				providerId: 'prov_speaches',
				model: 'speaches-ai/Kokoro-82M-v1.0-ONNX',
				customVoiceId: id
			})
		);
	});

	it('deletes after confirming; text to speech falls back to the default voice', async () => {
		const [butler] = mock.voices;
		mock.settings.models.textToSpeech = {
			providerId: 'prov_speaches',
			model: 'speaches-ai/Kokoro-82M-v1.0-ONNX',
			customVoiceId: butler.id
		};
		render(Page);
		const tts = await group('Text to speech');
		await waitFor(() => expect(tts.getByLabelText('Voice')).toHaveValue(`custom:${butler.id}`));
		const row = within((await voices()).getByText('Butler').closest('tr')!);
		await fireEvent.click(row.getByRole('button', { name: 'Delete Butler' }));
		const d = dialog();
		expect(d.getByText(/default voice/)).toBeInTheDocument();
		await fireEvent.click(d.getByRole('button', { name: 'Delete' }));
		await waitFor(() =>
			expect(screen.getByRole('region', { name: 'Custom voices' }).textContent).not.toContain(
				'Butler'
			)
		);
		expect(mock.settings.models.textToSpeech?.customVoiceId).toBeUndefined();
		expect(tts.getByLabelText('Voice')).toHaveValue('');
		expect(screen.getByRole('button', { name: 'Save Models' })).toBeDisabled();
	});

	it('plays a stored recording', async () => {
		Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:voice'), revokeObjectURL: vi.fn() });
		const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
		render(Page);
		await section('Models');
		const row = within((await voices()).getByText('Butler').closest('tr')!);
		await fireEvent.click(row.getByRole('button', { name: 'Play Butler' }));
		await waitFor(() => expect(play).toHaveBeenCalled());
		play.mockRestore();
	});

	it('plays an uploaded voice with its own recording', async () => {
		const createObjectURL = vi.fn<(blob: Blob) => string>(() => 'blob:voice');
		Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() });
		const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
		render(Page);
		await section('Models');
		await fireEvent.click((await voices()).getByRole('button', { name: 'Add voice' }));
		const d = dialog();
		await type(d.getByLabelText('Name'), 'Jeeves');
		await pick(d.getByLabelText('Recording'), clip(4321));
		await fireEvent.click(d.getByRole('button', { name: 'Save voice' }));
		await fireEvent.click(await (await voices()).findByRole('button', { name: 'Play Jeeves' }));
		await waitFor(() => expect(play).toHaveBeenCalled());
		expect(createObjectURL.mock.calls.at(-1)?.[0].size).toBe(4321);
		play.mockRestore();
	});

	it('records with the microphone, previews and uploads the recording', async () => {
		const stopTrack = vi.fn();
		vi.stubGlobal('isSecureContext', true);
		vi.stubGlobal('navigator', {
			...navigator,
			mediaDevices: {
				getUserMedia: vi.fn(() => Promise.resolve({ getTracks: () => [{ stop: stopTrack }] }))
			}
		});
		class FakeRecorder {
			static isTypeSupported = () => true;
			mimeType = 'audio/webm';
			ondataavailable?: (e: { data: Blob }) => void;
			onstop?: () => void;
			start() {}
			stop() {
				this.ondataavailable?.({ data: new Blob([new Uint8Array(5000)], { type: 'audio/webm' }) });
				this.onstop?.();
			}
		}
		vi.stubGlobal('MediaRecorder', FakeRecorder);
		Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:take'), revokeObjectURL: vi.fn() });
		try {
			render(Page);
			await section('Models');
			await fireEvent.click((await voices()).getByRole('button', { name: 'Add voice' }));
			const d = dialog();
			await type(d.getByLabelText('Name'), 'Me');
			await fireEvent.click(d.getByRole('button', { name: 'Record' }));
			await fireEvent.click(await d.findByRole('button', { name: 'Stop' }));
			expect(await d.findByLabelText('Preview of the recording')).toBeInTheDocument();
			expect(stopTrack).toHaveBeenCalled(); // the microphone is released
			await fireEvent.click(d.getByRole('button', { name: 'Save voice' }));
			expect(await (await voices()).findByText('Me')).toBeInTheDocument();
		} finally {
			vi.unstubAllGlobals();
		}
	});

	it('explains that recording needs HTTPS or localhost', async () => {
		vi.stubGlobal('isSecureContext', false);
		try {
			render(Page);
			await section('Models');
			await fireEvent.click((await voices()).getByRole('button', { name: 'Add voice' }));
			expect(dialog().getByRole('button', { name: 'Record' })).toBeDisabled();
			expect(dialog().getByText(/needs HTTPS or localhost/)).toBeInTheDocument();
		} finally {
			vi.unstubAllGlobals();
		}
	});
});
