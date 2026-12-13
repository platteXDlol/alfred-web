<script lang="ts">
	import { untrack } from 'svelte';
	import type { components } from '#lib/api/schema.d.ts';
	import Field from '#lib/components/Field.svelte';
	import SettingsForm from './SettingsForm.svelte';

	type Settings = components['schemas']['Settings'];
	type Props = { settings: Settings; onsaved: (settings: Settings) => void };
	let { settings, onsaved }: Props = $props();

	// Created once after loading; later saves keep these values, so copying once is intended.
	let assistantName = $state(untrack(() => settings.assistantName));
	let formOfAddress = $state(untrack(() => settings.formOfAddress));
	const dirty = $derived(
		assistantName !== settings.assistantName || formOfAddress !== settings.formOfAddress
	);
</script>

<SettingsForm
	title="Assistant"
	intro="How Alfred introduces himself and talks to you."
	{dirty}
	body={() => ({ assistantName, formOfAddress })}
	{onsaved}
>
	{#snippet children(errors: Record<string, string>)}
		<Field
			label="Name"
			bind:value={assistantName}
			error={errors.assistantName}
			help="What you call the assistant, for example Alfred."
			maxlength={40}
		/>
		<Field
			label="Form of address"
			bind:value={formOfAddress}
			error={errors.formOfAddress}
			help="How the assistant calls you, for example Sir or your first name. May be empty."
			maxlength={40}
		/>
	{/snippet}
</SettingsForm>
