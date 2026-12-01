'use client';

// ── Kailia's Home: drawings ──
// Crops (each at its growing stages), dishes, garden beds, weeds and the
// friend's bowl, drawn in code in the garden's painted style: warm brown
// outline (#3B2416), the shared brush filter, one soft light from the upper
// left. Every picture sits in its own square box, so it can be drawn at
// any size. Placeholder art until painted pictures replace it.

import type { CropId, DishId, Stage } from '@/lib/home/engine';

const INK = '#3B2416';
const brush = 'url(#kp-brush)';

// ── crops when ripe ──
function Ripe({ crop }: { crop: CropId }) {
  switch (crop) {
    case 'carrot':
      return (<g>
        <path d="M50 30 Q40 12 30 14 M50 30 Q50 8 54 6 M50 30 Q62 12 72 16" stroke="#3F9152" strokeWidth="7" fill="none" strokeLinecap="round" />
        <path d="M34 34 Q50 26 66 34 Q60 66 50 92 Q40 66 34 34Z" fill="#FF8A3D" />
        <path d="M40 48 H50 M44 62 H54 M46 76 H52" stroke="#D9661F" strokeWidth="3" strokeLinecap="round" />
      </g>);
    case 'strawberry':
      return (<g>
        <path d="M22 40 Q50 26 78 40 Q78 72 50 92 Q22 72 22 40Z" fill="#F0474E" />
        <path d="M30 36 L40 22 L50 34 L60 22 L70 36Z" fill="#4FA35E" />
        {[[36, 50], [52, 48], [64, 54], [44, 64], [58, 70], [50, 80]].map(([x, y], i) => <ellipse key={i} cx={x} cy={y} rx="2.2" ry="3" fill="#FFE27A" stroke="none" />)}
      </g>);
    case 'tomato':
      return (<g>
        <circle cx="50" cy="58" r="30" fill="#E8483F" />
        <path d="M36 32 L44 36 L50 26 L56 36 L64 32 L60 40 H40Z" fill="#4FA35E" />
        <path d="M32 50 Q36 40 46 38" stroke="#FFFFFF" strokeWidth="5" fill="none" strokeLinecap="round" opacity="0.7" />
      </g>);
    case 'sunflower':
      return (<g>
        {Array.from({ length: 12 }, (_, i) => {
          const a = (i / 12) * Math.PI * 2;
          return <ellipse key={i} cx={50 + Math.cos(a) * 24} cy={50 + Math.sin(a) * 24} rx="11" ry="6" transform={`rotate(${(a * 180) / Math.PI} ${50 + Math.cos(a) * 24} ${50 + Math.sin(a) * 24})`} fill="#FFD23F" />;
        })}
        <circle cx="50" cy="50" r="17" fill="#8A5A2B" />
        <circle cx="44" cy="46" r="2.5" fill={INK} stroke="none" /><circle cx="56" cy="46" r="2.5" fill={INK} stroke="none" />
        <path d="M44 55 Q50 60 56 55" fill="none" strokeWidth="2.5" />
      </g>);
    case 'corn':
      return (<g>
        <path d="M50 14 Q66 22 64 56 Q62 86 50 92 Q38 86 36 56 Q34 22 50 14Z" fill="#FFD84D" />
        {[30, 44, 58, 72].map(y => <path key={y} d={`M40 ${y} H60`} stroke="#E0A21E" strokeWidth="3" />)}
        <path d="M36 50 Q24 70 34 94 Q44 80 46 60Z M64 50 Q76 70 66 94 Q56 80 54 60Z" fill="#6CC07F" />
      </g>);
    case 'blueberry':
      return (<g>
        {[[36, 56], [62, 52], [48, 74], [54, 36]].map(([x, y], i) => (
          <g key={i}><circle cx={x} cy={y} r="15" fill="#5B6FD8" /><path d={`M${x - 4} ${y - 9} l4 3 4 -3`} fill="none" stroke="#2E3A8C" strokeWidth="2.5" /></g>
        ))}
      </g>);
    case 'pumpkin':
      return (<g>
        <path d="M50 30 Q56 18 64 16" stroke="#3F9152" strokeWidth="6" fill="none" strokeLinecap="round" />
        <ellipse cx="50" cy="62" rx="38" ry="28" fill="#FF9F43" />
        <path d="M50 34 Q40 62 50 90 M50 34 Q60 62 50 90 M30 40 Q22 62 32 86 M70 40 Q78 62 68 86" stroke="#D9731F" strokeWidth="3" fill="none" />
      </g>);
    case 'apple':
      return (<g>
        <path d="M50 30 Q34 18 24 34 Q14 56 28 78 Q40 94 50 86 Q60 94 72 78 Q86 56 76 34 Q66 18 50 30Z" fill="#E8483F" />
        <path d="M50 30 Q50 18 56 12" stroke="#8A5A2B" strokeWidth="4" fill="none" strokeLinecap="round" />
        <path d="M54 22 Q66 12 74 20 Q64 28 54 22Z" fill="#6CC07F" />
        <path d="M30 44 Q34 36 42 36" stroke="#FFFFFF" strokeWidth="5" fill="none" strokeLinecap="round" opacity="0.7" />
      </g>);
  }
}

