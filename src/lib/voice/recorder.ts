import { micError } from './audio.ts';

/** Whether this page may use the microphone (HTTPS or localhost). */
export const canRecord = () => window.isSecureContext && !!navigator.mediaDevices?.getUserMedia;

/**
 * Starts recording the microphone as a compressed file (WebM/Opus in most browsers, which the
 * server accepts). stop() ends it, releases the microphone and returns the file.
 */
export async function startRecording(): Promise<{ stop: () => Promise<Blob> }> {
	if (!canRecord()) throw new Error('Recording needs HTTPS or localhost.');
	const stream = await navigator.mediaDevices
		.getUserMedia({ audio: true })
		.catch((err: unknown) => {
			throw micError(err);
		});
	const recorder = new MediaRecorder(stream);
	const chunks: Blob[] = [];
	recorder.ondataavailable = (e) => chunks.push(e.data);
	recorder.start();
	return {
		stop: () =>
			new Promise((resolve) => {
				recorder.onstop = () => {
					stream.getTracks().forEach((t) => t.stop());
					resolve(new Blob(chunks, { type: recorder.mimeType || 'audio/webm' }));
				};
				recorder.stop();
			})
	};
}
