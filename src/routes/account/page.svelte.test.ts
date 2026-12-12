import { fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { http, MOCK_OWNER, mock } from '../../mocks/handlers';
import { server } from '../../mocks/node';
import Page from './+page.svelte';

async function change(current: string, next: string, repeat = next) {
	await fireEvent.input(screen.getByLabelText('Current password'), { target: { value: current } });
	await fireEvent.input(screen.getByLabelText('New password'), { target: { value: next } });
	await fireEvent.input(screen.getByLabelText('Repeat new password'), {
		target: { value: repeat }
	});
	await fireEvent.click(screen.getByRole('button', { name: 'Change password' }));
}

describe('account page', () => {
	it('changes the password, confirms it and empties the form', async () => {
		render(Page);
		await change(MOCK_OWNER.password, 'a brand new password');
		await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Password changed'));
		expect(mock.owner?.password).toBe('a brand new password');
		expect(screen.getByLabelText('Current password')).toHaveValue('');
		expect(screen.getByLabelText('New password')).toHaveValue('');
	});

	it('shows the server error on a wrong current password', async () => {
		render(Page);
		await change('not my password', 'a brand new password');
		await waitFor(() =>
			expect(screen.getByLabelText('Current password')).toHaveAccessibleDescription(
				/Wrong password/
			)
		);
		expect(mock.owner?.password).toBe(MOCK_OWNER.password);
	});

	it('checks length and repeat before calling the server', async () => {
		render(Page);
		await change(MOCK_OWNER.password, 'short');
		expect(screen.getByLabelText('New password')).toHaveAccessibleDescription(/at least 10/);
		await change(MOCK_OWNER.password, 'a brand new password', 'something else');
		expect(screen.getByLabelText('Repeat new password')).toHaveAccessibleDescription(
			/do not match/
		);
		expect(mock.owner?.password).toBe(MOCK_OWNER.password);
	});

	it('asks for the current password', async () => {
		render(Page);
		await change('', 'a brand new password');
		expect(screen.getByLabelText('Current password')).toHaveAccessibleDescription(
			/Enter your current password/
		);
	});

	it('says so when the server cannot be reached', async () => {
		server.use(http.post('/auth/password', () => HttpResponse.error()));
		render(Page);
		await change(MOCK_OWNER.password, 'a brand new password');
		expect(await screen.findByRole('alert')).toHaveTextContent('Server not reachable');
	});
});
