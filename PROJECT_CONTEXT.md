# PROJECT_CONTEXT.md — Handoff for an independent review

Written 2026-12-01 by Claude (the AI that built most of this code) for Neon, an
independent AI reviewer. **Do not trust this document blindly.** It was written by
the same agent whose work you are auditing. Every claim below is tagged so you know
how much weight it can carry:

| Tag | Meaning |
|-----|---------|
| **[V]** | Verified on 2026-12-01: seen in the code on the branch named below, in a command run, in the GitHub API, or in a live HTTP request. |
| **[A]** | Assumed: inferred from code comments, project notes or memory, not independently checked. |
| **[U]** | Unverified or unknown: could not be checked from here. Treat as an open question. |

The owner, Kelvin, is not a programmer. Decisions he made are recorded with dates
because they explain *why* some code looks the way it does; they come from project
notes **[A]** unless stated otherwise.

---

## 0. Which code this describes (read first)

- **Snapshot:** branch `claude/project-thread-yrfkq3` (the "all-in-one" branch) at
  commit `5cd46db` ("Fix Muse round 7 review (16 items) (#53)", 2026-11-27). **[V]**
- **`main` is NOT the current app.** `main` was last changed 2026-07-30 and is
  336 commits behind the all-in-one branch. **[V]** The GitHub Deployments API shows
  the last *Production* deployment on 2026-07-30 from `main`. **[V]** So the public
  production site (if still served) is the July version, not what this document
  describes. Which domain production uses, and whether it is still up, is **[U]**.
- **The all-in-one branch is a long-lived integration branch.** Draft PR #13
  (`yrfkq3` → `main`, "Preview only") has never been merged. **[V]** Feature PRs from
  other work threads target `yrfkq3`, not `main`. **[V]**
- **Branch protection on `yrfkq3`:** required checks "Play every game (this branch)"
  and "Look at every screen (art, speed, voice)"; admins not enforced. **[V]**
- **The repository is PUBLIC** on GitHub. **[V]** Anything committed (including the
  promo code, see §5) is world-readable.
- **Hosting is currently down for previews.** Every Vercel preview URL tried returns
  HTTP `402 Payment required / DEPLOYMENT_DISABLED`, including the all-in-one preview
  `kailias-story-git-claude-project-01f98c-mikekelvin18s-projects.vercel.app` and its
  `/review` page. **[V]** New PR builds report "Account is blocked." **[V]** The
  reviewer links described below therefore do **not** work online right now; run the
  app locally (§10).

### Open PRs into the all-in-one branch that are NOT merged

| PR | Branch | What | Status (2026-12-01) |
|----|--------|------|------|
| #57 | `claude/project-thread-9v8nku` | Kailia's Home (endless garden/cooking "forever game"), Garden quest rehaul, house on the map, "one voice per character", records the missing Journey intro line | **Open, not merged [V].** Kelvin approved merging it today **[A, per coordinator]**; a merge may happen in parallel with this review. Vercel preview blocked. |
| #56 | `claude/project-thread-peioot` | Snack Quest says the wish aloud, slower walking, forward-facing Kailia on level-complete, `/go/level-complete` | **Open, not merged [V].** "Play every game" passed; "Look" check was still running at time of writing. **[V]** |
| #55 | `claude/project-thread-1ylj8i` | Quest Library top card only shows an age range that contains the child's real age | **Open, not merged [V]** (6 commits, 16 files). |
| #42 | `claude/project-thread-jbig0a` | Muse round 6 + Grok fixes | Open, **has merge conflicts**, 103 commits behind. Probably superseded by later merges **[A]**; not verified line-by-line. |
| #29, #16, #15 | various | Jump link for animals, plan-page note, per-pet looks | Open, 160–250 commits behind. Likely stale **[A]**. |
| #2–#12 | old chain | Early art, levels, care pet, garden, wallet lab | Open with old base branches; their content was combined into `yrfkq3` via PR #13 **[A]**. |

A reviewer should decide whether the stale PRs are a process risk (someone merging an
old branch could regress the app).

---

## 1. Project overview

