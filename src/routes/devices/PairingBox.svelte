<script lang="ts">
	import X from '@lucide/svelte/icons/x';
	import { api } from '#lib/api/client.ts';
	import type { components } from '#lib/api/schema.d.ts';
	import ErrorState from '#lib/components/ErrorState.svelte';
	import Loading from '#lib/components/Loading.svelte';

	type Device = components['schemas']['Device'];
	type PairingCode = components['schemas']['PairingCode'];
	type Props = {
		knownIds: string[];
		onpaired: (devices: Device[], device: Device) => void;
		onclose: () => void;
	};
	let { knownIds, onpaired, onclose }: Props = $props();

	const POLL_MS = 3000;
	const titleId = $props.id();

	let code = $state<PairingCode>();
	let failed = $state(false);
	let now = $state(Date.now());
	const remaining = $derived(code ? Math.max(0, Date.parse(code.expiresAt) - now) : 0);
	const expired = $derived(code !== undefined && remaining === 0);
	const countdown = $derived(
		`${Math.floor(remaining / 60_000)}:${String(Math.floor(remaining / 1000) % 60).padStart(2, '0')}`
	);

	async function create() {
		failed = false;
		code = undefined;
		try {
			const { data } = await api.POST('/devices/pairing-codes');
			if (!data) throw new Error('creating a pairing code failed');
			now = Date.now();
			code = data;
		} catch {
			failed = true;
		}
	}
	void create();

	// The countdown ticks every second.
	$effect(() => {
		const tick = setInterval(() => (now = Date.now()), 1000);
		return () => clearInterval(tick);
	});

	// While the code is valid, look for a newly paired device. Closing the box stops it.
	$effect(() => {
		if (!code || expired) return;
		const poll = setInterval(() => void check(), POLL_MS);
		return () => clearInterval(poll);
	});

	async function check() {
		try {
			const { data } = await api.GET('/devices');
			const added = data?.find((d) => !knownIds.includes(d.id));
			if (data && added) onpaired(data, added);
		} catch {
			// The next check tries again.
		}
	}
</script>

<section class="pair" aria-labelledby={titleId}>
	<div class="pair-head">
		<h2 id={titleId}>Pairing code</h2>
		<button class="btn ghost" type="button" aria-label="Close pairing code" onclick={onclose}>
			<X size={16} aria-hidden="true" />
		</button>
	</div>
	{#if failed}
		<ErrorState
			title="Could not create a pairing code"
			text="Check that Alfred is running, then try again."
			onretry={create}
		/>
	{:else if !code}
		<Loading rows={1} />
	{:else if expired}
		<p>This code has expired.</p>
		<div><button class="btn" type="button" onclick={create}>New code</button></div>
	{:else}
		<p class="code mono">{code.code.slice(0, 3)} {code.code.slice(3)}</p>
		<p class="muted">
			Enter this code on the new device. Expires in {countdown}. It works once.
		</p>
		<p class="muted">Waiting for the device…</p>
	{/if}
</section>

<style>
	.pair {
		display: grid;
		gap: 8px;
		margin-bottom: 16px;
		padding: 12px 16px 16px;
		border: 1px solid var(--border);
		border-radius: 8px;
		background: var(--rail);
	}

	.pair-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
	}

	h2 {
		font-weight: 500;
	}

	p {
		margin: 0;
	}

	.code {
		font-size: 28px;
		font-weight: 600;
		letter-spacing: 0.08em;
	}
</style>
