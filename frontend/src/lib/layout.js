/**
 * Seat geometry.
 *
 * On a wide screen players sit around a full ellipse with "you" at the bottom,
 * the way they would around a real table.  On a narrow screen that ellipse is
 * taller than it is wide, so seats would collide with the cards in the middle;
 * there the opponents are spread along the top arc instead and the trick sits
 * below them.  Either way the local player is always at the bottom.
 */
const RAD = Math.PI / 180
const TOP_ARC_START = 202
const TOP_ARC_END = 338

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))

function point(angleDeg, rx, ry, cx = 50, cy = 44) {
  return {
    x: cx + rx * Math.cos(angleDeg * RAD),
    y: cy + ry * Math.sin(angleDeg * RAD),
  }
}

/** Angle for a seat, in screen degrees (90 = bottom = the local player). */
export function seatAngle(seat, mySeat, count, compact = false) {
  const rel = ((seat - mySeat) % count + count) % count
  if (rel === 0) return 90
  if (!compact) return 90 + rel * (360 / count)
  if (count === 2) return 270
  const span = TOP_ARC_END - TOP_ARC_START
  return TOP_ARC_START + (rel - 1) * (span / (count - 2))
}

/** Absolute position for another player's seat chip. */
export function seatStyle(seat, mySeat, count, compact = false) {
  const a = seatAngle(seat, mySeat, count, compact)
  const { x, y } = compact ? point(a, 33, 19, 50, 30) : point(a, 40, 33)
  // Keep chips off the rail even at the widest angles.
  return { left: `${clamp(x, compact ? 17 : 12, compact ? 83 : 88)}%`, top: `${y}%` }
}

/** Where a card played by this seat lands in the middle of the table. */
export function trickStyle(seat, mySeat, count, compact = false) {
  const a = seatAngle(seat, mySeat, count, compact)
  const { x, y } = compact ? point(a, 20, 16, 50, 60) : point(a, 20, 26, 50, 46)
  const tilt = Math.sin(a * RAD) * 6 + Math.cos(a * RAD) * 8
  return { left: `${x}%`, top: `${y}%`, '--tilt': `${tilt.toFixed(1)}deg` }
}
