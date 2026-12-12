<script lang="ts">
	import { api } from '#lib/api/client.ts';
	import ErrorState from '#lib/components/ErrorState.svelte';
	import Loading from '#lib/components/Loading.svelte';

	// Rejects when the request fails or the server answers with an error.
	async function loadVersion() {
		const { data, error } = await api.GET('/health');
		if (!data) throw new Error('health check failed', { cause: error });
		return data.version;
	}

	let version = $state(loadVersion());
</script>

<svelte:head>
	<title>Alfred</title>
</svelte:head>

<h1>Alfred</h1>
<p>The dashboard is under construction.</p>
{#await version}
	<Loading rows={1} />
{:then v}
	<p>Server version {v}</p>
{:catch}
	<ErrorState
		title="Server not reachable"
		text="Check that Alfred is running, then try again."
		onretry={() => (version = loadVersion())}
	/>
{/await}