**What it is.** "Kailia's Story" is a web app for children (roughly 6 months to 12
years) that looks like an adventure game but quietly measures skills in six areas
(fine motor, communication, math, sensory, reading, processing) and shows parents a
rough developmental-age *range* plus suggested activities. Characters: Kailia (a
girl, the child's avatar), Noel (a panda guide), and six animal "friends"/pets. **[V]**
(`CLAUDE.md`, app routes)

**Positioning.** Practice/enrichment and screening-style guidance, explicitly *not*
diagnosis. Disclaimers on `/results` and `/progress`. **[V]** (that the disclaimer
text is legally adequate: **[U]**, pending lawyer review)

**Target users.** Parents of young children, including children with developmental
differences; later occupational, speech and physical therapists and teachers (a
"Pro" plan is listed but not built). **[V]** (`src/config/pricing.ts`)

**Business stage.** Pre-launch passion project. Target public release end of 2026
**[A]**. No company registered yet; privacy contact and business name are
placeholders **[V]** (`/terms`, `/privacy`, `docs/privacy-todo.md`).

### Technology stack **[V]** (`package.json`)

- Next.js **16.2.6** (App Router) + React 19.2.4 + TypeScript 5 + Tailwind CSS 4.
  `AGENTS.md` warns this Next version differs from older docs.
- No game engine. Games are React + SVG + CSS animation, plus a small WebGL "mesh
  rig" for character animation (`components/characters/`).
- Audio: pre-recorded static MP3s (about 3,600 files in `public/voice/`) made offline
  with open-source TTS; device speech synthesis only as fallback and only with
  on-device voices (`lib/voice.ts` prefers `localService` voices). **[V]**
- Tests: Playwright 1.63 (projects `logic`, `computer`, `phone`) plus node scripts
  (`scripts/*.test.mjs`). **[V]**
- Server-side dependencies used **only** by the wallet-lab experiment:
  `@erc8426/*`, `viem`, `@upstash/redis`. **[V]**
- Hosting: Vercel (Hobby plan per `docs/privacy-todo.md` **[A]**).

### Architecture in one paragraph

Essentially a **client-only app**. There is no user backend, no login, no database.
All family and child data lives in the browser's `localStorage` (and IndexedDB for
the switched-off photo feature) on the family's own device. **[V]** The only
server code is (a) Next.js page rendering, (b) the `/go` jump-link and `/review`
pages, which are gated by environment, and (c) three wallet-lab route handlers that
return 404 unless `WALLET_LAB_ENABLED=1`. **[V]**

### Key directories **[V]**

| Path | Role |
|------|------|
| `app/` | Routes. Child side: `/` (front), `/story`, `/play` (world map), `/play/<game>`, `/play/friends/*`, `/play/garden`. Grown-up side: `/setup`, `/assessment/*`, `/results`, `/progress`, `/family`, `/activities`, `/printables`, `/upgrade`, `/about`, `/privacy`, `/retention`, `/terms`. Reviewer/dev: `/go/*`, `/review`, `/review/ages`, `/lab/wallet-pet`. API: `/api/wallet-lab/mint`, `/wallet-pass/*`, `/wallet-apple/*`. |
| `lib/` | Pure logic: `family.ts` (account, consent, deletion), `metrics.ts` (measurement log), `milestones.ts` (scoring), `ageBands.ts`, `ageFit.ts`, `gameCurves.ts`, `levels.ts`, `rewards.ts`, `variety.ts`, `premium.ts`/`paywall.ts`, `placementBank.ts`, `jump.ts`/`jumpGate.ts`, `voice.ts`, `carepet/engine.ts`, `world/*`, `walletLab/*`. |
| `src/config/pricing.ts` | The one file for plans, prices (all `null`) and what is free. `lib/pricing.ts` re-exports it. |
| `components/` | UI, characters, games, care pet, world/garden, parent gate. |
| `tests/` | `logic/` (3 specs), `e2e/` (21 specs, one robot per game), `look/` (7 specs: framing, sizes, map, pictures, speed, voice, settings) with approved screenshots in `tests/look/pictures/`. |
| `scripts/` | Voice recording pipeline, art processing, node test scripts. |
| `docs/` | `monetization.md`, `privacy-todo.md` (the best existing self-audit), `wallet-lab.md`, `game-catalog.html`. |
| `SECURITY.md` | Last updated July 2026; partly outdated (does not mention the wallet lab or Upstash). |

---

## 2. Implementation status

