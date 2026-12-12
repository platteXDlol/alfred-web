import { fireEvent, render, screen } from '@testing-library/svelte';
import { HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { http } from '../mocks/handlers';
import { server } from '../mocks/node';
import Page from './+page.svelte';

describe('start page', () => {
	it('shows the Alfred heading', () => {
		render(Page);
		expect(screen.getByRole('heading', { level: 1, name: 'Alfred' })).toBeInTheDocument();
	});

	it('shows the server version from the health check', async () => {
		render(Page);
		expect(await screen.findByText('Server version 0.1.0')).toBeInTheDocument();
	});

	it('says so when the server cannot be reached', async () => {
		server.use(http.get('/health', () => HttpResponse.error()));
		render(Page);
		expect(await screen.findByText('Server not reachable')).toBeInTheDocument();
	});

	it('shows a loading state while it waits for the server', () => {
		render(Page);
		expect(screen.getByRole('status')).toHaveTextContent('Loading');
	});

	it('checks again when Retry is pressed', async () => {
		server.use(http.get('/health', () => HttpResponse.error(), { once: true }));
		render(Page);
		await fireEvent.click(await screen.findByRole('button', { name: 'Retry' }));
		expect(await screen.findByText('Server version 0.1.0')).toBeInTheDocument();
	});
});
