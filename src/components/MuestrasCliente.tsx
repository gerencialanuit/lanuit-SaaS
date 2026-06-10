'use client'
import { useState, useTransition, useRef, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { crearSolicitudMuestra, actualizarEstadoMuestra } from '@/app/actions'

// ── Tipos ──────────────────────────────────────────────────────────────────
type Muestra = {
  id: string
  numero: string
  proyecto_id: string | null
  proyecto_nombre: string | null
  producto_id: string | null
  producto_nombre: string
  cantidad: number
  bodega: string | null
  estado: string
  fecha_envio: string | null
  fecha_devolucion_esperada: string | null
  fecha_devolucion_real: string | null
  observaciones: string | null
  usuario: string | null
  created_at: string
}

type Producto   = { referencia: string; descripcion: string; stock: number }
type Proyecto   = { id: string; codigo: string; nombre: string }
type Comercial  = { id: string; nombre: string }

// ── Helpers ────────────────────────────────────────────────────────────────
function fmtDate(d: string | null) {
  if (!d) return '—'
  return new Date(d).toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' })
}

const ESTADOS: Record<string, { label: string; color: string; bg: string; border: string }> = {
  enviada:   { label: 'Enviada',   color: '#f59e0b', bg: '#f59e0b20', border: '#f59e0b50' },
  en_prueba: { label: 'En prueba', color: '#3b82f6', bg: '#3b82f620', border: '#3b82f650' },
  devuelta:  { label: 'Devuelta',  color: '#22c55e', bg: '#22c55e20', border: '#22c55e50' },
  perdida:   { label: 'Perdida',   color: '#ef4444', bg: '#ef444420', border: '#ef444450' },
}

function EstadoBadge({ estado }: { estado: string }) {
  const e = ESTADOS[estado] ?? { label: estado, color: '#71717a', bg: '#71717a20', border: '#71717a50' }
  return (
    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wide"
      style={{ background: e.bg, color: e.color, border: `1px solid ${e.border}` }}>
      {e.label}
    </span>
  )
}

// ── Autocomplete de producto ────────────────────────────────────────────────
function ProductoSearch({
  productos,
  onSelect,
}: {
  productos: Producto[]
  onSelect: (referencia: string, label: string) => void
}) {
  const [query, setQuery]       = useState('')
  const [open, setOpen]         = useState(false)
  const [selected, setSelected] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  const filtrados = query.length === 0 ? [] : productos.filter(p => {
    const q = query.toLowerCase()
    return (
      p.referencia.toLowerCase().includes(q) ||
      p.descripcion.toLowerCase().includes(q)
    )
  }).slice(0, 12)

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [])

  function pick(p: Producto) {
    const label = `${p.referencia} — ${p.descripcion}`
    setQuery(label)
    setSelected(true)
    setOpen(false)
    onSelect(p.referencia, label)
  }

  function handleChange(val: string) {
    setQuery(val)
    setSelected(false)
    setOpen(val.length > 0)
    onSelect('', val)
  }

  return (
    <div ref={ref} className="relative">
      <input
        type="text"
        value={query}
        onChange={e => handleChange(e.target.value)}
        onFocus={() => { if (query.length > 0 && !selected) setOpen(true) }}
        placeholder="Escribe referencia o descripción del producto…"
        required
        className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white placeholder-zinc-600 focus:outline-none focus:border-amber-500"
      />
      {open && filtrados.length > 0 && (
        <ul className="absolute z-50 w-full mt-1 bg-zinc-900 border border-zinc-700 rounded-lg shadow-2xl max-h-56 overflow-y-auto">
          {filtrados.map(p => (
            <li
              key={p.referencia}
              onMouseDown={() => pick(p)}
              className="flex items-center justify-between gap-3 px-3 py-2.5 cursor-pointer hover:bg-zinc-800 transition-colors border-b border-zinc-800/60 last:border-0"
            >
              <div className="flex items-baseline gap-2 min-w-0">
                <span className="text-amber-400 font-mono text-xs font-bold shrink-0">{p.referencia}</span>
                <span className="text-zinc-200 text-sm truncate">{p.descripcion}</span>
              </div>
              {/* Stock disponible */}
              <span
                className="shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-full"
                style={p.stock > 0
                  ? { background: '#22c55e20', color: '#22c55e', border: '1px solid #22c55e40' }
                  : { background: '#ef444420', color: '#ef4444', border: '1px solid #ef444440' }
                }
              >
                {p.stock > 0 ? `${p.stock} disp.` : 'Sin stock'}
              </span>
            </li>
          ))}
        </ul>
      )}
      {open && query.length > 0 && filtrados.length === 0 && (
        <div className="absolute z-50 w-full mt-1 bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2.5 text-xs text-zinc-500">
          Sin resultados para &quot;{query}&quot;
        </div>
      )}
    </div>
  )
}

