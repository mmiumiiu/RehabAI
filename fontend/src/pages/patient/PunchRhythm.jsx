import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { DEMO_PATIENT_ID } from '../../lib/mockData.js'
import { punchResults, sessionHistory } from '../../lib/services.js'
import { fmtClock, punchSfx, unlockAudio } from '../../lib/gameShared.js'
import { onPadHit, onPadPunch, sendPad, usePunchPad, voiceDb } from '../../lib/punchPad.js'
import { RHYTHM_LEVELS, getRhythmLevel, setRhythmLevel } from '../../lib/punch/levels.js'
import RhythmLevelPicker from '../../components/RhythmLevelPicker.jsx'
import PadLink from '../../components/PadLink.jsx'
import {
  ArenaBackdrop, FontLink, Glove, HudBox, PUNCH_CSS, PUNCH_FONT, PUNCH_NUM,
  HAND_COLOR, HAND_LABEL,
} from '../../components/PunchScene.jsx'

// "ชกตามจังหวะ" — rhythm game for older adults. Balls fly in on the beat of an
// original 112 BPM track; punch with the matching hand when a ball reaches its
// pad. Hands come in random order (see beatmap). No fail state: a late or early
// punch still counts, a missed ball just passes.
//
// Punches come only from the ESP32 pad, and each ball lights it (CUE:L / CUE:R).
// The pad has one force sensor, so it can't see which hand was used: a punch is
// credited to the hand the light asked for.

const SONG = { src: '/audio/punch-rhythm-112.mp3', title: 'PunchPower Aerobic', bpm: 112 }
const LEAD = 2.0 // seconds a ball takes to fly in
const WINDOW = 0.45 // seconds either side of the beat that still counts
// seconds the pad lights up before the beat: per level (see levels.js); 1.0 + WINDOW = CUE_TIMEOUT_MS in voice_punch_pad.ino
const PAD_REBOUND_MS = 500 // the pad swinging back can register as a second punch
const TEAM_GOAL = 5000
const TEAM_BASE = 3420
const PAD = {
  L: { left: 'calc(50% - 31vh)', color: HAND_COLOR.L, fg: '#FFB020' },
  R: { left: 'calc(50% + 13vh)', color: HAND_COLOR.R, fg: '#7DBBFF' },
}
const PAD_SIZE = 18 // vh
const NOTE_SIZE = 11 // vh
const FEEDBACK = { great: ['เยี่ยม!', '#FFD23F'], good: ['ดีมาก!', '#7CF5C0'], ok: ['ตรงจังหวะ!', '#FFFFFF'], early: ['ไม่เป็นไรค่ะ รอลูกบอลนิดนึงนะ', '#C9CDD3'], miss: ['พลาด! ลองใหม่อีกครั้ง', '#FF6B6B'] }
const FB_MS = 900 // each feedback word shows once, then fades away

const RHYTHM_CSS = `@keyframes pp-fb{0%{opacity:0;transform:scale(.6)}15%{opacity:1;transform:scale(1.12)}25%{opacity:1;transform:scale(1)}70%{opacity:1;transform:translateY(0)}100%{opacity:0;transform:translateY(-3vh)}}@keyframes pp-tap{0%{transform:translateY(0) scale(1)}40%{transform:translateY(-12vh) scale(.82)}100%{transform:translateY(0) scale(1)}}`

