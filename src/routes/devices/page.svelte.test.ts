import { fireEvent, render, screen, within } from '@testing-library/svelte';
import { HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { http, mock, resetMock } from '../../mocks/handlers';
import { server } from '../../mocks/node';
import Page from './+page.svelte';

const row = async (name: string) =>
	(await screen.findByText(name, { selector: '.name' })).closest('tr')!;

// Only intervals and the clock are fake; promises and fetch stay real for the mock server.
const fakeClock = () => vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
afterEach(() => vi.useRealTimers());

async function createCode() {
	await row('Desk PC');
	await fireEvent.click(screen.getByRole('button', { name: 'Create pairing code' }));
	const box = within(screen.getByRole('region', { name: 'Pairing code' }));
	await box.findByText(/Expires in/);
	const code = mock.pairingCode!.code;
	expect(box.getByText(`${code.slice(0, 3)} ${code.slice(3)}`)).toBeInTheDocument();
	return box;
}

function simulatePairing() {
	mock.devices.push({
		id: 'dev_bedroom',
		name: 'Bedroom satellite',
		type: 'satellite',
		roomId: null,
		online: false,
		lastSeenAt: null
	});
}

describe('pairing code', () => {
	it('shows the code with a countdown', async () => {
		fakeClock();
		render(Page);
		const box = await createCode();
		expect(box.getByText(/Expires in 10:00/)).toBeInTheDocument();
		await vi.advanceTimersByTimeAsync(61_000);
		expect(box.getByText(/Expires in 8:59/)).toBeInTheDocument();
	});

	it('notices the new device, announces it and closes the box', async () => {
		fakeClock();
		render(Page);
		await createCode();
		simulatePairing();
		await vi.advanceTimersByTimeAsync(3000);
		expect(await screen.findByText('Bedroom satellite paired.')).toBeInTheDocument();
		expect(await row('Bedroom satellite')).toBeInTheDocument();
		expect(screen.queryByRole('region', { name: 'Pairing code' })).not.toBeInTheDocument();
	});

	it('offers a new code when the code expires', async () => {
		fakeClock();
		render(Page);
		const box = await createCode();
		const first = mock.pairingCode!.code;
		await vi.advanceTimersByTimeAsync(10 * 60_000);
		expect(box.getByText('This code has expired.')).toBeInTheDocument();
		await fireEvent.click(box.getByRole('button', { name: 'New code' }));
		await box.findByText(/Expires in 10:00/);
		expect(mock.pairingCode!.expiresAt).not.toBe(first);
	});

	it('stops checking when closed', async () => {
		fakeClock();
		render(Page);
		const box = await createCode();
		await fireEvent.click(box.getByRole('button', { name: 'Close pairing code' }));
		expect(screen.queryByRole('region', { name: 'Pairing code' })).not.toBeInTheDocument();
		simulatePairing();
		await vi.advanceTimersByTimeAsync(6000);
		expect(screen.queryByText('Bedroom satellite paired.')).not.toBeInTheDocument();
	});

	it('shows an error with retry when no code can be created', async () => {
		server.use(http.post('/devices/pairing-codes', () => HttpResponse.error()));
		render(Page);
		await row('Desk PC');
		await fireEvent.click(screen.getByRole('button', { name: 'Create pairing code' }));
		const box = within(screen.getByRole('region', { name: 'Pairing code' }));
		expect(await box.findByRole('alert')).toHaveTextContent('Could not create a pairing code');
		server.resetHandlers();
		await fireEvent.click(box.getByRole('button', { name: 'Retry' }));
		expect(await box.findByText(/Expires in/)).toBeInTheDocument();
	});
});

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
		expect(screen.getByText(/Create a pairing code and enter it/)).toBeInTheDocument();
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
