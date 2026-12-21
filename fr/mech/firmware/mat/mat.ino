// Football Roulette electronic mat: controller firmware (ESP32-S3, Arduino core)
//
// 8 pads. Each pad has:
//   - a 1 kg bar load cell on an HX711 amplifier board (counts the chips by weight)
//   - an MFRC522 ("RC522") NFC reader (reads the player marker under the stack)
//
// About 4 times a second it prints one line over USB serial at 115200 baud:
//   {"w":[raw0,...,raw7],"t":["04A1B2C3","",...]}
// "w" is each pad's raw scale reading. "t" is the marker tag on each pad, or "" for none.
// The web page (fr/mech/pads.html) does all zeroing, calibration and counting, so this
// sketch never needs to change when chips or markers change.
//
// Libraries: "MFRC522" by GithubCommunity (miguelbalboa). The HX711s are read directly
// below so that all 8 share one clock pin and are sampled at the same instant.
//
// NOT YET RUN ON HARDWARE. Pin numbers are a starting point for an ESP32-S3 DevKitC-1;
// change them to match your wiring. Avoid GPIO 0, 3, 19, 20, 45, 46 and the flash pins.

#include <SPI.h>
#include <MFRC522.h>

const int PADS = 8;

// HX711: one shared clock, one data pin per pad
const int HX_SCK = 4;
const int HX_DOUT[PADS] = {5, 6, 7, 15, 16, 17, 18, 8};

// RC522: shared SPI bus and reset, one chip-select pin per pad
const int SPI_SCK = 12, SPI_MISO = 13, SPI_MOSI = 11;
const int RC_RST = 14;
const int RC_SS[PADS] = {10, 9, 21, 47, 48, 38, 39, 40};

MFRC522 rfid[PADS];
String tagOn[PADS];          // last tag seen on each pad
uint8_t tagMiss[PADS];       // polls in a row with no answer
long raw[PADS];

// Read all HX711s at once. Returns false if any is not ready yet.
bool readScales() {
  for (int i = 0; i < PADS; i++) if (digitalRead(HX_DOUT[i]) == HIGH) return false;
  unsigned long v[PADS] = {0};
  noInterrupts();
  for (int b = 0; b < 24; b++) {
    digitalWrite(HX_SCK, HIGH); delayMicroseconds(1);
    for (int i = 0; i < PADS; i++) v[i] = (v[i] << 1) | (digitalRead(HX_DOUT[i]) ? 1 : 0);
    digitalWrite(HX_SCK, LOW); delayMicroseconds(1);
  }
  // one more pulse selects channel A at gain 128 for the next reading
  digitalWrite(HX_SCK, HIGH); delayMicroseconds(1); digitalWrite(HX_SCK, LOW);
  interrupts();
  for (int i = 0; i < PADS; i++) {
    long s = (long)v[i];
    if (s & 0x800000) s |= ~0xFFFFFFL;   // sign-extend 24 bits
    raw[i] = s;
  }
  return true;
}

// Ask one reader whether a tag is on its pad. Readers take turns so their fields don't clash.
void pollTag(int i) {
  MFRC522 &r = rfid[i];
  r.PCD_AntennaOn();
  byte atqa[2]; byte len = sizeof(atqa);
  // WUPA wakes a tag that is still sitting there, so a resting marker keeps answering
  if (r.PICC_WakeupA(atqa, &len) == MFRC522::STATUS_OK && r.PICC_ReadCardSerial()) {
    String id = "";
    for (byte k = 0; k < r.uid.size; k++) { if (r.uid.uidByte[k] < 16) id += "0"; id += String(r.uid.uidByte[k], HEX); }
    id.toUpperCase();
    tagOn[i] = id; tagMiss[i] = 0;
    r.PICC_HaltA();
  } else if (++tagMiss[i] >= 3) {       // gone only after 3 misses, so one bad read doesn't drop it
    tagOn[i] = ""; tagMiss[i] = 3;
  }
  r.PCD_AntennaOff();
}

void setup() {
  Serial.begin(115200);
  pinMode(HX_SCK, OUTPUT); digitalWrite(HX_SCK, LOW);
  for (int i = 0; i < PADS; i++) pinMode(HX_DOUT[i], INPUT);
  for (int i = 0; i < PADS; i++) { pinMode(RC_SS[i], OUTPUT); digitalWrite(RC_SS[i], HIGH); }
  SPI.begin(SPI_SCK, SPI_MISO, SPI_MOSI);
  for (int i = 0; i < PADS; i++) {
    rfid[i].PCD_Init(RC_SS[i], RC_RST);
    rfid[i].PCD_AntennaOff();
    tagOn[i] = ""; tagMiss[i] = 3;
  }
}

void loop() {
  static unsigned long last = 0;
  static long sum[PADS]; static int n = 0;
  if (readScales()) { for (int i = 0; i < PADS; i++) sum[i] += raw[i]; n++; }   // average between reports
  if (millis() - last >= 250 && n > 0) {
    last = millis();
    for (int i = 0; i < PADS; i++) pollTag(i);
    String out = "{\"w\":[";
    for (int i = 0; i < PADS; i++) { out += String(sum[i] / n); if (i < PADS - 1) out += ","; sum[i] = 0; }
    out += "],\"t\":[";
    for (int i = 0; i < PADS; i++) { out += "\"" + tagOn[i] + "\""; if (i < PADS - 1) out += ","; }
    out += "]}";
    Serial.println(out);
    n = 0;
  }
}
