import { fireEvent, render, screen, within } from '@testing-library/svelte';
import { HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { http, mock } from '../../mocks/handlers';
import { server } from '../../mocks/node';
import Page from './+page.svelte';

const rows = async () => (await screen.findAllByRole('row')).slice(1); // without the head row

describe('timings page', () => {
	it('lists the turns newest first with device, path and timings', async () => {
		render(Page);
		const [first, second] = await rows();
		const a = within(first);
		expect(a.getByText('Desk PC')).toBeInTheDocument();
		expect(a.getByText('Full model')).toBeInTheDocument();
		expect(a.getByText('How long do I boil an egg for a soft yolk?')).toBeInTheDocument();
		for (const t of ['230 ms', '610 ms', '940 ms', '4.12 s'])
			expect(a.getByText(t)).toBeInTheDocument();
		const b = within(second);
		expect(b.getByText('Kitchen satellite')).toBeInTheDocument();
		expect(b.getByText('Home Assistant')).toBeInTheDocument();
		// Stages a path skips are shown as a dash, not as 0.
		expect(b.getAllByText('–')).toHaveLength(2);
		expect(b.getByText('480 ms')).toBeInTheDocument();
	});

	it('shows the device id when the device is gone', async () => {
		mock.turns[0].deviceId = 'dev_old';
		render(Page);
		const [first] = await rows();
		expect(within(first).getByText('dev_old')).toBeInTheDocument();
	});

	it('loads new turns on refresh', async () => {
		render(Page);
		expect(await rows()).toHaveLength(mock.turns.length);
		mock.turns.unshift({ ...mock.turns[0], id: 'turn_new', transcript: 'What time is it?' });
		await fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
		expect(await screen.findByText('What time is it?')).toBeInTheDocument();
	});

	it('says when there are no turns yet', async () => {
		mock.turns = [];
		render(Page);
		expect(await screen.findByText('No turns yet')).toBeInTheDocument();
	});

	it('shows an error with retry when the turns cannot be loaded', async () => {
		server.use(http.get('/turns', () => HttpResponse.error()));
		render(Page);
		expect(await screen.findByRole('alert')).toHaveTextContent('Could not load the turns');
		server.resetHandlers();
		await fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
		expect(await rows()).toHaveLength(mock.turns.length);
	});
});
