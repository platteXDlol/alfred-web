<script lang="ts">
	import type { components } from '#lib/api/schema.d.ts';
	import PersonalityDialog from './PersonalityDialog.svelte';

	type Personality = components['schemas']['Personality'];
	type Props = {
		personalities: Personality[];
		onchange: (personalities: Personality[]) => void;
		ondeleted: (id: string) => void;
	};
	let { personalities, onchange, ondeleted }: Props = $props();
	const id = $props.id();

	// undefined: closed; {}: add; { personality }: edit; { personality, deleting }: delete.
	let dialog = $state<{ personality?: Personality; deleting?: boolean }>();

	function saved(p: Personality) {
		const exists = personalities.some((x) => x.id === p.id);
		onchange(exists ? personalities.map((x) => (x.id === p.id ? p : x)) : [...personalities, p]);
	}

	function deleted(personalityId: string) {
		onchange(personalities.filter((p) => p.id !== personalityId));
		ondeleted(personalityId);
	}
</script>

<section aria-labelledby="{id}-title">
	<div class="head">
		<div>
			<h2 id="{id}-title">Your personalities</h2>
			<p class="muted">
				Your own descriptions of Alfred's character. Choose one as the personality above.
			</p>
		</div>
		<button class="btn" type="button" onclick={() => (dialog = {})}>Add personality</button>
	</div>
	{#if personalities.length === 0}
		<p class="muted">No own personalities yet.</p>
	{:else}
		<div class="table-wrap">
			<table>
				<thead>
					<tr>
						<th>Personality</th>
						<th><span class="sr-only">Actions</span></th>
					</tr>
				</thead>
				<tbody>
					{#each personalities as p (p.id)}
						<tr>
							<td>
								<div class="name">{p.name}</div>
								<div class="sub">{p.text}</div>
							</td>
							<td>
								<div class="actions">
									<button
										class="btn ghost"
										type="button"
										aria-label="Edit {p.name}"
										onclick={() => (dialog = { personality: p })}
									>
										Edit
									</button>
									<button
										class="btn ghost"
										type="button"
										aria-label="Delete {p.name}"
										onclick={() => (dialog = { personality: p, deleting: true })}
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

{#if dialog}
	<PersonalityDialog
		personality={dialog.personality}
		deleting={dialog.deleting}
		onsaved={saved}
		ondeleted={deleted}
		onclose={() => (dialog = undefined)}
	/>
{/if}

<style>
	section {
		display: grid;
		gap: 12px;
		max-width: 960px;
		margin-top: 32px;
	}

	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: start;
		justify-content: space-between;
		gap: 12px;
	}

	h2 {
		margin: 0;
		font-size: 16px;
		font-weight: 500;
	}

	.head p {
		margin: 4px 0 0;
		max-width: 60ch;
	}
</style>
