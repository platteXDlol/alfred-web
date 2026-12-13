<script lang="ts">
	import CircleCheck from '@lucide/svelte/icons/circle-check';
	import type { Snippet } from 'svelte';
	import { api } from '#lib/api/client.ts';
	import type { components } from '#lib/api/schema.d.ts';
	import { SERVER_UNREACHABLE } from '#lib/auth.ts';
	import ErrorState from '#lib/components/ErrorState.svelte';

	type Settings = components['schemas']['Settings'];
	// One tab of the settings page: its own form and Save button, sending only its fields.
	type Props = {
		title: string; // names the Save button; the tab shows the heading
		intro: string;
		dirty: boolean;
		// Client-side checks before sending; returns field errors keyed like the server's.
		validate?: () => Record<string, string>;
		body: () => components['schemas']['SettingsPatch'];
		onsaved: (settings: Settings) => void;
		children: Snippet<[errors: Record<string, string>]>;
		// Shown next to the Save button, e.g. a connection test.
		extra?: Snippet;
	};
	let { title, intro, dirty, validate, body, onsaved, children, extra }: Props = $props();

	let errors = $state<Record<string, string>>({});
	let failure = $state<{ title: string; text?: string }>();
	let busy = $state(false);
	let saved = $state(false);

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		failure = undefined;
		saved = false;
		errors = validate?.() ?? {};
		if (Object.keys(errors).length) return;
		busy = true;
		try {
			const { data, error } = await api.PATCH('/settings', { body: body() });
			if (data) {
				onsaved(data);
				saved = true;
			} else if (error.fields) errors = error.fields;
			else failure = { title: error.message };
		} catch {
			failure = SERVER_UNREACHABLE;
		} finally {
			busy = false;
		}
	}
</script>

<form novalidate onsubmit={submit}>
	<p class="muted">{intro}</p>
	{@render children(errors)}
	{#if failure}<ErrorState title={failure.title} text={failure.text} />{/if}
	<div class="actions">
		<button class="btn primary" type="submit" aria-label="Save {title}" disabled={busy || !dirty}>
			{busy ? 'Saving…' : 'Save'}
		</button>
		<span role="status" class="saved">
			{#if saved && !dirty}<CircleCheck size={16} aria-hidden="true" />Saved{/if}
		</span>
		{@render extra?.()}
	</div>
</form>

<style>
	form {
		display: grid;
		gap: 16px;
		max-width: var(--form-width, 560px);
	}

	form > p {
		margin: 0;
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 12px;
	}

	.saved {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		color: var(--success);
	}

	.saved:empty {
		display: none;
	}
</style>
