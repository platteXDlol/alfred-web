import { describe, expect, it } from 'vitest';
import { timeAgo } from './time';

const now = Date.parse('2026-12-08T12:00:00Z');
const ago = (ms: number) => new Date(now - ms).toISOString();
const MIN = 60_000;

describe('timeAgo', () => {
	it.each([
		[ago(20_000), 'just now'],
		[ago(MIN), '1 min ago'],
		[ago(59 * MIN), '59 min ago'],
		[ago(60 * MIN), '1 h ago'],
		[ago(23 * 60 * MIN), '23 h ago'],
		[ago(24 * 60 * MIN), '1 day ago'],
		[ago(29 * 24 * 60 * MIN), '29 days ago'],
		// A clock that is a bit ahead must not say "in 1 min".
		[ago(-30_000), 'just now']
	])('%s → %s', (iso, text) => {
		expect(timeAgo(iso, now)).toBe(text);
	});

	it('shows the date after 30 days', () => {
		expect(timeAgo('2026-10-01T12:00:00Z', now)).toBe(
			new Date('2026-10-01T12:00:00Z').toLocaleDateString()
		);
	});
});
