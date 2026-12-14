/**
 * Client-side helpers for Meta tracking data that must follow the cart to
 * Shopify, so our server (CAPI webhook) can read it from the order later.
 *
 * Keys starting with "_" are private cart attributes: Shopify does not show
 * them to the customer in checkout.
 */

const CONSENT_KEY = 'ip_cookie_consent';
const TRACKING_KEY = 'ip_tracking'; // written by components/tracking/TrackingCapture
const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'];

export type CartAttribute = { key: string; value: string };

function readCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.split('; ').find((c) => c.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.slice(name.length + 1)) : null;
}

function readStoredTracking(): Record<string, string> {
  try {
    return JSON.parse(sessionStorage.getItem(TRACKING_KEY) || '{}');
  } catch {
    return {};
  }
}

/** 'granted' | 'denied' | null (no choice made yet) */
export function getConsentChoice(): 'granted' | 'denied' | null {
  try {
    const v = localStorage.getItem(CONSENT_KEY);
    return v === 'granted' || v === 'denied' ? v : null;
  } catch {
    return null;
  }
}

/**
 * Writes the _fbc cookie from a stored fbclid when the visitor has granted
 * consent and the Meta pixel has not already set it.
 * Format required by Meta: fb.1.<timestamp ms>.<fbclid>
 */
export function ensureFbc(): void {
  if (getConsentChoice() !== 'granted' || readCookie('_fbc')) return;
  const fbclid = readStoredTracking().fbclid;
  if (!fbclid) return;
  const onOurDomain = window.location.hostname.endsWith('infinity-puzzle.com');
  const domain = onOurDomain ? '; Domain=.infinity-puzzle.com' : '';
  document.cookie = `_fbc=fb.1.${Date.now()}.${fbclid}${domain}; Path=/; Max-Age=7776000; SameSite=Lax; Secure`;
}

/**
 * The full set of tracking attributes for the cart. Always send the full set:
 * Shopify's cartAttributesUpdate replaces all attributes.
 *   tc = '1' marketing consent granted, '0' denied, missing = no choice yet
 */
export function getTrackingAttributes(): CartAttribute[] {
  const choice = getConsentChoice();
  if (!choice) return [];
  if (choice === 'denied') return [{ key: 'tc', value: '0' }];

  ensureFbc();
  const attrs: CartAttribute[] = [{ key: 'tc', value: '1' }];
  const fbp = readCookie('_fbp');
  const fbc = readCookie('_fbc');
  if (fbp) attrs.push({ key: '_fbp', value: fbp });
  if (fbc) attrs.push({ key: '_fbc', value: fbc });
  const stored = readStoredTracking();
  for (const k of UTM_KEYS) {
    if (stored[k]) attrs.push({ key: `_${k}`, value: stored[k] });
  }
  return attrs;
}
