import { fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { http, mock } from '../../mocks/handlers';
import { server } from '../../mocks/node';
import Page from './+page.svelte';

const SPANISH = 'deck_m3k8q1z7w2pa';
const type = (el: HTMLElement, value: string) => fireEvent.input(el, { target: { value } });
const deckRow = async (name: string) =>
	within((await screen.findByText(name, { selector: '.name' })).closest('tr')!);
const dialog = () => within(screen.getByRole('dialog'));
const cards = async () => within(await screen.findByRole('region', { name: /^Cards in / }));

async function openCards(name = 'Spanish') {
	await fireEvent.click((await deckRow(name)).getByRole('button', { name: `Cards of ${name}` }));
	return cards();
}

describe('decks', () => {
	it('lists the decks with their counts and how to start a quiz', async () => {
		render(Page);
		const spanish = await deckRow('Spanish');
		expect(spanish.getByText('4')).toBeInTheDocument();
		expect(spanish.getByText(/1 due/)).toBeInTheDocument();
		expect(spanish.getByText(/2 new/)).toBeInTheDocument();
		expect(screen.getByText(/Quiz me on/)).toBeInTheDocument();
	});

	it('says what to do without decks', async () => {
		mock.decks = [];
		render(Page);
		expect(await screen.findByText('No decks yet')).toBeInTheDocument();
	});

	it('adds a deck and shows a taken name at the field', async () => {
		render(Page);
		await deckRow('Spanish');
		await fireEvent.click(screen.getByRole('button', { name: 'Add deck' }));
		await type(dialog().getByLabelText('Name'), 'spanish');
		await fireEvent.click(dialog().getByRole('button', { name: 'Save deck' }));
		await waitFor(() =>
			expect(dialog().getByLabelText('Name')).toHaveAccessibleDescription(/another name/)
		);
		await type(dialog().getByLabelText('Name'), 'French');
		await fireEvent.click(dialog().getByRole('button', { name: 'Save deck' }));
		expect(await deckRow('French')).toBeTruthy();
		expect(mock.decks.at(-1)?.name).toBe('French');
	});

	it('renames a deck', async () => {
		render(Page);
		await fireEvent.click(
			(await deckRow('Capitals')).getByRole('button', { name: 'Rename Capitals' })
		);
		await type(dialog().getByLabelText('Name'), 'World capitals');
		await fireEvent.click(dialog().getByRole('button', { name: 'Save deck' }));
		expect(await deckRow('World capitals')).toBeTruthy();
	});

	it('deletes a deck after a confirmation that names its cards', async () => {
		render(Page);
		await fireEvent.click(
			(await deckRow('Spanish')).getByRole('button', { name: 'Delete Spanish' })
		);
		expect(dialog().getByText(/4 cards and their progress/)).toBeInTheDocument();
		await fireEvent.click(dialog().getByRole('button', { name: 'Delete' }));
		await waitFor(() => expect(screen.queryByText('Spanish', { selector: '.name' })).toBeNull());
		expect(mock.cards[SPANISH]).toBeUndefined();
	});

	it('shows an error with retry when the decks cannot be loaded', async () => {
		server.use(http.get('/decks', () => HttpResponse.error()));
		render(Page);
		expect(await screen.findByText('Could not load flashcards')).toBeInTheDocument();
	});
});

describe('cards', () => {
	it('lists the cards of a deck with when they come next', async () => {
		render(Page);
		const list = await openCards();
		const fish = within((await list.findByText('Fisch')).closest('tr')!);
		expect(fish.getByText('fish')).toBeInTheDocument();
		expect(fish.getByText('Due')).toBeInTheDocument();
		expect(within(list.getByText('Hund').closest('tr')!).getByText('New')).toBeInTheDocument();
	});

	it('adds, edits and deletes a card, and the deck counts follow', async () => {
		render(Page);
		const list = await openCards();
		await fireEvent.click(list.getByRole('button', { name: 'Add card' }));
		await fireEvent.click(dialog().getByRole('button', { name: 'Save card' }));
		expect(dialog().getByLabelText('Front')).toHaveAccessibleDescription(/Enter the front/);
		await type(dialog().getByLabelText('Front'), 'Vogel');
		await type(dialog().getByLabelText('Back'), 'bird');
		await fireEvent.click(dialog().getByRole('button', { name: 'Save card' }));
		expect(await list.findByText('Vogel')).toBeInTheDocument();
		await waitFor(async () =>
			expect((await deckRow('Spanish')).getByText('5')).toBeInTheDocument()
		);

		await fireEvent.click(list.getByRole('button', { name: 'Edit Vogel' }));
		await type(dialog().getByLabelText('Back'), 'the bird');
		await fireEvent.click(dialog().getByRole('button', { name: 'Save card' }));
		expect(await list.findByText('the bird')).toBeInTheDocument();

		await fireEvent.click(list.getByRole('button', { name: 'Delete Vogel' }));
		await fireEvent.click(dialog().getByRole('button', { name: 'Delete' }));
		await waitFor(() => expect(list.queryByText('Vogel')).toBeNull());
		expect(mock.cards[SPANISH]).toHaveLength(4);
	});

	it('imports a CSV file and reports what was added', async () => {
		render(Page);
		const list = await openCards();
		const file = new File(['Vogel\tbird\nFisch\tfish\n'], 'quizlet.txt', { type: 'text/plain' });
		await fireEvent.change(list.getByLabelText('Import CSV'), { target: { files: [file] } });
		await waitFor(() =>
			expect(list.getByRole('status')).toHaveTextContent('1 card added, 1 skipped as a duplicate.')
		);
		expect(await list.findByText('Vogel')).toBeInTheDocument();
	});

	it('names the bad line of a CSV file and imports nothing', async () => {
		render(Page);
		const list = await openCards();
		const file = new File(['Vogel\tbird\nMaus\n'], 'bad.csv', { type: 'text/csv' });
		await fireEvent.change(list.getByLabelText('Import CSV'), { target: { files: [file] } });
		await waitFor(() =>
			expect(list.getByLabelText('Import CSV')).toHaveAccessibleDescription(/Line 2: no back side/)
		);
		expect(mock.cards[SPANISH]).toHaveLength(4);
	});
});
