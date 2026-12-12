import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Read from disk: Vitest hands CSS imports to tests as empty strings, even with ?raw.
const css = readFileSync('src/app.css', 'utf8');

// Reads `--name: #rrggbb;` pairs from the first block whose selector matches.
function tokens(selector: string): Record<string, string> {
	const block = css.match(new RegExp(`${selector}\\s*\\{([^}]*)\\}`))?.[1] ?? '';
	return Object.fromEntries(
		[...block.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/gi)].map((m) => [m[1], m[2]])
	);
}

// WCAG 2 relative luminance and contrast ratio.
function luminance(hex: string): number {
	const [r, g, b] = [1, 3, 5].map((i) => {
		const c = parseInt(hex.slice(i, i + 2), 16) / 255;
		return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: string, b: string): number {
	const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
	return (hi + 0.05) / (lo + 0.05);
}

const text = ['text', 'muted', 'accent', 'danger', 'success'];
const surfaces = ['bg', 'rail', 'subtle'];
const pairs: [string, string, number][] = [
	...text.flatMap((t) => surfaces.map((s): [string, string, number] => [t, s, 4.5])),
	['onAccent', 'accent', 4.5],
	['control', 'bg', 3],
	['accent', 'bg', 3]
];

describe.each([
	['light', ':root'],
	['dark', ":root\\[data-theme='dark'\\]"]
])('%s colour tokens', (_, selector) => {
	const t = tokens(selector);

	it.each(pairs)('%s on %s meets %s:1', (fg, bg, min) => {
		expect(t[fg], `--${fg}`).toBeDefined();
		expect(t[bg], `--${bg}`).toBeDefined();
		expect(contrast(t[fg], t[bg])).toBeGreaterThanOrEqual(min);
	});
});
