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
  const { variantId, quantity, cartId } = await req.json();
  const attributes = getConsentAttributes(req);

  try {
    let cart;
    if (cartId) {
      cart = await addToCart(cartId, variantId, quantity);
      // Update consent attribute on existing cart (fire-and-forget, non-blocking)
      if (attributes) {
        updateCartAttributes(cartId, attributes).catch(() => {});
      }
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
