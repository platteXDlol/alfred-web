import { fireEvent, render, screen } from '@testing-library/svelte';
import { createRawSnippet } from 'svelte';
import { describe, expect, it, vi } from 'vitest';
import EmptyState from './EmptyState.svelte';
import ErrorState from './ErrorState.svelte';
import Loading from './Loading.svelte';

describe('EmptyState', () => {
	it('shows a title, a sentence and an optional action', () => {
		const children = createRawSnippet(() => ({
			render: () => '<button>Create pairing code</button>'
		}));
		render(EmptyState, {
			title: 'No devices yet',
			text: 'Pair a speaker to talk to Alfred in a room.',
			children
		});
		expect(screen.getByRole('heading', { name: 'No devices yet' })).toBeInTheDocument();
		expect(screen.getByText('Pair a speaker to talk to Alfred in a room.')).toBeInTheDocument();
		expect(screen.getByRole('button', { name: 'Create pairing code' })).toBeInTheDocument();
	});
});

describe('Loading', () => {
	it('is announced to screen readers as busy', () => {
		render(Loading);
		const status = screen.getByRole('status');
		expect(status).toHaveAttribute('aria-busy', 'true');
		expect(status).toHaveTextContent('Loading');
	});
});

describe('ErrorState', () => {
	it('shows an alert with the message', () => {
		render(ErrorState, { title: 'Server not reachable', text: 'Check that Alfred is running.' });
		const alert = screen.getByRole('alert');
		expect(alert).toHaveTextContent('Server not reachable');
		expect(alert).toHaveTextContent('Check that Alfred is running.');
	});

	it('calls onretry when Retry is pressed', async () => {
		const onretry = vi.fn();
		render(ErrorState, { title: 'Server not reachable', onretry });
		await fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
		expect(onretry).toHaveBeenCalledOnce();
	});

	it('has no Retry button without onretry', () => {
		render(ErrorState, { title: 'Server not reachable' });
		expect(screen.queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument();
	});
});
