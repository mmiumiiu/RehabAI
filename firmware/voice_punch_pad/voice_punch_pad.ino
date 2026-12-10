/*
  Voice Punch Pad — ESP32 firmware (เป้าชกวัดแรง + ไมค์วัดเสียง)
  ---------------------------------------------------------------
  หน้าที่:
    - อ่านแรงชกจากโหลดเซลล์ผ่าน HX711 (ตั้งขา RATE = HIGH → 80 SPS)
    - (ตัวเลือก) MPU6050 จับจังหวะเริ่มกระทบ — ปิดไว้ (USE_MPU 0) ในชุดลดโมดูล
    - วัดความดังเสียงจากไมค์ INMP441 (I2S) เป็น dB — ส่งเฉพาะตัวเลข ไม่บันทึกเสียง
    - คุมวงไฟ WS2812, บัซเซอร์, ปุ่มเริ่ม/หยุด
    - ส่งข้อมูลให้เว็บแอป RehabAI ผ่าน BLE (Web Bluetooth)

  บอร์ด: ESP32 Dev Module (Arduino core 2.0.x หรือ 3.x)
  ไลบรารี (Library Manager):
    - "HX711" by Bogdan Necula (bogde)
    - "Adafruit NeoPixel"
    - "TFT_eSPI" by Bodmer  [เฉพาะเมื่อ USE_TFT 1]  (ต้องตั้งค่าขาจอในไฟล์ User_Setup.h ของไลบรารี ดูไฟล์ User_Setup.h ที่ให้มาคู่กัน)

  การต่อขา:
    HX711     DT→16  SCK→4   (RATE→3.3V)
    MPU6050   SDA→21 SCL→22  (VCC 3.3V)   [ไม่ใช้ในชุดลดโมดูล]
    INMP441   SCK→14 WS→15 SD→32  L/R→GND  VDD→3.3V
    WS2812    DIN→5 (ผ่าน R 330Ω)  ไฟเลี้ยง 5V
    Buzzer    โมดูล 3 ขา: I/O→25  VCC→3.3V  GND→GND   [ไม่ต่อก็ได้]
    ปุ่ม       →27 กับ GND (ใช้ INPUT_PULLUP)            [แนะนำให้ต่อ: ใช้เริ่ม/หยุดเกมโดยไม่ต้องใช้คอม]
    วัดแบต     →34 ผ่านตัวแบ่งแรงดัน 100k/100k
    จอ TFT    [ไม่ใช้ในชุดลดโมดูล] SCK→18 MOSI→23 MISO→19 CS→17 DC→26 RST→33 LED→3.3V
    จอสัมผัส   T_CLK→18 T_DIN→23 T_DO→19 T_CS→13 (T_IRQ ไม่ต้องต่อ)
    (ขาจอกำหนดใน User_Setup.h ของไลบรารี TFT_eSPI ไม่ได้กำหนดในไฟล์นี้)

  BLE protocol (UUID ด้านล่าง):
    punch   [notify] {"hit":true,"t":ms}    ทันทีที่หมัดแตะเป้า แล้วตามด้วยผลเมื่อหมัดจบ (t เดียวกัน):
                     {"t":ms,"peakN":142.5,"impulse":3.10,"reactMs":420,"hand":"L","db":82.1}
    voice   [notify] {"db":71.4}            ทุก 100 ms ขณะเริ่มเกม
    status  [notify] {"run":true,"batt":87,"cal":true,"thrN":15.0}  ทุก 2 วินาที
    command [write]  START | STOP | TARE | CUE:L | CUE:R | CUE | CAL:<กรัม> | THR:<นิวตัน> | DBOFF:<dB>
    (พิมพ์คำสั่งเดียวกันใน Serial Monitor 115200 ได้ด้วย เลือก line ending เป็น Newline)
*/

#include <Arduino.h>
#include <Wire.h>

