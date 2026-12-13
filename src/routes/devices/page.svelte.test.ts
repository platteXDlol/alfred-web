import { fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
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

async function openEdit(name: string) {
	await fireEvent.click(within(await row(name)).getByRole('button', { name: `Edit ${name}` }));
	return within(screen.getByRole('dialog', { name: 'Edit device' }));
}

describe('edit device', () => {
	it('renames a device and moves it to another room', async () => {
		render(Page);
		const dialog = await openEdit('Kitchen satellite');
		expect(dialog.getByLabelText('Name')).toHaveValue('Kitchen satellite');
		expect(dialog.getByLabelText('Room')).toHaveValue('room_kitchen');
		await fireEvent.input(dialog.getByLabelText('Name'), { target: { value: 'Lounge speaker' } });
		await fireEvent.change(dialog.getByLabelText('Room'), { target: { value: 'room_living' } });
		await fireEvent.click(dialog.getByRole('button', { name: 'Save device' }));
		const moved = within(await row('Lounge speaker'));
		expect(moved.getByText('Living room')).toBeInTheDocument();
		expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
		expect(mock.devices.find((d) => d.id === 'dev_kitchen')).toMatchObject({
			name: 'Lounge speaker',
			roomId: 'room_living'
		});
	});

	it('takes a device out of its room', async () => {
		render(Page);
		const dialog = await openEdit('Desk PC');
		await fireEvent.change(dialog.getByLabelText('Room'), { target: { value: '' } });
		await fireEvent.click(dialog.getByRole('button', { name: 'Save device' }));
		await waitFor(() => expect(mock.devices[0].roomId).toBeNull());
		expect(within(await row('Desk PC')).getByText('No room')).toBeInTheDocument();
	});

	it('shows server errors at the field', async () => {
		render(Page);
		const dialog = await openEdit('Desk PC');
		await fireEvent.input(dialog.getByLabelText('Name'), { target: { value: ' ' } });
		await fireEvent.click(dialog.getByRole('button', { name: 'Save device' }));
		await waitFor(() =>
			expect(dialog.getByLabelText('Name')).toHaveAccessibleDescription(/1 to 80 characters/)
		);
	});

	it('revokes a device after a confirmation', async () => {
		render(Page);
		const dialog = await openEdit("Bruce's phone");
		await fireEvent.click(dialog.getByRole('button', { name: 'Revoke device' }));
		expect(dialog.getByText(/Revoke Bruce's phone\?/)).toBeInTheDocument();
		expect(dialog.getByRole('button', { name: 'Back' })).toHaveFocus();
		await fireEvent.click(dialog.getByRole('button', { name: 'Back' }));
		expect(dialog.getByLabelText('Name')).toHaveValue("Bruce's phone");

		await fireEvent.click(dialog.getByRole('button', { name: 'Revoke device' }));
		await fireEvent.click(dialog.getByRole('button', { name: 'Revoke' }));
		await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
		expect(screen.queryByText("Bruce's phone", { selector: '.name' })).not.toBeInTheDocument();
		expect(mock.devices.some((d) => d.id === 'dev_phone')).toBe(false);
	});
});

async function roomsSection() {
	await row('Desk PC');
	return within(screen.getByRole('region', { name: 'Rooms' }));
}
const roomRow = (name: string) =>
	within(
		within(screen.getByRole('region', { name: 'Rooms' }))
			.getByText(name, { selector: '.name' })
			.closest('tr')!
	);

describe('rooms', () => {
	it('lists rooms with their number of devices', async () => {
		mock.devices[1].roomId = 'room_living';
		render(Page);
		await roomsSection();
		expect(roomRow('Living room').getByText('2 devices')).toBeInTheDocument();
		expect(roomRow('Kitchen').getByText('No devices')).toBeInTheDocument();
	});

	it('adds a room', async () => {
		render(Page);
		const rooms = await roomsSection();
		await fireEvent.click(rooms.getByRole('button', { name: 'Add room' }));
		const dialog = within(screen.getByRole('dialog', { name: 'Add room' }));
		await fireEvent.input(dialog.getByLabelText('Name'), { target: { value: 'Bedroom' } });
		await fireEvent.click(dialog.getByRole('button', { name: 'Save room' }));
		expect(await rooms.findByText('Bedroom', { selector: '.name' })).toBeInTheDocument();
		expect(mock.rooms.some((r) => r.name === 'Bedroom')).toBe(true);
	});

	it('renames a room everywhere on the page', async () => {
		render(Page);
		const rooms = await roomsSection();
		await fireEvent.click(rooms.getByRole('button', { name: 'Rename Living room' }));
		const dialog = within(screen.getByRole('dialog', { name: 'Rename room' }));
		expect(dialog.getByLabelText('Name')).toHaveValue('Living room');
		await fireEvent.input(dialog.getByLabelText('Name'), { target: { value: 'Lounge' } });
		await fireEvent.click(dialog.getByRole('button', { name: 'Save room' }));
		expect(await rooms.findByText('Lounge', { selector: '.name' })).toBeInTheDocument();
		expect(within(await row('Desk PC')).getByText('Lounge')).toBeInTheDocument();
	});

	it('says what happens to the devices, then deletes the room', async () => {
		render(Page);
		const rooms = await roomsSection();
		await fireEvent.click(rooms.getByRole('button', { name: 'Delete Kitchen' }));
		const dialog = within(screen.getByRole('dialog', { name: 'Delete room' }));
		expect(dialog.getByText(/1 device will have no room\. It keeps working\./)).toBeInTheDocument();
		expect(dialog.getByRole('button', { name: 'Cancel' })).toHaveFocus();
		await fireEvent.click(dialog.getByRole('button', { name: 'Delete' }));
		await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
		expect(rooms.queryByText('Kitchen', { selector: '.name' })).not.toBeInTheDocument();
		expect(within(await row('Kitchen satellite')).getByText('No room')).toBeInTheDocument();
		expect(mock.rooms.some((r) => r.id === 'room_kitchen')).toBe(false);
	});

	it('shows server errors at the field', async () => {
		render(Page);
		const rooms = await roomsSection();
		await fireEvent.click(rooms.getByRole('button', { name: 'Add room' }));
		const dialog = within(screen.getByRole('dialog', { name: 'Add room' }));
		await fireEvent.click(dialog.getByRole('button', { name: 'Save room' }));
		await waitFor(() =>
			expect(dialog.getByLabelText('Name')).toHaveAccessibleDescription(/1 to 80 characters/)
		);
	});

	it('shows the rooms even without devices', async () => {
		resetMock({ devices: [] });
		render(Page);
		await screen.findByRole('heading', { name: 'No devices yet' });
		expect(screen.getByRole('region', { name: 'Rooms' })).toBeInTheDocument();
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
		expect(screen.queryByRole('columnheader', { name: 'Status' })).not.toBeInTheDocument();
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
