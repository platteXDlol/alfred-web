<script lang="ts">
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import CircleAlert from '@lucide/svelte/icons/circle-alert';
	import CircleCheck from '@lucide/svelte/icons/circle-check';
	import Plus from '@lucide/svelte/icons/plus';
	import Server from '@lucide/svelte/icons/server';
	import { api } from '#lib/api/client.ts';
	import type { components } from '#lib/api/schema.d.ts';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import ErrorState from '#lib/components/ErrorState.svelte';
	import Loading from '#lib/components/Loading.svelte';
	import ProviderDialog from './ProviderDialog.svelte';

	type Provider = components['schemas']['Provider'];
	type TestResult = components['schemas']['ProviderTestResult'];

	const KIND_LABEL: Record<Provider['kind'], string> = {
		'openai-compatible': 'OpenAI-compatible',
		'anthropic-compatible': 'Anthropic-compatible'
	};

	let providers = $state<Provider[]>();
	let loadFailed = $state(false);

	async function load() {
		loadFailed = false;
		providers = undefined;
		try {
			const { data } = await api.GET('/providers');
			if (!data) throw new Error('listing providers failed');
			providers = data;
		} catch {
			loadFailed = true;
		}
	}
	void load();

	// undefined: closed; {}: add; { provider }: edit.
	let dialog = $state<{ provider?: Provider }>();

	function saved(provider: Provider) {
		if (!providers) return;
		const index = providers.findIndex((p) => p.id === provider.id);
		if (index < 0) providers.push(provider);
		else providers[index] = provider;
		// Address or key may have changed, so an old test result no longer applies.
		delete tests[provider.id];
	}

	function removed(id: string) {
		providers = providers?.filter((p) => p.id !== id);
	}

	// Test results live only for this visit: the server does not store them.
	let tests = $state<Record<string, TestResult | 'running'>>({});
	let expanded = $state<Record<string, boolean>>({});

	const failed = (message: string): TestResult => ({ ok: false, message, models: [], voices: [] });
	const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

	async function runTest(id: string) {
		tests[id] = 'running';
		expanded[id] = false;
		try {
			const { data, error } = await api.POST('/providers/{id}/test', { params: { path: { id } } });
			tests[id] = data ?? failed(error.message);
		} catch {
			tests[id] = failed('Test failed: server not reachable.');
		}
	}
</script>

