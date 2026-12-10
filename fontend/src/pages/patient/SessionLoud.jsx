import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useLoudScorer, LOUD_BAND } from '../../lib/useLoudScorer.js'
import SessionInfoCard from '../../components/SessionInfoCard.jsx'
import SOSButton from '../../components/SOSButton.jsx'
import PlayPhraseButton from '../../components/PlayPhraseButton.jsx'
import { Mic, Check, Home, ChevronRight } from '../../components/icons.jsx'
import { useLoudSteps } from '../../lib/useLoudSteps.js'
import { loudSettings, sessionHistory, exerciseProgress, loudResults } from '../../lib/services.js'
import { sessionService } from '../../lib/sessionService.js'

// Demo: patient is always mapped to patient ID "p1"
const PATIENT_ID = 'p1'

function useSessionClock() {
  const [t, setT] = useState(0)
  useEffect(() => {
    const id = setInterval(() => setT((v) => v + 1), 1000)
    return () => clearInterval(id)
  }, [])
  const mm = String(Math.floor(t / 60)).padStart(2, '0')
  const ss = String(t % 60).padStart(2, '0')
  return { clock: `${mm}:${ss}`, seconds: t }
}

const VERDICT_TH = {
  good: 'อยู่ในช่วงดี',
  soft_ok: 'เบาแต่รับได้',
  loud_ok: 'ดังแต่รับได้',
  too_soft: 'เบาเกินไป',
  too_loud: 'ดังเกินไป',
}

// Room-noise result from the mic calibration (useMicLevel), with what to do about it.
const ROOM = {
  quiet: { label: '✓ เริ่มการฝึกได้', style: { background: 'rgba(41,184,94,0.18)', color: '#7BE0A2' } },
  some: {
    label: 'เสียงห้องมีรบกวนเล็กน้อย',
    style: { background: 'rgba(247,193,50,0.18)', color: '#F7C132' },
    hint: 'ฝึกได้ แต่ถ้าปิดพัดลมหรือทีวีได้ คะแนนจะแม่นขึ้น',
  },
  noisy: {
    label: '⚠ เสียงห้องดังเกินไป',
    style: { background: 'rgba(255,132,82,0.2)', color: '#FF8452' },
    hint: 'ลองปิดพัดลม ทีวี หรือย้ายไปที่เงียบกว่า แล้วกด “วัดเสียงห้องใหม่”',
  },
  unstable: {
    label: '⚠ มีเสียงแทรกระหว่างวัด',
    style: { background: 'rgba(255,132,82,0.2)', color: '#FF8452' },
    hint: 'เงียบไว้ 3 วินาที แล้วกด “วัดเสียงห้องใหม่” เพื่อให้คะแนนแม่นยำ',
  },
}

