import { fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { http, mock } from '../../mocks/handlers';
import { server } from '../../mocks/node';
import Page from './+page.svelte';

const type = (el: HTMLElement, value: string) => fireEvent.input(el, { target: { value } });
const card = async (name: string) => within(await screen.findByRole('region', { name }));

describe('memory files', () => {
	it('shows both files with their size and limit', async () => {
		render(Page);
		const user = await card('About you');
		expect(user.getByLabelText('USER.md')).toHaveValue(mock.memory.user);
		expect(user.getByLabelText('USER.md')).toHaveAccessibleDescription(/99 of 1375 bytes/);
		const notes = await card('Notes');
		expect(notes.getByLabelText('MEMORY.md')).toHaveAccessibleDescription(/of 2200 bytes/);
	});

	it('counts bytes while typing and saves', async () => {
		render(Page);
		const user = await card('About you');
		const save = user.getByRole('button', { name: 'Save USER.md' });
		expect(save).toBeDisabled();
		await type(user.getByLabelText('USER.md'), '# Bruce\n\n- Mag Käse.\n');
		expect(user.getByLabelText('USER.md')).toHaveAccessibleDescription(/22 of 1375 bytes/);
		await fireEvent.click(save);
		expect(await user.findByText('Saved')).toBeInTheDocument();
		expect(mock.memory.user).toBe('# Bruce\n\n- Mag Käse.\n');
	});

	it('shows the server error when the file is too large and keeps the text', async () => {
		render(Page);
		const notes = await card('Notes');
		const text = 'x'.repeat(2300);
		await type(notes.getByLabelText('MEMORY.md'), text);
		expect(notes.getByText(/over the limit/)).toBeInTheDocument();
		await fireEvent.click(notes.getByRole('button', { name: 'Save MEMORY.md' }));
		expect(await notes.findByRole('alert')).toHaveTextContent(
			'the limit is 2200. Nothing was saved'
		);
		expect(notes.getByLabelText('MEMORY.md')).toHaveValue(text);
		expect(mock.memory.memory).not.toBe(text);
	});

	it('lets a file over a lowered limit shrink', async () => {
		mock.memory.memory = 'x'.repeat(3000);
		render(Page);
		const notes = await card('Notes');
		expect(notes.getByText(/over the limit/)).toBeInTheDocument();
		await type(notes.getByLabelText('MEMORY.md'), 'x'.repeat(2500));
		await fireEvent.click(notes.getByRole('button', { name: 'Save MEMORY.md' }));
		await waitFor(() => expect(mock.memory.memory).toHaveLength(2500));
	});

	it('shows an error with retry when the files cannot be loaded', async () => {
		server.use(http.get('/memory/{file}', () => HttpResponse.error()));
		render(Page);
		expect(await screen.findByRole('alert')).toHaveTextContent('Could not load the memory');
		server.resetHandlers();
		await fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
		expect(await screen.findByLabelText('USER.md')).toBeInTheDocument();
	});
});

describe('export', () => {
	it('downloads the zip', async () => {
		const createObjectURL = vi.fn(() => 'blob:export');
		// jsdom has no object URLs; each test file runs in its own environment.
		Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() });
		const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
		render(Page);
		await fireEvent.click(await screen.findByRole('button', { name: 'Export' }));
		await waitFor(() => expect(click).toHaveBeenCalled());
		expect(createObjectURL).toHaveBeenCalledWith(expect.any(Blob));
		click.mockRestore();
	});

	it('says so when the export fails', async () => {
		server.use(http.get('/memory/export', () => HttpResponse.error()));
		render(Page);
		await fireEvent.click(await screen.findByRole('button', { name: 'Export' }));
		expect(await screen.findByRole('alert')).toHaveTextContent('Server not reachable');
	});
});

describe('delete conversations', () => {
	it('asks first and keeps everything on cancel', async () => {
		render(Page);
		await fireEvent.click(await screen.findByRole('button', { name: 'Delete conversations' }));
		const dialog = within(screen.getByRole('dialog', { name: 'Delete conversations' }));
		expect(dialog.getByText(/USER.md and MEMORY.md stay/)).toBeInTheDocument();
		await fireEvent.click(dialog.getByRole('button', { name: 'Cancel' }));
		expect(mock.conversations).toBeGreaterThan(0);
	});

	it('deletes after confirming and says so', async () => {
		render(Page);
		await fireEvent.click(await screen.findByRole('button', { name: 'Delete conversations' }));
		const dialog = within(screen.getByRole('dialog', { name: 'Delete conversations' }));
		await fireEvent.click(dialog.getByRole('button', { name: 'Delete' }));
		expect(await screen.findByText('Conversations deleted.')).toBeInTheDocument();
		expect(mock.conversations).toBe(0);
		expect(mock.turns).toEqual([]);
	});
});