/** a crop picture (the ripe crop), e.g. in the basket or on a seed packet */
export function CropIcon({ crop, size = 48 }: { crop: CropId; size?: number }) {
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} className="overflow-visible" aria-hidden="true">
      <g filter={brush} stroke={INK} strokeWidth="3.5" strokeLinejoin="round"><Ripe crop={crop} /></g>
    </svg>
  );
}

/** a seed packet with its crop on the front */
export function SeedPacket({ crop, size = 64 }: { crop: CropId; size?: number }) {
  return (
    <svg viewBox="0 0 100 120" width={size} height={size * 1.2} className="overflow-visible" aria-hidden="true">
      <g filter={brush} stroke={INK} strokeWidth="3.5" strokeLinejoin="round">
        <path d="M14 18 L22 8 L30 18 L38 8 L46 18 L54 8 L62 18 L70 8 L78 18 L86 8 V110 Q86 116 80 116 H20 Q14 116 14 110Z" fill="#FFF6E5" />
        <rect x="22" y="30" width="56" height="62" rx="8" fill="#BFE9C6" />
      </g>
      <g transform="translate(25 33) scale(0.5)" filter={brush} stroke={INK} strokeWidth="5" strokeLinejoin="round"><Ripe crop={crop} /></g>
    </svg>
  );
}

