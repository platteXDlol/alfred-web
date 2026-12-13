<script lang="ts">
	import { untrack } from 'svelte';
	import { api } from '#lib/api/client.ts';
	import type { components } from '#lib/api/schema.d.ts';
	import { SERVER_UNREACHABLE } from '#lib/auth.ts';
	import Dialog from '#lib/components/Dialog.svelte';
	import ErrorState from '#lib/components/ErrorState.svelte';
	import Field from '#lib/components/Field.svelte';

	type Room = components['schemas']['Room'];
	// No room: add one. A room: rename it, or with deleting: confirm its deletion.
	type Props = {
		room?: Room;
		deleting?: boolean;
		deviceCount?: number;
		onsaved: (room: Room) => void;
		ondeleted: (id: string) => void;
		onclose: () => void;
	};
	let { room, deleting = false, deviceCount = 0, onsaved, ondeleted, onclose }: Props = $props();

	// The dialog is created fresh for each open, so copying the props once is intended.
	const start = untrack(() => room);
	const title = untrack(() => (deleting ? 'Delete room' : room ? 'Rename room' : 'Add room'));

	let open = $state(true);
	let name = $state(start?.name ?? '');
	let errors = $state<Record<string, string>>({});
	let failure = $state<{ title: string; text?: string }>();
	let busy = $state(false);

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		errors = {};
		failure = undefined;
		busy = true;
		try {
			if (deleting && start) {
				const { error, response } = await api.DELETE('/rooms/{id}', {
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
				? await api.PATCH('/rooms/{id}', { params: { path: { id: start.id } }, body: { name } })
				: await api.POST('/rooms', { body: { name } });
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

	const devicesText = $derived(
		deviceCount === 1
			? '1 device will have no room. It keeps working.'
			: `${deviceCount} devices will have no room. They keep working.`
	);
</script>

<Dialog bind:open {title} onsubmit={submit} {onclose}>
	{#if deleting && start}
		<p>
			Delete {start.name}?
			{#if deviceCount}{devicesText}{/if}
		</p>
	{:else}
		<Field
			label="Name"
			bind:value={name}
			autofocus
			error={errors.name}
			help="For example Kitchen or Living room."
		/>
	{/if}
	{#if failure}<ErrorState title={failure.title} text={failure.text} />{/if}

	{#snippet footer()}
		{#if deleting}
			<!-- Destructive: start on the safe choice. Inside a modal <dialog>, autofocus is the intended way. -->
			<!-- svelte-ignore a11y_autofocus -->
			<button class="btn" type="button" onclick={() => (open = false)} autofocus> Cancel </button>
			<button class="btn danger" type="submit" disabled={busy}>
				{busy ? 'Deleting…' : 'Delete'}
			</button>
		{:else}
			<button class="btn" type="button" onclick={() => (open = false)}>Cancel</button>
			<button class="btn primary" type="submit" disabled={busy}>
				{busy ? 'Saving…' : 'Save room'}
			</button>
		{/if}
	{/snippet}
</Dialog>
