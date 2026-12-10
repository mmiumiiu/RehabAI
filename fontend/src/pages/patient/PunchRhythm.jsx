import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { sessionHistory } from '../../lib/services.js'
import { fmtClock } from '../../lib/gameShared.js'
import { onPadPunch, sendPad, usePunchPad } from '../../lib/punchPad.js'
import beatmap from '../../lib/punch/beatmap-112-easy.json'
import PadLink from '../../components/PadLink.jsx'
import {
  ArenaBackdrop, FontLink, Glove, HudBox, PUNCH_CSS, PUNCH_FONT, PUNCH_NUM,
  HAND_COLOR, HAND_LABEL, handFromKey, simulatedForce,
} from '../../components/PunchScene.jsx'

// "ชกตามจังหวะ" — rhythm game for older adults. Balls fly in on the beat of an
// original 112 BPM track; punch with the matching hand when a ball reaches its
// pad. Hands come in random order (see beatmap). No fail state: a late or early
// punch still counts, a missed ball just passes.
//
// With the ESP32 pad connected, each ball also lights the pad (CUE:L / CUE:R).
// The pad has one force sensor, so it can't see which hand was used: a punch is
// credited to the hand the light asked for.

const SONG = { src: '/audio/punch-rhythm-112.mp3', title: 'PunchPower Aerobic', bpm: beatmap.bpm }
const LEAD = 2.0 // seconds a ball takes to fly in
const WINDOW = 0.45 // seconds either side of the beat that still counts
const PAD_REPORT_DELAY = 0.7 // seconds; the pad reports a punch only after it ends
const PAD_REBOUND_MS = 500 // the pad swinging back can register as a second punch
const TEAM_GOAL = 5000
const TEAM_BASE = 3420
const PAD = {
  L: { left: 'calc(50% - 31vh)', color: HAND_COLOR.L, fg: '#FFB020' },
  R: { left: 'calc(50% + 13vh)', color: HAND_COLOR.R, fg: '#7DBBFF' },
}
const PAD_SIZE = 18 // vh
const NOTE_SIZE = 11 // vh
const FEEDBACK = { great: ['เยี่ยม!', '#FFD23F'], good: ['ดีมาก!', '#7CF5C0'], ok: ['ตรงจังหวะ!', '#FFFFFF'], early: ['ไม่เป็นไรค่ะ รอลูกบอลนิดนึงนะ', '#C9CDD3'] }

const RHYTHM_CSS = `@keyframes pp-tap{0%{transform:translateY(0) scale(1)}40%{transform:translateY(-12vh) scale(.82)}100%{transform:translateY(0) scale(1)}}`

