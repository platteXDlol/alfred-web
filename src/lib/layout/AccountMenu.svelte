<script lang="ts">
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import KeyRound from '@lucide/svelte/icons/key-round';
	import LogOut from '@lucide/svelte/icons/log-out';
	import UserRound from '@lucide/svelte/icons/user-round';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { api } from '#lib/api/client.ts';

	let { username }: { username: string } = $props();

	const id = $props.id();
	let open = $state(false);
	let root: HTMLElement;
	let button: HTMLButtonElement;

	function close(refocus = false) {
		open = false;
		if (refocus) button.focus();
	}

	async function logOut() {
		close();
		// Ignore failures: the guard re-checks the session and shows login or "server not reachable".
		await api.POST('/auth/logout').catch(() => undefined);
		await goto(resolve('/login'), { invalidateAll: true });
	}
</script>

<svelte:window onclick={(e: MouseEvent) => open && !root.contains(e.target as Node) && close()} />

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="account" bind:this={root} onkeydown={(e) => e.key === 'Escape' && open && close(true)}>
	<button
		bind:this={button}
		class="btn ghost toggle"
		type="button"
		aria-label="Account: {username}"
		aria-expanded={open}
		aria-controls="{id}-menu"
		onclick={() => (open = !open)}
	>
		<UserRound size={16} aria-hidden="true" />
		<span class="name">{username}</span>
		<ChevronDown size={14} aria-hidden="true" />
	</button>

	{#if open}
		<div class="menu" id="{id}-menu">
			<p class="muted">Logged in as <strong>{username}</strong></p>
			<a href={resolve('/account')} onclick={() => close()}>
				<KeyRound size={16} aria-hidden="true" />Change password
			</a>
			<button type="button" onclick={logOut}><LogOut size={16} aria-hidden="true" />Log out</button>
		</div>
	{/if}
</div>

<style>
	.account {
		position: relative;
	}

	.toggle {
		color: var(--text);
	}

	.menu {
		position: absolute;
		top: calc(100% + 6px);
		right: 0;
		z-index: 10;
		display: grid;
		min-width: 200px;
		padding: 6px;
		border: 1px solid var(--border);
		border-radius: 8px;
		background: var(--bg);
		box-shadow: 0 8px 24px rgb(0 0 0 / 0.12);
	}

	p {
		margin: 0;
		padding: 6px 10px 8px;
		border-bottom: 1px solid var(--border);
		margin-bottom: 4px;
		font-size: 12.5px;
	}

	strong {
		font-weight: 500;
		color: var(--text);
	}

	.menu a,
	.menu button {
		display: flex;
		align-items: center;
		gap: 8px;
		min-height: 36px;
		padding: 0 10px;
		border: 0;
		border-radius: 6px;
		background: none;
		color: var(--text);
		text-decoration: none;
		text-align: left;
		cursor: pointer;
	}

	.menu a:hover,
	.menu button:hover {
		background: var(--subtle);
	}

	@media (pointer: coarse) {
		.menu a,
		.menu button {
			min-height: 44px;
		}
	}

	/* Small screens: icon only; the name stays for screen readers. */
	@media (max-width: 767px) {
		.name {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip: rect(0 0 0 0);
		}
	}
</style>
