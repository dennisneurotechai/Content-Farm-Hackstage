// Recuzita (/recuzita, fila de lângă Avatare; docs/17-reteta-standard.md, secțiunea Recuzita): biblioteca obiectelor recurente
// din clipuri (biletul Beach, Please!, un logo, un obiect de scenă). Sus, formularul de adăugare: poza (urcată în media/props/),
// numele, alte nume și o descriere scurtă, fiecare câmp cu iconița lui; dedesubt, grila obiectelor, fiecare cu „Scoate”. Citește și scrie tabela props.
// Poza e referința exactă pe care o primesc cadrele-cheie și video-ul; regizorul alege obiectele vizibile în fiecare cadru.
import { useEffect, useRef, useState, type FormEvent } from 'react'
import AvatarTabs from '../components/AvatarTabs'
import { supabase } from '../lib/supabase'
import { mediaUrl, type Prop } from '../lib/data'
import Icon from '../components/Icon'
import { useGallery } from '../components/Gallery'
import Modal from '../components/Modal'
import PageHeader from '../components/PageHeader'
import Toolbar from '../components/Toolbar'
import '../styles/avatare.css'

// Poza: cel mult atâția MB; directorul din bucketul media
const MAX_MB = 15
const DIR = 'props'

export default function Recuzita() {
  const [props, setProps] = useState<Prop[] | null>(null)
  const [q, setQ] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [name, setName] = useState('')
  const [desc, setDesc] = useState('')
  const [aliases, setAliases] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ kind: 'error' | 'ok'; text: string } | null>(null)
  const [del, setDel] = useState<Prop | null>(null)             // obiectul de scos, cât e deschisă confirmarea
  const input = useRef<HTMLInputElement>(null)
  const gallery = useGallery()                                  // galeria pe tot ecranul, cu săgeți printre obiecte
  const preview = file ? URL.createObjectURL(file) : null

  // Biblioteca, cele mai noi primele
  async function load() {
    if (!supabase) return
    const { data } = await supabase.from('props').select('*').order('created_at', { ascending: false })
    setProps((data as Prop[]) ?? [])
  }
  useEffect(() => { load() }, [])
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview) }, [preview])

  const ready = !!file && name.trim().length >= 2 && !busy

  // Urcă poza în media/props/ și scrie rândul în props
  async function add(e: FormEvent) {
    e.preventDefault()
    if (!supabase || !file || !ready) return
    if (file.size > MAX_MB * 1048576) { setMsg({ kind: 'error', text: `Poza trece de ${MAX_MB} MB.` }); return }
    setBusy(true); setMsg(null)
    const path = `${DIR}/${Date.now()}-${file.name.toLowerCase().replace(/[^a-z0-9.]+/g, '-')}`
    const up = await supabase.storage.from('media').upload(path, file, { contentType: file.type || 'image/jpeg' })
    if (up.error) { setBusy(false); setMsg({ kind: 'error', text: 'Poza nu s-a urcat: ' + up.error.message }); return }
    const { error } = await supabase.from('props').insert({ name: name.trim(), description: desc.trim() || null, image_url: path,
      aliases: aliases.split(',').map((a) => a.trim()).filter(Boolean) })
    setBusy(false)
    if (error) { setMsg({ kind: 'error', text: 'Nu s-a salvat: ' + error.message }); return }
    setFile(null); setName(''); setDesc(''); setAliases('')
    if (input.current) input.current.value = ''
    setMsg({ kind: 'ok', text: 'Obiectul e în bibliotecă și se poate alege pe orice brief.' })
    load()
  }

  // Scoate obiectul din bibliotecă (poza rămâne în media, ca brief-urile vechi să nu piardă referința)
  async function remove(p: Prop) {
    if (!supabase) return
    const { error } = await supabase.from('props').delete().eq('id', p.id)
    setDel(null)
    if (error) setMsg({ kind: 'error', text: 'Nu s-a scos: ' + error.message })
    else load()
  }

  const needle = q.trim().toLowerCase()
  const shown = (props ?? []).filter((p) => !needle || [p.name, p.description ?? '', ...(p.aliases ?? [])].join(' ').toLowerCase().includes(needle))

  return (
    <>
      <PageHeader title="Recuzită" subtitle="Obiectele care apar des în clipuri, cu poza lor ca referință exactă pentru cadre și video." tabs={<AvatarTabs />}
        meta={props ? <span>{props.length} {props.length === 1 ? 'obiect' : 'obiecte'}</span> : undefined} />

      {/* Adăugarea: poza în stânga; în dreapta numele și alte nume pe un rând, descrierea dedesubt */}
      <form className="card rz-form" onSubmit={add}>
        <button type="button" className="rz-drop" onClick={() => input.current?.click()} aria-label={file ? 'Schimbă poza' : 'Alege poza'}>
          {preview ? <img src={preview} alt="" /> : <><Icon name="image" size={26} /><span>Poza obiectului</span><small>pe fundal simplu, bine luminat</small></>}
        </button>
        <input ref={input} type="file" accept="image/*" hidden onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        <div className="rz-fields">
          <h2 className="rz-title"><Icon name="plus" size={18} />Obiect nou</h2>
          <div className="rz-row">
            <div>
              <label className="label rz-label" htmlFor="rz-name"><Icon name="ticket" size={16} />Numele</label>
              <input id="rz-name" className="input" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder="Biletul Beach, Please!" />
            </div>
            <div>
              <label className="label rz-label" htmlFor="rz-al"><Icon name="list" size={16} />Alte nume <span className="rz-opt">(opțional, cu virgulă)</span></label>
              <input id="rz-al" className="input" value={aliases} onChange={(e) => setAliases(e.target.value)} placeholder="bilet, biletul de festival" />
            </div>
          </div>
          <div>
            <label className="label rz-label" htmlFor="rz-desc"><Icon name="doc" size={16} />Descrierea, pe scurt</label>
            <input id="rz-desc" className="input" value={desc} maxLength={240} onChange={(e) => setDesc(e.target.value)} placeholder="Bilet fizic, carton lucios, logo-ul festivalului și data vizibile" />
          </div>
          {msg && <div className={`alert ${msg.kind === 'error' ? 'alert-error' : 'alert-ok'}`} role="status">{msg.text}</div>}
          <div className="rz-actions">
            <button type="submit" className="btn btn-primary" disabled={!ready}><Icon name="upload" size={16} />{busy ? 'Se urcă…' : 'Adaugă în recuzită'}</button>
            <span className="rz-hint"><Icon name="sparkle" size={16} />Poza devine referința exactă pentru cadre și video.</span>
          </div>
        </div>
      </form>

      <Toolbar search={q} onSearch={setQ} placeholder="Caută un obiect" />
      {props === null ? (
        <div className="rz-grid" aria-busy="true">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton rz-skel" />)}</div>
      ) : shown.length === 0 ? (
        <section className="card empty"><span className="bubble"><Icon name="image" size={30} /></span>
          <h2>{props.length ? 'Niciun obiect găsit' : 'Recuzita e goală'}</h2>
          <p className="muted">{props.length ? 'Încearcă alt nume.' : 'Adaugă primul obiect: biletul, brățara, un logo.'}</p></section>
      ) : (
        <div className="rz-grid">
          {shown.map((p) => (
            <article key={p.id} className="card tight rz-card">
              <button type="button" className="rz-img" aria-label={`${p.name}, pe tot ecranul`} onClick={() => gallery.open(shown.map((x) => ({ src: mediaUrl(x.image_url) ?? '', alt: x.name })), shown.indexOf(p))}><img src={mediaUrl(p.image_url) ?? undefined} alt={p.name} loading="lazy" decoding="async" /></button>
              <div className="rz-body">
                <b>{p.name}</b>
                {p.description && <p>{p.description}</p>}
                {(p.aliases ?? []).length > 0 && <div className="rz-alias"><Icon name="list" size={14} />{p.aliases!.map((a) => <span key={a} className="pill pill-gray">{a}</span>)}</div>}
              </div>
              <button type="button" className="btn btn-secondary btn-sm rz-del" onClick={() => setDel(p)}><Icon name="close" size={16} />Scoate</button>
            </article>
          ))}
        </div>
      )}
      {del && <Modal title={`Scoți „${del.name}” din recuzită?`} text="Nu mai poate fi ales pe brief-uri noi. Brief-urile vechi își păstrează poza." onClose={() => setDel(null)}
        actions={<><button type="button" className="btn btn-secondary" onClick={() => setDel(null)}><Icon name="close" size={16} />Anulează</button>
          <button type="button" className="btn btn-danger" onClick={() => remove(del)}><Icon name="close" size={16} />Scoate</button></>} />}
      {gallery.node}
    </>
  )
}
