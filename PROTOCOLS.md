# What each device speaks (decoded Dec 8, 2026)

Found with the explorer (`explorer.html`), on William's gear. **Read requests only.** Nothing in this project may send a command that changes a setting.

## WattCycle 314 Ah batteries: JBD (Xiaoxiang) protocol

- Bluetooth names: `WTDH04SC02`, `WTaHdAZ2601271116`
- Service `0000fff0-…`: **notify `fff1`**, **write `fff2`** (write without response). The battery says nothing until asked.
- **Basic info:** send `DD A5 03 00 FF FD 77`. The reply arrives in several notifications and starts `DD 03 00 <len>`. Data, big-endian:
  - total voltage u16 ×10 mV (`05 2F` = 13.27 V)
  - current s16 ×10 mA, negative = discharging (`FF DC` = −0.36 A)
  - remaining capacity u16 ×10 mAh (`54 A9` = 216.73 Ah)
  - nominal capacity u16 ×10 mAh (`7A A8` = 314.00 Ah)
  - cycles u16 (`00 10` = 16)
  - production date u16, balance status low u16 and high u16 (bit per cell = balancing)
  - protection status u16 (0 = no alarms)
  - version u8
  - **RSOC u8 %** (`45` = 69 %)
  - FET u8 (bit0 charge on, bit1 discharge on; `03` = both on)
  - cell count u8 (`04`)
  - NTC count u8 (`04`), then each temperature u16 in 0.1 K (`0B 50` = 2896 → 16.5 °C / 61.7 °F)
  - …then extended fields
- **Cell voltages:** send `DD A5 04 00 FF FC 77`. Reply `DD 04 00 <len>` with u16 mV per cell (`0C F5 0C F8 0C F8 0C F9` = 3.317 / 3.320 / 3.320 / 3.321 V).
- Checksum: 0x10000 minus the sum of the bytes from the status byte through the data, big-endian, then `77`.
- It also answers Modbus 03 at address 1 (registers 0x0000…), but JBD is the documented one and matches the WattCycle app field for field.

## Redodo charge controllers: Renogy Rover (SRNE-style) Modbus

- Bluetooth names: `BT1`–`BT5`. Beken `BK-BLE-1.0` serial bridge.
- Service `0000ffe0-…`: **`ffe1`** is used to notify and to write (write-no-reply also on `ffe2`).
- Modbus RTU, **address 1**, function **03** only, CRC-16 (0xA001), low byte first.
- Registers `0x000A`×17 answered: product model `RO-MPPTCC2440` (24 V, 40 A MPPT), which is the Renogy Rover register map.
- Live data (Renogy Rover map, to be confirmed on the next run). The 34-register read came back blank through the bridge, so read in smaller pieces with ~3 s pauses:
  - `0x0100` battery SOC %, `0x0101` battery V ×0.1, `0x0102` charging A ×0.01, `0x0103` temps (controller high byte / battery low byte, °C)
  - `0x0104`–`0x0106` load V / A / W, `0x0107` panel V ×0.1, `0x0108` panel A ×0.01, `0x0109` panel W
  - `0x010B` min battery V today, `0x010C` max, `0x010D` max charge A, `0x010F` max charge W, `0x0113` charge Ah today, `0x0115` energy today (Wh)
  - `0x0120` low byte charging state (0 off, 1 activated, 2 MPPT, 3 equalizing, 4 boost, 5 float, 6 current limiting); `0x0121`–`0x0122` fault bits

**What Redodo actually does (confirmed Dec 8, 2026, 7:56 AM, Bank 2, against the Redodo app).** The block read from `0x0100`×10 does *not* follow the Renogy map above word for word:

| Word | Raw | Meaning | App showed |
|---|---|---|---|
| 0 | `000c` | 12, the system voltage | — |
| 1 | `0064` | 100, the controller's own % guess (not used) | — |
| 2 | `0084` | battery V ×0.1 = 13.2 V | 13.2 V |
| 3 | `003c` | charge current ×0.01 = 0.60 A | 0.5 A |
| 4 | `0007` | charge power = 7 W | 6 W |
| 5 | `1619` | temps: controller 0x16 = 22 °C, battery sensor 0x19 = 25 °C (`ff` = no sensor) | 25 °C |
| 6–8 | `0000` | load V / A / W (DC load off) | load off |
| 9 | `00f9` | panel V ×0.1 = 24.9 V | 23.4 V a few minutes earlier, climbing |

`0x010A`–`0x010D` read `0007 0003 0000 0002`, then `0009 0003 0000 0002`, then `000a 0004 0000 0002` (8:06 AM, app: 10 W, MPPT): **`0x010A` = panel W**, **`0x010B` = energy taken in today, Wh** (confirmed 11:38: Bank 2 read 692 at 11:36, the Redodo app said 701 Wh at 11:38; the morning's 3 and 4 were the first Wh), **`0x010D` low byte = charge stage** (2 = MPPT, same numbering as the Renogy list above). **Seen changing Dec 9, 10:55:** Bank 3 read `00c0 00bb 0000 0004` while the Redodo was on Boost at 14.3 V, so 4 = Boost is confirmed (2 = MPPT earlier). Float (5) and Off (0) not seen yet. Same moment, `0x010A` read 192 while the controller reported 3.25 A / 46 W into the battery, so 192 isn't live panel watts: William says nothing is on Bank 3's load port. **`0x010A` = peak charge watts today** (William confirmed it against the Redodo app, 11:07) (it rose 7, 9, 10 on a brightening morning, when peak and live are the same). To confirm: it should never drop during the day and should start over the next morning. **`0x0120`–`0x0122` read all zeros while charging on Redodo**, so the Renogy stage spot isn't used.

## Victron (Orion-Tr Smart 18 A, SmartSolar MPPT 100/30)

Not explored yet. These use Victron's documented **Instant Readout** BLE advertisement (manufacturer ID 0x02E1), AES-CTR encrypted with each device's key from VictronConnect. Listening needs Chrome's "Experimental Web Platform features" flag.

`0x010E`–`0x0117` (read raw, Bank 2 at 11:36): `0000 02ee 0009 3ed3 0000 01ac 0000 0000 0000 0000` — not decoded yet; possibly daily maxima and lifetime totals.
