import { fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { goto } from '$app/navigation';
import { mock } from '../../mocks/handlers';
import AccountMenu from './AccountMenu.svelte';

vi.mock('$app/navigation', () => ({ goto: vi.fn() }));

const toggle = () => screen.getByRole('button', { name: /bruce/ });

beforeEach(() => vi.mocked(goto).mockClear());

describe('account menu', () => {
	it('opens to offer Change password and Log out', async () => {
		render(AccountMenu, { username: 'bruce' });
		expect(toggle()).toHaveAttribute('aria-expanded', 'false');
		expect(screen.queryByRole('link', { name: 'Change password' })).not.toBeInTheDocument();

		await fireEvent.click(toggle());
		expect(toggle()).toHaveAttribute('aria-expanded', 'true');
		expect(screen.getByRole('link', { name: 'Change password' })).toHaveAttribute(
			'href',
			'/account'
		);
		expect(screen.getByRole('button', { name: 'Log out' })).toBeInTheDocument();
	});

	it('closes on Escape and puts focus back on its button', async () => {
		render(AccountMenu, { username: 'bruce' });
		await fireEvent.click(toggle());
		await fireEvent.keyDown(screen.getByRole('link', { name: 'Change password' }), {
			key: 'Escape'
		});
		expect(toggle()).toHaveAttribute('aria-expanded', 'false');
		expect(toggle()).toHaveFocus();
	});

	it('closes on a click outside', async () => {
		render(AccountMenu, { username: 'bruce' });
		await fireEvent.click(toggle());
		await fireEvent.click(document.body);
		expect(toggle()).toHaveAttribute('aria-expanded', 'false');
	});

	it('logs out and opens the login page', async () => {
		render(AccountMenu, { username: 'bruce' });
		await fireEvent.click(toggle());
		await fireEvent.click(screen.getByRole('button', { name: 'Log out' }));
		await waitFor(() => expect(goto).toHaveBeenCalledWith('/login', { invalidateAll: true }));
		expect(mock.loggedIn).toBe(false);
	});
});
