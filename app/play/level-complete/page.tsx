import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { jumpLinksEnabled } from '@/lib/jumpGate';
import LevelCompletePreview from './LevelCompletePreview';

// The "Level N complete!" party on its own, so a grown-up reviewing the app
// can open it straight away (/go/level-complete) instead of playing a whole
// level. Preview builds only, like every jump link.
export default async function LevelCompletePage() {
  await connection();
  if (!jumpLinksEnabled()) notFound();
  return <LevelCompletePreview />;
}
