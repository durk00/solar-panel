# Solar Panel

**A cockpit for a home solar system, right in Chrome. No app, no account, no server, nothing to install.**

Solar Panel reads a home solar and battery system over Bluetooth, straight from Chrome on a Chromebook, and puts it all on one screen: how much is in each battery bank, what the panels are bringing in, what's moving between banks, and how long the house can run if the sun doesn't come out.

It's built for a real 12-volt system: LiFePO4 battery banks, MPPT charge controllers, and a DC-to-DC charger that moves charge between banks. That system has run for more than ten years, through central Pennsylvania winters. The gear came from different makers, each with its own phone app, and none of them talk to each other. This puts them in one place.

## Read only, by design

Solar Panel **never sends a command to a device and can't change a setting.** It only listens to what the gear reports. Bluetooth reaches a few dozen feet, and Chrome makes the person at the keyboard pick each device by hand, so having the link doesn't let anyone reach anyone's equipment.

## What it reads

- **Victron** (Orion-Tr Smart DC-DC charger, SmartSolar MPPT): live readings from Victron's documented Instant Readout broadcast. Each device needs its encryption key, typed in once and kept only on that Chromebook.
- **WattCycle smart LiFePO4 batteries**: charge, voltage, current, temperatures and, where the battery shares them, every cell's voltage.
- **Redodo charge controllers**: as much as their protocol gives up.

## The pages

- **`index.html`: the console.** The main screen, a dark, game-style dashboard: one big "how long can I run" readout, an analog gauge for each bank, a sun meter, and quiet status lamps that only light up when something needs attention. (In progress.)
- **`explorer.html`: the explorer.** A read-only tool that connects to one device at a time and writes down what it offers and what it says, so its protocol can be worked out. Tap **Pick a device** for each piece of gear, then **Copy the report**.

## Ask for readings

The Redodo controllers and WattCycle batteries say nothing until asked, just like with their phone apps. With **Also ask for readings** ticked, the explorer sends them read requests only: Modbus function 03, the JBD-style read (0xA5) and the Daly-style status queries (0x90–0x98). Every message comes from a fixed list in `asking.js`, and each one is checked again right before it's sent. The file has no code that builds a settings command.

## Use it

Chrome on a Chromebook (or Chrome on Windows, Mac or Android), near the gear. Web Bluetooth doesn't exist in Safari, so iPhones and iPads can't run it. Close the makers' phone apps first, because most of this gear only takes one Bluetooth connection at a time. For Victron's broadcast readings, turn on **Experimental Web Platform features** once at `chrome://flags`.

---

Built by William Durkalec Jr., with Claude.
