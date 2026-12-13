import { fireEvent, render, screen, within } from '@testing-library/svelte';
import { HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { http, resetMock } from '../../mocks/handlers';
import { server } from '../../mocks/node';
import Page from './+page.svelte';

const row = async (name: string) =>
	(await screen.findByText(name, { selector: '.name' })).closest('tr')!;

describe('devices page', () => {
	it('lists each device with type, room and status', async () => {
		render(Page);
		const desk = within(await row('Desk PC'));
		expect(desk.getByText('Desktop app')).toBeInTheDocument();
		expect(desk.getByText('Living room')).toBeInTheDocument();
		expect(desk.getByText('Online')).toBeInTheDocument();
		const kitchen = within(await row('Kitchen satellite'));
		expect(kitchen.getByText('Satellite')).toBeInTheDocument();
		expect(kitchen.getByText(/^Offline · seen/).textContent).toMatch(/^\s*Offline · seen \S/);
		const phone = within(await row("Bruce's phone"));
		expect(phone.getByText('No room')).toBeInTheDocument();
		expect(phone.getByText('Offline · never seen')).toBeInTheDocument();
	});

	it('shows loading first', () => {
		render(Page);
		expect(screen.getByRole('status')).toHaveTextContent('Loading');
	});

	it('explains how to add the first device', async () => {
		resetMock({ devices: [] });
		render(Page);
		expect(await screen.findByRole('heading', { name: 'No devices yet' })).toBeInTheDocument();
		expect(screen.getByText(/pairing code/)).toBeInTheDocument();
		expect(screen.queryByRole('table')).not.toBeInTheDocument();
	});

	it('shows an error with retry when loading fails', async () => {
		server.use(http.get('/devices', () => HttpResponse.error()));
		render(Page);
		expect(await screen.findByRole('alert')).toHaveTextContent('Could not load devices');
		server.resetHandlers();
		await fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
		expect(await row('Desk PC')).toBeInTheDocument();
	});
});
