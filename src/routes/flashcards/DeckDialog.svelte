<script lang="ts">
	import { untrack } from 'svelte';
	import { api } from '#lib/api/client.ts';
	import type { components } from '#lib/api/schema.d.ts';
	import { SERVER_UNREACHABLE } from '#lib/auth.ts';
	import Dialog from '#lib/components/Dialog.svelte';
	import ErrorState from '#lib/components/ErrorState.svelte';
	import Field from '#lib/components/Field.svelte';

	type Deck = components['schemas']['Deck'];
	// No deck: add one. A deck: rename it, or with deleting: confirm its deletion.
	type Props = {
		deck?: Deck;
		deleting?: boolean;
		onsaved: (deck: Deck) => void;
		ondeleted: (id: string) => void;
		onclose: () => void;
	};
	let { deck, deleting = false, onsaved, ondeleted, onclose }: Props = $props();

	// The dialog is created fresh for each open, so copying the props once is intended.
	const start = untrack(() => deck);
	const title = untrack(() => (deleting ? 'Delete deck' : deck ? 'Rename deck' : 'Add deck'));

	let open = $state(true);
	let name = $state(start?.name ?? '');
	let errors = $state<Record<string, string>>({});
	let failure = $state<{ title: string; text?: string }>();
	let busy = $state(false);

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		errors = {};
		failure = undefined;
		if (!deleting && !name.trim()) {
			errors = { name: 'Enter a name.' };
			return;
		}
		busy = true;
		try {
			if (deleting && start) {
				const { error, response } = await api.DELETE('/decks/{id}', {
					params: { path: { id: start.id } }
				});
				// 404: already gone, which is what the owner wanted.
				if (error && response.status !== 404) failure = { title: error.message };
				else {
					ondeleted(start.id);
					open = false;
				}
				return;
			}
			const { data, error } = start
				? await api.PATCH('/decks/{id}', { params: { path: { id: start.id } }, body: { name } })
				: await api.POST('/decks', { body: { name } });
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

	const cardsText = $derived(
		start?.cardCount === 1
			? '1 card and its progress'
			: `${start?.cardCount ?? 0} cards and their progress`
	);
</script>

<Dialog bind:open {title} onsubmit={submit} {onclose}>
	{#if deleting && start}
		<p>Delete {start.name}? Its {cardsText} will be deleted too.</p>
	{:else}
		<Field
			label="Name"
			bind:value={name}
			autofocus
			maxlength={80}
			error={errors.name}
			help="For example Spanish. You start a quiz by saying “Quiz me on” and the name."
		/>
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
				{busy ? 'Saving…' : 'Save deck'}
			</button>
		{/if}
	{/snippet}
</Dialog>
