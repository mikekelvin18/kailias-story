'use client';

import Link from 'next/link';
import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import KailiaSprite from '@/components/characters/KailiaSprite';
import PandaSprite from '@/components/characters/PandaSprite';
import { isPremium, setPremium, redeemCode, isPaywallOn } from '@/lib/premium';
import { PLANS, PRICE_SOON, type Plan } from '@/src/config/pricing';
import BottomNav from '@/components/BottomNav';
import BackButton from '@/components/ui/BackButton';
import { ParentGatePage } from '@/components/ParentGate';

// ─── Plans (grown-ups only) ────────────────────────────────────────────────
// Compares Free, Family Premium and Pro side by side. Every word and price
// comes from lib/pricing.ts; a price left empty there shows "Price coming
// soon". The whole page sits behind the grown-up check, so a child can
// never reach a purchase on their own.
//
// No payment processor is connected yet (no App Store / Play billing). The
// "(Demo)" button is a local placeholder so the free/paid gating elsewhere
// can be tested end to end before real billing is wired up.

export default function UpgradePage() {
  return (
    <ParentGatePage note="Plans and prices are for grown-ups.">
      <Suspense fallback={null}>
        <UpgradeContent />
      </Suspense>
    </ParentGatePage>
  );
}

function PriceLines({ plan }: { plan: Plan }) {
  if (!plan.prices) return <p className="ks-display text-lg font-bold" style={{ color: 'var(--ks-moss)' }}>Always free</p>;
  const { monthly, yearly, trialDays } = plan.prices;
  if (!monthly && !yearly) {
    return (
      <>
        <p className="ks-display text-lg font-bold" style={{ color: 'var(--ks-berry)' }}>{PRICE_SOON}</p>
        <p className="text-sm" style={{ color: 'var(--ks-ink-2)' }}>Monthly and yearly options</p>
      </>
    );
  }
  return (
    <>
      <p className="ks-display text-lg font-bold">{monthly ? `${monthly} a month` : `Monthly: ${PRICE_SOON.toLowerCase()}`}</p>
      <p className="text-base font-bold" style={{ color: 'var(--ks-ink-2)' }}>{yearly ? `or ${yearly} a year` : `Yearly: ${PRICE_SOON.toLowerCase()}`}</p>
      {trialDays ? <p className="text-sm font-bold mt-1" style={{ color: 'var(--ks-berry)' }}>{trialDays}-day free trial</p> : null}
    </>
  );
}

/** A little lantern-light diamond instead of a check-circle list. */
function Tick() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden className="flex-shrink-0 mt-1.5">
      <path d="M7 0.8 L13.2 7 L7 13.2 L0.8 7 Z" fill="#F4AE3F" stroke="#1F2340" strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  );
}

/** Coming soon: a hollow diamond, still waiting to light up. */
function Soon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden className="flex-shrink-0 mt-1.5">
      <path d="M7 0.8 L13.2 7 L7 13.2 L0.8 7 Z" fill="none" stroke="#1F2340" strokeWidth="1.6" strokeLinejoin="round" strokeDasharray="2.4 2" />
    </svg>
  );
}

