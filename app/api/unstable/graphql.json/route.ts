/**
 * Proxy for Shopify's Storefront API (unstable version), used by Shopify's
 * Customer Privacy API (consent-tracking-api.js) from the cookie banner.
 *
 * Since Sept 2025 Shopify stores consent in HTTP-only cookies that it sets on
 * this response, so the proxy must:
 *  - forward the visitor's cookies to Shopify, and Shopify's Set-Cookie back,
 *    scoped to .infinity-puzzle.com so checkout.infinity-puzzle.com can read them
 *  - answer CORS with credentials for both www and the bare domain, since the
 *    script may call https://infinity-puzzle.com/api/unstable/graphql.json
 */
import { NextRequest, NextResponse } from 'next/server';

const SHOPIFY_DOMAIN = process.env.SHOPIFY_STORE_DOMAIN!;
const SHOPIFY_STOREFRONT_TOKEN = process.env.SHOPIFY_STOREFRONT_TOKEN!;
const SHOPIFY_ENDPOINT = `https://${SHOPIFY_DOMAIN}/api/unstable/graphql.json`;
const COOKIE_DOMAIN = '.infinity-puzzle.com';

function corsHeaders(req: NextRequest): Record<string, string> {
  const origin = req.headers.get('origin') || '';
  const allowed = /^https:\/\/([a-z0-9-]+\.)?infinity-puzzle\.com$/.test(origin);
  if (!allowed) return {};
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Credentials': 'true',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers':
      req.headers.get('access-control-request-headers') ||
      'Content-Type, X-Shopify-Storefront-Access-Token',
    Vary: 'Origin',
  };
}

/** Re-scopes a Set-Cookie header from Shopify to our root domain. */
function rescopeCookie(cookie: string): string {
  const parts = cookie.split(';').map((p) => p.trim()).filter((p) => !/^domain=/i.test(p));
  parts.push(`Domain=${COOKIE_DOMAIN}`);
  return parts.join('; ');
}

export async function POST(req: NextRequest) {
  const body = await req.text();
  // Prefer the token the client script sends (setTrackingConsent's storefrontAccessToken),
  // fall back to the server env var.
  const clientToken = req.headers.get('x-shopify-storefront-access-token');

  const headers: Record<string, string> = {
    'Content-Type': req.headers.get('content-type') || 'application/json',
    'X-Shopify-Storefront-Access-Token': clientToken || SHOPIFY_STOREFRONT_TOKEN,
  };
  const cookie = req.headers.get('cookie');
  if (cookie) headers.Cookie = cookie;
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  if (ip) headers['Shopify-Storefront-Buyer-IP'] = ip;

  const res = await fetch(SHOPIFY_ENDPOINT, { method: 'POST', headers, body });
  const data = await res.text();

  const out = new NextResponse(data, {
    status: res.status,
    headers: {
      'Content-Type': res.headers.get('content-type') || 'application/json',
      ...corsHeaders(req),
    },
  });
  for (const c of res.headers.getSetCookie?.() ?? []) {
    out.headers.append('Set-Cookie', rescopeCookie(c));
  }
  return out;
}

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: corsHeaders(req) });
}
