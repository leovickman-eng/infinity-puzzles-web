import type { ConversionOrder } from './types';

/* eslint-disable @typescript-eslint/no-explicit-any */

/** Maps a Shopify orders/paid webhook payload (REST JSON) to ConversionOrder. */
export function orderFromShopifyWebhook(o: any): ConversionOrder {
  const attrs: Record<string, string> = {};
  for (const a of o.note_attributes ?? []) {
    if (a?.name) attrs[a.name] = String(a.value ?? '');
  }
  const addr = o.billing_address ?? o.shipping_address ?? {};
  const ship = o.shipping_address ?? {};

  return {
    orderId: String(o.id),
    orderName: String(o.name ?? ''),
    createdAt: new Date(o.processed_at ?? o.created_at ?? Date.now()),
    value: parseFloat(o.total_price ?? '0') || 0,
    currency: o.currency ?? 'SEK',
    items: (o.line_items ?? []).map((li: any) => ({
      productId: String(li.product_id ?? ''),
      variantId: String(li.variant_id ?? ''),
      quantity: Number(li.quantity ?? 1),
      price: parseFloat(li.price ?? '0') || 0,
    })),
    consent: attrs.tc === '1',
    customer: {
      id: o.customer?.id ? String(o.customer.id) : undefined,
      email: o.email ?? o.contact_email ?? o.customer?.email ?? undefined,
      phone: o.phone ?? addr.phone ?? ship.phone ?? o.customer?.phone ?? undefined,
      firstName: addr.first_name ?? o.customer?.first_name ?? undefined,
      lastName: addr.last_name ?? o.customer?.last_name ?? undefined,
      city: addr.city ?? undefined,
      zip: addr.zip ?? undefined,
      countryCode: addr.country_code ?? ship.country_code ?? undefined,
    },
    browser: {
      ip: o.browser_ip ?? o.client_details?.browser_ip ?? undefined,
      userAgent: o.client_details?.user_agent ?? undefined,
      fbp: attrs._fbp || undefined,
      fbc: attrs._fbc || undefined,
    },
    sourceUrl: 'https://www.infinity-puzzle.com',
  };
}
