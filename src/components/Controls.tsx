/**
 * Controls.tsx
 * ------------
 * The action bar. Renders one button per player action plus a reset button.
 * It is purely presentational: it calls back into the game via props and holds
 * no state of its own.
 */

import type { ActionName } from '../game/simulation'

interface Props {
  onAction: (action: ActionName) => void
  onReset: () => void
}

const BUTTONS: { action: ActionName; label: string; icon: string }[] = [
  { action: 'feed', label: 'Feed', icon: '🍖' },
  { action: 'play', label: 'Play', icon: '🎾' },
  { action: 'sleep', label: 'Sleep', icon: '😴' },
  { action: 'clean', label: 'Clean', icon: '🧼' },
]

export function Controls({ onAction, onReset }: Props) {
  return (
    <section className="controls" aria-label="Pet actions">
      <div className="action-grid">
        {BUTTONS.map((b) => (
          <button key={b.action} className="action-btn" onClick={() => onAction(b.action)}>
            <span className="action-icon" aria-hidden>{b.icon}</span>
            {b.label}
          </button>
        ))}
      </div>
      <button
        className="reset-btn"
        onClick={() => {
          if (confirm('Abandon this pet and start over?')) onReset()
        }}
      >
        Start over
      </button>
    </section>
  )
}