// ---------- เลือกโมดูลที่ใช้ (1 = ใช้, 0 = ไม่ใช้) ----------
// ชุดลดโมดูล: โหลดเซลล์ + HX711 + ไมค์ INMP441 + วงไฟ LED (+ ปุ่ม/บัซเซอร์ ต่อหรือไม่ต่อก็ได้)
#define USE_MPU 0   // MPU6050
#define USE_TFT 0   // จอสัมผัส TFT (ตั้ง 0 แล้วไม่ต้องติดตั้งไลบรารี TFT_eSPI)
#include <Preferences.h>
#include <BLEDevice.h>
#include <BLEServer.h>
#include <BLE2902.h>
#include <HX711.h>
#include <Adafruit_NeoPixel.h>
#include <driver/i2s.h>
#include <math.h>
#if USE_TFT
#include <TFT_eSPI.h>
#endif

// ---------- ขา ----------
const int PIN_HX_DT   = 16;
const int PIN_HX_SCK  = 4;
const int PIN_SDA     = 21;
const int PIN_SCL     = 22;
const int PIN_I2S_SCK = 14;
const int PIN_I2S_WS  = 15;
const int PIN_I2S_SD  = 32;
const int PIN_LED     = 5;
const int PIN_BUZZER  = 25;
// โมดูลบัซเซอร์ที่ใช้ทรานซิสเตอร์ PNP (9012/S8550) ดังเมื่อขา I/O = LOW → ตั้ง true
// ถ้าเป็นแบบ NPN (8050/9013) หรือบัซเซอร์เปล่า ดังเมื่อ HIGH → ตั้ง false
const bool BUZZER_ACTIVE_LOW = true;
#define BUZZER_ON  (BUZZER_ACTIVE_LOW ? LOW : HIGH)
#define BUZZER_OFF (BUZZER_ACTIVE_LOW ? HIGH : LOW)
const int PIN_BUTTON  = 27;
const int PIN_BATT    = 34;

const int NUM_LEDS = 12;   // NeoPixel Ring 12 (Cybertice L0219) — ถ้าใช้วง 16 ดวงให้แก้เป็น 16

// ---------- BLE UUID ----------
#define SERVICE_UUID  "7b1f0001-5c3a-4d8e-9a61-2f4b7c9e0a10"
#define PUNCH_UUID    "7b1f0002-5c3a-4d8e-9a61-2f4b7c9e0a10"
#define VOICE_UUID    "7b1f0003-5c3a-4d8e-9a61-2f4b7c9e0a10"
#define STATUS_UUID   "7b1f0004-5c3a-4d8e-9a61-2f4b7c9e0a10"
#define COMMAND_UUID  "7b1f0005-5c3a-4d8e-9a61-2f4b7c9e0a10"

// ---------- ค่าตั้งต้น (ปรับได้ผ่านคำสั่ง แล้วจำลง flash) ----------
float countsPerN   = 2000.0f;  // ต้องสอบเทียบด้วยคำสั่ง CAL:<กรัม>
float thresholdN   = 15.0f;    // แรงขั้นต่ำที่นับเป็นหมัด
float dbOffset     = 120.0f;   // INMP441: -26 dBFS @ 94 dB SPL → dBFS + 120 ≈ dB SPL
bool  calibrated   = false;

// ---------- อ็อบเจกต์ ----------
HX711 scale;
Preferences prefs;
Adafruit_NeoPixel ring(NUM_LEDS, PIN_LED, NEO_GRB + NEO_KHZ800);
#if USE_TFT
TFT_eSPI tft = TFT_eSPI();
#endif
BLECharacteristic *chPunch, *chVoice, *chStatus, *chCommand;

// ---------- สถานะ ----------
volatile bool bleConnected = false;
volatile bool cmdPending = false;
char cmdBuf[32];

bool running = false;
bool showForce = false;   // คำสั่ง SHOW เปิด/ปิดการพิมพ์ค่าแรงสดทาง Serial
long tareOffset = 0;