export default function PunchRhythm() {
  const navigate = useNavigate()
  const connected = usePunchPad().link === 'connected'
  const audio = useRef(null)
  const [phase, setPhase] = useState('ready') // ready | play | paused
  const [now, setNow] = useState(0)
  const [judged, setJudged] = useState({}) // cue index -> 'hit' | 'miss'
  const [counts, setCounts] = useState({ L: 0, R: 0 })
  const [combo, setCombo] = useState(0)
  const [fb, setFb] = useState(null) // { id, kind }
  const [tap, setTap] = useState({ L: 0, R: 0 })
  const forces = useRef([])
  const finished = useRef(false)
  const nowRef = useRef(0)
  const padCue = useRef(null) // last cue sent to the pad: { i, at } (at = song time)
  const padLastT = useRef(-Infinity) // pad clock (ms) of the last punch it reported

  const finish = useCallback(() => {
    if (finished.current) return
    finished.current = true
    audio.current?.pause()
    const f = forces.current
    const hits = f.length
    const avg = hits ? Math.round(f.reduce((a, b) => a + b, 0) / hits) : 0
    if (hits) {
      sessionHistory.add({
        type: 'big', game: 'punch-rhythm', score: Math.round((hits / beatmap.cues.length) * 100), reps: hits,
        goal: beatmap.cues.length, duration: fmtClock(nowRef.current), points: hits * 100,
      })
    }
    navigate('/games/punch/done?game=rhythm', { replace: true, state: { punches: hits, avg } })
  }, [navigate])

  // animation clock follows the music
  useEffect(() => {
    if (phase !== 'play') return
    let raf
    const loop = () => {
      const t = audio.current?.currentTime || 0
      nowRef.current = t
      setNow(t)
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [phase])

  // balls that flew past without a punch: just let them go
  useEffect(() => {
    const missed = {}
    const limit = connected ? WINDOW + PAD_REPORT_DELAY : WINDOW
    beatmap.cues.forEach((c, i) => { if (!judged[i] && now > c.t + limit) missed[i] = 'miss' })
    if (Object.keys(missed).length) { setJudged((j) => ({ ...j, ...missed })); setCombo(0) }
  }, [now, judged, connected])

  const start = () => {
    const a = audio.current
    if (!a) return
    a.play().then(() => setPhase('play')).catch(() => setPhase('play'))
  }
  const togglePause = () => {
    const a = audio.current
    if (!a) return
    if (phase === 'play') { a.pause(); setPhase('paused') } else { a.play(); setPhase('play') }
  }

  const hit = useCallback((i, dt, force) => {
    const { hand } = beatmap.cues[i]
    setJudged((j) => ({ ...j, [i]: 'hit' }))
    setCounts((c) => ({ ...c, [hand]: c[hand] + 1 }))
    setCombo((c) => c + 1)
    forces.current.push(force)
    setFb({ id: Date.now(), kind: dt < 0.15 ? 'great' : dt < 0.3 ? 'good' : 'ok' })
  }, [])

  // on-screen buttons / keyboard, used when the pad isn't connected
  const punch = useCallback((hand) => {
    if (phase !== 'play') return
    setTap((t) => ({ ...t, [hand]: t[hand] + 1 }))
    const t = nowRef.current
    let best = -1, bestDt = Infinity
    beatmap.cues.forEach((c, i) => {
      if (c.hand !== hand || judged[i]) return
      const dt = Math.abs(c.t - t)
      if (dt <= WINDOW && dt < bestDt) { best = i; bestDt = dt }
    })
    if (best < 0) { setFb({ id: Date.now(), kind: 'early' }); return }
    hit(best, bestDt, simulatedForce(150, 400))
  }, [phase, judged, hit])

  // the pad only measures between START and STOP
  useEffect(() => {
    if (!connected || phase !== 'play') return
    padCue.current = null
    sendPad('START')
    return () => { sendPad('STOP') }
  }, [connected, phase])

  // light the pad for the ball that is about to land; the firmware keeps the
  // light on for 900 ms, which matches WINDOW either side of the beat
  useEffect(() => {
    if (!connected || phase !== 'play') return
    const i = beatmap.cues.findIndex((c, k) => !judged[k] && Math.abs(c.t - now) <= WINDOW)
    if (i < 0 || padCue.current?.i === i) return
    padCue.current = { i, at: now }
    sendPad(`CUE:${beatmap.cues[i].hand}`)
  }, [connected, phase, now, judged])

  useEffect(() => onPadPunch((p) => {
    if (phase !== 'play') return
    const rebound = Math.abs(p.t - padLastT.current) < PAD_REBOUND_MS
    padLastT.current = p.t
    if (rebound) return
    const cue = padCue.current
    if (p.hand === '-' || !cue || judged[cue.i]) { setFb({ id: Date.now(), kind: 'early' }); return }
    const { t, hand } = beatmap.cues[cue.i]
    setTap((n) => ({ ...n, [hand]: n[hand] + 1 }))
    // reactMs counts from the cue, so the delay in reporting doesn't affect timing
    hit(cue.i, Math.abs(cue.at + p.reactMs / 1000 - t), Math.round(p.peakN))
  }), [phase, judged, hit])

  useEffect(() => {
    if (connected) return // never mix simulated punches with measured ones
    const onKey = (e) => { const h = handFromKey(e); if (h) { e.preventDefault(); punch(h) } }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [connected, punch])

  const visible = beatmap.cues
    .map((c, i) => ({ ...c, i }))
    .filter((c) => !judged[c.i] && now >= c.t - LEAD && now <= c.t + WINDOW)

  const duration = beatmap.duration_seconds
  const hits = counts.L + counts.R
  const team = TEAM_BASE + hits

  return (
    <div className="fixed inset-0 overflow-hidden select-none text-[#F3F1EC]" style={{ fontFamily: PUNCH_FONT, background: 'radial-gradient(ellipse at 50% 28%, #3A2630 0%, #1A1520 45%, #0B0A0F 100%)' }}>
      <FontLink />
      <style>{PUNCH_CSS + RHYTHM_CSS}</style>
      <audio ref={audio} src={SONG.src} preload="auto" onEnded={finish} />
      <ArenaBackdrop lanes />

      {/* pads */}
      {['L', 'R'].map((h) => (
        <div key={h} className="absolute rounded-full box-border flex items-center justify-center font-extrabold" style={{
          left: PAD[h].left, top: '50vh', width: `${PAD_SIZE}vh`, height: `${PAD_SIZE}vh`, fontSize: '3.4vh',
          border: `1.1vh solid ${PAD[h].color}`, background: `${PAD[h].color}1F`, color: PAD[h].fg,
          animation: 'pp-ring 1.07s infinite',
        }}>{HAND_LABEL[h]}</div>
      ))}

      {/* balls flying in on the beat */}
      {visible.map((c) => {
        const p = Math.min(1, Math.max(0, (now - (c.t - LEAD)) / LEAD))
        const dx = (c.hand === 'L' ? 1 : -1) * 17 * (1 - p) // vh, converges from the centre line
        const dy = -28 * (1 - p)
        const s = 0.25 + 0.75 * p
        return (
          <div key={c.i} className="absolute rounded-full" style={{
            left: `calc(${PAD[c.hand].left} + ${(PAD_SIZE - NOTE_SIZE) / 2}vh)`, top: `calc(50vh + ${(PAD_SIZE - NOTE_SIZE) / 2}vh)`,
            width: `${NOTE_SIZE}vh`, height: `${NOTE_SIZE}vh`, background: PAD[c.hand].color,
            boxShadow: `0 0 30px ${PAD[c.hand].color}`, opacity: Math.min(1, p * 6),
            transform: `translate(${dx}vh, ${dy}vh) scale(${s})`,
          }} />
        )
      })}

      {/* feedback */}
      {fb && (
        <div key={fb.id} className="absolute inset-x-0 flex flex-col items-center z-10 pointer-events-none" style={{ top: '38vh' }}>
          <div className="font-extrabold" style={{ fontSize: fb.kind === 'early' ? '3.6vh' : '7vh', color: FEEDBACK[fb.kind][1], textShadow: '0 4px 0 rgba(0,0,0,.4)', animation: 'pp-pop .5s' }}>{FEEDBACK[fb.kind][0]}</div>
          {combo > 1 && fb.kind !== 'early' && <div className="text-[3vh] font-bold text-[#FFD23F]" style={PUNCH_NUM}>ตรงจังหวะ ×{combo}</div>}
        </div>
      )}

      {/* gloves */}
      {['L', 'R'].map((h) => (
        <div key={`${h}-${tap[h]}`} className="absolute z-[5]" style={{
          top: '76vh', height: '32vh', aspectRatio: '340 / 420',
          left: h === 'L' ? 'calc(50% - 50vh)' : 'calc(50% + 24vh)',
          animation: tap[h] ? 'pp-tap .35s ease-out' : 'pp-idle 1.07s ease-in-out infinite',
        }}>
          <Glove side={h} />
        </div>
      ))}

      {/* HUD top */}
      <div className="absolute top-4 left-4 right-4 flex items-start gap-4 z-20">
        <HudBox className="w-[340px] max-w-[34vw] px-5 py-3.5 flex flex-col gap-2">
          <div className="flex items-center gap-3">
            <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#FFD23F" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 18V5l12-2v13" /><circle cx="6" cy="18" r="3" /><circle cx="18" cy="16" r="3" /></svg>
            <div>
              <div className="text-[20px] font-bold">{SONG.title}</div>
              <div className="text-[15px] text-[#B9B3C2]">{SONG.bpm} ครั้ง/นาที</div>
            </div>
          </div>
          <div className="h-2.5 rounded-full bg-[#2A2530]"><div className="h-2.5 rounded-full bg-[#FFD23F]" style={{ width: `${Math.min(100, (now / duration) * 100)}%` }} /></div>
          <div className="flex justify-between text-[14px] text-[#B9B3C2]" style={PUNCH_NUM}><span>{fmtClock(now).slice(1)}</span><span>{fmtClock(duration).slice(1)}</span></div>
        </HudBox>
        <div className="flex-1 flex justify-center">
          <HudBox className="flex items-center gap-4 px-6 py-3">
            <div className="text-center"><div className="text-[14px] text-[#B9B3C2]">หมัดวันนี้</div><div className="text-[38px] font-bold leading-none" style={PUNCH_NUM}>{hits}</div></div>
            <div className="w-px h-12 bg-[#3A3442]" />
            <div className="text-center"><div className="text-[14px] text-[#B9B3C2]">ซ้าย : ขวา</div><div className="text-[30px] font-bold" style={PUNCH_NUM}><span className="text-[#FFB020]">{counts.L}</span> : <span className="text-[#7DBBFF]">{counts.R}</span></div></div>
          </HudBox>
        </div>
        <HudBox className="w-[340px] max-w-[34vw] px-5 py-3.5 flex flex-col gap-2">
          <div className="text-[19px] font-bold">ทีมชมรมของเรา</div>
          <div className="text-[15px] text-[#B9B3C2]">ชกรวมกันให้ครบ {TEAM_GOAL.toLocaleString('en-US')} หมัดในสัปดาห์นี้</div>
          <div className="h-3.5 rounded-full bg-[#2A2530]"><div className="h-3.5 rounded-full bg-[#3DDC84]" style={{ width: `${Math.min(100, (team / TEAM_GOAL) * 100)}%` }} /></div>
          <div className="text-[14px]" style={PUNCH_NUM}>{team.toLocaleString('en-US')} / {TEAM_GOAL.toLocaleString('en-US')}</div>
        </HudBox>
      </div>

      {/* bottom bar */}
      <HudBox className="absolute left-1/2 -translate-x-1/2 bottom-5 z-20 flex items-center justify-center gap-3 px-4 py-2.5 whitespace-nowrap">
        {!connected && (<>
        <button type="button" onClick={() => punch('L')} className="min-h-[52px] px-5 rounded-[12px] bg-[#FFB020] text-[#0D0E11] text-[17px] font-bold">ต่อยซ้าย (F)</button>
        <button type="button" onClick={() => punch('R')} className="min-h-[52px] px-5 rounded-[12px] bg-[#4DA3FF] text-[#0D0E11] text-[17px] font-bold">ต่อยขวา (J)</button>
        </>)}
        <PadLink measuring={phase === 'play'} />
        <button type="button" onClick={togglePause} className="min-h-[52px] px-5 rounded-[12px] border-2 border-[#F3F1EC] text-[17px] font-bold">{phase === 'paused' ? 'เล่นต่อ' : 'พักก่อน'}</button>
        <button type="button" onClick={finish} className="min-h-[52px] px-5 rounded-[12px] bg-[#F3F1EC] text-[#0D0E11] text-[17px] font-bold">จบเพลง</button>
      </HudBox>

      {phase === 'ready' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/55 p-4">
          <div className="rounded-[28px] p-8 md:p-10 max-w-[600px] w-full text-center" style={{ background: '#17191E', border: '1px solid #3A3442' }}>
            <div className="text-[36px] font-extrabold mb-2">ชกตามจังหวะ</div>
            <div className="text-[20px] text-[#C9CDD3] mb-6 leading-relaxed">
              ลูกบอลจะลอยมาตามจังหวะเพลง<br />ลูกบอลเข้าวง<b className="text-[#FFB020]">ซ้าย</b>ต่อยมือซ้าย เข้าวง<b className="text-[#7DBBFF]">ขวา</b>ต่อยมือขวา<br />ไม่ทันก็ไม่เป็นไร เพลงเล่นต่อ
            </div>
            <button type="button" onClick={start} className="min-h-[64px] px-12 rounded-[18px] bg-[#FFB020] text-[#0D0E11] text-[26px] font-extrabold">เริ่มเพลง</button>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-3"><PadLink /></div>
            <div className="mt-5"><button type="button" onClick={() => navigate('/games/punch')} className="text-[16px] text-[#C9CDD3] underline">กลับ</button></div>
          </div>
        </div>
      )}
      {phase === 'paused' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/55 p-4">
          <div className="rounded-[28px] p-8 max-w-[480px] w-full text-center" style={{ background: '#17191E', border: '1px solid #3A3442' }}>
            <div className="text-[34px] font-extrabold mb-2">พักก่อนนะคะ</div>
            <div className="text-[19px] text-[#C9CDD3] mb-6">ดื่มน้ำ หายใจลึก ๆ พร้อมแล้วกดเล่นต่อ</div>
            <button type="button" onClick={togglePause} className="min-h-[64px] px-12 rounded-[18px] bg-[#FFB020] text-[#0D0E11] text-[24px] font-extrabold">เล่นต่อ</button>
          </div>
        </div>
      )}
    </div>
  )
}
