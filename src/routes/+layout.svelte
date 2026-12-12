<script lang="ts">
	import '../app.css';
	import { invalidateAll } from '$app/navigation';
	import { page } from '$app/state';
	import favicon from '#lib/assets/favicon.svg';
	import ErrorState from '#lib/components/ErrorState.svelte';
	import AppShell from '#lib/layout/AppShell.svelte';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
</svelte:head>

{#if data.user}
	<AppShell pathname={page.url.pathname} username={data.user.username}>
		{@render children()}
	</AppShell>
{:else}
	<!-- Setup, login and "server not reachable": a centred card without navigation. -->
	<main class="auth">
		<div class="card">
			<div class="logo" aria-hidden="true">A</div>
			{#if data.offline}
				<ErrorState
					title="Server not reachable"
					text="Check that Alfred is running, then try again."
					onretry={() => invalidateAll()}
				/>
			{:else}
				{@render children()}
			{/if}
		</div>
	</main>
{/if}

<style>
	.auth {
		display: grid;
		place-items: center;
		min-height: 100vh;
		padding: 16px;
		background: var(--rail);
	}

	.card {
		display: grid;
		gap: 16px;
		width: 100%;
		max-width: 380px;
		padding: 24px;
		border: 1px solid var(--border);
		border-radius: 8px;
		background: var(--bg);
	}

	.logo {
		display: grid;
		place-items: center;
		width: 32px;
		height: 32px;
		border-radius: 8px;
		background: var(--text);
		color: var(--bg);
		font-weight: 600;
	}
</style>
