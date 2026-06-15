/**
 * renderer.ts
 * -----------
 * All HTML Canvas drawing lives here, fully decoupled from React and from the
 * simulation. It reads state but never changes it.
 *
 * The environment is a *pseudo-3D* room: a back wall plus a full-width
 * perspective floor that fills the whole area from the horizon down to the
 * camera (bottom of the screen).
 *
 * Coordinates (all transient view state):
 *   - `lat`     : the pet's lateral position in floor "lane" units.
 *   - `z`       : the pet's distance from the camera (0 = right here, large =
 *                 far toward the horizon).
 *   - `scroll`  : accumulated LATERAL offset — scrolls the grid + poop like a
 *                 hamster wheel once the pet reaches a side edge.
 *   - `zScroll` : accumulated DEPTH offset — does the same thing front-to-back,
 *                 so walking past the near/far band keeps the floor flowing.
 *
 * A single perspective factor `t` (1 near .. 0 at the horizon) drives screen
 * position AND scale for every object, so everything stays consistent. This is
 * all 2D canvas math — no 3D library.
 */

import type { PetState } from './petState'

/** The pet's location + the world scroll offsets. */
export interface PetPosition {
  /** Lateral position in lane units (clamped to a visible band). */
  lat: number
  /** Distance from the camera (clamped to a visible band). */
  z: number
  /** Accumulated lateral grid/poop scroll (hamster wheel, left/right). */
  scroll: number
  /** Accumulated depth grid/poop scroll (hamster wheel, forward/back). */
  zScroll: number
  /** Facing, left (-1) .. right (+1) — which way the pet is turned sideways. */
  faceX: number
  /** Facing, away/back (-1) .. toward camera/front (+1). */
  faceZ: number
}

/** Reference size the pet artwork was authored at; the scale baseline. */
const REF_SIZE = 360
/** Where the floor meets the back wall, as a fraction of canvas height. */
const HORIZON_FRAC = 0.4
/** Perspective strength — higher = stronger foreshortening with depth. */
const FOV_K = 0.18
/** Spacing between grid lanes, in world lane units. */
const LANE_SPACING = 1

const C = {
  skyTop: '#0d1430',
  skyBottom: '#27315a',
  floorFar: '#1c2547',
  floorNear: '#36457f',
  grid: 'rgba(170, 195, 255, 0.16)',
  gridStrong: 'rgba(170, 195, 255, 0.28)',
  shadow: 'rgba(0, 0, 0, 0.28)',
  body: '#7cf0c8',
  bodyDark: '#46c79c',
  eye: '#10131f',
  mouth: '#10131f',
  poop: '#7a5230',
  poopDark: '#5c3d23',
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v))
}

/** Perspective factor for a world distance z (1 near, →0 far). */
function tFromZ(z: number): number {
  return 1 / (1 + Math.max(0, z) * FOV_K)
}

/** Screen pixels per lane unit at the near edge. */
function laneScale(width: number): number {
  return width * 0.085
}

/** Project a floor point (lane x, perspective t) to a screen point. */
function projectPoint(worldX: number, t: number, width: number, height: number) {
  const horizonY = height * HORIZON_FRAC
  const y = horizonY + (height - horizonY) * t
  const x = width / 2 + worldX * laneScale(width) * t
  return { x, y }
}

/** Overall near-edge pixel scale for the pet, bounded for sanity. */
function nearScale(width: number, height: number): number {
  return clamp(Math.min(width, height) / REF_SIZE, 1, 2.4)
}

/** Wrap a value into [0, span). */
function wrap01(v: number, span: number): number {
  return ((v % span) + span) % span
}

/**
 * Draw the back wall and the FULL-WIDTH perspective floor with a scrolling
 * grid. Depth lines scroll with `zScroll` (forward/back), lane lines scroll
 * with `scroll` (left/right) — both wrap to feel infinite.
 */
