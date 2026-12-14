/**
 * Shopify webhook "orders/paid" -> server-side Purchase to ad platforms.
 *
 * Set up in Shopify admin: Settings -> Notifications -> Webhooks ->
 * Create webhook, event "Order payment", format JSON, URL
 * https://www.infinity-puzzle.com/api/webhooks/shopify-order
 * The signing key shown there goes into Vercel as SHOPIFY_WEBHOOK_SECRET.
 *
 * Add TikTok / Google Ads later by adding a sender to SENDERS.
 */
import { NextRequest, NextResponse } from 'next/server';
import { createHmac, timingSafeEqual } from 'crypto';
import { orderFromShopifyWebhook } from '@/lib/conversions/fromShopify';
import { sendMetaPurchase } from '@/lib/conversions/meta';
import type { ConversionOrder, SendResult } from '@/lib/conversions/types';

export const runtime = 'nodejs';

const SENDERS: Array<(o: ConversionOrder) => Promise<SendResult>> = [sendMetaPurchase];

function validSignature(rawBody: string, header: string | null): boolean {
  const secret = process.env.SHOPIFY_WEBHOOK_SECRET;
  if (!secret || !header) return false;
  const digest = createHmac('sha256', secret).update(rawBody, 'utf8').digest('base64');
  const a = Buffer.from(digest);
  const b = Buffer.from(header);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  if (!validSignature(rawBody, req.headers.get('x-shopify-hmac-sha256'))) {
    return NextResponse.json({ error: 'invalid signature' }, { status: 401 });
  }

  let order: ConversionOrder;
  try {
    order = orderFromShopifyWebhook(JSON.parse(rawBody));
  } catch {
    return NextResponse.json({ error: 'bad payload' }, { status: 400 });
  }

  const results = await Promise.all(
    SENDERS.map((send) =>
      send(order).catch((e): SendResult => ({ platform: 'unknown', ok: false, detail: String(e) })),
    ),
  );

  // One line per order in Vercel's logs: easy to follow up on.
  console.log('[conversions]', order.orderName, JSON.stringify(results));

  // A failed send returns 500 so Shopify retries the webhook later.
  // Meta merges retries on event_id, so a retry never counts twice.
  const failed = results.some((r) => !r.ok);
  return NextResponse.json({ results }, { status: failed ? 500 : 200 });
}
