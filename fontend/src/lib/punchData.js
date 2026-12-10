// Mock results for the boxing games (target pad + sensor gloves).
// Stands in for data the hardware will send per punch. Replace `getPunchResults`
// with a real fetch once the pad/gloves stream results to the backend.

const DATES = ['1 ธ.ค.', '2 ธ.ค.', '3 ธ.ค.', '4 ธ.ค.', '5 ธ.ค.', '6 ธ.ค.', '7 ธ.ค.', '8 ธ.ค.', '9 ธ.ค.', 'วันนี้']

// Seeded random hand order (same every load), never more than 2 of one hand in a row.
function randomHands(n, seed) {
  let a = seed
  const rnd = () => { a = (a * 1664525 + 1013904223) % 4294967296; return a / 4294967296 }
  const out = []
  for (let i = 0; i < n; i++) {
    let h = rnd() < 0.5 ? 'L' : 'R'
    if (i >= 2 && out[i - 1] === h && out[i - 2] === h) h = h === 'L' ? 'R' : 'L'
    out.push(h)
  }
  return out
}

function avgOf(arr) {
  return arr.length ? Math.round(arr.reduce((a, b) => a + b, 0) / arr.length) : 0
}

// Game 1 — วัดระดับความแรง (power test), 3 rounds
function powerGame() {
  const n = 71
  const hands = randomHands(n, 71)
  const punches = []
  for (let i = 0; i < n; i++) {
    const base = 640 - i * 1.3
    const wave = Math.sin(i * 1.7) * 120 + Math.cos(i * 0.6) * 60
    const force = Math.round(Math.max(320, Math.min(842, base + wave + (hands[i] === 'R' ? 50 : -50))))
    punches.push({ i, hand: hands[i], force, offBeat: false })
  }
  punches[33].force = 842
  const avg = avgOf(punches.map((p) => p.force))
  const history = [512, 530, 525, 548, 561, 555, 579, 584, 590, avg].map((v, i) => ({ date: DATES[i], avg: v }))
  return {
    id: 'power',
    title: 'วัดระดับความแรง',
    heroLabel: 'แรงเฉลี่ยต่อหมัด (เกมนี้)',
    scaleMax: 1000,
    xMarks: ['หมัดที่ 1', 'ยก 2', 'ยก 3', `หมัดที่ ${n}`],
    punches,
    history,
    kpis: [
      { label: 'จำนวนหมัด', value: String(n) },
      { label: 'แรงสูงสุด', value: `${Math.max(...punches.map((p) => p.force))} N` },
      { label: 'แรงต่ำสุด', value: `${Math.min(...punches.map((p) => p.force))} N` },
      { label: 'เวลาเล่น', value: '3:00' },
    ],
  }
}

// Game 2 — ชกตามจังหวะ (rhythm game for older adults)
function rhythmGame() {
  const n = 118
  const hands = randomHands(n, 118)
  const punches = []
  for (let i = 0; i < n; i++) {
    const wave = Math.sin(i * 1.3) * 45 + Math.cos(i * 0.45) * 30
    const force = Math.round(Math.max(140, Math.min(420, 270 - i * 0.35 + wave + (hands[i] === 'R' ? 20 : -20))))
    punches.push({ i, hand: hands[i], force, offBeat: i % 9 === 4 || i % 13 === 7 })
  }
  const avg = avgOf(punches.map((p) => p.force))
  const onBeat = Math.round((punches.filter((p) => !p.offBeat).length / n) * 100)
  const history = [198, 205, 207, 215, 221, 228, 232, 238, 244, avg].map((v, i) => ({ date: DATES[i], avg: v }))
  return {
    id: 'rhythm',
    title: 'ชกตามจังหวะ',
    heroLabel: 'แรงเฉลี่ยต่อหมัด (เพลงนี้ 1 เกม)',
    scaleMax: 500,
    xMarks: ['หมัดที่ 1', '1:00', '2:00', `หมัดที่ ${n}`],
    punches,
    history,
    kpis: [
      { label: 'จำนวนหมัด', value: String(n) },
      { label: 'ตรงจังหวะ', value: `${onBeat}%` },
      { label: 'แรงสูงสุด', value: `${Math.max(...punches.map((p) => p.force))} N` },
      { label: 'เวลาเล่น', value: '3:00' },
    ],
  }
}

export function getPunchResults(gameId) {
  const g = gameId === 'rhythm' ? rhythmGame() : powerGame()
  const forces = g.punches.map((p) => p.force)
  const avg = avgOf(forces)
  const prev = g.history[g.history.length - 2].avg
  return {
    ...g,
    avg,
    deltaPct: ((avg - prev) / prev) * 100,
    leftAvg: avgOf(g.punches.filter((p) => p.hand === 'L').map((p) => p.force)),
    rightAvg: avgOf(g.punches.filter((p) => p.hand === 'R').map((p) => p.force)),
  }
}

export const PUNCH_GAMES = [
  { id: 'power', label: 'วัดระดับความแรง' },
  { id: 'rhythm', label: 'ชกตามจังหวะ' },
]
