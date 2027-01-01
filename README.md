# STREET RUSH

## Run it
- Best: open the folder in VS Code and use **Live Server**, or run `python -m http.server` here and visit http://localhost:8000
- Double-clicking `index.html` also works, but browsers block local image textures in 3D, so simpler built-in textures are drawn instead.
- To publish: upload the whole folder to Vercel, Netlify or GitHub Pages. No build step.

## Controls
A/D or Left/Right steer · W/Up accelerate · S/Down brake (hold while steering to drift) · Space nitro · Esc pause.
Touch devices get on-screen buttons and auto-accelerate (change it in Settings).

## Files
- `index.html`, `style.css`, `script.js` - the game
- `openworld.js` - the Open World free-roam mode
- `gfx.js` - lighting, shadows, fog, reflections and colour grading
- `assets/textures/`, `assets/ui/` - images (UI part and nitro icons are cropped from the supplied concept sheet)
- `assets/lib/three.min.js` - Three.js r149 (MIT licence included)

## Notes
- 3D cars, traffic and city are modelled in code in `script.js`; sound and music are synthesised there too.
- Progress is saved in LocalStorage.
- Balancing lives at the top of `script.js` (`CARS`, `CAREER`, `NIGHT`, `upgradeCost`).

## Graphics upgrade (v2)
- Realistic textured tyres (tread, sidewall lettering), 10-spoke alloy rims, drilled brake discs and calipers; wheels spin and blur with speed
- Detailed car body: door lines, handles, projector headlights, grille, number plates, interior, clear-coat paint, tinted glass
- Real-time sun shadows, daylight sky, haze, brick / concrete / glass buildings with shopfronts, trees, steel guard rails, worn asphalt
- Night mode keeps the lit windows, neon and wet-road reflections
- Textures regenerated in `assets/textures/` (road, buildings, building_*_lit, skyline, signs). Settings > Graphics > Low turns shadows off for slower phones.

## Graphics upgrade (v3)
- City junctions every 80 m with zebra crossings, stop lines, traffic lights, hydrants, bins, benches and bus shelters
- Each career district has its own time of day: Downtown (day), Neon Bay (sunset), Iron Docks (overcast), Skyline Loop (morning), Midnight Crown (dusk)
- Cars: tapered carbon splitter, airfoil wing with endplates, carbon wheel-arch trims, slatted side vents, rounded mirrors
- Colour grading, chromatic edge fringe and contrast curve in post-processing

## v4
- On-screen driving buttons now appear only on touch devices (phones/tablets). Desktop uses keyboard only.
- Mobile: glossy steer/brake buttons, nitro button with a live charge ring, haptic vibration on press.

## v5
- Sharper rendering on phones (pixel-budget resolution, no MSAA on high-density screens, mild sharpen); radial motion blur is off on touch devices
- Link preview image (`assets/og-image.jpg`) and new SR icon instead of the coin; the og:image URL in index.html points to street-rushbj.vercel.app, change it if your domain differs
- Road decorations are hidden inside tunnels

## v6 graphics
- PBR normal and roughness maps (generated from the colour textures) for the road, buildings and walls
- Soft shadows (Poisson-disc PCF), including trees, poles and rails
- HDR sky lighting per time of day, generated in code (no .hdr file to download)
- Planar road reflection (High quality only)
- Ground haze, sun glow in the fog and lamp light shafts at night (a fog/shaft approximation, not ray-marched)
- Light particles: dust motes by day, tyre spray at night; rain stays in Night mode only
- Colour grade per time of day

## v7 cars
- Fixed: rival cars were stacked on the player's car until "GO!"
- Seven imported 3D cars (decimated, textures resized) in `assets/cars/`
- Cars are unlocked with coins; change `price` in `CARS` (script.js) to alter that

## 3D model credits (keep these if you publish the game)
| Car | Author (Sketchfab) | Licence |
|---|---|---|
| 2010 Citroen DS Survolt | Ddiaz Design | CC BY-NC-SA 4.0 |
| Lotus E-R9 Concept | kevin (sohyalebret) | CC BY 4.0 |
| LB-Silhouette WORKS GT-R R35 | SIU Car Garage | CC BY-NC 4.0 |
| Volkswagen I.D.R | tulex_art | CC BY 4.0 |
| McLaren F1 1993 | Alex.Ka. | CC BY-NC 4.0 |
| McLaren 720S GT3 | Dave Love | CC BY 4.0 |
| Porsche 992 GT3 R | Dave Love | CC BY 4.0 |
| Porsche 911 Carrera 4S (player and road traffic) | Karol Miklas | CC BY-SA 4.0 |
| Oak trees | DJMaesen | CC BY 4.0 |
| Mighty Oak Trees | Jagobo | CC BY 4.0 |

NC = non-commercial use only. Source links are at the top of each file in `assets/cars/`.

