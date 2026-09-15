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
/** Opponents that still fit shoulder to shoulder on one narrow-screen arc. */
const COMPACT_ROW_LIMIT = 5
/** Above this the table is drawn crowded: flatter, and with smaller chips. */
const CROWDED_FROM = 8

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

/** True once the table has enough players to need the tighter seat chips. */
export function isCrowded(count) { return count >= CROWDED_FROM }

// Keeps chips off the rail even at the widest angles.
function at({ x, y }, lo, hi) {
  return { left: `${clamp(x, lo, hi)}%`, top: `${y}%` }
}

/** Absolute position for another player's seat chip. */
export function seatStyle(seat, mySeat, count, compact = false) {
  const a = seatAngle(seat, mySeat, count, compact)
  if (!compact) {
    // A full table flattens its ellipse, so the two seats flanking you do not
    // dip into the cards played in the middle.
    return isCrowded(count) ? at(point(a, 44, 29), 11, 89) : at(point(a, 40, 33), 12, 88)
  }
  if (count - 1 <= COMPACT_ROW_LIMIT) return at(point(a, 33, 19, 50, 30), 17, 83)
  // More opponents than fit on one arc: zig-zag them onto two, so neighbours
  // are never side by side on the same line.
  const rel = ((seat - mySeat) % count + count) % count
  return rel % 2
    ? at(point(a, 38, 12, 50, 16), 13, 87)
    : at(point(a, 36, 15, 50, 40), 15, 85)
}

/** Where a card played by this seat lands in the middle of the table. */
export function trickStyle(seat, mySeat, count, compact = false) {
  const a = seatAngle(seat, mySeat, count, compact)
  const { x, y } = compact ? point(a, 20, 16, 50, 60) : point(a, 20, 26, 50, 46)
  const tilt = Math.sin(a * RAD) * 6 + Math.cos(a * RAD) * 8
  return { left: `${x}%`, top: `${y}%`, '--tilt': `${tilt.toFixed(1)}deg` }
}
