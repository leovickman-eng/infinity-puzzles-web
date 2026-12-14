/**
 * A paid order in a neutral shape, so the same data can be sent to several
 * ad platforms (Meta now; TikTok and Google Ads later).
 */
export type ConversionOrder = {
  orderId: string;          // Shopify numeric order id — used as event_id everywhere
  orderName: string;        // e.g. "#1112"
  createdAt: Date;
  value: number;            // order total incl. VAT and shipping
  currency: string;
  items: { productId: string; variantId: string; quantity: number; price: number }[];
  consent: boolean;         // tc === '1' on the cart (marketing consent in our banner)
  customer: {
    id?: string;
    email?: string;
    phone?: string;
    firstName?: string;
    lastName?: string;
    city?: string;
    zip?: string;
    countryCode?: string;   // ISO 3166-1 alpha-2
  };
  browser: {
    ip?: string;
    userAgent?: string;
    fbp?: string;
    fbc?: string;
  };
  sourceUrl: string;
};

export type SendResult = { platform: string; ok: boolean; skipped?: string; detail?: string };
