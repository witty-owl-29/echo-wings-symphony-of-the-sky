[![make.fun · best-flight-game-20261220-1200](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/witty-owl-29/echo-wings-symphony-of-the-sky/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/witty-owl-29/echo-wings-symphony-of-the-sky/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

Entry for make.fun's [best flight game bounty](https://make.fun/bounty/best-flight-game-20261220-1200).

# ECHO WINGS — Symphony of the Sky

**Golden hour over the bay. Fly solo. Build your squadron.**

A 3D aerobatic airshow game built for make.fun's *Make the best flight game*
bounty (`best-flight-game-20261220-1200`).

## The signature mechanic: ECHO FLIGHT

Every performance pass you fly is recorded at 25 samples/second — position,
orientation quaternion, velocity, throttle, RPM, control surfaces, smoke
state and colour. On the next pass your previous aircraft returns as an
**Echo**, replaying your exact recorded line, while you fly a new colour
beside it: crimson, azure, gold, emerald, violet. Hold the gold formation
slot for synchronization points, thread the course rings, paint coloured
smoke, and finish with a grand-finale replay of the whole squadron flying
your own trajectories together.

## The decision system: SHOW CONDUCTOR

Every few seconds the conductor deals three scored calls (Crescendo Climb,
Whisper Pass, Mirror Slot, Ember Dive, Ribbon Weave, Still Air, Lantern Run,
Throttle Discipline). Each card's reward, fit % and risk multiplier are priced
live from fuel, smoke, altitude, speed, damage and formation sync, so the
right pick changes with the flight. Press **1/2/3** (or tap a card) to accept:
hold its condition inside the countdown to bank points × combo, lift the crowd
and raise the combo — let the window lapse and crowd/combo fall. Progress,
pricing and payout all read the same simulated state the instruments show.
A live **show-radio log** (118.70) narrates the same event stream — tower
clearances per pass, conductor calls accepted/completed/missed, scored
maneuvers with combo, and the grand-finale call — keeping the last three
transmissions on the HUD.

## Features

- Quaternion arcade-aerodynamic flight: loops, barrel rolls, inverted and
  knife-edge flight, stall, wind, boost, fuel and damage decisions
- Real maneuver detection (Full Loop, Barrel Roll, Split-S, Knife Edge,
  Inverted, Vertical Climb, Precision Pass, Formation Roll, Perfect Formation)
- Live judges — Technique / Artistry / Synchronization — scored from actual
  gameplay, combo ×1–×5, crowd excitement with confetti
- Azure Bay at sunset: amber-to-dusky-violet sky shader with a low sun,
  deep blue dusk sea with a gold sun-glitter path and breathing foam line,
  ridge-textured olive mountains, warm concrete city with three windowed
  facade families, varied roofs, balconies, rooftop plant, glowing windows,
  promenade lamps on real poles, floodlit
  airshow stadium with crowd + live LED scoreboard, runway edge lights,
  hangars, control tower, suspension bridge, balloons, boats, lighthouse,
  layered faceted trees and pines
- SWIFT S1 aerobatic aircraft: slim elliptical fuselage, panel seams and
  wing panel lines, exhaust stains, formation lights, pivoted control
  surfaces, tinted bubble canopy, prop-blur disc with tip arc,
  animated pilot (blinking, head tracking the formation, hands on the
  stick, cream scarf streaming in the slipstream)
- Coloured display smoke as thick billowing soft puffs over a dense core
  ribbon, swelling and dissolving with age in five dusk colours
- Real analog six-pack (airspeed with colour arcs, altimeter, attitude,
  heading compass, vertical speed, RPM with redline) plus full digital
  instruments, all derived from the simulated state: airspeed,
  altimeter, VSI, artificial horizon, heading, G-force, RPM, throttle, smoke,
  fuel + fuel flow + endurance, angle of attack, stall margin, wind
  speed/direction, engine temperature, boost heat, slip, damage, next-ring
  distance/bearing, Echo gap + sync trend — plus a live 3D cockpit
  dashboard in brushed dark metal with amber backlighting, mounted on the
  coaming with side consoles, readable from the pilot's seat
- Showground density: striped display-line pylons, sweeping dusk searchlights,
  crowd-line flags, stadium, runway, bridge, boats, balloons, lighthouse
- Quick Show (3 aircraft), Championship (5 aircraft + medals), Free Flight,
  Workshop upgrades/customisation that change the flight model, settings
  (Low–Ultra), replay director with seek/speed/multi-camera, persistent save
- Desktop keyboard/mouse and touch (joystick, throttle, buttons)

## Controls

A/D roll · W/S pitch · Q/E rudder · SHIFT/CTRL throttle · SPACE smoke ·
B boost · 1/2/3 accept a Conductor call · C camera · F level assist ·
P pause · R retry pass

## Run

Serve `game/` with any static HTTP server and open `index.html`.
No network requests; Three.js is vendored under `game/vendor/`.

## License

MIT — see `LICENSE`. Three.js is MIT-licensed by its authors.