// หมัด
bool inPunch = false;
uint32_t punchStartMs = 0, lastHxMs = 0;
float peakN = 0, impulseNs = 0;
int lowCount = 0;
uint32_t impactMs = 0;          // จาก MPU6050
bool cueActive = false;
uint32_t cueMs = 0;
char cueHand = '-';                    // 'L' = มือซ้าย (ไฟส้ม), 'R' = มือขวา (ไฟฟ้า) — ให้ตรงกับสีบนจอเกม
const uint32_t CUE_TIMEOUT_MS = 1450;  // ไฟสัญญาณดับเองถ้าไม่ชกภายในเวลานี้ = LIGHT_LEAD + WINDOW ใน PunchRhythm.jsx

// เสียง
const int AUDIO_RATE = 16000;
int32_t audioBuf[256];
double sumSq = 0;
uint32_t sampleCount = 0;
float hpY = 0, hpXPrev = 0;
const float HP_A = 0.9444f;     // high-pass ~150 Hz ตัดเสียงตุบจากการกระแทก
float dbHistory[8] = {0};       // ค่า dB ย้อนหลัง 8 ช่วง (ช่วงละ 100 ms)
int dbIdx = 0;
float lastDb = 0;
uint32_t lastVoiceMs = 0;

void setRunning(bool r);

// อื่น ๆ
uint32_t lastStatusMs = 0, lastImuMs = 0;
uint32_t buzzerOffMs = 0, flashOffMs = 0;
bool lastBtn = HIGH;
uint32_t lastBtnMs = 0;

// จอ
float lastPeakN = 0, bestPeakN = 0;
int punchCount = 0;
bool uiStatsDirty = true;
int lastUiState = -1;
uint32_t lastUiMs = 0, lastUiHdrMs = 0, lastTouchMs = 0, lastTouchPollMs = 0;

// =====================================================================
// LED / buzzer
// =====================================================================
void ringFill(uint8_t r, uint8_t g, uint8_t b) {
  for (int i = 0; i < NUM_LEDS; i++) ring.setPixelColor(i, ring.Color(r, g, b));
  ring.show();
}

void ringIdle() {
  if (!running)       ringFill(0, 0, 10);     // ฟ้าหรี่ = รอ
  else if (cueActive) {
    if (cueHand == 'L') ringFill(150, 60, 0);  // ส้ม = ชกมือซ้าย
    else                ringFill(0, 50, 150);  // ฟ้า = ชกมือขวา
  }
  else                ringFill(20, 12, 0);    // เหลืองหรี่ = กำลังเล่น
}

void beep(uint16_t ms) {
  digitalWrite(PIN_BUZZER, BUZZER_ON);
  buzzerOffMs = millis() + ms;
}

// =====================================================================
// MPU6050 (อ่านรีจิสเตอร์ตรง ไม่ต้องใช้ไลบรารี)
// =====================================================================
const uint8_t MPU_ADDR = 0x68;

void mpuWrite(uint8_t reg, uint8_t val) {
  Wire.beginTransmission(MPU_ADDR);
  Wire.write(reg); Wire.write(val);
  Wire.endTransmission();
}

bool mpuInit() {
  Wire.begin(PIN_SDA, PIN_SCL, 400000);
  mpuWrite(0x6B, 0x00);   // ปลุก
  mpuWrite(0x1C, 0x18);   // ±16 g (2048 LSB/g)
  Wire.beginTransmission(MPU_ADDR);
  return Wire.endTransmission() == 0;
}

// คืนค่าความเร่งส่วนเกินจาก 1 g (หน่วย g)
float mpuReadExcessG() {
  Wire.beginTransmission(MPU_ADDR);
  Wire.write(0x3B);
  if (Wire.endTransmission(false) != 0) return 0;
  if (Wire.requestFrom(MPU_ADDR, (uint8_t)6) != 6) return 0;
  int16_t ax = (Wire.read() << 8) | Wire.read();
  int16_t ay = (Wire.read() << 8) | Wire.read();
  int16_t az = (Wire.read() << 8) | Wire.read();
  float g = sqrtf((float)ax * ax + (float)ay * ay + (float)az * az) / 2048.0f;
  return fabsf(g - 1.0f);
}

