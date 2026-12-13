const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

// Short past time for lists, e.g. "5 min ago"; older than 30 days shows the date.
export function timeAgo(iso: string, now = Date.now()): string {
	const ms = Math.max(0, now - Date.parse(iso)); // a clock slightly ahead is not "in the future"
	if (ms < MINUTE) return 'just now';
	if (ms < HOUR) return `${Math.floor(ms / MINUTE)} min ago`;
	if (ms < DAY) return `${Math.floor(ms / HOUR)} h ago`;
	if (ms < 30 * DAY) {
		const days = Math.floor(ms / DAY);
		return `${days} ${days === 1 ? 'day' : 'days'} ago`;
	}
	return new Date(iso).toLocaleDateString();
}
