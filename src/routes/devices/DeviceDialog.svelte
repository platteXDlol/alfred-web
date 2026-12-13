<script lang="ts">
	import { untrack } from 'svelte';
	import { api } from '#lib/api/client.ts';
	import type { components } from '#lib/api/schema.d.ts';
	import { SERVER_UNREACHABLE } from '#lib/auth.ts';
	import Dialog from '#lib/components/Dialog.svelte';
	import ErrorState from '#lib/components/ErrorState.svelte';
	import Field from '#lib/components/Field.svelte';

	type Device = components['schemas']['Device'];
	type Room = components['schemas']['Room'];
	type Props = {
		device: Device;
		rooms: Room[];
		onsaved: (device: Device) => void;
		onrevoked: (id: string) => void;
		onclose: () => void;
	};
	let { device, rooms, onsaved, onrevoked, onclose }: Props = $props();

	// The dialog is created fresh for each open, so copying the props once is intended.
	const start = untrack(() => device);
	const roomOptions = $derived([
		{ value: '', label: 'No room' },
		...rooms.map((r) => ({ value: r.id, label: r.name }))
	]);

	let open = $state(true);
	let name = $state(start.name);
	let roomId = $state(start.roomId ?? '');
	let errors = $state<Record<string, string>>({});
	let failure = $state<{ title: string; text?: string }>();
	let busy = $state(false);
	let confirming = $state(false);

	// Runs a request with the shared busy and error handling.
	async function run(request: () => Promise<{ title: string } | void>) {
		errors = {};
		failure = undefined;
		busy = true;
		try {
			const problem = await request();
			if (problem) failure = problem;
		} catch {
			failure = SERVER_UNREACHABLE;
		} finally {
			busy = false;
		}
	}

	function save(event: SubmitEvent) {
		event.preventDefault();
		void run(async () => {
			const { data, error } = await api.PATCH('/devices/{id}', {
				params: { path: { id: start.id } },
				body: { name, roomId: roomId || null }
			});
			if (data) {
				onsaved(data);
				open = false;
			} else if (error.fields) errors = error.fields;
			else return { title: error.message };
		});
	}

	function revoke(event: SubmitEvent) {
		event.preventDefault();
		void run(async () => {
			const { error, response } = await api.DELETE('/devices/{id}', {
				params: { path: { id: start.id } }
			});
			// 404: already gone, which is what the owner wanted.
			if (error && response.status !== 404) return { title: error.message };
			onrevoked(start.id);
			open = false;
		});
	}

	const showConfirm = (show: boolean) => () => {
		confirming = show;
		failure = undefined;
	};
	const focus = (element: HTMLElement) => element.focus();
</script>

<Dialog bind:open title="Edit device" onsubmit={confirming ? revoke : save} {onclose}>
	{#if confirming}
		<p>
			Revoke {start.name}? It stops working immediately and has to be paired again with a new code.
		</p>
	{:else}
		<Field
			label="Name"
			bind:value={name}
			autofocus
			error={errors.name}
			help="Shown in this list and used when Alfred talks about the device."
		/>
		<Field
			label="Room"
			bind:value={roomId}
			options={roomOptions}
			error={errors.roomId}
			help="Alfred uses the room for commands like “light on”."
		/>
	{/if}
	{#if failure}<ErrorState title={failure.title} text={failure.text} />{/if}

	{#snippet footer()}
		{#if confirming}
			<button class="btn" type="button" onclick={showConfirm(false)} {@attach focus}>Back</button>
			<button class="btn danger" type="submit" disabled={busy}>
				{busy ? 'Revoking…' : 'Revoke'}
			</button>
		{:else}
			<button class="btn ghost revoke" type="button" onclick={showConfirm(true)}>
				Revoke device
			</button>
			<button class="btn" type="button" onclick={() => (open = false)}>Cancel</button>
			<button class="btn primary" type="submit" disabled={busy}>
				{busy ? 'Saving…' : 'Save device'}
			</button>
		{/if}
	{/snippet}
</Dialog>

<style>
	.revoke,
	.revoke:hover {
		margin-right: auto;
		color: var(--danger);
	}
</style>
