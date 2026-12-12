export type Theme = 'system' | 'light' | 'dark';

const KEY = 'theme';

export function loadTheme(): Theme {
	try {
		const saved = localStorage.getItem(KEY);
		return saved === 'light' || saved === 'dark' ? saved : 'system';
	} catch {
		return 'system'; // storage blocked, e.g. by privacy settings
	}
}

export function saveTheme(theme: Theme): void {
	try {
		localStorage.setItem(KEY, theme);
	} catch {
		// storage blocked: the choice lasts until the page is reloaded
	}
}

export const osDarkMode = () => matchMedia('(prefers-color-scheme: dark)');

// Same rule as the inline script in src/app.html, which runs before the first paint.
export function applyTheme(theme: Theme): void {
	const dark = theme === 'dark' || (theme === 'system' && osDarkMode().matches);
	document.documentElement.dataset.theme = dark ? 'dark' : 'light';
}
