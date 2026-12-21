<script lang="ts">
	import { untrack } from 'svelte';
	import type { components } from '#lib/api/schema.d.ts';
	import Field from '#lib/components/Field.svelte';
	import SettingsForm from './SettingsForm.svelte';

	type Settings = components['schemas']['Settings'];
	type Props = { settings: Settings; onsaved: (settings: Settings) => void };
	let { settings, onsaved }: Props = $props();

	// Sizes from the contract: USER.md + MEMORY.md, small = 1375 + 2200 bytes, medium twice, large four times.
	const SIZES = [
		{ value: 'small', label: 'Small (about 3.5 KB)' },
		{ value: 'medium', label: 'Medium (about 7 KB)' },
		{ value: 'large', label: 'Large (about 14 KB)' }
	];

	// Created once after loading; later saves keep these values, so copying once is intended.
	let memorySize = $state<string>(untrack(() => settings.memorySize));
	let minutes = $state(untrack(() => String(settings.sessionIdleMinutes)));
	const dirty = $derived(
		memorySize !== settings.memorySize || minutes.trim() !== String(settings.sessionIdleMinutes)
	);

	const validate = (): Record<string, string> => {
		const n = Number(minutes.trim());
		return /^\d+$/.test(minutes.trim()) && n >= 1 && n <= 120
			? {}
			: { sessionIdleMinutes: 'Must be a whole number of minutes from 1 to 120.' };
	};
	const body = () => ({
		memorySize: memorySize as Settings['memorySize'],
		sessionIdleMinutes: Number(minutes.trim())
	});
</script>

<SettingsForm
	title="Memory & conversation"
	intro="How much Alfred remembers about you, and how long a conversation lasts."
	{dirty}
	{validate}
	{body}
	{onsaved}
>
	{#snippet children(errors: Record<string, string>)}
		<Field
			label="Memory size"
			bind:value={memorySize}
			options={SIZES}
			error={errors.memorySize}
			help="The memory goes to the full model with every question, so a larger memory uses more of its context. Lowering it deletes nothing: Alfred shrinks the memory until it fits."
		/>
		<Field
			label="Conversation window (minutes)"
			bind:value={minutes}
			error={errors.sessionIdleMinutes}
			help="A conversation ends after this many minutes of silence; until then Alfred remembers what was said. 1 to 120."
			inputmode="numeric"
		/>
	{/snippet}
</SettingsForm>
