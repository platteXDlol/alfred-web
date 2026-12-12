<script lang="ts">
	import CircleCheck from '@lucide/svelte/icons/circle-check';
	import { api } from '#lib/api/client.ts';
	import { newPasswordErrors, SERVER_UNREACHABLE } from '#lib/auth.ts';
	import ErrorState from '#lib/components/ErrorState.svelte';
	import Field from '#lib/components/Field.svelte';

	let currentPassword = $state('');
	let newPassword = $state('');
	let repeat = $state('');
	let errors = $state<Record<string, string>>({});
	let failure = $state<{ title: string; text?: string }>();
	let changed = $state(false);
	let busy = $state(false);

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		failure = undefined;
		changed = false;
		const check = newPasswordErrors(newPassword, repeat);
		errors = { newPassword: check.password, repeat: check.repeat };
		if (!currentPassword) errors.currentPassword = 'Enter your current password.';
		if (Object.values(errors).some(Boolean)) return;

		busy = true;
		try {
			const { error } = await api.POST('/auth/password', {
				body: { currentPassword, newPassword }
			});
			if (!error) {
				changed = true;
				currentPassword = newPassword = repeat = '';
			} else if (error.fields) errors = error.fields;
			else failure = { title: error.message };
		} catch {
			failure = SERVER_UNREACHABLE;
		} finally {
			busy = false;
		}
	}
</script>

<svelte:head>
	<title>Account · Alfred</title>
</svelte:head>

<h1>Account</h1>

<section aria-labelledby="change-password">
	<h2 id="change-password">Change password</h2>
	<p class="muted">After the change, all other devices and browsers are logged out.</p>

	<form novalidate onsubmit={submit}>
		<Field
			label="Current password"
			type="password"
			bind:value={currentPassword}
			error={errors.currentPassword}
			autocomplete="current-password"
		/>
		<Field
			label="New password"
			type="password"
			bind:value={newPassword}
			error={errors.newPassword}
			help="At least 10 characters."
			autocomplete="new-password"
		/>
		<Field
			label="Repeat new password"
			type="password"
			bind:value={repeat}
			error={errors.repeat}
			autocomplete="new-password"
		/>
		{#if failure}<ErrorState title={failure.title} text={failure.text} />{/if}
		<div class="actions">
			<button class="btn primary" type="submit" disabled={busy}>
				{busy ? 'Changing password…' : 'Change password'}
			</button>
			<div role="status">
				{#if changed}
					<p class="success">
						<CircleCheck size={16} aria-hidden="true" />Password changed. Other devices were logged
						out.
					</p>
				{/if}
			</div>
		</div>
	</form>
</section>

<style>
	section {
		max-width: 420px;
		margin-top: 24px;
	}

	section > p {
		margin: 4px 0 16px;
	}

	form {
		display: grid;
		gap: 16px;
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 12px;
	}

	.success {
		display: flex;
		align-items: center;
		gap: 6px;
		margin: 0;
		color: var(--success);
	}
</style>
