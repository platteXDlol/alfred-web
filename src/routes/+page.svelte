<script lang="ts">
	import { api } from '#lib/api/client.ts';

	// undefined when the request fails or the server answers with an error.
	const version = api
		.GET('/health')
		.then(({ data }) => data?.version)
		.catch(() => undefined);
</script>

<svelte:head>
	<title>Alfred</title>
</svelte:head>

<main>
	<h1>Alfred</h1>
	<p>The dashboard is under construction.</p>
	{#await version then v}
		<p>{v ? `Server version ${v}` : 'Server not reachable'}</p>
	{/await}
</main>
