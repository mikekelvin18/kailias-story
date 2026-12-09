'use client';

import Link from 'next/link';
import { useHubTheme } from '@/hooks/useHubTheme';

// The "← back" link every hub/parent screen has, as a real button-sized
// pill instead of small plain text, so it's easy to spot and easy to
// hit with a thumb (44px tall minimum).
export default function BackButton({ href, label }: { href: string; label: string }) {
  const { theme } = useHubTheme();
  return (
    <Link href={href}
      className="inline-flex items-center gap-1 min-h-[48px] px-4 text-base font-semibold transition-transform active:translate-y-[3px] whitespace-nowrap"
      style={{ background: theme.backBg, color: theme.backText, border: '2px solid var(--ks-ink)', borderRadius: 'var(--ks-leaf-sm)', boxShadow: '0 3px 0 var(--ks-ink)' }}>
      <span aria-hidden="true">←</span> {label}
    </Link>
  );
}
