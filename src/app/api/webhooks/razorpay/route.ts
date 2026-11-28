import 'server-only';

import { NextRequest, NextResponse } from 'next/server';
import { readBoundedBody, RequestBodyTooLarge } from '@/lib/security/body';

import { handleRazorpayWebhookEvent, type RazorpayWebhookPayload } from '@/lib/orders';
import { RazorpayConfigError, verifyRazorpayWebhookSignature } from '@/lib/razorpay';

export async function POST(request: NextRequest) {
  // The raw body must be used for HMAC signature verification.
  let rawBody: Uint8Array;
  try {
    rawBody = await readBoundedBody(request, 128 * 1024);
  } catch (error) {
    return NextResponse.json({ success: false }, { status: error instanceof RequestBodyTooLarge ? 413 : 400 });
  }

  let signature: string | null = null;
  const signatureHeader = request.headers.get('x-razorpay-signature');

  if (typeof signatureHeader === 'string' && signatureHeader.length > 0) {
    signature = signatureHeader;
  }

  try {
    const isValid = verifyRazorpayWebhookSignature(rawBody, signature);

    if (!isValid) {
      return NextResponse.json({ success: false }, { status: 400 });
    }

    let payload: RazorpayWebhookPayload;

    try {
      payload = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(rawBody)) as RazorpayWebhookPayload;
      if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw new Error('Invalid webhook body');
    } catch {
      return NextResponse.json({ success: false }, { status: 400 });
    }

    await handleRazorpayWebhookEvent(payload);

    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof RazorpayConfigError) {
      console.error('Razorpay webhook configuration unavailable');
      return NextResponse.json({ success: false }, { status: 503 });
    }

    console.error('Razorpay webhook failed');
    return NextResponse.json({ success: false }, { status: 500 });
  }
}
