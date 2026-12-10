import { connectPad, usePunchPad } from '../lib/punchPad.js'

// Connect button for the ESP32 punch pad, or its state once connected.
// `measuring`: the current screen expects the pad to be counting punches.
export default function PadLink({ measuring = false }) {
  const { link, error, status } = usePunchPad()
  const warning = error
    || (measuring && status && !status.run ? 'เป้าหยุดอยู่ กดปุ่มบนเป้าเพื่อเริ่มวัด' : '')
    || (status && !status.cal ? 'เป้ายังไม่สอบเทียบ ค่า N ยังไม่ใช่ค่าจริง' : '')
  return (
    <>
      {link === 'connected' ? (
        <span className="text-[15px] font-bold text-[#7CF5C0]">● เชื่อมต่อเป้าแล้ว</span>
      ) : (
        <button type="button" disabled={link === 'connecting'} onClick={connectPad} className="min-h-[48px] px-5 rounded-[12px] bg-[#7CF5C0] text-[#0D0E11] text-[16px] font-bold disabled:opacity-40">
          {link === 'connecting' ? 'กำลังเชื่อมต่อ…' : 'เชื่อมต่อเป้า'}
        </button>
      )}
      {warning && <span role="status" className="text-[15px] text-[#FFD23F]">{warning}</span>}
    </>
  )
}