// =====================================================================
// I2S ไมค์ INMP441
// =====================================================================
void micInit() {
  i2s_config_t cfg = {};
  cfg.mode = (i2s_mode_t)(I2S_MODE_MASTER | I2S_MODE_RX);
  cfg.sample_rate = AUDIO_RATE;
  cfg.bits_per_sample = I2S_BITS_PER_SAMPLE_32BIT;
  cfg.channel_format = I2S_CHANNEL_FMT_ONLY_RIGHT;   // ทดสอบกับบอร์ดจริงแล้ว: LEFT ได้ 0 ตลอด (ถ้าเปลี่ยนบอร์ด/core แล้วได้ 0 ให้ลอง ONLY_LEFT)
  cfg.communication_format = I2S_COMM_FORMAT_STAND_I2S;
  cfg.intr_alloc_flags = ESP_INTR_FLAG_LEVEL1;
  cfg.dma_buf_count = 4;
  cfg.dma_buf_len = 256;
  cfg.use_apll = false;

  i2s_pin_config_t pins = {};
  pins.mck_io_num = I2S_PIN_NO_CHANGE;
  pins.bck_io_num = PIN_I2S_SCK;
  pins.ws_io_num = PIN_I2S_WS;
  pins.data_out_num = I2S_PIN_NO_CHANGE;
  pins.data_in_num = PIN_I2S_SD;

  i2s_driver_install(I2S_NUM_0, &cfg, 0, NULL);
  i2s_set_pin(I2S_NUM_0, &pins);
  i2s_zero_dma_buffer(I2S_NUM_0);
}

// อ่านข้อมูลเสียงที่มีอยู่ (ไม่รอ) แล้วสะสมค่า RMS
void micPoll() {
  size_t bytesRead = 0;
  i2s_read(I2S_NUM_0, audioBuf, sizeof(audioBuf), &bytesRead, 0);
  int n = bytesRead / sizeof(int32_t);
  for (int i = 0; i < n; i++) {
    float x = (float)(audioBuf[i] >> 8);          // 24-bit
    hpY = HP_A * (hpY + x - hpXPrev);             // high-pass
    hpXPrev = x;
    sumSq += (double)hpY * hpY;
    sampleCount++;
  }
}

// คำนวณ dB ทุก 100 ms
void micUpdateDb() {
  if (millis() - lastVoiceMs < 100) return;
  lastVoiceMs = millis();
  if (sampleCount == 0) return;
  double rms = sqrt(sumSq / sampleCount);
  sumSq = 0; sampleCount = 0;
  float dbfs = 20.0f * log10f((float)(rms / 8388608.0) + 1e-9f);
  lastDb = dbfs + dbOffset;
  if (lastDb < 0) lastDb = 0;
  dbHistory[dbIdx] = lastDb;
  dbIdx = (dbIdx + 1) % 8;

  if (running && bleConnected) {
    char out[32];
    snprintf(out, sizeof(out), "{\"db\":%.1f}", lastDb);
    chVoice->setValue(out);
    chVoice->notify();
  }
}

// dB สูงสุดใน ~600 ms ล่าสุด (ใช้จับเสียง "ฮึ้บ!" ตอนชก)
float recentPeakDb() {
  float m = 0;
  for (int i = 1; i <= 6; i++) {
    float v = dbHistory[(dbIdx - i + 8) % 8];
    if (v > m) m = v;
  }
  return m;
}

// =====================================================================
// โหลดเซลล์ / หมัด
// =====================================================================
void doTare() {
  ringFill(30, 30, 30);
  if (scale.wait_ready_timeout(1000)) tareOffset = scale.read_average(20);
  else Serial.println("HX711 not found: check DT=16, SCK=4, VCC, GND");
  ringIdle();
}

