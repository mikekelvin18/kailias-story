import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import type { Metadata } from 'next';
import { jumpLinksEnabled } from '@/lib/jumpGate';
import NoelRollStage from './NoelRollStage';

// /lab/noel-roll: Noel's roll-in entrance on the painted trail, for Kelvin
// to watch and for filming the ads and cartoon. Preview builds only (same
// gate as the /go jump links). ?from=right, ?t=1.2 holds one moment,
// ?film=1 hides the buttons, ?bg=none leaves only Noel (see-through, for videos).
export const metadata: Metadata = { title: 'Noel rolls in', robots: { index: false, follow: false } };

export default async function NoelRollPage() {
  await connection();
  if (!jumpLinksEnabled()) notFound();
  return <NoelRollStage />;
}
