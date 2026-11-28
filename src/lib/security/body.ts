import 'server-only';
import { hasOversizedBody } from './request';

export class RequestBodyTooLarge extends Error {}
export class InvalidRequestBody extends Error {}

export function badRequestBodyResponse(error: unknown) {
  if (error instanceof RequestBodyTooLarge) return Response.json({ success: false, error: { code: 'REQUEST_TOO_LARGE', message: 'Request is too large.' } }, { status: 413 });
  if (error instanceof InvalidRequestBody) return Response.json({ success: false, error: { code: 'INVALID_INPUT', message: 'Invalid request body.' } }, { status: 400 });
  return null;
}

export async function readBoundedBody(request: Request, maxBytes: number): Promise<Uint8Array<ArrayBuffer>> {
  if (hasOversizedBody(request, maxBytes)) throw new RequestBodyTooLarge();
  const reader = request.body?.getReader();
  if (!reader) return new Uint8Array();
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > maxBytes) {
        void reader.cancel().catch(() => {});
        throw new RequestBodyTooLarge();
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const result = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.length;
  }
  return result;
}

export async function readBoundedForm(request: Request, maxBytes: number) {
  const bytes = await readBoundedBody(request, maxBytes);
  try {
    return await new Response(bytes, { headers: { 'Content-Type': request.headers.get('content-type') ?? '' } }).formData();
  } catch {
    throw new InvalidRequestBody();
  }
}

export async function readBoundedJson(request: Request, maxBytes: number): Promise<unknown> {
  const body = await readBoundedBody(request, maxBytes);
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(body));
  } catch {
    throw new InvalidRequestBody();
  }
}
