import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext.jsx'
import { sessionHistory } from '../../lib/services.js'
import { fmtClock } from '../../lib/gameShared.js'
import {
  ArenaBackdrop, FontLink, Glove, HudBox, PUNCH_CSS, PUNCH_FONT, PUNCH_NUM,
  HAND_LABEL, handFromKey, simulatedForce,
} from '../../components/PunchScene.jsx'

// "วัดระดับความแรง" — first-person view: gloves in front, target pad in the ring.
// Until the pad/gloves are connected, punches come from the on-screen buttons
// or the keyboard (F = left, J = right) with a simulated force.

const ROUNDS = 3
const ROUND_SEC = 60
const REST_SEC = 10
const MAX_N = 1200
const ZONES = [
  { name: 'หัว', top: '27.8%', size: '38%' },
  { name: 'ลำตัว', top: '50%', size: '47%' },
  { name: 'ท้อง', top: '71%', size: '38%' },
]
const TYPES = { L: ['Jab', 'Hook'], R: ['Cross', 'Uppercut'] }

function TargetDummy({ zone, wobbleKey }) {
  const z = ZONES[zone]
  return (
    <div className="absolute left-1/2 -translate-x-1/2" style={{ top: '16vh', height: '50vh', aspectRatio: '240 / 450' }}>
      <div key={wobbleKey} className="w-full h-full relative" style={{ transformOrigin: '50% 100%', animation: wobbleKey ? 'pp-wobble .7s ease-out' : 'none' }}>
        <svg viewBox="0 0 240 450" width="100%" height="100%" role="img" aria-label="เป้าซ้อมแบบตั้งพื้น มี 3 โซน หัว ลำตัว ท้อง">
          <rect x="95" y="380" width="50" height="40" fill="#555A64" />
          <ellipse cx="120" cy="430" rx="95" ry="18" fill="#3A3E46" />
          <rect x="30" y="10" width="180" height="380" rx="90" fill="#E9E2D3" stroke="#C9BFA9" strokeWidth="6" />
          <rect x="62" y="44" width="116" height="34" rx="17" fill="#1B1D22" />
          <rect x="80" y="54" width="22" height="14" rx="7" fill="#7CF5C0" />
          <rect x="138" y="54" width="22" height="14" rx="7" fill="#7CF5C0" />
          <circle cx="120" cy="125" r="34" fill="none" stroke="#B9AF98" strokeWidth="5" />
          <circle cx="120" cy="225" r="44" fill="none" stroke="#B9AF98" strokeWidth="5" />
          <circle cx="120" cy="320" r="34" fill="none" stroke="#B9AF98" strokeWidth="5" />
        </svg>
        <div className="absolute left-1/2 rounded-full box-border" style={{
          top: z.top, width: z.size, aspectRatio: '1', transform: 'translate(-50%, -50%)',
          border: '8px solid #FF4B3E', boxShadow: '0 0 36px #FF4B3E', animation: 'pp-pulse 1.2s infinite',
        }} />
      </div>
    </div>
  )
}

