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
	// The form works with '' for automatic, the API with null.
	let language = $state(untrack(() => settings.language ?? ''));
	const dirty = $derived(
		assistantName !== settings.assistantName ||
			formOfAddress !== settings.formOfAddress ||
			language !== (settings.language ?? '')
	);

	const LANGUAGES = { de: 'German', en: 'English', fr: 'French', it: 'Italian', es: 'Spanish' };
	// Keeps a code set through the API selectable even if it is not in the list.
	const languageOptions = $derived([
		{ value: '', label: 'Automatic' },
		...Object.entries(LANGUAGES).map(([value, label]) => ({ value, label })),
		...(language && !(language in LANGUAGES) ? [{ value: language, label: language }] : [])
	]);
</script>

<SettingsForm
	title="Assistant"
	intro="How Alfred introduces himself and talks to you."
	{dirty}
	body={() => ({ assistantName, formOfAddress, language: language || null })}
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
		<Field
			label="Answer language"
			bind:value={language}
			options={languageOptions}
			error={errors.language}
			help="Automatic answers in the language you speak. A fixed language also applies to Home Assistant commands."
		/>
	{/snippet}
</SettingsForm>
