/**
 * StatsPanel.tsx
 * --------------
 * Read-only display of the pet's vitals: evolution stage, age, the four
 * 0-100 stats as labelled bars, poop count, and the derived care score.
 * Presentation only — it receives state and renders it.
 */

import { BALANCE, careScore, type PetState } from '../game/petState'

interface Props {
  state: PetState
}

/** A single labelled progress bar. Color shifts from red->green with value. */
function StatBar({ label, value, invert = false }: { label: string; value: number; invert?: boolean }) {
  // For hunger (invert=true) a high value is bad, so flip the "goodness".
  const goodness = invert ? 100 - value : value
  const hue = Math.round((goodness / 100) * 120) // 0=red, 120=green
  return (
    <div className="stat-row">
      <span className="stat-label">{label}</span>
      <div className="stat-track">
        <div
          className="stat-fill"
          style={{ width: `${value}%`, background: `hsl(${hue} 70% 50%)` }}
        />
      </div>
      <span className="stat-value">{Math.round(value)}</span>
    </div>
  )
}

/** Convert tick-based age into a friendly "Xm Ys lived" string. */
function formatAge(ticks: number): string {
  const seconds = ticks * (5) // 1 tick = 5s
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return m > 0 ? `${m}m ${s}s` : `${s}s`
}

export function StatsPanel({ state }: Props) {
  const score = careScore(state)
  return (
    <section className="stats-panel" aria-label="Pet statistics">
      <div className="stage-head">
        <span className="stage-badge">{state.evolutionStage}</span>
        <span className="age">Age: {formatAge(state.age)}</span>
      </div>

      <StatBar label="Hunger" value={state.hunger} invert />
      <StatBar label="Happiness" value={state.happiness} />
      <StatBar label="Cleanliness" value={state.cleanliness} />
      <StatBar label="Energy" value={state.energy} />

      <div className="meta-row">
        <span>💩 Poop: {state.poopCount}</span>
        <span>❤️ Care score: {score}</span>
      </div>

      {/* Hint at the next evolution so progress feels visible. */}
      {state.evolutionStage !== 'creature' && (
        <p className="hint">
          {state.evolutionStage === 'dot'
            ? `Grows into a blob at age ${BALANCE.blobAge * 5}s.`
            : `Becomes a creature at age ${BALANCE.creatureAge * 5}s with care score ≥ ${BALANCE.creatureCareScore}.`}
        </p>
      )}
    </section>
  )
}
