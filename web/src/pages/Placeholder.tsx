import { Link } from 'react-router-dom'

type Props = { title: string; note: string; back?: { to: string; label: string } }

// Ecranele desenate și aprobate, încă neconstruite în cod (docs/design/README.md).
export default function Placeholder({ title, note, back }: Props) {
  return (
    <>
      {back && <Link to={back.to} className="crumb">{back.label}</Link>}
      <div className="title-row" style={{ marginTop: back ? 8 : 0 }}>
        <div>
          <h1>{title}</h1>
          <p>{note}</p>
        </div>
      </div>
      <section className="card empty">
        <p className="muted">Ecranul e desenat în Claude Design și urmează în cod după poarta de la 14:00.</p>
      </section>
    </>
  )
}
