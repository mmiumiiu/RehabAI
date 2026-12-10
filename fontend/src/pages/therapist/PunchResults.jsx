import { useMemo } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ArrowLeft } from '../../components/icons.jsx'
import { PATIENTS } from '../../lib/mockData.js'
import { buildPunchResults, PUNCH_GAMES } from '../../lib/punchData.js'
import { usePunchResults } from '../../lib/usePunchResults.js'

// Therapist view of the boxing-game results measured by the ESP32 punch pad, in
// a light "liquid glass" dashboard style. Shows the latest session of each game.

const C = {
  ink: '#0e1f2a',
  muted: 'rgba(14,31,42,.64)',
  faint: 'rgba(14,31,42,.46)',
  grid: 'rgba(14,31,42,.08)',
  left: '#f47230',
  right: '#257de0',
  avg: '#0f9e82',
  off: '#9aa6b2',
  any: '#5b6b7a', // hand unknown
}
const NUM = { fontFamily: 'Manrope, Sarabun, sans-serif', fontVariantNumeric: 'tabular-nums', letterSpacing: '-.02em' }
const GLASS = {
  background: 'linear-gradient(144deg, rgba(255,255,255,.55), rgba(255,255,255,0) 66%), rgba(250,253,255,.52)',
  border: '1px solid rgba(255,255,255,.7)',
  boxShadow: 'inset 0 1px 1px rgba(255,255,255,.9), inset 0 -1px 1px rgba(18,48,88,.14), 0 8px 22px rgba(16,44,84,.10)',
  borderRadius: 26,
}

function Legend({ color, label, line, dot }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      {line && <span style={{ width: 16, borderTop: `2.5px ${line === 'dash' ? 'dashed' : 'solid'} ${color}` }} />}
      {dot && <span style={{ width: 10, height: 10, borderRadius: 99, background: color }} />}
      {label}
    </span>
  )
}

// Per-punch force, one line per hand (or a single line when the pad couldn't
// tell the hands apart) + dashed average.
function PunchLines({ data }) {
  const W = 1000, H = 240, mL = 40, mB = 4
  const plotW = W - mL, plotH = H - mB
  const n = data.punches.length
  const x = (i) => mL + (n > 1 ? i / (n - 1) : 0.5) * plotW
  const y = (v) => plotH - (v / data.scaleMax) * plotH
  const series = [['L', C.left], ['R', C.right], [null, C.any]]
    .map(([hand, color]) => ({ color, punches: data.punches.filter((p) => p.hand === hand) }))
    .filter((s) => s.punches.length)
  const avgY = y(data.avg)

  return (
    <svg viewBox={`0 0 ${W} ${H + 22}`} width="100%" style={{ display: 'block', overflow: 'visible' }} role="img" aria-label={`กราฟเส้นแรงของแต่ละหมัด ${n} หมัด${data.byHand ? ' แยกมือซ้ายและขวา' : ''} ค่าเฉลี่ย ${data.avg} นิวตัน`}>
      {[0, 0.5, 1].map((t) => (
        <g key={t}>
          <line x1={mL} x2={W} y1={plotH - t * plotH} y2={plotH - t * plotH} stroke={t === 0 ? 'rgba(14,31,42,.14)' : C.grid} />
          <text x={mL - 8} y={plotH - t * plotH + 4} textAnchor="end" fontSize="11" fill={C.faint} style={NUM}>{Math.round(t * data.scaleMax)}</text>
        </g>
      ))}
      {series.map((s) => {
        const line = s.punches.map((p) => `${x(p.i).toFixed(1)},${y(p.force).toFixed(1)}`).join(' ')
        return (
          <g key={s.color}>
            <polyline points={line} fill="none" stroke={s.color} strokeWidth="7" strokeOpacity=".18" strokeLinejoin="round" />
            <polyline points={line} fill="none" stroke={s.color} strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" />
            {s.punches.map((p) => <circle key={p.i} cx={x(p.i)} cy={y(p.force)} r="3" fill={s.color} />)}
          </g>
        )
      })}
      {data.punches.filter((p) => p.offBeat).map((p) => (
        <circle key={p.i} cx={x(p.i)} cy={y(p.force)} r="4.5" fill={C.off} stroke="#fff" strokeWidth="2" />
      ))}
      <line x1={mL} x2={W} y1={avgY} y2={avgY} stroke={C.avg} strokeWidth="2" strokeDasharray="6 5" />
      <g transform={`translate(${W - 108}, ${avgY - 30})`}>
        <rect width="108" height="22" rx="11" fill="rgba(255,255,255,.9)" stroke="#fff" />
        <text x="54" y="15" textAnchor="middle" fontSize="12" fontWeight="700" fill="#0b7d66" style={NUM}>เฉลี่ย {data.avg} N</text>
      </g>
      {data.xMarks.map((m, i) => (
        <text key={m} x={data.xMarks.length > 1 ? mL + (i / (data.xMarks.length - 1)) * plotW : x(0)} y={H + 18} fontSize="11" fill={C.faint}
          textAnchor={data.xMarks.length === 1 ? 'middle' : i === 0 ? 'start' : 'end'}>{m}</text>
      ))}
    </svg>
  )
}