export default function PunchRhythm() {
  const navigate = useNavigate()
  const loc = useLocation()
  const autostart = loc.state?.autostart // came from the how-to countdown
  const [level, setLevelState] = useState(() => loc.state?.level || getRhythmLevel())
  const setLevel = (v) => { setLevelState(v); setRhythmLevel(v) }
  const { beatmap, lightLead: LIGHT_LEAD, name: levelName } = RHYTHM_LEVELS[level]
  const { link, status } = usePunchPad()
  const connected = link === 'connected'
  const audio = useRef(null)
  const [phase, setPhase] = useState('ready') // ready | play | paused
  const [now, setNow] = useState(0)
  const [judged, setJudged] = useState({}) // cue index -> 'hit' | 'miss'
  const [counts, setCounts] = useState({ L: 0, R: 0 })
  const [combo, setCombo] = useState(0)
  const [fb, setFb] = useState(null) // { id, kind }
  const [songErr, setSongErr] = useState('') // why the song didn't start, shown on the start card
  const [tap, setTap] = useState({ L: 0, R: 0 })
  const punches = useRef([]) // balls hit: { hand, offBeat, force, db } (force/db are null until the punch ends)
  const calibrated = useRef(true)
  if (status) calibrated.current = status.cal
  const finished = useRef(false)
  const nowRef = useRef(0)
  const padCue = useRef(-1) // index of the last ball the pad was lit for
  const padLastT = useRef(-Infinity) // pad clock (ms) of the last contact it reported
  const padHitT = useRef(null) // pad clock of the last contact that counted as a hit

  const finish = useCallback(() => {
    if (finished.current) return
    finished.current = true
    audio.current?.pause()
    const hits = punches.current.length
    const measured = punches.current.filter((p) => p.force != null)
    const avg = measured.length ? Math.round(measured.reduce((a, p) => a + p.force, 0) / measured.length) : 0
    if (hits) {
      sessionHistory.add({
        type: 'big', game: 'punch-rhythm', score: Math.round((hits / beatmap.cues.length) * 100), reps: hits,
        goal: beatmap.cues.length, duration: fmtClock(nowRef.current), points: hits * 100, level,
      })
    }
    if (measured.length) {
      punchResults.add(DEMO_PATIENT_ID, {
        game: 'rhythm', level, seconds: nowRef.current, cues: beatmap.cues.length, calibrated: calibrated.current, punches: measured,
      })
    }
    navigate('/games/punch/done?game=rhythm', { replace: true, state: { punches: hits, avg } })
  }, [navigate, beatmap, level])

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
    beatmap.cues.forEach((c, i) => { if (!judged[i] && now > c.t + WINDOW) missed[i] = 'miss' })
    if (Object.keys(missed).length) { setJudged((j) => ({ ...j, ...missed })); setCombo(0); setFb({ id: Date.now(), kind: 'miss' }); punchSfx('miss') }
  }, [now, judged])

  // feedback never sticks: clear it after FB_MS (a new punch restarts the timer)
  useEffect(() => {
    if (!fb) return
    const t = setTimeout(() => setFb(null), FB_MS)
    return () => clearTimeout(t)
  }, [fb])

  const start = () => {
    unlockAudio() // lets the miss buzzer play later, when no click is involved
    const a = audio.current
    if (!a) return
    // only start the game once the song really plays: its clock drives the balls, so a silent
    // song would leave the screen frozen with no way back to the start button
    setSongErr('')
    a.play().then(() => setPhase('play')).catch((err) => {
      setSongErr(err?.name === 'NotAllowedError'
        ? 'กดปุ่ม "เริ่มเพลง" อีกครั้งเพื่อเปิดเพลง'
        : 'เปิดเพลงไม่ได้ ลองเช็กอินเทอร์เน็ต แล้วกดอีกครั้ง')
    })
  }
  // straight from the how-to countdown: start the song once the pad is connected
  useEffect(() => {
    if (autostart && connected && phase === 'ready') start()
  }, [autostart, connected]) // eslint-disable-line react-hooks/exhaustive-deps

  const togglePause = () => {
    const a = audio.current
    if (!a) return
    if (phase === 'play') { a.pause(); setPhase('paused') } else { a.play(); setPhase('play') }
  }

  const hit = useCallback((i, dt) => {
    const { hand } = beatmap.cues[i]
    punches.current.push({ hand, offBeat: dt > WINDOW, force: null, db: null })
    setJudged((j) => ({ ...j, [i]: 'hit' }))
    setCounts((c) => ({ ...c, [hand]: c[hand] + 1 }))
    setCombo((c) => c + 1)
    setFb({ id: Date.now(), kind: dt < 0.15 ? 'great' : dt < 0.3 ? 'good' : 'ok' })
  }, [beatmap])

  // the pad only measures between START and STOP
  useEffect(() => {
    if (!connected || phase !== 'play') return
    padCue.current = -1
    sendPad('START')
    return () => { sendPad('STOP') }
  }, [connected, phase])

  // light the pad ahead of the ball that is about to land
  useEffect(() => {
    if (!connected || phase !== 'play') return
    const i = beatmap.cues.findIndex((c, k) => !judged[k] && now >= c.t - LIGHT_LEAD && now <= c.t + WINDOW)
    if (i < 0 || padCue.current === i) return
    padCue.current = i
    sendPad(`CUE:${beatmap.cues[i].hand}`)
  }, [connected, phase, now, judged])

  // the moment the glove lands: judge the beat and move the glove. Any punch
  // while the light is on counts.
  useEffect(() => onPadHit((p) => {
    if (phase !== 'play') return
    const rebound = Math.abs(p.t - padLastT.current) < PAD_REBOUND_MS
    padLastT.current = p.t
    if (rebound) return
    const t = nowRef.current
    const i = beatmap.cues.findIndex((c, k) => !judged[k] && t >= c.t - LIGHT_LEAD && t <= c.t + WINDOW)
    if (i < 0) { setFb({ id: Date.now(), kind: 'early' }); return }
    const { hand } = beatmap.cues[i]
    setTap((n) => ({ ...n, [hand]: n[hand] + 1 }))
    padHitT.current = p.t
    hit(i, Math.abs(beatmap.cues[i].t - t))
  }), [phase, judged, hit])

  // the force of that punch follows once it ends
  useEffect(() => onPadPunch((p) => {
    if (p.t !== padHitT.current) return
    const last = punches.current[punches.current.length - 1]
    last.force = Math.round(p.peakN)
    last.db = voiceDb(p) // voice: loudest dB around this punch (just recorded, not shown)
  }), [])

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
      <audio ref={audio} src={SONG.src} preload="auto" onEnded={finish} onError={() => setSongErr('โหลดเพลงไม่สำเร็จ ลองเช็กอินเทอร์เน็ต แล้วรีเฟรชหน้านี้')} />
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
        <div key={fb.id} className="absolute inset-x-0 flex flex-col items-center z-10 pointer-events-none" style={{ top: '38vh', animation: `pp-fb ${FB_MS}ms ease-out forwards` }}>
          <div className="font-extrabold" style={{ fontSize: fb.kind === 'early' ? '3.6vh' : '7vh', color: FEEDBACK[fb.kind][1], textShadow: '0 4px 0 rgba(0,0,0,.4)' }}>{FEEDBACK[fb.kind][0]}</div>
          {combo > 1 && fb.kind !== 'early' && fb.kind !== 'miss' && <div className="text-[3vh] font-bold text-[#FFD23F]" style={PUNCH_NUM}>ตรงจังหวะ ×{combo}</div>}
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
            <div className="text-[18px] text-[#C9CDD3] mb-3">เลือกความเร็ว</div>
            <div className="mb-6"><RhythmLevelPicker value={level} onChange={setLevel} /></div>
            <button type="button" disabled={!connected} onClick={start} className="min-h-[64px] px-12 rounded-[18px] bg-[#FFB020] text-[#0D0E11] text-[26px] font-extrabold disabled:opacity-40">เริ่มเพลง · {levelName}</button>
            {!connected && <div className="mt-4 text-[15px] text-[#9AA0A8]">เชื่อมต่อเป้าก่อนเริ่มเล่น</div>}
            {songErr && <div className="mt-4 text-[18px] font-bold text-[#FF8A80]">{songErr}</div>}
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
