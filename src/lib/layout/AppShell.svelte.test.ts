import { fireEvent, render, screen, within } from '@testing-library/svelte';
import { createRawSnippet } from 'svelte';
import { describe, expect, it } from 'vitest';
import AppShell from './AppShell.svelte';

const children = createRawSnippet(() => ({ render: () => '<p>Page content</p>' }));
const renderShell = (pathname = '/') => render(AppShell, { pathname, username: 'bruce', children });

describe('app shell', () => {
	it('renders the page content in the main area', () => {
		renderShell();
		expect(within(screen.getByRole('main')).getByText('Page content')).toBeInTheDocument();
	});

	it('marks Home as the current page', () => {
		renderShell('/');
		const rail = screen.getAllByRole('navigation', { name: 'Main' })[0];
		expect(within(rail).getByRole('link', { name: 'Home' })).toHaveAttribute(
			'aria-current',
			'page'
		);
	});

	it('links to Providers and marks it current on its page', () => {
		renderShell('/providers');
		const rail = screen.getAllByRole('navigation', { name: 'Main' })[0];
		const link = within(rail).getByRole('link', { name: 'Providers' });
		expect(link).toHaveAttribute('href', '/providers');
		expect(link).toHaveAttribute('aria-current', 'page');
	});

	it('links to Devices', () => {
		renderShell('/devices');
		const rail = screen.getAllByRole('navigation', { name: 'Main' })[0];
		const link = within(rail).getByRole('link', { name: 'Devices' });
		expect(link).toHaveAttribute('href', '/devices');
		expect(link).toHaveAttribute('aria-current', 'page');
	});

	it('links to Settings', () => {
		renderShell('/settings');
		const rail = screen.getAllByRole('navigation', { name: 'Main' })[0];
		const link = within(rail).getByRole('link', { name: 'Settings' });
		expect(link).toHaveAttribute('href', '/settings');
		expect(link).toHaveAttribute('aria-current', 'page');
	});

	it('links to Talk', () => {
		renderShell('/talk');
		const rail = screen.getAllByRole('navigation', { name: 'Main' })[0];
		const link = within(rail).getByRole('link', { name: 'Talk' });
		expect(link).toHaveAttribute('href', '/talk');
		expect(link).toHaveAttribute('aria-current', 'page');
	});

	it('links the memory and timings pages', () => {
		renderShell();
		const rail = screen.getAllByRole('navigation', { name: 'Main' })[0];
		expect(within(rail).getByRole('link', { name: 'Memory' })).toHaveAttribute('href', '/memory');
		expect(within(rail).getByRole('link', { name: 'Timings' })).toHaveAttribute('href', '/timings');
	});

	it('links the flashcards page', () => {
		renderShell();
		const rail = screen.getAllByRole('navigation', { name: 'Main' })[0];
		expect(within(rail).getByRole('link', { name: 'Flashcards' })).toHaveAttribute(
			'href',
			'/flashcards'
		);
	});

	it('opens the menu drawer and closes it again', async () => {
		renderShell();
		const drawer = screen.getByRole('dialog', { hidden: true });
		expect(drawer).toHaveAttribute('aria-label', 'Menu');
		expect(drawer).not.toHaveAttribute('open');

		await fireEvent.click(screen.getByRole('button', { name: 'Open menu' }));
		expect(drawer).toHaveAttribute('open');
		expect(within(drawer).getByRole('link', { name: 'Home' })).toBeInTheDocument();

		await fireEvent.click(within(drawer).getByRole('button', { name: 'Close menu' }));
		expect(drawer).not.toHaveAttribute('open');
	});

	it('closes the drawer when a link in it is used', async () => {
		renderShell();
		await fireEvent.click(screen.getByRole('button', { name: 'Open menu' }));
		const drawer = screen.getByRole('dialog', { name: 'Menu' });
		await fireEvent.click(within(drawer).getByRole('link', { name: 'Home' }));
		expect(drawer).not.toHaveAttribute('open');
	});

	it('has the account menu with the username', () => {
		renderShell();
		expect(screen.getByRole('button', { name: 'Account: bruce' })).toBeInTheDocument();
	});

	it('has the theme toggle', () => {
		renderShell();
		expect(screen.getByRole('group', { name: 'Theme' })).toBeInTheDocument();
	});
});
