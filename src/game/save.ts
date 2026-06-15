/**
 * save.ts
 * -------
 * The persistence layer. Wraps localStorage so the rest of the app never
 * touches the Web Storage API directly. Responsibilities:
 *  - Serialize/deserialize PetState as JSON.
 *  - Validate loaded data and migrate/discard incompatible saves.
 *  - Fail safe: any storage error falls back to a fresh default pet, so the
 *    game always boots (e.g. private-mode browsers, disabled storage).
 */

import {
  STATE_VERSION,
  createDefaultState,
  type EvolutionStage,
  type PetState,
  type PoopSpot,
} from './petState'

const STORAGE_KEY = 'flrsh.pet.v1'

const VALID_STAGES: EvolutionStage[] = ['dot', 'blob', 'creature']

/**
 * Type guard: is the parsed JSON actually a PetState we understand? Guards
 * against corrupted saves and future/older schema versions.
 */
function isValidState(value: unknown): value is PetState {
  if (typeof value !== 'object' || value === null) return false
  const s = value as Record<string, unknown>
  const numeric = ['age', 'hunger', 'happiness', 'cleanliness', 'energy', 'poopCount', 'version']
  for (const key of numeric) {
    if (typeof s[key] !== 'number' || Number.isNaN(s[key])) return false
  }
  if (s.version !== STATE_VERSION) return false
  if (!VALID_STAGES.includes(s.evolutionStage as EvolutionStage)) return false
  return true
}

/**
 * Sanitize the poop list from a loaded save. Older saves (before poop had
 * positions) won't have it — those just start with an empty list. We also keep
 * poopCount in sync with the actual number of positioned poops.
 */
function sanitizePoops(value: unknown): PoopSpot[] {
  if (!Array.isArray(value)) return []
  return value.filter(
    (p): p is PoopSpot =>
      typeof p === 'object' &&
      p !== null &&
      typeof (p as PoopSpot).lat === 'number' &&
      typeof (p as PoopSpot).z === 'number',
  )
}

/**
 * Load the saved pet, or create a fresh one for first-time users / invalid
 * saves. Never throws.
 */
export function loadState(): PetState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return createDefaultState() // first-time user
    const parsed: unknown = JSON.parse(raw)
    if (!isValidState(parsed)) return createDefaultState() // corrupt / outdated
    // Backfill/repair the poop list and keep poopCount consistent with it.
    const poops = sanitizePoops((parsed as { poops?: unknown }).poops)
    return { ...parsed, poops, poopCount: poops.length }
  } catch {
    // localStorage unavailable or JSON malformed — boot with defaults.
    return createDefaultState()
  }
}

/** Persist the pet. Silently ignores storage failures (e.g. quota/private mode). */
export function saveState(state: PetState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch {
    /* no-op: persistence is best-effort */
  }
}

/** Wipe the save (used by the "reset" control). */
export function clearState(): void {
  try {
    localStorage.removeItem(STORAGE_KEY)
  } catch {
    /* no-op */
  }
}
