import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import PadLink from '../../components/PadLink.jsx'
import { connectPad, usePunchPad } from '../../lib/punchPad.js'
import { FontLink, PUNCH_FONT } from '../../components/PunchScene.jsx'
import { HOWTO_CSS, STEPS } from '../../lib/punch/howtoSteps.js'
import { getRhythmLevel, setRhythmLevel } from '../../lib/punch/levels.js'
import RhythmLevelPicker from '../../components/RhythmLevelPicker.jsx'

// "วิธีเล่น" shown before each boxing game. First the pad must be connected; then
// one big animated step per screen,
// each held HOLD seconds, then a 3-2-1 countdown with beeps and straight into
// the game. Steps live in lib/punch/howtoSteps.js.
//   power:  gloves on → stand one arm's length away → beep, step in, punch
//   rhythm: gloves on → orange = left hand → blue = right hand

const HOLD = 20 // seconds per step
const TITLE = { power: 'วัดระดับความแรง', rhythm: 'ชกตามจังหวะ' }

const CSS = HOWTO_CSS + `
.ht-say{font-weight:800;line-height:1.2;text-wrap:balance}
.ht-say b.Y{color:#FFD23F}.ht-say b.L{color:#FFB020}.ht-say b.R{color:#4DA3FF}
.ht-say small{display:block;font-weight:600;font-size:.55em;color:#C9CDD3;margin-top:6px}
`

// one short tone; the context is opened by the patient's first tap so it may play
let ctx = null
function unlockAudio() {
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)()
    if (ctx.state === 'suspended') ctx.resume()
  } catch { /* no audio: the countdown still shows */ }
}
function beep(freq, len) {
  try {
    unlockAudio()
    const o = ctx.createOscillator(), g = ctx.createGain(), n = ctx.currentTime
    o.type = 'sine'; o.frequency.value = freq
    g.gain.setValueAtTime(0, n); g.gain.linearRampToValueAtTime(0.5, n + 0.02)
    g.gain.setValueAtTime(0.5, n + len - 0.05); g.gain.linearRampToValueAtTime(0, n + len)
    o.connect(g).connect(ctx.destination); o.start(n); o.stop(n + len)
  } catch { /* ignore */ }
}

