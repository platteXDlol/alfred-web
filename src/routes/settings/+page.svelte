<script lang="ts">
	import { replaceState } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { api } from '#lib/api/client.ts';
	import type { components } from '#lib/api/schema.d.ts';
	import ErrorState from '#lib/components/ErrorState.svelte';
	import Loading from '#lib/components/Loading.svelte';
	import AssistantSection from './AssistantSection.svelte';
	import HomeAssistantSection from './HomeAssistantSection.svelte';
	import MemorySection from './MemorySection.svelte';
	import CustomVoices from './CustomVoices.svelte';
	import Personalities from './Personalities.svelte';
	import ModelsSection from './ModelsSection.svelte';
	import SearchSection from './SearchSection.svelte';

	type Settings = components['schemas']['Settings'];

	const TABS = [
		{ id: 'assistant', label: 'Assistant' },
		{ id: 'memory', label: 'Memory & conversation' },
		{ id: 'models', label: 'Models' },
		{ id: 'home-assistant', label: 'Home Assistant' },
		{ id: 'web-search', label: 'Web search' }
	] as const;
	type TabId = (typeof TABS)[number]['id'];

	// The open tab lives in the address (#models), so a reload or a shared link keeps it.
	let tab = $state<TabId>(TABS.find((t) => `#${t.id}` === location.hash)?.id ?? 'assistant');
	const tabButtons: HTMLButtonElement[] = [];

	function select(id: TabId) {
		tab = id;
		// The rule only accepts a bare resolve() call, and typed resolve() takes no #hash.
		// eslint-disable-next-line svelte/no-navigation-without-resolve
		void replaceState(`${resolve('/settings')}#${id}`, {});
	}

	// WAI-ARIA tabs: one tab stop, arrow keys (wrapping), Home and End move and select.
	function keydown(event: KeyboardEvent, index: number) {
		const n = TABS.length;
		const keys: Record<string, number> = {
			ArrowRight: (index + 1) % n,
			ArrowLeft: (index - 1 + n) % n,
			Home: 0,
			End: n - 1
		};
		const next = keys[event.key];
		if (next === undefined) return;
		event.preventDefault();
		select(TABS[next].id);
		tabButtons[next].focus();
	}

	let settings = $state<Settings>();
	let providers = $state<components['schemas']['Provider'][]>([]);
	let voices = $state<components['schemas']['Voice'][]>([]);
	let personalities = $state<components['schemas']['Personality'][]>([]);
	let loadFailed = $state(false);

	async function load() {
		loadFailed = false;
		settings = undefined;
		try {
			const [s, p, v, pe] = await Promise.all([
				api.GET('/settings'),
				api.GET('/providers'),
				api.GET('/voices'),
				api.GET('/personalities')
			]);
			if (!s.data || !p.data || !v.data || !pe.data) throw new Error('loading settings failed');
			providers = p.data;
			voices = v.data;
			personalities = pe.data;
			settings = s.data;
		} catch {
			loadFailed = true;
		}
	}
	void load();

	const saved = (data: Settings) => (settings = data);

	// Mirrors the server: text to speech with a deleted voice falls back to the default voice.
	function voiceDeleted(id: string) {
		const tts = settings?.models.textToSpeech;
		if (settings && tts?.customVoiceId === id) {
			const textToSpeech = { ...tts };
			delete textToSpeech.customVoiceId;
			settings = { ...settings, models: { ...settings.models, textToSpeech } };
		}
	}

	// Mirrors the server: deleting the active personality makes Alfred the butler again.
	function personalityDeleted(id: string) {
		if (settings?.personality.customId !== id) return;
		const preset =
			settings.personality.preset === 'custom' ? 'butler' : settings.personality.preset;
		settings = { ...settings, personality: { preset, customId: null } };
	}
</script>

<svelte:head>
	<title>Settings · Alfred</title>
</svelte:head>

<div class="page-head">
	<div>
		<h1>Settings</h1>
		<p class="muted">Name, voice and models, plus the services Alfred talks to.</p>
	</div>
</div>

{#if loadFailed}
	<ErrorState
		title="Could not load settings"
		text="Check that Alfred is running, then try again."
		onretry={load}
	/>
{:else if !settings}
	<Loading />
{:else}
	<div class="tabs" role="tablist" aria-label="Settings sections">
		{#each TABS as t, i (t.id)}
			<button
				type="button"
				role="tab"
				id="tab-{t.id}"
				aria-selected={tab === t.id}
				aria-controls="panel-{t.id}"
				tabindex={tab === t.id ? 0 : -1}
				bind:this={tabButtons[i]}
				onclick={() => select(t.id)}
				onkeydown={(e) => keydown(e, i)}
			>
				{t.label}
			</button>
		{/each}
	</div>
	<!-- Hidden, not removed: unsaved changes survive switching tabs. -->
	{#each TABS as t (t.id)}
		<div role="tabpanel" id="panel-{t.id}" aria-labelledby="tab-{t.id}" hidden={tab !== t.id}>
			{#if t.id === 'assistant'}
				<AssistantSection {settings} {personalities} onsaved={saved} />
				<!-- Outside the assistant form: its dialogs are forms themselves. -->
				<Personalities
					{personalities}
					onchange={(list: typeof personalities) => (personalities = list)}
					ondeleted={personalityDeleted}
				/>
			{:else if t.id === 'memory'}
				<MemorySection {settings} onsaved={saved} />
			{:else if t.id === 'models'}
				<ModelsSection {settings} {providers} {voices} onsaved={saved} />
				<!-- Outside the models form: its dialogs are forms themselves. -->
				<CustomVoices
					{voices}
					onchange={(list: typeof voices) => (voices = list)}
					ondeleted={voiceDeleted}
				/>
			{:else if t.id === 'home-assistant'}
				<HomeAssistantSection {settings} onsaved={saved} />
			{:else}
				<SearchSection {settings} onsaved={saved} />
			{/if}
		</div>
	{/each}
{/if}

<style>
	.tabs {
		display: flex;
		gap: 4px;
		margin-bottom: 16px;
		overflow-x: auto; /* narrow screens scroll the tabs, not the page */
		border-bottom: 1px solid var(--border);
	}

	[role='tab'] {
		flex: none;
		min-height: 36px;
		margin-bottom: -1px;
		padding: 0 12px;
		border: none;
		border-bottom: 2px solid transparent;
		background: none;
		color: var(--muted);
		font-weight: 500;
		cursor: pointer;
	}

	[role='tab']:hover {
		color: var(--text);
	}

	/* Inside the tab: the scrolling tab list would clip a ring drawn outside. */
	[role='tab']:focus-visible {
		outline-offset: -2px;
	}

	[role='tab'][aria-selected='true'] {
		border-bottom-color: var(--accent);
		color: var(--text);
	}

	@media (pointer: coarse) {
		[role='tab'] {
			min-height: 44px;
		}
	}
</style>
