import type { InputHTMLAttributes } from 'react'
import '../styles/controls.css'

export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  const { className = '', ...rest } = props
  return <input className={`input ${className}`} {...rest} />
}
