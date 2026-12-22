<script lang="ts">
	import { resolve } from '$app/paths';
	import BookOpen from '@lucide/svelte/icons/book-open';
	import Clock from '@lucide/svelte/icons/clock';
	import GraduationCap from '@lucide/svelte/icons/graduation-cap';
	import House from '@lucide/svelte/icons/house';
	import Mic from '@lucide/svelte/icons/mic';
	import Server from '@lucide/svelte/icons/server';
	import Settings from '@lucide/svelte/icons/settings';
	import Speaker from '@lucide/svelte/icons/speaker';

	type Props = { pathname: string; variant: 'rail' | 'drawer'; onnavigate?: () => void };
	let { pathname, variant, onnavigate }: Props = $props();

	const items = [
		{ label: 'Home', route: '/' as const, icon: House },
		{ label: 'Talk', route: '/talk' as const, icon: Mic },
		{ label: 'Providers', route: '/providers' as const, icon: Server },
		{ label: 'Devices', route: '/devices' as const, icon: Speaker },
		{ label: 'Settings', route: '/settings' as const, icon: Settings },
		{ label: 'Memory', route: '/memory' as const, icon: BookOpen },
		{ label: 'Flashcards', route: '/flashcards' as const, icon: GraduationCap },
		{ label: 'Timings', route: '/timings' as const, icon: Clock }
	];
</script>

<nav aria-label="Main" class={variant}>
	<ul>
		{#each items as { label, route, icon: Icon } (label)}
			<li>
				<a
					href={resolve(route)}
					aria-current={pathname === resolve(route) ? 'page' : undefined}
					onclick={onnavigate}
				>
					<Icon size={18} aria-hidden="true" />{label}
				</a>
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

	a {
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

	/* Rail: icon above a short label. */
	.rail a {
		flex-direction: column;
		gap: 3px;
		padding: 8px 2px;
		font-size: 11px;
		line-height: 1.2;
		text-align: center;
	}
</style>