## v8
- Road traffic sedans and SUVs are now 911 Carrera 4S road cars in everyday colours (vans and trucks stay)
- Porsche 911 4S is a free playable car
- Oak trees and shrubs (instanced) replace the round placeholder trees

## v9 Open World
Game Modes > Open World. Steer left/right to turn anywhere; S/Down brakes, hold it to reverse; Space is nitro. On phones the car accelerates by itself when Auto accelerate is on.

## v10
- Drift: hold Shift (or X) / the DRIFT button while steering. Smoke and tyre marks; in Open World a long drift pays coins
- Settings: Menu theme (Dark/Light) and Open World time (Day/Night)

## v11
- Camera views (C / CAM): chase, far, driver, top
- Horn (H); each car has its own engine note
- Neon underglow per car in the Garage
- Open World jobs (M / JOB): delivery, taxi, checkpoint run. Police chase (P / POLICE)
- Open World damage: hard hits lower the health bar; stop in a car park to repair

## v12
- Settings Day / Night applies to every mode (rain only in Night Challenge)
- New CAR RACING mode: all cars, no traffic, 3 km
- Phantom RS, Solaris X and Apex Hyper removed; all other cars are free
- Warmer light, deeper shadows and road reflections by day

## v13
- MOUNTAIN PASS: a winding sunset race track with hairpins, climbs and descents, bridge over a gorge, tunnel, waterfalls, grandstands and 8 rivals (mountain.js)

## v14
- Mountain Pass: textured grass and rock slopes, pine forests, grass tufts, shaded mountain ranges with snow, layered clouds, lit night road
- Every mode now shares one day look and one night look

## v15
- The mountain race is now CAR RACING; the straight-road racing mode is removed
- Tunnel rebuilt: open mouth (fixes the wall across it), stone portals, mountain on top, lit interior
- Boost pads, rival boosters, neon gates, hot-air balloons; higher top speed and stronger nitro in all modes

## v16
- Car Racing track is longer: a city section and a second mountain climb
- City towers with shopfronts, hillside houses, ferris wheel, windmills, fireworks at the finish

## v17
- Car Racing is now a motorway: four lanes, street lights on both sides, overhead green boards, flowers and undergrowth
- Version tag on the menus, and ?v= on scripts so browsers do not keep old files

## v18
- Glossier car paint with sharper reflections; brighter default colours for the 911, F1, E-R9 and the rivals
- Day: blue sky, clearer distance, greener hills, coloured tree groves along the motorway

## v19
- Splat-mapped terrain (grass, dirt, sand, snow, rock), animated water with new lakes, Poisson-disk scatter, wind in plants, raymarched clouds (High quality only)
- Night: neon signs and wet-look road in the city parts of Car Racing and Open World

## v20
- Car Racing has the wet, mirroring road of Night Challenge along the whole route (High quality; no rain)
- Open World mode removed

## v21
- Car Racing: the wet mirroring road is now only in the city section; the rest of the route is dry

## v22
- McLaren 720S GT3 is the starting car; closer camera, body pitch and roll, night headlights
- Day: less glow and saturation, plain steel barriers

## v23
- Rivals are faster, accelerate harder and use their boosters far more often
- VORTEX GT now uses a real 3D body; sharper, lit, snow-capped mountains and ridged slopes

## v24
- Car Racing is now a closed circuit (about 4 km a lap); the race is 3 laps, with a LAP counter and FINAL LAP message.
- More natural look: calmer grass and sky, rockier mountains, smooth boulders, gabled houses, natural tree colours, fewer flowers, steel bridge and stand roofs, softer tyre wear.
- Balloons removed; neon gates and wheel lights show only at night.

## v25
- CAR RACING now opens a map picker with 4 circuits: Alpine City Circuit, Frozen Fjord Pass, Lakeside Grand Prix, Desert Speedway. All are 3 laps.
- The three new maps are in `assets/maps/`, loaded only when chosen. Thumbnails: `assets/ui/map_*.jpg`.

### Map credits and rights
- "gt racing - scandinavia mountains" and "laguna seca" by amogusstrikesback2 (Sketchfab), listed as CC BY 4.0. They appear to come from the commercial game GT Racing, so the uploader may not have had the right to license them. Check this before publishing or earning from the game.
- "Race Track (23mb glb)" by cemal (Sketchfab), Sketchfab Standard licence: may be used inside a game, not redistributed as a model.

## v26
- The first CAR RACING road is back as a 5th map, DOWNTOWN RUSH: straight city road, no traffic, 8 rivals, 3 laps of 1.5 km.