void doCalibrate(float grams) {
  // วางตุ้มน้ำหนักบนหน้าเป้าในแนวเดียวกับแรงชก ก่อนส่งคำสั่ง
  if (!scale.wait_ready_timeout(1000)) { Serial.println("HX711 not ready"); return; }
  long raw = scale.read_average(20);
  float newtons = grams / 1000.0f * 9.81f;
  if (newtons <= 0) return;
  float c = (raw - tareOffset) / newtons;
  if (fabsf(c) < 1.0f) return;    // ค่าผิดปกติ (ยังไม่ได้วางน้ำหนัก)
  countsPerN = c;
  calibrated = true;
  prefs.putFloat("cpn", countsPerN);
  prefs.putBool("cal", true);
  beep(200);
}

void finishPunch() {
  inPunch = false;
  int32_t reactMs = cueActive ? (int32_t)(punchStartMs - cueMs) : -1;
  char hand = cueActive ? cueHand : '-';
  cueActive = false;

  char out[160];
  snprintf(out, sizeof(out),
           "{\"t\":%lu,\"peakN\":%.1f,\"impulse\":%.2f,\"reactMs\":%ld,\"hand\":\"%c\",\"db\":%.1f}",
           (unsigned long)punchStartMs, peakN, impulseNs, (long)reactMs, hand, recentPeakDb());
  if (bleConnected) {
    chPunch->setValue(out);
    chPunch->notify();
  }
  Serial.println(out);

  lastPeakN = peakN;
  if (peakN > bestPeakN) bestPeakN = peakN;
  punchCount++;
  uiStatsDirty = true;
}

void hxPoll() {
  if (!scale.is_ready()) return;
  long raw = scale.read();
  uint32_t now = millis();
  float dt = lastHxMs ? (now - lastHxMs) / 1000.0f : 0.0125f;
  lastHxMs = now;

  float f = (raw - tareOffset) / countsPerN;
  if (showForce) Serial.printf("F=%.1f N  raw=%ld\n", f, raw);
  if (f < 0) f = 0;
  if (!running) return;

  if (!inPunch && f > thresholdN) {
    inPunch = true;
    // ถ้า MPU6050 เห็นการกระทบก่อนหน้าไม่เกิน 150 ms ใช้เวลานั้นแทน (แม่นกว่า)
    punchStartMs = (impactMs && now - impactMs < 150) ? impactMs : now;
    peakN = f; impulseNs = 0; lowCount = 0;
    beep(60);
    ringFill(150, 150, 150);   // กระพริบขาว = ชกโดน (ส้ม/ฟ้าใช้บอกมือแล้ว)
    flashOffMs = now + 150;
    if (bleConnected) {        // แจ้งทันที ให้ภาพบนจอไม่ต้องรอจนหมัดจบ
      char out[40];
      snprintf(out, sizeof(out), "{\"hit\":true,\"t\":%lu}", (unsigned long)punchStartMs);
      chPunch->setValue(out);
      chPunch->notify();
    }
  }

  if (inPunch) {
    if (f > peakN) peakN = f;
    impulseNs += f * dt;
    lowCount = (f < thresholdN * 0.5f) ? lowCount + 1 : 0;
    if (lowCount >= 2 || now - punchStartMs > 600) finishPunch();
  }
}

// =====================================================================
// แบตเตอรี่ / สถานะ
// =====================================================================
int batteryPercent() {
  int mv = analogReadMilliVolts(PIN_BATT) * 2;    // ตัวแบ่งแรงดัน 1:2
  int pct = map(mv, 3300, 4200, 0, 100);
  return constrain(pct, 0, 100);
}

void sendStatus() {
  if (millis() - lastStatusMs < 2000) return;
  lastStatusMs = millis();
  if (!bleConnected) return;
  char out[96];
  snprintf(out, sizeof(out), "{\"run\":%s,\"batt\":%d,\"cal\":%s,\"thrN\":%.1f}",
           running ? "true" : "false", batteryPercent(),
           calibrated ? "true" : "false", thresholdN);
  chStatus->setValue(out);
  chStatus->notify();
}

