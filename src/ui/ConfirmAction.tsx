import { useRef, useState } from 'react'

type Props = {
  label: string
  warning: string
  onConfirm: () => void
  disabled?: boolean
}

/** Keep focus in the current sheet and explain what a bulk change will discard. */
export function ConfirmAction({ label, warning, onConfirm, disabled }: Props) {
  const [waiting, setWaiting] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const close = () => {
    setWaiting(false)
    trigger.current?.focus()
  }
  return (
    <>
      <button
        type="button"
        className="btn ghost"
        ref={trigger}
        disabled={disabled}
        aria-expanded={waiting}
        onClick={() => setWaiting(!waiting)}
      >
        {label}
      </button>
      {waiting && (
        <div className="notice" role="group" aria-label={label}>
          <p role="alert">{warning}</p>
          <div className="row">
            <button type="button" className="btn" onClick={close}>
              Cancel
            </button>
            <button
              type="button"
              className="btn"
              disabled={disabled}
              onClick={() => {
                close()
                onConfirm()
              }}
            >
              Confirm {label.toLowerCase()}
            </button>
          </div>
        </div>
      )}
    </>
  )
}