### Implemented (code exists on `yrfkq3`) **[V]** unless noted

- World map with six lands, locked/unlocked states, land quest sheets.
- About 17 leveled games under `app/play/` (cargo-count, dragon-bridge, echo-song,
  fine-motor "Maze Runner", firefly-catch, firefly-trails, hidden-friends, journey,
  moonlight-match, potion-sort, reading "Word Wizard", reef-explorer, sensory
  "Sense Explorer", sky-mail, snack-quest, story-sparks, trail-walk), plus friend
  games and companion trails.
- Shared 30-level ladder + endless star levels (`lib/levels.ts`), per-age start
  level and step-up/step-down (`lib/ageBands.ts`, `lib/ageFit.ts`, `hooks/useGameFit.ts`),
  level stories (`lib/variety.ts`).
- Parent onboarding with consent checkbox (`/family`, `recordConsent('checkbox')`),
  multi-child profiles, per-child namespaced storage (`scopedKey`).
- Assessment: parent checklist, sensory questionnaire, in-game placement questions
  (`lib/placementBank.ts`), milestone-ladder scoring with an 80% range
  (`lib/milestones.ts`), results and progress pages with a strengths view.
- Parent & Baby Quest Library (`lib/activities.ts`, ~123 `id:` entries), daily
  quests with one-tap reports.
- Daily care pet pop-up (`components/carepet`, `lib/carepet/engine.ts`, `lib/kailiaPet.ts`).
- Rewards: starlight points, explorer level, companions (`lib/rewards.ts`).
- Kailia's Garden quest (`/play/garden`).
- Printable worksheets (`/printables`), with photo upload **switched off**
  (`PHOTO_VERIFY_ENABLED = false`).
- Accessibility settings, calm mode, sound off, break reminders/play timer.
- Grown-up gate (hold 3 s + times table) on `/family`, `/upgrade`, `/printables`,
  outside links, and grown-up level picker.
- Data inventory and deletion on `/family`.
- Jump links + reviewer guide (preview-only).
- Automated checks in GitHub Actions.

### Partially implemented

- **Plans and paywall:** plan page, free-level limits, child-profile limit, printable
  limits exist, but `PAYWALL_ENABLED = false` and **no payment processor** is
  connected. Prices are all `null` ("Price coming soon"). Entitlement is a
  localStorage flag. **[V]**
- **Pro plan:** listed with "coming soon" features (goals, session notes, PDF,
  classroom mode). None built. **[V]**
- **Recorded voices:** Noel and pets recorded; Kailia's clips exist per project notes
  **[A]**, but `CLAUDE.md` still says "Kailia has no recorded voice yet" — the docs
  disagree with each other **[V]**. One Journey intro sentence is unrecorded on
  `yrfkq3` (CI found it, see §6); PR #57 records it **[A]**.
- **Wallet lab** (Apple/Google Wallet pet card via ERC-8426 on a test blockchain):
  code shipped in every build, off by env var. Kelvin dropped the idea 2026-11-25
  **[A]**, but the code and dependencies were never removed **[V]**.

### Not implemented

- Real accounts / login, cloud sync, any database. **[V]**
- Payments (Stripe / App Store / Google Play). **[V]**
- Native phone app wrapper (planned) **[A]**.
- PWA manifest / offline service worker: none found. **[V]**
- Data export / backup for families: none found. **[V]**
- Clinical validation of the age mapping: none **[A]**; the code comments say
  "review with a clinician".
- Security headers / Content-Security-Policy: `next.config.ts` sets only redirects. **[V]**

---

## 3. Database overview

**The app has no database.** **[V]**

- No SQL files, no migrations, no `supabase/` folder, no ORM, no DB client in the
  code. **[V]**
- Searched all git history for `createClient` and `supabase.co`: no hits. **[V]**
  (`SECURITY.md` says a *legacy* Supabase upload of assessment results with RLS
  disabled existed and was removed in July 2026 — the removal predates the history
  I searched for those strings, or the strings differed; **[U]**.)
- Supabase account linked to this project's tools: 4 projects. Three are INACTIVE
  and named for other apps (`chick-auction`, `negosyo-ledger`, `carecompanion`).
  One ACTIVE project, "mikekelvin18's Project" (`xbmvefhw…`), could not be inspected:
  `list_tables` timed out twice. **[V that it timed out; contents U]** Project notes
  say Kelvin found no Kailia table on 2026-10-18 **[A]**. `SECURITY.md` still lists
  "delete the old `assessments` table and rotate keys" as an owner action **[U]**
  whether done.
