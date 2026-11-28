// This module is safe to import from Edge middleware.
export function isSameOriginMutation(request: Request) {
  const origin = request.headers.get('origin');
  if (!origin || request.headers.get('sec-fetch-site') === 'cross-site') return false;
  const canonical = new URL(request.url);
  // Next can reconstruct the URL with a loopback hostname when binding locally.
  // Host reflects the browser's target; do not consult forwarded-host headers.
  const host = request.headers.get('host') ?? canonical.host;
  const protocol = process.env.VERCEL === '1' ? 'https:' : canonical.protocol;
  return origin === protocol + '//' + host.toLowerCase();
}

export function hasOversizedBody(request: Request, limit: number) {
  const length = request.headers.get('content-length');
  return length !== null && (!/^\d+$/.test(length) || Number(length) > limit);
}

export const MAX_UPLOAD_REQUEST_BYTES = 4_500_000;
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