function drawEnvironment(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  scroll: number,
  zScroll: number,
): void {
  const horizonY = height * HORIZON_FRAC

  // Back wall (sky).
  const sky = ctx.createLinearGradient(0, 0, 0, horizonY)
  sky.addColorStop(0, C.skyTop)
  sky.addColorStop(1, C.skyBottom)
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, width, horizonY)

  // Floor — a plain full-width rectangle from the horizon to the bottom.
  const floor = ctx.createLinearGradient(0, horizonY, 0, height)
  floor.addColorStop(0, C.floorFar)
  floor.addColorStop(1, C.floorNear)
  ctx.fillStyle = floor
  ctx.fillRect(0, horizonY, width, height - horizonY)

  // --- Depth lines: full-width, bunching toward the horizon, scrolling in z. ---
  ctx.strokeStyle = C.grid
  ctx.lineWidth = 1
  // zScroll = how far the camera has advanced into the scene. A world feature
  // at distance D appears at D - zScroll, so growing zScroll (walking away/
  // deeper) pulls lines DOWN toward the viewer.
  const zfrac = wrap01(zScroll, 1)
  for (let n = 0; n <= 50; n++) {
    const z = n - zfrac
    if (z <= 0) continue // would be at/behind the camera plane
    const t = tFromZ(z)
    const y = horizonY + (height - horizonY) * t
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(width, y)
    ctx.stroke()
  }

  // --- Lane lines: converge to the vanishing point, scrolling laterally. ---
  const frac = wrap01(scroll, LANE_SPACING)
  const vanishX = width / 2
  for (let k = -18; k <= 18; k++) {
    const lx = (k - frac) * LANE_SPACING
    const near = projectPoint(lx, 1, width, height) // t = 1 -> bottom edge
    ctx.strokeStyle = k === 0 ? C.gridStrong : C.grid
    ctx.beginPath()
    ctx.moveTo(near.x, height)
    ctx.lineTo(vanishX, horizonY)
    ctx.stroke()
  }
}

/** Filled circle helper. */
function circle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string,
): void {
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fillStyle = color
  ctx.fill()
}

/** A facing direction (which way the pet is turned in the ground plane). */
interface Face {
  x: number // -1 left .. +1 right
  z: number // -1 facing away .. +1 facing the camera
}

/**
 * Draw the eyes so they express the facing direction:
 *  - they slide toward whichever side the pet is turned (faceX),
 *  - they bunch together as it turns to a profile,
 *  - they fade out entirely as it turns its back to the camera (faceZ < 0).
 * Returns the opacity used, so the mouth can match.
 */
function drawFace(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  baseSpread: number,
  face: Face,
): number {
  // Full eyes when facing the camera or sideways; gone when facing away.
  const alpha = clamp((face.z + 0.6) / 0.6, 0, 1)
  if (alpha <= 0.01) return 0

  const spread = baseSpread * (1 - 0.5 * Math.abs(face.x))
  const shift = face.x * baseSpread * 1.1 // slide toward the facing side
  const pupil = face.x * 1.6 // glance a touch further that way

  ctx.save()
  ctx.globalAlpha = alpha
  circle(ctx, cx + shift - spread, cy, 6, '#fff')
  circle(ctx, cx + shift + spread, cy, 6, '#fff')
  circle(ctx, cx + shift - spread + pupil, cy, 3, C.eye)
  circle(ctx, cx + shift + spread + pupil, cy, 3, C.eye)
  ctx.restore()
  return alpha
}

/** A soft contact shadow under a grounded object (drawn at local origin). */
function drawShadow(ctx: CanvasRenderingContext2D, radius: number): void {
  ctx.beginPath()
  ctx.ellipse(0, 0, radius, radius * 0.3, 0, 0, Math.PI * 2)
  ctx.fillStyle = C.shadow
  ctx.fill()
}

/**
 * Draw the pet body for its stage in LOCAL coordinates: origin (0,0) is the
 * pet's feet/contact point, body extends upward (negative y). The caller
 * translates + scales. `bob` makes it gently breathe.
 */
