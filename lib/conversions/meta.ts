/**
 * Meta Conversions API — sends Purchase from our server.
 *
 * env:
 *   META_CAPI_TOKEN        access token from Events Manager (required)
 *   META_PIXEL_ID          dataset id (default: 638547497119598)
 *   META_TEST_EVENT_CODE   optional: while set, every event goes to Test Events
 *                          only (not counted in ads), and 0 kr orders are sent too
 */
import { createHash } from 'crypto';
import type { ConversionOrder, SendResult } from './types';

const API_VERSION = 'v21.0';

const sha256 = (v: string) => createHash('sha256').update(v).digest('hex');
const norm = (v?: string) => (v ? v.trim().toLowerCase() : '');
const hashed = (v?: string) => {
  const n = norm(v);
  return n ? [sha256(n)] : undefined;
};

/** Phone to digits with country code, e.g. "070-123 45 67" (SE) -> "46701234567". */
function normalizePhone(phone?: string, country?: string): string {
  if (!phone) return '';
  let d = phone.replace(/[^\d+]/g, '');
  if (d.startsWith('+')) return d.slice(1);
  if (d.startsWith('00')) return d.slice(2);
  if (d.startsWith('0') && (country ?? 'SE').toUpperCase() === 'SE') d = `46${d.slice(1)}`;
  return d;
}

export async function sendMetaPurchase(order: ConversionOrder): Promise<SendResult> {
  const token = process.env.META_CAPI_TOKEN;
  const pixelId = process.env.META_PIXEL_ID || '638547497119598';
  const testCode = process.env.META_TEST_EVENT_CODE || undefined;

  if (!token) return { platform: 'meta', ok: false, skipped: 'META_CAPI_TOKEN missing' };
  if (!order.consent) return { platform: 'meta', ok: true, skipped: 'no marketing consent (tc != 1)' };
  if (order.value <= 0 && !testCode) return { platform: 'meta', ok: true, skipped: '0 kr order' };

  const c = order.customer;
  const phone = normalizePhone(c.phone, c.countryCode);
  const user_data: Record<string, unknown> = {
    em: hashed(c.email),
    ph: phone ? [sha256(phone)] : undefined,
    fn: hashed(c.firstName),
    ln: hashed(c.lastName),
    ct: c.city ? [sha256(norm(c.city).replace(/\s+/g, ''))] : undefined,
    zp: c.zip ? [sha256(norm(c.zip).replace(/\s+/g, ''))] : undefined,
    country: hashed(c.countryCode),
    external_id: hashed(c.id),
    // Not hashed, per Meta's spec:
    client_ip_address: order.browser.ip,
    client_user_agent: order.browser.userAgent,
    fbp: order.browser.fbp,
    fbc: order.browser.fbc,
  };
  for (const k of Object.keys(user_data)) if (user_data[k] === undefined) delete user_data[k];

  const value = order.value > 0 ? order.value : order.items.reduce((s, i) => s + i.price * i.quantity, 0);
  const event = {
    event_name: 'Purchase',
    event_time: Math.floor(order.createdAt.getTime() / 1000),
    event_id: order.orderId, // same id as the browser pixel's eventID -> Meta merges them
    action_source: 'website',
    event_source_url: order.sourceUrl,
    user_data,
    custom_data: {
      currency: order.currency,
      value,
      order_id: order.orderName,
      content_type: 'product',
      // Same id format as the Facebook & Instagram app's catalogue
      content_ids: order.items.map((i) => `shopify_SE_${i.productId}_${i.variantId}`),
      contents: order.items.map((i) => ({
        id: `shopify_SE_${i.productId}_${i.variantId}`,
        quantity: i.quantity,
        item_price: i.price,
      })),
      num_items: order.items.reduce((s, i) => s + i.quantity, 0),
    },
  };

  const res = await fetch(
    `https://graph.facebook.com/${API_VERSION}/${pixelId}/events?access_token=${encodeURIComponent(token)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ data: [event], ...(testCode ? { test_event_code: testCode } : {}) }),
    },
  );
  const text = await res.text();
  return { platform: 'meta', ok: res.ok, detail: text.slice(0, 500) };
}
