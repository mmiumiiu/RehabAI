import { RHYTHM_LEVELS, LEVEL_ORDER } from '../lib/punch/levels.js'

// Three big buttons: ช้า / ปานกลาง / เร็ว
export default function RhythmLevelPicker({ value, onChange }) {
  return (
    <div role="radiogroup" aria-label="เลือกระดับความเร็ว" className="flex flex-wrap justify-center gap-3">
      {LEVEL_ORDER.map((id) => {
        const l = RHYTHM_LEVELS[id]
        const on = value === id
        return (
          <button key={id} type="button" role="radio" aria-checked={on} onClick={() => onChange(id)}
            className="min-h-[72px] min-w-[132px] px-5 rounded-[18px] border-2 flex flex-col items-center justify-center"
            style={{ background: on ? '#FFD23F' : 'rgba(255,255,255,.06)', borderColor: on ? '#FFD23F' : '#3A3F48', color: on ? '#0D0E11' : '#F3F1EC' }}>
            <span className="text-[24px] font-extrabold leading-tight">{l.name}</span>
            <span className="text-[14px]" style={{ opacity: 0.8 }}>{l.hint}</span>
          </button>
        )
      })}
    </div>
  )
}
