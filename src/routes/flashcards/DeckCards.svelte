<script lang="ts">
	import { untrack } from 'svelte';
	import { api } from '#lib/api/client.ts';
	import type { components } from '#lib/api/schema.d.ts';
	import { SERVER_UNREACHABLE } from '#lib/auth.ts';
	import ErrorState from '#lib/components/ErrorState.svelte';
	import Loading from '#lib/components/Loading.svelte';
	import CardDialog from './CardDialog.svelte';

	type Card = components['schemas']['Card'];
	// Created per deck ({#key}), so the deck id is read once.
	type Props = { deck: components['schemas']['Deck']; onchange: () => void };
	let { deck, onchange }: Props = $props();
	const deckId = untrack(() => deck.id);
	const id = $props.id();

	let cards = $state<Card[]>();
	let loadFailed = $state(false);
	let dialog = $state<{ card?: Card; deleting?: boolean }>();
	let importError = $state('');
	let importResult = $state('');
	let importing = $state(false);

	async function load() {
		loadFailed = false;
		try {
			const { data } = await api.GET('/decks/{id}/cards', { params: { path: { id: deckId } } });
			if (!data) throw new Error('loading cards failed');
			cards = data;
		} catch {
			loadFailed = true;
		}
	}
	void load();

	function saved(card: Card) {
		const exists = cards?.some((c) => c.id === card.id);
		cards = exists ? cards?.map((c) => (c.id === card.id ? card : c)) : [...(cards ?? []), card];
		onchange();
	}

	function deleted(cardId: string) {
		cards = cards?.filter((c) => c.id !== cardId);
		onchange();
	}

	const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

	async function importFile(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		importError = importResult = '';
		if (!file) return;
		if (file.size > 1 << 20) {
			importError = 'The file is larger than 1 MB.';
			return;
		}
		importing = true;
		try {
			const { data, error } = await api.POST('/decks/{id}/import', {
				params: { path: { id: deckId } },
				body: await file.text(),
				bodySerializer: (b: string) => b,
				headers: { 'Content-Type': 'text/csv' }
			});
			if (data) {
				importResult =
					`${plural(data.added, 'card')} added` +
					(data.skipped ? `, ${data.skipped} skipped as a duplicate.` : '.');
				await load();
				onchange();
			} else importError = error.fields?.csv ?? error.message;
		} catch {
			importError = SERVER_UNREACHABLE.title;
		} finally {
			importing = false;
			input.value = ''; // the same file can be imported again after fixing it
		}
	}

	// The server's local date decides what is due; the browser's is close enough for the list.
	const today = new Date().toLocaleDateString('sv'); // sv formats as YYYY-MM-DD
	const next = (c: Card) =>
		!c.due ? 'New' : c.due <= today ? 'Due' : new Date(`${c.due}T00:00`).toLocaleDateString();
</script>

<section aria-labelledby="{id}-title">
	<div class="head">
		<h2 id="{id}-title">Cards in {deck.name}</h2>
		<button class="btn" type="button" onclick={() => (dialog = {})}>Add card</button>
	</div>

	<div class="field">
		<label for="{id}-import">Import CSV</label>
		<input
			id="{id}-import"
			type="file"
			accept=".csv,.tsv,.txt,text/csv,text/plain"
			disabled={importing}
			onchange={importFile}
			aria-invalid={importError ? 'true' : undefined}
			aria-describedby="{importError ? `${id}-import-error ` : ''}{id}-import-help"
		/>
		{#if importError}<span class="error" id="{id}-import-error">{importError}</span>{/if}
		<span class="help" id="{id}-import-help">
			One card per line, front and back separated by tab, semicolon or comma – e.g. a Quizlet or
			Anki text export. Duplicates are skipped; a bad line imports nothing. Up to 1 MB.
		</span>
		<p role="status">{importResult}</p>
	</div>

	{#if loadFailed}
		<ErrorState title="Could not load the cards" onretry={load} />
	{:else if !cards}
		<Loading />
	{:else if cards.length === 0}
		<p class="muted">No cards yet. Add one or import a file.</p>
	{:else}
		<div class="table-wrap">
			<table>
				<thead>
					<tr>
						<th>Front</th>
						<th>Back</th>
						<th>Next</th>
						<th><span class="sr-only">Actions</span></th>
					</tr>
				</thead>
				<tbody>
					{#each cards as card (card.id)}
						<tr>
							<td><div class="name">{card.front}</div></td>
							<td class="sub"><span class="cell-label">Back:</span> <span>{card.back}</span></td>
							<td class="sub"><span class="cell-label">Next:</span> <span>{next(card)}</span></td>
							<td>
								<div class="actions">
									<button
										class="btn ghost"
										type="button"
										aria-label="Edit {card.front}"
										onclick={() => (dialog = { card })}
									>
										Edit
									</button>
									<button
										class="btn ghost"
										type="button"
										aria-label="Delete {card.front}"
										onclick={() => (dialog = { card, deleting: true })}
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
</section>

{#if dialog}
	<CardDialog
		{deckId}
		card={dialog.card}
		deleting={dialog.deleting}
		onsaved={saved}
		ondeleted={deleted}
		onclose={() => (dialog = undefined)}
	/>
{/if}

<style>
	section {
		display: grid;
		gap: 12px;
		max-width: 960px;
		margin-top: 32px;
	}

	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
	}

	h2 {
		margin: 0;
		font-size: 16px;
		font-weight: 500;
	}

	/* Grid items default to min-content: the file input would push the field past a 320 px screen. */
	.field,
	.field > * {
		min-width: 0;
	}

	.field {
		display: grid;
		gap: 4px;
	}

	label {
		font-weight: 500;
	}

	.help {
		color: var(--muted);
		font-size: 12.5px;
	}

	.error {
		color: var(--danger);
		font-size: 12.5px;
	}

	[role='status'] {
		margin: 0;
	}
</style>
