import * as crypto from 'crypto';

export function timingSafeEqualString(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ab.length !== bb.length) return false;
  return crypto.timingSafeEqual(ab, bb);
}

export function hmacSha256Hex(secret: string, payload: string): string {
  return crypto.createHmac('sha256', secret).update(payload).digest('hex');
}

/** Razorpay webhook signature: HMAC SHA256 of raw body */
export function verifyRazorpaySignature(
  rawBody: string,
  signature: string | undefined,
  secret: string | undefined,
): boolean {
  if (!secret) {
    // Allow only in non-production when secret unset (dev simulator)
    return process.env.NODE_ENV !== 'production';
  }
  if (!signature) return false;
  const expected = hmacSha256Hex(secret, rawBody);
  return timingSafeEqualString(expected, signature);
}

export function randomOtp(digits = 6): string {
  const max = 10 ** digits;
  const n = crypto.randomInt(0, max);
  return String(n).padStart(digits, '0');
}
