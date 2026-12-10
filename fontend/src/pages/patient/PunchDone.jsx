import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { ArenaBackdrop, FontLink, PUNCH_CSS, PUNCH_FONT } from '../../components/PunchScene.jsx'
import { DEMO_PATIENT_ID } from '../../lib/mockData.js'
import { usePunchResults } from '../../lib/usePunchResults.js'

// Shown after either boxing game: praise only, no numbers (the numbers go to the
// therapist's dashboard).
const COPY = {
  power: { line: 'เล่นวัดระดับความแรงครบแล้ว พักดื่มน้ำสักแก้วนะคะ', again: '/games/punch/power' },
  rhythm: { line: 'ชกตามจังหวะจนจบเพลงแล้ว พักดื่มน้ำสักแก้วนะคะ', again: '/games/punch/rhythm' },
}
const CONFETTI = ['#FFD23F', '#FF4B3E', '#3DDC84', '#8EC2F0', '#FFB020']

function Star() {
  return <svg width="56" height="56" viewBox="0 0 24 24" fill="#FFD23F" aria-hidden="true"><path d="M12 2l3 6.5 7 .8-5.2 4.8 1.4 7L12 17.6 5.8 21.1l1.4-7L2 9.3l7-.8z" /></svg>
}

export default function PunchDone() {
  const [sp] = useSearchParams()
  const copy = COPY[sp.get('game')] || COPY.power
  const played = useLocation().state?.punches > 0
  const waiting = usePunchResults(DEMO_PATIENT_ID).some((s) => s.localOnly)

  return (
    <div className="fixed inset-0 overflow-hidden text-[#F3F1EC]" style={{ fontFamily: PUNCH_FONT, background: 'radial-gradient(ellipse at 50% 38%, #4A2A30 0%, #1A1520 50%, #0B0A0F 100%)' }}>
      <FontLink />
      <style>{PUNCH_CSS}</style>
      <div className="absolute inset-0 opacity-60"><ArenaBackdrop /></div>
      {Array.from({ length: 18 }, (_, i) => (
        <div key={i} className="absolute top-0 w-3.5 h-[22px] rounded-[3px]" aria-hidden="true" style={{
          left: `${3 + i * 5.4}%`, background: CONFETTI[i % CONFETTI.length],
          animation: `pp-fall ${4 + (i % 5) * 0.7}s linear ${-((i * 0.9) % 5)}s infinite`,
        }} />
      ))}

      <div className="absolute inset-0 flex flex-col items-center justify-center gap-5 px-6 text-center">
        <div className="w-[200px] h-[200px] rounded-full flex items-center justify-center" style={{ background: 'radial-gradient(circle, rgba(255,210,63,.35) 0%, rgba(255,210,63,0) 70%)', animation: 'pp-pop 1.6s ease-in-out infinite' }}>
          <svg width="140" height="140" viewBox="0 0 24 24" fill="none" stroke="#FFD23F" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M8 21h8" /><path d="M12 17v4" /><path d="M7 4h10v5a5 5 0 0 1-10 0V4z" /><path d="M17 5h3v2a3 3 0 0 1-3 3" /><path d="M7 5H4v2a3 3 0 0 0 3 3" /></svg>
        </div>
        <div className="flex gap-3.5"><Star /><Star /><Star /></div>
        <h1 className="m-0 text-[52px] md:text-[84px] font-extrabold leading-tight" style={{ textShadow: '0 6px 0 rgba(0,0,0,.35)' }}>วันนี้คุณทำได้ดีมาก!</h1>
        <div className="text-[22px] md:text-[30px] text-[#E5DFEA]">{copy.line}</div>
        {played && (
          <div role="status" className="text-[18px] md:text-[20px] text-[#B9B3C2]">
            {waiting ? 'บันทึกผลไว้ในเครื่องนี้แล้ว กำลังรอส่งให้นักกายภาพ' : 'ผลการเล่นวันนี้ส่งให้นักกายภาพแล้ว'}
          </div>
        )}
        <div className="flex flex-wrap justify-center gap-4 mt-3">
          <Link to={copy.again} className="min-h-[72px] px-10 flex items-center rounded-[18px] border-[3px] border-[#F3F1EC] text-[#F3F1EC] text-[24px] font-bold no-underline">เล่นอีกครั้ง</Link>
          <Link to="/games/punch" className="min-h-[72px] px-12 flex items-center rounded-[18px] bg-[#FF4B3E] text-white text-[24px] font-extrabold no-underline">กลับหน้าแรก</Link>
        </div>
      </div>
    </div>
  )
}
