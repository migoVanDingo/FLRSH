/**
 * simulation.ts
 * -------------
 * Pure game logic. Every function here takes a PetState and returns a NEW
 * PetState (immutable updates) — no mutation, no side effects, no rendering,
 * no React. This makes the simulation trivially testable and lets React's
 * state diffing work correctly.
 *
 * Two kinds of transitions live here:
 *  1. tick()    — the automatic passage of time (called every 5s).
 *  2. actions   — feed / play / sleep / clean (called on button clicks).
 */

import {
  BALANCE,
  clamp,
  careScore,
  type EvolutionStage,
  type PetState,
} from './petState'

/** The pet's current world position, used to place dropped poop. */
export interface PetWorldPos {
  lat: number
  z: number
}

/**
 * Decide which evolution stage the pet should be in given its current age and
 * care score. Evolution is one-directional: a pet never devolves.
 *
 *  - dot      -> blob:     once old enough.
 *  - blob     -> creature: once old enough AND well cared for.
 */
function resolveEvolution(state: PetState): EvolutionStage {
  const score = careScore(state)

  // Creature is the final form and requires both age and good care.
  if (state.age >= BALANCE.creatureAge && score >= BALANCE.creatureCareScore) {
    return 'creature'
  }
  // Blob only needs age. (Also acts as the floor once a pet has aged past it.)
  if (state.age >= BALANCE.blobAge) {
    return 'blob'
  }
  return 'dot'
}

/**
 * Advance the simulation by exactly one tick. This applies stat drift, maybe
 * spawns poop (at the pet's current location), ages the pet, and recomputes the
 * evolution stage.
 *
 * @param petPos the pet's current world position, so new poop drops where it
 *               is standing.
 * @param rng    injectable random source (defaults to Math.random) so the tick
 *               is deterministic in tests.
 */
export function tick(
  state: PetState,
  petPos: PetWorldPos,
  rng: () => number = Math.random,
): PetState {
  // --- Poop generation: chance-based, capped at maxPoop. ---
  let poops = state.poops
  if (poops.length < BALANCE.maxPoop && rng() < BALANCE.poopChancePerTick) {
    // Drop it exactly where the pet stands (petPos already accounts for the
    // forward nudge and wheel scroll), with a touch of lateral jitter so
    // stacked drops don't perfectly overlap.
    poops = [
      ...poops,
      {
        lat: petPos.lat + (rng() - 0.5) * 0.5,
        z: petPos.z,
      },
    ]
  }
  const poopCount = poops.length

  // --- Stat drift over time. ---
  const hunger = clamp(state.hunger + BALANCE.hungerPerTick)
  const happiness = clamp(state.happiness - BALANCE.happinessPerTick)
  const energy = clamp(state.energy - BALANCE.energyPerTick)
  // Cleanliness only erodes while poop is present, scaled by how much.
  const cleanliness = clamp(
    state.cleanliness - poopCount * BALANCE.cleanlinessPerPoopPerTick,
  )

  const next: PetState = {
    ...state,
    age: state.age + 1,
    hunger,
    happiness,
    energy,
    cleanliness,
    poopCount,
    poops,
  }

  // Evolution is evaluated last, using the freshly-updated stats.
  next.evolutionStage = resolveEvolution(next)
  return next
}

/** Feed the pet: reduces hunger. */
export function feed(state: PetState): PetState {
  return { ...state, hunger: clamp(state.hunger - BALANCE.feedHungerRelief) }
}

/** Play with the pet: more happiness, a little less energy. */
export function play(state: PetState): PetState {
  return {
    ...state,
    happiness: clamp(state.happiness + BALANCE.playHappinessGain),
    energy: clamp(state.energy - BALANCE.playEnergyCost),
  }
}

/** Put the pet to sleep: restores energy. */
export function sleep(state: PetState): PetState {
  return { ...state, energy: clamp(state.energy + BALANCE.sleepEnergyGain) }
}

/** Clean up: removes all poop and refreshes cleanliness. */
export function clean(state: PetState): PetState {
  return {
    ...state,
    poopCount: 0,
    poops: [],
    cleanliness: clamp(state.cleanliness + BALANCE.cleanCleanlinessGain),
  }
}

/** The set of player actions, keyed by name — handy for wiring up buttons. */
export const ACTIONS = { feed, play, sleep, clean } as const
export type ActionName = keyof typeof ACTIONS
