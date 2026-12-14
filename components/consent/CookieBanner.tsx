'use client';

import { useEffect, useState, useCallback } from 'react';

import { getTrackingAttributes } from '@/lib/tracking/meta';

const CONSENT_KEY = 'ip_cookie_consent';

// Shopify Customer Privacy API: passes the visitor's choice on to Shopify, so
// checkout.infinity-puzzle.com (pixels, Facebook & Instagram app) respects it.
// Its requests go to /api/unstable/graphql.json, which proxies to Shopify.
const SHOPIFY_CONSENT_SCRIPT =
  'https://cdn.shopify.com/shopifycloud/consent-tracking-api/v0.1/consent-tracking-api.js';

/* eslint-disable @typescript-eslint/no-explicit-any */

/** Loads Shopify's consent script once; resolves when customerPrivacy is ready. */
function loadShopifyConsentScript(): Promise<void> {
  return new Promise((resolve) => {
    if ((window as any).Shopify?.customerPrivacy) return resolve();
    const existing = document.querySelector(`script[src="${SHOPIFY_CONSENT_SCRIPT}"]`);
    if (!existing) {
      const s = document.createElement('script');
      s.src = SHOPIFY_CONSENT_SCRIPT;
      s.async = true;
      document.head.appendChild(s);
    }
    let waited = 0;
    const check = setInterval(() => {
      waited += 50;
      if ((window as any).Shopify?.customerPrivacy || waited > 10000) {
        clearInterval(check);
        resolve(); // resolve even on timeout: tracking must never block the page
      }
    }, 50);
  });
}

/** Tells Shopify about the choice (official Customer Privacy API, headless mode). */
function setShopifyConsent(granted: boolean) {
  loadShopifyConsentScript().then(() => {
    const cp = (window as any).Shopify?.customerPrivacy;
    if (!cp?.setTrackingConsent) return;
    cp.setTrackingConsent(
      {
        headlessStorefront: true,
        checkoutRootDomain: 'checkout.infinity-puzzle.com',
        storefrontRootDomain: 'infinity-puzzle.com',
        storefrontAccessToken: process.env.NEXT_PUBLIC_SHOPIFY_STOREFRONT_TOKEN,
        analytics: granted,
        marketing: granted,
        preferences: granted,
        sale_of_data: granted,
      },
      (result: any) => {
        if (result?.error) console.warn('[consent] Shopify setTrackingConsent failed', result.error);
      },
    );
  });
}

/** Writes tc / _fbp / _fbc / UTM onto the visitor's existing cart, if any. */
function syncCartAttributes() {
  let cartId: string | null = null;
  try { cartId = localStorage.getItem('shopify_cart_id'); } catch { /* noop */ }
  if (!cartId) return; // a new cart gets the attributes when it is created
  fetch('/api/consent', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ cartId, attributes: getTrackingAttributes() }),
    keepalive: true,
  }).catch(() => { /* fail silently */ });
}

/* eslint-enable @typescript-eslint/no-explicit-any */

/* eslint-disable @typescript-eslint/no-explicit-any */

/* ── GTM / Google Consent Mode v2 ─────────────────────────────────────────
   MUST push the *arguments* object (not an array) so GTM/GA reads it right.
────────────────────────────────────────────────────────────────────────── */
/* eslint-disable prefer-rest-params */
function sendConsentUpdate(granted: boolean) {
  const dl: any[] = ((window as any).dataLayer = (window as any).dataLayer || []);
  const state = granted ? 'granted' : 'denied';
  const params = {
    analytics_storage:       state,
    ad_storage:              state,
    ad_user_data:            state,
    ad_personalization:      state,
    functionality_storage:   state,
    personalization_storage: state,
  };
  // Push as Arguments object — not an array
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  (function gtag(..._args: any[]) { dl.push(arguments); })('consent', 'update', params);
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  (function gtag(..._args: any[]) { dl.push(arguments); })({ event: 'consent_updated', consent_choice: state });
}
/* eslint-enable prefer-rest-params */
/* eslint-enable @typescript-eslint/no-explicit-any */

function tryGet(): string | null {
  try { return localStorage.getItem(CONSENT_KEY); } catch { return null; }
}
function trySave(val: string) {
  try { localStorage.setItem(CONSENT_KEY, val); } catch { /* noop */ }
}

