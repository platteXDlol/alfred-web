<script lang="ts">
	import { untrack } from 'svelte';
	import { api } from '#lib/api/client.ts';
	import type { components } from '#lib/api/schema.d.ts';
	import Field from '#lib/components/Field.svelte';
	import SettingsForm from './SettingsForm.svelte';

	type Settings = components['schemas']['Settings'];
	type ModelRef = components['schemas']['ModelRef'];
	type TestResult = components['schemas']['ProviderTestResult'];
	type Role = keyof Settings['models'];
	type Props = {
		settings: Settings;
		providers: components['schemas']['Provider'][];
		onsaved: (settings: Settings) => void;
	};
	let { settings, providers, onsaved }: Props = $props();

	const ROLES: { role: Role; label: string; help: string }[] = [
		{ role: 'speechToText', label: 'Speech to text', help: 'Turns what you say into text.' },
		{ role: 'textToSpeech', label: 'Text to speech', help: 'The voice Alfred answers with.' },
		{
			role: 'fastModel',
			label: 'Fast model',
			help: 'A small, quick language model for short commands like “lights off”.'
		},
		{
			role: 'fullModel',
			label: 'Full model',
			help: 'A larger language model for questions and conversation.'
		}
	];

	// Empty strings mean "not set"; the form works with plain strings, the API with ModelRef | null.
	type Choice = { providerId: string; model: string; voice: string };
	const toChoice = (ref?: ModelRef | null): Choice => ({
		providerId: ref?.providerId ?? '',
		model: ref?.model ?? '',
		voice: ref?.voice ?? ''
	});
	const toRef = ({ providerId, model, voice }: Choice): ModelRef | null =>
		providerId ? { providerId, model: model.trim(), ...(voice && { voice }) } : null;
	const same = (a: ModelRef | null, b?: ModelRef | null) =>
		a?.providerId === b?.providerId && a?.model === b?.model && a?.voice === b?.voice;

	// Created once after loading; later saves keep these values, so copying once is intended.
	let choices = $state(
		untrack(
			() =>
				Object.fromEntries(
					ROLES.map(({ role }) => [role, toChoice(settings.models[role])])
				) as Record<Role, Choice>
		)
	);
	const dirty = $derived(
		ROLES.some(({ role }) => !same(toRef(choices[role]), settings.models[role]))
	);

	// The contract has no model list: a provider test discovers models and voices, once per visit.
	let found = $state<Record<string, TestResult | 'running'>>({});
	async function discover(id: string) {
		if (!id || found[id]) return;
		found[id] = 'running';
		try {
			const { data, error } = await api.POST('/providers/{id}/test', { params: { path: { id } } });
			found[id] = data ?? { ok: false, message: error.message, models: [], voices: [] };
		} catch {
			found[id] = { ok: false, message: 'Server not reachable.', models: [], voices: [] };
		}
	}
	untrack(() => Object.values(choices).forEach((c) => void discover(c.providerId)));

	function pickProvider(role: Role, providerId: string) {
		choices[role] = { providerId, model: '', voice: '' };
		void discover(providerId);
	}

	const providerOptions = $derived([
		{ value: '', label: 'Not set' },
		...providers.map((p) => ({ value: p.id, label: p.name }))
	]);
	// Keeps a saved value selectable even if the provider no longer lists it.
	const optionsFor = (items: string[], current: string, empty: string) => [
		{ value: '', label: empty },
		...[...new Set([...items, current].filter(Boolean))].map((v) => ({ value: v, label: v }))
	];

	const validate = () =>
		Object.fromEntries(
			ROLES.filter(({ role }) => choices[role].providerId && !choices[role].model.trim()).map(
				({ role }) => [`models.${role}`, 'Choose a model.']
			)
		);
	const body = () => ({
		models: Object.fromEntries(ROLES.map(({ role }) => [role, toRef(choices[role])]))
	});
</script>

<SettingsForm
	title="Models"
	intro="Which provider and model Alfred uses for each job. Add providers on the Providers page."
	{dirty}
	{validate}
	{body}
	{onsaved}
>
	{#snippet children(errors: Record<string, string>)}
		{#each ROLES as { role, label, help } (role)}
			{@const choice = choices[role]}
			{@const result = found[choice.providerId]}
			<fieldset>
				<legend>{label}</legend>
				<Field
					label="Provider"
					bind:value={() => choice.providerId, (id) => pickProvider(role, id)}
					options={providerOptions}
					{help}
				/>
				{#if !choice.providerId}
					<!-- Not set: nothing more to choose. -->
				{:else if !result || result === 'running'}
					<p class="muted" role="status">Looking for models…</p>
					{#if errors[`models.${role}`]}<p class="error">{errors[`models.${role}`]}</p>{/if}
				{:else}
					{#if result.models.length}
						<Field
							label="Model"
							bind:value={choices[role].model}
							options={optionsFor(result.models, choice.model, 'Choose a model')}
							error={errors[`models.${role}`]}
						/>
					{:else}
						<Field
							label="Model"
							bind:value={choices[role].model}
							error={errors[`models.${role}`]}
							help={result.ok
								? 'The provider listed no models. Type the model name.'
								: `Could not list the models: ${result.message.replace(/\.?$/, '.')} Type the model name.`}
							spellcheck="false"
						/>
					{/if}
					{#if role === 'textToSpeech'}
						{#if result.voices.length}
							<Field
								label="Voice"
								bind:value={choices[role].voice}
								options={optionsFor(result.voices, choice.voice, 'Provider default')}
							/>
						{:else}
							<Field
								label="Voice"
								bind:value={choices[role].voice}
								help="Optional. Leave empty for the provider's default voice."
								spellcheck="false"
							/>
						{/if}
					{/if}
				{/if}
			</fieldset>
		{/each}
	{/snippet}
</SettingsForm>

<style>
	fieldset {
		display: grid;
		gap: 12px;
		min-width: 0; /* fieldsets default to min-content: long model names would overflow at 320 px */
		margin: 0;
		padding: 0;
		border: none;
	}

	legend {
		margin-bottom: 8px;
		padding: 0;
		font-weight: 600;
	}

	p {
		margin: 0;
		font-size: 12.5px;
	}

	.error {
		color: var(--danger);
	}
</style>