- **Wallet lab Redis (Upstash):** when enabled, stores card serials, link seeds,
  pet picture data (companion, stage, happy days), Apple device push tokens and
  rate-limit counters under the prefix `kailia:walletlab:`. **[V]** (code). Whether
  any Upstash instance exists or holds data: **[U]**.

### The real "database": on-device storage **[V]** (`lib/family.ts`)

Root record `kailia_family_v1` (not namespaced):
`{ id, createdAt, consent: {agreedAt, policyVersion, method}, photoConsent, children: [{id, nickname, birthYear, birthMonth, avatar, createdAt, gameLevel?, bigKidLook?}], activeChildId, migratedLegacyData }`.
`POLICY_VERSION = '2026-07-draft-1'`.

Per-child keys (stored as `<key>::<childId>`), listed in `CHILD_DATA_KEYS`:
`kailia_assessment_v1`, `kailia_adventure_v1`, `kailia_quest_metrics_v1` (capped at
500 events), `kailia_daily_v1`, `kailia_daily_seen_v1`, `kailias_play_count`,
`kailia_rewards_v1`, `kailia_worksheet_progress_v1`, `kailia_custom_tasks_v1`,
`kailia_daily_history_v1`, `kailia_pet_v1`, `kailia_walletpet_v1`, `kailia_world_v1`,
`kailia_talk_v1`, `kailia_feelings_v1`, `kailia_playtime_v1`.

Other keys (device settings, test/reviewer state): `kailia_premium_v1`,
`kailia_a11y_v1`, `kailia_hub_theme_v1`, `kailia_paywall_preview_v1`,
`kailia_review_profile_v1`, `kailia_review_backup_v1`, `kailia_playtime_extra`,
`kailia_break_since_ms`, `kailia_launch_land`, `kailia_return_v1`, `kailia_jump_*`;
sessionStorage: `kailia_grownup_pass_v1` (10-min pass), `kailia_test_tap_v1`,
`kailia_tap_started_v1`, `kailia_talk_turn_*`. IndexedDB: `kailia_worksheet_photos`.

"Constraints" are only conventions:
- Writes are consent-gated (`hasActiveConsent()`; `logQuestMetric` returns early with
  no consent). **[V for metrics.ts]** Whether *every* writer checks consent: **[U]** —
  worth a grep-level audit.
- Metric shape `{childId, domain, taskId, ts, data: Record<string, number>}` is a
  TypeScript type, not a runtime check. **[V]**
- `deleteChildAndData` removes that child's `CHILD_DATA_KEYS`, photos, and asks the
  wallet server to release a card. `deleteEverything` removes every `kailia_`-prefixed
  key in localStorage and sessionStorage, IndexedDB photos, and wallet cards. **[V]**
  Note `kailias_play_count` does not start with `kailia_` but is in `CHILD_DATA_KEYS`,
  so it is still deleted. **[V]**

RLS, DB functions, triggers, permissions: **not applicable** (no database). **[V]**

---

## 4. Recent changes (roughly the last two weeks, all on `yrfkq3` unless marked)

From git history **[V]** and PR descriptions **[A]**:

- **PR #53 (2026-11-27) Muse round 7, 16 items:** Sky Mail mailbags, break reminder
  closing, `/go/challenge`, Maze Runner tolerance (80% trace finishes), Snack Quest
  level 1, Reef Explorer easier start, Quest Library shelf ages, Journey wide layout,
  placement resume, counters, Firefly Catch forgiving taps, Echo Song replay.
- **PR #54:** checker map-picture stability. **PR #52:** Grok play-test fixes
  (single test child "Robin", `/go/test-mode` tap-instead-of-drag, `src/config/pricing.ts`).
- **Checker upgrade (2026-11-26/27):** `tests/look/*` (framing, sizes, contrast,
  screenshots vs approved pictures, speed, voice), approved pictures retaken on CI
  via `[update pictures]` commits. Branch protection added.
