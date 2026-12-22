<script lang="ts">
	import { untrack } from 'svelte';
	import { api } from '#lib/api/client.ts';
	import type { components } from '#lib/api/schema.d.ts';
	import { SERVER_UNREACHABLE } from '#lib/auth.ts';
	import Dialog from '#lib/components/Dialog.svelte';
	import ErrorState from '#lib/components/ErrorState.svelte';
	import Field from '#lib/components/Field.svelte';

	type Card = components['schemas']['Card'];
	// No card: add one. A card: edit it, or with deleting: confirm its deletion.
	type Props = {
		deckId: string;
		card?: Card;
		deleting?: boolean;
		onsaved: (card: Card) => void;
		ondeleted: (id: string) => void;
		onclose: () => void;
	};
	let { deckId, card, deleting = false, onsaved, ondeleted, onclose }: Props = $props();

	// The dialog is created fresh for each open, so copying the props once is intended.
	const start = untrack(() => card);
	const deck = untrack(() => deckId);
	const title = untrack(() => (deleting ? 'Delete card' : card ? 'Edit card' : 'Add card'));

	let open = $state(true);
	let front = $state(start?.front ?? '');
	let back = $state(start?.back ?? '');
	let errors = $state<Record<string, string>>({});
	let failure = $state<{ title: string; text?: string }>();
	let busy = $state(false);

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		failure = undefined;
		errors = {};
		if (!deleting && !front.trim()) errors.front = 'Enter the front: what Alfred asks.';
		if (!deleting && !back.trim()) errors.back = 'Enter the back: the right answer.';
		if (Object.keys(errors).length) return;
		busy = true;
		try {
			if (start && deleting) {
				const { error, response } = await api.DELETE('/decks/{id}/cards/{cardId}', {
					params: { path: { id: deck, cardId: start.id } }
				});
				if (error && response.status !== 404) failure = { title: error.message };
				else {
					ondeleted(start.id);
					open = false;
				}
				return;
			}
			const { data, error } = start
				? await api.PATCH('/decks/{id}/cards/{cardId}', {
						params: { path: { id: deck, cardId: start.id } },
						body: { front, back }
					})
				: await api.POST('/decks/{id}/cards', {
						params: { path: { id: deck } },
						body: { front, back }
					});
			if (data) {
				onsaved(data);
				open = false;
			} else if (error.fields) errors = error.fields;
			else failure = { title: error.message };
		} catch {
			failure = SERVER_UNREACHABLE;
		} finally {
			busy = false;
		}
	}
</script>

<Dialog bind:open {title} onsubmit={submit} {onclose}>
	{#if deleting && start}
		<p>Delete the card {start.front}?</p>
	{:else}
		<Field
			label="Front"
			bind:value={front}
			maxlength={500}
			error={errors.front}
			help="What Alfred asks, e.g. Fisch."
		/>
		<Field
			label="Back"
			bind:value={back}
			maxlength={500}
			error={errors.back}
			help="The right answer, e.g. fish."
		/>
		{#if start}<p class="muted">Editing keeps the card's quiz progress.</p>{/if}
	{/if}
	{#if failure}<ErrorState title={failure.title} text={failure.text} />{/if}

	{#snippet footer()}
		{#if deleting}
			<!-- Destructive: start on the safe choice. Inside a modal <dialog>, autofocus is the intended way. -->
			<!-- svelte-ignore a11y_autofocus -->
			<button class="btn" type="button" onclick={() => (open = false)} autofocus>Cancel</button>
			<button class="btn danger" type="submit" disabled={busy}>
				{busy ? 'Deleting…' : 'Delete'}
			</button>
		{:else}
			<button class="btn" type="button" onclick={() => (open = false)}>Cancel</button>
			<button class="btn primary" type="submit" disabled={busy}>
				{busy ? 'Saving…' : 'Save card'}
			</button>
		{/if}
	{/snippet}
</Dialog>
