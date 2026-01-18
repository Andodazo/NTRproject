import type { ButtonHTMLAttributes } from 'react'
import '../styles/controls.css'

export function Button(props: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'ghost' }) {
  const { className = '', variant = 'primary', ...rest } = props
  const v = variant === 'primary' ? 'btnPrimary' : 'btnGhost'
  return <button className={`btn ${v} ${className}`} {...rest} />
}
