import AssessmentGate from '@/components/AssessmentGate';
import NoelVoice from '@/components/NoelVoice';
import PlayTimer from '@/components/PlayTimer';
import { TalkHost } from '@/components/TalkMoment';
import GameVisit from '@/components/GameVisit';

// Covers the entire world map and every quest under it (/play/*, via
// Next.js layout nesting — one check protects all of them, including
// direct/bookmarked links to a specific quest). Music (GameMusic) lives in
// the root layout; NoelVoice reads
// each game's story card and Noel's bubble aloud.
export default function PlayLayout({ children }: { children: React.ReactNode }) {
  return (
    <AssessmentGate>
      {children}
      <NoelVoice />
      {/* break reminders and "Done for today" (grown-ups' settings) */}
      <PlayTimer />
      {/* "Your turn to talk" moments the games ask for */}
      <TalkHost />
      {/* notes that a game was opened, so the map's daily pet stays quiet on the way back */}
      <GameVisit />
    </AssessmentGate>
  );
}
