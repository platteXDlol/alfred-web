<script lang="ts">
	import Menu from '@lucide/svelte/icons/menu';
	import X from '@lucide/svelte/icons/x';
	import type { Snippet } from 'svelte';
	import ThemeToggle from '../theme/ThemeToggle.svelte';
	import AccountMenu from './AccountMenu.svelte';
	import Nav from './Nav.svelte';

	type Props = { pathname: string; username: string; children: Snippet };
	let { pathname, username, children }: Props = $props();

	let drawer: HTMLDialogElement;
	const openMenu = () => drawer.showModal();
	const closeMenu = () => drawer.close();
</script>

<div class="app">
	<aside class="rail">
		<div class="logo" aria-hidden="true">A</div>
		<Nav {pathname} variant="rail" />
	</aside>

	<div class="column">
		<header class="top">
			<button
				class="btn ghost menu"
				type="button"
				aria-label="Open menu"
				aria-haspopup="dialog"
				onclick={openMenu}
			>
				<Menu size={20} aria-hidden="true" />
			</button>
			<span class="brand">Alfred</span>
			<div class="right"><ThemeToggle /><AccountMenu {username} /></div>
		</header>
		<main>{@render children()}</main>
	</div>
</div>

<!-- Native modal dialog: keeps focus inside, Escape closes it. A click on the backdrop closes it too. -->
<dialog
	bind:this={drawer}
	class="drawer"
	aria-label="Menu"
	onclick={(e) => e.target === drawer && closeMenu()}
>
	<div class="drawer-head">
		<span class="brand">Alfred</span>
		<button class="btn ghost" type="button" aria-label="Close menu" onclick={closeMenu}>
			<X size={20} aria-hidden="true" />
		</button>
	</div>
	<Nav {pathname} variant="drawer" onnavigate={closeMenu} />
</dialog>

<style>
	.app {
		display: grid;
		grid-template-columns: 72px minmax(0, 1fr);
		min-height: 100vh;
	}

	.rail {
		position: sticky;
		top: 0;
		height: 100vh;
		overflow-y: auto;
		padding: 12px 8px;
		border-right: 1px solid var(--border);
		background: var(--rail);
	}

	.logo {
		display: grid;
		place-items: center;
		width: 32px;
		height: 32px;
		margin: 0 auto 14px;
		border-radius: 8px;
		background: var(--text);
		color: var(--bg);
		font-weight: 600;
	}

	.top {
		display: flex;
		align-items: center;
		gap: 12px;
		min-height: 56px;
		padding: 0 28px;
		border-bottom: 1px solid var(--border);
	}

	.right {
		display: flex;
		align-items: center;
		gap: 8px;
		margin-left: auto;
	}

	.brand {
		font-weight: 600;
	}

	.top .menu,
	.top .brand {
		display: none;
	}

	main {
		max-width: 1240px;
		padding: 24px 28px 48px;
	}

	.drawer {
		width: min(280px, 85vw);
		max-width: none;
		height: 100%;
		max-height: none;
		margin: 0;
		padding: 12px;
		border: 0;
		border-right: 1px solid var(--border);
		background: var(--bg);
		color: var(--text);
	}

	.drawer::backdrop {
		background: rgb(0 0 0 / 0.4);
	}

	.drawer-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 0 0 12px 12px;
	}

	/* Small screens: no rail; top bar with a menu button that opens the drawer. */
	@media (max-width: 767px) {
		.app {
			grid-template-columns: minmax(0, 1fr);
		}

		.rail {
			display: none;
		}

		.top {
			position: sticky;
			top: 0;
			z-index: 1;
			padding: 0 8px 0 4px;
			background: var(--bg);
		}

		.top .menu,
		.top .brand {
			display: inline-flex;
		}

		main {
			padding: 16px 16px 40px;
		}
	}
</style>
