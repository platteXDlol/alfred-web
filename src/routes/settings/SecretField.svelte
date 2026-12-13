<script lang="ts">
	import Field from '#lib/components/Field.svelte';

	// A write-only secret: shows whether one is saved, never its value.
	type Props = {
		label: string; // e.g. "Access token"
		noun: string; // e.g. "access token", used in "New …" and "Remove the stored …"
		saved: boolean;
		value: string;
		remove: boolean;
		help: string;
		error?: string;
	};
	let {
		label,
		noun,
		saved,
		value = $bindable(),
		remove = $bindable(),
		help,
		error
	}: Props = $props();
</script>

{#if saved}
	<Field
		label="New {noun}"
		type="password"
		bind:value
		{error}
		help="Saved. Leave empty to keep the stored {noun}."
		autocomplete="off"
		disabled={remove}
	/>
	<label class="check">
		<input type="checkbox" bind:checked={remove} />Remove the stored {noun}
	</label>
{:else}
	<Field {label} type="password" bind:value {error} {help} autocomplete="off" />
{/if}

<style>
	.check {
		display: flex;
		align-items: center;
		gap: 8px;
		min-height: 32px;
	}

	.check input {
		width: 16px;
		height: 16px;
		margin: 0;
		accent-color: var(--accent);
	}

	@media (pointer: coarse) {
		.check {
			min-height: 44px;
		}
	}
</style>
