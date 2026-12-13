<script lang="ts">
	import { untrack } from 'svelte';
	import type { components } from '#lib/api/schema.d.ts';
	import Field from '#lib/components/Field.svelte';
	import ConnectionTest from './ConnectionTest.svelte';
	import SecretField from './SecretField.svelte';
	import SettingsForm from './SettingsForm.svelte';

	type Settings = components['schemas']['Settings'];
	type Props = { settings: Settings; onsaved: (settings: Settings) => void };
	let { settings, onsaved }: Props = $props();

	// Created once after loading; later saves keep these values, so copying once is intended.
	let url = $state(untrack(() => settings.homeAssistant.url ?? ''));
	let token = $state('');
	let removeToken = $state(false);
	const dirty = $derived(
		(url.trim() || null) !== settings.homeAssistant.url || token !== '' || removeToken
	);

	const body = () => ({
		homeAssistant: {
			url: url.trim() || null,
			// Only a typed token is sent: leaving it out keeps the stored one.
			...(removeToken ? { token: null } : token && { token })
		}
	});
	function saved(data: Settings) {
		token = '';
		removeToken = false;
		onsaved(data);
	}
</script>

<SettingsForm
	title="Home Assistant"
	intro="Lets Alfred switch lights and other devices in your home."
	{dirty}
	{body}
	onsaved={saved}
>
	{#snippet children(errors: Record<string, string>)}
		<Field
			label="Address"
			bind:value={url}
			error={errors['homeAssistant.url']}
			help="The address you open Home Assistant with, for example http://homeassistant.local:8123. Leave empty to turn it off."
			inputmode="url"
			spellcheck="false"
		/>
		<SecretField
			label="Access token"
			noun="access token"
			saved={settings.homeAssistant.hasToken}
			bind:value={token}
			bind:remove={removeToken}
			error={errors['homeAssistant.token']}
			help="Create a long-lived access token in your Home Assistant profile. Stored encrypted and never shown again."
		/>
	{/snippet}
	{#snippet extra()}
		<!-- A new saved value makes an old test result wrong, so start over. -->
		{#key JSON.stringify(settings.homeAssistant)}
			<ConnectionTest path="/settings/home-assistant/test" name="Home Assistant" {dirty} />
		{/key}
	{/snippet}
</SettingsForm>
