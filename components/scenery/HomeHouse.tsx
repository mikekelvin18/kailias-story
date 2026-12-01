// ── Kailia's little house on the map ──
// The way into Kailia's Home (her house and garden, /play/garden). A cozy
// cottage in the same painted style as the garden's cottage: warm brown
// outline, brush filter, a red roof, a round window that glows, smoke
// curling from the chimney and a little flower bed. It does a soft
// squash-and-stretch bounce now and then so children notice it, and holds
// still under Reduce motion.

const INK = '#3B2416';

export default function HomeHouse({ size = 96 }: { size?: number }) {
  return (
    <svg viewBox="0 0 120 120" width={size} height={size} className="overflow-visible" style={{ width: '100%', height: 'auto' }} aria-hidden="true">
      {/* smoke from the chimney */}
      <g fill="#FFFFFF" stroke={INK} strokeOpacity="0.25" strokeWidth="1.5">
        <circle className="home-smoke" cx="84" cy="18" r="6" />
        <circle className="home-smoke" cx="84" cy="18" r="6" style={{ animationDelay: '-1.2s' }} />
      </g>
      <ellipse cx="60" cy="112" rx="50" ry="7" fill="rgba(59,36,22,0.25)" />
      <g filter="url(#kp-brush)" stroke={INK} strokeWidth="3" strokeLinejoin="round">
        {/* chimney */}
        <rect x="76" y="22" width="15" height="26" fill="#C98B57" />
        <rect x="73" y="18" width="21" height="7" rx="2" fill="#9C6438" />
        {/* walls */}
        <path d="M22 58 H98 V106 Q98 110 94 110 H26 Q22 110 22 106Z" fill="#FBE8C8" />
        {/* roof */}
        <path d="M10 62 Q60 6 110 62 Q104 66 98 62 Q60 22 22 62 Q16 66 10 62Z" fill="#D9715B" />
        <path d="M22 60 Q60 22 98 60" fill="none" stroke="#B5513F" strokeWidth="4" />
        {/* door */}
        <path d="M50 110 V86 Q50 76 60 76 Q70 76 70 86 V110Z" fill="#9C6438" />
        <circle cx="66" cy="94" r="2.2" fill="#F6C445" stroke="none" />
        {/* round window, warmly lit */}
        <circle cx="36" cy="80" r="9" fill="#FFE08A" className="home-window" />
        <path d="M36 71 V89 M27 80 H45" stroke={INK} strokeWidth="2.4" />
        {/* heart on the roof */}
        <path d="M60 44 C54 39 51 35 54 31 a4 4 0 016 0 a4 4 0 016 0 c3 4 0 8 -6 13z" fill="#FF9EC7" strokeWidth="2.2" />
      </g>
      {/* flower bed by the door */}
      <g stroke={INK} strokeWidth="1.8">
        <path d="M78 110 Q90 102 104 110Z" fill="#6CC07F" />
        <circle cx="84" cy="104" r="4" fill="#FFD23F" />
        <circle cx="93" cy="101" r="4" fill="#FF9EC7" />
        <circle cx="101" cy="105" r="3.5" fill="#FFFFFF" />
        <path d="M14 110 Q24 103 36 110Z" fill="#6CC07F" />
        <circle cx="21" cy="105" r="3.5" fill="#F4845F" />
        <circle cx="29" cy="103" r="3.5" fill="#FFD23F" />
      </g>
    </svg>
  );
}
