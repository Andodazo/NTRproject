import '../styles/controls.css'

export function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="field">
      <div className="fieldLabel">{label}</div>
      <div className="fieldControl">{children}</div>
      {hint ? <div className="fieldHint">{hint}</div> : null}
    </label>
  )
}
