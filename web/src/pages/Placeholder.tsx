type Props = { title: string; note: string }

export default function Placeholder({ title, note }: Props) {
  return (
    <section className="page">
      <h1>{title}</h1>
      <div className="card">
        <p className="muted">{note}</p>
      </div>
    </section>
  )
}
