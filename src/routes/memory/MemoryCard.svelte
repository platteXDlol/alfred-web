<script lang="ts">
	import CircleCheck from '@lucide/svelte/icons/circle-check';
	import { untrack } from 'svelte';
	import { api } from '#lib/api/client.ts';
	import type { components } from '#lib/api/schema.d.ts';
	import { SERVER_UNREACHABLE } from '#lib/auth.ts';
	import ErrorState from '#lib/components/ErrorState.svelte';

	type MemoryFile = components['schemas']['MemoryFile'];
	type Props = { file: MemoryFile; title: string; help: string };
	let { file, title, help }: Props = $props();
	const id = $props.id();
	const name = untrack(() => (file.file === 'user' ? 'USER.md' : 'MEMORY.md'));

	// Created once after loading; later saves update stored, so copying once is intended.
	let stored = $state(untrack(() => file));
	let content = $state(untrack(() => file.content));
	const size = $derived(new TextEncoder().encode(content).length);
	const dirty = $derived(content !== stored.content);
	let failure = $state<{ title: string; text?: string }>();
	let busy = $state(false);
	let saved = $state(false);

	async function save(event: SubmitEvent) {
		event.preventDefault();
		failure = undefined;
		saved = false;
		busy = true;
		try {
			const { data, error } = await api.PUT('/memory/{file}', {
				params: { path: { file: stored.file } },
				body: { content }
			});
			if (data) {
				stored = data;
				saved = true;
			} else failure = { title: error.message };
		} catch {
			failure = SERVER_UNREACHABLE;
		} finally {
			busy = false;
		}
	}
</script>

<section aria-labelledby="{id}-title">
	<h2 id="{id}-title">{title}</h2>
	<form novalidate onsubmit={save}>
		<label for="{id}-text">{name}</label>
		<textarea
			id="{id}-text"
			bind:value={content}
			rows="10"
			spellcheck="false"
			aria-describedby="{id}-size {id}-help"></textarea>
		<div class="bar" class:over={size > stored.limitBytes} aria-hidden="true">
			<span style:width="{Math.min(100, (size / stored.limitBytes) * 100)}%"></span>
		</div>
		<p class="size" id="{id}-size">
			{size} of {stored.limitBytes} bytes{#if size > stored.limitBytes}. {size - stored.limitBytes} bytes
				over the limit: it can only be saved if it gets shorter.{/if}
		</p>
		<p class="help" id="{id}-help">{help}</p>
		{#if failure}<ErrorState title={failure.title} text={failure.text} />{/if}
		<div class="actions">
			<button class="btn primary" type="submit" aria-label="Save {name}" disabled={busy || !dirty}>
				{busy ? 'Saving…' : 'Save'}
			</button>
			<span role="status" class="saved">
				{#if saved && !dirty}<CircleCheck size={16} aria-hidden="true" />Saved{/if}
			</span>
		</div>
	</form>
</section>

<style>
	/* start: cards share a row height, so a grid would spread the extra height between its rows. */
	section,
	form {
		align-content: start;
	}

	section {
		display: grid;
		gap: 12px;
		padding: 16px;
		border: 1px solid var(--border);
		border-radius: 8px;
	}

	h2 {
		margin: 0;
		font-size: 16px;
	}

	form {
		display: grid;
		gap: 8px;
	}

	label {
		font-weight: 500;
	}

	textarea {
		width: 100%;
		min-height: 180px;
		padding: 8px 10px;
		border: 1px solid var(--control);
		border-radius: 6px;
		background: var(--bg);
		font-family: ui-monospace, monospace;
		font-size: 13px;
		resize: vertical;
	}

	.bar {
		height: 6px;
		border-radius: 3px;
		background: var(--border);
		overflow: hidden;
	}

	.bar span {
		display: block;
		height: 100%;
		background: var(--accent);
	}

	.bar.over span {
		background: var(--danger);
	}

	p {
		margin: 0;
		font-size: 12.5px;
	}

	.help {
		color: var(--muted);
	}

	.actions {
		display: flex;
		align-items: center;
		gap: 12px;
		margin-top: 4px;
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