export default function SessionLoud() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const stepId = Number(params.get('step')) || 1
  const loudSteps = useLoudSteps()
  const step = loudSteps.find((s) => s.id === stepId) || loudSteps[0]
  const nextStep = loudSteps[loudSteps.findIndex((s) => s.id === step.id) + 1] || null
  function goNextStep() {
    if (!nextStep) return navigate('/home')
    navigate(`/training/loud/session?step=${nextStep.id}`)
  }
  function retryStep() {
    navigate(`/training/loud/session?step=${step.id}&retry=${Date.now()}`)
  }

  const settings = loudSettings.get()
  const repGoal = settings?.reps ?? 10
  // Loudness band is fixed for now (the therapist-adjustable value — see
  // LOUD_BAND). Target word comes from the exercise step.
  const band = LOUD_BAND
  // Word accuracy is scored only when the step opts in (scoreWord !== false).
  // The "อา" sustain step scores loudness + duration only, so it sends no target.
  const target = step.scoreWord === false ? '' : step.phrase

  const { clock } = useSessionClock()

  const [reps, setReps] = useState(0)
  const [pulse, setPulse] = useState(false)
  const [sessionDone, setSessionDone] = useState(false)
  const [summary, setSummary] = useState(null) // { loud, word, hold, prev } for the popup
  const publishedRef = useRef(false)
  // Sum + count of each part across counted (passed) reps → session averages.
  const sums = useRef({ loud: 0, loudN: 0, word: 0, wordN: 0, hold: 0, holdN: 0 })

  // A rep only counts when EVERY required part (loudness + word and/or duration)
  // is above 80% — the backend decides this via `passed`. We keep the per-part
  // percentages of counted reps so the session can be compared to last time.
  function handleScore(data) {
    if (sessionDone) return
    setPulse(true)
    setTimeout(() => setPulse(false), 200)
    if (!data?.passed) return

    const s = sums.current
    if (data.db) { s.loud += data.db.score; s.loudN++ }
    if (data.word) { s.word += data.word.score; s.wordN++ }
    if (data.hold) { s.hold += data.hold.score; s.holdN++ }

    setReps((r) => {
      const next = r + 1
      if (next >= repGoal && !publishedRef.current) {
        publishedRef.current = true
        const loud = s.loudN ? Math.round(s.loud / s.loudN) : null
        const word = s.wordN ? Math.round(s.word / s.wordN) : null
        const hold = s.holdN ? Math.round(s.hold / s.holdN) : null
        const prev = loudResults.latestFor(step.id)   // before saving this one
        loudResults.add({ stepId: step.id, stepName: step.name, loud, word, hold })
        setSummary({ loud, word, hold, prev })
        setSessionDone(true)
        sessionService.publish(PATIENT_ID, { reps: next, goal: repGoal, duration: clock, complete: true })
        sessionHistory.add({ type: 'loud', score: null, reps: next, goal: repGoal, duration: clock })
        exerciseProgress.mark('loud', step.id)
      }
      return Math.min(next, repGoal)
    })
  }

  const { db, micStatus, calibration, recalibrate, recording, transcript, holdSec, result, error, start, stop } = useLoudScorer({
    band,
    target,
    mode: step.mode ?? 'word',
    holdMin: step.holdMin ?? 5,
    holdTarget: step.holdTarget ?? 7,
    onResult: handleScore,
  })

  function stopSession() {
    if (!publishedRef.current) {
      publishedRef.current = true
      sessionService.publish(PATIENT_ID, { reps, goal: repGoal, duration: clock, complete: false })
    }
    navigate('/training/loud')
  }

  const progressPct = Math.round((reps / repGoal) * 100)

  // dB meter geometry on the shared 40–90 display scale.
  const pct = Math.max(0, Math.min(100, ((db - 40) / (90 - 40)) * 100))
  const bandLeft = ((band.good_min - 40) / (90 - 40)) * 100
  const bandWidth = ((band.good_max - band.good_min) / (90 - 40)) * 100

  const passed = result?.passed
  const isSustain = (step.mode ?? 'word') === 'sustain'

  // Up to three scored parts, each shown as its own percentage.
  const parts = result
    ? [
        { key: 'db', label: 'ความดังเสียง', score: result.db.score },
        result.word && { key: 'word', label: 'ความถูกต้องของคำ', score: result.word.score },
        result.hold && { key: 'hold', label: 'ระยะเวลาออกเสียง', score: result.hold.score },
      ].filter(Boolean)
    : []

  // Session result vs last time — for the bar chart + verdict in the popup.
  const chartMetrics = summary
    ? [
        { key: 'loud', label: 'ความดัง', cur: summary.loud, prev: summary.prev?.loud ?? null },
        summary.word != null ? { key: 'word', label: 'ความถูกต้องของคำ', cur: summary.word, prev: summary.prev?.word ?? null } : null,
        summary.hold != null ? { key: 'hold', label: 'ระยะเวลาออกเสียง', cur: summary.hold, prev: summary.prev?.hold ?? null } : null,
      ].filter(Boolean)
    : []
  let verdict = null
  if (summary) {
    const withPrev = chartMetrics.filter((m) => m.prev != null)
    if (withPrev.length === 0) {
      verdict = { text: 'นี่คือครั้งแรกของแบบฝึกหัดนี้ — เก็บไว้เทียบครั้งหน้า 👍', color: '#147A3D' }
    } else {
      const cur = withPrev.reduce((a, m) => a + m.cur, 0) / withPrev.length
      const prv = withPrev.reduce((a, m) => a + m.prev, 0) / withPrev.length
      if (cur > prv + 1) verdict = { text: 'ทำได้ดีกว่าครั้งก่อน! 🎉', color: '#147A3D' }
      else if (cur >= prv - 1) verdict = { text: 'ทำได้พอ ๆ กับครั้งก่อน รักษาระดับไว้ 👍', color: '#147A3D' }
      else verdict = { text: 'ครั้งก่อนทำได้ดีกว่าเล็กน้อย — สู้ ๆ! 💪', color: '#D94A1D' }
    }
  }

  return (
    <div className="min-h-screen bg-bg p-3 md:p-6">
      <div className="max-w-[1100px] mx-auto grid lg:grid-cols-[1.6fr_1fr] gap-5">

        {/* Voice panel */}
        <div className="relative rounded-2xl bg-cam p-6 md:p-9 flex flex-col items-center justify-center gap-5 min-h-[400px]">
          <SOSButton reason="sos" />

          {/* Phrase */}
          <div className="w-full max-w-[460px] bg-white/[0.08] rounded-[20px] px-7 py-5 text-center">
            <p className="text-[20px] font-bold text-white/70 mb-2">พูดตามนี้</p>
            <p className="font-heading text-[40px] font-bold text-white mb-4 leading-snug">{step.phrase}</p>
            <PlayPhraseButton text={step.phrase} dark />
          </div>

          {/* Rep counter */}
          <div className="text-center">
            <div className="font-heading font-bold text-white leading-none" style={{ fontSize: 110 }}>
              {reps}
              <span className="text-white/50 font-normal" style={{ fontSize: 40 }}>/{repGoal}</span>
            </div>
            <p className="text-[20px] font-bold text-white/70 mt-1">ครั้ง</p>
          </div>

          {/* Progress bar */}
          <div className="w-full max-w-[300px]">
            <div className="h-2 bg-white/10 rounded-full overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{ width: `${progressPct}%`, background: 'linear-gradient(90deg,#1B9C4C,#29B85E)' }}
              />
            </div>
          </div>

          {/* Record / speak button */}
          {!sessionDone ? (
            <button
              onPointerDown={() => (recording ? stop() : start())}
              disabled={micStatus !== 'live' && !recording}
              className={`w-[168px] h-[168px] rounded-full disabled:opacity-40 disabled:cursor-not-allowed flex flex-col items-center justify-center gap-2 text-white font-bold text-[20px] select-none transition-transform active:scale-95 ${
                pulse ? 'scale-95' : ''
              }`}
              style={{
                background: recording
                  ? 'rgba(217,74,29,0.85)'
                  : passed === false
                    ? 'rgba(217,74,29,0.85)'
                    : passed === true
                      ? 'rgba(27,156,76,0.85)'
                      : 'rgba(255,255,255,0.14)',
                boxShadow: '0 0 0 6px rgba(255,255,255,0.06)',
              }}
            >
              <Mic size={44} />
              {recording
                ? (isSustain ? `${holdSec.toFixed(1)} วิ` : 'กำลังฟัง…')
                : (isSustain ? 'กดเริ่มออกเสียง' : 'กดแล้วพูด')}
            </button>
          ) : (
            <div className="w-[168px] h-[168px] rounded-full bg-[rgba(27,156,76,0.85)] flex flex-col items-center justify-center gap-2 text-white">
              <Check size={48} />
              <span className="text-[20px] font-bold">เสร็จแล้ว!</span>
            </div>
          )}

          {/* Live sustain hint */}
          {isSustain && recording && !sessionDone && (
            <p className="text-[20px] text-white/70 leading-relaxed text-center max-w-[560px]">
              ค้างเสียง "อา" ไว้ให้นานที่สุด · ระบบจะหยุดให้เองเมื่อคุณเงียบ · เป้าหมาย {step.holdMin ?? 5}–{step.holdTarget ?? 7} วินาที
            </p>
          )}

          {/* Per-attempt feedback — each scored part shown separately */}
          {result && !sessionDone && (
            <div className="text-center">
              <div className="flex items-center justify-center gap-8 flex-wrap">
                {parts.map((p) => (
                  <div key={p.key}>
                    <p className="font-heading text-[40px] font-bold leading-none" style={{ color: p.score >= 80 ? '#29B85E' : '#FF8452' }}>
                      {p.score}%
                    </p>
                    <p className="text-[20px] text-white/70 mt-1">{p.label}</p>
                  </div>
                ))}
              </div>
              <p className="text-[20px] font-bold mt-2 leading-relaxed" style={{ color: passed ? '#29B85E' : '#FF8452' }}>
                {passed
                  ? 'ผ่าน — นับ 1 ครั้ง ✓'
                  : `ยังไม่นับ — ต้องเกิน 80% ทุกส่วน (${VERDICT_TH[result.db.verdict] || result.db.verdict}${result.hold ? `, ค้างเสียง ${result.hold.hold_sec} วิ` : ''}${result.word && result.word.verdict !== 'correct' ? `, ได้ยิน “${transcript || '—'}”` : ''})`}
              </p>
            </div>
          )}
          {error && !sessionDone && (
            <p className="text-[20px] text-[#FF8452] text-center max-w-[460px] leading-relaxed">{error}</p>
          )}

          {/* Live dB meter with the good band highlighted */}
          <div className="w-full max-w-[560px]">
            <div className="relative h-2 bg-white/10 rounded-full overflow-hidden">
              <div
                className="absolute top-0 bottom-0 bg-white/25"
                style={{ left: `${bandLeft}%`, width: `${bandWidth}%` }}
              />
              <div className="h-full rounded-full" style={{ width: `${pct}%`, background: 'linear-gradient(90deg,#D94A1D,#FF8452)', transition: 'width 0.1s' }} />
            </div>
            <div className="flex justify-between flex-wrap gap-2 text-[20px] font-bold text-white/60 mt-2">
              <span>เบา</span>
              <span>ช่วงดี {band.good_min}–{band.good_max}</span>
              <span>ดัง</span>
            </div>
          </div>

          {micStatus === 'calibrating' && (
            <div className="w-full max-w-[420px] rounded-xl bg-white/[0.08] px-5 py-4 text-center">
              <p className="text-white text-[20px] font-bold mb-1 flex items-center justify-center gap-2.5">
                <Mic size={22} /> ตรวจสอบระดับความดังของสภาพแวดล้อม
              </p>
              <p className="text-white/70 text-[16px] mb-3">
                กรุณาเงียบสักครู่ · อีก {Math.max(1, Math.ceil(3 * (1 - calibration.progress)))} วินาที
              </p>
              <div className="h-2 bg-white/10 rounded-full overflow-hidden">
                <div className="h-full rounded-full bg-white/70" style={{ width: `${Math.round(calibration.progress * 100)}%`, transition: 'width 0.15s' }} />
              </div>
            </div>
          )}
          {micStatus === 'live' && calibration.room && (
            <div className="w-full max-w-[420px] flex flex-col items-center gap-1.5 text-center">
              <span
                className="inline-flex items-center gap-1.5 text-[16px] font-bold px-4 py-1.5 rounded-full"
                style={ROOM[calibration.room].style}
              >
                {ROOM[calibration.room].label}
              </span>
              {ROOM[calibration.room].hint && (
                <p className="text-[15px] text-white/70 m-0">{ROOM[calibration.room].hint}</p>
              )}
              {!recording && (
                <button type="button" onClick={recalibrate} className="text-[15px] text-white/80 underline bg-transparent border-0 cursor-pointer">
                  วัดเสียงห้องใหม่
                </button>
              )}
            </div>
          )}
          {(micStatus === 'requesting' || micStatus === 'denied' || micStatus === 'error') && (
            <div className="text-white/70 text-[20px] flex items-center gap-2.5">
              <Mic size={24} />
              {micStatus === 'denied' ? 'กรุณาอนุญาตไมโครโฟน' : 'กำลังเปิดไมโครโฟน…'}
            </div>
          )}
        </div>

        <SessionInfoCard
          name={step.name}
          desc={step.detail}
          reps={reps}
          target={repGoal}
          tone="loud"
          stats={[
            { k: 'ครั้งที่เสร็จแล้ว', v: `${reps} / ${repGoal}` },
            { k: 'ช่วงเป้าหมาย dB', v: `${band.good_min}–${band.good_max} dB` },
            ...(isSustain ? [{ k: 'เป้าหมายค้างเสียง', v: `${step.holdMin ?? 5}–${step.holdTarget ?? 7} วินาที` }] : []),
            { k: 'เวลาในเซสชันนี้', v: clock },
          ]}
          onStop={stopSession}
        />
      </div>

      {/* Completion popup — celebrate and go to the next step or home */}
      {sessionDone && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-surface rounded-card w-full max-w-[560px] p-8 text-center shadow-2xl">
            <div className="text-[64px] leading-none mb-3">🎉</div>
            <h2 className="font-heading text-[34px] font-bold text-ink-primary mb-2">เก่งมาก ทำครบแล้ว</h2>
            <p className="text-[22px] text-ink-secondary leading-relaxed mb-5">
              ยินดีด้วย! คุณฝึก “{step.name}” ครบ {repGoal} ครั้งแล้ว
            </p>

            {summary && (
              <div className="text-left mb-5">
                {chartMetrics.map((m) => (
                  <div key={m.key} className="mb-3">
                    <div className="flex justify-between gap-3 text-[20px] mb-1.5">
                      <span className="text-ink-secondary">{m.label}</span>
                      <span className="font-bold text-teal-800">
                        {m.cur}%
                        {m.prev != null && (
                          <span style={{ color: m.cur >= m.prev ? '#147A3D' : '#D94A1D' }}>
                            {' '}{m.cur >= m.prev ? '▲' : '▼'} {Math.abs(m.cur - m.prev)}
                          </span>
                        )}
                      </span>
                    </div>
                    <div className="h-3 bg-line rounded-full overflow-hidden mb-1">
                      <div className="h-full rounded-full" style={{ width: `${m.cur}%`, background: 'linear-gradient(90deg,#1B9C4C,#29B85E)' }} />
                    </div>
                    {m.prev != null && (
                      <div className="h-2 bg-line rounded-full overflow-hidden">
                        <div className="h-full rounded-full" style={{ width: `${m.prev}%`, background: 'rgba(27,156,76,0.4)' }} />
                      </div>
                    )}
                  </div>
                ))}
                {chartMetrics.some((m) => m.prev != null) && (
                  <div className="flex gap-5 flex-wrap text-[20px] text-ink-secondary mt-2">
                    <span className="flex items-center gap-2"><span className="w-3.5 h-3.5 rounded-full" style={{ background: '#1B9C4C' }} /> ครั้งนี้</span>
                    <span className="flex items-center gap-2"><span className="w-3.5 h-3.5 rounded-full" style={{ background: 'rgba(27,156,76,0.4)' }} /> ครั้งก่อน</span>
                  </div>
                )}
                {verdict && (
                  <p className="text-[22px] font-bold mt-4 text-center leading-relaxed" style={{ color: verdict.color }}>{verdict.text}</p>
                )}
              </div>
            )}

            {nextStep && (
              <button
                onClick={goNextStep}
                className="btn-primary w-full min-h-[64px] flex items-center justify-center gap-3 mb-3"
              >
                ฝึกต่อ <ChevronRight size={26} />
              </button>
            )}
            <button
              onClick={retryStep}
              className="w-full min-h-[64px] px-6 rounded-btn border-[3px] border-coral-600 text-coral-700 font-bold text-[22px] hover:bg-coral-100 transition-colors mb-3"
            >
              ทำแบบฝึกหัดนี้ซ้ำ
            </button>
            <button
              onClick={() => navigate('/home')}
              className={
                nextStep
                  ? 'w-full min-h-[64px] text-[22px] font-bold text-ink-secondary hover:text-teal-700 transition-colors inline-flex items-center justify-center gap-2.5'
                  : 'btn-primary w-full min-h-[64px] flex items-center justify-center gap-3'
              }
            >
              <Home size={26} /> กลับสู่หน้าหลัก
            </button>
          </div>
        </div>
      )}

      <p className="max-w-[1100px] mx-auto mt-4 text-[20px] text-ink-secondary leading-relaxed">
        * ค่า dB วัดเทียบกับเสียงรอบตัวที่ตรวจไว้ก่อนเริ่ม ไม่ใช่ค่าเดซิเบลจริงแบบเครื่องวัดเสียง · ช่วงเป้าหมายและคำจะปรับตามที่นักกายภาพกำหนดให้ผู้ป่วยแต่ละคน
      </p>
    </div>
  )
}
