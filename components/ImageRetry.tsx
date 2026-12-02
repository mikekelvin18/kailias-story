'use client';

import { useEffect } from 'react';

// ─── Pictures that fail to load try again ────────────────────────────────────
// Round 9 QA (2026-12-02): after coming back from Kailia's Journey, 18 map
// pictures failed to load for a moment (a busy network or a cold host). Any
// picture on any screen that fails now quietly tries again, up to 3 times,
// a little later each time, so the map never shows holes.

const MAX_TRIES = 3;

function bust(url: string, n: number) {
  if (!url || url.startsWith('data:') || url.startsWith('blob:')) return url;
  const clean = url.replace(/([?&])kp-retry=\d+(&?)/, (_, a, b) => (b ? a : '')).replace(/[?&]$/, '');
  return `${clean}${clean.includes('?') ? '&' : '?'}kp-retry=${n}`;
}

export function retryPicture(el: Element) {
  const tries = Number(el.getAttribute('data-kp-retry') ?? 0);
  if (tries >= MAX_TRIES) return false;
  el.setAttribute('data-kp-retry', String(tries + 1));
  window.setTimeout(() => {
    if (el instanceof HTMLImageElement) {
      if (el.srcset) el.srcset = el.srcset.split(',').map(part => {
        const [u, ...rest] = part.trim().split(/\s+/);
        return [bust(u, tries + 1), ...rest].join(' ');
      }).join(', ');
      if (el.getAttribute('src')) el.src = bust(el.getAttribute('src')!, tries + 1);
    } else if (el instanceof SVGImageElement) {
      const href = el.getAttribute('href') ?? el.getAttribute('xlink:href');
      if (href) el.setAttribute('href', bust(href, tries + 1));
    }
  }, 500 * 2 ** tries);
  return true;
}

export default function ImageRetry() {
  useEffect(() => {
    const onError = (e: Event) => {
      const el = e.target;
      if (el instanceof HTMLImageElement || el instanceof SVGImageElement) retryPicture(el);
    };
    // picture errors don't bubble, so listen while they travel down
    document.addEventListener('error', onError, true);
    return () => document.removeEventListener('error', onError, true);
  }, []);
  return null;
}