#if USE_TFT
// =====================================================================
// จอ TFT 320x240 (แนวนอน) — ใช้ตัวอักษรอังกฤษ เพราะฟอนต์ในไลบรารีไม่มีภาษาไทย
// =====================================================================
void uiStatic() {
  tft.fillScreen(TFT_BLACK);
  tft.fillRect(0, 0, 320, 30, TFT_NAVY);
  tft.setTextDatum(ML_DATUM);
  tft.setTextColor(TFT_WHITE, TFT_NAVY);
  tft.drawString("VOICE PUNCH", 8, 15, 4);
  tft.setTextColor(TFT_LIGHTGREY, TFT_BLACK);
  tft.drawString("LAST PUNCH (N)", 10, 74, 2);
  tft.drawString("BEST (N)", 210, 74, 2);
  tft.drawString("PUNCHES", 210, 124, 2);
  tft.drawString("VOICE (dB)", 10, 160, 2);
  tft.drawString("Tap screen or press button", 10, 222, 2);
  lastUiState = -1;
  uiStatsDirty = true;
  lastUiHdrMs = 0;
}

void uiHeader() {
  char b[20];
  snprintf(b, sizeof(b), "%s  %d%%", bleConnected ? "BLE" : "---", batteryPercent());
  tft.setTextDatum(MR_DATUM);
  tft.setTextColor(TFT_WHITE, TFT_NAVY);
  tft.setTextPadding(110);
  tft.drawString(b, 312, 15, 2);
  tft.setTextPadding(0);
}

void uiState() {
  int st = !running ? 0 : (cueActive ? 2 : 1);
  if (st == lastUiState) return;
  lastUiState = st;
  const char *txt[] = { "READY", "PLAYING", "PUNCH NOW!" };
  uint16_t col[] = { TFT_CYAN, TFT_YELLOW, TFT_GREEN };
  tft.setTextDatum(ML_DATUM);
  tft.setTextColor(col[st], TFT_BLACK);
  tft.setTextPadding(300);
  tft.drawString(txt[st], 10, 50, 4);
  tft.setTextPadding(0);
}

void uiStats() {
  if (!uiStatsDirty) return;
  uiStatsDirty = false;
  char b[16];
  tft.setTextDatum(TL_DATUM);
  tft.setTextColor(TFT_WHITE, TFT_BLACK);
  tft.setTextPadding(190);
  snprintf(b, sizeof(b), "%.0f", lastPeakN);
  tft.drawString(b, 10, 86, 6);              // ฟอนต์ 6 = ตัวเลขใหญ่ 48 px
  tft.setTextPadding(100);
  snprintf(b, sizeof(b), "%.0f", bestPeakN);
  tft.drawString(b, 210, 88, 4);
  snprintf(b, sizeof(b), "%d", punchCount);
  tft.drawString(b, 210, 136, 4);
  tft.setTextPadding(0);
}

void uiVoice() {
  float db = lastDb;
  int w = constrain((int)((db - 40.0f) * 300.0f / 60.0f), 0, 300);   // 40–100 dB เต็มแถบ
  uint16_t c = db >= 75 ? TFT_GREEN : (db >= 60 ? TFT_YELLOW : TFT_ORANGE);
  tft.fillRect(10, 175, w, 24, c);
  tft.fillRect(10 + w, 175, 300 - w, 24, TFT_DARKGREY);
  char b[12];
  snprintf(b, sizeof(b), "%.0f", db);
  tft.setTextDatum(MR_DATUM);
  tft.setTextColor(TFT_WHITE, TFT_BLACK);
  tft.setTextPadding(60);
  tft.drawString(b, 310, 160, 2);
  tft.setTextPadding(0);
}

