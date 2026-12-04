// Round 13 (animation review): going from the map into a game and back was a
// hard cut. A template is made new on every move between screens, so each
// screen under /play now arrives with a short soft fade and rise. Opacity and
// a tiny lift only (no lasting transform, so pop-ups that cover the screen
// are not affected once it has played); Reduce motion skips it.
export default function PlayTemplate({ children }: { children: React.ReactNode }) {
  return <div className="kp-screen-in">{children}</div>;
}
