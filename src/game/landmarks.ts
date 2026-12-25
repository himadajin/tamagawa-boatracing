// Route coordinates are metres from the start of a waterway. The 60 m sampling
// grid is for streaming only, not for scaling buildings or bridge spans.
// The dial's right edge is on the line, not its axis. Solve its bearing
// from a spot on the course centreline 40 m before the flying start.
export const START = { at: 66, inside: -13.3, bank: 32, height: 2.44, radius: 1.5, setback: 4 }
export function clockSite() {
  const { at, radius, inside, bank, height, setback } = START
  const x = bank - setback
  const aim = (bank + inside) * 0.5
  let z = -at
  let yaw = 0
  for (let step = 0; step < 6; step++) {
    yaw = Math.atan2(aim - x, 40 - at - z)
    z = -at + radius * Math.sin(yaw)
  }
  return { x, y: height, z, yaw }
}

// Fictional service crossing on the escape channel. The real course is landlocked.
export const ACCESS = { at: 279, width: 3.2, height: 5.68, span: 34 }
// Distances upstream of the boundary where the arriving traffic starts
// its clock. Also used by the frame-stepped visual tests.
export const TRAFFIC_LEAD = { river: 80, airport: 47, suez: 32 }
export const RAIL = { at: 270, pierX: -9.3, span: 56.75, length: 344.75, deck: 9.94 }
// Widebody envelope, stations measured aft from the nose. The full set
// of general dimensions and tyre footprints is referenced in docs/ART.md.
export const WIDEBODY = {
  length: 56.72,
  span: 60.12,
  height: 16.92,
  width: 5.77,
  fan: 17.76,
  engineSpacing: 19.81,
  noseGear: 5.41,
  wheelbase: 22.78,
  track: 9.8,
  bogie: 1.46,
  tyreSpacing: 1.3,
}
export const CANAL = [
  { at: 106, length: 81.2, width: 9, height: 6.7 },
  { at: 361, length: 52, width: 11.2, height: 6.16 },
]
export const RAINBOW = { at: 455, length: 798, span: 570, height: 126, clearance: 52, axis: 53, yaw: -0.138 }
// About 2.98 km from the centre of the main span to the communications tower.
export const SHIBA = { range: 2980, east: 77, height: 333, footing: 80, main: 150, top: 250, mast: 270 }
export const RIALTO = { at: 616, span: 28, rise: 7.5, width: 22 }
export const SUEZ = { at: 918, span: 404, height: 154, clearance: 70, width: 313, axis: 121 }
export const FALLS = { brink: 86, rapid: 326, height: 57, crest: 670 }

// Short-sea container ship. Operational draft depends on the cargo load.
export const FEEDER = { length: 168.11, beam: 26.8, depth: 14, draft: 9.6 }
