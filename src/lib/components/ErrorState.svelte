<script lang="ts">
	import CircleAlert from '@lucide/svelte/icons/circle-alert';
	import type { Snippet } from 'svelte';

	type Props = { title: string; text?: string; onretry?: () => void; children?: Snippet };
	let { title, text, onretry, children }: Props = $props();
</script>

<div class="error">
	<div class="alert" role="alert">
		<CircleAlert size={16} aria-hidden="true" />
		<div>
			<strong>{title}</strong>
			{#if text}<div class="muted">{text}</div>{/if}
			{@render children?.()}
		</div>
	</div>
	{#if onretry}<button class="btn" type="button" onclick={onretry}>Retry</button>{/if}
</div>

<style>
	.error {
		display: grid;
		justify-items: start;
		gap: 12px;
	}

	.alert {
		display: flex;
		align-items: start;
		gap: 10px;
		width: 100%;
		padding: 10px 12px;
		border: 1px solid var(--danger);
		border-radius: 6px;
	}

	.alert :global(svg) {
		flex: none;
		margin-top: 3px;
		color: var(--danger);
	}

	strong {
		font-weight: 500;
	}
</style>
