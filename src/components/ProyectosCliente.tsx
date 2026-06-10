'use client'
import { useState, useCallback, useRef, useEffect } from 'react'
import Link from 'next/link'
import { crearProyecto, actualizarProyecto, actualizarFaseProyecto } from '@/app/actions'
import { FASES_CRM, getFase } from '@/lib/crm'
import FormTerceroModal, { TerceroCreado, OrigenLead, TipoCliente } from '@/components/FormTerceroModal'

function fmtCOP(n: number) {
  if (n >= 1_000_000_000) return `$${(n / 1_000_000_000).toFixed(1)}B`
  if (n >= 1_000_000)     return `$${(n / 1_000_000).toFixed(1)}M`
  if (n >= 1_000)         return `$${(n / 1_000).toFixed(0)}K`
  return `$${n.toLocaleString('es-CO')}`
}

const ESTADOS = ['ACTIVO','COMPLETADO','PAUSADO','CANCELADO']
const ESTADO_COLORS: Record<string,string> = {
  ACTIVO:     'bg-green-500/15 text-green-400',
  COMPLETADO: 'bg-blue-500/15 text-blue-400',
  PAUSADO:    'bg-yellow-500/15 text-yellow-400',
  CANCELADO:  'bg-red-500/15 text-red-400',
}

type Tercero   = { id: string; id_tercero: string; nombre: string; comercial?: string | null; ciudad?: string | null }
type Comercial = { id: string; nombre: string }
type Ciudad    = { id: string; nombre: string; departamento: string | null; activo: boolean }
// OrigenLead y TipoCliente se importan desde FormTerceroModal

const INPUT_CLS = 'w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-amber-500'

