# Kailia's Story brand guide: "Lantern & Paper"

One look for everything: the website, the Parent Zone, every game, the ads and
the cartoon. Proposed 2026-12-08 (Kelvin: "not AI slop", "unique and sharper",
"they all should have the same vibe, we should be on brand"). Code tokens live in
`app/identity.css`; `tests/logic/look-identity.spec.ts` blocks the banned patterns.

## The idea in one line
Kailia's story starts when her lantern goes dark in a night forest. The brand is
that moment told in a storybook: **night ink, warm paper, and one lantern light
that shows you where to go.**

## 1. Color (five colors, used with discipline)
| Name | Hex | Use |
|---|---|---|
| Night ink | `#1F2340` | all text on paper, every outline and printed shadow |
| Deep night | `#151A33` | dark backgrounds, footers, party screens, ad end cards |
| Paper | `#F6EEDF` | page background (grown-up pages, ad backgrounds) |
| Cream | `#FFF7E6` | panels, speech bubbles, quiet buttons, text on night |
| Lantern | `#F4AE3F` (deep `#E38B1E`) | ONLY the one thing to tap or look at: the main button, the title banner, the active tab |

Support colors, small doses only: moss `#2E5B45` (calm, trust, quotes), rose
`#A63D62`. Painted art brings every other color.
**Never:** purple-to-pink or blue-to-purple gradients, glossy gradients on buttons,
rainbow confetti, gray "label/value" boxes, colored all-caps eyebrows.

## 2. Type (kid-friendly print only)
Kelvin 2026-12-08: "it's a kids app, how can you have cursive looking prints? They should be age appropriate" and "fonts should be more kids fun style".
- **Grandstander** (rounded, bubbly print made for children) for titles, headings, big buttons, game titles, ad headlines. Weight 700–900.
- **Andika** (designed for children learning to read: simple one-story "a" and "g", clear letter shapes) for everything else, 400/700, line height 1.45–1.6. Body 16–18 px on phones.
- Big contrast between sizes: a phone page title is 44–56 px, body 16–18 px.
- Center the front page and game screens; grown-up pages may be left-aligned.
- **Never:** serif, script, italic or any "cursive-looking" letters; ALL CAPS labels; wide letter-spacing; tiny colored text above a heading.

## 3. Shapes
- **Leaf corners:** two round corners, two nearly square (`22px 6px 22px 6px`; small: `16px 5px`). Used for buttons, panels, speech bubbles. Never pill shapes, never all-round cards.
- **Printed ink edge:** 2–2.5 px night-ink border plus a solid ink shadow straight down (`0 5px 0`), like a sticker. Pressing pushes it down. Never soft blurry drop shadows.
- **Torn paper edge** where a painting meets the page (front page hero).
- **Cut-paper banner** with notched ends for big moments ("Level 16 complete!").
- **Ink rules** (thin lines) separate items on a page instead of a stack of cards. Use a panel only when things truly belong together.

## 4. Layout rhythm
- The painting leads: a full-bleed painted scene at the top of a page or ad, characters standing *in* it, not floating on a gradient.
- One main action per screen, in lantern color. The second choice is a plain underlined link, not a second big button.
- Uneven spacing on purpose: tight inside a group (4–8 px), generous between sections (40–72 px). Not the same gap everywhere.
- Lists read as short "chapters": a big Grandstander numeral, a bold title, one line of text.

## 5. Motion
- Things are paper and ink: they press down, flip and settle. Gentle overshoot, no rubbery wobble on UI chrome.
- Celebrations happen at night with the lantern glowing behind the gang. Confetti in lantern, cream, moss and rose only. No spinning sunburst rays, no glossy shine sweeping across buttons.
- Play screens stay calm (dimmed backgrounds, only targets glow); Reduce motion and Calm mode still win.

## 6. Voice (words)
- Grown-ups: short, plain, warm sentences, like a kind teacher. Lead with what it does for the child. No hype, no exclamation stacks.
- Kids: Noel speaks as "I", short and kind, never says "wrong".
- Headlines are sentences, sentence case: "It never feels like a test to your child."

## 7. Ads and cartoon
- Background: deep night or the painted scene, never pastel blobs. End card: deep night, title in Grandstander cream, one lantern-colored line or button.
- Headline: Grandstander, sentence case, centered, large. Captions in Andika.
- Noel's words: a cream speech bubble with leaf corners and an ink edge (same as in the games).
- Show the game full-bleed or in a simple ink-edged frame with leaf corners, never a white rounded "phone card" floating on a pastel background.
- Logo lockup: "Kailia's Story" on ONE line as a bubbly sticker: Grandstander 900, cream letters, fat night-ink outline and a printed ink shadow (`.ks-bubbly`), with a soft lantern glow; letters may bounce in. On light backgrounds: ink letters with a lantern shadow (`.ks-bubbly-ink`). Never stacked word over word, never a pill badge. (Kelvin 2026-12-08: "more bubbly, not one word on top of another".)

## 8. Kelvin's notes (2026-12-08)
- Approved as built: the "Level complete" party and the game screens (Firefly Catch).
- Front page: Kailia and Noel stand ON the painted path (never floating; `tests/look/grounded.spec.ts`). The painting fills the whole page behind floating boxes: night forest 6 pm to 6 am, Kelvin's morning forest by day. Everything centered. Title bubbly and on one line.
- Parent Zone: too serious on plain paper. Keep the new ink-edged boxes, but keep the soft sky with cloud silhouettes behind them, and a bubbly title. Grown-up pages stay friendly, not formal.

## 9. Where it stands (2026-12-09)
Done and approved by Kelvin ("Good", then "Yes" to going live): front page, Parent Zone, results, progress report, plan page and grown-up check, story, adventure check, Quests, printables, the map pop-ups (land box, Today's Quests, Starlight, feelings, break, "Your turn", Tap to start), the level-complete party and the game screens. Approved pictures retaken on the check machine. `tests/logic/look-identity.spec.ts` keeps the old violet/rainbow look off these screens.

Still to bring over: the daily pet pop-up's purple "Let's play!" buttons, Sky Mail's purple "Sort!" buttons, and the Try page's green-blue sky.
