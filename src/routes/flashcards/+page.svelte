<script lang="ts">
	import GraduationCap from '@lucide/svelte/icons/graduation-cap';
	import { api } from '#lib/api/client.ts';
	import type { components } from '#lib/api/schema.d.ts';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import ErrorState from '#lib/components/ErrorState.svelte';
	import Loading from '#lib/components/Loading.svelte';
	import DeckCards from './DeckCards.svelte';
	import DeckDialog from './DeckDialog.svelte';

	type Deck = components['schemas']['Deck'];

	let decks = $state<Deck[]>();
	let loadFailed = $state(false);
	let openId = $state<string>();
	const open = $derived(decks?.find((d) => d.id === openId));

	async function load() {
		loadFailed = false;
		decks = undefined;
		try {
			const { data } = await api.GET('/decks');
			if (!data) throw new Error('loading decks failed');
			decks = data;
		} catch {
			loadFailed = true;
		}
	}
	void load();

	// After card changes: new counts without the loading state.
	async function refresh() {
		const { data } = await api.GET('/decks').catch(() => ({ data: undefined }));
		if (data) decks = data;
	}

	// undefined: closed; {}: add; { deck }: rename; { deck, deleting }: delete.
	let dialog = $state<{ deck?: Deck; deleting?: boolean }>();

	function saved(deck: Deck) {
		const exists = decks?.some((d) => d.id === deck.id);
		decks = exists ? decks?.map((d) => (d.id === deck.id ? deck : d)) : [...(decks ?? []), deck];
	}

	function deleted(id: string) {
		decks = decks?.filter((d) => d.id !== id);
		if (openId === id) openId = undefined;
	}
</script>

<svelte:head>
	<title>Flashcards · Alfred</title>
</svelte:head>

<div class="page-head">
	<div>
		<h1>Flashcards</h1>
		<p class="muted">
			Decks for the voice quiz. Say <q>Quiz me on Spanish</q>, and Alfred asks the due cards first,
			then new ones.
		</p>
	</div>
	<button class="btn" type="button" onclick={() => (dialog = {})}>Add deck</button>
</div>

{#if loadFailed}
	<ErrorState
		title="Could not load flashcards"
		text="Check that Alfred is running, then try again."
		onretry={load}
	/>
{:else if !decks}
	<Loading />
{:else if decks.length === 0}
	<EmptyState
		icon={GraduationCap}
		title="No decks yet"
		text="Add a deck, then add cards or import them from a CSV file (Quizlet or Anki text export)."
	/>
{:else}
	<div class="table-wrap">
		<table>
			<thead>
				<tr>
					<th>Deck</th>
					<th>Cards</th>
					<th>Today</th>
					<th><span class="sr-only">Actions</span></th>
				</tr>
			</thead>
			<tbody>
				{#each decks as deck (deck.id)}
					<tr>
						<td><div class="name">{deck.name}</div></td>
						<td class="sub">
							<span class="cell-label">Cards:</span> <span>{deck.cardCount}</span>
						</td>
						<td class="sub">
							<span class="cell-label">Today:</span>
							<span>{deck.dueCount} due, {deck.newCount} new</span>
						</td>
						<td>
							<div class="actions">
								<button
									class="btn ghost"
									type="button"
									aria-label="Cards of {deck.name}"
									aria-expanded={openId === deck.id}
									onclick={() => (openId = openId === deck.id ? undefined : deck.id)}
								>
									Cards
								</button>
								<button
									class="btn ghost"
									type="button"
									aria-label="Rename {deck.name}"
									onclick={() => (dialog = { deck })}
								>
									Rename
								</button>
								<button
									class="btn ghost"
									type="button"
									aria-label="Delete {deck.name}"
									onclick={() => (dialog = { deck, deleting: true })}
								>
									Delete
								</button>
							</div>
						</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
{/if}

{#if open}
	{#key open.id}
		<DeckCards deck={open} onchange={refresh} />
	{/key}
{/if}

{#if dialog}
	<DeckDialog
		deck={dialog.deck}
		deleting={dialog.deleting}
		onsaved={saved}
		ondeleted={deleted}
		onclose={() => (dialog = undefined)}
	/>
{/if}
