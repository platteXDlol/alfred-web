<script lang="ts">
	let { rows = 3 }: { rows?: number } = $props();
</script>

<div class="loading" role="status" aria-busy="true">
	<span class="sr-only">Loading</span>
	{#each { length: rows }, i (i)}
		<div class="row" aria-hidden="true"></div>
	{/each}
</div>

<style>
	.loading {
		display: grid;
		gap: 10px;
		padding: 16px 0;
	}

	.row {
		height: 10px;
		border-radius: 4px;
		background: var(--subtle);
		animation: pulse 1.4s ease-in-out infinite;
	}

	.row:last-child {
		width: 60%;
	}

	@keyframes pulse {
		50% {
			opacity: 0.5;
		}
	}
</style>
