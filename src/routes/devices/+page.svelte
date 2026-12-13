<script lang="ts">
	import Speaker from '@lucide/svelte/icons/speaker';
	import { api } from '#lib/api/client.ts';
	import type { components } from '#lib/api/schema.d.ts';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import ErrorState from '#lib/components/ErrorState.svelte';
	import Loading from '#lib/components/Loading.svelte';
	import { timeAgo } from '#lib/time.ts';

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
</script>

<svelte:head>
	<title>Devices · Alfred</title>
</svelte:head>

<div class="page-head">
	<div>
		<h1>Devices</h1>
		<p class="muted">Speakers and apps paired with this server.</p>
	</div>
</div>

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
						</td>
						<td></td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
{/if}

<style>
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
