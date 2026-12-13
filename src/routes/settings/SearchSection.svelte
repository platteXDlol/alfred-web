<script lang="ts">
	import { untrack } from 'svelte';
	import type { components } from '#lib/api/schema.d.ts';
	import Field from '#lib/components/Field.svelte';
	import ConnectionTest from './ConnectionTest.svelte';
	import SecretField from './SecretField.svelte';
	import SettingsForm from './SettingsForm.svelte';

	type Settings = components['schemas']['Settings'];
	type Props = { settings: Settings; onsaved: (settings: Settings) => void };
	let { settings, onsaved }: Props = $props();

	const KINDS = [
		{ value: '', label: 'Off' },
		{ value: 'searxng', label: 'SearXNG (self-hosted)' },
		{ value: 'brave', label: 'Brave Search' },
		{ value: 'tavily', label: 'Tavily' }
	];

	// Created once after loading; later saves keep these values, so copying once is intended.
	let kind = $state<string>(untrack(() => settings.search.kind ?? ''));
	let url = $state(untrack(() => settings.search.url ?? ''));
	let apiKey = $state('');
	let removeKey = $state(false);
	// SearXNG needs only an address, Brave and Tavily only a key.
	const needsUrl = $derived(kind === 'searxng');
	const needsKey = $derived(kind === 'brave' || kind === 'tavily');
	const dirty = $derived(
		(kind || null) !== settings.search.kind ||
			(needsUrl && (url.trim() || null) !== settings.search.url) ||
			(needsKey && (apiKey !== '' || removeKey))
	);

	// Only the fields of the chosen service are sent; values of the others stay stored.
	const body = () => ({
		search: {
			kind: (kind || null) as Settings['search']['kind'],
			...(needsUrl && { url: url.trim() || null }),
			...(needsKey && (removeKey ? { apiKey: null } : apiKey && { apiKey }))
		}
	});
	function saved(data: Settings) {
		apiKey = '';
		removeKey = false;
		onsaved(data);
	}
</script>

<SettingsForm
	title="Web search"
	intro="Lets Alfred look up current information, like the weather or news."
	{dirty}
	{body}
	onsaved={saved}
>
	{#snippet children(errors: Record<string, string>)}
		<Field
			label="Search service"
			bind:value={kind}
			options={KINDS}
			error={errors['search.kind']}
			help="The service Alfred looks things up with. SearXNG runs on your own server."
		/>
		{#if needsUrl}
			<Field
				label="SearXNG address"
				bind:value={url}
				error={errors['search.url']}
				help="For example http://searxng:8080. JSON output must be enabled in SearXNG."
				inputmode="url"
				spellcheck="false"
			/>
		{:else if needsKey}
			<SecretField
				label="API key"
				noun="API key"
				saved={settings.search.hasApiKey}
				bind:value={apiKey}
				bind:remove={removeKey}
				error={errors['search.apiKey']}
				help="From your account on the service's website. Stored encrypted and never shown again."
			/>
		{/if}
	{/snippet}
	{#snippet extra()}
		<!-- A new saved value makes an old test result wrong, so start over. -->
		{#key JSON.stringify(settings.search)}
			<ConnectionTest path="/settings/search/test" name="Web search" {dirty} />
		{/key}
	{/snippet}
</SettingsForm>