function UpgradeContent() {
  const [premium, setPremiumState] = useState(false);
  const [paywallOn, setPaywallOn] = useState(false);
  const [codeInput, setCodeInput] = useState('');
  const [codeMsg, setCodeMsg] = useState<'ok' | 'bad' | null>(null);
  const searchParams = useSearchParams();

  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect -- the plan lives in this device's storage, readable only after mount */
    setPaywallOn(isPaywallOn());
    setPremiumState(isPremium());
    // A friend can be sent a link like /upgrade?code=KAILIASFRIENDS and
    // just tap it (after the grown-up check), no typing required.
    const urlCode = searchParams.get('code');
    if (urlCode && redeemCode(urlCode)) setPremiumState(true);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [searchParams]);

  function unlockDemo() { setPremium(true); setPremiumState(isPremium()); }
  function resetDemo() { setPremium(false); setPremiumState(isPremium()); }
  function tryCode() {
    if (redeemCode(codeInput)) { setPremiumState(true); setCodeMsg('ok'); }
    else setCodeMsg('bad');
  }

  return (
    <main className="ks-hub min-h-screen kp-nav-pad" style={{ background: 'linear-gradient(180deg, #1F2340 0%, #151A33 100%)' }}>
      <div className="max-w-md md:max-w-5xl mx-auto px-4 pt-6">
        <BackButton href="/family" label="Family" />

        <div className="text-center mt-4 mb-5">
          <div className="flex items-end justify-center gap-1 mb-3">
            <PandaSprite size={84} expression="happy" className="float" style={{ animationDelay: '0.2s' }} />
            <KailiaSprite size={70} expression="excited" className="float" />
          </div>
          <h1 className="ks-bubbly ks-wrap text-3xl mb-3">Plans for Kailia&apos;s Story</h1>
          <p className="text-amber-50 text-base">Every game is free to try. A plan opens the whole adventure.</p>
          {!paywallOn && (
            <p className="text-sm text-amber-100 mt-2">Right now everything is open for everyone while we get ready.</p>
          )}
        </div>

        {/* Already Premium: say so, and still show the side-by-side comparison
            below (Grok 2026-11-27), so a family can see what each plan holds */}
        {premium && (
          <div data-premium-banner className="rounded-3xl p-4 mb-4 text-center" style={{ background: 'var(--ks-cream)', color: 'var(--ks-ink)', boxShadow: '0 5px 0 var(--ks-lantern)' }}>
            <p className="ks-display font-bold text-xl">You&apos;re Premium!</p>
            <p className="text-base mt-1" style={{ color: 'var(--ks-ink-2)' }}>Your family has Family Premium. Here is how the plans compare.</p>
            <button onClick={resetDemo} className="mt-2 min-h-[48px] px-3 text-sm font-bold ks-link">
              (Demo) Reset to free
            </button>
          </div>
        )}

        <p className="md:hidden text-center text-sm font-bold text-amber-100 mb-2">Swipe sideways to compare all {PLANS.length} plans</p>
        {/* side by side: three columns on a computer or tablet, swipe sideways on a phone */}
        <div data-plan-compare className="flex md:grid md:grid-cols-3 gap-3 md:gap-4 mb-5 overflow-x-auto md:overflow-visible snap-x snap-mandatory -mx-4 px-4 md:mx-0 md:px-0 pb-2">
          {PLANS.map(plan => {
            const featured = plan.id === 'family';
            return (
              <section key={plan.id} aria-label={plan.name}
                className="rounded-3xl p-5 flex flex-col snap-center flex-none w-[82%] md:w-auto"
                style={{
                  background: 'var(--ks-cream)', color: 'var(--ks-ink)',
                  boxShadow: featured ? '0 6px 0 var(--ks-lantern)' : '0 4px 0 #0c0f22',
                  outline: featured ? '3px solid var(--ks-lantern)' : 'none', outlineOffset: featured ? 3 : 0,
                }}>
                <p className="text-sm font-bold" style={{ color: 'var(--ks-ink-2)' }}>{plan.forWho}</p>
                <h2 className="text-2xl font-bold mt-0.5 mb-2">{plan.name}</h2>
                <div className="mb-3"><PriceLines plan={plan} /></div>
                <ul className="space-y-2">
                  {plan.includes.map(t => (
                    <li key={t} className="flex items-start gap-2 text-base leading-snug"><Tick />{t}</li>
                  ))}
                  {plan.comingSoon?.map(t => (
                    <li key={t} className="flex items-start gap-2 text-base leading-snug" style={{ color: 'var(--ks-ink-2)' }}>
                      <Soon /><span>{t} <span className="font-bold whitespace-nowrap" style={{ color: 'var(--ks-berry)' }}>(coming soon)</span></span>
                    </li>
                  ))}
                </ul>
                {plan.id === 'family' && premium && (
                  <p className="mt-auto pt-4 ks-display text-center text-lg font-bold" style={{ color: 'var(--ks-berry)' }}>Your plan</p>
                )}
                {plan.id === 'family' && !premium && (
                  <div className="mt-auto pt-4">
                    <button onClick={unlockDemo}
                      className="ks-stamp w-full" style={{ fontSize: 18 }}>
                      Unlock Family Premium (Demo)
                    </button>
                    <p className="text-center text-sm mt-2" style={{ color: 'var(--ks-ink-2)' }}>Real payment isn&apos;t connected yet. This button is for testing.</p>
                  </div>
                )}
                {plan.id === 'pro' && (
                  <p className="mt-auto pt-4 text-sm" style={{ color: 'var(--ks-ink-2)' }}>Pro needs sign-in accounts, which come after a privacy review.</p>
                )}
              </section>
            );
          })}
        </div>

        <div className="rounded-2xl p-4 max-w-md mx-auto" style={{ background: 'rgba(255,247,230,0.07)', border: '1.5px dashed rgba(255,247,230,0.45)', borderRadius: 'var(--ks-leaf)' }}>
          <p className="ks-display text-lg font-bold text-amber-50 mb-2">Have a friends &amp; family code?</p>
          <div className="flex gap-2">
            <input value={codeInput} onChange={e => { setCodeInput(e.target.value); setCodeMsg(null); }}
              placeholder="Enter code" aria-label="Friends and family code" autoComplete="off"
              className="flex-1 min-w-0 min-h-[48px] px-3 text-base font-bold text-[#1F2340] bg-[#FFF7E6] border-2 border-[#1F2340]" style={{ borderRadius: 'var(--ks-leaf-sm)' }} />
            <button onClick={tryCode}
              className="ks-stamp ks-stamp-paper flex-shrink-0" style={{ minHeight: 48, padding: '6px 16px', fontSize: 17 }}>
              Redeem
            </button>
          </div>
          {codeMsg === 'bad' && <p className="text-sm text-pink-200 font-semibold mt-2">That code didn&apos;t match. Try again.</p>}
          {codeMsg === 'ok' && <p className="text-sm text-emerald-200 font-semibold mt-2">Code accepted. Everything is open.</p>}
        </div>

        <p className="text-center text-sm text-amber-100 mt-5 max-w-md mx-auto">
          No ads, ever. We never sell or share your family&apos;s information, and your child&apos;s play stays on this device.
        </p>

        <div className="mt-4 text-center">
          <Link href="/play" className="inline-block min-h-[48px] leading-[48px] px-3 text-base font-bold text-amber-100 hover:text-white">Back to the map</Link>
        </div>
      </div>
      <BottomNav />
    </main>
  );
}
