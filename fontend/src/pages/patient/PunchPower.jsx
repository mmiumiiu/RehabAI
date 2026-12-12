import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import PadLink from '../../components/PadLink.jsx'
import { useAuth } from '../../context/AuthContext.jsx'
import { DEMO_PATIENT_ID } from '../../lib/mockData.js'
import { punchResults, sessionHistory } from '../../lib/services.js'
import { fmtClock, punchSfx, unlockAudio } from '../../lib/gameShared.js'
import { onPadHit, onPadPunch, sendPad, usePunchPad, voiceDb } from '../../lib/punchPad.js'
import {
  ArenaBackdrop, FontLink, Glove, HudBox, PUNCH_CSS, PUNCH_FONT, PUNCH_NUM,
} from '../../components/PunchScene.jsx'

// "วัดระดับความแรง" — punch the pad once, the game reads the force and shows the
// number (N). The whole pad is the target (no zones). Punches come only
// from the ESP32 pad over Bluetooth. It has one force sensor, so the game can't
// tell which hand was used.

const TOTAL = 10       // punches per session
const SHOW_MS = 2600   // how long each result stays before the next punch
const MAX_N = 100        // full force meter; calibrated punches so far reach about 60 N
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

export default function PunchPower() {
  const navigate = useNavigate()
  const autostart = useLocation().state?.autostart // came from the how-to countdown
  const { user } = useAuth()
  const { link, status } = usePunchPad()
  const connected = link === 'connected'
  const [phase, setPhase] = useState('ready') // ready | wait | show
  const [last, setLast] = useState(null) // { id, force }
  const [wobble, setWobble] = useState(0) // pad clock of the last contact
  // the pad can't tell which hand punched, so the on-screen gloves take turns
  const [jab, setJab] = useState({ hand: 'R', n: 0 })
  const [count, setCount] = useState(0)
  const punches = useRef([])
  const startedAt = useRef(0)
  const finished = useRef(false)
  const calibrated = useRef(true)
  if (status) calibrated.current = status.cal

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
        points: Math.max(...list.map((p) => p.force)),
      })
      punchResults.add(DEMO_PATIENT_ID, {
        game: 'power', seconds: (Date.now() - startedAt.current) / 1000, calibrated: calibrated.current,
        punches: list.map((p) => ({ force: p.force, hand: null, offBeat: false, db: p.db })),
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

  const punch = useCallback((force, db) => {
    if (phase === 'show') return // still showing the last result
    if (phase === 'ready') startedAt.current = Date.now()
    const p = { id: Date.now() + Math.random(), force, db }
    punches.current.push(p)
    setLast(p)
    setCount(punches.current.length)
    setPhase('show')
  }, [phase])

  // straight from the how-to countdown: skip the start card once the pad is connected
  useEffect(() => {
    if (autostart && connected && phase === 'ready') { setPhase('wait'); startedAt.current = Date.now() }
  }, [autostart, connected]) // eslint-disable-line react-hooks/exhaustive-deps

  // the pad only measures between START and STOP
  useEffect(() => {
    if (!connected) return
    sendPad('START')
    return () => { sendPad('STOP') }
  }, [connected])

  // the pad on screen moves on contact; the force arrives once the punch ends
  useEffect(() => onPadHit((p) => {
    if (phase === 'show') return
    setWobble(p.t)
    setJab((j) => ({ hand: j.hand === 'L' ? 'R' : 'L', n: j.n + 1 }))
    punchSfx('punch')
  }), [phase])
  // voice: loudest dB the pad's mic heard around this punch (just recorded, not shown)
  useEffect(() => onPadPunch((p) => punch(Math.round(p.peakN), voiceDb(p))), [punch])

  // beep each time the pad is ready for another punch
  useEffect(() => { if (phase === 'wait') punchSfx('ready') }, [phase])

  const list = punches.current
  const best = list.length ? Math.max(...list.map((p) => p.force)) : null
  const avg = list.length ? Math.round(list.reduce((a, p) => a + p.force, 0) / list.length) : null
  const meter = last && phase === 'show' ? Math.min(100, (last.force / MAX_N) * 100) : 0

  return (
    <div className="fixed inset-0 overflow-hidden select-none text-[#F3F1EC]" style={{ fontFamily: PUNCH_FONT, background: 'radial-gradient(ellipse at 50% 28%, #3A2630 0%, #1A1520 45%, #0B0A0F 100%)' }}>
      <FontLink />
      <style>{PUNCH_CSS + '@keyframes pp-pop{0%{opacity:0;transform:translateX(-50%) scale(.4)}35%{opacity:1;transform:translateX(-50%) scale(1.12)}100%{opacity:1;transform:translateX(-50%) scale(1)}}'}</style>
      <ArenaBackdrop />
      <TargetPad wobbleKey={wobble} glow={phase === 'wait'} />

      {/* result of the punch: the number only */}
      {last && phase === 'show' && (
        <div key={last.id} className="absolute left-1/2 -translate-x-1/2 z-10 flex flex-col items-center pointer-events-none px-12 py-6 rounded-[28px]" style={{ top: '22vh', background: '#0F0E14', border: '3px solid #FFD23F', boxShadow: '0 0 50px #FFD23F66', animation: 'pp-pop .5s ease-out forwards' }}>
          <div className="flex items-baseline gap-3">
            <span className="text-[16vh] font-extrabold leading-none" style={{ ...PUNCH_NUM, color: '#FFD23F', textShadow: '0 6px 0 rgba(0,0,0,.45)' }}>{last.force}</span>
            <span className="text-[6vh] font-extrabold text-[#F3F1EC]" style={PUNCH_NUM}>N</span>
          </div>
        </div>
      )}

      {/* gloves */}
      {['L', 'R'].map((h) => (
        <div key={`${h}-${jab.hand === h ? jab.n : 0}`} className="absolute z-[5]" style={{
          top: '60vh', height: '46vh', aspectRatio: '340 / 420',
          left: h === 'L' ? 'calc(50% - 51vh)' : 'calc(50% + 14vh)',
          transformOrigin: '50% 80%',
          animation: jab.n && jab.hand === h ? `pp-jab${h} .45s ease-out` : 'pp-idle 1.6s ease-in-out infinite',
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
          <div className="text-[14px] text-[#B9B3C2]">แรงสูงสุด</div>
          <div className="text-[40px] font-bold leading-none" style={PUNCH_NUM}>{best != null ? <>{best} <span className="text-[20px]">N</span></> : '–'}</div>
          <div className="text-[15px] text-[#B9B3C2]" style={PUNCH_NUM}>เฉลี่ย {avg != null ? `${avg} N` : '–'}</div>
        </HudBox>
      </div>

      {/* force meter */}
      <div className="absolute left-6 z-20" style={{ top: '22vh' }}>
        <div className="flex flex-col items-center gap-2" style={{ height: '36vh', width: 48 }}>
          <div className="text-[13px] text-[#B9B3C2]">แรง</div>
          <div className="flex-1 w-[30px] rounded-[15px] bg-[#2A2530] border-2 border-[#3A3442] flex flex-col justify-end overflow-hidden">
            <div className="rounded-[13px] transition-all duration-500" style={{ height: `${meter}%`, background: 'linear-gradient(0deg, #FFD23F, #FF4B3E)' }} />
          </div>
          <div className="text-[13px] text-[#B9B3C2]" style={PUNCH_NUM}>{MAX_N}</div>
        </div>
      </div>

      {/* bottom bar: pad controls */}
      <HudBox className="absolute left-1/2 -translate-x-1/2 bottom-5 z-20 flex flex-wrap items-center justify-center gap-3 px-4 py-2.5">
        <span className="text-[15px] text-[#B9B3C2]">{phase === 'show' ? 'รอสักครู่ แล้วต่อยครั้งต่อไป' : connected ? 'ต่อยเป้าได้เลย' : 'เชื่อมต่อเป้าก่อนเริ่มเล่น'}</span>
        {connected && <button type="button" onClick={() => sendPad('TARE')} className="min-h-[48px] px-5 rounded-[12px] border-2 border-[#F3F1EC] text-[16px] font-bold">ตั้งศูนย์</button>}
        <PadLink measuring />
        <button type="button" onClick={finish} className="min-h-[48px] px-5 rounded-[12px] border-2 border-[#F3F1EC] text-[16px] font-bold">จบเกม</button>
      </HudBox>

      {phase === 'ready' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/55 p-4">
          <div className="rounded-[28px] p-8 md:p-10 max-w-[560px] w-full text-center" style={{ background: '#17191E', border: '1px solid #3A3442' }}>
            <div className="text-[36px] font-extrabold mb-2">วัดระดับความแรง</div>
            <div className="text-[20px] text-[#C9CDD3] mb-6 leading-relaxed">ต่อยเป้าทีละ 1 ครั้ง ตรงไหนของเป้าก็ได้<br />จอจะบอกค่าแรงที่วัดได้ทันที · ทั้งหมด {TOTAL} ครั้ง</div>
            <button type="button" disabled={!connected} onClick={() => { unlockAudio(); setPhase('wait'); startedAt.current = Date.now() }} className="min-h-[64px] px-12 rounded-[18px] bg-[#FF4B3E] text-white text-[26px] font-extrabold disabled:opacity-40">เริ่ม</button>
            <div className="mt-4 text-[15px] text-[#9AA0A8]">{connected ? 'หรือต่อยเป้า 1 ครั้งเพื่อเริ่ม' : 'เชื่อมต่อเป้าก่อนเริ่มเล่น'}</div>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-3"><PadLink measuring /></div>
            <button type="button" onClick={() => navigate('/games/punch')} className="mt-5 text-[16px] text-[#C9CDD3] underline">กลับ</button>
          </div>
        </div>
      )}
    </div>
  )
}
