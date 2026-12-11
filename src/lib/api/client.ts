import createClient from 'openapi-fetch';
import type { paths } from './schema';

// alfred-server serves the dashboard and the API from the same origin.
// Absolute URL because Node's fetch (used in tests) rejects relative ones.
export const api = createClient<paths>({ baseUrl: new URL('/api/v1', location.origin).href });
