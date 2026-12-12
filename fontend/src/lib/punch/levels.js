// Speed levels for "ชกตามจังหวะ". Same song (112 BPM) for all three; only how
// often a ball comes changes. Medium is the original game.
import slow from './beatmap-112-slow.json'
import medium from './beatmap-112-easy.json'
import fast from './beatmap-112-fast.json'

// lightLead: seconds the pad lights before the beat. Fast balls come every
// 1.07 s, so its light starts later to keep one ball lit at a time.
export const RHYTHM_LEVELS = {
  slow: { id: 'slow', name: 'ช้า', hint: 'ทุก 4 วินาที', beatmap: slow, lightLead: 1.0 },
  medium: { id: 'medium', name: 'ปานกลาง', hint: 'ทุก 2 วินาที', beatmap: medium, lightLead: 1.0 },
  fast: { id: 'fast', name: 'เร็ว', hint: 'ทุก 1 วินาที', beatmap: fast, lightLead: 0.6 },
}
export const LEVEL_ORDER = ['slow', 'medium', 'fast']

const KEY = 'punch_rhythm_level'
export function getRhythmLevel() {
  try { const v = localStorage.getItem(KEY); return RHYTHM_LEVELS[v] ? v : 'medium' } catch { return 'medium' }
}
export function setRhythmLevel(v) {
  try { localStorage.setItem(KEY, v) } catch { /* storage unavailable */ }
}
