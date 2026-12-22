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
	let preset = $state<string>(untrack(() => settings.personality.preset));
	let customText = $state(untrack(() => settings.personality.customText));
	const dirty = $derived(
		assistantName !== settings.assistantName ||
			formOfAddress !== settings.formOfAddress ||
			language !== (settings.language ?? '') ||
			preset !== settings.personality.preset ||
			customText !== settings.personality.customText
	);

	// Short form of the server's character texts (T21).
	const PRESETS = [
		{
			value: 'butler',
			label: 'Butler',
			help: 'Calm, polite and slightly formal, like a classic English butler, with a dry wit.'
		},
		{
			value: 'friendly',
			label: 'Friendly',
			help: 'Warm, cheerful and casual, like a good friend who likes to help.'
		},
		{
			value: 'brief',
			label: 'Brief',
			help: 'As short as possible: only the answer, no small talk.'
		},
		{ value: 'custom', label: 'Custom', help: 'Your own description of his character, below.' }
	];
	const presetHelp = $derived(
		(PRESETS.find((p) => p.value === preset)?.help ?? '') +
			' Only the character changes; the name, form of address and language stay.'
	);

	const validate = (): Record<string, string> =>
		preset === 'custom' && !customText.trim()
			? { 'personality.customText': 'Describe the character you want.' }
			: {};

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
	{validate}
	body={() => ({
		assistantName,
		formOfAddress,
		language: language || null,
		personality: { preset: preset as Settings['personality']['preset'], customText }
	})}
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
		<Field
			label="Personality"
			bind:value={preset}
			options={PRESETS}
			error={errors['personality.preset']}
			help={presetHelp}
		/>
		{#if preset === 'custom'}
			<Field
				label="Own personality"
				bind:value={customText}
				multiline
				maxlength={2000}
				error={errors['personality.customText']}
				help="Describe the character you want, for example: A cheerful pirate who still answers precisely. Up to 2000 characters."
			/>
		{/if}
	{/snippet}
</SettingsForm>
