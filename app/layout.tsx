import type { Metadata } from 'next';
import { Baloo_2, Grandstander, Andika } from 'next/font/google';
import './globals.css';
import './identity.css';
import { AssessmentProvider } from '@/context/AssessmentContext';
import AccessibilityProvider from '@/components/AccessibilityProvider';
import PaintKit from '@/components/art/PaintKit';
import BigKidLook from '@/components/BigKidLook';
import SoundStart from '@/components/SoundStart';
import GameMusic from '@/components/GameMusic';
import TapToStart from '@/components/TapToStart';
import { SCENE_BOOT_SCRIPT } from '@/lib/frontScene';
import ImageRetry from '@/components/ImageRetry';
import PressFeedback from '@/components/PressFeedback';

// A big, round, bouncy display font — reads as a kids' storybook/game
// instead of a generic system font, for every bit of on-screen text.
const baloo = Baloo_2({
  subsets: ['latin'],
  weight: ['500', '600', '700', '800'],
  variable: '--font-baloo',
});

// The app's own look ("Lantern & Paper", app/identity.css). Kelvin
// 2026-12-08: letters must be kid-friendly print, never cursive-looking.
// Grandstander: a rounded, bubbly print face made for children, for titles
// and big buttons. Andika: made for children learning to read (simple a, g,
// clear shapes), for everything else.
const grandstander = Grandstander({
  subsets: ['latin'],
  weight: ['600', '700', '800', '900'],
  variable: '--font-display',
});
const andika = Andika({
  subsets: ['latin'],
  weight: ['400', '700'],
  variable: '--font-text',
});

export const metadata: Metadata = {
  title: "Kailia's Story — A Learning Adventure",
  description: "A fun, evidence-inspired learning journey for children ages 2–12.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={`h-full ${baloo.variable} ${grandstander.variable} ${andika.variable}`}>
      <head>
        {/* day/night painting chosen before the first paint (no dark first frame) */}
        <script dangerouslySetInnerHTML={{ __html: SCENE_BOOT_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col">
        <AccessibilityProvider />
        <ImageRetry />
        <PressFeedback />
        <PaintKit />
        <BigKidLook />
        <SoundStart />
        <AssessmentProvider>
          {children}
        </AssessmentProvider>
        <GameMusic />
        <TapToStart />
      </body>
    </html>
  );
}