type Props = { locale: string };

export default function CookieBanner({ locale }: Props) {
  const isSv = locale === 'sv';
  const [visible, setVisible] = useState(false);

  // On mount: replay saved consent choice or show the banner.
  useEffect(() => {
    const saved = tryGet();
    if (saved === 'granted' || saved === 'denied') {
      sendConsentUpdate(saved === 'granted');
      setShopifyConsent(saved === 'granted');
      syncCartAttributes();
    } else {
      // Small delay so the hero/buy button renders first
      const t = setTimeout(() => setVisible(true), 800);
      return () => clearTimeout(t);
    }
  }, []);

  // Re-open via window.dispatchEvent(new Event('open-cookie-settings'))
  useEffect(() => {
    const handler = () => setVisible(true);
    window.addEventListener('open-cookie-settings', handler);
    return () => window.removeEventListener('open-cookie-settings', handler);
  }, []);

  const handleChoice = useCallback((granted: boolean) => {
    trySave(granted ? 'granted' : 'denied');
    sendConsentUpdate(granted);
    setShopifyConsent(granted);
    syncCartAttributes();
    setVisible(false);
  }, []);

  if (!visible) return null;

  const btn: React.CSSProperties = {
    flex: 1,
    padding: '11px 18px',
    borderRadius: 999,
    fontSize: 13,
    fontWeight: 600,
    fontFamily: 'inherit',
    cursor: 'pointer',
    transition: 'opacity 0.15s, transform 0.15s',
    letterSpacing: '0.03em',
    whiteSpace: 'nowrap',
  };

  return (
    <>
      <style>{`
        @keyframes cb-slide-up {
          from { opacity: 0; transform: translateX(-50%) translateY(16px); }
          to   { opacity: 1; transform: translateX(-50%) translateY(0); }
        }
        .cb-btn:hover  { opacity: 0.85; }
        .cb-btn:active { transform: scale(0.97); }
      `}</style>

      <div
        role="dialog"
        aria-modal="true"
        aria-label={isSv ? 'Cookie-inställningar' : 'Cookie settings'}
        style={{
          position: 'fixed',
          bottom: 20,
          left: '50%',
          transform: 'translateX(-50%)',
          zIndex: 9999,
          width: 'calc(100vw - 32px)',
          maxWidth: 460,
          background: 'rgba(22, 18, 28, 0.88)',
          backdropFilter: 'blur(24px)',
          WebkitBackdropFilter: 'blur(24px)',
          border: '1px solid rgba(174, 132, 234, 0.22)',
          borderRadius: 20,
          padding: '18px 20px',
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
          boxShadow: '0 8px 48px rgba(0,0,0,0.55), 0 0 0 1px rgba(174,132,234,0.08)',
          animation: 'cb-slide-up 0.4s cubic-bezier(0.34,1.56,0.64,1) both',
        }}
      >
        {/* Copy */}
        <p style={{ margin: 0, fontSize: 13, lineHeight: 1.65, color: 'rgba(255,251,245,0.75)' }}>
          {isSv
            ? <>Vi använder cookies för analys och marknadsföring. Du väljer om du vill delta. <a href="/sv/privacy" style={{ color: '#ae84ea', textDecoration: 'underline', textUnderlineOffset: 3 }}>Integritetspolicy</a></>
            : <>We use cookies for analytics and marketing. You choose whether to participate. <a href="/en/privacy" style={{ color: '#ae84ea', textDecoration: 'underline', textUnderlineOffset: 3 }}>Privacy policy</a></>
          }
        </p>

        {/* Buttons — equal visual weight per IMY/GDPR */}
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            className="cb-btn"
            onClick={() => handleChoice(true)}
            style={{
              ...btn,
              background: '#ae84ea',
              color: '#16101e',
              border: '1.5px solid #ae84ea',
            }}
          >
            {isSv ? 'Acceptera alla' : 'Accept all'}
          </button>
          <button
            className="cb-btn"
            onClick={() => handleChoice(false)}
            style={{
              ...btn,
              background: 'rgba(255,251,245,0.07)',
              color: 'rgba(255,251,245,0.85)',
              border: '1.5px solid rgba(255,251,245,0.2)',
            }}
          >
            {isSv ? 'Bara nödvändiga' : 'Necessary only'}
          </button>
        </div>
      </div>
    </>
  );
}
