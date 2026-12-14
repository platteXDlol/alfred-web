<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import MessageCircle from '@lucide/svelte/icons/message-circle';
	import Mic from '@lucide/svelte/icons/mic';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import ErrorState from '#lib/components/ErrorState.svelte';
	import { openMic, PcmPlayer } from '#lib/voice/audio.ts';
	import { VoiceSession, type VoiceState } from '#lib/voice/session.svelte.ts';

	// Created on the first press: browsers only allow sound after a user gesture.
	let player: PcmPlayer | null = null;
	const session = new VoiceSession({
		player: { play: (pcm, format) => player?.play(pcm, format), stop: () => player?.stop() },
		openMic,
		// A clean close means the session ended; the layout guard then shows the login.
		onEnded: () => void invalidateAll()
	});

	$effect(() => {
		session.connect();
		return () => {
			session.close();
			player?.close();
		};
	});

	const labels: Record<VoiceState, string> = {
		connecting: 'Connecting…',
		idle: 'Ready',
		listening: 'Listening…',
		thinking: 'Thinking…',
		speaking: 'Speaking…',
		offline: 'Disconnected'
	};
	const usable = $derived(session.state !== 'connecting' && session.state !== 'offline');
	const streaming = $derived(session.state === 'thinking' || session.state === 'speaking');

	function press() {
		if (!usable) return;
		player ??= new PcmPlayer();
		void player.resume();
		void session.startTalking();
	}

	function release() {
		void session.stopTalking();
	}

	// Space talks anywhere on the page, except where it types or presses another control.
	function takesSpace(target: EventTarget | null) {
		return (
			target instanceof Element &&
			!target.closest('.ptt') &&
			!!target.closest('input, textarea, select, button, a, [contenteditable]')
		);
	}

	function keydown(e: KeyboardEvent) {
		if (e.code !== 'Space' || takesSpace(e.target)) return;
		e.preventDefault(); // no page scroll
		if (!e.repeat) press();
	}

	function keyup(e: KeyboardEvent) {
		if (e.code !== 'Space' || takesSpace(e.target)) return;
		e.preventDefault(); // a focused talk button must not also "click"
		release();
	}

	const time = (ms: number) =>
		new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
</script>

<svelte:head>
	<title>Talk · Alfred</title>
</svelte:head>

<svelte:window onkeydown={keydown} onkeyup={keyup} />

<div class="page-head">
	<div>
		<h1>Talk</h1>
		<p class="muted">Hold the button and speak. Alfred answers out loud.</p>
	</div>
</div>

<section class="talk">
	<button
		class="ptt"
		type="button"
		data-state={session.state}
		disabled={!usable}
		aria-label="Hold to talk"
		onpointerdown={(e) => {
			// Capture keeps pointerup on the button when the finger slides off; optional.
			try {
				e.currentTarget.setPointerCapture(e.pointerId);
			} catch {
				/* no active pointer, e.g. a synthetic event */
			}
			press();
		}}
		onpointerup={release}
		onpointercancel={release}
		oncontextmenu={(e) => e.preventDefault()}
	>
		<Mic size={40} aria-hidden="true" />
	</button>
	<p class="status" role="status">{labels[session.state]}</p>
	<p class="muted hint">Hold to talk · or hold Space</p>

	{#if session.state === 'offline'}
		<button class="btn" type="button" onclick={() => session.connect()}>Reconnect</button>
	{/if}
	{#if typeof window !== 'undefined' && !window.isSecureContext}
		<p class="muted">The microphone needs HTTPS or localhost.</p>
	{/if}
</section>

{#if session.error}
	<div class="error">
		<ErrorState title={session.error.message}>
			{#if session.error.code === 'not_configured'}
				<a href={resolve('/settings')}>Settings</a>
			{/if}
		</ErrorState>
	</div>
{/if}

{#if session.answers.length}
	<ol class="answers" aria-label="Answers">
		{#each session.answers as answer, i (answer.at)}
			<li>
				<span class="text">
					{answer.text}{#if streaming && i === session.answers.length - 1}<span
							class="caret"
							aria-hidden="true"
						></span>{/if}
				</span>
				<time class="muted" datetime={new Date(answer.at).toISOString()}>{time(answer.at)}</time>
			</li>
		{/each}
	</ol>
{:else}
	<EmptyState
		icon={MessageCircle}
		title="Ask Alfred something"
		text="Hold the button or Space, speak, then let go."
	/>
{/if}

<style>
	.talk {
		display: grid;
		justify-items: center;
		gap: 8px;
		padding: 24px 0 32px;
	}

	/* The talk button is also the state visual: its ring shows what Alfred does. */
	.ptt {
		position: relative;
		display: grid;
		place-items: center;
		width: 160px;
		height: 160px;
		border: 1px solid var(--control);
		border-radius: 50%;
		background: var(--rail);
		color: var(--text);
		cursor: pointer;
		touch-action: none; /* holding must not scroll or zoom */
		user-select: none;
		-webkit-user-select: none;
	}

	.ptt::after {
		position: absolute;
		inset: -8px;
		border: 3px solid transparent;
		border-radius: 50%;
		content: '';
	}

	.ptt:disabled {
		color: var(--muted);
		cursor: default;
	}

	.ptt[data-state='connecting']::after,
	.ptt[data-state='offline']::after {
		border: 2px dashed var(--control);
	}

	.ptt[data-state='listening'] {
		border-color: var(--accent);
		background: var(--subtle);
	}

	.ptt[data-state='listening']::after {
		border-color: var(--accent);
		animation: pulse 1s ease-in-out infinite;
	}

	.ptt[data-state='thinking']::after {
		border-top-color: var(--accent);
		animation: spin 1s linear infinite;
	}

	.ptt[data-state='speaking']::after {
		border-color: var(--accent);
		animation: breathe 2s ease-in-out infinite;
	}

	@keyframes pulse {
		50% {
			transform: scale(1.06);
		}
	}

	@keyframes spin {
		to {
			transform: rotate(1turn);
		}
	}

	@keyframes breathe {
		50% {
			opacity: 0.4;
		}
	}

	.status {
		margin: 8px 0 0;
		font-weight: 500;
	}

	.hint {
		margin: 0;
	}

	.error {
		margin-bottom: 16px;
	}

	.answers {
		display: grid;
		margin: 0;
		padding: 0;
		border: 1px solid var(--border);
		border-radius: 8px;
		list-style: none;
	}

	.answers li {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 12px;
		padding: 10px 12px;
		border-bottom: 1px solid var(--border);
	}

	.answers li:last-child {
		border-bottom: 0;
	}

	.answers time {
		flex: none;
		font-size: 12.5px;
	}

	.caret {
		display: inline-block;
		width: 2px;
		height: 1em;
		margin-left: 2px;
		vertical-align: text-bottom;
		background: var(--accent);
		animation: breathe 1s step-end infinite;
	}

	@media (max-width: 767px) {
		.ptt {
			width: 128px;
			height: 128px;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.ptt::after,
		.caret {
			animation: none;
		}
	}
</style>
