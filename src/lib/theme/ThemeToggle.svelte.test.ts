import { fireEvent, render, screen } from '@testing-library/svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ThemeToggle from './ThemeToggle.svelte';

// A controllable stand-in for the OS dark-mode setting.
function fakeOsDarkMode(matches: boolean) {
	const mq = Object.assign(new EventTarget(), { matches });
	vi.stubGlobal('matchMedia', () => mq);
	return (dark: boolean) => {
		mq.matches = dark;
		mq.dispatchEvent(new Event('change'));
	};
}

const theme = () => document.documentElement.dataset.theme;

afterEach(() => {
	localStorage.clear();
	delete document.documentElement.dataset.theme;
	vi.unstubAllGlobals();
});

describe('theme toggle', () => {
	it('switches to dark and remembers the choice', async () => {
		fakeOsDarkMode(false);
		render(ThemeToggle);
		await fireEvent.click(screen.getByRole('radio', { name: 'Dark' }));
		expect(theme()).toBe('dark');
		expect(localStorage.getItem('theme')).toBe('dark');
	});

	it('restores the saved choice', () => {
		fakeOsDarkMode(true);
		localStorage.setItem('theme', 'light');
		render(ThemeToggle);
		expect(screen.getByRole('radio', { name: 'Light' })).toBeChecked();
		expect(theme()).toBe('light');
	});

	it('follows the OS setting on System, also when it changes', () => {
		const setOsDark = fakeOsDarkMode(true);
		render(ThemeToggle);
		expect(screen.getByRole('radio', { name: 'System' })).toBeChecked();
		expect(theme()).toBe('dark');
		setOsDark(false);
		expect(theme()).toBe('light');
	});

	it('ignores OS changes once Light or Dark is chosen', async () => {
		const setOsDark = fakeOsDarkMode(false);
		render(ThemeToggle);
		await fireEvent.click(screen.getByRole('radio', { name: 'Light' }));
		setOsDark(true);
		expect(theme()).toBe('light');
	});
});
