/**
 * usePetMovement.ts
 * -----------------
 * Owns the pet's *world position* (where it stands in the room) plus the grid
 * scroll offsets, and the keyboard input that drives them. This is transient
 * view state — NOT part of the persisted PetState.
 *
 * Controls (arrows and WASD):
 *   left / right  -> move side to side
 *   up            -> walk away from the camera (gets smaller)
 *   down          -> walk toward the camera (gets bigger)
 *
 * Hamster-wheel boundaries (both axes work the same way): the pet moves freely
 * within a band; once it reaches a band edge it stays pinned there and any
 * further input scrolls the floor grid + poop instead, so it looks like the pet
 * keeps walking on an endless floor — sideways AND front-to-back.
 *
 * Movement is continuous: held keys are tracked in a set and integrated once
 * per animation frame via `step()`, which the render loop calls.
 */

import { useCallback, useEffect, useRef } from 'react'
import type { PetPosition } from './renderer'
import type { PetWorldPos } from './simulation'

// Per-frame movement speeds.
const LAT_SPEED = 0.06 // lane units / frame
const Z_SPEED = 0.06 // distance units / frame (matched to lateral feel)

// Bands: how far the pet can stray before the floor starts scrolling.
const LAT_BAND = 4 // lane units, side to side
const Z_NEAR = 0 // closest standing distance (biggest)
const Z_FAR = 22 // farthest standing distance (extended depth)

const LEFT = new Set(['arrowleft', 'a'])
const RIGHT = new Set(['arrowright', 'd'])
const AWAY = new Set(['arrowup', 'w'])
const NEAR = new Set(['arrowdown', 's'])

export interface PetMovement {
  /** Advance the position by one frame using currently-held keys; returns it. */
  step: () => PetPosition
  /**
   * The pet's ABSOLUTE world position (folding in the wheel scroll), so the
   * simulation can drop poop exactly where the pet currently stands.
   */
  getWorldPos: () => PetWorldPos
}

// How quickly the pet turns to face a new heading (0..1 per frame).
const TURN_RATE = 0.18

export function usePetMovement(): PetMovement {
  const posRef = useRef<PetPosition>({
    lat: 0,
    z: 3,
    scroll: 0,
    zScroll: 0,
    faceX: 0,
    faceZ: 1, // start facing the camera
  })
  // The heading the pet is turning toward; remembered while idle so it keeps
  // facing the last way it walked.
  const faceTargetRef = useRef({ x: 0, z: 1 })
  const keysRef = useRef<Set<string>>(new Set())

  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase()
      if (LEFT.has(key) || RIGHT.has(key) || AWAY.has(key) || NEAR.has(key)) {
        e.preventDefault() // stop arrow keys from scrolling the page
        keysRef.current.add(key)
      }
    }
    const onUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.key.toLowerCase())
    }
    const onBlur = () => keysRef.current.clear()

    window.addEventListener('keydown', onDown)
    window.addEventListener('keyup', onUp)
    window.addEventListener('blur', onBlur)
    return () => {
      window.removeEventListener('keydown', onDown)
      window.removeEventListener('keyup', onUp)
      window.removeEventListener('blur', onBlur)
    }
  }, [])

  const step = useCallback((): PetPosition => {
    const keys = keysRef.current
    const pos = posRef.current

    // Net intent this frame. `away` (up) increases distance; `near` (down)
    // decreases it.
    let dx = 0
    let dz = 0
    for (const k of keys) {
      if (LEFT.has(k)) dx -= LAT_SPEED
      if (RIGHT.has(k)) dx += LAT_SPEED
      if (AWAY.has(k)) dz += Z_SPEED
      if (NEAR.has(k)) dz -= Z_SPEED
    }

    // Lateral: overflow past the band turns into lateral floor scroll.
    let lat = pos.lat + dx
    if (lat > LAT_BAND) {
      pos.scroll += lat - LAT_BAND
      lat = LAT_BAND
    } else if (lat < -LAT_BAND) {
      pos.scroll -= -LAT_BAND - lat
      lat = -LAT_BAND
    }
    pos.lat = lat

    // Depth: same treatment — overflow past near/far turns into depth scroll.
    let z = pos.z + dz
    if (z > Z_FAR) {
      pos.zScroll += z - Z_FAR // keep walking away on an endless floor
      z = Z_FAR
    } else if (z < Z_NEAR) {
      pos.zScroll -= Z_NEAR - z // keep walking toward the camera
      z = Z_NEAR
    }
    pos.z = z

    // --- Facing: turn toward the current heading. ---
    // Screen-space heading: +x is right; moving toward the camera (z shrinking,
    // dz < 0) faces front (+), moving away faces back (-).
    if (dx !== 0 || dz !== 0) {
      const vx = dx
      const vz = -dz
      const len = Math.hypot(vx, vz) || 1
      faceTargetRef.current = { x: vx / len, z: vz / len }
    }
    const tgt = faceTargetRef.current
    pos.faceX += (tgt.x - pos.faceX) * TURN_RATE
    pos.faceZ += (tgt.z - pos.faceZ) * TURN_RATE

    return pos
  }, [])

  // Where a dropped item should land, in ABSOLUTE world coordinates (band
  // position + accumulated wheel scroll). The small forward nudge + "stay in
  // front of the camera plane" clamp must be applied in the BAND frame (where
  // `z` is bounded to [Z_NEAR, Z_FAR] and 0.3 is meaningful), THEN folded into
  // world space — otherwise the clamp corrupts negative world-z values that are
  // perfectly valid once the pet has scrolled toward the camera.
  const getWorldPos = useCallback((): PetWorldPos => {
    const pos = posRef.current
    const dropZ = Math.max(0.3, pos.z - 0.3) // band frame: feet, peeking in front
    return { lat: pos.lat + pos.scroll, z: dropZ + pos.zScroll }
  }, [])

  return { step, getWorldPos }
}
