import { render, screen } from '@testing-library/svelte';
import { describe, expect, it } from 'vitest';
import Page from './+page.svelte';

describe('start page', () => {
	it('shows the Alfred heading', () => {
		render(Page);
		expect(screen.getByRole('heading', { level: 1, name: 'Alfred' })).toBeInTheDocument();
	});
});
