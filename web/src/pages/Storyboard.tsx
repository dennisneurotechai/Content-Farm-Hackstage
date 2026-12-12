import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { CUT, KIND, SCRIPT_STEPS, briefStage, modelLabel, money, type Brief, type Progress, type ScriptFull } from '../lib/data'
import Modal from '../components/Modal'
import Icon from '../components/Icon'

// Storyboard (docs/design/ecrane/Storyboard.dc.html): cadrele din scripts.storyboard, progresul din script_progress.
// „Aprobă storyboard-ul” = scripts.status 'draft' → 'approved' (docs/DECISIONS.md, 12:55); producția pornește singură.
export default function Storyboard() {
  const { id } = useParams()
  const [brief, setBrief] = useState<Brief | null>(null)
  const [script, setScript] = useState<ScriptFull | null | undefined>(undefined)
  const [progress, setProgress] = useState<Progress[]>([])
  const [ok, setOk] = useState<Record<number, boolean>>({})
  const [confirm, setConfirm] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!supabase || !id) return
    const [b, s] = await Promise.all([
      supabase.from('briefs').select('*').eq('id', id).maybeSingle(),
      supabase.from('scripts').select('id, brief_id, status, storyboard, created_at, updated_at').eq('brief_id', id).order('created_at', { ascending: false }).limit(1),
    ])
    setBrief((b.data as Brief) ?? null)
    const sc = ((s.data as ScriptFull[]) ?? [])[0] ?? null
    setScript(sc)
    if (sc) {
      const p = await supabase.from('script_progress').select('*').eq('script_id', sc.id).order('shot_index')
      setProgress((p.data as Progress[]) ?? [])
    }
  }, [id])

  useEffect(() => {
    const sb = supabase
    if (!sb) return
    load()
    const ch = sb.channel('storyboard-' + id)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'scripts' }, () => load())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'jobs' }, () => load())
      .subscribe()
    const t = setInterval(load, 10000)
    return () => { clearInterval(t); sb.removeChannel(ch) }
  }, [id, load])

  async function approve() {
    if (!supabase || !script) return
    setConfirm(false)
    const { error } = await supabase.from('scripts').update({ status: 'approved' }).eq('id', script.id).eq('status', 'draft')
    if (error) setErr('Nu s-a aprobat: ' + error.message)
    else load()
  }

  if (script === undefined) return <div className="card"><div className="skeleton" style={{ height: 240 }} /></div>

  const sb = script?.storyboard
  const shots = sb?.shots ?? []
  const draft = script?.status === 'draft'
  const allOk = shots.length > 0 && shots.every((s) => ok[s.index])
  const prog = new Map(progress.map((p) => [p.shot_index, p]))
  const stepAt = SCRIPT_STEPS.findIndex(([k]) => k === script?.status)
  const est = sb?.est_cost_usd ?? shots.reduce((t, s) => t + (s.route?.est_cost_usd ?? 0), 0)
  const real = progress[0]?.script_cost_usd ?? null
  const stage = brief ? briefStage(brief, script ?? undefined, false) : null

  return (
    <>
      <Link to="/briefuri" className="crumb">Brief-uri</Link>
      <div className="title-row" style={{ marginTop: 8 }}>
        <div>
          <h1>{sb?.title || brief?.subject || 'Storyboard'}</h1>
          <p>{script ? `Storyboard regizat · ${shots.length} cadre · ${Math.round(sb?.duration_s ?? shots.reduce((t, s) => t + (s.duration_s ?? 0), 0))} s` : 'Se scrie storyboard-ul.'}</p>
        </div>
        {draft && (
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setOk(Object.fromEntries(shots.map((s) => [s.index, true])))}>Aprobă toate cadrele</button>
            <button type="button" className="btn btn-primary" disabled={!allOk} onClick={() => setConfirm(true)}>Aprobă storyboard-ul</button>
          </>
        )}
        {script && !draft && script.status !== 'failed' && <span className="pill pill-green" style={{ fontSize: 14, padding: '8px 14px' }}>Aprobat · producția rulează</span>}
      </div>
      {err && <div className="alert alert-error" style={{ marginBottom: 16 }}>{err}</div>}

      {!script ? (
        <section className="card empty">
          <span className="bubble"><Icon name="doc" size={30} /></span>
          <h2 style={{ fontSize: 20 }}>{stage?.[0] ?? 'Se scrie'}</h2>
          <p className="muted">{brief?.status === 'failed' ? 'Scenariul nu s-a putut scrie. Încearcă un brief nou, mai clar.' : 'Claude scrie storyboard-ul; apare aici în câteva minute.'}</p>
        </section>
      ) : (
        <>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 20, flexWrap: 'wrap' }}>
            <div className="steps">
              {SCRIPT_STEPS.map(([k, l], i) => <span key={k} className={`step ${i <= stepAt ? 'on' : ''}`}>{l}</span>)}
              {script.status === 'failed' && <span className="step" style={{ background: 'rgba(214,69,44,0.12)', color: '#b3361f' }}>Eșuat</span>}
            </div>
            <span className="spacer" />
            {sb?.quality && <span className="pill pill-gray">{sb.quality === 'draft' ? 'Ciornă' : 'Final'}</span>}
          </div>

          <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', marginBottom: 20 }}>
            <div className="card tight stat"><div className="muted small">Cadre aprobate</div><div className="v">{draft ? `${shots.filter((s) => ok[s.index]).length} din ${shots.length}` : 'Toate'}</div></div>
            <div className="card tight stat"><div className="muted small">Cost estimat · real</div><div className="v">{money(est)} · {money(real)}</div></div>
            <div className="card tight" style={{ flex: '2 1 360px' }}>
              <div className="muted small">Textul postării, din storyboard</div>
              <div style={{ fontSize: 15, marginTop: 6 }}>{sb?.caption ? `„${sb.caption}”` : '–'}</div>
            </div>
          </div>

          <details className="card tight" style={{ marginBottom: 20 }} open={draft}>
            <summary style={{ cursor: 'pointer', fontSize: 17, fontWeight: 600 }}>Brief creativ</summary>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12, marginTop: 14 }}>
              {[
                ['Ideea de la om', brief?.subject],
                ['Scopul', brief ? (brief.goal === 'tickets' ? 'Vânzare de bilete' : 'Lansare de piesă') + (brief.theme ? ` · tema: ${brief.theme}` : '') : null],
                ['Cârligul, primele 2 s', sb?.hook],
                ['Limbajul vizual', sb?.visual_language ? [sb.visual_language.palette, sb.visual_language.light, sb.visual_language.film].filter(Boolean).join(' · ') : null],
                ['Muzica', sb?.music?.asset ? `${sb.music.asset.split('/').pop()}${sb.music.drop_at_shot ? ` · drop pe cadrul ${sb.music.drop_at_shot}` : ''}` : 'Fără piesă în storyboard'],
                ['CTA', sb?.cta?.text ? `${sb.cta.text}${sb.cta.url ? ` · ${sb.cta.url}` : ''}` : null],
              ].filter(([, v]) => v).map(([k, v]) => (
                <div key={k as string} className="soft" style={{ padding: '12px 16px' }}>
                  <div className="muted" style={{ fontSize: 12, fontWeight: 600 }}>{k}</div>
                  <div style={{ fontSize: 14, marginTop: 4, lineHeight: 1.45 }}>{v}</div>
                </div>
              ))}
            </div>
            <p className="muted small" style={{ marginTop: 10 }}>Scris de Claude din ideea ta; prompturile tehnice nu apar aici.</p>
          </details>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {shots.map((s) => {
              const p = prog.get(s.index)
              const on = !!ok[s.index]
              return (
                <article key={s.index} className="card shot">
                  <div className="shot-thumb">
                    {p?.keyframe_url ? <img src={p.keyframe_url} alt={`Cadrul-cheie ${s.index}`} loading="lazy" /> : p?.video_url ? <video src={`${p.video_url}#t=0.5`} muted playsInline preload="metadata" /> : null}
                    {p?.video_url && <a href={p.video_url} target="_blank" rel="noreferrer" className="glass-tag" style={{ top: 'auto', bottom: 6, left: 6, textDecoration: 'none' }}>Video</a>}
                    <span className="shot-num">{s.index}</span>
                  </div>
                  <div className="shot-body">
                    <div style={{ fontSize: 17, fontWeight: 600 }}>{s.action || `Cadrul ${s.index}`}</div>
                    <div className="muted" style={{ fontSize: 12 }}>
                      {[KIND[s.kind ?? ''] ?? s.kind, s.duration_s ? `${s.duration_s} s` : null, s.cut_in ? CUT[s.cut_in.type] ?? s.cut_in.type : null, s.size].filter(Boolean).join(' · ')}
                    </div>
                    {(s.dialogue ?? []).map((d, i) => (
                      <div key={i} className="soft" style={{ padding: '10px 14px', fontSize: 14 }}>„{d.line}”</div>
                    ))}
                    {(s.on_screen_text || s.sfx) && (
                      <div className="muted" style={{ fontSize: 12 }}>
                        {[s.on_screen_text ? `Text: ${s.on_screen_text}` : null, s.sfx ? `Sunet: ${s.sfx}` : null].filter(Boolean).join(' · ')}
                      </div>
                    )}
                    {p?.error && <div className="alert alert-error" style={{ fontSize: 13 }}>{p.error}</div>}
                  </div>
                  <div className="shot-side">
                    <div className="route">
                      <span className="ellipsis" style={{ flexGrow: 1 }}>{modelLabel(p?.video_model ?? s.route?.model)} · {s.route?.resolution ?? '–'}</span>
                      <b style={{ whiteSpace: 'nowrap' }}>{money(p?.video_cost_usd ?? s.route?.est_cost_usd)}</b>
                    </div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      {p?.keyframe_status && <span className={`pill pill-${p.keyframe_status === 'done' ? 'green' : p.keyframe_status === 'failed' ? 'red' : 'blue'}`}>Cadru-cheie {p.keyframe_status === 'done' ? 'gata' : p.keyframe_status === 'failed' ? 'eșuat' : 'în lucru'}</span>}
                      {p?.video_status && <span className={`pill pill-${p.video_status === 'done' ? 'green' : p.video_status === 'failed' ? 'red' : 'blue'}`}>Video {p.video_status === 'done' ? 'gata' : p.video_status === 'failed' ? 'eșuat' : 'în lucru'}</span>}
                    </div>
                    {draft && (
                      <button type="button" className={`btn btn-sm ${on ? '' : 'btn-primary'}`} style={on ? { background: 'rgba(31,157,85,0.12)', color: '#157a41', marginTop: 'auto' } : { marginTop: 'auto' }}
                        onClick={() => setOk({ ...ok, [s.index]: !on })}>{on ? 'Aprobat' : 'Aprobă cadrul'}</button>
                    )}
                  </div>
                </article>
              )
            })}
          </div>
          <p className="muted" style={{ fontSize: 12, margin: '16px 8px 0' }}>Modelul, rezoluția și costul estimat vin din route-ul fiecărui cadru; după rulare se arată costul real din jobs.</p>
        </>
      )}

      {confirm && (
        <Modal title="Pornești producția?" text={`${shots.length} cadre aprobate. Cost video estimat ${money(est)}; cel real se scrie la fiecare job.`}
          onClose={() => setConfirm(false)}
          actions={<><button type="button" className="btn btn-secondary" onClick={() => setConfirm(false)}>Înapoi</button><button type="button" className="btn btn-primary" onClick={approve}>Pornește</button></>} />
      )}
    </>
  )
}
