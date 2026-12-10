// Turns stored boxing-game sessions (services.js → punchResults) into what the
// therapist's results page shows.
import { fmtClock } from './gameShared.js'

const avgOf = (arr) => (arr.length ? Math.round(arr.reduce((a, b) => a + b, 0) / arr.length) : 0)
const forcesOf = (s) => s.punches.map((p) => p.force)
const shortDate = (ts) => new Date(ts).toLocaleDateString('th-TH', { day: 'numeric', month: 'short' })
const clock = (seconds) => fmtClock(seconds).slice(1)

const COPY = {
  power: { title: 'วัดระดับความแรง', heroLabel: 'แรงเฉลี่ยต่อหมัด (เกมนี้)' },
  rhythm: { title: 'ชกตามจังหวะ', heroLabel: 'แรงเฉลี่ยต่อหมัด (เพลงนี้ 1 เกม)' },
}

// sessions: newest first. Returns null when this game hasn't been played yet.
export function buildPunchResults(gameId, sessions) {
  const mine = sessions.filter((s) => s.game === gameId && s.punches.length)
  if (!mine.length) return null
  const latest = mine[0]
  const forces = forcesOf(latest)
  const n = forces.length
  const avg = avgOf(forces)
  const prev = mine[1] ? avgOf(forcesOf(mine[1])) : 0
  const max = Math.max(...forces)
  const hand = (h) => latest.punches.filter((p) => p.hand === h).map((p) => p.force)
  const left = hand('L'), right = hand('R')
  const onBeat = latest.punches.filter((p) => !p.offBeat).length

  return {
    ...COPY[gameId],
    id: latest.id,
    ts: latest.ts,
    calibrated: latest.calibrated,
    punches: latest.punches.map((p, i) => ({ ...p, i })),
    avg,
    deltaPct: prev ? ((avg - prev) / prev) * 100 : null, // null: nothing to compare with
    scaleMax: Math.max(50, Math.ceil(max / 50) * 50),
    xMarks: n > 1 ? ['หมัดที่ 1', `หมัดที่ ${n}`] : ['หมัดที่ 1'],
    byHand: left.length + right.length > 0,
    leftAvg: avgOf(left),
    rightAvg: avgOf(right),
    history: mine.slice(0, 10).reverse().map((s) => ({ id: s.id, date: shortDate(s.ts), avg: avgOf(forcesOf(s)) })),
    kpis: gameId === 'rhythm'
      ? [
        { label: 'ชกได้', value: `${n}/${latest.cues}` },
        { label: 'ตรงจังหวะ', value: `${Math.round((onBeat / n) * 100)}%` },
        { label: 'แรงสูงสุด', value: `${max} N` },
        { label: 'เวลาเล่น', value: clock(latest.seconds) },
      ]
      : [
        { label: 'จำนวนหมัด', value: String(n) },
        { label: 'แรงสูงสุด', value: `${max} N` },
        { label: 'แรงต่ำสุด', value: `${Math.min(...forces)} N` },
        { label: 'เวลาเล่น', value: clock(latest.seconds) },
      ],
  }
}

export const PUNCH_GAMES = [
  { id: 'power', label: 'วัดระดับความแรง' },
  { id: 'rhythm', label: 'ชกตามจังหวะ' },
]
