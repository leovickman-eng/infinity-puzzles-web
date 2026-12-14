/**
 * Updates the tracking attributes on the visitor's Shopify cart when they make
 * a choice in the cookie banner, so the order carries tc / _fbp / _fbc / UTM.
 *
 * Consent itself is passed to Shopify by the Customer Privacy API in the
 * cookie banner (components/consent/CookieBanner.tsx). This route no longer
 * writes the _tracking_consent cookie by hand: Shopify did not accept that format.
 */
import { NextRequest, NextResponse } from 'next/server';
import { updateCartAttributes } from '@/lib/shopify';

const ALLOWED_ATTRIBUTE_KEYS = new Set([
  'tc', '_fbp', '_fbc',
  '_utm_source', '_utm_medium', '_utm_campaign', '_utm_content', '_utm_term',
]);

export async function POST(req: NextRequest) {
  const { cartId, attributes } = (await req.json()) as {
    cartId?: string;
    attributes?: Array<{ key: string; value: string }>;
  };

  const clean = Array.isArray(attributes)
    ? attributes.filter(
        (a) => a && typeof a.key === 'string' && typeof a.value === 'string' &&
          ALLOWED_ATTRIBUTE_KEYS.has(a.key) && a.value.length > 0 && a.value.length <= 500,
      )
    : [];

  if (cartId && clean.length > 0) {
    try {
      await updateCartAttributes(cartId, clean);
    } catch {
      /* the cart may have expired — nothing to update */
    }
  }

  return NextResponse.json({ ok: true });
}
