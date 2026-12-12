<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { api } from '#lib/api/client.ts';
	import { SERVER_UNREACHABLE } from '#lib/auth.ts';
	import ErrorState from '#lib/components/ErrorState.svelte';
	import Field from '#lib/components/Field.svelte';

	let username = $state('');
	let password = $state('');
	let errors = $state<Record<string, string>>({});
	let failure = $state<{ title: string; text?: string }>();
	let busy = $state(false);

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		failure = undefined;
		errors = {};
		if (!username.trim()) errors.username = 'Enter your username.';
		if (!password) errors.password = 'Enter your password.';
		if (Object.keys(errors).length) return;

		busy = true;
		try {
			const { data, error } = await api.POST('/auth/login', { body: { username, password } });
			if (data) return await goto(resolve('/'), { invalidateAll: true });
			failure = { title: error.message };
			password = '';
		} catch {
			failure = SERVER_UNREACHABLE;
		} finally {
			busy = false;
		}
	}
</script>

<svelte:head>
	<title>Log in · Alfred</title>
</svelte:head>

<h1>Log in to Alfred</h1>

<form novalidate onsubmit={submit}>
	<Field
		label="Username"
		bind:value={username}
		error={errors.username}
		autocomplete="username"
		autocapitalize="none"
	/>
	<Field
		label="Password"
		type="password"
		bind:value={password}
		error={errors.password}
		autocomplete="current-password"
	/>
	{#if failure}<ErrorState title={failure.title} text={failure.text} />{/if}
	<button class="btn primary" type="submit" disabled={busy}>
		{busy ? 'Logging in…' : 'Log in'}
	</button>
</form>

<p class="muted hint">
	Forgot your password? Reset it on the server with <code>alfred-server reset-password</code>.
</p>

<style>
	.hint {
		margin: 0;
		font-size: 12.5px;
	}

	form {
		display: grid;
		gap: 16px;
	}
</style>