- **PR #43:** talk pauses, senses, feelings check-in, break reminders.
- **PR #45:** Noel voice sentence-by-sentence playback.
- **PR #41:** plans Free / Family Premium / Pro, paywall still off.
- **PR #40:** age bands (`lib/ageBands.ts`), per-age start level, `lib/ageFit.ts`.
- **Not merged:** PRs #57, #56, #55 (see §0).

Database changes: none (no database). **[V]**
Backend changes: none recent outside the wallet lab **[A]**.

---

## 5. Critical logic and where it can go wrong

**User flow [V]:** front page → story → `/family` sign-up (consent checkbox, child
nickname + birth month/year + buddy) → check-up (`/setup`, `/assessment/*`) →
`/results` → world map `/play` → games. Grown-up pages through the bottom nav and a
"For grown-ups" link on the map.

**Authentication/authorization [V]:** none. Anyone holding the device is the family.
The only "authorization" is the grown-up gate (hold 3 s + times-table question,
remembered 10 minutes in sessionStorage). It is a child-friction gate, not security.
- `/results` and `/progress` (which show developmental-age ranges) are reachable from
  the child's world map link **without** the grown-up gate. **[V]** Whether that
  matters is a product/policy call.
- The care pet's grown-up check is a simple addition sum (`components/carepet/CarePet.tsx`
  `askGrownUp`), which a 6-year-old can solve. **[V]** Already listed in
  `docs/privacy-todo.md`.

**Payments/entitlements [V]:** entirely client-side.
- `isPremium()` returns `true` for everyone while `PAYWALL_ENABLED = false`.
- When switched on, premium = `localStorage['kailia_premium_v1'] === 'true'`;
  trivially settable in dev tools.
- Promo code `KAILIASFRIENDS` is hard-coded in `lib/premium.ts` and the repo is
  public.
- `kailia_paywall_preview_v1` (set by jump links) can only lock more, never unlock.
- Free levels: `isLevelFree(level, startLevel)` = level < startLevel + 5. A child
  placed high gets more total levels free; levels below start are always open.
  A duplicate helper `isFreeLevel()` in `lib/ageFit.ts` uses its own hard-coded
  `FREE_LEVELS = 5` instead of `FREE.levelsPerGame` from `src/config/pricing.ts`. **[V]**
  They agree today, but changing the price file alone would make them disagree.
  Which one each screen uses: **[U]**.

**Reward system [V]:** `lib/rewards.ts` — starlight per level (`levelStarlight`, effort
floor), `recordGameLevel` with `roundEase` (3 easy wins step up an extra level,
2 struggles replay easier), explorer level on a sqrt curve, companions unlocked at
starlight milestones. All in localStorage, so editable by the user; no money value.

**Scoring [V]:** `lib/milestones.ts` — milestone ladders tagged with ages (CDC/AAP
2022 under 5, OT norms, Common Core/ASHA for school age), basal/ceiling questioning,
simple item-response model, weak prior toward real age, middle 80% shown as a
range; "on track" is held near the real age on screen (`screenView`; the exact
"about half a year above" cap comes from project notes **[A]**). `scripts/milestones.test.mjs`
and `tests/logic/placement-*.spec.ts` pass (§6). **Clinical validity is
unverified [U]**: the item ages and model constants were chosen by the AI from
public norms, not validated with a clinician or real data.

**Jump links / reviewer mode [V]:** `/go/*`, `/review`, `/review/ages` call
`jumpLinksEnabled()` (`lib/jumpGate.ts`): off when `VERCEL_ENV === 'production'`, on
for `preview`, `next dev`, or `KAILIA_JUMP_LINKS=on`. They **write a fake child and
progress into the visitor's localStorage**. Risk: if production is ever served under
a non-production `VERCEL_ENV` (or someone sets `KAILIA_JUMP_LINKS=on`), any visitor
could overwrite their real family data. `kailia_review_backup_v1` exists to protect
a reviewer's Robin, not a real family's data. **[A]** Worth reviewing `lib/jump.ts`
for what it overwrites.

**Wallet lab [V]:** the only path that sends data to a server. Off unless
`WALLET_LAB_ENABLED=1`; refuses mainnet chain ids; mint route rate-limits by the
`x-real-ip` header (5/day per IP, 200/day total). Production env var values: **[U]**
(cannot see Vercel settings). Dependencies carry known advisories (§6).