function drawPetBody(
  ctx: CanvasRenderingContext2D,
  state: PetState,
  bob: number,
  face: Face,
): void {
  ctx.save()
  ctx.translate(0, bob)
  // Lean into horizontal movement, pivoting on the feet — a subtle turn/tilt
  // toward the direction of travel.
  ctx.rotate(face.x * 0.12)

  switch (state.evolutionStage) {
    case 'dot': {
      circle(ctx, 0, -14, 14, C.body)
      break
    }
    case 'blob': {
      circle(ctx, 0, -40, 40, C.body)
      drawFace(ctx, 0, -48, 14, face)
      break
    }
    case 'creature': {
      const r = 52
      const bodyY = -64
      // Arms/legs swing forward/back depending on which side the pet faces, so
      // the leading limbs reach toward the facing direction.
      const swing = face.x * 10
      ctx.strokeStyle = C.bodyDark
      ctx.lineWidth = 10
      ctx.lineCap = 'round'
      ctx.beginPath()
      // legs
      ctx.moveTo(-22, bodyY + r - 6)
      ctx.lineTo(-26 + swing, 0)
      ctx.moveTo(22, bodyY + r - 6)
      ctx.lineTo(26 + swing, 0)
      // arms
      ctx.moveTo(-r + 6, bodyY)
      ctx.lineTo(-r - 18 + swing, bodyY + 10)
      ctx.moveTo(r - 6, bodyY)
      ctx.lineTo(r + 18 + swing, bodyY + 10)
      ctx.stroke()

      circle(ctx, 0, bodyY, r, C.body)
      const alpha = drawFace(ctx, 0, bodyY - 12, 18, face)
      // Mouth matches the eyes' opacity so it also vanishes when facing away.
      if (alpha > 0.01) {
        const smile = (state.happiness / 100) * 10 + 2
        ctx.save()
        ctx.globalAlpha = alpha
        ctx.beginPath()
        ctx.strokeStyle = C.mouth
        ctx.lineWidth = 3
        ctx.moveTo(-16 + face.x * 6, bodyY + 8)
        ctx.quadraticCurveTo(face.x * 6, bodyY + 8 + smile, 16 + face.x * 6, bodyY + 8)
        ctx.stroke()
        ctx.restore()
      }
      break
    }
  }

  ctx.restore()
}

/** Draw a single poop shape in LOCAL coords (origin = base on the floor). */
function drawPoop(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  circle(ctx, x, y - 10, 10, C.poopDark)
  circle(ctx, x - 4, y - 18, 7, C.poop)
  circle(ctx, x + 4, y - 18, 7, C.poop)
  circle(ctx, x, y - 26, 5, C.poop)
  circle(ctx, x - 3, y - 16, 1.6, '#fff')
  circle(ctx, x + 3, y - 16, 1.6, '#fff')
}

/** Project + draw a poop, accounting for both wheel scrolls. */
function renderPoop(
  ctx: CanvasRenderingContext2D,
  world: { lat: number; z: number },
  scroll: number,
  zScroll: number,
  width: number,
  height: number,
): void {
  const effZ = world.z - zScroll
  if (effZ <= 0) return // behind the camera
  const t = tFromZ(effZ)
  const p = projectPoint(world.lat - scroll, t, width, height)
  const scale = nearScale(width, height) * t
  ctx.save()
  ctx.translate(p.x, p.y)
  ctx.scale(scale, scale)
  drawShadow(ctx, 18)
  drawPoop(ctx, 0, 0)
  ctx.restore()
}

/** Project + draw the pet. */
function renderPet(
  ctx: CanvasRenderingContext2D,
  state: PetState,
  pos: PetPosition,
  frame: number,
  width: number,
  height: number,
): void {
  const t = tFromZ(pos.z)
  const p = projectPoint(pos.lat, t, width, height)
  const scale = nearScale(width, height) * t
  const bob = Math.sin(frame / 18) * 4
  ctx.save()
  ctx.translate(p.x, p.y)
  ctx.scale(scale, scale)
  drawShadow(ctx, 30)
  drawPetBody(ctx, state, bob, { x: pos.faceX, z: pos.faceZ })
  ctx.restore()
}

/**
 * The single public render entry point.
 * @param frame  monotonically increasing counter for idle breathing.
 * @param width  logical canvas width (CSS px).
 * @param height logical canvas height (CSS px).
 * @param pos    the pet's current world position + scroll offsets.
 */
export function drawPet(
  ctx: CanvasRenderingContext2D,
  state: PetState,
  frame: number,
  width: number,
  height: number,
  pos: PetPosition,
): void {
  drawEnvironment(ctx, width, height, pos.scroll, pos.zScroll)

  // Split poop by whether it sits behind or in front of the pet (by effective
  // distance) so nearer things correctly overlap farther things.
  const poops = state.poops

  const behind = poops
    .filter((p) => p.z - pos.zScroll > pos.z)
    .sort((a, b) => b.z - a.z)
  const front = poops
    .filter((p) => p.z - pos.zScroll <= pos.z)
    .sort((a, b) => b.z - a.z)

  for (const p of behind) renderPoop(ctx, p, pos.scroll, pos.zScroll, width, height)
  renderPet(ctx, state, pos, frame, width, height)
  for (const p of front) renderPoop(ctx, p, pos.scroll, pos.zScroll, width, height)
}