// Average force of each session (last 10 plays).
function SessionTrend({ history }) {
  const W = 900, H = 170
  const vals = history.map((h) => h.avg)
  const lo = Math.max(0, Math.min(...vals) - 5), hi = Math.max(...vals) + 5
  const pts = vals.map((v, i) => [((i + 0.5) * W) / vals.length, H - 10 - ((v - lo) / (hi - lo)) * (H - 30)])
  const line = pts.map((p) => p.map((n) => n.toFixed(1)).join(',')).join(' ')
  const area = `${pts[0][0]},${H} ${line} ${pts[pts.length - 1][0]},${H}`
  const last = pts[pts.length - 1]
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: 'block', overflow: 'visible' }} role="img" aria-label={`กราฟเส้นแรงเฉลี่ยของแต่ละครั้งที่เล่น ${history.length} ครั้งล่าสุด`}>
        <defs>
          <linearGradient id="trendFill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor={C.right} stopOpacity=".26" />
            <stop offset="1" stopColor={C.right} stopOpacity="0" />
          </linearGradient>
        </defs>
        <line x1="0" x2={W} y1={H / 2} y2={H / 2} stroke={C.grid} />
        <line x1="0" x2={W} y1={H - 0.5} y2={H - 0.5} stroke="rgba(14,31,42,.14)" />
        <polygon points={area} fill="url(#trendFill)" />
        <polyline points={line} fill="none" stroke={C.right} strokeWidth="8" strokeOpacity=".22" strokeLinejoin="round" />
        <polyline points={line} fill="none" stroke={C.right} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
        {pts.map((p, i) => <circle key={i} cx={p[0]} cy={p[1]} r={i === pts.length - 1 ? 5.5 : 3.5} fill={C.right} stroke="#fff" strokeWidth="2" />)}
        <circle cx={last[0]} cy={last[1]} r="12" fill="none" stroke={C.right} strokeOpacity=".35" strokeWidth="2" />
      </svg>
      <div className="flex justify-between mt-2">
        {history.map((h, i) => {
          const latest = i === history.length - 1
          return (
            <div key={h.id} className="flex flex-col items-center" style={{ width: `${100 / history.length}%` }}>
              <span className="text-[13px] font-bold px-2 py-0.5 rounded-pill" style={{ ...NUM, color: latest ? '#fff' : C.ink, background: latest ? C.right : 'transparent' }}>{h.avg}</span>
              <span className="text-[11px]" style={{ color: C.faint }}>{h.date}</span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function HandBar({ label, value, max, color }) {
  return (
    <div className="flex items-center gap-3">
      <span className="w-9 text-[13px] font-semibold" style={{ color: C.muted }}>{label}</span>
      <div className="flex-1 h-2.5 rounded-pill overflow-hidden" style={{ background: C.grid }}>
        <div className="h-full rounded-pill" style={{ width: `${Math.min(100, (value / max) * 100)}%`, background: color }} />
      </div>
      <span className="w-14 text-right text-[17px] font-bold" style={NUM}>{value}</span>
    </div>
  )
}

export default function PunchResults() {
  const [sp, setSp] = useSearchParams()
  const gameId = sp.get('game') === 'rhythm' ? 'rhythm' : 'power'
  const patient = PATIENTS.find((p) => p.id === sp.get('patient')) || PATIENTS[0]
  const sessions = usePunchResults(patient.id)
  const data = useMemo(() => buildPunchResults(gameId, sessions), [gameId, sessions])
  const up = data?.deltaPct >= 0
  const handGap = data ? Math.abs(data.rightAvg - data.leftAvg) : 0

  const pick = (id) => {
    const next = new URLSearchParams(sp)
    next.set('game', id)
    setSp(next, { replace: true })
  }

  return (
    <div className="min-h-full relative overflow-hidden" style={{ background: 'linear-gradient(160deg, #d6e9fa 0%, #cfe5f8 45%, #e4eef8 100%)', color: C.ink }}>
      {/* soft colour blobs behind the glass */}
      <div aria-hidden="true" className="pointer-events-none absolute" style={{ left: -120, top: -160, width: 620, height: 620, borderRadius: '50%', background: 'radial-gradient(circle, rgba(91,157,230,.55), rgba(91,157,230,0) 70%)' }} />
      <div aria-hidden="true" className="pointer-events-none absolute" style={{ right: -140, top: 120, width: 640, height: 640, borderRadius: '50%', background: 'radial-gradient(circle, rgba(244,114,48,.30), rgba(244,114,48,0) 70%)' }} />
      <div aria-hidden="true" className="pointer-events-none absolute" style={{ left: '35%', bottom: -260, width: 700, height: 560, borderRadius: '50%', background: 'radial-gradient(circle, rgba(0,184,148,.28), rgba(0,184,148,0) 70%)' }} />

      <div className="relative px-4 md:px-7 py-5 md:py-6 max-w-[1240px] mx-auto">
        <div className="flex flex-wrap items-center gap-3 mb-4">
          <Link to={`/therapist/patients/${patient.id}`} className="inline-flex items-center gap-1.5 text-[13px] font-semibold" style={{ color: C.muted }}>
            <ArrowLeft size={16} /> {patient.name}
          </Link>
          <div className="flex-1" />
          <div role="group" aria-label="เลือกเกม" className="inline-flex p-1 rounded-pill" style={{ ...GLASS, borderRadius: 999 }}>
            {PUNCH_GAMES.map((g) => (
              <button
                key={g.id}
                type="button"
                aria-pressed={g.id === gameId}
                onClick={() => pick(g.id)}
                className="px-4 min-h-[40px] rounded-pill text-[14px] font-bold transition-all"
                style={g.id === gameId
                  ? { background: '#fff', color: C.ink, boxShadow: '0 6px 18px -8px rgba(16,44,84,.5), inset 0 1px 1px #fff' }
                  : { background: 'transparent', color: C.muted }}
              >
                {g.label}
              </button>
            ))}
          </div>
        </div>

        {!data && (
          <div className="p-10 text-center" style={GLASS}>
            <div className="text-[20px] font-bold">ยังไม่มีผลการเล่นเกมนี้</div>
            <div className="mt-1 text-[14px]" style={{ color: C.muted }}>เมื่อ {patient.name} เล่นกับเป้าชกจบเกม ผลจะแสดงที่นี่</div>
          </div>
        )}

        {/* glass stage */}
        {data && (<>
        <div className="flex flex-col gap-4 p-4 md:p-5" style={{
          borderRadius: 34,
          background: 'linear-gradient(148deg, rgba(255,255,255,.45), rgba(255,255,255,0) 19%, rgba(255,255,255,0) 77%, rgba(255,255,255,.22)), rgba(250,253,255,.30)',
          border: '1px solid rgba(255,255,255,.75)',
          boxShadow: 'inset 1px 1px 1px rgba(255,255,255,.86), inset -1px -1px 1px rgba(18,48,88,.16), 0 24px 74px rgba(16,44,84,.22)',
          backdropFilter: 'blur(12px) saturate(140%)',
          WebkitBackdropFilter: 'blur(12px) saturate(140%)',
        }}>
          {/* KPI row */}
          <div className="grid gap-3.5 grid-cols-2 lg:grid-cols-[1.6fr_1fr_1fr_1fr_1fr]">
            <div className="col-span-2 lg:col-span-1 p-5 flex flex-col justify-center gap-1.5 text-white" style={{
              borderRadius: 26,
              background: 'radial-gradient(120% 140% at 0% 0%, rgba(91,157,230,.95), rgba(91,157,230,0) 60%), linear-gradient(135deg, #1d4f9a, #0c2147 70%)',
              boxShadow: '0 24px 50px -26px rgba(8,30,70,.8), inset 0 1px 1px rgba(255,255,255,.35)',
            }}>
              <div className="text-[14px] font-semibold" style={{ color: 'rgba(255,255,255,.82)' }}>{data.heroLabel}</div>
              <div className="flex flex-wrap items-baseline gap-2.5">
                <span className="text-[56px] font-extrabold leading-none" style={NUM}>{data.avg}</span>
                <span className="text-[20px] font-semibold" style={{ color: 'rgba(255,255,255,.8)' }}>N</span>
                {data.deltaPct != null && <span className="ml-auto inline-flex items-center gap-1 px-3 py-1.5 rounded-pill text-[14px] font-bold" style={{ ...NUM, background: 'rgba(255,255,255,.16)', boxShadow: 'inset 0 0 0 1px rgba(255,255,255,.28)', color: up ? '#8cf0d6' : '#ffb39e' }}>
                  {up ? '▲' : '▼'} {up ? '+' : ''}{data.deltaPct.toFixed(1)}%
                  <span className="font-medium" style={{ color: 'rgba(255,255,255,.72)', fontFamily: 'Sarabun, sans-serif' }}>จากครั้งก่อน</span>
                </span>}
              </div>
            </div>
            {data.kpis.map((k) => (
              <div key={k.label} className="p-4 flex flex-col justify-center gap-1" style={GLASS}>
                <div className="text-[13.5px] font-medium" style={{ color: C.muted }}>{k.label}</div>
                <div className="text-[24px] md:text-[30px] font-bold leading-tight whitespace-nowrap" style={NUM}>{k.value}</div>
              </div>
            ))}
          </div>

          {/* per-punch line chart */}
          <div className="p-5" style={{ ...GLASS, borderRadius: 28 }}>
            <div className="flex flex-wrap items-start gap-3 mb-3">
              <div className="flex-1 min-w-[220px]">
                <div className="text-[17px] font-bold">แรงของแต่ละหมัดในเกมนี้</div>
                <div className="text-[13px]" style={{ color: C.muted }}>ทั้งหมด {data.punches.length} หมัด · {data.byHand ? 'เส้นส้มคือมือซ้าย เส้นน้ำเงินคือมือขวา ตามมือที่เกมสั่ง' : 'เกมนี้ไม่ได้แยกมือซ้าย/ขวา'}</div>
              </div>
              <div className="flex flex-wrap gap-4 text-[13px] pt-1" style={{ color: C.muted }}>
                {data.byHand
                  ? <><Legend color={C.left} label="ซ้าย" line="solid" /><Legend color={C.right} label="ขวา" line="solid" /></>
                  : <Legend color={C.any} label="แต่ละหมัด" line="solid" />}
                {gameId === 'rhythm' && <Legend color={C.off} label="ไม่ตรงจังหวะ" dot />}
                <Legend color={C.avg} label="ค่าเฉลี่ย" line="dash" />
              </div>
            </div>
            <div className="overflow-x-auto"><div className="min-w-[440px] pt-2"><PunchLines data={data} /></div></div>
          </div>

          {/* bottom row */}
          <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
            <div className="p-5" style={{ ...GLASS, borderRadius: 28 }}>
              <div className="flex items-start justify-between mb-2">
                <div>
                  <div className="text-[17px] font-bold">แรงเฉลี่ยของแต่ละครั้งที่เล่น</div>
                  <div className="text-[13px]" style={{ color: C.muted }}>{data.history.length} ครั้งล่าสุด</div>
                </div>
                <span className="text-[13px] pt-1" style={{ color: C.muted }}><Legend color={C.right} label="ค่าเฉลี่ยต่อเกม" line="solid" /></span>
              </div>
              <SessionTrend history={data.history} />
            </div>
            <div className="p-5 flex flex-col justify-center gap-4" style={{ ...GLASS, borderRadius: 28 }}>
              <div className="text-[17px] font-bold">เฉลี่ยซ้าย vs ขวา</div>
              {data.byHand && (<>
                <HandBar label="ซ้าย" value={data.leftAvg} max={data.scaleMax} color={C.left} />
                <HandBar label="ขวา" value={data.rightAvg} max={data.scaleMax} color={C.right} />
              </>)}
              <div className="text-[13px] leading-relaxed" style={{ color: C.muted }}>
                {!data.byHand
                  ? 'เป้ามีเซนเซอร์ตัวเดียว เกมนี้จึงแยกมือไม่ได้ ดูแรงซ้าย/ขวาได้จากเกมชกตามจังหวะ'
                  : !data.leftAvg || !data.rightAvg
                    ? 'เกมนี้ชกโดนแค่มือเดียว จึงเทียบสองข้างไม่ได้'
                    // the pad repeats to within about 10%, so smaller gaps mean nothing
                    : handGap < 0.15 * Math.max(data.leftAvg, data.rightAvg)
                      ? 'แรงสองข้างใกล้เคียงกัน'
                      : `มือ${data.rightAvg > data.leftAvg ? 'ขวา' : 'ซ้าย'}แรงกว่าอีกข้าง ${handGap} N`}
              </div>
            </div>
          </div>
        </div>

        <p className="mt-3 text-[12px]" style={{ color: C.muted }}>
          เล่นเมื่อ {new Date(data.ts).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' })} · วัดจากเป้าชก
          {!data.calibrated && <b style={{ color: '#b4420f' }}> · เป้ายังไม่สอบเทียบ ค่า N ยังไม่ใช่ค่าจริง</b>}
        </p>
        </>)}
      </div>
    </div>
  )
}