{#if dialog}
	<ProviderDialog
		provider={dialog.provider}
		onsaved={saved}
		onremoved={removed}
		onclose={() => (dialog = undefined)}
	/>
{/if}

{#snippet list(title: string, items: string[], none: string)}
	<div>
		<h2 class="sub">{title}</h2>
		{#if items.length}
			<ul class="mono">
				{#each items as item (item)}<li>{item}</li>{/each}
			</ul>
		{:else}
			<p class="sub">{none}</p>
		{/if}
	</div>
{/snippet}

<svelte:head>
	<title>Providers · Alfred</title>
</svelte:head>

<div class="head">
	<div>
		<h1>Providers</h1>
		<p class="muted">Servers Alfred uses for language, speech recognition and voice.</p>
	</div>
	{#if providers?.length}
		<button class="btn primary" type="button" onclick={() => (dialog = {})}>
			<Plus size={16} aria-hidden="true" />Add provider
		</button>
	{/if}
</div>

{#if loadFailed}
	<ErrorState
		title="Could not load providers"
		text="Check that Alfred is running, then try again."
		onretry={load}
	/>
{:else if !providers}
	<Loading />
{:else if providers.length === 0}
	<EmptyState
		icon={Server}
		title="No providers yet"
		text="Add the server that runs your language model, for example Ollama on your network."
	>
		<button class="btn primary" type="button" onclick={() => (dialog = {})}>
			<Plus size={16} aria-hidden="true" />Add provider
		</button>
	</EmptyState>
{:else}
	<!-- Below 768 px every row becomes a stacked block (see docs/DESIGN.md). -->
	<div class="table-wrap">
		<table>
			<thead>
				<tr>
					<th>Name</th>
					<th>Address</th>
					<th>API key</th>
					<th>Last test</th>
					<th><span class="sr-only">Actions</span></th>
				</tr>
			</thead>
			<tbody>
				{#each providers as provider (provider.id)}
					{@const test = tests[provider.id]}
					{@const result = typeof test === 'object' ? test : undefined}
					<tr>
						<td>
							<div class="name">{provider.name}</div>
							<div class="sub">{KIND_LABEL[provider.kind]}</div>
						</td>
						<td class="mono">{provider.baseUrl}</td>
						<td class="sub">
							<span class="cell-label">API key:</span>
							{provider.hasApiKey ? 'Saved' : 'None'}
						</td>
						<td>
							<div class="status" aria-live="polite">
								{#if test === 'running'}
									<span class="sub">Testing…</span>
								{:else if result?.ok}
									<span class="ok">
										<CircleCheck size={14} aria-hidden="true" />Connected · {count(
											result.models.length,
											'model'
										)}, {count(result.voices.length, 'voice')}
									</span>
								{:else if result}
									<span class="fail">
										<CircleAlert size={14} aria-hidden="true" />{result.message}
									</span>
								{:else}
									<span class="sub">Not tested yet</span>
								{/if}
							</div>
						</td>
						<td>
							<div class="actions">
								{#if result?.ok}
									<button
										class="btn ghost"
										type="button"
										aria-expanded={expanded[provider.id] ?? false}
										aria-controls="{provider.id}-found"
										aria-label="Models of {provider.name}"
										onclick={() => (expanded[provider.id] = !expanded[provider.id])}
									>
										Models
										<ChevronDown size={14} aria-hidden="true" />
									</button>
								{/if}
								<button
									class="btn ghost"
									type="button"
									aria-label="Test {provider.name}"
									disabled={test === 'running'}
									onclick={() => runTest(provider.id)}
								>
									Test
								</button>
								<button
									class="btn ghost"
									type="button"
									aria-label="Edit {provider.name}"
									onclick={() => (dialog = { provider })}
								>
									Edit
								</button>
							</div>
						</td>
					</tr>
					{#if result?.ok}
						<tr class="found" id="{provider.id}-found" hidden={!expanded[provider.id]}>
							<td colspan="5">
								<div class="lists">
									{@render list('Models', result.models, 'No models found.')}
									{@render list('Voices', result.voices, 'No voices found.')}
								</div>
							</td>
						</tr>
					{/if}
				{/each}
			</tbody>
		</table>
	</div>
{/if}

<style>
	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: end;
		justify-content: space-between;
		gap: 12px 16px;
		margin-bottom: 16px;
	}

	.head p {
		margin: 2px 0 0;
	}

	.table-wrap {
		overflow-x: auto;
		border: 1px solid var(--border);
		border-radius: 8px;
	}

	table {
		width: 100%;
		border-collapse: collapse;
	}

	th {
		padding: 8px 12px;
		border-bottom: 1px solid var(--border);
		background: var(--rail);
		color: var(--muted);
		font-size: 12.5px;
		font-weight: 500;
		text-align: left;
		white-space: nowrap;
	}

	td {
		padding: 10px 12px;
		border-bottom: 1px solid var(--border);
		vertical-align: middle;
	}

	tbody tr:last-child td {
		border-bottom: 0;
	}

	.status span {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		font-size: 12.5px;
	}

	.ok {
		color: var(--success);
	}

	.fail {
		color: var(--danger);
	}

	.status :global(svg) {
		flex: none;
	}

	.actions {
		display: flex;
		justify-content: end;
		gap: 2px;
	}

	[aria-expanded='true'] :global(svg) {
		transform: rotate(180deg);
	}

	.found td {
		background: var(--rail);
	}

	.lists {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
		gap: 16px;
	}

	.lists h2 {
		margin: 0 0 4px;
		font-weight: 500;
	}

	.lists ul {
		margin: 0;
		padding-left: 18px;
	}

	.lists p {
		margin: 0;
	}

	.name {
		font-weight: 500;
	}

	.sub {
		color: var(--muted);
		font-size: 12.5px;
	}

	.mono {
		font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
		font-size: 12.5px;
		overflow-wrap: anywhere;
	}

	.cell-label {
		display: none;
	}

	/* Phones: stacked rows, so every button stays visible without sideways scrolling. */
	@media (max-width: 767px) {
		table,
		tbody,
		tr,
		td {
			display: block;
		}

		tr[hidden],
		thead {
			display: none;
		}

		tbody tr {
			padding: 10px 12px;
			border-bottom: 1px solid var(--border);
		}

		tbody tr:last-child {
			border-bottom: 0;
		}

		td {
			padding: 2px 0;
			border: 0;
		}

		.cell-label {
			display: inline;
		}

		.actions {
			justify-content: start;
			margin: 6px 0 0 -12px;
		}
	}
</style>