export default function PunchHowTo({ game }) {
  const navigate = useNavigate()
  const steps = STEPS[game]
  const [i, setI] = useState(0)
  const [level, setLevelState] = useState(getRhythmLevel) // rhythm only: ช้า / ปานกลาง / เร็ว
  const setLevel = (v) => { setLevelState(v); setRhythmLevel(v) }
  const [left, setLeft] = useState(HOLD) // seconds left on this step
  const [paused, setPaused] = useState(false)
  const [count, setCount] = useState(null) // 3 | 2 | 1 | 'go' | null
  const { link, error } = usePunchPad()
  const [started, setStarted] = useState(link === 'connected') // the steps start once the pad is connected
  useEffect(() => { if (link === 'connected') setStarted(true) }, [link])
  const last = i === steps.length - 1

  const countdown = useCallback(() => setCount((c) => c ?? 3), [])
  const go = (n) => { setI(n); setLeft(HOLD) } // change step and restart its timer together

  useEffect(() => {
    window.addEventListener('pointerdown', unlockAudio)
    window.addEventListener('keydown', unlockAudio)
    return () => { window.removeEventListener('pointerdown', unlockAudio); window.removeEventListener('keydown', unlockAudio) }
  }, [])

  // each step stays HOLD seconds, then the next one; after the last, the countdown
  useEffect(() => {
    if (!started || paused || count !== null) return
    const id = setInterval(() => setLeft((s) => s - 1), 1000)
    return () => clearInterval(id)
  }, [started, paused, count, i])
  useEffect(() => {
    if (left > 0) return
    if (last) countdown()
    else go(i + 1)
  }, [left]) // eslint-disable-line react-hooks/exhaustive-deps

  // 3 · 2 · 1 with a beep each, then "เริ่ม!" and into the game
  useEffect(() => {
    if (count === null) return
    if (count === 'go') {
      beep(1320, 0.6)
      const id = setTimeout(() => navigate(`/games/punch/${game}`, { replace: true, state: { autostart: true, level } }), 900)
      return () => clearTimeout(id)
    }
    beep(880, 0.25)
    const id = setTimeout(() => setCount(count === 1 ? 'go' : count - 1), 1000)
    return () => clearTimeout(id)
  }, [count, game, navigate, level])

  const step = steps[i]
  if (!started) return (
    <div className="min-h-screen flex flex-col items-center justify-center px-4 text-center text-[#F3F1EC]" style={{ fontFamily: PUNCH_FONT, background: 'radial-gradient(ellipse at 50% 0%, #2a3566 0%, #141a2e 70%)' }}>
      <FontLink />
      <div className="text-[24px] md:text-[30px] font-bold text-[#C9CDD3]">{TITLE[game]}</div>
      <div className="mt-2 font-extrabold leading-tight" style={{ fontSize: 'clamp(36px,6vw,68px)' }}>ขั้นแรก <span className="text-[#FFD23F]">เชื่อมต่อเป้าชก</span></div>
      <div className="mt-3 text-[20px] md:text-[26px] text-[#C9CDD3] leading-relaxed">เปิดสวิตช์เป้า แล้วกดปุ่มด้านล่าง<br />เลือกชื่อเป้าในหน้าต่างที่ขึ้นมา</div>
      <svg viewBox="0 0 200 120" className="w-[min(70vw,360px)] mt-6" aria-hidden="true">
        <rect x="20" y="20" width="60" height="80" rx="18" fill="#4a5ca8" /><circle cx="50" cy="60" r="12" fill="#7CF5C0" />
        <path d="M100 40q14 20 0 40M115 30q22 30 0 60" stroke="#7CF5C0" strokeWidth="6" fill="none" strokeLinecap="round" />
        <rect x="140" y="30" width="44" height="64" rx="8" fill="#F3F1EC" /><rect x="146" y="38" width="32" height="44" rx="3" fill="#232d5e" />
      </svg>
      {game === 'rhythm' && (
        <div className="mt-6">
          <div className="text-[20px] md:text-[24px] text-[#C9CDD3] mb-3">เลือกความเร็ว</div>
          <RhythmLevelPicker value={level} onChange={setLevel} />
        </div>
      )}
      <button type="button" disabled={link === 'connecting'} onClick={connectPad} className="mt-6 min-h-[72px] px-12 rounded-full bg-[#7CF5C0] text-[#0D0E11] text-[28px] font-extrabold disabled:opacity-50" style={{ boxShadow: '0 5px 0 #3aa77d' }}>
        {link === 'connecting' ? 'กำลังเชื่อมต่อ…' : 'เชื่อมต่อเป้า'}
      </button>
      {error && <div role="status" className="mt-4 text-[18px] text-[#FFD23F] max-w-[640px]">{error}</div>}
      <div className="mt-3 text-[16px] text-[#9AA0A8]">ใช้ Chrome หรือ Edge และเปิดบลูทูธไว้ · เชื่อมต่อแล้วจะเริ่มอธิบายวิธีเล่นเอง</div>
      <button type="button" onClick={() => navigate('/games/punch')} className="mt-6 min-h-[48px] px-6 text-[18px] text-[#C9CDD3] underline">‹ กลับ</button>
    </div>
  )
  return (
    <div className="min-h-screen flex flex-col items-center px-4 md:px-10 py-5 text-[#F3F1EC]" style={{ fontFamily: PUNCH_FONT, background: 'radial-gradient(ellipse at 50% 0%, #2a3566 0%, #141a2e 70%)' }}>
      <FontLink />
      <style>{CSS}</style>

      <div className="w-full max-w-[1100px] flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => navigate('/games/punch')} className="min-h-[48px] px-5 rounded-[14px] border border-[#3A3F48] text-[18px]">‹ กลับ</button>
        <div className="text-[24px] md:text-[28px] font-extrabold">วิธีเล่น · {TITLE[game]}</div>
        {game === 'rhythm' && <RhythmLevelPicker value={level} onChange={setLevel} />}
        <div className="flex-1" />
        <PadLink />
      </div>

      <div className="mt-3 text-[26px] md:text-[34px] font-extrabold text-[#FFD23F]">ข้อ {i + 1} จาก {steps.length}</div>
      <div className="w-full max-w-[1100px] mt-2 rounded-[24px] overflow-hidden" style={{ background: 'linear-gradient(#1b2247,#232d5e)', aspectRatio: '16 / 8', maxHeight: '50vh' }}>
        <svg key={`${game}-${i}`} viewBox="0 0 1000 500" preserveAspectRatio="xMidYMid meet" className="w-full h-full" aria-hidden="true" dangerouslySetInnerHTML={{ __html: step.svg() }} />
      </div>
      <div className="ht-say mt-4 text-center text-[36px] md:text-[64px]" dangerouslySetInnerHTML={{ __html: step.say }} />

      <div className="flex gap-2 mt-3">
        {steps.map((_, k) => <span key={k} className="w-4 h-4 rounded-full" style={{ background: k === i ? '#FFD23F' : '#ffffff30' }} />)}
      </div>
      <div className="w-full max-w-[1100px] h-[14px] rounded-full bg-white/10 mt-4 overflow-hidden">
        <div className="h-full rounded-full bg-[#FFD23F]" style={{ width: `${((HOLD - left) / HOLD) * 100}%`, transition: 'width 1s linear' }} />
      </div>
      <div className="w-full max-w-[1100px] flex flex-wrap items-center justify-between gap-3 mt-4 mb-6">
        <button type="button" disabled={i === 0} onClick={() => go(i - 1)} className="min-h-[56px] px-7 rounded-full bg-white/10 text-[20px] font-semibold disabled:opacity-40">← ย้อนกลับ</button>
        <span className="text-[20px] md:text-[24px] text-[#C9CDD3]">{last ? `เริ่มเกมใน ${Math.max(0, left)} วินาที` : `ข้อถัดไปใน ${Math.max(0, left)} วินาที`}</span>
        <button type="button" onClick={() => setPaused((p) => !p)} className="min-h-[56px] px-7 rounded-full bg-white/10 text-[20px] font-semibold">{paused ? 'เล่นต่อ' : 'หยุดชั่วคราว'}</button>
        <button type="button" onClick={() => (last ? countdown() : go(i + 1))} className="min-h-[56px] px-7 rounded-full bg-[#E0262B] text-white text-[20px] font-semibold" style={{ boxShadow: '0 4px 0 #8e1216' }}>{last ? 'เริ่มเล่น ✓' : 'ข้อถัดไป →'}</button>
      </div>
      <button type="button" onClick={countdown} className="text-[17px] text-[#C9CDD3] underline mb-4">เคยเล่นแล้ว ข้ามวิธีเล่น</button>

      {count !== null && (
        <div className="fixed inset-0 z-50 grid place-items-center text-center" style={{ background: 'rgba(11,15,34,.95)' }}>
          <div>
            {count !== 'go' && <div className="text-[30px] md:text-[48px] font-semibold">เตรียมตัว…</div>}
            <div key={count} className="font-extrabold leading-none text-[#FFD23F]" style={{ fontSize: count === 'go' ? 'min(24vh,22vw)' : 'min(46vh,60vw)', animation: 'cdpop .9s ease-out', textShadow: '0 10px 0 rgba(0,0,0,.45)' }}>
              {count === 'go' ? 'เริ่ม!' : count}
            </div>
            {count !== 'go' && <div className="text-[26px] md:text-[40px] font-semibold">ได้ยินเสียง “ตื้ด” แล้วเตรียมต่อย</div>}
          </div>
        </div>
      )}
    </div>
  )
}
