<script lang="ts">
	import Monitor from '@lucide/svelte/icons/monitor';
	import Moon from '@lucide/svelte/icons/moon';
	import Sun from '@lucide/svelte/icons/sun';
	import { applyTheme, loadTheme, osDarkMode, saveTheme, type Theme } from './theme';

	const options = [
		{ value: 'system', label: 'System', icon: Monitor },
		{ value: 'light', label: 'Light', icon: Sun },
		{ value: 'dark', label: 'Dark', icon: Moon }
	] as const;

	let theme = $state<Theme>(loadTheme());

	$effect(() => {
		saveTheme(theme);
		applyTheme(theme);
		if (theme !== 'system') return;
		const os = osDarkMode();
		const follow = () => applyTheme('system');
		os.addEventListener('change', follow);
		return () => os.removeEventListener('change', follow);
	});
</script>

<fieldset class="seg">
	<legend class="sr-only">Theme</legend>
	{#each options as { value, label, icon: Icon } (value)}
		<label title={label}>
			<input type="radio" name="theme" {value} bind:group={theme} />
			<Icon size={16} aria-hidden="true" />
			<span class="label">{label}</span>
		</label>
	{/each}
</fieldset>

<style>
	.seg {
		display: inline-flex;
		gap: 2px;
		margin: 0;
		padding: 2px;
		border: 1px solid var(--control);
		border-radius: 6px;
	}

	label {
		position: relative;
		display: flex;
		align-items: center;
		gap: 5px;
		padding: 3px 8px;
		border-radius: 4px;
		font-size: 12.5px;
		color: var(--muted);
		cursor: pointer;
	}

	input {
		position: absolute;
		inset: 0;
		margin: 0;
		opacity: 0;
		cursor: pointer;
	}

	label:has(input:checked) {
		background: var(--subtle);
		color: var(--text);
		font-weight: 500;
	}

	label:has(input:focus-visible) {
		outline: 2px solid var(--accent);
		outline-offset: 1px;
	}

	/* Small screens: icons only; the text stays for screen readers. */
	@media (max-width: 767px) {
		.label {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip: rect(0 0 0 0);
		}
	}

	@media (pointer: coarse) {
		label {
			min-width: 44px;
			min-height: 44px;
			justify-content: center;
		}
	}
</style>
