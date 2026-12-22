<script lang="ts">
	import { untrack } from 'svelte';
	import { api } from '#lib/api/client.ts';
	import type { components } from '#lib/api/schema.d.ts';
	import { SERVER_UNREACHABLE } from '#lib/auth.ts';
	import Dialog from '#lib/components/Dialog.svelte';
	import ErrorState from '#lib/components/ErrorState.svelte';
	import Field from '#lib/components/Field.svelte';

	type Personality = components['schemas']['Personality'];
	// No personality: add one. A personality: edit it, or with deleting: confirm its deletion.
	type Props = {
		personality?: Personality;
		deleting?: boolean;
		onsaved: (personality: Personality) => void;
		ondeleted: (id: string) => void;
		onclose: () => void;
	};
	let { personality, deleting = false, onsaved, ondeleted, onclose }: Props = $props();

	// The dialog is created fresh for each open, so copying the props once is intended.
	const start = untrack(() => personality);
	const title = untrack(() =>
		deleting ? 'Delete personality' : start ? 'Edit personality' : 'Add personality'
	);

	let open = $state(true);
	let name = $state(start?.name ?? '');
	let text = $state(start?.text ?? '');
	let errors = $state<Record<string, string>>({});
	let failure = $state<{ title: string; text?: string }>();
	let busy = $state(false);

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		failure = undefined;
		errors = {};
		if (!deleting && !name.trim()) errors.name = 'Enter a name.';
		if (!deleting && !text.trim()) errors.text = 'Describe the character you want.';
		if (Object.keys(errors).length) return;
		busy = true;
		try {
			if (start && deleting) {
				const { error, response } = await api.DELETE('/personalities/{id}', {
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
				? await api.PATCH('/personalities/{id}', {
						params: { path: { id: start.id } },
						body: { name, text }
					})
				: await api.POST('/personalities', { body: { name, text } });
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
		<p>Delete {start.name}? If Alfred has this personality, he is the butler again.</p>
	{:else}
		<Field label="Name" bind:value={name} error={errors.name} maxlength={40} />
		<Field
			label="Description"
			bind:value={text}
			multiline
			maxlength={2000}
			error={errors.text}
			help="For example: A cheerful pirate who still answers precisely. Up to 2000 characters."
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
				{busy ? 'Saving…' : 'Save personality'}
			</button>
		{/if}
	{/snippet}
</Dialog>
