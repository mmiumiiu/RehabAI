// Shared visuals for the boxing games (target pad + sensor gloves):
// dark arena backdrop, first-person gloves, and the CSS keyframes they use.

export const PUNCH_FONT = "'Kanit', 'Sarabun', sans-serif"
export const PUNCH_NUM = { fontFamily: "'Chakra Petch', 'Kanit', sans-serif" }

export const PUNCH_CSS = `
@keyframes pp-jabR{0%{transform:translate(0,0) scale(1) rotate(-8deg)}35%,50%{transform:translate(-32vh,-33vh) scale(.5) rotate(-2deg)}100%{transform:translate(0,0) scale(1) rotate(-8deg)}}
@keyframes pp-jabL{0%{transform:translate(0,0) scale(1) rotate(10deg)}35%,50%{transform:translate(32vh,-33vh) scale(.5) rotate(4deg)}100%{transform:translate(0,0) scale(1) rotate(10deg)}}
@keyframes pp-idle{0%,100%{transform:translateY(0)}50%{transform:translateY(-12px)}}
@keyframes pp-hit{0%{opacity:0;transform:translate(-50%,-50%) scale(.4)}25%{opacity:1;transform:translate(-50%,-50%) scale(1.1)}60%{opacity:1;transform:translate(-50%,-50%) scale(1)}100%{opacity:0;transform:translate(-50%,-50%) scale(1)}}
@keyframes pp-wobble{0%,100%{transform:rotate(0)}25%{transform:rotate(-5deg)}55%{transform:rotate(3deg)}80%{transform:rotate(-1deg)}}
@keyframes pp-pulse{0%,100%{opacity:.45;transform:scale(1)}50%{opacity:1;transform:scale(1.12)}}
@keyframes pp-ring{0%,100%{transform:scale(1);opacity:.6}50%{transform:scale(1.06);opacity:1}}
@keyframes pp-fall{0%{transform:translateY(-60px) rotate(0)}100%{transform:translateY(110vh) rotate(540deg)}}
@keyframes pp-pop{0%,100%{transform:scale(1)}50%{transform:scale(1.06)}}
`

export function FontLink() {
  return (
    <link
      rel="stylesheet"
      href="https://fonts.googleapis.com/css2?family=Kanit:wght@400;500;600;700;800&family=Chakra+Petch:wght@500;700&display=swap"
    />
  )
}

export function ArenaBackdrop({ lanes = false }) {
  return (
    <svg viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 w-full h-full" aria-hidden="true">
      <g fill="#FFD9A8" opacity="0.18">
        <circle cx="140" cy="210" r="5" /><circle cx="260" cy="180" r="4" /><circle cx="380" cy="230" r="6" />
        <circle cx="1060" cy="200" r="5" /><circle cx="1190" cy="240" r="4" /><circle cx="1310" cy="190" r="6" />
        <circle cx="520" cy="170" r="3" /><circle cx="930" cy="165" r="3" />
      </g>
      <polygon points="380,440 1060,440 1440,900 0,900" fill="#2C4A7A" />
      <polygon points="380,440 1060,440 1100,470 340,470" fill="#24406B" />
      <g stroke="#E8E2D6" strokeWidth="4" opacity="0.75">
        <line x1="380" y1="330" x2="1060" y2="330" /><line x1="380" y1="370" x2="1060" y2="370" /><line x1="380" y1="410" x2="1060" y2="410" />
        <line x1="380" y1="330" x2="0" y2="540" /><line x1="380" y1="370" x2="0" y2="610" /><line x1="380" y1="410" x2="0" y2="680" />
        <line x1="1060" y1="330" x2="1440" y2="540" /><line x1="1060" y1="370" x2="1440" y2="610" /><line x1="1060" y1="410" x2="1440" y2="680" />
      </g>
      <rect x="370" y="300" width="20" height="170" rx="6" fill="#B8352B" />
      <rect x="1050" y="300" width="20" height="170" rx="6" fill="#3D6FD1" />
      {lanes && (
        <>
          <polygon points="660,300 700,300 600,640 440,640" fill="#FFB020" opacity="0.10" />
          <polygon points="740,300 780,300 1000,640 840,640" fill="#4DA3FF" opacity="0.12" />
        </>
      )}
    </svg>
  )
}

// One boxing glove seen from behind (player's view). `side` mirrors the thumb.
export function Glove({ side = 'L', color = '#D8352A' }) {
  const thumbX = side === 'L' ? 60 : 280
  const shineX = side === 'L' ? 135 : 205
  return (
    <svg viewBox="0 0 340 420" width="100%" height="100%" aria-hidden="true">
      <rect x="95" y="250" width="150" height="190" rx="28" fill="#F3F1EC" />
      <rect x="95" y="270" width="150" height="34" fill="rgba(0,0,0,.22)" />
      <ellipse cx="170" cy="160" rx="150" ry="150" fill={color} />
      <ellipse cx={thumbX} cy="210" rx="52" ry="78" fill="rgba(0,0,0,.22)" />
      <ellipse cx={shineX} cy="95" rx="70" ry="40" fill="#FFFFFF" opacity="0.16" />
    </svg>
  )
}

export function HudBox({ className = '', style, children }) {
  return (
    <div className={`rounded-[18px] ${className}`} style={{ background: 'rgba(11,10,15,.78)', border: '1px solid #3A3442', ...style }}>
      {children}
    </div>
  )
}

export const HAND_LABEL = { L: 'ซ้าย', R: 'ขวา' }
// Orange = left, blue = right: keep in step with the pad's lights (ringIdle in
// voice_punch_pad.ino) and the therapist charts (PunchResults.jsx).
export const HAND_COLOR = { L: '#FFB020', R: '#4DA3FF' }

// Simulated punch force until the pad streams real readings.
export function simulatedForce(min = 380, max = 980) {
  return Math.round(min + Math.random() * (max - min))
}

// Keyboard stand-in for the gloves: F / ← = left, J / → = right.
export function handFromKey(e) {
  const k = e.key.toLowerCase()
  if (k === 'f' || k === 'arrowleft' || k === 'ด') return 'L'
  if (k === 'j' || k === 'arrowright' || k === '่') return 'R'
  return null
}
