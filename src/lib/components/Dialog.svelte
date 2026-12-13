<script lang="ts">
	import X from '@lucide/svelte/icons/x';
	import { onMount, type Snippet } from 'svelte';

	type Props = {
		title: string;
		onsubmit: (event: SubmitEvent) => void;
		onclose: () => void;
		children: Snippet;
		footer: Snippet;
		// Set to false to close the dialog.
		open?: boolean;
	};
	let { title, onsubmit, onclose, children, footer, open = $bindable(true) }: Props = $props();

	let dialog: HTMLDialogElement;
	const titleId = $props.id();
	onMount(() => dialog.showModal());
	$effect(() => {
		if (!open) dialog.close();
	});
</script>

<!--
	Modal form dialog: render it to open it, it calls onclose when closed (Escape, ✕ or open = false).
	No close on backdrop click: a stray click must not throw away what was typed.
-->
<dialog bind:this={dialog} aria-labelledby={titleId} {onclose}>
	<form novalidate {onsubmit}>
		<div class="head">
			<h2 id={titleId}>{title}</h2>
			<button class="btn ghost" type="button" aria-label="Close" onclick={() => (open = false)}>
				<X size={16} aria-hidden="true" />
			</button>
		</div>
		<div class="body">{@render children()}</div>
		<div class="foot">{@render footer()}</div>
	</form>
</dialog>

<style>
	dialog {
		width: min(480px, calc(100vw - 32px));
		padding: 0;
		border: 1px solid var(--border);
		border-radius: 8px;
		background: var(--bg);
		color: var(--text);
	}

	dialog::backdrop {
		background: rgb(0 0 0 / 0.4);
	}

	.head,
	.foot {
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 12px 16px;
	}

	.head {
		justify-content: space-between;
		border-bottom: 1px solid var(--border);
	}

	.body {
		display: grid;
		gap: 16px;
		padding: 16px;
	}

	.body :global(p) {
		margin: 0;
	}

	.foot {
		justify-content: end;
		border-top: 1px solid var(--border);
		background: var(--rail);
	}

	/* Phones: the dialog fills the screen and only the fields scroll. */
	@media (max-width: 767px) {
		dialog {
			width: 100%;
			max-width: 100%;
			height: 100%;
			max-height: 100%;
			margin: 0;
			border: 0;
			border-radius: 0;
		}

		form {
			display: flex;
			flex-direction: column;
			height: 100%;
		}

		.body {
			flex: 1;
			align-content: start;
			overflow-y: auto;
		}
	}
</style>