void uiUpdate() {
  uint32_t now = millis();
  if (inPunch) return;              // ไม่วาดจอระหว่างหมัด เพื่อไม่ให้พลาดค่าแรง
  if (now - lastUiMs < 150) return;
  lastUiMs = now;
  uiState();
  uiStats();
  uiVoice();
  if (now - lastUiHdrMs > 2000) { lastUiHdrMs = now; uiHeader(); }
}

// แตะตรงไหนของจอก็ได้ = เริ่ม/หยุด (ไม่ต้องสอบเทียบจอสัมผัส)
void touchPoll() {
#ifdef TOUCH_CS
  uint32_t now = millis();
  if (now - lastTouchPollMs < 50 || now - lastTouchMs < 500) return;
  lastTouchPollMs = now;
  if (tft.getTouchRawZ() > 600) { lastTouchMs = now; setRunning(!running); }
#endif
}

#else
void uiUpdate() {}
void touchPoll() {}
#endif

// =====================================================================
// คำสั่งจากเว็บแอป
// =====================================================================
void setRunning(bool r) {
  running = r;
  if (r) { lastPeakN = 0; bestPeakN = 0; punchCount = 0; uiStatsDirty = true; }
  cueActive = false;
  inPunch = false;
  beep(r ? 120 : 250);
  ringIdle();
  lastStatusMs = 0;   // ส่งสถานะทันที
}

// ไฟสัญญาณ: เว็บแอปส่ง CUE:L / CUE:R ตามเวลา t ในไฟล์โน้ต (beatmap)
void startCue(char hand) {
  if (inPunch) finishPunch();   // ปิดหมัดเดิมก่อน
  cueHand = hand;
  cueActive = true;
  cueMs = millis();
  flashOffMs = 0;
  ringIdle();
}

void handleCommand(const char *c) {
  if (!strcmp(c, "START"))              setRunning(true);
  else if (!strcmp(c, "STOP"))          setRunning(false);
  else if (!strcmp(c, "TARE"))          doTare();
  else if (!strcmp(c, "SHOW"))          showForce = !showForce;
  else if (!strcmp(c, "CUE:L"))         startCue('L');
  else if (!strcmp(c, "CUE:R"))         startCue('R');
  else if (!strcmp(c, "CUE"))           startCue('R');   // แบบเก่า ไม่ระบุมือ
  else if (!strncmp(c, "CAL:", 4))      doCalibrate(atof(c + 4));
  else if (!strncmp(c, "THR:", 4))      { thresholdN = atof(c + 4); prefs.putFloat("thr", thresholdN); }
  else if (!strncmp(c, "DBOFF:", 6))    { dbOffset = atof(c + 6); prefs.putFloat("dbo", dbOffset); }
  lastStatusMs = 0;
}

class ServerCB : public BLEServerCallbacks {
  void onConnect(BLEServer *s) override { bleConnected = true; }
  void onDisconnect(BLEServer *s) override {
    bleConnected = false;
    BLEDevice::startAdvertising();
  }
};

class CommandCB : public BLECharacteristicCallbacks {
  void onWrite(BLECharacteristic *ch) override {
    String v = String(ch->getValue().c_str());   // ใช้ได้ทั้ง core 2.x และ 3.x
    v.trim();
    v.toUpperCase();
    strncpy(cmdBuf, v.c_str(), sizeof(cmdBuf) - 1);
    cmdBuf[sizeof(cmdBuf) - 1] = 0;
    cmdPending = true;   // ทำงานจริงใน loop() ไม่ทำใน callback
  }
};

