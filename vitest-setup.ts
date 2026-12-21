// Adds DOM matchers such as toBeInTheDocument() to expect.
import '@testing-library/jest-dom/vitest';
import { Blob as NodeBlob, File as NodeFile } from 'node:buffer';
import { createRequire } from 'node:module';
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

// Uploads, test only. Node's fetch (undici) checks Blob and File against the globals, which jsdom
// replaces, and Vitest's own jsdom FormData conversion (vitest 5.1.2, jsdom 31.2) sends files empty
// and without their name. So form data is converted here, with Node's classes for the moment.
function withNodeFiles<T>(run: () => T): T {
	const jsdom = { Blob: globalThis.Blob, File: globalThis.File };
	Object.assign(globalThis, { Blob: NodeBlob, File: NodeFile });
	try {
		return run();
	} finally {
		Object.assign(globalThis, jsdom);
	}
}

// eslint-disable-next-line @typescript-eslint/unbound-method -- called with .call(this) below
const parseFormData = Request.prototype.formData;
Request.prototype.formData = async function (this: Request) {
	// The parser checks parts while it reads, so the swap lasts until it is done.
	const jsdom = { Blob: globalThis.Blob, File: globalThis.File };
	Object.assign(globalThis, { Blob: NodeBlob, File: NodeFile });
	try {
		return await parseFormData.call(this);
	} finally {
		Object.assign(globalThis, jsdom);
	}
};

const { implForWrapper } = createRequire(import.meta.url)('jsdom/lib/generated/idl/utils.js') as {
	implForWrapper: (blob: Blob) => { _bytes: Uint8Array };
};
const NodeFormData = (
	await new Request('http://x', {
		method: 'POST',
		body: 'a=1',
		headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
	}).formData()
).constructor as typeof FormData;
const VitestRequest = globalThis.Request;
globalThis.Request = class extends VitestRequest {
	constructor(input: RequestInfo | URL, init?: RequestInit) {
		const body = init?.body;
		if (body instanceof FormData && body.constructor !== NodeFormData) {
			const form = withNodeFiles(() => {
				const f = new NodeFormData();
				body.forEach((value, key) => {
					if (typeof value === 'string') return f.append(key, value);
					const bytes = Uint8Array.from(implForWrapper(value)._bytes);
					f.append(key, new NodeFile([bytes], value.name, { type: value.type }) as unknown as File);
				});
				return f;
			});
			init = { ...init, body: form };
		}
		super(input, init);
	}
};
