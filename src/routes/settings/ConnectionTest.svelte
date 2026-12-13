<script lang="ts">
	import CircleAlert from '@lucide/svelte/icons/circle-alert';
	import CircleCheck from '@lucide/svelte/icons/circle-check';
	import { api } from '#lib/api/client.ts';
	import type { components } from '#lib/api/schema.d.ts';

	type TestResult = components['schemas']['TestResult'];
	// The server tests the saved values, so unsaved changes block the test.
	type Props = {
		path: '/settings/home-assistant/test' | '/settings/search/test';
		name: string;
		dirty: boolean;
	};
	let { path, name, dirty }: Props = $props();

	let result = $state<TestResult | 'running'>();

	async function run() {
		result = 'running';
		try {
			const { data, error } = await api.POST(path);
			result = data ?? { ok: false, message: error.message };
		} catch {
			result = { ok: false, message: 'Test failed: server not reachable.' };
		}
	}
</script>

<button
	class="btn"
	type="button"
	aria-label="Test {name}"
	disabled={dirty || result === 'running'}
	onclick={run}
>
	Test
</button>
<div class="status" aria-live="polite">
	{#if dirty}
		<span class="muted">Save first to test the new values.</span>
	{:else if result === 'running'}
		<span class="muted">Testing…</span>
	{:else if result}
		<span class={result.ok ? 'ok' : 'fail'}>
			{#if result.ok}
				<CircleCheck size={14} aria-hidden="true" />
			{:else}
				<CircleAlert size={14} aria-hidden="true" />
			{/if}
			{result.message}
		</span>
	{/if}
</div>

<style>
	.status {
		flex-basis: 100%;
		font-size: 12.5px;
	}

	.status:empty {
		display: none;
	}

	span {
		display: inline-flex;
		align-items: start;
		gap: 5px;
	}

	span :global(svg) {
		flex: none;
		margin-top: 2px;
	}

	.ok {
		color: var(--success);
	}

	.fail {
		color: var(--danger);
	}
</style>