## v27
- VORTEX GT removed (it used the same body as the Porsche 911 4S). Saved games move to the 911.
- New car: Lamborghini Terzo Millennio. Model "lamborghini terzo millenio" by amogusstrikesback2
  (https://sketchfab.com/3d-models/lamborghini-terzo-millenio-a5a24cc6f18a4a2ab3bc182704649b43),
  listed as CC BY 4.0, modified (decimated, textures resized). The uploader also posts game-extracted
  assets, so check its origin before any commercial use.
- Alpine City Circuit: finer asphalt with rubber lines and cracks, corrugated steel barriers, tyre
  barriers on tight bends, muted trees/grass/rock, fewer street lamps.
- Daytime colour grade is less yellow (all modes).

## v28
- Downtown Rush removed. CAR RACING has four tracks.
- CAR RACING races are now 2 laps.
- Frozen Fjord, Lakeside and Desert Speedway: steel barriers, tyre barriers on tight bends, street
  lamps, trackside boards, grass, boulders, extra trees and richer ground colour.
- Fixed a piece of fjord scenery that poked through the road.

## v29
- The car only moves while GAS is held (auto accelerate is off; it can be switched back on in Settings).
- CAR RACING has free steering: the car keeps its own heading, so every turn has to be steered and
  braked for. Barrier hits cost more speed. Rivals were retuned to match.
- Fjord, Lakeside, Desert: planar road reflection, mist, light beams under the street lamps at night.

## v30
- The GAS button is now a RACE pedal beside the BRAKE pedal; NITRO moved up.
- New scenery: trackside flags and hot-air balloons (Fjord, Lakeside, Desert); snow banks and log
  cabins (Fjord); houses and flower patches (Lakeside); cacti, red mesas and rock arches (Desert).

## v31
- NITRO booster sits directly on top of the RACE pedal.
- Fjord, Lakeside, Desert: detailed distant mountains, deeper sky with cloud banks, catch fencing on
  the straights, forest belts further out, less glare on the road.

## v32
- Fjord: moving ski lift, village church, frozen ponds, northern lights at night.
- Lakeside: lakes with sailing boats and jetties, lighthouse.
- Desert: oases with date palms, nodding oil pumps, tumbleweeds.
- All three: a helicopter and flocks of birds.

## v33
- Car physics (CAR RACING): spring-damper body roll, pitch and bounce; barrier hits scrub speed, bounce the car and shake the camera; car-to-car contact passes momentum both ways; kerb rattle; vibration on phones that support it.
- Procedural PBR materials (wood, plaster, stone, shingles, snow, rock, bark, cactus) and soft contact shadows on scenery.
- Balloons, tumbleweeds, neon arches (imported maps) removed or toned down.

## v34
- Photo textures (grass, rock, sand, snow, stone, bark) on terrain, mountains and scenery: assets/textures/real.js, taken from the imported map models credited above (Race Track by cemal, GT Racing Scandinavia Mountains).
- Pines rebuilt with fine needles and uneven branches; noise-built clouds; fainter road cracks; lake-map striped tents turned plain.

## v35
- Clouds drawn inside the sky shader (no flat cloud cards); embossed, hazed mountain slopes; rock on steep banks of imported maps.
- Stacked rubber tyre barriers; date palms rebuilt; stones and reeds around ponds; wooden church door; cacti and the fjord map's cloud cards removed.

## v36
- Rounded/chamfered edges on box-built scenery; modular concrete barrier blocks, rail reflectors and window frames.
- Shared surface treatment (procedural dirt and rain streaks, roughness variation, bump) on plain materials.
- Screen-space ambient occlusion (High quality only); skid-mark and oil-stain decals on the road.

## v37
- CAR RACING road is four lanes (20 m) with a double centre line; wider tunnel and scenery moved back.
- Stability assist: the car takes up most of a bend, settles when you let go, limits its sideways speed and eases off the barrier. Gas, braking and lane choice stay manual; tight bends still want steering.
- Softer car-to-car knocks; too much speed in a bend now washes off; rivals corner faster.

## v38
- The car now follows bends by itself, with nose, front wheels and body lean showing the turn; steering chooses the line. Sideways movement fades out before the barrier, and hands-off driving eases round a slower car ahead.

## v39
- Follow-the-road driving and the slow-car dodge removed: the buttons steer. A light assist takes up part of a bend and saves a slow drift into the barrier; a fast approach, or steering into the wall, still crashes.

## v40
- Wider road (about 23 m, four lanes).
- Road-side lighting: LED edge strips, low bollard lights, more street lamps, on all maps, day and night.

## v41
- No auto turn: the car no longer follows bends by itself. The wheel centres on straights only.
- The only assist is at the road sides: the car is saved just before it would hit the barrier (costs a little speed).

## v42
- Frozen Fjord: removed the broken rock arch that hung over the road (you could see through it).
- Slower cars: your car about 190-200 km/h, up to 250 with booster; rivals a little slower than you. 250 is a hard cap.

## v43
- Frozen Fjord: the thin, broken hills from the imported model are replaced by one unbroken snow terrain with mountains; trees moved onto it.
- Lake, Desert and Alpine checked along the whole lap.

## v44
- Career mode removed from Game Modes (Car Racing, Endless Traffic and Night Challenge remain).

## v45
- Endless Traffic removed from Game Modes (Car Racing and Night Challenge remain).

## v49
- Camera views removed: one view only, behind the car (no inside view, no CAM button).
