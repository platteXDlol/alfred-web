<script lang="ts">
	import { untrack } from 'svelte';
	import { api } from '#lib/api/client.ts';
	import type { components } from '#lib/api/schema.d.ts';
	import Field from '#lib/components/Field.svelte';
	import SettingsForm from './SettingsForm.svelte';

	type Settings = components['schemas']['Settings'];
	type ModelRef = components['schemas']['ModelRef'];
	type TestResult = components['schemas']['ProviderTestResult'];
	type Role = Exclude<keyof Settings['models'], 'fastModelAnswers' | 'fullModelThinking'>;
	type Props = {
		settings: Settings;
		providers: components['schemas']['Provider'][];
		voices: components['schemas']['Voice'][];
		onsaved: (settings: Settings) => void;
	};
	let { settings, providers, voices, onsaved }: Props = $props();
	const id = $props.id();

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

	// Only the language models have a context size.
	const LLMS = ROLES.filter(({ role }) => role === 'fastModel' || role === 'fullModel');

	// Empty strings mean "not set"; the form works with plain strings, the API with ModelRef | null.
	// A custom voice is the voice "custom:<id>", so one choice covers preset and custom voices.
	type Choice = { providerId: string; model: string; voice: string; contextTokens: string };
	const toChoice = (ref?: ModelRef | null): Choice => ({
		providerId: ref?.providerId ?? '',
		model: ref?.model ?? '',
		voice: ref?.customVoiceId ? `custom:${ref.customVoiceId}` : (ref?.voice ?? ''),
		contextTokens: String(ref?.contextTokens ?? '')
	});
	const toRef = ({ providerId, model, voice, contextTokens }: Choice): ModelRef | null =>
		providerId
			? {
					providerId,
					model: model.trim(),
					...(voice.startsWith('custom:')
						? { customVoiceId: voice.slice('custom:'.length) }
						: voice && { voice }),
					...(contextTokens.trim() && { contextTokens: Number(contextTokens.trim()) })
				}
			: null;
	const same = (a: ModelRef | null, b?: ModelRef | null) =>
		a?.providerId === b?.providerId &&
		a?.model === b?.model &&
		a?.voice === b?.voice &&
		a?.customVoiceId === b?.customVoiceId &&
		a?.contextTokens === b?.contextTokens;

	// Created once after loading; later saves keep these values, so copying once is intended.
	let choices = $state(
		untrack(
			() =>
				Object.fromEntries(
					ROLES.map(({ role }) => [role, toChoice(settings.models[role])])
				) as Record<Role, Choice>
		)
	);
	let fastModelAnswers = $state(untrack(() => settings.models.fastModelAnswers ?? false));
	let fullModelThinking = $state(untrack(() => settings.models.fullModelThinking ?? false));
	const dirty = $derived(
		fastModelAnswers !== (settings.models.fastModelAnswers ?? false) ||
			fullModelThinking !== (settings.models.fullModelThinking ?? false) ||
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
		choices[role] = { providerId, model: '', voice: '', contextTokens: '' };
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

	// A deleted custom voice: back to the provider's default, like the server does.
	$effect(() => {
		const v = choices.textToSpeech.voice;
		if (v.startsWith('custom:') && !voices.some((c) => `custom:${c.id}` === v)) {
			choices.textToSpeech.voice = '';
		}
	});
	const customOptions = $derived(
		voices.map((v) => ({ value: `custom:${v.id}`, label: `${v.name} (custom)` }))
	);

	const validContext = (value: string) =>
		!value || (/^\d+$/.test(value) && Number(value) >= 512 && Number(value) <= 2_000_000);
	const validate = () => ({
		...Object.fromEntries(
			ROLES.filter(({ role }) => choices[role].providerId && !choices[role].model.trim()).map(
				({ role }) => [`models.${role}`, 'Choose a model.']
			)
		),
		...Object.fromEntries(
			LLMS.filter(({ role }) => !validContext(choices[role].contextTokens.trim())).map(
				({ role }) => [
					`models.${role}.contextTokens`,
					'The context size must be 512 to 2000000 tokens, or empty to detect it.'
				]
			)
		)
	});
	const body = () => ({
		models: {
			...Object.fromEntries(ROLES.map(({ role }) => [role, toRef(choices[role])])),
			fastModelAnswers,
			fullModelThinking
		}
	});
</script>

<SettingsForm
	--form-width="960px"
	title="Models"
	intro="Which provider and model Alfred uses for each job. Add providers on the Providers page."
	{dirty}
	{validate}
	{body}
	{onsaved}
>
	{#snippet children(errors: Record<string, string>)}
		<div class="grid">
			<!-- Column titles for wide screens; each field keeps its own label for screen readers. -->
			<div class="head" aria-hidden="true">
				<span>Job</span><span>Provider</span><span>Model</span><span>Voice</span>
			</div>
			{#each ROLES as { role, label, help } (role)}
				{@const choice = choices[role]}
				{@const result = found[choice.providerId]}
				{@const error = errors[`models.${role}`]}
				<div
					class="row"
					role="group"
					aria-labelledby="{id}-{role}"
					aria-describedby="{id}-{role}-help"
				>
					<div class="job">
						<span class="name" id="{id}-{role}">{label}</span>
						<span class="help" id="{id}-{role}-help">{help}</span>
					</div>
					<Field
						label="Provider"
						bind:value={() => choice.providerId, (value) => pickProvider(role, value)}
						options={providerOptions}
					/>
					<div class="cell">
						{#if !choice.providerId}
							<!-- Not set: nothing more to choose. -->
						{:else if !result || result === 'running'}
							<p class="muted" role="status">Looking for models…</p>
							{#if error}<p class="error">{error}</p>{/if}
						{:else if result.models.length}
							<Field
								label="Model"
								bind:value={choices[role].model}
								options={optionsFor(result.models, choice.model, 'Choose a model')}
								{error}
							/>
						{:else}
							<Field
								label="Model"
								bind:value={choices[role].model}
								{error}
								help={result.ok
									? 'The provider listed no models. Type the model name.'
									: `Could not list the models: ${result.message.replace(/\.?$/, '.')} Type the model name.`}
								spellcheck="false"
							/>
						{/if}
					</div>
					<div class="cell">
						{#if role === 'textToSpeech' && typeof result === 'object'}
							{#if result.voices.length || customOptions.length}
								<!-- shortcut: a provider without a voice list but with custom voices offers no typed
								     preset voice; add a "Type a voice" option if a provider needs it. -->
								<Field
									label="Voice"
									bind:value={choices[role].voice}
									options={[
										...optionsFor(
											result.voices,
											choice.voice.startsWith('custom:') ? '' : choice.voice,
											'Provider default'
										),
										...customOptions
									]}
									help={customOptions.length
										? 'Custom voices only work with voice-cloning models such as CosyVoice3 or VoxCPM2.'
										: undefined}
								/>
							{:else}
								<Field
									label="Voice"
									bind:value={choices[role].voice}
									help="Optional. Empty uses the provider's default voice."
									spellcheck="false"
								/>
							{/if}
						{/if}
					</div>
				</div>
				{#if role === 'fastModel'}
					<div class="answers">
						<label class="check">
							<input
								type="checkbox"
								bind:checked={fastModelAnswers}
								aria-describedby="{id}-answers-help"
							/>Fast model may answer small talk itself
						</label>
						<span class="help" id="{id}-answers-help">
							Quicker replies to “hello”. Only for the first sentence of a conversation and not for
							questions. Off: everything that is not a command goes to the full model, which is
							safer with weak small models.
						</span>
					</div>
				{:else if role === 'fullModel'}
					<div class="answers">
						<label class="check">
							<input
								type="checkbox"
								bind:checked={fullModelThinking}
								aria-describedby="{id}-thinking-help"
							/>Full model also thinks about tool results
						</label>
						<span class="help" id="{id}-thinking-help">
							It may always think before it chooses a tool or answers directly. On: it thinks again
							before it puts the results into words, so Alfred starts speaking later. No effect on
							models without a thinking switch.
						</span>
					</div>
				{/if}
			{/each}
		</div>
		<details class="advanced">
			<summary>Advanced</summary>
			<!-- A wrapper: <details> puts its content in a box that ignores display: grid in Chrome. -->
			<div class="advanced-fields">
				{#each LLMS.filter(({ role }) => choices[role].providerId) as { role, label } (role)}
					<Field
						label="{label} context size"
						bind:value={choices[role].contextTokens}
						error={errors[`models.${role}.contextTokens`]}
						help="Tokens the model can read at once: the budget for prompt, memory and conversation. Empty: Alfred asks the provider, or uses 8192 if it cannot."
						inputmode="numeric"
					/>
				{:else}
					<p class="muted">Choose a fast or full model first.</p>
				{/each}
			</div>
		</details>
	{/snippet}
</SettingsForm>

<style>
	.grid {
		display: grid;
		gap: 16px;
	}

	.head {
		display: none;
	}

	.row {
		display: grid;
		gap: 8px;
	}

	.job {
		display: grid;
		gap: 2px;
	}

	.name {
		font-weight: 600;
	}

	.help,
	p {
		margin: 0;
		font-size: 12.5px;
	}

	.help {
		color: var(--muted);
	}

	.error {
		color: var(--danger);
	}

	.cell:empty {
		display: none;
	}

	.advanced {
		margin-top: 16px;
	}

	.advanced-fields {
		display: grid;
		gap: 16px;
		margin-top: 12px;
	}

	.advanced summary {
		cursor: pointer;
		font-weight: 600;
	}

	.answers {
		display: grid;
		gap: 2px;
	}

	.check {
		display: flex;
		align-items: center;
		gap: 8px;
		width: fit-content;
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

	/* Wide screens: one row per job, column titles replace the per-field labels. */
	@media (min-width: 768px) {
		.head,
		.row {
			grid-template-columns: minmax(130px, 0.9fr) minmax(0, 1fr) minmax(0, 1.6fr) minmax(0, 1fr);
			gap: 12px;
		}

		.head {
			display: grid;
			padding-bottom: 6px;
			border-bottom: 1px solid var(--border);
			color: var(--muted);
			font-size: 12.5px;
			font-weight: 500;
		}

		.row {
			align-items: start;
		}

		.cell:empty {
			display: block;
		}

		.row :global(.field > label) {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
			white-space: nowrap;
		}
	}
</style>
