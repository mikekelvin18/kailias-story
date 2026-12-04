'use client';

import { useEffect } from 'react';

// ─── Pictures that fail to load try again ────────────────────────────────────
// Round 9 QA (2026-12-02): after coming back from Kailia's Journey, 18 map
// pictures failed to load for a moment (a busy network or a cold host). Any
// picture on any screen that fails now quietly tries again, up to 3 times,
// a little later each time, so the map never shows holes.

const MAX_TRIES = 5;

function bust(url: string, n: number) {
  if (!url || url.startsWith('data:') || url.startsWith('blob:')) return url;
  const clean = url.replace(/([?&])kp-retry=\d+(&?)/, (_, a, b) => (b ? a : '')).replace(/[?&]$/, '');
  return `${clean}${clean.includes('?') ? '&' : '?'}kp-retry=${n}`;
}

export function retryPicture(el: Element) {
  const tries = Number(el.getAttribute('data-kp-retry') ?? 0);
  if (tries >= MAX_TRIES) {
    // Round 13 (Muse saw a broken-picture box on Cargo Count's moon): a
    // picture that still will not load after every try is hidden, never left
    // as the browser's white "broken picture" box
    if (el instanceof HTMLElement || el instanceof SVGElement) { el.style.visibility = 'hidden'; el.setAttribute('data-kp-gave-up', ''); }
    return false;
  }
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
      if (el instanceof HTMLImageElement || el instanceof SVGImageElement) {
        el.style.visibility = 'hidden';
        retryPicture(el);
      }
    };
    // picture errors don't bubble, so listen while they travel down
    document.addEventListener('error', onError, true);
    // while a retry is waiting, the failed picture is hidden (no broken box
    // for that moment either); it shows again as soon as it loads
    const onLoad = (e: Event) => {
      const el = e.target;
      if ((el instanceof HTMLImageElement || el instanceof SVGImageElement) && el.hasAttribute('data-kp-retry')) el.style.visibility = '';
    };
    document.addEventListener('load', onLoad, true);
    return () => { document.removeEventListener('error', onError, true); document.removeEventListener('load', onLoad, true); };
  }, []);
  return null;
}
