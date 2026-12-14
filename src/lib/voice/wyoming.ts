// Wyoming framing (PROTOCOL.md 2): a JSON header line, optional extra data, optional payload.
// On the voice WebSocket one binary message is exactly one event (PROTOCOL.md 1.1).

export type WyomingEvent = {
	type: string;
	data: Record<string, unknown>;
	payload: Uint8Array;
};

export function encodeEvent(
	type: string,
	data?: object,
	payload: Uint8Array = new Uint8Array()
): Uint8Array<ArrayBuffer> {
	const header = new TextEncoder().encode(
		JSON.stringify({ type, data, payload_length: payload.length || undefined }) + '\n'
	);
	const msg = new Uint8Array(header.length + payload.length);
	msg.set(header);
	msg.set(payload, header.length);
	return msg;
}

type Header = {
	type?: unknown;
	data?: Record<string, unknown>;
	data_length?: number;
	payload_length?: number;
};

export function decodeEvent(msg: ArrayBuffer | ArrayBufferView): WyomingEvent {
	// isView, not instanceof: test mocks hand over typed arrays from another realm.
	const bytes = ArrayBuffer.isView(msg)
		? new Uint8Array(msg.buffer, msg.byteOffset, msg.byteLength)
		: new Uint8Array(msg);
	const nl = bytes.indexOf(10);
	if (nl < 0) throw new Error('Wyoming event without header line');
	const dec = new TextDecoder();
	const header = JSON.parse(dec.decode(bytes.subarray(0, nl))) as Header | null;
	if (typeof header?.type !== 'string') throw new Error('Wyoming event without type');
	const dataLength = Number(header.data_length ?? 0);
	const payloadLength = Number(header.payload_length ?? 0);
	const start = nl + 1;
	if (bytes.length < start + dataLength + payloadLength) throw new Error('Wyoming event cut short');
	const extra: Record<string, unknown> = dataLength
		? (JSON.parse(dec.decode(bytes.subarray(start, start + dataLength))) as Record<string, unknown>)
		: {};
	return {
		type: header.type,
		data: { ...header.data, ...extra },
		payload: bytes.slice(start + dataLength, start + dataLength + payloadLength)
	};
}
