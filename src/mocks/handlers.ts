import { createOpenApiHttp } from 'openapi-msw';
import type { paths } from '../lib/api/schema';

// Typed against the contract: wrong paths, params or response bodies fail the type check.
export const http = createOpenApiHttp<paths>({ baseUrl: '/api/v1' });

export const handlers = [
	http.get('/health', ({ response }) =>
		response(200).json({ status: 'ok', version: '0.1.0', protocolVersion: '0.1.0' })
	)
];
