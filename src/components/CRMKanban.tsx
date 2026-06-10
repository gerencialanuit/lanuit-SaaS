'use client'
import { useState, useRef, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { actualizarFaseProyecto, crearProyecto } from '@/app/actions'
import { FASES_CRM as FASES } from '@/lib/crm'
import FormTerceroModal, { TerceroCreado, OrigenLead, TipoCliente } from '@/components/FormTerceroModal'

// ── Tipos ─────────────────────────────────────────────────────────────────────
type Tarjeta = {
  id:               string
  codigo:           string
  nombre_proyecto:  string
  cliente:          string
  comercial:        string
  total:            number
  fase_crm:         string
  tiene_cotizacion: boolean
  tiene_fsm:        boolean
  cubre_stock:      boolean
}

type Tercero = { id: string; id_tercero: string; nombre: string; comercial?: string | null; ciudad?: string | null }
type Ciudad  = { id: string; nombre: string; departamento: string | null; activo: boolean }

const ESTADOS_PROY = ['ACTIVO', 'COMPLETADO', 'PAUSADO', 'CANCELADO']
const INPUT_CLS    = 'w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-amber-500'

// ── Helpers ───────────────────────────────────────────────────────────────────
function fmtCOP(n: number) {
  if (n === 0) return '$ 0'
  if (n >= 1_000_000_000) return `$ ${(n / 1_000_000_000).toFixed(1)}B`
  if (n >= 1_000_000)     return `$ ${(n / 1_000_000).toFixed(1)}M`
  if (n >= 1_000)         return `$ ${(n / 1_000).toFixed(0)}K`
  return `$ ${n.toLocaleString('es-CO')}`
}
function fmtCOPFull(n: number) {
  return '$ ' + Math.round(n).toLocaleString('es-CO')
}

// ── Modal genérico ────────────────────────────────────────────────────────────
function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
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

// ── Campo texto helper ────────────────────────────────────────────────────────
function Campo({ label, name, defaultValue, placeholder, required }: {
  label: string; name: string; defaultValue?: string | null; placeholder?: string; required?: boolean
}) {
  return (
    <div>
      <label className="block text-xs text-zinc-400 mb-1">
        {label}{required && <span className="text-red-400 ml-0.5">*</span>}
      </label>
      <input name={name} type="text" defaultValue={defaultValue ?? ''} placeholder={placeholder}
        className={INPUT_CLS} />
    </div>
  )
}

// ── Combobox de ciudad ────────────────────────────────────────────────────────
function CiudadCombobox({ name, defaultValue, ciudades }: {
  name: string; defaultValue: string | null; ciudades: Ciudad[]
}) {
  const [query, setQuery] = useState(defaultValue ?? '')
  const [open,  setOpen]  = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => { setQuery(defaultValue ?? '') }, [defaultValue])

  const filtered = query.trim()
    ? ciudades.filter(c => c.nombre.toLowerCase().includes(query.toLowerCase()))
    : ciudades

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
        <div className="absolute z-50 w-full mt-1 bg-zinc-900 border border-zinc-700 rounded-lg shadow-2xl max-h-48 overflow-y-auto">
          {filtered.map(c => (
            <button key={c.id} type="button"
              onMouseDown={() => { setQuery(c.nombre); setOpen(false) }}
              className={`w-full text-left px-3 py-2 text-sm hover:bg-zinc-800 transition-colors ${c.nombre === query ? 'text-amber-400 font-semibold' : 'text-zinc-300'}`}>
              {c.nombre}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

// ── Formulario de nuevo proyecto ──────────────────────────────────────────────
function FormNuevoProyecto({
  terceros: tercerosProp, comerciales, ciudades, origenesLead, tiposCliente, onClose, onSuccess,
}: {
  terceros:     Tercero[]
  comerciales:  string[]
  ciudades:     Ciudad[]
  origenesLead: OrigenLead[]
  tiposCliente: TipoCliente[]
  onClose:      () => void
  onSuccess:    () => void
}) {
  const [error,          setError]          = useState('')
  const [loading,        setLoading]        = useState(false)
  const [clienteId,      setClienteId]      = useState('')
  const [comercial,      setComercial]      = useState('')
  const [ciudad,         setCiudad]         = useState('')
  const [terceros,       setTerceros]       = useState<Tercero[]>(tercerosProp)
  const [creandoTercero, setCreandoTercero] = useState(false)

  const terceroMap = Object.fromEntries(
    terceros.map(t => [t.id, { comercial: t.comercial ?? '', ciudad: t.ciudad ?? '' }])
  )

  function handleClienteChange(id: string) {
    setClienteId(id)
    const datos = terceroMap[id]
    if (!comercial && datos?.comercial) setComercial(datos.comercial)
    setCiudad(datos?.ciudad ?? '')
  }

  function handleTerceroCreado(t: TerceroCreado) {
    const nuevo: Tercero = { id: t.id, id_tercero: '', nombre: t.nombre, comercial: t.comercial, ciudad: t.ciudad }
    setTerceros(prev => [...prev, nuevo].sort((a, b) => a.nombre.localeCompare(b.nombre)))
    setClienteId(t.id)
    if (t.comercial) setComercial(t.comercial)
    if (t.ciudad)    setCiudad(t.ciudad)
    setCreandoTercero(false)
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setLoading(true); setError('')
    try {
      await crearProyecto(new FormData(e.currentTarget))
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
      {/* Cliente */}
      <div>
        <div className="flex items-center justify-between mb-1">
          <label className="text-xs text-zinc-400">
            Tercero / Cliente <span className="text-red-400">*</span>
          </label>
          <button type="button" onClick={() => setCreandoTercero(true)}
            className="text-[10px] text-amber-400 hover:text-amber-300 font-medium transition-colors">
            + Crear Tercero
          </button>
        </div>
        <select name="cliente_id" value={clienteId}
          onChange={e => handleClienteChange(e.target.value)}
          required className={INPUT_CLS}>
          <option value="">— Sin tercero —</option>
          {terceros.map(t => (
            <option key={t.id} value={t.id}>{t.nombre}{t.comercial ? ` · ${t.comercial}` : ''}</option>
          ))}
        </select>
      </div>

      {/* Nombre + Estado */}
      <div className="grid grid-cols-2 gap-4">
        <Campo label="Nombre del proyecto" name="nombre" placeholder="Torre BD — Apto 502" required />
        <div>
          <label className="block text-xs text-zinc-400 mb-1">Estado</label>
          <select name="estado" defaultValue="ACTIVO" className={INPUT_CLS}>
            {ESTADOS_PROY.map(e => <option key={e} value={e}>{e}</option>)}
          </select>
        </div>
      </div>

      {/* Comercial — obligatorio */}
      <div>
        <label className="block text-xs text-zinc-400 mb-1">
          Comercial asignado <span className="text-red-400">*</span>
        </label>
        <select name="comercial" value={comercial}
          onChange={e => setComercial(e.target.value)}
          required className={INPUT_CLS}>
          <option value="">— Selecciona comercial —</option>
          {comerciales.map(c => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>

      {/* Fase CRM */}
      <div>
        <label className="block text-xs text-zinc-400 mb-1">Fase CRM</label>
        <select name="fase_crm" defaultValue="FASE_1" className={INPUT_CLS}>
          {FASES.map(f => <option key={f.id} value={f.id}>F{f.num} · {f.label}</option>)}
        </select>
      </div>

      {/* Ciudad + Dirección */}
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="block text-xs text-zinc-400 mb-1">Ciudad</label>
          <CiudadCombobox name="ciudad" defaultValue={ciudad} ciudades={ciudades} />
        </div>
        <Campo label="Dirección" name="direccion" placeholder="Calle 123" />
      </div>

      {/* Fechas */}
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="block text-xs text-zinc-400 mb-1">Fecha inicio</label>
          <input name="fecha_inicio" type="date"
            className={INPUT_CLS + ' [color-scheme:dark]'} />
        </div>
        <div>
          <label className="block text-xs text-zinc-400 mb-1">Fecha fin</label>
          <input name="fecha_fin" type="date"
            className={INPUT_CLS + ' [color-scheme:dark]'} />
        </div>
      </div>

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
          {loading ? 'Guardando…' : 'Crear proyecto'}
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
            comerciales={comerciales}
            onClose={() => setCreandoTercero(false)}
            onCreado={handleTerceroCreado}
          />
        </div>
      </div>
    )}
    </>
  )
}

// ── Indicadores del estado documental ────────────────────────────────────────
function Indicadores({ t }: { t: Tarjeta }) {
  const items = [
    { key: 'cot',   label: 'COT',   active: t.tiene_cotizacion, color: '#2563bb', title: 'Cotización registrada'        },
    { key: 'fsm',   label: 'FSM',   active: t.tiene_fsm,        color: '#16a34a', title: 'Pedido FSM registrado'        },
    { key: 'oc',    label: 'OC',    active: false,              color: '#ca8a04', title: 'Orden de compra / Importación'},
    { key: 'stock', label: 'Stock', active: t.cubre_stock,      color: '#059669', title: 'Se cubre con stock'           },
  ]
  return (
    <div className="flex gap-1 flex-wrap mt-2">
      {items.map(i => (
        <span key={i.key} title={i.title}
          className="text-[9px] font-bold px-1.5 py-0.5 rounded uppercase tracking-wide border"
          style={i.active
            ? { background: i.color + '25', color: i.color, borderColor: i.color + '50' }
            : { background: '#18181b', color: '#52525b', borderColor: '#3f3f46' }
          }>
          {i.active ? '✓' : '·'} {i.label}
        </span>
      ))}
    </div>
  )
}

// ── Tarjeta ───────────────────────────────────────────────────────────────────
function KanbanCard({
  t, fase, isDragging, onDragStart, onDragEnd,
}: {
  t: Tarjeta; fase: typeof FASES[0]
  isDragging: boolean; onDragStart: (id: string) => void; onDragEnd: () => void
}) {
  const router = useRouter()

  return (
    <div
      draggable
      onDragStart={() => onDragStart(t.id)}
      onDragEnd={onDragEnd}
      className={`bg-zinc-900 border rounded-xl p-3 cursor-grab active:cursor-grabbing select-none
        transition-all duration-150
        ${isDragging ? 'opacity-40 scale-95' : 'hover:shadow-lg hover:-translate-y-0.5'}`}
      style={{ borderColor: fase.bdr + '50' }}
    >
      {/* Nombre del proyecto */}
      <p className="text-white text-xs font-semibold leading-snug line-clamp-2">
        {t.nombre_proyecto}
      </p>

      {/* Cliente — más grande y destacado */}
      <p className="text-zinc-200 text-sm font-medium mt-1 truncate" title={t.cliente}>
        {t.cliente}
      </p>

      {/* Comercial */}
      {t.comercial && (
        <p className="text-amber-400/80 text-[10px] mt-0.5 truncate">
          👤 {t.comercial}
        </p>
      )}

      {/* Monto */}
      {t.total > 0 && (
        <p className="text-white font-bold text-sm mt-1.5" title={fmtCOPFull(t.total)}>
          {fmtCOP(t.total)}
        </p>
      )}

      {/* Indicadores */}
      <Indicadores t={t} />

      {/* Link de detalle */}
      <div className="mt-2 pt-2 border-t border-zinc-800">
        <button
          type="button"
          onMouseDown={e => e.stopPropagation()}
          onClick={e => { e.stopPropagation(); router.push(`/ventas/proyectos/${t.id}`) }}
          className="text-amber-400 hover:text-amber-300 text-[10px] font-medium transition-colors cursor-pointer">
          Ver detalle →
        </button>
      </div>
    </div>
  )
}

// ── Columna ───────────────────────────────────────────────────────────────────
function KanbanColumn({
  fase, tarjetas, draggingId, onDragStart, onDragEnd, onDrop,
}: {
  fase: typeof FASES[0]; tarjetas: Tarjeta[]
  draggingId: string | null; onDragStart: (id: string) => void
  onDragEnd: () => void; onDrop: (faseId: string) => void
}) {
  const [dragOver, setDragOver] = useState(false)
  const total = tarjetas.reduce((s, t) => s + t.total, 0)

  return (
    <div
      className="flex flex-col flex-1 min-w-[180px] rounded-xl overflow-hidden border"
      style={{ borderColor: fase.bdr + '40' }}
      onDragOver={e => { e.preventDefault(); setDragOver(true) }}
      onDragLeave={() => setDragOver(false)}
      onDrop={() => { setDragOver(false); onDrop(fase.id) }}
    >
      {/* Header */}
      <div className="px-2.5 py-2" style={{ background: fase.hdr }}>
        <div className="flex items-center justify-between gap-1">
          <span className="text-white font-bold text-[10px] tracking-wide uppercase leading-tight">
            F{fase.num} {fase.label}
          </span>
          <span className="bg-white/20 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full shrink-0">
            {tarjetas.length}
          </span>
        </div>
        {total > 0 && (
          <p className="text-white/80 text-[10px] font-semibold mt-0.5">{fmtCOP(total)}</p>
        )}
      </div>

      {/* Cuerpo */}
      <div
        className={`flex-1 min-h-[80px] p-1.5 space-y-1.5 overflow-y-auto transition-colors
          ${dragOver ? 'bg-zinc-800/60' : 'bg-zinc-950/80'}`}
        style={{ maxHeight: 'calc(100vh - 230px)' }}
      >
        {tarjetas.length === 0 && (
          <div className={`h-16 flex items-center justify-center rounded-lg border-2 border-dashed text-[10px]
            ${dragOver ? 'border-zinc-500 text-zinc-400' : 'border-zinc-800 text-zinc-700'}`}>
            {dragOver ? 'Soltar' : '—'}
          </div>
        )}
        {tarjetas.map(t => (
          <KanbanCard
            key={t.id} t={t} fase={fase}
            isDragging={draggingId === t.id}
            onDragStart={onDragStart}
            onDragEnd={onDragEnd}
          />
        ))}
        {tarjetas.length > 0 && dragOver && draggingId && (
          <div className="h-10 flex items-center justify-center rounded-lg border-2 border-dashed border-zinc-500 text-[10px] text-zinc-400">
            Soltar aquí
          </div>
        )}
      </div>
    </div>
  )
}

// ── Componente principal ──────────────────────────────────────────────────────
export default function CRMKanban({
  tarjetas: init,
  comercialesLista,
  terceros,
  comerciales,
  ciudades,
  origenesLead,
  tiposCliente,
}: {
  tarjetas:         Tarjeta[]
  comercialesLista: string[]
  terceros:         Tercero[]
  comerciales:      string[]
  ciudades:         Ciudad[]
  origenesLead:     OrigenLead[]
  tiposCliente:     TipoCliente[]
}) {
  const router = useRouter()
  const [tarjetas,        setTarjetas]        = useState<Tarjeta[]>(init)
  const [draggingId,      setDraggingId]      = useState<string | null>(null)
  const [saving,          setSaving]          = useState(false)
  const [busqueda,        setBusqueda]        = useState('')
  const [comercialFiltro, setComercialFiltro] = useState('')
  const [creando,         setCreando]         = useState(false)

  // Filtros combinados
  const filtradas = tarjetas.filter(t => {
    const q = busqueda.toLowerCase()
    const matchTexto = !busqueda.trim() ||
      t.nombre_proyecto.toLowerCase().includes(q) ||
      t.cliente.toLowerCase().includes(q) ||
      t.codigo.toLowerCase().includes(q)
    const matchComercial = !comercialFiltro || t.comercial === comercialFiltro
    return matchTexto && matchComercial
  })

  const totalGlobal = filtradas.reduce((s, t) => s + t.total, 0)

  async function moverTarjeta(id: string, nuevaFase: string) {
    setTarjetas(prev => prev.map(t => t.id === id ? { ...t, fase_crm: nuevaFase } : t))
    try {
      setSaving(true)
      await actualizarFaseProyecto(id, nuevaFase)
    } catch {
      setTarjetas(init)
    } finally {
      setSaving(false)
    }
  }

  function handleDrop(faseId: string) {
    if (!draggingId) return
    const t = tarjetas.find(x => x.id === draggingId)
    if (!t || t.fase_crm === faseId) return
    moverTarjeta(draggingId, faseId)
    setDraggingId(null)
  }

  function handleProyectoCreado() {
    setCreando(false)
    router.refresh()
  }

  return (
    <div className="flex flex-col h-full">

      {/* ── Header: título + botón nuevo proyecto ── */}
      <div className="px-6 py-3 border-b border-zinc-800 shrink-0 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">CRM</h1>
          <p className="text-zinc-500 text-sm mt-0.5">{tarjetas.length} proyectos en pipeline</p>
        </div>
        <button
          onClick={() => setCreando(true)}
          className="flex items-center gap-2 bg-amber-500 hover:bg-amber-400 text-black font-semibold text-sm px-4 py-2 rounded-lg transition-colors">
          + Nuevo proyecto
        </button>
      </div>

      {/* ── Barra de filtros ── */}
      <div className="flex items-center gap-3 px-4 py-2.5 border-b border-zinc-800 shrink-0 flex-wrap">
        {/* Búsqueda texto */}
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500 text-sm">🔍</span>
          <input
            value={busqueda}
            onChange={e => setBusqueda(e.target.value)}
            placeholder="Buscar cliente o proyecto…"
            className="w-full bg-zinc-900 border border-zinc-700 rounded-lg pl-9 pr-3 py-1.5 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-amber-500 transition-colors"
          />
          {busqueda && (
            <button onClick={() => setBusqueda('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-white text-xs">✕</button>
          )}
        </div>

        {/* Filtro por comercial */}
        <div className="relative">
          <select
            value={comercialFiltro}
            onChange={e => setComercialFiltro(e.target.value)}
            className="bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-1.5 text-sm text-white focus:outline-none focus:border-amber-500 appearance-none pr-7 cursor-pointer min-w-[160px]"
          >
            <option value="">👤 Todos los comerciales</option>
            {comercialesLista.map(c => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <span className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-500 pointer-events-none text-xs">▾</span>
        </div>

        {/* Totales */}
        <div className="flex items-center gap-3 text-sm">
          <span className="text-zinc-500">
            {busqueda || comercialFiltro
              ? <>{filtradas.length} <span className="text-zinc-600">de</span> {tarjetas.length}</>
              : <>{tarjetas.length} proyectos</>
            }
          </span>
          {totalGlobal > 0 && (
            <>
              <span className="text-zinc-700">·</span>
              <span className="text-white font-bold">{fmtCOPFull(totalGlobal)}</span>
            </>
          )}
          {saving && <span className="text-amber-400 text-xs animate-pulse ml-2">Guardando…</span>}
        </div>

        {/* Leyenda indicadores */}
        <div className="flex items-center gap-2 ml-auto">
          {[
            { label: 'COT',   color: '#2563bb', title: 'Cotización'       },
            { label: 'FSM',   color: '#16a34a', title: 'Pedido FSM'       },
            { label: 'OC',    color: '#ca8a04', title: 'Orden de Compra'  },
            { label: 'Stock', color: '#059669', title: 'Cubre con Stock'  },
          ].map(i => (
            <span key={i.label} title={i.title}
              className="text-[9px] font-bold px-1.5 py-0.5 rounded border uppercase"
              style={{ background: i.color + '25', color: i.color, borderColor: i.color + '50' }}>
              ✓ {i.label}
            </span>
          ))}
        </div>
      </div>

      {/* ── Tablero Kanban ── */}
      <div className="flex-1 overflow-x-auto overflow-y-hidden">
        <div className="flex gap-2 p-3 h-full w-full">
          {FASES.map(fase => {
            const cols = filtradas.filter(t => t.fase_crm === fase.id)
            return (
              <KanbanColumn
                key={fase.id}
                fase={fase}
                tarjetas={cols}
                draggingId={draggingId}
                onDragStart={id => setDraggingId(id)}
                onDragEnd={() => setDraggingId(null)}
                onDrop={handleDrop}
              />
            )
          })}
        </div>
      </div>

      {/* ── Modal: nuevo proyecto ── */}
      {creando && (
        <Modal title="Nuevo proyecto" onClose={() => setCreando(false)}>
          <FormNuevoProyecto
            terceros={terceros}
            comerciales={comerciales}
            ciudades={ciudades}
            origenesLead={origenesLead}
            tiposCliente={tiposCliente}
            onClose={() => setCreando(false)}
            onSuccess={handleProyectoCreado}
          />
        </Modal>
      )}
    </div>
  )
}
