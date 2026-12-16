import { defineConfig } from 'vitest/config';
import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { svelteTesting } from '@testing-library/svelte/vite';
import { msw } from 'msw/vite';

export default defineConfig({
	// The owner's homelab reverse proxy (HTTPS, so the microphone works there too).
	server: { allowedHosts: ['test1.lab.homelab'] },
	plugins: [
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			// SPA: one index.html for every route; alfred-server serves build/ and falls back to it.
			adapter: adapter({ fallback: 'index.html' })
		}),
		// Resolves Svelte's browser build in tests and cleans up rendered components after each test.
		svelteTesting(),
		// Serves the MSW worker script in pnpm dev only. apply: 'serve' because worker-only
		// mode would otherwise also copy the script into the production build.
		{ ...msw({ mode: 'worker-only' }), apply: 'serve' }
	],
	test: {
		expect: { requireAssertions: true },
		environment: 'jsdom',
		// jsdom resolves packages with the "browser" condition, which hides msw/node's
		// Node-only interceptors; inlining lets Vite resolve them instead.
		server: { deps: { inline: ['msw'] } },
		setupFiles: ['./vitest-setup.ts'],
		include: ['src/**/*.{test,spec}.{js,ts}']
	}
});
