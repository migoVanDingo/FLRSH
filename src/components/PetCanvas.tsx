/**
 * PetCanvas.tsx
 * -------------
 * Thin React wrapper around the canvas. Its only jobs are:
 *  - Make the canvas fill its parent container (responsive + HiDPI correct).
 *  - Run a requestAnimationFrame loop that calls the pure `drawPet` renderer.
 *
 * All actual drawing lives in game/renderer.ts; this component holds no game
 * logic. It simply re-paints using whatever PetState prop it currently has.
 */

import { useEffect, useRef } from 'react'
import { drawPet } from '../game/renderer'
import type { PetMovement } from '../game/usePetMovement'
import type { PetState } from '../game/petState'

interface Props {
  state: PetState
  /** Keyboard-driven world position (owned by App, shared with the game). */
  movement: PetMovement
}

export function PetCanvas({ state, movement }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  // Keep the freshest state available to the animation loop without restarting
  // the loop on every render.
  const stateRef = useRef(state)
  stateRef.current = state

  const movementRef = useRef(movement)
  movementRef.current = movement

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const parent = canvas.parentElement
    if (!parent) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    // Current logical (CSS-pixel) size of the environment; updated on resize.
    let width = 0
    let height = 0
    let dpr = window.devicePixelRatio || 1

    // Match the canvas backing store to its on-screen size for crisp drawing.
    const resize = () => {
      const rect = parent.getBoundingClientRect()
      width = Math.max(1, Math.floor(rect.width))
      height = Math.max(1, Math.floor(rect.height))
      dpr = window.devicePixelRatio || 1
      canvas.width = Math.floor(width * dpr)
      canvas.height = Math.floor(height * dpr)
      canvas.style.width = `${width}px`
      canvas.style.height = `${height}px`
    }
    resize()

    const ro = new ResizeObserver(resize)
    ro.observe(parent)

    let frame = 0
    let raf = 0
    const loop = () => {
      frame += 1
      // Reset the transform each frame and apply the DPR scale; the renderer
      // manages its own save/restore for positioning.
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      const pos = movementRef.current.step()
      drawPet(ctx, stateRef.current, frame, width, height, pos)
      raf = requestAnimationFrame(loop)
    }
    loop()

    return () => {
      ro.disconnect()
      cancelAnimationFrame(raf)
    }
  }, [])

  return (
    <canvas
      ref={canvasRef}
      className="pet-canvas"
      aria-label={`Your ${state.evolutionStage} pet`}
      role="img"
    />
  )
}
