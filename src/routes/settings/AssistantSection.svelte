<script lang="ts">
	import { untrack } from 'svelte';
	import type { components } from '#lib/api/schema.d.ts';
	import Field from '#lib/components/Field.svelte';
	import SettingsForm from './SettingsForm.svelte';

	type Settings = components['schemas']['Settings'];
	type Props = {
		settings: Settings;
		personalities: components['schemas']['Personality'][];
		onsaved: (settings: Settings) => void;
	};
	let { settings, personalities, onsaved }: Props = $props();

	// Created once after loading; later saves keep these values, so copying once is intended.
	let assistantName = $state(untrack(() => settings.assistantName));
	let formOfAddress = $state(untrack(() => settings.formOfAddress));
	// The form works with '' for automatic, the API with null.
	let language = $state(untrack(() => settings.language ?? ''));
	// One choice for the dropdown: a preset name, or the id of a saved personality (preset custom).
	const chosen = ({ preset, customId }: Settings['personality']) =>
		preset === 'custom' && customId ? customId : preset;
	let personality = $state(untrack(() => chosen(settings.personality)));
	const savedPlace = $derived(settings.weatherLocation?.name ?? '');
	let place = $state(untrack(() => settings.weatherLocation?.name ?? ''));
	const placeChanged = $derived(place.trim() !== savedPlace);
	const placeHelp = $derived(
		(settings.weatherLocation
			? `Found: ${settings.weatherLocation.name}, ${settings.weatherLocation.country}.`
			: 'No location set.') +
			" A town for weather questions; empty clears it. Home Assistant's weather is used first; Open-Meteo only gets the coordinates."
	);
	const dirty = $derived(
		assistantName !== settings.assistantName ||
			formOfAddress !== settings.formOfAddress ||
			language !== (settings.language ?? '') ||
			personality !== chosen(settings.personality) ||
			placeChanged
	);

	// Short form of the server's character texts (T21).
	const PRESETS = {
		butler: 'Calm, polite and slightly formal, like a classic English butler, with a dry wit.',
		friendly: 'Warm, cheerful and casual, like a good friend who likes to help.',
		brief: 'As short as possible: only the answer, no small talk.'
	};
	const personalityOptions = $derived([
		...Object.keys(PRESETS).map((value) => ({
			value,
			label: value[0].toUpperCase() + value.slice(1)
		})),
		...personalities.map((p) => ({ value: p.id, label: p.name }))
	]);
	const personalityHelp = $derived(
		(PRESETS[personality as keyof typeof PRESETS] ??
			personalities.find((p) => p.id === personality)?.text ??
			'') + ' Only the character changes; name, form of address and language stay.'
	);
	// A deleted personality is no longer a choice: show what the server now has.
	$effect(() => {
		if (!personalityOptions.some((o) => o.value === personality))
			personality = chosen(settings.personality);
	});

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
	body={() => ({
		assistantName,
		formOfAddress,
		language: language || null,
		personality:
			personality in PRESETS
				? { preset: personality as keyof typeof PRESETS }
				: { preset: 'custom' as const, customId: personality },
		// Only when changed: every lookup is a request to Open-Meteo.
		...(placeChanged ? { weatherLocation: place.trim() || null } : {})
	})}
	onsaved={(s: Settings) => {
		place = s.weatherLocation?.name ?? ''; // the name the server found, e.g. berlin → Berlin
		onsaved(s);
	}}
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
			bind:value={personality}
			options={personalityOptions}
			error={errors['personality.preset'] ?? errors['personality.customId']}
			help={personalityHelp}
		/>
		<Field
			label="Location for the weather"
			bind:value={place}
			error={errors.weatherLocation}
			help={placeHelp}
			maxlength={100}
		/>
	{/snippet}
</SettingsForm>
