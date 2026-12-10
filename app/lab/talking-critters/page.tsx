import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import type { Metadata } from 'next';
import { jumpLinksEnabled } from '@/lib/jumpGate';
import TalkingCritters from './TalkingCritters';

// /lab/talking-critters: the four talking friends from Neon's art pack
// (rabbit, peacock, frog, butterfly) side by side on the night glade. Each
// rests with its mouth closed, chirps now and then, and says something
// with a hop when tapped. Preview builds only (same gate as /go links).
export const metadata: Metadata = { title: 'Talking friends', robots: { index: false, follow: false } };

export default async function TalkingCrittersPage() {
  await connection();
  if (!jumpLinksEnabled()) notFound();
  return <TalkingCritters />;
}