export default function PunchPower() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const [phase, setPhase] = useState('ready') // ready | play | rest
  const [round, setRound] = useState(1)
  const [timeLeft, setTimeLeft] = useState(ROUND_SEC)
  const [zone, setZone] = useState(1)
  const [last, setLast] = useState(null) // { id, hand, force, type }
  const [score, setScore] = useState(0)
  const [combo, setCombo] = useState(0)
  const [stamina, setStamina] = useState(100)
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
        type: 'big', game: 'punch-power', score: avg, reps: list.length, goal: null,
        duration: fmtClock((Date.now() - startedAt.current) / 1000), points: score,
      })
    }
    navigate('/games/punch/done?game=power', { replace: true, state: { punches: list.length, avg, best: Math.max(0, ...forces) } })
  }, [navigate, score])

  // round / rest clock
  useEffect(() => {
    if (phase === 'ready') return
    const id = setInterval(() => setTimeLeft((t) => t - 1), 1000)
    return () => clearInterval(id)
  }, [phase])

  useEffect(() => {
    if (timeLeft > 0) return
    if (phase === 'play') {
      if (round >= ROUNDS) finish()
      else { setPhase('rest'); setTimeLeft(REST_SEC) }
    } else if (phase === 'rest') {
      setRound((r) => r + 1); setPhase('play'); setTimeLeft(ROUND_SEC)
    }
  }, [timeLeft, phase, round, finish])

  const punch = useCallback((hand) => {
    if (phase === 'rest') return
    if (phase === 'ready') { setPhase('play'); startedAt.current = Date.now() }
    const force = simulatedForce()
    const onTarget = Math.random() < 0.8 // stand-in for the pad's zone sensor
    const type = TYPES[hand][Math.floor(Math.random() * 2)]
    const p = { id: Date.now() + Math.random(), hand, force, type, zone: ZONES[zone].name }
    punches.current.push(p)
    setLast(p)
    setCombo((c) => (onTarget ? c + 1 : 0))
    setScore((s) => s + Math.round(force * 1.5 * (onTarget ? 1 + Math.min(combo, 5) * 0.1 : 0.5)))
    setStamina((s) => Math.max(10, s - 1))
    setZone(Math.floor(Math.random() * 3))
  }, [phase, zone, combo])

  useEffect(() => {
    const onKey = (e) => { const h = handFromKey(e); if (h) { e.preventDefault(); punch(h) } }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [punch])

  const gloveAnim = (hand) => (last?.hand === hand ? `${hand === 'R' ? 'pp-jabR' : 'pp-jabL'} .45s cubic-bezier(.2,.8,.3,1)` : 'pp-idle 1.6s ease-in-out infinite')
  const meter = last ? Math.min(100, (last.force / MAX_N) * 100) : 0

  return (
    <div className="fixed inset-0 overflow-hidden select-none text-[#F3F1EC]" style={{ fontFamily: PUNCH_FONT, background: 'radial-gradient(ellipse at 50% 28%, #3A2630 0%, #1A1520 45%, #0B0A0F 100%)' }}>
      <FontLink />
      <style>{PUNCH_CSS}</style>
      <ArenaBackdrop />
      <TargetDummy zone={zone} wobbleKey={last?.id || 0} />

      {last && (
        <div key={last.id} className="absolute left-1/2 pointer-events-none z-10" style={{ top: '40vh', width: '34vh', height: '23vh', animation: 'pp-hit .9s ease-out forwards' }}>
          <svg viewBox="0 0 320 220" className="absolute inset-0 w-full h-full" aria-hidden="true">
            <polygon points="160,0 190,70 270,30 220,95 320,110 220,130 270,195 185,150 160,220 135,150 50,195 100,130 0,110 100,95 50,30 130,70" fill="#FFD23F" />
            <polygon points="160,40 180,85 230,65 200,105 255,112 200,122 228,160 178,138 160,180 142,138 92,160 120,122 65,112 120,105 90,65 140,85" fill="#FF7A2E" />
          </svg>
          <div className="absolute inset-0 flex items-center justify-center text-[6vh] font-bold" style={{ ...PUNCH_NUM, textShadow: '0 4px 0 #8A1D14' }}>{last.force} N</div>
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
          <div className="flex flex-col gap-1.5">
            <div className="text-[18px] font-medium">{user?.name || 'ผู้เล่น'}</div>
            <div className="w-[180px] h-3 rounded-full bg-[#2A2530]"><div className="h-3 rounded-full bg-[#7CF5C0]" style={{ width: `${stamina}%` }} /></div>
            <div className="text-[12px] text-[#B9B3C2]">พลังกาย</div>
          </div>
        </HudBox>
        <div className="flex-1 flex flex-col items-center gap-2">
          <HudBox className="flex items-center gap-3.5 px-6 py-2">
            <span className="text-[16px] text-[#B9B3C2]">{phase === 'rest' ? 'พักก่อนยกต่อไป' : `ยก ${round}/${ROUNDS}`}</span>
            <span className="text-[44px] font-bold leading-none" style={PUNCH_NUM}>{fmtClock(Math.max(0, timeLeft)).slice(1)}</span>
          </HudBox>
          {phase !== 'rest' && (
            <div className="px-7 py-2.5 rounded-full bg-[#FF4B3E] text-white text-[24px] font-extrabold shadow-[0_6px_24px_rgba(0,0,0,.4)]">ต่อยโซน{ZONES[zone].name}!</div>
          )}
        </div>
        <HudBox className="flex flex-col items-end gap-1 px-5 py-3">
          <div className="text-[14px] text-[#B9B3C2]">คะแนน</div>
          <div className="text-[40px] font-bold leading-none" style={PUNCH_NUM}>{score.toLocaleString('en-US')}</div>
          <div className="text-[22px] font-bold text-[#FFD23F]" style={PUNCH_NUM}>COMBO ×{combo}</div>
        </HudBox>
      </div>

      {/* power meter */}
      <div className="absolute left-6 z-20 flex flex-col items-center gap-2" style={{ top: '24vh', height: '36vh', width: 64 }}>
        <div className="text-[13px] text-[#B9B3C2]">แรง</div>
        <div className="flex-1 w-[30px] rounded-[15px] bg-[#2A2530] border-2 border-[#3A3442] flex flex-col justify-end overflow-hidden">
          <div className="rounded-[13px] transition-all duration-300" style={{ height: `${meter}%`, background: 'linear-gradient(0deg, #FFD23F, #FF4B3E)' }} />
        </div>
        <div className="text-[13px] text-[#B9B3C2]" style={PUNCH_NUM}>{MAX_N}</div>
      </div>

      {/* bottom bar: stand-in controls until the gloves are connected */}
      <HudBox className="absolute left-1/2 -translate-x-1/2 bottom-5 z-20 flex flex-wrap items-center justify-center gap-3 px-4 py-2.5">
        <span className="text-[15px] text-[#B9B3C2]">
          {last ? <>หมัดล่าสุด: <b className="text-[#F3F1EC]" style={PUNCH_NUM}>{last.force} N</b> · {HAND_LABEL[last.hand]} · {last.type}</> : 'กด F / J หรือปุ่มด้านขวาแทนการต่อย'}
        </span>
        <button type="button" onClick={() => punch('L')} className="min-h-[48px] px-5 rounded-[12px] bg-[#FFB020] text-[#0D0E11] text-[16px] font-bold">ต่อยซ้าย</button>
        <button type="button" onClick={() => punch('R')} className="min-h-[48px] px-5 rounded-[12px] bg-[#FF4B3E] text-[#0D0E11] text-[16px] font-bold">ต่อยขวา</button>
        <button type="button" onClick={finish} className="min-h-[48px] px-5 rounded-[12px] border-2 border-[#F3F1EC] text-[16px] font-bold">จบเกม</button>
      </HudBox>

      {phase === 'ready' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/55 p-4">
          <div className="rounded-[28px] p-8 md:p-10 max-w-[560px] w-full text-center" style={{ background: '#17191E', border: '1px solid #3A3442' }}>
            <div className="text-[36px] font-extrabold mb-2">วัดระดับความแรง</div>
            <div className="text-[20px] text-[#C9CDD3] mb-6 leading-relaxed">ต่อยให้ตรงโซนที่มีไฟกระพริบ<br />{ROUNDS} ยก ยกละ {ROUND_SEC / 60} นาที พักระหว่างยก</div>
            <button type="button" onClick={() => { setPhase('play'); startedAt.current = Date.now() }} className="min-h-[64px] px-12 rounded-[18px] bg-[#FF4B3E] text-white text-[26px] font-extrabold">เริ่ม</button>
            <div className="mt-4 text-[15px] text-[#9AA0A8]">หรือต่อยเป้า 1 ครั้งเพื่อเริ่ม</div>
            <button type="button" onClick={() => navigate('/games/punch')} className="mt-5 text-[16px] text-[#C9CDD3] underline">กลับ</button>
          </div>
        </div>
      )}
      {phase === 'rest' && (
        <div className="absolute inset-x-0 top-[34vh] z-30 flex justify-center pointer-events-none">
          <div className="px-10 py-6 rounded-[24px] text-center" style={{ background: 'rgba(11,10,15,.85)', border: '1px solid #3A3442' }}>
            <div className="text-[34px] font-extrabold">พักหายใจ</div>
            <div className="text-[20px] text-[#C9CDD3]">ยกต่อไปเริ่มใน <b style={PUNCH_NUM}>{Math.max(0, timeLeft)}</b> วินาที</div>
          </div>
        </div>
      )}
    </div>
  )
}