// ── Selector de estado inline ───────────────────────────────────────────────
function SelectorEstado({ muestra }: { muestra: Muestra }) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [showFecha, setShowFecha]   = useState(false)
  const [fechaDev, setFechaDev]     = useState('')

  function cambiarEstado(nuevoEstado: string) {
    if (nuevoEstado === 'devuelta') { setShowFecha(true); return }
    startTransition(async () => {
      await actualizarEstadoMuestra(muestra.id, nuevoEstado)
      router.refresh()
    })
  }

  function confirmarDevolucion() {
    startTransition(async () => {
      await actualizarEstadoMuestra(muestra.id, 'devuelta', fechaDev || new Date().toISOString().slice(0,10))
      setShowFecha(false)
      router.refresh()
    })
  }

  if (showFecha) {
    return (
      <div className="flex items-center gap-1.5">
        <input
          type="date"
          value={fechaDev}
          onChange={e => setFechaDev(e.target.value)}
          className="[color-scheme:dark] bg-zinc-800 border border-zinc-700 rounded px-2 py-0.5 text-xs text-white focus:outline-none focus:border-emerald-500"
        />
        <button onClick={confirmarDevolucion} disabled={pending}
          className="text-[10px] px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-bold disabled:opacity-50">
          {pending ? '…' : '✓'}
        </button>
        <button onClick={() => setShowFecha(false)}
          className="text-[10px] px-2 py-1 rounded bg-zinc-700 hover:bg-zinc-600 text-zinc-300">
          ✕
        </button>
      </div>
    )
  }

  return (
    <select
      value={muestra.estado}
      onChange={e => cambiarEstado(e.target.value)}
      disabled={pending || muestra.estado === 'devuelta' || muestra.estado === 'perdida'}
      className="bg-zinc-800 border border-zinc-700 rounded px-2 py-1 text-xs text-white focus:outline-none focus:border-amber-500 disabled:opacity-50 disabled:cursor-not-allowed"
    >
      {Object.entries(ESTADOS).map(([k, v]) => (
        <option key={k} value={k} style={{ background: '#18181b' }}>{v.label}</option>
      ))}
    </select>
  )
}

