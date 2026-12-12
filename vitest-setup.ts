// Adds DOM matchers such as toBeInTheDocument() to expect.
import '@testing-library/jest-dom/vitest';
import { afterAll, afterEach } from 'vitest';
import { resetMock } from './src/mocks/handlers';
import { server } from './src/mocks/node';

// Listen before test files are imported: openapi-fetch keeps the fetch it sees at createClient().
server.listen({ onUnhandledFrame: 'error' });
afterEach(() => {
	server.resetHandlers();
	resetMock();
});
afterAll(() => server.close());

// jsdom has no modal <dialog> support yet; enough of it for open/close tests.
if (!('showModal' in HTMLDialogElement.prototype)) {
	Object.assign(HTMLDialogElement.prototype, {
		showModal(this: HTMLDialogElement) {
			this.open = true;
		},
		close(this: HTMLDialogElement) {
			this.open = false;
			this.dispatchEvent(new Event('close'));
		}
	});
}
