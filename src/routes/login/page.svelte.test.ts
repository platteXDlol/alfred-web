import { fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { goto } from '$app/navigation';
import { http, MOCK_OWNER, mock, resetMock } from '../../mocks/handlers';
import { server } from '../../mocks/node';
import Page from './+page.svelte';

vi.mock('$app/navigation', () => ({ goto: vi.fn() }));

async function logIn(username: string, password: string) {
	await fireEvent.input(screen.getByLabelText('Username'), { target: { value: username } });
	await fireEvent.input(screen.getByLabelText('Password'), { target: { value: password } });
	await fireEvent.click(screen.getByRole('button', { name: 'Log in' }));
}

beforeEach(() => {
	resetMock({ loggedIn: false });
	vi.mocked(goto).mockClear();
});

describe('login page', () => {
	it('logs in and opens Home', async () => {
		render(Page);
		await logIn(MOCK_OWNER.username, MOCK_OWNER.password);
		await waitFor(() => expect(goto).toHaveBeenCalledWith('/', { invalidateAll: true }));
		expect(mock.loggedIn).toBe(true);
	});

	it('says so on a wrong password, keeps the username and clears the password', async () => {
		render(Page);
		await logIn(MOCK_OWNER.username, 'wrong password');
		expect(await screen.findByRole('alert')).toHaveTextContent('Wrong username or password.');
		expect(screen.getByLabelText('Username')).toHaveValue(MOCK_OWNER.username);
		expect(screen.getByLabelText('Password')).toHaveValue('');
		expect(goto).not.toHaveBeenCalled();
	});

	it('shows the server message after too many failed attempts', async () => {
		resetMock({ loggedIn: false, failedLogins: 10 });
		render(Page);
		await logIn(MOCK_OWNER.username, MOCK_OWNER.password);
		expect(await screen.findByRole('alert')).toHaveTextContent('Too many failed logins');
	});

	it('asks for both fields before calling the server', async () => {
		render(Page);
		await logIn('', '');
		expect(screen.getByLabelText('Username')).toHaveAccessibleDescription(/Enter your username/);
		expect(screen.getByLabelText('Password')).toHaveAccessibleDescription(/Enter your password/);
		expect(mock.failedLogins).toBe(0);
	});

	it('says so when the server cannot be reached', async () => {
		server.use(http.post('/auth/login', () => HttpResponse.error()));
		render(Page);
		await logIn(MOCK_OWNER.username, MOCK_OWNER.password);
		expect(await screen.findByRole('alert')).toHaveTextContent('Server not reachable');
	});
});
