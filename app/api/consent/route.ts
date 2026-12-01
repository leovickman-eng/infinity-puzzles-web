/**
 * Sets Shopify's _tracking_consent cookie directly on .infinity-puzzle.com.
 *
 * Also updates the Shopify cart attribute 'tc' (tracking consent) if a cartId
 * is provided, so the custom pixel can read consent from checkout customAttributes
 * without any CORS issues.
 *
 * Cookie format: {"con":{"CMP":{"a":1,"m":1,"p":1,"s":1}}}
 *   a = analytics, m = marketing, p = preferences, s = sale_of_data  (0 or 1)
 */
import { NextRequest, NextResponse } from 'next/server';
import { updateCartAttributes } from '@/lib/shopify';

export async function POST(req: NextRequest) {
  const { granted, cartId } = await req.json() as { granted: boolean; cartId?: string };
  const bit = granted ? 1 : 0;

  const consentValue = JSON.stringify({
    con: { CMP: { a: bit, m: bit, p: bit, s: bit } },
  });

  // Max-Age 1 year in seconds
  const maxAge = 60 * 60 * 24 * 365;

  // If user has a cart, update the tracking consent attribute so the pixel can read it
  if (cartId) {
    // Fire-and-forget — don't block the cookie response
    updateCartAttributes(cartId, [{ key: 'tc', value: granted ? '1' : '0' }]).catch(() => {});
  }

  const res = NextResponse.json({ ok: true });

  res.headers.set(
    'Set-Cookie',
    `_tracking_consent=${encodeURIComponent(consentValue)}; Domain=.infinity-puzzle.com; Path=/; Max-Age=${maxAge}; SameSite=Lax; Secure`,
  );

  return res;
}
