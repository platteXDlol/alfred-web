// Adds DOM matchers such as toBeInTheDocument() to expect.
import '@testing-library/jest-dom/vitest';
import { afterAll, afterEach } from 'vitest';
import { server } from './src/mocks/node';

// Listen before test files are imported: openapi-fetch keeps the fetch it sees at createClient().
server.listen({ onUnhandledFrame: 'error' });
afterEach(() => server.resetHandlers());
afterAll(() => server.close());
