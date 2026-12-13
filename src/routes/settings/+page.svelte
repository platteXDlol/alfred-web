<script lang="ts">
	import { api } from '#lib/api/client.ts';
	import type { components } from '#lib/api/schema.d.ts';
	import ErrorState from '#lib/components/ErrorState.svelte';
	import Loading from '#lib/components/Loading.svelte';
	import AssistantSection from './AssistantSection.svelte';

	type Settings = components['schemas']['Settings'];

	let settings = $state<Settings>();
	let loadFailed = $state(false);

	async function load() {
		loadFailed = false;
		settings = undefined;
		try {
			const { data } = await api.GET('/settings');
			if (!data) throw new Error('loading settings failed');
			settings = data;
		} catch {
			loadFailed = true;
		}
	}
	void load();

	const saved = (data: Settings) => (settings = data);
</script>

<svelte:head>
	<title>Settings · Alfred</title>
</svelte:head>

<div class="page-head">
	<div>
		<h1>Settings</h1>
		<p class="muted">Name, voice and models, plus the services Alfred talks to.</p>
	</div>
</div>

{#if loadFailed}
	<ErrorState
		title="Could not load settings"
		text="Check that Alfred is running, then try again."
		onretry={load}
	/>
{:else if !settings}
	<Loading />
{:else}
	<AssistantSection {settings} onsaved={saved} />
{/if}
