<script lang="ts">
	import Clock from '@lucide/svelte/icons/clock';
	import { api } from '#lib/api/client.ts';
	import type { components } from '#lib/api/schema.d.ts';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import ErrorState from '#lib/components/ErrorState.svelte';
	import Loading from '#lib/components/Loading.svelte';
	import { timeAgo } from '#lib/time.ts';

	type Turn = components['schemas']['Turn'];
	type Stage = keyof Turn['timingsMs'];

	const PATH_LABEL: Record<Turn['path'], string> = {
		'home-assistant-intent': 'Home Assistant',
		'fast-model': 'Fast model',
		'full-model': 'Full model'
	};
	const STAGES: { stage: Stage; label: string }[] = [
		{ stage: 'speechToText', label: 'Speech to text' },
		{ stage: 'firstToken', label: 'First token' },
		{ stage: 'firstAudio', label: 'First audio' },
		{ stage: 'total', label: 'Total' }
	];
	// A stage the path skipped has no value; a dash, because 0 ms would be a real time.
	const duration = (ms?: number) =>
		ms === undefined ? '–' : ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(2)} s`;

	let turns = $state<Turn[]>();
	let deviceNames = $state<Record<string, string>>({});
	let loadFailed = $state(false);

	async function load() {
		loadFailed = false;
		turns = undefined;
		try {
			const [t, d] = await Promise.all([api.GET('/turns'), api.GET('/devices')]);
			if (!t.data || !d.data) throw new Error('loading turns failed');
			deviceNames = Object.fromEntries(d.data.map((device) => [device.id, device.name]));
			turns = t.data;
		} catch {
			loadFailed = true;
		}
	}
	void load();
</script>

<svelte:head>
	<title>Timings · Alfred</title>
</svelte:head>

<div class="page-head">
	<div>
		<h1>Timings</h1>
		<p class="muted">
			Recent voice turns: which path answered and how long each stage took, from the end of speech.
		</p>
	</div>
	<button class="btn" type="button" onclick={load} disabled={!turns && !loadFailed}>Refresh</button>
</div>

{#if loadFailed}
	<ErrorState
		title="Could not load the turns"
		text="Check that Alfred is running, then try again."
		onretry={load}
	/>
{:else if !turns}
	<Loading />
{:else if turns.length === 0}
	<EmptyState
		icon={Clock}
		title="No turns yet"
		text="Talk to Alfred; every turn shows up here with its timings."
	/>
{:else}
	<div class="table-wrap">
		<table>
			<thead>
				<tr>
					<th>Turn</th>
					<th>Path</th>
					{#each STAGES as { label } (label)}<th class="num">{label}</th>{/each}
				</tr>
			</thead>
			<tbody>
				{#each turns as turn (turn.id)}
					<tr>
						<td>
							<div class="name">{turn.transcript}</div>
							<div class="sub">
								<span>{deviceNames[turn.deviceId] ?? turn.deviceId}</span> ·
								<time datetime={turn.startedAt} title={new Date(turn.startedAt).toLocaleString()}>
									{timeAgo(turn.startedAt)}
								</time>
							</div>
						</td>
						<td class="sub">
							<span class="cell-label">Path:</span>
							<span>{PATH_LABEL[turn.path]}</span>
						</td>
						{#each STAGES as { stage, label } (stage)}
							<td class="num" class:total={stage === 'total'}>
								<span class="cell-label">{label}:</span>
								<span>{duration(turn.timingsMs[stage])}</span>
							</td>
						{/each}
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
{/if}

<style>
	.num {
		text-align: right;
		white-space: nowrap;
		font-variant-numeric: tabular-nums;
	}

	.total {
		font-weight: 500;
	}

	/* Phones: the four timings share wrapping lines instead of one line each. */
	@media (max-width: 767px) {
		td.num {
			display: inline-block;
			margin-right: 16px;
			text-align: left;
		}
	}
</style>
