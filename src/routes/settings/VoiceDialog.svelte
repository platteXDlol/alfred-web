<script lang="ts">
	import { onDestroy, untrack } from 'svelte';
	import { api } from '#lib/api/client.ts';
	import type { components } from '#lib/api/schema.d.ts';
	import { SERVER_UNREACHABLE } from '#lib/auth.ts';
	import Dialog from '#lib/components/Dialog.svelte';
	import ErrorState from '#lib/components/ErrorState.svelte';
	import Field from '#lib/components/Field.svelte';
	import { canRecord, startRecording } from '#lib/voice/recorder.ts';

	type Voice = components['schemas']['Voice'];
	// No voice: add one. A voice: edit it, or with deleting: confirm its deletion.
	type Props = {
		voice?: Voice;
		deleting?: boolean;
		onsaved: (voice: Voice) => void;
		ondeleted: (id: string) => void;
		onclose: () => void;
	};
	let { voice, deleting = false, onsaved, ondeleted, onclose }: Props = $props();
	const id = $props.id();

	// The dialog is created fresh for each open, so copying the props once is intended.
	const start = untrack(() => voice);
	const title = untrack(() => (deleting ? 'Delete voice' : start ? 'Edit voice' : 'Add voice'));

	let open = $state(true);
	let name = $state(start?.name ?? '');
	let referenceText = $state(start?.referenceText ?? '');
	let clip = $state<Blob>(); // a chosen file or a recording
	let preview = $state<string>(); // object URL of a recording
	let recording = $state<{ stop: () => Promise<Blob> }>();
	let errors = $state<Record<string, string>>({});
	let failure = $state<{ title: string; text?: string }>();
	let busy = $state(false);
	const recordable = canRecord();

	function setPreview(blob?: Blob) {
		if (preview) URL.revokeObjectURL(preview);
		preview = blob && URL.createObjectURL(blob);
	}
	onDestroy(() => setPreview());

	function chooseFile(event: Event) {
		const file = (event.currentTarget as HTMLInputElement).files?.[0];
		setPreview();
		clip = file;
	}

	async function record() {
		failure = undefined;
		try {
			recording = await startRecording();
		} catch (err) {
			failure = { title: (err as Error).message };
		}
	}

	async function stop() {
		const blob = await recording?.stop();
		recording = undefined;
		clip = blob;
		setPreview(blob);
	}

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		if (recording) await stop();
		failure = undefined;
		errors = {};
		if (!deleting && !name.trim()) errors.name = 'Enter a name.';
		if (!deleting && !start && !clip)
			errors.audio = 'Choose or record a recording of at least 5 seconds.';
		if (Object.keys(errors).length) return;
		busy = true;
		try {
			if (start && deleting) {
				const { error, response } = await api.DELETE('/voices/{id}', {
					params: { path: { id: start.id } }
				});
				// 404: already gone, which is what the owner wanted.
				if (error && response.status !== 404) failure = { title: error.message };
				else {
					ondeleted(start.id);
					open = false;
				}
				return;
			}
			const { data, error, response } = start
				? await api.PATCH('/voices/{id}', {
						params: { path: { id: start.id } },
						body: { name, referenceText }
					})
				: await api.POST('/voices', {
						body: { name, audio: '', referenceText },
						bodySerializer: () => {
							const form = new FormData();
							form.append('name', name);
							form.append('referenceText', referenceText);
							form.append('audio', clip!, clip instanceof File ? clip.name : 'recording.webm');
							return form;
						}
					});
			if (data) {
				onsaved(data);
				open = false;
			} else if (error.fields) errors = error.fields;
			else if (response.status === 413) errors = { audio: error.message };
			else failure = { title: error.message };
		} catch {
			failure = SERVER_UNREACHABLE;
		} finally {
			busy = false;
		}
	}

	const describedBy = (field: string, help: string) =>
		[errors[field] && `${id}-${field}-error`, help].filter(Boolean).join(' ');
</script>

<Dialog bind:open {title} onsubmit={submit} {onclose}>
	{#if deleting && start}
		<p>
			Delete {start.name}? If Alfred speaks with this voice, he goes back to the provider's default
			voice.
		</p>
	{:else}
		<Field label="Name" bind:value={name} error={errors.name} maxlength={80} />
		{#if !start}
			<div class="field">
				<label for="{id}-file">Recording</label>
				<input
					id="{id}-file"
					type="file"
					accept="audio/*,.wav,.mp3,.ogg,.flac,.m4a,.webm"
					onchange={chooseFile}
					aria-invalid={errors.audio ? 'true' : undefined}
					aria-describedby={describedBy('audio', `${id}-file-help`)}
				/>
				{#if errors.audio}<span class="error" id="{id}-audio-error">{errors.audio}</span>{/if}
				<span class="help" id="{id}-file-help">
					One person speaking, at least 5 seconds; Alfred uses the first 14. WAV, MP3, OGG, FLAC,
					M4A or WebM, at most 100 MB.
				</span>
				<div class="record">
					{#if recording}
						<button class="btn danger" type="button" onclick={stop}>Stop</button>
						<span role="status">Recording…</span>
					{:else}
						<button class="btn" type="button" onclick={record} disabled={!recordable}>
							Record
						</button>
						{#if !recordable}
							<span class="help">Recording in the browser needs HTTPS or localhost.</span>
						{/if}
					{/if}
				</div>
				{#if preview}
					<audio controls src={preview} aria-label="Preview of the recording"></audio>
				{/if}
			</div>
		{/if}
		<div class="field">
			<label for="{id}-text">Reference text</label>
			<textarea
				id="{id}-text"
				bind:value={referenceText}
				rows="3"
				maxlength={1000}
				aria-invalid={errors.referenceText ? 'true' : undefined}
				aria-describedby={describedBy('referenceText', `${id}-text-help`)}></textarea>
			{#if errors.referenceText}
				<span class="error" id="{id}-referenceText-error">{errors.referenceText}</span>
			{/if}
			<span class="help" id="{id}-text-help">
				The words spoken in the recording; voice-cloning models sound wrong without them.
				{#if !start}Empty, or when the recording is longer than 14 seconds: Alfred writes them down
					with speech to text.{/if}
			</span>
		</div>
	{/if}
	{#if failure}<ErrorState title={failure.title} text={failure.text} />{/if}

	{#snippet footer()}
		{#if deleting}
			<!-- Destructive: start on the safe choice. Inside a modal <dialog>, autofocus is the intended way. -->
			<!-- svelte-ignore a11y_autofocus -->
			<button class="btn" type="button" onclick={() => (open = false)} autofocus>Cancel</button>
			<button class="btn danger" type="submit" disabled={busy}>
				{busy ? 'Deleting…' : 'Delete'}
			</button>
		{:else}
			<button class="btn" type="button" onclick={() => (open = false)}>Cancel</button>
			<button class="btn primary" type="submit" disabled={busy}>
				{busy ? 'Saving…' : 'Save voice'}
			</button>
		{/if}
	{/snippet}
</Dialog>

<style>
	.field {
		display: grid;
		gap: 4px;
	}

	label {
		font-weight: 500;
	}

	textarea {
		width: 100%;
		padding: 8px 10px;
		border: 1px solid var(--control);
		border-radius: 6px;
		background: var(--bg);
		resize: vertical;
	}

	.record {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
		margin-top: 4px;
	}

	.help {
		color: var(--muted);
		font-size: 12.5px;
	}

	.error {
		color: var(--danger);
		font-size: 12.5px;
	}

	audio {
		width: 100%;
	}
</style>
