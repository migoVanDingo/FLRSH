# FLRSH — a tiny virtual pet 🥚

A minimal but complete browser-based virtual pet, inspired by Tamagotchi /
Digimon. Your pet ages in real time, gets hungry, makes a mess, and evolves
through three forms based on how well you care for it. Everything runs entirely
in the browser — no backend, no database, no game engine. State is saved to
`localStorage`, so your pet is still there when you come back.

Built with **Vite + React + TypeScript** and raw **HTML Canvas** for rendering.

---

## Running locally

Requirements: Node 18+ (developed on Node 24) and npm.

```bash
npm install     # install dependencies
npm run dev     # start the dev server -> http://localhost:5173
```

Other scripts:

```bash
npm run build   # type-check (tsc) + production build into dist/
npm run preview # serve the production build locally
```

Open the dev URL, and your pet appears immediately. First-time visitors get a
fresh pet with sensible default stats; returning visitors resume their saved pet.

---

## How to play

The pet simulation advances automatically once every **5 seconds**. Between
ticks: hunger rises, happiness and energy fall, poop randomly appears, and
cleanliness drops while poop is present. Use the action buttons to keep your pet
healthy:

| Action | Effect |
| ------ | ------ |
| 🍖 **Feed**  | Reduces hunger |
| 🎾 **Play**  | Increases happiness, slightly costs energy |
| 😴 **Sleep** | Restores energy |
| 🧼 **Clean** | Removes all poop and refreshes cleanliness |

"Start over" abandons the current pet and begins again from a fresh egg.

### Moving around the room

The pet lives in a pseudo-3D room with a perspective floor. Walk it around with
the keyboard:

| Keys | Movement |
| ---- | -------- |
| `←` / `→` or `A` / `D` | move left / right |
| `↑` or `W` | walk away from the camera (pet gets **smaller**) |
| `↓` or `S` | walk toward the camera (pet gets **bigger**) |

Depth-based scaling is real perspective: position, horizontal spread, and size
all derive from one perspective factor, so the pet and any poop shrink toward
the horizon and grow as they approach. This is plain 2D canvas math — no 3D
engine. The pet's position is transient view state and is intentionally **not**
persisted (only the simulation stats are saved).

---

## Architecture

The project deliberately separates **simulation** (pure game logic) from
**rendering** (canvas) and from **React** (UI/state plumbing). Each layer only
depends on the one below it, which keeps files small and individually testable.

```
src/
  game/
    petState.ts      # Types, balance constants, defaults, care-score helper
    simulation.ts    # Pure state transitions: tick() + feed/play/sleep/clean
    renderer.ts      # All canvas drawing (drawPet) — reads state, never mutates
    save.ts          # localStorage load/save/clear with validation + migration
    usePetGame.ts    # React hook: owns live state, the 5s tick, actions, saving
  components/
    PetCanvas.tsx    # requestAnimationFrame loop that calls the renderer
    StatsPanel.tsx   # Read-only stat bars, age, stage, care score
    Controls.tsx     # Action + reset buttons (presentational)
  App.tsx            # Composition root — wires the hook to the components
  main.tsx           # ReactDOM entry point
```

Key principles:

- **Pure simulation.** Every function in `simulation.ts` takes a `PetState` and
  returns a *new* `PetState`. No mutation, no side effects, no DOM. This makes
  the logic deterministic (the tick even accepts an injectable RNG) and lets
  React's state diffing work correctly.
- **Rendering is isolated.** `renderer.ts` knows nothing about React; it only
  draws shapes for a given state. `PetCanvas.tsx` is a thin wrapper that runs an
  animation loop and handles HiDPI scaling.
- **One place owns state.** The `usePetGame` hook is the only component that
  holds the live pet, runs the clock, applies actions, and persists changes.
  Everything else is presentational and receives props.

---

## Pet state model

```ts
interface PetState {
  age: number              // measured in elapsed ticks (1 tick = 5s)
  hunger: number           // 0-100 (higher = hungrier / worse)
  happiness: number        // 0-100
  cleanliness: number      // 0-100
  energy: number           // 0-100
  poopCount: number
  evolutionStage: 'dot' | 'blob' | 'creature'
  version: number          // save-schema version
}
```

All four core stats are clamped to 0-100. `age` is stored in ticks and displayed
as a friendly `Xm Ys` string.

---

## Evolution system

There are three stages, and evolution is **one-directional** (a pet never
devolves). The stage is recomputed at the end of every tick from the freshly
updated stats:

1. **dot** — the starting form: a small circle.
2. **blob** — a larger circle with eyes. Reached purely by **age** once the pet
   is old enough (`blobAge` ticks ≈ 1 minute).
3. **creature** — a body with eyes, a mouth, and limbs. Requires **both**
   sufficient age (`creatureAge` ticks ≈ 3 minutes) **and** a high enough
   **care score**.

The **care score** is the pet's average wellbeing on a 0-100 scale:

```
careScore = average( (100 - hunger), happiness, cleanliness, energy )
```

Hunger is inverted because a high hunger value is *bad*, while high happiness,
cleanliness, and energy are *good*. So reaching the final form rewards players
who actually keep their pet fed, happy, clean, and rested — not just those who
leave the tab open. All thresholds live in the `BALANCE` constant in
`petState.ts` and can be tuned without touching the logic.

---

## Persistence system

Persistence is handled entirely in `save.ts` and wired up by `usePetGame`:

- **Load on startup.** `usePetGame` initializes its state lazily from
  `loadState()`, which reads the JSON blob under the `flrsh.pet.v1` key.
- **Save on every change.** A `useEffect` watching the state calls `saveState()`
  after every tick and every action, so the latest pet is always persisted.
- **First-time users.** If no save exists, `createDefaultState()` returns a fresh
  pet with sensible defaults.
- **Validation & migration.** Loaded data is run through a type guard that checks
  every field's type and the schema `version`. Corrupt, tampered, or
  out-of-date saves are safely discarded in favour of a new default pet.
- **Fail-safe.** All storage access is wrapped in try/catch, so the game still
  boots even when `localStorage` is unavailable (e.g. private browsing or
  storage disabled) — it just won't persist.

---

## Tech notes

- No external game engine — all visuals are primitive Canvas shapes.
- No backend, database, networking, auth, multiplayer, inventory, or combat.
- Balance values are centralized in `BALANCE` (`src/game/petState.ts`).
