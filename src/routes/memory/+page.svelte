<script lang="ts">
	import { api } from '#lib/api/client.ts';
	import type { components } from '#lib/api/schema.d.ts';
	import { SERVER_UNREACHABLE } from '#lib/auth.ts';
	import ErrorState from '#lib/components/ErrorState.svelte';
	import Loading from '#lib/components/Loading.svelte';
	import DeleteDialog from './DeleteDialog.svelte';
	import MemoryCard from './MemoryCard.svelte';

	type MemoryFile = components['schemas']['MemoryFile'];

	let files = $state<{ user: MemoryFile; memory: MemoryFile }>();
	let loadFailed = $state(false);

	async function load() {
		loadFailed = false;
		files = undefined;
		try {
			const [user, memory] = await Promise.all(
				(['user', 'memory'] as const).map((file) =>
					api.GET('/memory/{file}', { params: { path: { file } } })
				)
			);
			if (!user.data || !memory.data) throw new Error('loading memory failed');
			files = { user: user.data, memory: memory.data };
		} catch {
			loadFailed = true;
		}
	}
	void load();

	let failure = $state<{ title: string; text?: string }>();
	let announcement = $state('');
	let deleting = $state(false);

	async function exportZip() {
		failure = undefined;
		try {
			const { data, error } = await api.GET('/memory/export', { parseAs: 'blob' });
			if (!data) {
				failure = { title: error.message };
				return;
			}
			const url = URL.createObjectURL(data);
			const link = Object.assign(document.createElement('a'), {
				href: url,
				download: 'alfred-memory.zip'
			});
			link.click();
			// Some browsers start the download after click() returns.
			setTimeout(() => URL.revokeObjectURL(url));
		} catch {
			failure = SERVER_UNREACHABLE;
		}
	}

	function openDelete() {
		announcement = '';
		failure = undefined;
		deleting = true;
	}
</script>

<svelte:head>
	<title>Memory · Alfred</title>
</svelte:head>

<div class="page-head">
	<div>
		<h1>Memory</h1>
		<p class="muted">What Alfred knows about you, and the conversations he keeps.</p>
	</div>
	<div class="buttons">
		<button class="btn" type="button" onclick={exportZip}>Export</button>
		<button class="btn danger" type="button" onclick={openDelete}>Delete conversations</button>
	</div>
</div>

<p class="announcement" aria-live="polite">{announcement}</p>
{#if failure}<ErrorState title={failure.title} text={failure.text} />{/if}

{#if deleting}
	<DeleteDialog
		ondeleted={() => (announcement = 'Conversations deleted.')}
		onclose={() => (deleting = false)}
	/>
{/if}

{#if loadFailed}
	<ErrorState
		title="Could not load the memory"
		text="Check that Alfred is running, then try again."
		onretry={load}
	/>
{:else if !files}
	<Loading />
{:else}
	<div class="cards">
		<MemoryCard
			file={files.user}
			title="About you"
			help="Who you are: name, habits, preferences. Alfred reads it in every conversation and updates it himself."
		/>
		<MemoryCard
			file={files.memory}
			title="Notes"
			help="Facts Alfred keeps, for example reminders and things about your home."
		/>
	</div>
{/if}

<style>
	.buttons {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}

	.announcement:empty {
		display: none;
	}

	.cards {
		display: grid;
		gap: 16px;
	}

	@media (min-width: 1024px) {
		.cards {
			grid-template-columns: 1fr 1fr;
		}
	}
</style>
