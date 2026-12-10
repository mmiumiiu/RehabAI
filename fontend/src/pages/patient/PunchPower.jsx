import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext.jsx'
import { sessionHistory } from '../../lib/services.js'
import { fmtClock } from '../../lib/gameShared.js'
import {
  ArenaBackdrop, FontLink, Glove, HudBox, PUNCH_CSS, PUNCH_FONT, PUNCH_NUM,
  HAND_LABEL, handFromKey, simulatedForce,
} from '../../components/PunchScene.jsx'

// "วัดระดับความแรง" — punch the pad once, the game reads the force and shows the
// level. The whole pad is the target (no zones). Until the pad/gloves are
// connected, punches come from the on-screen buttons or the keyboard
// (F = left, J = right) with a simulated force.

const TOTAL = 10       // punches per session
const SHOW_MS = 2600   // how long each result stays before the next punch
const MAX_N = 1000
// force (N) → level; the same table goes to the hardware team
export const LEVELS = [
  { min: 0, name: 'เบา', color: '#9AA0A8' },
  { min: 300, name: 'พอใช้', color: '#7CF5C0' },
  { min: 450, name: 'ดี', color: '#56B4E9' },
  { min: 600, name: 'แรงมาก', color: '#FFD23F' },
  { min: 750, name: 'สุดยอด', color: '#FF7A2E' },
]
export const levelOf = (n) => LEVELS.reduce((lv, l, i) => (n >= l.min ? i : lv), 0)

function TargetPad({ wobbleKey, glow }) {
  return (
    <div className="absolute left-1/2 -translate-x-1/2" style={{ top: '16vh', height: '50vh', aspectRatio: '240 / 450' }}>
      <div key={wobbleKey} className="w-full h-full relative" style={{ transformOrigin: '50% 100%', animation: wobbleKey ? 'pp-wobble .7s ease-out' : 'none' }}>
        <svg viewBox="0 0 240 450" width="100%" height="100%" role="img" aria-label="เป้าซ้อมแบบตั้งพื้น ต่อยตรงไหนของเป้าก็ได้">
          <rect x="95" y="380" width="50" height="40" fill="#555A64" />
          <ellipse cx="120" cy="430" rx="95" ry="18" fill="#3A3E46" />
          <rect x="30" y="10" width="180" height="380" rx="90" fill="#E9E2D3" stroke="#C9BFA9" strokeWidth="6" />
          <rect x="62" y="44" width="116" height="34" rx="17" fill="#1B1D22" />
          <rect x="80" y="54" width="22" height="14" rx="7" fill="#7CF5C0" />
          <rect x="138" y="54" width="22" height="14" rx="7" fill="#7CF5C0" />
        </svg>
        {glow && (
          <div className="absolute box-border pointer-events-none" style={{
            left: '12.5%', top: '2.2%', width: '75%', height: '84.4%', borderRadius: '999px',
            border: '8px solid #FFD23F', boxShadow: '0 0 40px #FFD23F', animation: 'pp-pulse 1.2s infinite',
          }} />
        )}
      </div>
    </div>
  )
}

function LevelLadder({ level }) {
  return (
    <div className="flex flex-col-reverse gap-1.5 w-[190px] p-3 rounded-[16px]" style={{ background: 'rgba(11,10,15,.82)', border: '1px solid #3A3442' }}>
      {LEVELS.map((l, i) => (
        <div key={l.name} className="flex items-center gap-2">
          <div className="h-7 w-[70px] shrink-0 rounded-[8px] transition-all duration-300" style={{
            background: level != null && i <= level ? l.color : '#2A2530',
            boxShadow: level === i ? `0 0 18px ${l.color}` : 'none',
          }} />
          <span className="text-[16px] whitespace-nowrap" style={{ color: level === i ? '#F3F1EC' : '#7D7787', fontWeight: level === i ? 700 : 400 }}>{i + 1} {l.name}</span>
        </div>
      ))}
    </div>
  )
}

