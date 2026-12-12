<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { api } from '#lib/api/client.ts';
	import { newPasswordErrors, SERVER_UNREACHABLE } from '#lib/auth.ts';
	import ErrorState from '#lib/components/ErrorState.svelte';
	import Field from '#lib/components/Field.svelte';

	let username = $state('');
	let password = $state('');
	let repeat = $state('');
	let errors = $state<Record<string, string>>({});
	let failure = $state<{ title: string; text?: string; code?: string }>();
	let busy = $state(false);

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		failure = undefined;
		errors = username.trim()
			? newPasswordErrors(password, repeat)
			: { username: 'Enter a username.' };
		if (Object.keys(errors).length) return;

		busy = true;
		try {
			const { data, error } = await api.POST('/setup', {
				body: { username: username.trim(), password }
			});
			if (data) return await goto(resolve('/'), { invalidateAll: true });
			if (error.fields) errors = error.fields;
			else failure = { title: error.message, code: error.code };
		} catch {
			failure = SERVER_UNREACHABLE;
		} finally {
			busy = false;
		}
	}
</script>

<svelte:head>
	<title>Set up · Alfred</title>
</svelte:head>

<div>
	<h1>Set up Alfred</h1>
	<p class="muted">Create the owner account. You use it to log in to this dashboard.</p>
</div>

<form novalidate onsubmit={submit}>
	<Field
		label="Username"
		bind:value={username}
		error={errors.username}
		help="You use this name to log in."
		autocomplete="username"
		autocapitalize="none"
		maxlength={64}
	/>
	<Field
		label="Password"
		type="password"
		bind:value={password}
		error={errors.password}
		help="At least 10 characters. A short sentence is easy to remember."
		autocomplete="new-password"
	/>
	<Field
		label="Repeat password"
		type="password"
		bind:value={repeat}
		error={errors.repeat}
		autocomplete="new-password"
	/>
	{#if failure}
		<ErrorState title={failure.title} text={failure.text} />
		{#if failure.code === 'setup_done'}<a href={resolve('/login')}>Log in</a>{/if}
	{/if}
	<button class="btn primary" type="submit" disabled={busy}>
		{busy ? 'Creating account…' : 'Create account'}
	</button>
</form>

<style>
	p {
		margin: 4px 0 0;
	}

	form {
		display: grid;
		gap: 16px;
	}
</style>
