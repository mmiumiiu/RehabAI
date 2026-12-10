import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext.jsx'
import { FontLink, PUNCH_FONT } from '../../components/PunchScene.jsx'

// Entry screen for the boxing games: pick "measure punch power" or "play a game".
export default function PunchHub() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const name = user?.name || ''

  const cards = [
    {
      to: '/games/punch/power', title: 'วัดระดับความแรง', desc: ['ต่อยเป้าให้เต็มแรง', 'ดูว่าหมัดวันนี้แรงแค่ไหน'],
      color: '#FF4B3E', btnText: '#FFFFFF', bg: 'linear-gradient(160deg, #3A1A1C 0%, #17191E 70%)',
      icon: (
        <svg width="130" height="130" viewBox="0 0 24 24" fill="none" stroke="#FF4B3E" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M4 16a8 8 0 1 1 16 0" /><path d="M12 16l4-5" /><circle cx="12" cy="16" r="1.4" /><path d="M6.5 11.5l1 .8" /><path d="M17.5 11.5l-1 .8" /><path d="M12 8v1.2" />
        </svg>
      ),
    },
    {
      to: '/games/punch/rhythm', title: 'เล่นเกม', desc: ['ชกตามจังหวะเพลง', 'สนุก ๆ ไม่มีแพ้'],
      color: '#FFB020', btnText: '#0D0E11', bg: 'linear-gradient(160deg, #3A2E14 0%, #17191E 70%)',
      icon: (
        <svg width="130" height="130" viewBox="0 0 24 24" fill="none" stroke="#FFB020" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M9 18V5l12-2v13" /><circle cx="6" cy="18" r="3" /><circle cx="18" cy="16" r="3" />
        </svg>
      ),
    },
  ]

  return (
    <div className="min-h-screen flex flex-col gap-6 px-5 md:px-12 py-6 md:py-8 text-[#F3F1EC]" style={{ fontFamily: PUNCH_FONT, background: 'radial-gradient(ellipse at 50% 20%, #3A2630 0%, #1A1520 50%, #0B0A0F 100%)' }}>
      <FontLink />
      <div className="flex flex-wrap items-center gap-4">
        <button type="button" onClick={() => navigate('/games')} className="min-h-[48px] px-5 rounded-[14px] border border-[#3A3F48] text-[18px]">‹ กลับ</button>
        <div className="text-[28px] font-extrabold tracking-wide">PUNCH<span style={{ color: '#FF4B3E' }}>POWER</span></div>
        <div className="flex-1" />
        <div className="flex items-center gap-2.5 text-[18px] text-[#C9CDD3]"><span className="w-3.5 h-3.5 rounded-full bg-[#3DDC84]" />นวมและเป้าพร้อมแล้ว</div>
        {name && <div className="px-5 py-2.5 rounded-[14px] border border-[#3A3F48] text-[18px]">สวัสดีค่ะ คุณ{name}</div>}
      </div>

      <div className="text-center">
        <h1 className="text-[40px] md:text-[56px] font-extrabold leading-tight m-0">วันนี้อยากเล่นอะไรดี?</h1>
        <div className="text-[20px] md:text-[24px] text-[#C9CDD3] mt-1">แตะเลือกเกมที่อยากเล่น</div>
      </div>

      <div className="flex-1 grid gap-6 md:gap-9 md:grid-cols-2">
        {cards.map((c) => (
          <Link key={c.to} to={c.to} className="rounded-[32px] p-8 md:p-10 flex flex-col items-center justify-center gap-4 text-center no-underline text-[#F3F1EC]" style={{ background: c.bg, border: `3px solid ${c.color}` }}>
            {c.icon}
            <div className="text-[40px] md:text-[50px] font-extrabold leading-tight">{c.title}</div>
            <div className="text-[21px] md:text-[24px] text-[#C9CDD3] leading-relaxed">{c.desc[0]}<br />{c.desc[1]}</div>
            <div className="mt-2 px-11 py-3.5 rounded-[18px] text-[26px] font-extrabold" style={{ background: c.color, color: c.btnText }}>เริ่ม</div>
          </Link>
        ))}
      </div>
    </div>
  )
}