export default function PunchPower() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const [phase, setPhase] = useState('ready') // ready | wait | show
  const [last, setLast] = useState(null) // { id, hand, force, level }
  const [count, setCount] = useState(0)
  const punches = useRef([])
  const startedAt = useRef(0)
  const finished = useRef(false)

  const finish = useCallback(() => {
    if (finished.current) return
    finished.current = true
    const list = punches.current
    const forces = list.map((p) => p.force)
    const avg = forces.length ? Math.round(forces.reduce((a, b) => a + b, 0) / forces.length) : 0
    if (list.length) {
      sessionHistory.add({
        type: 'big', game: 'punch-power', score: avg, reps: list.length, goal: TOTAL,
        duration: fmtClock((Date.now() - startedAt.current) / 1000),
        points: Math.max(...list.map((p) => p.level)) + 1,
      })
    }
    navigate('/games/punch/done?game=power', { replace: true, state: { punches: list.length, avg, best: Math.max(0, ...forces) } })
  }, [navigate])

  // after each result, wait SHOW_MS then accept the next punch (or finish)
  useEffect(() => {
    if (phase !== 'show') return
    const id = setTimeout(() => {
      if (punches.current.length >= TOTAL) finish()
      else setPhase('wait')
    }, SHOW_MS)
    return () => clearTimeout(id)
  }, [phase, finish])

  const punch = useCallback((hand) => {
    if (phase === 'show') return // still showing the last result
    if (phase === 'ready') startedAt.current = Date.now()
    const force = simulatedForce(150, 900)
    const p = { id: Date.now() + Math.random(), hand, force, level: levelOf(force) }
    punches.current.push(p)
    setLast(p)
    setCount(punches.current.length)
    setPhase('show')
  }, [phase])

  useEffect(() => {
    const onKey = (e) => { const h = handFromKey(e); if (h) { e.preventDefault(); punch(h) } }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [punch])

  const gloveAnim = (hand) => (last?.hand === hand && phase === 'show' ? `${hand === 'R' ? 'pp-jabR' : 'pp-jabL'} .45s cubic-bezier(.2,.8,.3,1)` : 'pp-idle 1.6s ease-in-out infinite')
  const list = punches.current
  const bestLevel = list.length ? Math.max(...list.map((p) => p.level)) : null
  const avg = list.length ? Math.round(list.reduce((a, p) => a + p.force, 0) / list.length) : null
  const meter = last && phase === 'show' ? Math.min(100, (last.force / MAX_N) * 100) : 0
  const lv = last ? LEVELS[last.level] : null

  return (
    <div className="fixed inset-0 overflow-hidden select-none text-[#F3F1EC]" style={{ fontFamily: PUNCH_FONT, background: 'radial-gradient(ellipse at 50% 28%, #3A2630 0%, #1A1520 45%, #0B0A0F 100%)' }}>
      <FontLink />
      <style>{PUNCH_CSS + '@keyframes pp-pop{0%{opacity:0;transform:translateX(-50%) scale(.4)}35%{opacity:1;transform:translateX(-50%) scale(1.12)}100%{opacity:1;transform:translateX(-50%) scale(1)}}'}</style>
      <ArenaBackdrop />
      <TargetPad wobbleKey={last?.id || 0} glow={phase === 'wait'} />

      {/* result of the punch */}
      {last && phase === 'show' && (
        <div key={last.id} className="absolute left-1/2 -translate-x-1/2 z-10 flex flex-col items-center pointer-events-none px-10 py-5 rounded-[28px]" style={{ top: '20vh', background: 'rgba(11,10,15,.88)', border: `3px solid ${lv.color}`, boxShadow: `0 0 50px ${lv.color}66`, animation: 'pp-pop .5s ease-out forwards' }}>
          <div className="text-[3.4vh] text-[#C9CDD3]">ระดับ</div>
          <div className="text-[16vh] font-extrabold leading-none" style={{ ...PUNCH_NUM, color: lv.color, textShadow: '0 6px 0 rgba(0,0,0,.45)' }}>{last.level + 1}</div>
          <div className="text-[5vh] font-extrabold" style={{ color: lv.color }}>{lv.name}!</div>
          <div className="mt-1 px-5 py-1.5 rounded-full bg-white/10 text-[3.2vh] font-bold" style={PUNCH_NUM}>{last.force} N · {HAND_LABEL[last.hand]}</div>
        </div>
      )}

      {/* gloves */}
      {['L', 'R'].map((h) => (
        <div key={`${h}-${h === last?.hand ? last.id : 'idle'}`} className="absolute z-[5]" style={{
          top: '60vh', height: '46vh', aspectRatio: '340 / 420',
          left: h === 'L' ? 'calc(50% - 51vh)' : 'calc(50% + 14vh)',
          transformOrigin: '50% 80%', animation: gloveAnim(h),
        }}>
          <Glove side={h} />
        </div>
      ))}

      {/* HUD top */}
      <div className="absolute top-4 left-4 right-4 flex items-start gap-4 z-20">
        <HudBox className="flex items-center gap-3 px-4 py-3">
          <div className="w-12 h-12 rounded-full bg-[#FF4B3E] text-[#0D0E11] flex items-center justify-center text-[22px] font-extrabold">{(user?.name || 'ผ')[0]}</div>
          <div className="text-[18px] font-medium">{user?.name || 'ผู้เล่น'}</div>
        </HudBox>
        <div className="flex-1 flex flex-col items-center gap-2">
          <HudBox className="flex items-center gap-3.5 px-6 py-2">
            <span className="text-[16px] text-[#B9B3C2]">ครั้งที่</span>
            <span className="text-[44px] font-bold leading-none" style={PUNCH_NUM}>{Math.min(count + (phase === 'wait' ? 1 : 0), TOTAL) || 1}/{TOTAL}</span>
          </HudBox>
          {phase === 'wait' && (
            <div className="px-7 py-2.5 rounded-full bg-[#FFD23F] text-[#0D0E11] text-[24px] font-extrabold shadow-[0_6px_24px_rgba(0,0,0,.4)]">ต่อยเป้าได้เลย!</div>
          )}
        </div>
        <HudBox className="flex flex-col items-end gap-1 px-5 py-3">
          <div className="text-[14px] text-[#B9B3C2]">ระดับสูงสุด</div>
          <div className="text-[40px] font-bold leading-none" style={{ ...PUNCH_NUM, color: bestLevel != null ? LEVELS[bestLevel].color : '#F3F1EC' }}>{bestLevel != null ? bestLevel + 1 : '–'}</div>
          <div className="text-[15px] text-[#B9B3C2]" style={PUNCH_NUM}>เฉลี่ย {avg != null ? `${avg} N` : '–'}</div>
        </HudBox>
      </div>

      {/* force meter + level ladder */}
      <div className="absolute left-6 z-20 flex items-end gap-4" style={{ top: '22vh' }}>
        <div className="flex flex-col items-center gap-2" style={{ height: '36vh', width: 48 }}>
          <div className="text-[13px] text-[#B9B3C2]">แรง</div>
          <div className="flex-1 w-[30px] rounded-[15px] bg-[#2A2530] border-2 border-[#3A3442] flex flex-col justify-end overflow-hidden">
            <div className="rounded-[13px] transition-all duration-500" style={{ height: `${meter}%`, background: 'linear-gradient(0deg, #FFD23F, #FF4B3E)' }} />
          </div>
          <div className="text-[13px] text-[#B9B3C2]" style={PUNCH_NUM}>{MAX_N}</div>
        </div>
        <LevelLadder level={phase === 'show' ? last?.level : null} />
      </div>

      {/* bottom bar: stand-in controls until the gloves are connected */}
      <HudBox className="absolute left-1/2 -translate-x-1/2 bottom-5 z-20 flex flex-wrap items-center justify-center gap-3 px-4 py-2.5">
        <span className="text-[15px] text-[#B9B3C2]">{phase === 'show' ? 'รอสักครู่ แล้วต่อยครั้งต่อไป' : 'กด F / J หรือปุ่มด้านขวาแทนการต่อย'}</span>
        <button type="button" disabled={phase === 'show'} onClick={() => punch('L')} className="min-h-[48px] px-5 rounded-[12px] bg-[#FFB020] text-[#0D0E11] text-[16px] font-bold disabled:opacity-40">ต่อยซ้าย</button>
        <button type="button" disabled={phase === 'show'} onClick={() => punch('R')} className="min-h-[48px] px-5 rounded-[12px] bg-[#FF4B3E] text-[#0D0E11] text-[16px] font-bold disabled:opacity-40">ต่อยขวา</button>
        <button type="button" onClick={finish} className="min-h-[48px] px-5 rounded-[12px] border-2 border-[#F3F1EC] text-[16px] font-bold">จบเกม</button>
      </HudBox>

      {phase === 'ready' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/55 p-4">
          <div className="rounded-[28px] p-8 md:p-10 max-w-[560px] w-full text-center" style={{ background: '#17191E', border: '1px solid #3A3442' }}>
            <div className="text-[36px] font-extrabold mb-2">วัดระดับความแรง</div>
            <div className="text-[20px] text-[#C9CDD3] mb-6 leading-relaxed">ต่อยเป้าทีละ 1 ครั้ง ตรงไหนของเป้าก็ได้<br />ระบบจะบอกระดับความแรงทันที · ทั้งหมด {TOTAL} ครั้ง</div>
            <button type="button" onClick={() => { setPhase('wait'); startedAt.current = Date.now() }} className="min-h-[64px] px-12 rounded-[18px] bg-[#FF4B3E] text-white text-[26px] font-extrabold">เริ่ม</button>
            <div className="mt-4 text-[15px] text-[#9AA0A8]">หรือต่อยเป้า 1 ครั้งเพื่อเริ่ม</div>
            <button type="button" onClick={() => navigate('/games/punch')} className="mt-5 text-[16px] text-[#C9CDD3] underline">กลับ</button>
          </div>
        </div>
      )}
    </div>
  )
}