void bleInit() {
  BLEDevice::init("VoicePunch-Pad");
  BLEDevice::setMTU(247);   // ค่าเดิม 23 ส่งได้แค่ 20 ไบต์ ทำให้ JSON ของหมัด (~80 ไบต์) ขาด
  BLEServer *server = BLEDevice::createServer();
  server->setCallbacks(new ServerCB());
  BLEService *svc = server->createService(SERVICE_UUID);

  chPunch  = svc->createCharacteristic(PUNCH_UUID,  BLECharacteristic::PROPERTY_NOTIFY);
  chVoice  = svc->createCharacteristic(VOICE_UUID,  BLECharacteristic::PROPERTY_NOTIFY);
  chStatus = svc->createCharacteristic(STATUS_UUID, BLECharacteristic::PROPERTY_NOTIFY | BLECharacteristic::PROPERTY_READ);
  chCommand = svc->createCharacteristic(COMMAND_UUID, BLECharacteristic::PROPERTY_WRITE);
  chPunch->addDescriptor(new BLE2902());
  chVoice->addDescriptor(new BLE2902());
  chStatus->addDescriptor(new BLE2902());
  chCommand->setCallbacks(new CommandCB());

  svc->start();
  BLEAdvertising *adv = BLEDevice::getAdvertising();
  adv->addServiceUUID(SERVICE_UUID);
  adv->setScanResponse(true);
  BLEDevice::startAdvertising();
}

// =====================================================================
// ปุ่ม
// =====================================================================
void buttonPoll() {
  bool b = digitalRead(PIN_BUTTON);
  if (b != lastBtn && millis() - lastBtnMs > 50) {
    lastBtnMs = millis();
    lastBtn = b;
    if (b == LOW) setRunning(!running);
  }
}

// =====================================================================
void setup() {
  Serial.begin(115200);
  pinMode(PIN_BUZZER, OUTPUT);
  digitalWrite(PIN_BUZZER, BUZZER_OFF);
  pinMode(PIN_BUTTON, INPUT_PULLUP);
  analogReadResolution(12);

#if USE_TFT
  tft.init();
  tft.setRotation(1);          // แนวนอน 320x240 (ถ้าภาพกลับหัวให้ใช้ 3)
  uiStatic();
#endif

  ring.begin();
  ring.setBrightness(60);      // ลดลงเพราะจอกินไฟเพิ่ม
  ringFill(0, 0, 10);

  prefs.begin("vpunch", false);
  countsPerN = prefs.getFloat("cpn", countsPerN);
  thresholdN = prefs.getFloat("thr", thresholdN);
  dbOffset   = prefs.getFloat("dbo", dbOffset);
  calibrated = prefs.getBool("cal", false);

  scale.begin(PIN_HX_DT, PIN_HX_SCK);
  delay(300);
  doTare();

#if USE_MPU
  if (!mpuInit()) Serial.println("MPU6050 not found");
#endif
  micInit();
  bleInit();
  beep(100);
  Serial.println("Voice Punch Pad ready");
}

void loop() {
  uint32_t now = millis();

  if (cmdPending) { cmdPending = false; handleCommand(cmdBuf); }

  // รับคำสั่งเดียวกันจาก Serial Monitor ได้ด้วย (ใช้ทดสอบก่อนมีเว็บแอป)
  if (Serial.available()) {
    String line = Serial.readStringUntil('\n');
    line.trim();
    line.toUpperCase();
    if (line.length()) {
      handleCommand(line.c_str());
      Serial.printf("OK %s | thrN=%.1f cpn=%.2f dbOff=%.1f run=%d\n",
                    line.c_str(), thresholdN, countsPerN, dbOffset, running);
    }
  }

#if USE_MPU
  // MPU6050 ทุก 2 ms
  if (now - lastImuMs >= 2) {
    lastImuMs = now;
    if (mpuReadExcessG() > 1.0f && !inPunch) impactMs = now;
  }
#endif

  hxPoll();
  micPoll();
  micUpdateDb();
  buttonPoll();
  touchPoll();
  sendStatus();
  uiUpdate();

  if (buzzerOffMs && now > buzzerOffMs) { digitalWrite(PIN_BUZZER, BUZZER_OFF); buzzerOffMs = 0; }
  if (flashOffMs && now > flashOffMs)   { flashOffMs = 0; ringIdle(); }
  if (cueActive && !inPunch && now - cueMs > CUE_TIMEOUT_MS) { cueActive = false; ringIdle(); }   // พลาดโน้ต
}
