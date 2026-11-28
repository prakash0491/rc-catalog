import 'server-only';

import { NextResponse } from 'next/server';
import { consumeRateLimit } from '@/lib/security/rate-limit';
import { readBoundedJson, RequestBodyTooLarge } from '@/lib/security/body';
import { z } from 'zod';

import { buildApiError, buildApiSuccess } from '@/lib/api-utils';
import { getGuestSessionId } from '@/lib/guest-session';
import { verifyCheckoutPayment } from '@/lib/orders';
import { RazorpayConfigError } from '@/lib/razorpay';

const verifySchema = z.object({
  razorpayOrderId: z.string().min(1).max(128),
  razorpayPaymentId: z.string().min(1).max(128),
  razorpaySignature: z.string().min(1).max(128),
});

export async function POST(request: Request) {
  try {
    const limited = await consumeRateLimit('checkout-verify', request.headers);
    if (limited) return limited;
    const session = await getGuestSessionId();

    if (!session) {
      return NextResponse.json(buildApiError('Authentication required.', 'UNAUTHORIZED'), { status: 401 });
    }

    const body = await readBoundedJson(request, 8192).catch(error => {
      if (error instanceof RequestBodyTooLarge) throw error;
      return null;
    });
    const parsed = verifySchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        buildApiError(parsed.error.issues[0]?.message ?? 'Invalid input.', 'VALIDATION_ERROR'),
        { status: 400 }
      );
    }

    const result = await verifyCheckoutPayment({
      customerId: session,
      razorpayOrderId: parsed.data.razorpayOrderId,
      razorpayPaymentId: parsed.data.razorpayPaymentId,
      razorpaySignature: parsed.data.razorpaySignature,
    });

    return NextResponse.json(buildApiSuccess(result));
  } catch (error: unknown) {
    if (error instanceof RequestBodyTooLarge) return NextResponse.json(buildApiError('Request is too large.', 'REQUEST_TOO_LARGE'), { status: 413 });
    if (error instanceof Error) {
      if (error.message === 'ORDER_NOT_FOUND') {
        return NextResponse.json(buildApiError('Order not found.', 'ORDER_NOT_FOUND'), { status: 404 });
      }

      if (error.message === 'VERIFICATION_FAILED') {
        return NextResponse.json(
          buildApiError('Payment verification failed. Please contact support if you were charged.', 'VERIFICATION_FAILED'),
          { status: 400 }
        );
      }

      if (error.message === 'AMOUNT_MISMATCH') {
        return NextResponse.json(
          buildApiError('Payment amount does not match the order. Please contact support.', 'AMOUNT_MISMATCH'),
          { status: 400 }
        );
      }

      if (error.message === 'REFUND_REQUIRED') {
        return NextResponse.json(buildApiError('Payment was received but the order could not be fulfilled. Please contact support.', 'REFUND_REQUIRED'), { status: 409 });
      }

      if (error.message === 'STOCK_CONFLICT') {
        return NextResponse.json(
          buildApiError('Your order could not be finalized because stock changed. Please contact support.', 'STOCK_CONFLICT'),
          { status: 409 }
        );
      }

      if (error.message === 'PAYMENT_NOT_CAPTURED') {
        return NextResponse.json(
          buildApiError('Payment capture is pending. Please check your order status shortly.', 'PAYMENT_NOT_CAPTURED'),
          { status: 409 }
        );
      }

      if (error instanceof RazorpayConfigError) {
        return NextResponse.json(buildApiError('Payments are temporarily unavailable.', 'PAYMENT_NOT_CONFIGURED'), { status: 503 });
      }
    }

    console.error('Unable to verify checkout payment');
    return NextResponse.json(buildApiError('Unable to verify payment. Please try again.', 'INTERNAL_SERVER_ERROR'), {
      status: 500,
    });
  }
}
