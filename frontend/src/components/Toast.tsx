import { useEffect, useState } from 'react'
import '../styles/toast.css'

export function Toast({ message, onDone }: { message: string; onDone?: () => void }) {
  const [open, setOpen] = useState(true)
  useEffect(() => {
    const t = window.setTimeout(() => {
      setOpen(false)
      onDone?.()
    }, 2400)
    return () => window.clearTimeout(t)
  }, [onDone])

  if (!open) return null
  return (
    <div className="toast" role="status" aria-live="polite">
      {message}
    </div>
  )
}
