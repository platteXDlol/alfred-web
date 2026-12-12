// Same rule as the contract (Credentials.password minLength) and alfred-server.
export const MIN_PASSWORD_LENGTH = 10;

// Client-side check before sending a new password; the server checks again.
export function newPasswordErrors(password: string, repeat: string): Record<string, string> {
	if ([...password].length < MIN_PASSWORD_LENGTH) {
		return { password: `Must be at least ${MIN_PASSWORD_LENGTH} characters.` };
	}
	return repeat === password ? {} : { repeat: 'Passwords do not match.' };
}

export const SERVER_UNREACHABLE = {
	title: 'Server not reachable',
	text: 'Check that Alfred is running, then try again.'
};