/** a garden bed with whatever is in it, at its stage */
export function GardenBed({ crop, stage, weed }: { crop: CropId | null; stage: Stage; weed: boolean }) {
  return (
    <svg viewBox="0 0 120 110" width="100%" height="100%" className="overflow-visible" aria-hidden="true">
      <ellipse cx="60" cy="96" rx="56" ry="10" fill="rgba(59,36,22,0.2)" />
      <g filter={brush} stroke={INK} strokeWidth="3" strokeLinejoin="round">
        {/* wooden frame and soil */}
        <path d="M6 66 Q6 58 14 58 H106 Q114 58 114 66 V90 Q114 98 106 98 H14 Q6 98 6 90Z" fill="#C98B57" />
        <path d="M14 62 H106 Q108 62 108 66 V78 Q108 82 104 82 H16 Q12 82 12 78 V66 Q12 62 14 62Z" fill={stage === 'empty' || stage === 'thirsty' ? '#7A4E2D' : '#6B4426'} />
        {stage !== 'empty' && stage !== 'thirsty' && <path d="M20 70 Q40 66 60 70 Q80 74 100 70" stroke="#5A391F" strokeWidth="3" fill="none" />}
        <path d="M22 98 V86 M60 98 V86 M98 98 V86" stroke="#9C6438" strokeWidth="3" />
      </g>
      {/* the plant */}
      {crop && stage === 'thirsty' && (
        <g filter={brush} stroke={INK} strokeWidth="2.5">
          <ellipse cx="60" cy="68" rx="10" ry="6" fill="#8A5A2B" />
          <path d="M60 66 Q58 56 52 52 M60 66 Q62 56 68 54" stroke="#4FA35E" strokeWidth="4" fill="none" strokeLinecap="round" />
        </g>
      )}
      {crop && stage === 'sprout' && (
        <g filter={brush} stroke={INK} strokeWidth="2.5" strokeLinejoin="round">
          <path d="M60 70 V44" stroke="#3F9152" strokeWidth="5" fill="none" />
          <path d="M60 50 Q44 40 38 48 Q48 58 60 52Z M60 46 Q76 34 84 42 Q74 54 60 48Z" fill="#7FD08B" />
        </g>
      )}
      {crop && stage === 'leafy' && (
        <g filter={brush} stroke={INK} strokeWidth="2.5" strokeLinejoin="round">
          <path d="M60 70 V26" stroke="#3F9152" strokeWidth="6" fill="none" />
          <path d="M60 56 Q36 44 28 56 Q42 68 60 60Z M60 50 Q84 38 92 50 Q78 62 60 54Z M60 34 Q46 20 38 28 Q48 40 60 36Z M60 32 Q74 18 82 26 Q72 38 60 34Z" fill="#6CC07F" />
          <circle cx="60" cy="24" r="7" fill="#FFF3B0" />
        </g>
      )}
      {crop && stage === 'ripe' && (
        <g>
          <g filter={brush} stroke={INK} strokeWidth="2.5" strokeLinejoin="round">
            <path d="M40 70 Q34 52 22 50 Q30 64 40 70Z M80 70 Q86 52 98 50 Q90 64 80 70Z" fill="#6CC07F" />
          </g>
          <g transform="translate(30 6) scale(0.62)" filter={brush} stroke={INK} strokeWidth="4.5" strokeLinejoin="round"><Ripe crop={crop} /></g>
          <path className="fg-twinkle" d="M96 14 l3 7 7 3 -7 3 -3 7 -3 -7 -7 -3 7 -3z" fill="#FFFFFF" stroke="#E0A21E" strokeWidth="1.5" />
        </g>
      )}
      {weed && (
        <g filter={brush} stroke={INK} strokeWidth="2.5" strokeLinejoin="round" className="home-weed">
          <path d="M60 72 Q48 56 36 58 Q44 70 58 74Z M60 72 Q60 50 50 40 Q66 50 62 72Z M60 72 Q74 54 88 56 Q80 70 62 74Z" fill="#8DB34A" />
          <circle cx="50" cy="40" r="5" fill="#C9A4E8" />
        </g>
      )}
    </svg>
  );
}

/** the small drop that floats over a planted bed that wants water */
export function ThirstyDrop({ size = 34 }: { size?: number }) {
  return (
    <svg viewBox="0 0 32 40" width={size} height={size * 1.25} aria-hidden="true">
      <path d="M16 3 Q28 19 28 26 a12 12 0 01-24 0 Q4 19 16 3z" fill="#7CC6E0" stroke={INK} strokeWidth="2.5" />
      <path d="M10 25 Q10 19 14 16" stroke="#FFFFFF" strokeWidth="3" fill="none" strokeLinecap="round" />
    </svg>
  );
}

// ── dishes ──
const DISH_LOOK: Record<DishId, { food: string; bits: string; kind: 'bowl' | 'pie' | 'plate' | 'glass' }> = {
  'carrot-sticks': { food: '#FF8A3D', bits: '#D9661F', kind: 'plate' },
  'berry-bowl': { food: '#F0474E', bits: '#FFE27A', kind: 'bowl' },
  'veggie-soup': { food: '#F4845F', bits: '#6CC07F', kind: 'bowl' },
  'berry-pie': { food: '#E0A86A', bits: '#F0474E', kind: 'pie' },
  'sunny-salad': { food: '#7FD08B', bits: '#E8483F', kind: 'bowl' },
  'corn-cakes': { food: '#FFD84D', bits: '#E0A21E', kind: 'plate' },
  'rainbow-smoothie': { food: '#B48DE8', bits: '#FF9EC7', kind: 'glass' },
  'pumpkin-pie': { food: '#FF9F43', bits: '#FFF6E5', kind: 'pie' },
  'apple-crumble': { food: '#E0A86A', bits: '#E8483F', kind: 'pie' },
};

