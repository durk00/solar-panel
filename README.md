# Solar Panel

A Chromebook page for William's solar system: the Victron Orion-Tr Smart and SmartSolar MPPT, two WattCycle 314 Ah smart batteries, and the Redodo charge controllers, read over Bluetooth straight from Chrome (Web Bluetooth). No app store, no server, no account.

**Read only.** Nothing here sends commands to a device or changes a setting.

## Step 1: the explorer (Dec 8, 2026)

`explorer.html` + `explorer.js` (its own page, so the dashboard can have index.html). It connects to one device at a time and records what it offers (services and characteristics), what it allows anyone to read, what it sends on its own for 20 seconds, and its public broadcast (where Victron's encrypted Instant Readout lives; needs Chrome's "Experimental Web Platform features" flag). **Copy the report** puts it all on the clipboard to send to Claude, who works out each device's protocol from it.

## Step 2 (next): the dashboard

Once the protocols are known: every battery's charge and cells, what each controller is making, and what the Orion is moving between banks, live on one screen.
