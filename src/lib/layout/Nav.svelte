<script lang="ts">
	import { resolve } from '$app/paths';
	import BookOpen from '@lucide/svelte/icons/book-open';
	import Clock from '@lucide/svelte/icons/clock';
	import House from '@lucide/svelte/icons/house';
	import Mic from '@lucide/svelte/icons/mic';
	import Server from '@lucide/svelte/icons/server';
	import Settings from '@lucide/svelte/icons/settings';
	import Speaker from '@lucide/svelte/icons/speaker';

	type Props = { pathname: string; variant: 'rail' | 'drawer'; onnavigate?: () => void };
	let { pathname, variant, onnavigate }: Props = $props();

	// Pages without a route are not built yet (ticket W9); add the route when a page lands.
	const items = [
		{ label: 'Home', route: '/' as const, icon: House },
		{ label: 'Talk', route: '/talk' as const, icon: Mic },
		{ label: 'Providers', route: '/providers' as const, icon: Server },
		{ label: 'Devices', route: '/devices' as const, icon: Speaker },
		{ label: 'Settings', route: '/settings' as const, icon: Settings },
		{ label: 'Memory', route: '/memory' as const, icon: BookOpen },
		{ label: 'Timings', icon: Clock }
	];
</script>

<nav aria-label="Main" class={variant}>
	<ul>
		{#each items as { label, route, icon: Icon } (label)}
			<li>
				{#if route}
					<a
						href={resolve(route)}
						aria-current={pathname === resolve(route) ? 'page' : undefined}
						onclick={onnavigate}
					>
						<Icon size={18} aria-hidden="true" />{label}
					</a>
				{:else}
					<span role="link" aria-disabled="true" title="Coming soon">
						<Icon size={18} aria-hidden="true" />{label}
					</span>
				{/if}
			</li>
		{/each}
	</ul>
</nav>

<style>
	ul {
		display: flex;
		flex-direction: column;
		gap: 2px;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	a,
	span {
		display: flex;
		align-items: center;
		gap: 10px;
		min-height: 44px;
		padding: 8px 12px;
		border-radius: 6px;
		color: var(--muted);
		text-decoration: none;
	}

	a:hover {
		background: var(--subtle);
		color: var(--text);
	}

	a[aria-current='page'] {
		background: var(--subtle);
		color: var(--text);
		font-weight: 500;
	}

	a[aria-current='page'] :global(svg) {
		color: var(--accent);
	}

	/* Not built yet: inactive controls are exempt from contrast rules, but stay readable. */
	span {
		opacity: 0.6;
		cursor: default;
	}

	/* Rail: icon above a short label. */
	.rail a,
	.rail span {
		flex-direction: column;
		gap: 3px;
		padding: 8px 2px;
		font-size: 11px;
		line-height: 1.2;
		text-align: center;
	}
</style>