// ── Formulario nueva muestra ───────────────────────────────────────────────
function FormNuevaMuestra({
  productos, proyectos, comerciales, onClose,
}: {
  productos:   Producto[]
  proyectos:   Proyecto[]
  comerciales: Comercial[]
  onClose: () => void
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [error, setError]          = useState('')
  const [productoId, setProductoId]     = useState('')
  const [productoNombre, setProductoNombre] = useState('')
  const [proyectoId, setProyectoId]     = useState('')
  const [proyectoNombre, setProyectoNombre] = useState('')

  function handleProyecto(id: string) {
    setProyectoId(id)
    const p = proyectos.find(p => p.id === id)
    setProyectoNombre(p ? p.nombre : '')
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!productoId) { setError('Selecciona un producto de la lista'); return }
    setError('')
    const fd = new FormData(e.currentTarget)
    fd.set('producto_id', productoId)
    fd.set('producto_nombre', productoNombre)
    fd.set('proyecto_id', proyectoId)
    fd.set('proyecto_nombre', proyectoNombre)
    startTransition(async () => {
      try {
        await crearSolicitudMuestra(fd)
        onClose()
        router.refresh()
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Error al guardar')
      }
    })
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="bg-zinc-950 border border-zinc-800 rounded-2xl w-full max-w-xl shadow-2xl">

        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-800">
          <div>
            <h2 className="text-base font-bold text-white">Nueva Solicitud de Muestra</h2>
            <p className="text-xs text-zinc-500 mt-0.5">Producto en préstamo para proyecto — a ser devuelto</p>
          </div>
          <button onClick={onClose} className="text-zinc-500 hover:text-white text-2xl leading-none">×</button>
        </div>

        <form onSubmit={handleSubmit} className="px-6 py-5 space-y-4">

          {/* Producto con autocomplete */}
          <div>
            <label className="text-xs text-zinc-400 mb-1 block">Producto * <span className="text-zinc-600">(escribe código o nombre)</span></label>
            <ProductoSearch
              productos={productos}
              onSelect={(id, label) => { setProductoId(id); setProductoNombre(label) }}
            />
          </div>

          {/* Cantidad */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-zinc-400 mb-1 block">Cantidad *</label>
              <input
                name="cantidad"
                type="number"
                min="0.01"
                step="any"
                required
                placeholder="0"
                className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white placeholder-zinc-600 focus:outline-none focus:border-amber-500"
              />
            </div>

            {/* Comercial / Responsable */}
            <div>
              <label className="text-xs text-zinc-400 mb-1 block">Responsable comercial *</label>
              <select
                name="usuario"
                required
                className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500"
              >
                <option value="">Selecciona comercial…</option>
                {comerciales.map(c => (
                  <option key={c.id} value={c.nombre} style={{ background: '#09090b' }}>
                    {c.nombre}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Proyecto */}
          <div>
            <label className="text-xs text-zinc-400 mb-1 block">Proyecto destino</label>
            <select
              value={proyectoId}
              onChange={e => handleProyecto(e.target.value)}
              className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500"
            >
              <option value="">— Sin proyecto asignado —</option>
              {proyectos.map(p => (
                <option key={p.id} value={p.id} style={{ background: '#09090b' }}>
                  {p.codigo} — {p.nombre}
                </option>
              ))}
            </select>
          </div>

          {/* Fechas */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-zinc-400 mb-1 block">Fecha de envío</label>
              <input
                name="fecha_envio"
                type="date"
                defaultValue={new Date().toISOString().slice(0,10)}
                className="[color-scheme:dark] w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500"
              />
            </div>
            <div>
              <label className="text-xs text-zinc-400 mb-1 block">Devolución esperada</label>
              <input
                name="fecha_devolucion_esperada"
                type="date"
                className="[color-scheme:dark] w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>

          {/* Observaciones */}
          <div>
            <label className="text-xs text-zinc-400 mb-1 block">Observaciones</label>
            <input
              name="observaciones"
              type="text"
              placeholder="Notas sobre el envío, condiciones, etc."
              className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white placeholder-zinc-600 focus:outline-none focus:border-amber-500"
            />
          </div>

          {error && (
            <p className="text-xs text-red-400 bg-red-950/40 border border-red-800 rounded-lg px-3 py-2">
              ⚠️ {error}
            </p>
          )}

          <div className="flex gap-2 pt-1">
            <button
              type="submit"
              disabled={pending}
              className="flex-1 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-bold text-sm transition-colors disabled:opacity-50"
            >
              {pending ? 'Registrando…' : '🧪 Registrar Muestra'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-sm transition-colors"
            >
              Cancelar
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

// ── Componente principal ───────────────────────────────────────────────────
export default function MuestrasCliente({
  muestras, productos, proyectos, comerciales,
}: {
  muestras:    Muestra[]
  productos:   Producto[]
  proyectos:   Proyecto[]
  comerciales: Comercial[]
}) {
  const [abrirForm, setAbrirForm]       = useState(false)
  const [filtroEstado, setFiltroEstado] = useState<string>('todos')
  const [busqueda, setBusqueda]         = useState('')

  const filtradas = muestras.filter(m => {
    const matchEstado = filtroEstado === 'todos' || m.estado === filtroEstado
    const q = busqueda.toLowerCase()
    const matchBusq = !q ||
      m.numero.toLowerCase().includes(q) ||
      m.producto_nombre.toLowerCase().includes(q) ||
      (m.proyecto_nombre ?? '').toLowerCase().includes(q) ||
      (m.usuario ?? '').toLowerCase().includes(q)
    return matchEstado && matchBusq
  })

  const total     = muestras.length
  const enviadas  = muestras.filter(m => m.estado === 'enviada').length
  const enPrueba  = muestras.filter(m => m.estado === 'en_prueba').length
  const vencidas  = muestras.filter(m => {
    if (['devuelta','perdida'].includes(m.estado)) return false
    if (!m.fecha_devolucion_esperada) return false
    return new Date(m.fecha_devolucion_esperada) < new Date()
  }).length

  const stats = [
    { label: 'Total',     value: total,    icon: '🧪', color: '#8b5cf6' },
    { label: 'Enviadas',  value: enviadas,  icon: '📤', color: '#f59e0b' },
    { label: 'En prueba', value: enPrueba,  icon: '🔬', color: '#3b82f6' },
    { label: 'Vencidas',  value: vencidas,  icon: '⚠️', color: '#ef4444' },
  ]

  return (
    <div className="space-y-5">

      {/* ── Header ── */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Solicitudes de Muestra</h1>
          <p className="text-zinc-500 text-sm mt-0.5">Productos en préstamo a proyectos para evaluación</p>
        </div>
        <button
          onClick={() => setAbrirForm(true)}
          className="shrink-0 flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-bold text-sm transition-colors shadow-lg shadow-amber-500/20"
        >
          + Nueva Muestra
        </button>
      </div>

      {/* ── Stats ── */}
      <div className="grid grid-cols-4 gap-3">
        {stats.map(s => (
          <div key={s.label} className="rounded-xl px-4 py-3"
            style={{ background: s.color + '12', border: `1px solid ${s.color}25` }}>
            <div className="flex items-center justify-between">
              <span className="text-xl">{s.icon}</span>
              <span className="text-2xl font-bold text-white">{s.value}</span>
            </div>
            <p className="text-xs text-zinc-500 mt-1 uppercase tracking-wide">{s.label}</p>
          </div>
        ))}
      </div>

      {/* ── Filtros ── */}
      <div className="flex items-center gap-3 flex-wrap">
        <input
          type="text"
          placeholder="Buscar por producto, proyecto, número, comercial…"
          value={busqueda}
          onChange={e => setBusqueda(e.target.value)}
          className="flex-1 min-w-[220px] bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-white placeholder-zinc-600 focus:outline-none focus:border-amber-500"
        />
        <div className="flex gap-1.5 flex-wrap">
          {['todos', ...Object.keys(ESTADOS)].map(k => (
            <button
              key={k}
              onClick={() => setFiltroEstado(k)}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold transition-all"
              style={filtroEstado === k
                ? { background: k === 'todos' ? '#f59e0b' : ESTADOS[k].color, color: '#000' }
                : { background: '#18181b', color: '#71717a', border: '1px solid #3f3f46' }
              }
            >
              {k === 'todos' ? 'Todos' : ESTADOS[k].label}
            </button>
          ))}
        </div>
      </div>

      {/* ── Tabla ── */}
      <div className="rounded-xl border border-zinc-800 overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-zinc-900/80 border-b border-zinc-800">
              <th className="px-4 py-3 text-left text-xs font-semibold text-zinc-500 uppercase tracking-wide">N° / Producto</th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-zinc-500 uppercase tracking-wide">Proyecto</th>
              <th className="px-4 py-3 text-right text-xs font-semibold text-zinc-500 uppercase tracking-wide">Cant.</th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-zinc-500 uppercase tracking-wide">Envío</th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-zinc-500 uppercase tracking-wide">Dev. Esperada</th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-zinc-500 uppercase tracking-wide">Estado</th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-zinc-500 uppercase tracking-wide">Comercial</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-900">
            {filtradas.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-zinc-600 text-sm">
                  {muestras.length === 0
                    ? 'No hay solicitudes de muestra registradas aún.'
                    : 'Sin resultados para los filtros aplicados.'}
                </td>
              </tr>
            ) : filtradas.map(m => {
              const vencida = !['devuelta','perdida'].includes(m.estado)
                && !!m.fecha_devolucion_esperada
                && new Date(m.fecha_devolucion_esperada) < new Date()

              return (
                <tr key={m.id}
                  className={`transition-colors hover:bg-zinc-900/40 ${vencida ? 'bg-red-950/10' : ''}`}>
                  <td className="px-4 py-3">
                    <p className="font-mono text-amber-400 text-xs font-bold">{m.numero}</p>
                    <p className="text-zinc-200 text-sm mt-0.5">{m.producto_nombre}</p>
                  </td>
                  <td className="px-4 py-3 text-zinc-400 text-xs">
                    {m.proyecto_nombre ?? <span className="text-zinc-700">—</span>}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <span className="font-bold text-white">{m.cantidad}</span>
                    <span className="text-zinc-600 text-xs ml-1">uds</span>
                  </td>
                  <td className="px-4 py-3 text-zinc-400 text-xs">{fmtDate(m.fecha_envio)}</td>
                  <td className="px-4 py-3">
                    <span className={`text-xs ${vencida ? 'text-red-400 font-bold' : 'text-zinc-400'}`}>
                      {fmtDate(m.fecha_devolucion_esperada)}
                      {vencida && (
                        <span className="ml-1 text-[9px] bg-red-500/20 text-red-400 px-1 rounded">VENCIDA</span>
                      )}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    {m.estado === 'devuelta' || m.estado === 'perdida'
                      ? <EstadoBadge estado={m.estado} />
                      : <SelectorEstado muestra={m} />
                    }
                  </td>
                  <td className="px-4 py-3 text-zinc-400 text-xs">{m.usuario ?? '—'}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {/* ── Modal ── */}
      {abrirForm && (
        <FormNuevaMuestra
          productos={productos}
          proyectos={proyectos}
          comerciales={comerciales}
          onClose={() => setAbrirForm(false)}
        />
      )}
    </div>
  )
}
