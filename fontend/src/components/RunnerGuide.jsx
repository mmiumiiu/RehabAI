import { useEffect, useRef, useState } from 'react'
import { sfx } from '../lib/gameShared.js'

// How-to for the coin runner (GameRunner.jsx), done with the patient's own camera:
//   demo   — cartoon coach steps between the 3 lanes, dodging a cone
//   camera — see yourself; wait until head, shoulders and hips are in frame
//   center — stand still in the middle: remembered as the middle lane
//   left / backL / right / backR — practise a side step each way and back
//   dodge  — a cone comes down the middle lane and waits until you step aside
//   coin   — come back to the middle to collect a coin
//   ready  — then GameRunner runs its own 3-2-1 (which re-measures the middle)
// Every live step waits for the movement; a carer can use ← → or skip a step.

export const STEP_ON = 0.1    // body offset (fraction of frame width) to enter a side lane
export const STEP_OFF = 0.065 // …and to come back to the middle (hysteresis)

// body centre in mirrored screen space (0 = left edge of the screen), or null
export function bodyX(lm) {
  if (!lm) return null
  const ok = (i) => lm[i] && (lm[i].visibility ?? 1) > 0.4
  if (ok(23) && ok(24)) return 1 - (lm[23].x + lm[24].x) / 2
  if (ok(11) && ok(12)) return 1 - (lm[11].x + lm[12].x) / 2
  return null
}
function bodyY(lm) {
  if (!lm) return null
  const ok = (i) => lm[i] && (lm[i].visibility ?? 1) > 0.4
  if (ok(23) && ok(24)) return (lm[23].y + lm[24].y) / 2
  if (ok(11) && ok(12)) return (lm[11].y + lm[12].y) / 2
  return null
}
// head, both shoulders and both hips clearly visible
function wholeBody(lm) {
  if (!lm) return false
  return [0, 11, 12, 23, 24].every((i) => lm[i] && (lm[i].visibility ?? 1) > 0.5)
}
export function nextLane(l, off) {
  if (l === 0) { if (off < -STEP_ON) return -1; if (off > STEP_ON) return 1; return 0 }
  if (l === -1) return off > -STEP_OFF ? (off > STEP_ON ? 1 : 0) : -1
  return off < STEP_OFF ? (off < -STEP_ON ? -1 : 0) : 1
}

// where the camera picture sits: big and centred while practising, small in the corner while playing
export function camBoxStyle(kind, ar, mirror = false) {
  const flip = mirror ? ' scaleX(-1)' : ''
  if (kind === 'big') return { position: 'fixed', left: '50%', top: '50%', transform: `translate(-50%,-50%)${flip}`, width: `min(100vw, calc(100vh * ${ar}))`, aspectRatio: String(ar) }
  return { position: 'fixed', right: 16, bottom: 16, transform: flip || undefined, width: 'min(26vw, 300px)', aspectRatio: String(ar), borderRadius: 16, overflow: 'hidden', border: '3px solid #fff', boxShadow: '0 6px 20px rgba(0,0,0,.35)' }
}