export function DishIcon({ dish, size = 56 }: { dish: DishId; size?: number }) {
  const d = DISH_LOOK[dish];
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} className="overflow-visible" aria-hidden="true">
      <g filter={brush} stroke={INK} strokeWidth="3.5" strokeLinejoin="round">
        {d.kind === 'bowl' && (<>
          <path d="M14 50 H86 Q84 84 50 86 Q16 84 14 50Z" fill="#FFFFFF" />
          <ellipse cx="50" cy="50" rx="36" ry="10" fill={d.food} />
          {[[38, 48], [52, 52], [64, 47]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="4" fill={d.bits} strokeWidth="2" />)}
          <path d="M24 62 Q50 72 76 62" stroke="#7CC6E0" strokeWidth="4" fill="none" />
        </>)}
        {d.kind === 'pie' && (<>
          <ellipse cx="50" cy="66" rx="40" ry="14" fill="#FFFFFF" />
          <path d="M16 60 Q50 30 84 60 Q50 74 16 60Z" fill={d.food} />
          <path d="M30 52 L40 60 M48 46 L54 58 M64 48 L62 60" stroke={d.bits} strokeWidth="5" strokeLinecap="round" />
        </>)}
        {d.kind === 'plate' && (<>
          <ellipse cx="50" cy="66" rx="42" ry="15" fill="#FFFFFF" />
          {[0, 1, 2, 3].map(i => <rect key={i} x={24 + i * 13} y={46 - (i % 2) * 6} width="11" height="22" rx="4" fill={d.food} transform={`rotate(${-12 + i * 8} ${30 + i * 13} 57)`} />)}
        </>)}
        {d.kind === 'glass' && (<>
          <path d="M30 22 H70 L64 88 Q50 92 36 88Z" fill="#FFFFFF" />
          <path d="M33 40 H67 L63 86 Q50 90 37 86Z" fill={d.food} />
          <path d="M58 22 L70 6" stroke="#FF9EC7" strokeWidth="5" strokeLinecap="round" />
          <circle cx="44" cy="54" r="4" fill={d.bits} strokeWidth="2" />
        </>)}
      </g>
    </svg>
  );
}

/** the friend's food bowl */
export function PetBowl({ full, size = 70 }: { full: boolean; size?: number }) {
  return (
    <svg viewBox="0 0 100 60" width={size} height={size * 0.6} className="overflow-visible" aria-hidden="true">
      <ellipse cx="50" cy="54" rx="44" ry="6" fill="rgba(59,36,22,0.22)" />
      <g filter={brush} stroke={INK} strokeWidth="3.5" strokeLinejoin="round">
        {full && <path d="M20 24 Q30 8 50 10 Q70 8 80 24Z" fill="#E0A86A" />}
        {full && [[34, 18], [50, 14], [64, 18]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="5" fill="#C98B57" strokeWidth="2" />)}
        <path d="M10 24 H90 L80 52 H20Z" fill="#7CC6E0" />
        <path d="M26 36 h8 M46 36 h8 M66 36 h8" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" />
      </g>
    </svg>
  );
}

/** the big cooking pot in the kitchen */
export function CookPot({ stirring, size = 160 }: { stirring: boolean; size?: number }) {
  return (
    <svg viewBox="0 0 160 140" width={size} height={size * 0.875} className="overflow-visible" aria-hidden="true">
      <g className={stirring ? 'home-steam' : ''} fill="#FFFFFF" opacity="0.9">
        <circle cx="60" cy="22" r="8" /><circle cx="84" cy="14" r="10" /><circle cx="104" cy="26" r="7" />
      </g>
      <g filter={brush} stroke={INK} strokeWidth="4" strokeLinejoin="round">
        <path d="M20 54 H140 V110 Q140 128 120 128 H40 Q20 128 20 110Z" fill="#E8483F" />
        <ellipse cx="80" cy="54" rx="62" ry="14" fill="#F4845F" />
        <ellipse cx="80" cy="54" rx="50" ry="9" fill="#FFB27A" />
        <path d="M20 66 H6 M140 66 H154" strokeWidth="9" strokeLinecap="round" />
        <g style={{ transform: stirring ? 'rotate(18deg)' : 'rotate(-10deg)', transformOrigin: '80px 56px', transition: 'transform 0.18s ease-out' }}>
          <path d="M86 52 L118 6" stroke="#9C6438" strokeWidth="9" strokeLinecap="round" />
        </g>
        <path d="M34 82 Q80 96 126 82" stroke="#FFFFFF" strokeWidth="6" fill="none" opacity="0.6" />
      </g>
    </svg>
  );
}
