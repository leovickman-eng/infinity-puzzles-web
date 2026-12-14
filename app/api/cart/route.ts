import { NextRequest, NextResponse } from 'next/server';
import { createCart, addToCart, updateCartLine, removeFromCart, getCart, updateCartAttributes } from '@/lib/shopify';

/** Reads _tracking_consent cookie and returns tc attribute if marketing consent is granted. */
function getConsentAttributes(req: NextRequest): Array<{ key: string; value: string }> | undefined {
  try {
    const raw = req.cookies.get('_tracking_consent')?.value;
    if (!raw) return undefined;
    const consent = JSON.parse(decodeURIComponent(raw));
    if (consent?.con?.CMP?.m === 1) {
      return [{ key: 'tc', value: '1' }];
    }
  } catch { /* invalid cookie */ }
  return undefined;
}

const ALLOWED_ATTRIBUTE_KEYS = new Set([
  'tc', '_fbp', '_fbc',
  '_utm_source', '_utm_medium', '_utm_campaign', '_utm_content', '_utm_term',
]);

/** Validates tracking attributes sent by the client (lib/tracking/meta.ts). */
function cleanAttributes(raw: unknown): Array<{ key: string; value: string }> | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out = raw
    .filter((a): a is { key: string; value: string } =>
      !!a && typeof a.key === 'string' && typeof a.value === 'string' &&
      ALLOWED_ATTRIBUTE_KEYS.has(a.key) && a.value.length > 0 && a.value.length <= 500)
    .map(({ key, value }) => ({ key, value }));
  return out.length > 0 ? out : undefined;
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const cartId = searchParams.get('cartId');
  if (!cartId) return NextResponse.json({ cart: null });

  try {
    const cart = await getCart(cartId);
    return NextResponse.json({ cart });
  } catch {
    return NextResponse.json({ cart: null });
  }
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  const { variantId, quantity, cartId } = body;
  // Prefer the attributes the client sends (consent choice + _fbp/_fbc/UTM);
  // fall back to the old _tracking_consent cookie check.
  const attributes = cleanAttributes(body.attributes) ?? getConsentAttributes(req);

  try {
    let cart;
    if (cartId) {
      // Awaited: a fire-and-forget call can be cut off when the function returns.
      const [updated] = await Promise.all([
        addToCart(cartId, variantId, quantity),
        attributes ? updateCartAttributes(cartId, attributes).catch(() => {}) : Promise.resolve(),
      ]);
      cart = updated;
    } else {
      cart = await createCart(variantId, quantity, 'SE', attributes);
    }
    return NextResponse.json({ cart });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Cart error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const { cartId, lineId, quantity } = await req.json();
  try {
    const cart =
      quantity === 0
        ? await removeFromCart(cartId, [lineId])
        : await updateCartLine(cartId, lineId, quantity);
    return NextResponse.json({ cart });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Cart error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const { cartId, lineId } = await req.json();
  try {
    const cart = await removeFromCart(cartId, [lineId]);
    return NextResponse.json({ cart });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Cart error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