// ── Combobox de ciudad ──────────────────────────────────────────────────────
function CiudadCombobox({ name, defaultValue, ciudades }: {
  name: string; defaultValue: string | null; ciudades: Ciudad[]
}) {
  const [query, setQuery] = useState(defaultValue ?? '')
  const [open,  setOpen]  = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  // Sincroniza cuando defaultValue cambia (al seleccionar un tercero distinto)
  useEffect(() => { setQuery(defaultValue ?? '') }, [defaultValue])

  const activas  = ciudades.filter(c => c.activo)
  const filtered = query.trim()
    ? activas.filter(c => c.nombre.toLowerCase().includes(query.toLowerCase()))
    : activas

  useEffect(() => {
    function handler(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  return (
    <div ref={ref} className="relative">
      <input type="hidden" name={name} value={query} />
      <input
        type="text"
        value={query}
        onChange={e => { setQuery(e.target.value); setOpen(true) }}
        onFocus={() => setOpen(true)}
        placeholder="Escribe o selecciona una ciudad"
        autoComplete="off"
        className={INPUT_CLS}
      />
      {open && filtered.length > 0 && (
        <div className="absolute z-50 w-full mt-1 bg-zinc-900 border border-zinc-700 rounded-lg shadow-2xl max-h-52 overflow-y-auto">
          {filtered.map(c => (
            <button
              key={c.id}
              type="button"
              onMouseDown={() => { setQuery(c.nombre); setOpen(false) }}
              className={`w-full text-left px-3 py-2 text-sm transition-colors hover:bg-zinc-800 ${
                c.nombre === query ? 'text-amber-400 font-semibold' : 'text-zinc-300'
              }`}>
              {c.nombre}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
type Proyecto = {
  id: string; id_proyecto: string; codigo: string; nombre: string
  cliente_id: string|null; cliente: Tercero|null; ciudad: string|null
  direccion: string|null; responsable: string|null; estado: string|null
  fase_crm: string|null; comercial: string|null
  fecha_inicio: string|null; fecha_fin: string|null; activo: boolean
  created_at?: string | null
  total_cotizacion?: number
  total_fsm?: number | null
}

// ── Selector inline de fase CRM ──────────────────────────────────────────
function FaseBadge({ proyectoId, faseId, onChange }: {
  proyectoId: string
  faseId:     string | null
  onChange:   (nuevo: string) => void
}) {
  const [open,    setOpen]    = useState(false)
  const [saving,  setSaving]  = useState(false)
  const fase = getFase(faseId)

  async function seleccionar(id: string) {
    setOpen(false)
    if (id === (faseId ?? 'FASE_1')) return
    setSaving(true)
    try {
      await actualizarFaseProyecto(proyectoId, id)
      onChange(id)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="relative">
      <button
        onClick={() => setOpen(o => !o)}
        disabled={saving}
        className="flex items-center gap-1.5 px-2 py-1 rounded-lg text-xs font-semibold border transition-all hover:opacity-90 disabled:opacity-50 whitespace-nowrap"
        style={{ background: fase.hdr + '30', borderColor: fase.bdr + '60', color: '#fff' }}
      >
        <span style={{ color: fase.bdr }}>●</span>
        F{fase.num} · {fase.label}
        {saving ? <span className="animate-spin">↻</span> : <span className="text-zinc-400">▾</span>}
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="absolute left-0 top-full mt-1 z-20 bg-zinc-900 border border-zinc-700 rounded-xl shadow-2xl py-1 w-56 max-h-72 overflow-y-auto">
            {FASES_CRM.map(f => (
              <button
                key={f.id}
                onClick={() => seleccionar(f.id)}
                className={`w-full flex items-center gap-2 px-3 py-2 text-xs hover:bg-zinc-800 transition-colors text-left
                  ${f.id === (faseId ?? 'FASE_1') ? 'bg-zinc-800/60' : ''}`}
              >
                <span className="w-2 h-2 rounded-full shrink-0" style={{ background: f.bdr }} />
                <span className="text-zinc-300">F{f.num}</span>
                <span className="text-white">{f.label}</span>
                {f.id === (faseId ?? 'FASE_1') && <span className="ml-auto text-amber-400">✓</span>}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  )
}

/* ── Modal genérico ─────────────────────────────────────────────────────── */
function Modal({ title, onClose, children }: { title: string; onClose: ()=>void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
      <div className="bg-zinc-950 border border-zinc-700 rounded-xl w-full max-w-lg shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-800 sticky top-0 bg-zinc-950">
          <h2 className="text-white font-semibold">{title}</h2>
          <button onClick={onClose} className="text-zinc-500 hover:text-white text-2xl leading-none">×</button>
        </div>
        {children}
      </div>
    </div>
  )
}

function Campo({ label, name, defaultValue, placeholder, required, type = 'text' }: any) {
  return (
    <div>
      <label className="block text-xs text-zinc-400 mb-1">
        {label}{required && <span className="text-red-400 ml-0.5">*</span>}
      </label>
      <input name={name} type={type} defaultValue={defaultValue ?? ''} placeholder={placeholder}
        className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-amber-500" />
    </div>
  )
}

/* ── Formulario (componente independiente, no anidado) ──────────────────── */
function FormProyecto({
  p, terceros: tercerosProp, comerciales, ciudades, origenesLead, tiposCliente, onClose, onSuccess,
}: {
  p?: Proyecto; terceros: Tercero[]; comerciales: Comercial[]; ciudades: Ciudad[]
  origenesLead: OrigenLead[]; tiposCliente: TipoCliente[]
  onClose: ()=>void; onSuccess: ()=>void
}) {
  const [error,          setError]          = useState('')
  const [loading,        setLoading]        = useState(false)
  const [clienteId,      setClienteId]      = useState(p?.cliente_id ?? '')
  const [comercial,      setComercial]      = useState(p?.comercial ?? '')
  const [ciudad,         setCiudad]         = useState(p?.ciudad ?? '')
  const [terceros,       setTerceros]       = useState<Tercero[]>(tercerosProp)
  const [creandoTercero, setCreandoTercero] = useState(false)

  // Mapa id → { comercial, ciudad } del tercero para auto-fill
  const terceroMap = Object.fromEntries(
    terceros.map(t => [t.id, { comercial: t.comercial ?? '', ciudad: t.ciudad ?? '' }])
  )

  function handleClienteChange(id: string) {
    setClienteId(id)
    const datos = terceroMap[id]
    if (!comercial && datos?.comercial) setComercial(datos.comercial)
    if (!p?.ciudad) setCiudad(datos?.ciudad ?? '')
  }

  function handleTerceroCreado(t: TerceroCreado) {
    const nuevo: Tercero = { id: t.id, id_tercero: '', nombre: t.nombre, comercial: t.comercial, ciudad: t.ciudad }
    setTerceros(prev => [...prev, nuevo].sort((a, b) => a.nombre.localeCompare(b.nombre)))
    setClienteId(t.id)
    if (t.comercial && !comercial) setComercial(t.comercial)
    if (t.ciudad && !p?.ciudad)    setCiudad(t.ciudad)
    setCreandoTercero(false)
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setLoading(true); setError('')
    const fd = new FormData(e.currentTarget)
    try {
      if (p) { await actualizarProyecto(fd) } else { await crearProyecto(fd) }
      onSuccess()
    } catch (err: any) {
      setError(err.message ?? 'Error al guardar')
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
    <form onSubmit={handleSubmit} className="p-6 space-y-4">
      {p && <input type="hidden" name="id" value={p.id} />}

      <div>
        <div className="flex items-center justify-between mb-1">
          <label className="text-xs text-zinc-400">
            Tercero / Cliente <span className="text-red-400">*</span>
          </label>
          {!p && (
            <button type="button" onClick={() => setCreandoTercero(true)}
              className="text-[10px] text-amber-400 hover:text-amber-300 font-medium transition-colors">
              + Crear Tercero
            </button>
          )}
        </div>
        <select
          name="cliente_id"
          value={clienteId}
          onChange={e => handleClienteChange(e.target.value)}
          className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-amber-500"
        >
          <option value="">— Sin tercero —</option>
          {terceros.map(t => (
            <option key={t.id} value={t.id}>
              {t.nombre}{t.comercial ? ` · ${t.comercial}` : ''}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <Campo label="Nombre del proyecto" name="nombre" defaultValue={p?.nombre} placeholder="Proyecto ABC" required />
        {p ? (
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Código</label>
            <div className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-amber-400 font-mono text-sm">
              {p.codigo}
            </div>
            <input type="hidden" name="codigo" value={p.codigo} />
          </div>
        ) : (
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Código</label>
            <div className="w-full bg-zinc-900/50 border border-zinc-800 rounded-lg px-3 py-2 text-zinc-500 text-sm italic">
              Se genera automáticamente
            </div>
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="block text-xs text-zinc-400 mb-1">Estado</label>
          <select name="estado" defaultValue={p?.estado ?? 'ACTIVO'}
            className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-amber-500">
            {ESTADOS.map(e => <option key={e} value={e}>{e}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-xs text-zinc-400 mb-1">Responsable interno</label>
          <input
            name="responsable"
            defaultValue={p?.responsable ?? ''}
            placeholder="Responsable interno…"
            className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-amber-500"
          />
        </div>
      </div>

      {/* Comercial del proyecto — independiente del tercero */}
      <div>
        <label className="block text-xs text-zinc-400 mb-1">
          Comercial asignado
          <span className="text-zinc-600 ml-1">(se pre-llena del tercero, editable por proyecto)</span>
        </label>
        <select
          name="comercial"
          value={comercial}
          onChange={e => setComercial(e.target.value)}
          className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-amber-500"
        >
          <option value="">— Sin comercial —</option>
          {comerciales.map(c => (
            <option key={c.id} value={c.nombre}>{c.nombre}</option>
          ))}
        </select>
      </div>

      <div>
        <label className="block text-xs text-zinc-400 mb-1">Fase CRM</label>
        <select name="fase_crm" defaultValue={p?.fase_crm ?? 'FASE_1'}
          className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-amber-500">
          {FASES_CRM.map(f => (
            <option key={f.id} value={f.id}>F{f.num} · {f.label}</option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="block text-xs text-zinc-400 mb-1">Ciudad</label>
          <CiudadCombobox name="ciudad" defaultValue={ciudad} ciudades={ciudades} />
        </div>
        <Campo label="Dirección" name="direccion" defaultValue={p?.direccion} placeholder="Calle 123" />
      </div>

      <div className="grid grid-cols-2 gap-4">
        <Campo label="Fecha inicio" name="fecha_inicio" type="date" defaultValue={p?.fecha_inicio} />
        <Campo label="Fecha fin"    name="fecha_fin"    type="date" defaultValue={p?.fecha_fin} />
      </div>

      {p && (
        <label className="flex items-center gap-2 text-sm text-zinc-300 cursor-pointer">
          <input type="hidden" name="activo" value="false" />
          <input type="checkbox" name="activo" value="true" defaultChecked={p.activo} className="accent-amber-500 w-4 h-4" />
          Activo
        </label>
      )}

      {error && (
        <p className="text-red-400 text-sm bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">{error}</p>
      )}

      <div className="flex gap-3 pt-1">
        <button type="button" onClick={onClose}
          className="flex-1 px-4 py-2 rounded-lg border border-zinc-700 text-zinc-400 hover:text-white text-sm">
          Cancelar
        </button>
        <button type="submit" disabled={loading}
          className="flex-1 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-semibold text-sm disabled:opacity-50">
          {loading ? 'Guardando...' : p ? 'Guardar cambios' : 'Crear proyecto'}
        </button>
      </div>
    </form>

    {/* Sub-modal: crear tercero */}
    {creandoTercero && (
      <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-[60] p-4">
        <div className="bg-zinc-950 border border-zinc-700 rounded-xl w-full max-w-lg shadow-2xl max-h-[90vh] overflow-y-auto">
          <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-800 sticky top-0 bg-zinc-950">
            <h2 className="text-white font-semibold">Nuevo Tercero</h2>
            <button onClick={() => setCreandoTercero(false)} className="text-zinc-500 hover:text-white text-2xl leading-none">×</button>
          </div>
          <FormTerceroModal
            origenesLead={origenesLead}
            tiposCliente={tiposCliente}
            ciudades={ciudades}
            comerciales={comerciales.map(c => c.nombre)}
            onClose={() => setCreandoTercero(false)}
            onCreado={handleTerceroCreado}
          />
        </div>
      </div>
    )}
    </>
  )
}

/* ── Componente principal ───────────────────────────────────────────────── */
export default function ProyectosCliente({ proyectos: init, terceros, comerciales, ciudades, origenesLead, tiposCliente }: { proyectos: Proyecto[]; terceros: Tercero[]; comerciales: Comercial[]; ciudades: Ciudad[]; origenesLead: OrigenLead[]; tiposCliente: TipoCliente[] }) {
  const [proyectos, setProyectos] = useState<Proyecto[]>(init)
  const [busqueda,  setBusqueda]  = useState('')
  const [creando,   setCreando]   = useState(false)
  const [editando,  setEditando]  = useState<Proyecto|null>(null)

  const recargar = useCallback(async () => {
    try {
      const res  = await fetch('/api/proyectos', { cache: 'no-store' })
      const data = await res.json()
      if (Array.isArray(data)) setProyectos(data)
    } catch { /* silencioso */ }
  }, [])

  const filtrados = proyectos.filter(p => {
    const q = busqueda.toLowerCase()
    return p.nombre.toLowerCase().includes(q) ||
      p.codigo.toLowerCase().includes(q) ||
      (p.cliente?.nombre ?? '').toLowerCase().includes(q) ||
      (p.responsable ?? '').toLowerCase().includes(q)
  })

  function handleSuccess() {
    setCreando(false)
    setEditando(null)
    recargar()
  }

  return (
    <>
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-white">Proyectos</h1>
            <p className="text-zinc-500 text-sm mt-0.5">{filtrados.length} de {proyectos.length} proyectos</p>
          </div>
          <button onClick={() => setCreando(true)}
            className="flex items-center gap-2 bg-amber-500 hover:bg-amber-400 text-black font-semibold text-sm px-4 py-2 rounded-lg transition-colors">
            + Nuevo proyecto
          </button>
        </div>

        <input value={busqueda} onChange={e => setBusqueda(e.target.value)}
          placeholder="Buscar por tercero, proyecto, código o responsable…"
          className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-4 py-2 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-amber-500" />

        <div className="bg-zinc-950 rounded-xl border border-zinc-800 overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-zinc-500 text-xs uppercase border-b border-zinc-800">
                <th className="text-left px-5 py-3">Creado</th>
                <th className="text-left px-5 py-3">Código</th>
                <th className="text-left px-5 py-3">Proyecto</th>
                <th className="text-left px-5 py-3">Tercero</th>
                <th className="text-left px-5 py-3">Comercial asignado</th>
                <th className="text-left px-5 py-3">Ciudad</th>
                <th className="text-left px-5 py-3">Inicio</th>
                <th className="text-left px-5 py-3">Fin</th>
                <th className="text-center px-5 py-3">Estado</th>
                <th className="text-right px-5 py-3">Cotización</th>
                <th className="text-right px-5 py-3">Pedido FSM</th>
                <th className="text-left px-5 py-3">Fase CRM</th>
                <th className="text-center px-5 py-3">Editar</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800">
              {filtrados.map(p => (
                <tr key={p.id} className="hover:bg-zinc-900/50 transition-colors group">
                  {/* CREADO — usa created_at si existe, si no extrae del código */}
                  <td className="px-5 py-3 text-zinc-400 text-xs whitespace-nowrap font-mono">
                    {(() => {
                      // Intentar created_at primero (viene en * si existe en la tabla)
                      if (p.created_at) {
                        const d = new Date(p.created_at)
                        const dd   = String(d.getDate()).padStart(2,'0')
                        const mm   = String(d.getMonth()+1).padStart(2,'0')
                        const yyyy = d.getFullYear()
                        const hh   = String(d.getHours()).padStart(2,'0')
                        const min  = String(d.getMinutes()).padStart(2,'0')
                        return `${dd}/${mm}/${yyyy} ${hh}:${min}`
                      }
                      // Fallback: extraer fecha del código PROY-YYYYMMDD-XXXX
                      const m = p.codigo?.match(/(\d{8})/)
                      if (m) {
                        const s = m[1]
                        return `${s.slice(6,8)}/${s.slice(4,6)}/${s.slice(0,4)}`
                      }
                      return <span className="text-zinc-700">—</span>
                    })()}
                  </td>
                  {/* CÓDIGO */}
                  <td className="px-5 py-3 font-mono text-xs">
                    <Link
                      href={`/ventas/proyectos/${p.id}`}
                      className="text-amber-400 hover:text-amber-300 hover:underline transition-colors"
                      title="Ver historia del proyecto"
                    >
                      {p.codigo}
                    </Link>
                  </td>
                  {/* PROYECTO */}
                  <td className="px-5 py-3 text-zinc-200">{p.nombre}</td>
                  {/* TERCERO */}
                  <td className="px-5 py-3 text-white font-medium">{p.cliente?.nombre ?? <span className="text-zinc-600">—</span>}</td>
                  {/* COMERCIAL ASIGNADO */}
                  <td className="px-5 py-3 text-zinc-400 text-xs">{p.comercial ?? <span className="text-zinc-600">—</span>}</td>
                  <td className="px-5 py-3 text-zinc-400">{p.ciudad ?? '—'}</td>
                  <td className="px-5 py-3 text-zinc-400 text-xs">{p.fecha_inicio ?? '—'}</td>
                  <td className="px-5 py-3 text-zinc-400 text-xs">{p.fecha_fin ?? '—'}</td>
                  <td className="px-5 py-3 text-center">
                    <span className={`text-xs px-2 py-0.5 rounded-full ${ESTADO_COLORS[p.estado ?? ''] ?? 'bg-zinc-800 text-zinc-500'}`}>
                      {p.estado ?? '—'}
                    </span>
                  </td>
                  {/* Valor cotización */}
                  <td className="px-5 py-3 text-right">
                    {p.total_cotizacion && p.total_cotizacion > 0 ? (
                      <span className="text-xs font-bold text-blue-400" title={`$${Math.round(p.total_cotizacion).toLocaleString('es-CO')}`}>
                        {fmtCOP(p.total_cotizacion)}
                      </span>
                    ) : (
                      <span className="text-zinc-700 text-xs">—</span>
                    )}
                  </td>
                  {/* Valor pedido FSM */}
                  <td className="px-5 py-3 text-right">
                    {p.total_fsm != null && p.total_fsm > 0 ? (
                      <span className="text-xs font-bold text-emerald-400" title={`$${Math.round(p.total_fsm).toLocaleString('es-CO')}`}>
                        {fmtCOP(p.total_fsm)}
                      </span>
                    ) : p.total_fsm === null ? (
                      <span className="text-zinc-700 text-xs">—</span>
                    ) : (
                      <span className="text-zinc-700 text-xs">—</span>
                    )}
                  </td>
                  <td className="px-5 py-3">
                    <FaseBadge
                      proyectoId={p.id}
                      faseId={p.fase_crm}
                      onChange={nuevaFase => setProyectos(prev =>
                        prev.map(x => x.id === p.id ? { ...x, fase_crm: nuevaFase } : x)
                      )}
                    />
                  </td>
                  <td className="px-5 py-3 text-center">
                    <button onClick={() => setEditando(p)}
                      className="text-zinc-500 hover:text-amber-400 border border-zinc-700 hover:border-amber-500/50 rounded px-2 py-1 text-xs opacity-0 group-hover:opacity-100 transition-all">
                      ✏️ Editar
                    </button>
                  </td>
                </tr>
              ))}
              {filtrados.length === 0 && (
                <tr>
                  <td colSpan={14} className="px-5 py-12 text-center text-zinc-600">
                    {busqueda ? `Sin resultados para "${busqueda}"` : 'Sin proyectos'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {creando && (
        <Modal title="Nuevo proyecto" onClose={() => setCreando(false)}>
          <FormProyecto terceros={terceros} comerciales={comerciales} ciudades={ciudades} origenesLead={origenesLead} tiposCliente={tiposCliente} onClose={() => setCreando(false)} onSuccess={handleSuccess} />
        </Modal>
      )}
      {editando && (
        <Modal title={`Editar — ${editando.nombre}`} onClose={() => setEditando(null)}>
          <FormProyecto p={editando} terceros={terceros} comerciales={comerciales} ciudades={ciudades} origenesLead={origenesLead} tiposCliente={tiposCliente} onClose={() => setEditando(null)} onSuccess={handleSuccess} />
        </Modal>
      )}
    </>
  )
}
