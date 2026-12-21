<script lang="ts">
	import { api } from '#lib/api/client.ts';
	import { SERVER_UNREACHABLE } from '#lib/auth.ts';
	import Dialog from '#lib/components/Dialog.svelte';
	import ErrorState from '#lib/components/ErrorState.svelte';

	type Props = { ondeleted: () => void; onclose: () => void };
	let { ondeleted, onclose }: Props = $props();

	let open = $state(true);
	let failure = $state<{ title: string; text?: string }>();
	let busy = $state(false);

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		failure = undefined;
		busy = true;
		try {
			const { error } = await api.DELETE('/sessions');
			if (error) failure = { title: error.message };
			else {
				ondeleted();
				open = false;
			}
		} catch {
			failure = SERVER_UNREACHABLE;
		} finally {
			busy = false;
		}
	}
</script>

<Dialog bind:open title="Delete conversations" onsubmit={submit} {onclose}>
	<p>
		Delete all stored conversations and the voice turns? Alfred forgets what was said. USER.md and
		MEMORY.md stay. This cannot be undone.
	</p>
	{#if failure}<ErrorState title={failure.title} text={failure.text} />{/if}

	{#snippet footer()}
		<!-- Destructive: start on the safe choice. Inside a modal <dialog>, autofocus is the intended way. -->
		<!-- svelte-ignore a11y_autofocus -->
		<button class="btn" type="button" onclick={() => (open = false)} autofocus>Cancel</button>
		<button class="btn danger" type="submit" disabled={busy}>
			{busy ? 'Deleting…' : 'Delete'}
		</button>
	{/snippet}
</Dialog>
