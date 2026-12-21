<script lang="ts">
	import { api } from '#lib/api/client.ts';
	import type { components } from '#lib/api/schema.d.ts';
	import { SERVER_UNREACHABLE } from '#lib/auth.ts';
	import ErrorState from '#lib/components/ErrorState.svelte';
	import VoiceDialog from './VoiceDialog.svelte';

	type Voice = components['schemas']['Voice'];
	type Props = {
		voices: Voice[];
		onchange: (voices: Voice[]) => void;
		ondeleted: (id: string) => void;
	};
	let { voices, onchange, ondeleted }: Props = $props();
	const id = $props.id();

	// undefined: closed; {}: add; { voice }: edit; { voice, deleting }: delete.
	let dialog = $state<{ voice?: Voice; deleting?: boolean }>();
	let failure = $state<{ title: string; text?: string }>();

	function saved(voice: Voice) {
		const exists = voices.some((v) => v.id === voice.id);
		onchange(exists ? voices.map((v) => (v.id === voice.id ? voice : v)) : [...voices, voice]);
	}

	function deleted(voiceId: string) {
		onchange(voices.filter((v) => v.id !== voiceId));
		ondeleted(voiceId);
	}

	let playing: HTMLAudioElement | undefined;
	async function play(voice: Voice) {
		failure = undefined;
		playing?.pause();
		try {
			const { data, error } = await api.GET('/voices/{id}/audio', {
				params: { path: { id: voice.id } },
				parseAs: 'blob'
			});
			if (!data) {
				failure = { title: error.message };
				return;
			}
			const url = URL.createObjectURL(data);
			playing = new Audio(url);
			playing.onended = () => URL.revokeObjectURL(url);
			await playing.play();
		} catch {
			failure = SERVER_UNREACHABLE;
		}
	}
</script>

<section aria-labelledby="{id}-title">
	<div class="head">
		<div>
			<h2 id="{id}-title">Custom voices</h2>
			<p class="muted">
				Recordings Alfred can speak with. Only voice-cloning models such as CosyVoice3 or VoxCPM2
				use them; choose one as the voice of text to speech above.
			</p>
		</div>
		<button class="btn" type="button" onclick={() => (dialog = {})}>Add voice</button>
	</div>
	{#if failure}<ErrorState title={failure.title} text={failure.text} />{/if}
	{#if voices.length === 0}
		<p class="muted">No custom voices yet.</p>
	{:else}
		<div class="table-wrap">
			<table>
				<thead>
					<tr>
						<th>Voice</th>
						<th>Length</th>
						<th><span class="sr-only">Actions</span></th>
					</tr>
				</thead>
				<tbody>
					{#each voices as voice (voice.id)}
						<tr>
							<td>
								<div class="name">{voice.name}</div>
								<div class="sub">{voice.referenceText || 'No reference text yet.'}</div>
							</td>
							<td class="sub">
								<span class="cell-label">Length:</span>
								<span>{(voice.durationMs / 1000).toFixed(1)} s</span>
							</td>
							<td>
								<div class="actions">
									<button
										class="btn ghost"
										type="button"
										aria-label="Play {voice.name}"
										onclick={() => play(voice)}
									>
										Play
									</button>
									<button
										class="btn ghost"
										type="button"
										aria-label="Edit {voice.name}"
										onclick={() => (dialog = { voice })}
									>
										Edit
									</button>
									<button
										class="btn ghost"
										type="button"
										aria-label="Delete {voice.name}"
										onclick={() => (dialog = { voice, deleting: true })}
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
	<VoiceDialog
		voice={dialog.voice}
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
