import '../styles/card.css'

export function Card({ title, children }: { title?: string; children: React.ReactNode }) {
  return (
    <section className="card">
      {title ? <h2 className="cardTitle">{title}</h2> : null}
      <div className="cardBody">{children}</div>
    </section>
  )
}
