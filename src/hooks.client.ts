import type { ClientInit } from '@sveltejs/kit/hooks';

// pnpm dev answers API calls from the contract mocks, so no backend is needed.
// import.meta.env.DEV is false in pnpm build, so the mocks are not part of the production bundle.
export const init: ClientInit = async () => {
	if (import.meta.env.DEV) {
		const { worker } = await import('./mocks/browser');
		await worker.start({ onUnhandledFrame: 'warn' });
	}
};
