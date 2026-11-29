/**
 * Returns whether the visitor has given marketing consent,
 * based on the _tracking_consent cookie.
 * Called from the Shopify custom pixel (checkout domain) with credentials: 'include'.
 */
import { NextRequest, NextResponse } from 'next/server';

const CHECKOUT_ORIGIN = 'https://checkout.infinity-puzzle.com';

function corsHeaders() {
  return {
    'Access-Control-Allow-Origin': CHECKOUT_ORIGIN,
    'Access-Control-Allow-Credentials': 'true',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  };
}

export async function GET(req: NextRequest) {
  let marketing = false;
  try {
    const raw = req.cookies.get('_tracking_consent')?.value;
    if (raw) {
      const consent = JSON.parse(decodeURIComponent(raw));
      marketing = consent?.con?.CMP?.m === 1;
    }
  } catch { /* invalid cookie — default denied */ }

  return NextResponse.json({ marketing }, { headers: corsHeaders() });
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: corsHeaders() });
}