**Data handling [V]:** no analytics/ads SDKs found in `package.json` or code; the only
outside link (CDC) is behind the gate; no `getUserMedia`, no geolocation. Fonts via
`next/font` (self-hosted at build).

**Things that can cause unexpected behavior:**
- **Data loss is the biggest product risk [A, well-known browser behavior]:** all
  progress lives in localStorage with no backup, export, sync or
  `navigator.storage.persist()`. Clearing site data, private browsing, switching
  device/browser, or Safari's 7-day storage eviction for sites not added to the home
  screen can silently erase a child's history.
- `migrateLegacyData` copies old un-namespaced keys to the first child; legacy keys
  are left in place. **[V]**
- `scopedKey` falls back to the un-namespaced key when no child is active, so data
  written mid-onboarding lands in a shared key. **[V]**
- Many effects call `setState` synchronously and some renders call `Math.random`
  (lint errors, §6): possible hydration mismatches or double renders. **[V that lint
  flags it; user impact U]**
- PR #57's home garden grows "over real time" **[A]**: device-clock changes and
  time zones are edge cases to test.

---

## 6. Known issues, debt and uncertainty

Commands run on 2026-12-01 against `5cd46db` (fresh `npm ci`, Node in this container):

| Check | Result |
|------|--------|
| `npx tsc --noEmit` | **Pass** [V] |
| `npm run build` | **Pass** [V] |
| `node scripts/carepet.test.mjs` | 9 pass, 0 fail [V] |
| `node scripts/name-sounds.test.mjs` | 4 pass [V] |
| `node --experimental-strip-types scripts/milestones.test.mjs`, `age-fit.test.mjs` | Pass [V] |
| `npx playwright test --project=logic` | **41 passed** [V] |
| `npx eslint` | **Fails: 61 problems (46 errors, 15 warnings)** [V]. Mostly `react-hooks/set-state-in-effect`, impure `Math.random` during render, unused vars. Lint is **not** run in CI. |
| `npm audit --omit=dev` | **11 vulnerabilities: 1 critical, 8 high, 2 moderate** [V]. `next@16.2.6` has many advisories fixed in later 16.x (several RCE/SSRF ones involve Image Optimization, `next/og`, `use cache`, Server Actions — whether this app uses those features is **[U]**; `next/image` is imported in 3 files). The rest come mostly through the wallet-lab packages (`@erc8426/apple` → `passkit-generator` → `joi`, `node-forge`) and build tooling. |
| `computer` and `phone` Playwright projects | **Not run here** (long). Taken from CI instead. |

