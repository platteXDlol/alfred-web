<script lang="ts">
	import CircleAlert from '@lucide/svelte/icons/circle-alert';
	import type { HTMLInputAttributes } from 'svelte/elements';

	type Props = Omit<HTMLInputAttributes, 'value'> & {
		label: string;
		value: string;
		help?: string;
		error?: string;
	};
	let { label, value = $bindable(), help, error, ...input }: Props = $props();

	const id = $props.id();
	// Screen readers read the error first, then the help text.
	const describedBy = $derived(
		[error && `${id}-error`, help && `${id}-help`].filter(Boolean).join(' ') || undefined
	);
</script>

<div class="field">
	<label for={id}>{label}</label>
	<input
		{id}
		bind:value
		aria-invalid={error ? 'true' : undefined}
		aria-describedby={describedBy}
		{...input}
	/>
	{#if error}
		<span class="error" id="{id}-error"><CircleAlert size={14} aria-hidden="true" />{error}</span>
	{/if}
	{#if help}<span class="help" id="{id}-help">{help}</span>{/if}
</div>

<style>
	.field {
		display: grid;
		gap: 4px;
	}

	label {
		font-weight: 500;
	}

	input {
		min-height: 36px;
		padding: 0 10px;
		border: 1px solid var(--control);
		border-radius: 6px;
		background: var(--bg);
	}

	input[aria-invalid='true'] {
		border-color: var(--danger);
		box-shadow: 0 0 0 1px var(--danger);
	}

	.help {
		font-size: 12.5px;
		color: var(--muted);
	}

	.error {
		display: flex;
		align-items: center;
		gap: 5px;
		font-size: 12.5px;
		color: var(--danger);
	}

	@media (pointer: coarse) {
		input {
			min-height: 44px;
			font-size: 16px; /* below 16 px iOS zooms into the field */
		}
	}
</style>
