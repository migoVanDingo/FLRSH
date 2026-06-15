/**
 * petState.ts
 * -----------
 * The single source of truth for the pet's data model.
 *
 * This module defines:
 *  - The shape of the pet's state (types).
 *  - Tunable balance constants for the simulation.
 *  - Factory + helper functions for creating and reasoning about state.
 *
 * It contains NO rendering and NO React. It is pure data + pure helpers so the
 * simulation, renderer, and save layers can all share one definition.
 */

/** The three visual/behavioral forms the pet can take, in order. */
export type EvolutionStage = 'dot' | 'blob' | 'creature'

/** A dropped poop's location in world coordinates (where the pet stood). */
export interface PoopSpot {
  /** Lateral world position in lane units. */
  lat: number
  /** Distance-from-camera world position. */
  z: number
}

/** Stats that are clamped to the 0-100 range. */
export interface PetStats {
  /** 0 = starving, 100 = stuffed. We invert "hunger" so higher = hungrier. */
  hunger: number
  happiness: number
  cleanliness: number
  energy: number
}

/** The complete, serializable pet state persisted to localStorage. */
export interface PetState extends PetStats {
  /** Age measured in elapsed ticks (each tick = TICK_INTERVAL_MS). */
  age: number
  /** Number of poops currently on screen (kept in sync with poops.length). */
  poopCount: number
  /** Where each poop was dropped (the pet's position at drop time). */
  poops: PoopSpot[]
  /** Current evolution form. */
  evolutionStage: EvolutionStage
  /** Schema version, so old saves can be migrated/discarded safely. */
  version: number
}

/** Bump this when the PetState shape changes in a breaking way. */
export const STATE_VERSION = 1

/** How often the simulation advances, in milliseconds. */
export const TICK_INTERVAL_MS = 5000

/**
 * Balance constants. Centralised here so tuning the game never requires
 * touching the simulation logic itself.
 */
export const BALANCE = {
  // Per-tick stat drift.
  hungerPerTick: 4, // hunger climbs over time
  happinessPerTick: 3, // happiness decays over time
  energyPerTick: 2, // energy decays over time
  cleanlinessPerPoopPerTick: 5, // cleanliness drops faster with more poop

  // Poop generation.
  poopChancePerTick: 0.25, // 25% chance to spawn a poop each tick
  maxPoop: 6,

  // Action effects.
  feedHungerRelief: 30,
  playHappinessGain: 25,
  playEnergyCost: 10,
  sleepEnergyGain: 40,
  cleanCleanlinessGain: 100, // cleaning fully refreshes cleanliness

  // Evolution thresholds.
  blobAge: 12, // dot -> blob after this many ticks (~1 min)
  creatureAge: 36, // blob -> creature requires at least this age (~3 min)
  creatureCareScore: 60, // ...AND this average care score
} as const

/** Clamp a number into the inclusive 0-100 range. */
export function clamp(value: number, min = 0, max = 100): number {
  return Math.max(min, Math.min(max, value))
}

/**
 * The "care score" is the average wellbeing of the pet. Hunger is inverted
 * because a high hunger value is *bad*, whereas high happiness/cleanliness/
 * energy are *good*. Result is 0-100.
 */
export function careScore(state: PetStats): number {
  const wellbeing = (100 - state.hunger) + state.happiness + state.cleanliness + state.energy
  return Math.round(wellbeing / 4)
}

/** Default state for a brand-new pet (first-time users). */
export function createDefaultState(): PetState {
  return {
    age: 0,
    hunger: 20,
    happiness: 80,
    cleanliness: 100,
    energy: 90,
    poopCount: 0,
    poops: [],
    evolutionStage: 'dot',
    version: STATE_VERSION,
  }
}