CI on the all-in-one head (`5cd46db`, 2026-11-27) **[V]**:
- "Play every game (this branch)": **success**.
- "Look at every screen (art, speed, voice)": **failure**. The 167 phone checks and
  21 speed checks passed; the job failed at the voice-miss step because one Journey
  intro sentence ("Step into patches of tall grass…") has no recording. Because this
  is a *required* check, every PR into `yrfkq3` (including this docs PR) will show
  red until that line is recorded (PR #57 claims to fix it **[A]**).

Other known issues:
1. **Hosting blocked** (402 on all Vercel URLs) [V]; production on July code [V].
2. **Free-text inputs** [V]: the "child's goal" box on `/family` (custom quests) is
   free text about a child, which `CLAUDE.md` rule 1 forbids — listed as open in
   `docs/privacy-todo.md`. The `/upgrade` promo-code box is free text behind the gate.
   `app/assessment/games/page.tsx` still contains an `input`-type question renderer
   (with a `__name__` answer check), but no question in `lib/placementBank.ts` uses
   `type: 'input'` today — dead code that could re-introduce a child text field.
3. **Wallet lab still in the build** although dropped [V]; adds dependencies with
   advisories and app-store review risk.
4. **Docs drift** [V]: `SECURITY.md` (July) does not mention the wallet lab or Upstash;
   `CLAUDE.md` contradicts itself on Kailia's voice; `README.md` is the Next.js
   boilerplate.
5. **No security headers / CSP** [V].
6. **Policy pages are drafts** with `[BUSINESS NAME]`/`[CONTACT EMAIL]` placeholders;
   no lawyer review yet [V].
7. **Clinical/age mapping not validated** [A]; ages appear to parents as ranges.
8. **iPhone Safari is not tested automatically** — CI uses Chromium only; touch is
   emulated [V]. Real-device testing is ad hoc via Kelvin's phone [A].
9. **Screenshot baselines** are re-approved by committing `[update pictures]`;
   CI then commits new baselines itself [V]. A visual regression can be "approved"
   without a human looking unless someone checks [A].
10. **Repo size**: `.git` ≈ 213 MB, `public/` ≈ 66 MB (thousands of MP3s and PNGs) [V].
11. **Old open PRs** (#2–#16, #29, #42) could be merged by mistake [V that they're open].
12. **Large files / complexity:** e.g. `app/assessment/games/page.tsx` > 1,000 lines,
    `lib/activities.ts` 1,863 lines [V]. Most logic sits in page components.

---

## 7. What Neon should review first (suggested priority)

1. **Security of what is actually deployed.** Confirm which commit production serves
   and its `VERCEL_ENV`; confirm `WALLET_LAB_ENABLED` and `KAILIA_JUMP_LINKS` are unset
   in Production; review `next@16.2.6` advisories against features used (`next/image`,
   any Server Actions/route handlers); decide whether to upgrade Next.
2. **Data loss.** How a family's data could disappear (eviction, clearing, device
   change), and what happens on corrupt JSON (most loaders `try/catch` to defaults —
   does that silently reset progress?). Check `migrateLegacyData` and the `scopedKey`
   fallback.
3. **Privacy/COPPA conformance vs. the code**, not vs. the docs: every write is
   consent-gated; `CHILD_DATA_KEYS` covers every child-data key; deletion is complete
   (including PR #57's home data inside `kailia_world_v1`); no free-text fields about a
   child; nothing leaves the device except the wallet lab.
4. **Jump links / reviewer tools** (`lib/jump.ts`, `lib/jumpGate.ts`, `/review`): can
   they ever run on production, and what do they overwrite?
5. **Wallet lab server routes** (`app/api/wallet-lab/mint`, `app/wallet-*`): input
   validation, rate limit trusting `x-real-ip`, secrets handling, deletion endpoint.
6. **Paywall design** before it is switched on: client-only entitlement, public promo
   code, `isLevelFree` vs `isFreeLevel` consistency, child-profile limit.
7. **Scoring correctness** (`lib/milestones.ts`, `lib/placementBank.ts`, `lib/ageFit.ts`):
   edge ages (under 12 months, 12+ years), birth dates in the future, children with
   zero answers, ranges shown on `/results` vs `/progress`.
8. **Functionality and edge cases:** multi-child switching mid-game, deleting the
   active child, two tabs open, sound off/on, reduced motion, landscape phones, very
   large text.
9. **Mobile responsiveness and performance** on a real iPhone (Safari) and a low-end
   Android; CI only covers Chromium emulation.
10. **Test quality:** do the robot checks assert meaningful outcomes, or mostly that
    screens render? Lint failures not in CI.

---

## 8. How to run and inspect it yourself

```bash
git checkout claude/project-thread-yrfkq3   # or the merge of #57 if it landed
npm ci
npx tsc --noEmit
npm run build
KAILIA_JUMP_LINKS=on npx next start -p 3100   # jump links on (never in production)
npm run test:logic        # fast
npm run test:games        # plays every game (needs the server above or starts one)
npx playwright test --project=phone   # look/speed/voice checks
node --experimental-strip-types scripts/milestones.test.mjs
node --experimental-strip-types scripts/age-fit.test.mjs
node scripts/carepet.test.mjs
```

Useful local links once running: `http://localhost:3100/review` (guide with a jump
link to every screen, no sign-up), `/go/review`, `/go/test-mode` (drag games become
taps), `/review/ages`, `/go/family`, `/go/results`. To see the real sign-up flow,
open `/` in a fresh browser profile instead.

Secrets: the app needs **no** environment variables to run. Wallet-lab variables are
listed in `lib/walletLab/server/config.ts` and `docs/wallet-lab.md`.

---

## 9. Readiness

The code is ready for an independent read-through and a local run. The online
preview links are **not** available until Vercel billing is resolved, and the
required "Look" check on the all-in-one branch is red for a known reason (one
unrecorded voice line). If PR #57 merges during the review, re-run §8 on the new
head and diff against `5cd46db`.