// three lanes drawn over the camera picture, the current one lit, a dot on the body
export function LaneOverlay({ lmRef, center, lane, target, small = false }) {
  const [pos, setPos] = useState(null)
  useEffect(() => {
    let raf
    const loop = () => { setPos({ x: bodyX(lmRef.current), y: bodyY(lmRef.current) }); raf = requestAnimationFrame(loop) }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [lmRef])
  const c = center ?? 0.5
  const edges = [0, Math.max(0.02, c - STEP_ON), Math.min(0.98, c + STEP_ON), 1]
  return (
    <div className="absolute inset-0 pointer-events-none">
      {[-1, 0, 1].map((l, k) => {
        const lit = l === lane, aim = l === target
        return (
          <div key={l} className="absolute top-0 bottom-0" style={{
            left: `${edges[k] * 100}%`, width: `${(edges[k + 1] - edges[k]) * 100}%`,
            background: aim ? 'rgba(255,210,63,.32)' : lit ? 'rgba(43,210,122,.22)' : 'transparent',
            borderLeft: k ? `${small ? 2 : 5}px dashed rgba(255,255,255,.85)` : 'none',
            animation: aim ? 'rg-pulse 1s ease-in-out infinite' : 'none',
          }} />
        )
      })}
      {pos?.x != null && (
        <div className="absolute rounded-full" style={{
          left: `${pos.x * 100}%`, top: `${(pos.y ?? 0.55) * 100}%`, width: small ? 14 : 44, height: small ? 14 : 44,
          transform: 'translate(-50%,-50%)', background: '#FFD23F', border: `${small ? 2 : 5}px solid #fff`, boxShadow: '0 0 0 4px rgba(0,0,0,.25)',
        }} />
      )}
    </div>
  )
}

const CSS = `
@keyframes rg-pulse{0%,100%{opacity:.55}50%{opacity:1}}
@keyframes rg-ok{0%{transform:scale(.4);opacity:0}30%{transform:scale(1.1);opacity:1}100%{transform:scale(1);opacity:1}}
@keyframes rg-cone{0%{top:-25%}100%{top:28%}}
@keyframes rg-pass{0%{top:28%;opacity:1}100%{top:110%;opacity:0}}
`

const SAY = {
  camera: ['ถอยออกมาให้เห็นตัว', 'ตั้งแต่หัวถึงสะโพก แล้วเกมจะเริ่มเอง'],
  center: ['ยืนนิ่งๆ ตรงกลาง', 'กำลังจำตำแหน่งเลนกลาง'],
  left: ['ก้าวเท้ากว้างๆ ไปทาง ซ้าย ←', 'ให้จุดเหลืองเข้าช่องซ้าย'],
  backL: ['เก่งมาก! กลับมาตรงกลาง', ''],
  right: ['ก้าวเท้ากว้างๆ ไปทาง ขวา →', 'ให้จุดเหลืองเข้าช่องขวา'],
  backR: ['เก่งมาก! กลับมาตรงกลาง', ''],
  dodge: ['มีกรวยมา! ก้าวหลบ', 'ไปซ้ายหรือขวาก็ได้'],
  coin: ['กลับมาตรงกลาง เก็บเหรียญ', ''],
  ready: ['พร้อมแล้ว! ยืนตรงกลาง', 'เกมจะเริ่มเลย'],
}
// as soon as the camera sees the whole body the game starts (GameRunner's 3-2-1 measures the middle lane).
// The practice steps after 'camera' are kept below but are not part of the flow.
const ORDER = ['demo', 'camera']
const TARGET = { left: -1, backL: 0, right: 1, backR: 0, coin: 0 }

export default function RunnerGuide({ lmRef, keyLane, status, poseReady, ar, onDone }) {
  const [step, setStep] = useState('demo')
  const [center, setCenter] = useState(null)
  const [lane, setLane] = useState(0)
  const [ok, setOk] = useState(false) // ✓ showing between steps
  const [count, setCount] = useState(null)
  const [coneWaiting, setConeWaiting] = useState(false)
  const laneRef = useRef(0)
  const live = step !== 'demo'

  const next = () => {
    setOk(false); setCount(null)
    if (step === 'center' && center == null) setCenter(bodyX(lmRef.current) ?? 0.5) // skipped: use where they stand now
    if (ORDER.indexOf(step) >= ORDER.length - 1) { onDone(); return }
    setStep((s) => ORDER[ORDER.indexOf(s) + 1])
  }
  const pass = () => { if (ok) return; setOk(true); sfx('coin'); setTimeout(next, 1300) }

  // demo: move on by itself after a few loops
  useEffect(() => {
    if (step !== 'demo') return
    const id = setTimeout(next, 13000)
    return () => clearTimeout(id)
  }, [step]) // eslint-disable-line react-hooks/exhaustive-deps

  // camera: whole body seen for 1.2 s in a row
  useEffect(() => {
    if (step !== 'camera') return
    let since = null, raf
    const loop = (now) => {
      if (wholeBody(lmRef.current)) { since ??= now; if (now - since > 1200) { pass(); return } } else since = null
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [step]) // eslint-disable-line react-hooks/exhaustive-deps

  // center: stand still 3 · 2 · 1, then remember where the body is
  useEffect(() => {
    if (step !== 'center') return
    let n = 3
    setCount(3); sfx('tick')
    const id = setInterval(() => {
      n -= 1
      if (n > 0) { setCount(n); sfx('tick'); return }
      const x = bodyX(lmRef.current)
      if (x == null) { n = 3; setCount(3); return } // nobody seen: count again
      clearInterval(id); setCount(null); setCenter(x); laneRef.current = 0; setLane(0); pass()
    }, 1000)
    return () => clearInterval(id)
  }, [step]) // eslint-disable-line react-hooks/exhaustive-deps

  // practice steps: follow the body (or the carer's arrow keys) from lane to lane
  useEffect(() => {
    if (!(step in TARGET) && step !== 'dodge') return
    let raf, held = null
    const loop = (now) => {
      const x = bodyX(lmRef.current)
      if (x != null && center != null) laneRef.current = nextLane(laneRef.current, x - center)
      const l = keyLane.current ?? laneRef.current
      setLane(l)
      const good = step === 'dodge' ? l !== 0 && coneWaiting : l === TARGET[step]
      if (good) { held ??= now; if (now - held > 400) { pass(); return } } else held = null
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [step, center, coneWaiting]) // eslint-disable-line react-hooks/exhaustive-deps

  // dodge: the cone slides down, then waits for the side step
  useEffect(() => {
    if (step !== 'dodge') { setConeWaiting(false); return }
    const id = setTimeout(() => setConeWaiting(true), 2500)
    return () => clearTimeout(id)
  }, [step])

  useEffect(() => { if (step === 'ready') { const id = setTimeout(onDone, 1800); return () => clearTimeout(id) } }, [step, onDone])

  const say = SAY[step]
  const target = ok ? null : step === 'dodge' ? null : TARGET[step]
  return (
    <>
      <style>{CSS}</style>
      {step === 'demo' ? <Demo onNext={next} onSkip={onDone} /> : (
        <>
          {/* over the big camera picture (the <video> itself is GameRunner's) */}
          <div style={camBoxStyle('big', ar)} className="z-10 pointer-events-none">
            {step === 'camera' && (
              <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 w-full h-full">
                <rect x="30" y="6" width="40" height="88" rx="8" fill="none" stroke={ok ? '#2bd27a' : '#fff'} strokeWidth="1" strokeDasharray={ok ? '0' : '3 2'} vectorEffect="non-scaling-stroke" style={{ strokeWidth: 6 }} />
              </svg>
            )}
            {center != null && step !== 'ready' && <LaneOverlay lmRef={lmRef} center={center} lane={lane} target={target} />}
            {step === 'center' && <LaneOverlay lmRef={lmRef} center={bodyX(lmRef.current) ?? 0.5} lane={0} target={0} />}
            {(step === 'dodge' || step === 'coin') && center != null && (
              <div className="absolute" style={{ left: `${center * 100}%`, width: '18%', transform: 'translateX(-50%)', aspectRatio: '1', top: '28%',
                animation: step === 'dodge' ? (ok ? 'rg-pass .8s ease-in forwards' : 'rg-cone 2.5s ease-out forwards') : 'none' }}>
                {step === 'dodge' ? <Cone /> : !ok && <Coin />}
              </div>
            )}
            {count != null && <div className="absolute inset-0 grid place-items-center text-white font-extrabold" style={{ fontSize: '30vh', textShadow: '0 8px 0 rgba(0,0,0,.5)' }}>{count}</div>}
            {ok && <div className="absolute inset-0 grid place-items-center"><div className="rounded-full grid place-items-center text-white font-extrabold" style={{ width: '26vh', height: '26vh', fontSize: '16vh', background: '#2bd27a', animation: 'rg-ok .5s ease-out forwards' }}>✓</div></div>}
          </div>

          <div className="fixed inset-x-0 bottom-0 z-20 px-4 pt-16 pb-5 text-center text-white" style={{ background: 'linear-gradient(transparent, rgba(10,14,34,.92) 45%)' }}>
            {status !== 'live' ? (
              <div className="font-extrabold" style={{ fontSize: 'clamp(26px,4.5vw,48px)' }}>
                {status === 'denied' ? 'ยังไม่ได้อนุญาตให้ใช้กล้อง' : 'กำลังเปิดกล้อง…'}
                <div className="font-semibold text-[#C9CDD3]" style={{ fontSize: 'clamp(18px,2.6vw,28px)' }}>{status === 'denied' ? 'กดรูปกล้องที่แถบที่อยู่เว็บ แล้วเลือกอนุญาต' : 'รอสักครู่'}</div>
              </div>
            ) : (
              <div className="font-extrabold leading-tight" style={{ fontSize: 'clamp(30px,5.4vw,64px)' }}>
                {say[0]}
                {say[1] && <div className="font-semibold text-[#FFD23F]" style={{ fontSize: '.55em' }}>{say[1]}</div>}
              </div>
            )}
            {status === 'live' && !poseReady && (
              <div className="mt-1 text-[18px] text-[#C9CDD3]">กำลังเตรียมระบบจับท่าทาง… รอสักครู่</div>
            )}
            <div className="flex flex-wrap justify-center gap-3 mt-4">
              {ORDER.indexOf(step) < ORDER.length - 1 && <button type="button" onClick={next} className="min-h-[52px] px-6 rounded-full bg-white/15 text-[18px] font-semibold">ข้ามขั้นนี้</button>}
              <button type="button" onClick={onDone} className="min-h-[52px] px-6 rounded-full bg-white/15 text-[18px] font-semibold">เคยเล่นแล้ว เริ่มเกมเลย</button>
            </div>
            <div className="mt-2 text-[14px] text-[#C9CDD3]">ผู้ดูแลกดปุ่มลูกศร ← → ช่วยได้</div>
          </div>
        </>
      )}
    </>
  )
}

function Cone() {
  return (
    <svg viewBox="0 0 100 100" className="w-full h-full">
      <rect x="12" y="84" width="76" height="12" rx="4" fill="#d8571a" />
      <path d="M50 6L80 86H20z" fill="#ff7a2f" />
      <path d="M34 50h32l5 14H29zM42 28h16l4 11H38z" fill="#fff" />
    </svg>
  )
}
function Coin() {
  return (
    <svg viewBox="0 0 100 100" className="w-full h-full" style={{ animation: 'rg-pulse 1s ease-in-out infinite' }}>
      <circle cx="50" cy="50" r="40" fill="#F7C132" stroke="#D9A616" strokeWidth="8" />
      <text x="50" y="64" textAnchor="middle" fontSize="40" fontWeight="800" fill="#9a6d00">฿</text>
    </svg>
  )
}

// a person standing in front of the TV, stepping quickly left and right: the runner on the screen changes lane with them
function Demo({ onNext, onSkip }) {
  const D = 'dur="4s" repeatCount="indefinite"'
  const kt = 'keyTimes="0;.1;.22;.4;.5;.52;.62;.8;.9;1"'
  const N = 'M-20-96L-26 0M20-96L26 0', S = 'M-20-96L-78 0M20-96L70 0'
  const legKt = 'keyTimes="0;.1;.16;.22;.4;.45;.5;.52;.57;.62;.8;.85;.9;1"'
  const legs = [N, N, S, N, N, S, N, N, S, N, N, S, N, N].join(';')
  const cone = (from, to) => `<g opacity="0"><animate attributeName="opacity" ${D} keyTimes="0;${from};${from + 0.01};${to};${to + 0.01};1" values="0;0;1;1;0;0"/>
      <g><animateTransform attributeName="transform" type="translate" ${D} keyTimes="0;${from};${to};1" values="500 100;500 100;500 262;500 262"/><animateTransform attributeName="transform" type="scale" additive="sum" ${D} keyTimes="0;${from};${to};1" values=".5;.5;1.5;1.5"/>
        <path d="M0-26L12 0H-12z" fill="#ff7a2f"/><path d="M-7-11h14l2 4h-18z" fill="#fff"/><rect x="-15" y="-2" width="30" height="5" rx="2" fill="#d8571a"/></g></g>`
  const svg = `
    <rect width="1000" height="500" fill="#2a2f45"/><rect y="400" width="1000" height="100" fill="#3a3550"/>
    <rect x="260" y="20" width="480" height="280" rx="16" fill="#11131c"/>
    <rect x="276" y="36" width="448" height="248" rx="6" fill="#8FD3FF"/>
    <polygon points="472,84 528,84 700,284 300,284" fill="#5d6673"/>
    <path d="M490 84L420 284M510 84L580 284" stroke="#fff" stroke-width="4" stroke-dasharray="12 9"/>
    ${cone(0.12, 0.4)}${cone(0.54, 0.8)}
    <g><animateTransform attributeName="transform" type="translate" ${D} ${kt} values="500 270;500 270;372 270;372 270;500 270;500 270;628 270;628 270;500 270;500 270"/><g transform="scale(1.4)">
      <rect x="-9" y="-30" width="18" height="22" rx="5" fill="#3D87E8"/><circle cx="0" cy="-36" r="8" fill="#f2c29b"/><path d="M-5-8L-7 4M5-8L7 4" stroke="#24345c" stroke-width="5" stroke-linecap="round"/></g></g>
    <rect x="478" y="6" width="44" height="18" rx="6" fill="#11131c"/><circle cx="500" cy="15" r="6" fill="#4DA3FF"/>
    <rect x="490" y="300" width="20" height="30" fill="#11131c"/><rect x="430" y="326" width="140" height="10" rx="4" fill="#11131c"/>
    <g><animateTransform attributeName="transform" type="translate" ${D} ${kt} values="500 498;500 498;330 498;330 498;500 498;500 498;670 498;670 498;500 498;500 498"/><g transform="scale(.68)">
      <path d="${N}" stroke="#24345c" stroke-width="26" stroke-linecap="round"><animate attributeName="d" ${D} ${legKt} values="${legs}"/></path>
      <rect x="-46" y="-216" width="92" height="128" rx="14" fill="#2e8b57"/>
      <path d="M-44-196L-80-112M44-196L80-112" stroke="#f2c29b" stroke-width="22" stroke-linecap="round"/>
      <circle cx="0" cy="-252" r="46" fill="#3b2416"/>
    </g></g>
    <g font-family="Kanit" font-weight="800" font-size="42" text-anchor="middle">
      <text x="130" y="170" fill="#FFD23F" opacity="0">← ก้าวซ้าย<animate attributeName="opacity" ${D} keyTimes="0;.1;.4;1" values="0;1;0;0" calcMode="discrete"/></text>
      <text x="870" y="170" fill="#FFD23F" opacity="0">ก้าวขวา →<animate attributeName="opacity" ${D} keyTimes="0;.52;.8;1" values="0;1;0;0" calcMode="discrete"/></text>
    </g>`
  return (
    <div className="fixed inset-0 z-20 flex flex-col items-center justify-center px-4 text-white" style={{ background: 'radial-gradient(ellipse at 50% 0%, #2a3566 0%, #141a2e 70%)' }}>
      <div className="w-full max-w-[1100px] rounded-[24px] overflow-hidden" style={{ background: '#2a2f45', aspectRatio: '2 / 1', maxHeight: '52vh' }}>
        <svg viewBox="0 0 1000 500" preserveAspectRatio="xMidYMid meet" className="w-full h-full" aria-hidden="true" dangerouslySetInnerHTML={{ __html: svg }} />
      </div>
      <div className="mt-5 text-center font-extrabold leading-tight" style={{ fontSize: 'clamp(32px,5.6vw,64px)' }}>
        ยืนหน้าจอ แล้วก้าวไป<span className="text-[#FFD23F]">ซ้าย-ขวา</span><br />ตัววิ่งในเกมจะเปลี่ยนเลนตาม
        <div className="font-semibold text-[#C9CDD3] mt-1" style={{ fontSize: '.5em' }}>หลบกรวย · เก็บเหรียญ · ยืนตรงกลาง = เลนกลาง</div>
      </div>
      <div className="flex flex-wrap justify-center gap-3 mt-6">
        <button type="button" onClick={onNext} className="min-h-[60px] px-9 rounded-full bg-[#E0262B] text-[22px] font-bold" style={{ boxShadow: '0 4px 0 #8e1216' }}>เปิดกล้อง เริ่มเล่น →</button>
        <button type="button" onClick={onSkip} className="min-h-[60px] px-7 rounded-full bg-white/15 text-[18px] font-semibold">เคยเล่นแล้ว เริ่มเกมเลย</button>
      </div>
    </div>
  )
}
