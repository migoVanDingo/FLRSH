/**
 * usePetGame.ts
 * -------------
 * The React glue that connects the pure simulation to the UI. It owns the live
 * PetState, drives the 5-second tick, applies player actions, and persists
 * every change. Components stay dumb — they call the returned handlers and
 * render the returned state.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import { TICK_INTERVAL_MS, createDefaultState, type PetState } from './petState'
import { ACTIONS, tick, type ActionName, type PetWorldPos } from './simulation'
import { clearState, loadState, saveState } from './save'

export interface PetGame {
  state: PetState
  /** Run one of the player actions (feed/play/sleep/clean). */
  act: (action: ActionName) => void
  /** Abandon the current pet and start fresh. */
  reset: () => void
}

export function usePetGame(getWorldPos: () => PetWorldPos): PetGame {
  // Lazy initializer => load from localStorage exactly once on startup.
  const [state, setState] = useState<PetState>(() => loadState())

  // Keep the latest state in a ref so the interval callback (created once) can
  // always read fresh state without resetting the timer on every render.
  const stateRef = useRef(state)
  stateRef.current = state

  // Likewise keep the latest position-getter in a ref for the interval.
  const getWorldPosRef = useRef(getWorldPos)
  getWorldPosRef.current = getWorldPos

  // --- Persistence: save whenever state changes. ---
  useEffect(() => {
    saveState(state)
  }, [state])

  // --- The game clock: advance one tick every TICK_INTERVAL_MS. ---
  useEffect(() => {
    const id = window.setInterval(() => {
      setState((prev) => tick(prev, getWorldPosRef.current()))
    }, TICK_INTERVAL_MS)
    return () => window.clearInterval(id)
  }, [])

  const act = useCallback((action: ActionName) => {
    setState((prev) => ACTIONS[action](prev))
  }, [])

  const reset = useCallback(() => {
    clearState()
    setState(createDefaultState())
  }, [])

  return { state, act, reset }
}
