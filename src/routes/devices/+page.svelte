<script lang="ts">
	import Speaker from '@lucide/svelte/icons/speaker';
	import { api } from '#lib/api/client.ts';
	import type { components } from '#lib/api/schema.d.ts';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import ErrorState from '#lib/components/ErrorState.svelte';
	import Loading from '#lib/components/Loading.svelte';
	import { timeAgo } from '#lib/time.ts';
	import DeviceDialog from './DeviceDialog.svelte';
	import PairingBox from './PairingBox.svelte';
	import RoomDialog from './RoomDialog.svelte';

	type Device = components['schemas']['Device'];
	type Room = components['schemas']['Room'];

	const TYPE_LABEL: Record<Device['type'], string> = {
		browser: 'Browser',
		desktop: 'Desktop app',
		phone: 'Phone',
		hologram: 'Hologram',
		satellite: 'Satellite'
	};

	let devices = $state<Device[]>();
	let rooms = $state<Room[]>([]);
	let loadFailed = $state(false);
	const roomName = (id: string | null) => rooms.find((r) => r.id === id)?.name ?? 'No room';

	async function load() {
		loadFailed = false;
		devices = undefined;
		try {
			const [d, r] = await Promise.all([api.GET('/devices'), api.GET('/rooms')]);
			if (!d.data || !r.data) throw new Error('loading devices failed');
			rooms = r.data;
			devices = d.data;
		} catch {
			loadFailed = true;
		}
	}
	void load();

	let pairing = $state(false);
	let announcement = $state('');

	let editing = $state<Device>();

	function saved(device: Device) {
		devices = devices?.map((d) => (d.id === device.id ? device : d));
	}

	function revoked(id: string) {
		devices = devices?.filter((d) => d.id !== id);
	}

	// undefined: closed; {}: add; { room }: rename; { room, deleting }: delete.
	let roomDialog = $state<{ room?: Room; deleting?: boolean }>();
	const roomsId = $props.id();
	const devicesIn = (roomId: string) => devices?.filter((d) => d.roomId === roomId).length ?? 0;
	const countText = (n: number) => (n === 0 ? 'No devices' : n === 1 ? '1 device' : `${n} devices`);

	function roomSaved(room: Room) {
		const exists = rooms.some((r) => r.id === room.id);
		rooms = exists ? rooms.map((r) => (r.id === room.id ? room : r)) : [...rooms, room];
	}

	// Mirrors the server: devices of a deleted room have no room.
	function roomDeleted(id: string) {
		rooms = rooms.filter((r) => r.id !== id);
		devices = devices?.map((d) => (d.roomId === id ? { ...d, roomId: null } : d));
	}

	function openPairing() {
		announcement = '';
		pairing = true;
	}

	function paired(list: Device[], device: Device) {
		devices = list;
		pairing = false;
		announcement = `${device.name} paired.`;
	}
</script>

<svelte:head>
	<title>Devices · Alfred</title>
</svelte:head>

<div class="page-head">
	<div>
		<h1>Devices</h1>
		<p class="muted">Speakers and apps paired with this server.</p>
	</div>
	<button class="btn" type="button" disabled={pairing} onclick={openPairing}>
		Create pairing code
	</button>
</div>

<!-- Not role="status": the shared Loading already uses it. -->
<p class="announcement" aria-live="polite">{announcement}</p>

{#if pairing}
	<PairingBox
		knownIds={devices?.map((d) => d.id) ?? []}
		onpaired={paired}
		onclose={() => (pairing = false)}
	/>
{/if}

{#if loadFailed}
	<ErrorState
		title="Could not load devices"
		text="Check that Alfred is running, then try again."
		onretry={load}
	/>
{:else if !devices}
	<Loading />
{:else if devices.length === 0}
	<EmptyState
		icon={Speaker}
		title="No devices yet"
		text="Create a pairing code and enter it on the new device."
	/>
{:else}
	<div class="table-wrap">
		<table>
			<thead>
				<tr>
					<th>Name</th>
					<th>Room</th>
					<th>Status</th>
					<th><span class="sr-only">Actions</span></th>
				</tr>
			</thead>
			<tbody>
				{#each devices as device (device.id)}
					<tr>
						<td>
							<div class="name">{device.name}</div>
							<div class="sub">{TYPE_LABEL[device.type]}</div>
						</td>
						<td class="sub">
							<span class="cell-label">Room:</span>
							{roomName(device.roomId)}
						</td>
						<td class="sub">
							<span class="status" class:online={device.online}>
								<span class="dot" aria-hidden="true"></span>
								<span>
									{#if device.online}
										Online
									{:else if device.lastSeenAt}
										Offline · seen <time datetime={device.lastSeenAt}>
											{timeAgo(device.lastSeenAt)}
										</time>
									{:else}
										Offline · never seen
									{/if}
								</span>
							</span>
						</td>
						<td>
							<div class="actions">
								<button
									class="btn ghost"
									type="button"
									aria-label="Edit {device.name}"
									onclick={() => (editing = device)}
								>
									Edit
								</button>
							</div>
						</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
{/if}

{#if devices}
	<section class="rooms" aria-labelledby={roomsId}>
		<div class="page-head">
			<div>
				<h2 id={roomsId}>Rooms</h2>
				<p class="muted">Alfred uses the room of a device for commands like “light on”.</p>
			</div>
			<button class="btn" type="button" onclick={() => (roomDialog = {})}>Add room</button>
		</div>
		{#if rooms.length === 0}
			<p class="muted">No rooms yet.</p>
		{:else}
			<div class="table-wrap">
				<table>
					<thead>
						<tr>
							<th>Name</th>
							<th>Devices</th>
							<th><span class="sr-only">Actions</span></th>
						</tr>
					</thead>
					<tbody>
						{#each rooms as room (room.id)}
							<tr>
								<td class="name">{room.name}</td>
								<td class="sub">{countText(devicesIn(room.id))}</td>
								<td>
									<div class="actions">
										<button
											class="btn ghost"
											type="button"
											aria-label="Rename {room.name}"
											onclick={() => (roomDialog = { room })}
										>
											Rename
										</button>
										<button
											class="btn ghost"
											type="button"
											aria-label="Delete {room.name}"
											onclick={() => (roomDialog = { room, deleting: true })}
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
{/if}

{#if roomDialog}
	<RoomDialog
		room={roomDialog.room}
		deleting={roomDialog.deleting}
		deviceCount={roomDialog.room ? devicesIn(roomDialog.room.id) : 0}
		onsaved={roomSaved}
		ondeleted={roomDeleted}
		onclose={() => (roomDialog = undefined)}
	/>
{/if}

{#if editing}
	<DeviceDialog
		device={editing}
		{rooms}
		onsaved={saved}
		onrevoked={revoked}
		onclose={() => (editing = undefined)}
	/>
{/if}

<style>
	.rooms {
		margin-top: 32px;
	}

	.rooms h2 {
		font-weight: 500;
	}

	.announcement {
		margin: 0 0 12px;
		color: var(--success);
	}

	.announcement:empty {
		display: none;
	}

	.status {
		display: inline-flex;
		align-items: center;
		gap: 6px;
	}

	.dot {
		flex: none;
		width: 8px;
		height: 8px;
		border-radius: 50%;
		background: var(--muted);
	}

	.online {
		color: var(--success);
	}

	.online .dot {
		background: var(--success);
	}
</style>
