<script lang="ts">
	import CircleAlert from '@lucide/svelte/icons/circle-alert';
	import type { HTMLInputAttributes } from 'svelte/elements';

	type Props = Omit<HTMLInputAttributes, 'value'> & {
		label: string;
		value: string;
		help?: string;
		error?: string;
		// Renders a <select> with these choices instead of a text input.
		options?: { value: string; label: string }[];
		// Renders a <textarea> for longer text instead of a one-line input.
		multiline?: boolean;
	};
	let { label, value = $bindable(), help, error, options, multiline, ...input }: Props = $props();

	const id = $props.id();
	// Screen readers read the error first, then the help text.
	const describedBy = $derived(
		[error && `${id}-error`, help && `${id}-help`].filter(Boolean).join(' ') || undefined
	);
</script>

<div class="field">
	<label for={id}>{label}</label>
	{#if options}
		<select
			{id}
			bind:value
			aria-invalid={error ? 'true' : undefined}
			aria-describedby={describedBy}
		>
			{#each options as option (option.value)}
				<option value={option.value}>{option.label}</option>
			{/each}
		</select>
	{:else if multiline}
		<textarea
			{id}
			bind:value
			rows="4"
			maxlength={input.maxlength}
			aria-invalid={error ? 'true' : undefined}
			aria-describedby={describedBy}></textarea>
	{:else}
		<input
			{id}
			bind:value
			aria-invalid={error ? 'true' : undefined}
			aria-describedby={describedBy}
			{...input}
		/>
	{/if}
	{#if error}
		<span class="error" id="{id}-error"><CircleAlert size={14} aria-hidden="true" />{error}</span>
	{/if}
	{#if help}<span class="help" id="{id}-help">{help}</span>{/if}
</div>

<style>
	/* Grid items default to min-content: a long option would push the field past a 320 px screen. */
	.field,
	.field > * {
		min-width: 0;
	}

	.field {
		display: grid;
		gap: 4px;
	}

	label {
		font-weight: 500;
	}

	input,
	select,
	textarea {
		min-height: 36px;
		padding: 0 10px;
		border: 1px solid var(--control);
		border-radius: 6px;
		background: var(--bg);
	}

	[aria-invalid='true'] {
		border-color: var(--danger);
		box-shadow: 0 0 0 1px var(--danger);
	}

	textarea {
		padding: 8px 10px;
		font: inherit;
		resize: vertical;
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
		input,
		select,
		textarea {
			min-height: 44px;
			font-size: 16px; /* below 16 px iOS zooms into the field */
		}
	}
</style>
