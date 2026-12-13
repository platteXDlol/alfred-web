<script lang="ts">
	import { untrack } from 'svelte';
	import { api } from '#lib/api/client.ts';
	import type { components } from '#lib/api/schema.d.ts';
	import { SERVER_UNREACHABLE } from '#lib/auth.ts';
	import Dialog from '#lib/components/Dialog.svelte';
	import ErrorState from '#lib/components/ErrorState.svelte';
	import Field from '#lib/components/Field.svelte';

	type Provider = components['schemas']['Provider'];
	// Without a provider the dialog adds one, with a provider it edits it.
	type Props = {
		provider?: Provider;
		onsaved: (provider: Provider) => void;
		onremoved?: (id: string) => void;
		onclose: () => void;
	};
	let { provider, onsaved, onremoved, onclose }: Props = $props();

	const KINDS = [
		{ value: 'openai-compatible', label: 'OpenAI-compatible' },
		{ value: 'anthropic-compatible', label: 'Anthropic-compatible' }
	];

	let open = $state(true);

	// The dialog is created fresh for each open, so copying the props once is intended.
	const start = untrack(() => provider);
	let name = $state(start?.name ?? '');
	let kind = $state<Provider['kind']>(start?.kind ?? 'openai-compatible');
	let baseUrl = $state(start?.baseUrl ?? '');
	let apiKey = $state('');
	let removeKey = $state(false);
	let confirming = $state(false);
	let errors = $state<Record<string, string>>({});
	let failure = $state<{ title: string; text?: string }>();
	let busy = $state(false);

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		errors = {};
		failure = undefined;
		busy = true;
		try {
			// Only a typed key is sent: on update an empty string would delete the stored key.
			const key = apiKey && { apiKey };
			const { data, error } = start
				? await api.PATCH('/providers/{id}', {
						params: { path: { id: start.id } },
						body: { name, baseUrl, ...(removeKey ? { apiKey: null } : key) }
					})
				: await api.POST('/providers', { body: { name, kind, baseUrl, ...key } });
			if (data) {
				onsaved(data);
				open = false;
			} else if (error.fields) errors = error.fields;
			else failure = { title: error.message };
		} catch {
			failure = SERVER_UNREACHABLE;
		} finally {
			busy = false;
		}
	}

	async function remove(event: SubmitEvent) {
		event.preventDefault();
		if (!start) return;
		failure = undefined;
		busy = true;
		try {
			const { error, response } = await api.DELETE('/providers/{id}', {
				params: { path: { id: start.id } }
			});
			// 404: someone else removed it already, which is what the owner wanted.
			if (!error || response.status === 404) {
				onremoved?.(start.id);
				open = false;
			} else failure = { title: error.message };
		} catch {
			failure = SERVER_UNREACHABLE;
		} finally {
			busy = false;
		}
	}

	const showConfirm = (show: boolean) => () => {
		confirming = show;
		failure = undefined;
	};
	const focus = (element: HTMLElement) => element.focus();
</script>

<Dialog
	bind:open
	title={start ? 'Edit provider' : 'Add provider'}
	onsubmit={confirming ? remove : submit}
	{onclose}
>
	{#if start && confirming}
		<p>
			Remove {start.name}? Alfred can no longer use its models and voices. This cannot be undone.
		</p>
		{#if failure}<ErrorState title={failure.title} text={failure.text} />{/if}
	{:else}
		<Field
			label="Name"
			bind:value={name}
			autofocus
			error={errors.name}
			help="A name you will recognise later."
		/>
		{#if start}
			<div class="readonly">
				<span class="label">Kind</span>
				<span>{KINDS.find((k) => k.value === start.kind)?.label}</span>
				<span class="help">Cannot be changed. Add a new provider for another kind.</span>
			</div>
		{:else}
			<Field
				label="Kind"
				bind:value={kind}
				options={KINDS}
				error={errors.kind}
				help="Most local servers use the OpenAI format."
			/>
		{/if}
		<Field
			label="Base URL"
			bind:value={baseUrl}
			error={errors.baseUrl}
			help="For example http://192.168.1.20:11434/v1 for Ollama."
			inputmode="url"
			spellcheck="false"
		/>
		{#if start?.hasApiKey}
			<Field
				label="New API key"
				type="password"
				bind:value={apiKey}
				error={errors.apiKey}
				help="Leave empty to keep the stored key."
				autocomplete="off"
				disabled={removeKey}
			/>
			<label class="check">
				<input type="checkbox" bind:checked={removeKey} />Remove the stored key
			</label>
		{:else}
			<Field
				label="API key (optional)"
				type="password"
				bind:value={apiKey}
				error={errors.apiKey}
				help="Stored encrypted and never shown again. Leave empty for local servers."
				autocomplete="off"
			/>
		{/if}
		{#if failure}<ErrorState title={failure.title} text={failure.text} />{/if}
	{/if}

	{#snippet footer()}
		{#if start && confirming}
			<button class="btn" type="button" onclick={showConfirm(false)} {@attach focus}>Back</button>
			<button class="btn danger" type="submit" disabled={busy}>
				{busy ? 'Removing…' : 'Remove'}
			</button>
		{:else}
			{#if start}
				<button class="btn ghost remove" type="button" onclick={showConfirm(true)}>
					Remove provider
				</button>
			{/if}
			<button class="btn" type="button" onclick={() => (open = false)}>Cancel</button>
			<button class="btn primary" type="submit" disabled={busy}>
				{busy ? 'Saving…' : 'Save provider'}
			</button>
		{/if}
	{/snippet}
</Dialog>

<style>
	.remove,
	.remove:hover {
		margin-right: auto;
		color: var(--danger);
	}

	.readonly {
		display: grid;
		gap: 4px;
	}

	.label {
		font-weight: 500;
	}

	.help {
		font-size: 12.5px;
		color: var(--muted);
	}

	.check {
		display: flex;
		align-items: center;
		gap: 8px;
		min-height: 32px;
	}

	.check input {
		width: 16px;
		height: 16px;
		margin: 0;
		accent-color: var(--accent);
	}

	@media (pointer: coarse) {
		.check {
			min-height: 44px;
		}
	}
</style>
