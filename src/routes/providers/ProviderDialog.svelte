<script lang="ts">
	import X from '@lucide/svelte/icons/x';
	import { onMount } from 'svelte';
	import { api } from '#lib/api/client.ts';
	import type { components } from '#lib/api/schema.d.ts';
	import { SERVER_UNREACHABLE } from '#lib/auth.ts';
	import ErrorState from '#lib/components/ErrorState.svelte';
	import Field from '#lib/components/Field.svelte';

	type Provider = components['schemas']['Provider'];
	type Props = { onsaved: (provider: Provider) => void; onclose: () => void };
	let { onsaved, onclose }: Props = $props();

	const KINDS = [
		{ value: 'openai-compatible', label: 'OpenAI-compatible' },
		{ value: 'anthropic-compatible', label: 'Anthropic-compatible' }
	];

	let dialog: HTMLDialogElement;
	const titleId = $props.id();
	onMount(() => dialog.showModal());

	let name = $state('');
	let kind = $state<Provider['kind']>('openai-compatible');
	let baseUrl = $state('');
	let apiKey = $state('');
	let errors = $state<Record<string, string>>({});
	let failure = $state<{ title: string; text?: string }>();
	let busy = $state(false);

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		errors = {};
		failure = undefined;
		busy = true;
		try {
			const { data, error } = await api.POST('/providers', {
				body: { name, kind, baseUrl, ...(apiKey && { apiKey }) }
			});
			if (data) {
				onsaved(data);
				dialog.close();
			} else if (error.fields) errors = error.fields;
			else failure = { title: error.message };
		} catch {
			failure = SERVER_UNREACHABLE;
		} finally {
			busy = false;
		}
	}
</script>

<!-- No close on backdrop click: a stray click must not throw away what was typed. -->
<dialog bind:this={dialog} aria-labelledby={titleId} {onclose}>
	<form novalidate onsubmit={submit}>
		<div class="head">
			<h2 id={titleId}>Add provider</h2>
			<button class="btn ghost" type="button" aria-label="Close" onclick={() => dialog.close()}>
				<X size={16} aria-hidden="true" />
			</button>
		</div>
		<div class="body">
			<Field
				label="Name"
				bind:value={name}
				error={errors.name}
				help="A name you will recognise later."
			/>
			<Field
				label="Kind"
				bind:value={kind}
				options={KINDS}
				error={errors.kind}
				help="Most local servers use the OpenAI format."
			/>
			<Field
				label="Base URL"
				bind:value={baseUrl}
				error={errors.baseUrl}
				help="For example http://192.168.1.20:11434/v1 for Ollama."
				inputmode="url"
				spellcheck="false"
			/>
			<Field
				label="API key (optional)"
				type="password"
				bind:value={apiKey}
				error={errors.apiKey}
				help="Stored encrypted and never shown again. Leave empty for local servers."
				autocomplete="off"
			/>
			{#if failure}<ErrorState title={failure.title} text={failure.text} />{/if}
		</div>
		<div class="foot">
			<button class="btn" type="button" onclick={() => dialog.close()}>Cancel</button>
			<button class="btn primary" type="submit" disabled={busy}>
				{busy ? 'Saving…' : 'Save provider'}
			</button>
		</div>
	</form>
</dialog>

<style>
	dialog {
		width: min(480px, calc(100vw - 32px));
		padding: 0;
		border: 1px solid var(--border);
		border-radius: 8px;
		background: var(--bg);
		color: var(--text);
	}

	dialog::backdrop {
		background: rgb(0 0 0 / 0.4);
	}

	.head,
	.foot {
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 12px 16px;
	}

	.head {
		justify-content: space-between;
		border-bottom: 1px solid var(--border);
	}

	.body {
		display: grid;
		gap: 16px;
		padding: 16px;
	}

	.foot {
		justify-content: end;
		border-top: 1px solid var(--border);
		background: var(--rail);
	}

	/* Phones: the dialog fills the screen and only the fields scroll. */
	@media (max-width: 767px) {
		dialog {
			width: 100%;
			max-width: 100%;
			height: 100%;
			max-height: 100%;
			margin: 0;
			border: 0;
			border-radius: 0;
		}

		form {
			display: flex;
			flex-direction: column;
			height: 100%;
		}

		.body {
			flex: 1;
			align-content: start;
			overflow-y: auto;
		}
	}
</style>
