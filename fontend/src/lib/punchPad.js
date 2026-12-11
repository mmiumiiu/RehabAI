// เชื่อมเว็บแอปกับเป้าชก ESP32 (voice_punch_pad.ino) ผ่าน Web Bluetooth
// วางไฟล์นี้ไว้ที่ src/lib/punchPad.js
//
// ใช้ได้กับ Chrome / Edge บนคอมและ Android เท่านั้น และต้องเปิดผ่าน https หรือ localhost
// การเชื่อมต่ออยู่ระดับแอป เปลี่ยนหน้าแล้วไม่หลุด
import { useSyncExternalStore } from 'react'

// ต้องตรงกับ UUID ใน voice_punch_pad.ino
const uuid = (n) => `7b1f000${n}-5c3a-4d8e-9a61-2f4b7c9e0a10`
const SERVICE = uuid(1)
const PUNCH = uuid(2)
const VOICE = uuid(3)
const STATUS = uuid(4)
const COMMAND = uuid(5)

// link: 'idle' | 'connecting' | 'connected'
// status: ค่าล่าสุดจากเป้า { run, batt, cal, thrN } หรือ null ถ้ายังไม่ได้รับ
let state = { link: 'idle', error: '', status: null }
let device = null
let commandChar = null
let queue = Promise.resolve()
const stateListeners = new Set()
const hitListeners = new Set()
const punchListeners = new Set()
const voiceListeners = new Set()

function setState(patch) {
  state = { ...state, ...patch }
  stateListeners.forEach((fn) => fn())
}

async function subscribe(service, id, onData) {
  const ch = await service.getCharacteristic(id)
  ch.addEventListener('characteristicvaluechanged', (e) => {
    let data
    try {
      data = JSON.parse(new TextDecoder().decode(e.target.value))
    } catch {
      setState({ error: 'ข้อมูลจากเป้าไม่ครบ ให้อัปโหลด voice_punch_pad.ino รุ่นล่าสุดลงบอร์ด' })
      return
    }
    onData(data)
  })
  await ch.startNotifications()
}

function onDisconnected() {
  commandChar = null
  // ระหว่างกำลังเชื่อมต่อ connectPad() เป็นคนรายงานข้อผิดพลาดเอง
  if (state.link === 'connected') setState({ link: 'idle', status: null, error: 'เป้าหลุดการเชื่อมต่อ กดเชื่อมต่ออีกครั้ง' })
}

export const isPadSupported = () => typeof navigator !== 'undefined' && !!navigator.bluetooth

// ต้องเรียกจากการกดปุ่มของผู้ใช้ (ข้อกำหนดของเบราว์เซอร์)
export async function connectPad() {
  if (state.link !== 'idle') return
  if (!isPadSupported()) {
    setState({ error: 'เบราว์เซอร์นี้ต่อบลูทูธไม่ได้ ให้ใช้ Chrome หรือ Edge และเปิดผ่าน https' })
    return
  }
  setState({ link: 'connecting', error: '', status: null })
  try {
    const picked = await navigator.bluetooth.requestDevice({ filters: [{ services: [SERVICE] }] })
    device?.removeEventListener('gattserverdisconnected', onDisconnected)
    device = picked
    device.addEventListener('gattserverdisconnected', onDisconnected)

    const server = await device.gatt.connect()
    const service = await server.getPrimaryService(SERVICE)
    await subscribe(service, PUNCH, (p) => (p.hit ? hitListeners : punchListeners).forEach((fn) => fn(p)))
    await subscribe(service, VOICE, (v) => voiceListeners.forEach((fn) => fn(v)))
    await subscribe(service, STATUS, (status) => setState({ status }))
    commandChar = await service.getCharacteristic(COMMAND)
    setState({ link: 'connected' })
  } catch (err) {
    commandChar = null
    if (device?.gatt.connected) device.gatt.disconnect()
    // NotFoundError = ผู้ใช้ปิดหน้าต่างเลือกอุปกรณ์เอง
    setState({ link: 'idle', error: err.name === 'NotFoundError' ? '' : `เชื่อมต่อเป้าไม่สำเร็จ: ${err.message}` })
  }
}

// START | STOP | TARE | CUE:L | CUE:R | CAL:<กรัม> | THR:<นิวตัน> | DBOFF:<dB>
// ส่งทีละคำสั่ง เพราะ Web Bluetooth ไม่ยอมให้เขียนซ้อนกัน
export function sendPad(command) {
  queue = queue.then(async () => {
    if (!commandChar) return
    try {
      await commandChar.writeValueWithResponse(new TextEncoder().encode(command))
    } catch (err) {
      if (commandChar) setState({ error: `ส่งคำสั่งไปที่เป้าไม่สำเร็จ: ${err.message}` })
    }
  })
  return queue
}

// fn ได้รับ { t } ทันทีที่หมัดแตะเป้า ก่อนรู้ค่าแรง ใช้กับภาพและจังหวะ
export function onPadHit(fn) {
  hitListeners.add(fn)
  return () => { hitListeners.delete(fn) }
}

// เรียกเมื่อหมัดจบ (ช้ากว่า onPadHit ได้ถึง ~0.6 วินาที) ค่า t ตรงกับ onPadHit ของหมัดเดียวกัน
// fn ได้รับ { t, peakN, impulse, reactMs, hand: 'L' | 'R' | '-', db } คืนค่าเป็นฟังก์ชันเลิกฟัง
export function onPadPunch(fn) {
  punchListeners.add(fn)
  return () => { punchListeners.delete(fn) }
}

// ค่าเสียง (dB) ของหมัดนี้ ปัดเป็นทศนิยม 1 ตำแหน่ง หรือ null ถ้าเป้ารุ่นเก่าไม่ได้ส่งมา
// db = เสียงดังสุดที่ไมค์บนเป้าได้ยินในช่วง ~0.6 วินาทีรอบหมัด (recentPeakDb ใน voice_punch_pad.ino)
export const voiceDb = (p) => (Number.isFinite(p?.db) ? Math.round(p.db * 10) / 10 : null)

// fn ได้รับ { db } ทุก 100 ms ระหว่างที่เป้าทำงาน
export function onPadVoice(fn) {
  voiceListeners.add(fn)
  return () => { voiceListeners.delete(fn) }
}

const subscribeState = (fn) => {
  stateListeners.add(fn)
  return () => { stateListeners.delete(fn) }
}
const getState = () => state

export const usePunchPad = () => useSyncExternalStore(subscribeState, getState)
