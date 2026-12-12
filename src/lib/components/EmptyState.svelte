<script lang="ts">
	import Inbox from '@lucide/svelte/icons/inbox';
	import type { Component, Snippet } from 'svelte';

	type Props = { title: string; text?: string; icon?: Component; children?: Snippet };
	let { title, text, icon: Icon = Inbox, children }: Props = $props();
</script>

<div class="state">
	<span class="icon"><Icon size={18} aria-hidden="true" /></span>
	<h2>{title}</h2>
	{#if text}<p class="muted">{text}</p>{/if}
	{@render children?.()}
</div>

<style>
	.state {
		display: grid;
		justify-items: center;
		gap: 8px;
		padding: 32px 16px;
		border: 1px solid var(--border);
		border-radius: 8px;
		text-align: center;
	}

	.icon {
		display: grid;
		place-items: center;
		width: 36px;
		height: 36px;
		border-radius: 8px;
		background: var(--subtle);
		color: var(--muted);
	}

	h2 {
		font-weight: 500;
	}

	p {
		margin: 0;
		max-width: 40ch;
	}
</style>
