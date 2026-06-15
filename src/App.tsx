/**
 * App.tsx
 * -------
 * Top-level composition. Owns no game logic itself — it wires the usePetGame
 * hook to the presentational components.
 *
 * Layout: a large pet "environment" (canvas) fills the majority of the screen
 * on the left, while a right-hand sidebar holds the title, the stats panel, and
 * the action controls.
 */

import { usePetGame } from './game/usePetGame'
import { usePetMovement } from './game/usePetMovement'
import { PetCanvas } from './components/PetCanvas'
import { StatsPanel } from './components/StatsPanel'
import { Controls } from './components/Controls'
import './App.css'

export default function App() {
  // Movement lives here so both the renderer (PetCanvas) and the simulation
  // (usePetGame, which drops poop at the pet's spot) can read the pet's
  // position.
  const movement = usePetMovement()
  const { state, act, reset } = usePetGame(movement.getWorldPos)

  return (
    <main className="app">
      {/* The environment — fills most of the screen. */}
      <section className="stage-area">
        <PetCanvas state={state} movement={movement} />
        <p className="move-hint" aria-hidden>
          Move with <kbd>←</kbd> <kbd>↑</kbd> <kbd>↓</kbd> <kbd>→</kbd> / <kbd>WASD</kbd>
          &nbsp;·&nbsp; up = farther, down = closer
        </p>
      </section>

      {/* Right-hand column: identity, stats, and actions. */}
      <aside className="sidebar">
        <header className="app-header">
          <h1>FLRSH</h1>
          <p className="tagline">a tiny virtual pet</p>
        </header>

        <StatsPanel state={state} />
        <Controls onAction={act} onReset={reset} />
      </aside>
    </main>
  )
}
