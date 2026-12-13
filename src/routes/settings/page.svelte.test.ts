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
