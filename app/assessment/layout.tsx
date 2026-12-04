import PlayTimer from '@/components/PlayTimer';

// The placement games are play time too (round 14 QA: a full placement
// replay never counted toward the break reminder). The break itself waits
// for the map; nothing shows here.
export default function AssessmentLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {children}
      <PlayTimer countOnly />
    </>
  );
}
