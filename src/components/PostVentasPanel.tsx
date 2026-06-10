'use client'
import { useState, useTransition, useRef, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import VisitasCalendario, { VisitaRow } from '@/components/VisitasCalendario'
import { crearGarantia, actualizarGarantia, eliminarGarantia } from '@/app/actions'

// ── Tipos garantías ────────────────────────────────────────────────────────────
export type Garantia = {
  id:               string
  numero:           string
  fecha:            string
  cliente_id:       string | null
  nombre_cliente:   string | null
  comercial:        string | null
  cotizacion_numero: string | null
  descripcion:      string
  diagnostico:      string | null
  tecnico:          string | null
  estado:           string
  prioridad:        string
  fecha_cierre:     string | null
  observaciones:    string | null
  created_at:       string
  cliente?:         { id: string; nombre: string } | null
}

type Tercero = { id: string; nombre: string }

type Props = {
  visitas:   VisitaRow[]
  garantias: Garantia[]
  terceros:  Tercero[]
}

// ── Constantes ─────────────────────────────────────────────────────────────────
const ESTADOS_GAR  = ['Recibida', 'En Diagnóstico', 'En Reparación', 'Reparada', 'Cerrada', 'No Procede']
const PRIORIDADES  = ['Alta', 'Media', 'Baja']

const ESTADO_STYLE: Record<string, string> = {
  'Recibida':       'bg-amber-500/15 text-amber-400 border-amber-500/30',
  'En Diagnóstico': 'bg-blue-500/15 text-blue-400 border-blue-500/30',
  'En Reparación':  'bg-violet-500/15 text-violet-300 border-violet-500/30',
  'Reparada':       'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
  'Cerrada':        'bg-green-500/15 text-green-400 border-green-500/30',
  'No Procede':     'bg-red-500/15 text-red-400 border-red-500/30',
}

const PRIO_STYLE: Record<string, string> = {
  'Alta':  'bg-red-500/15 text-red-400 border-red-500/30',
  'Media': 'bg-amber-500/15 text-amber-400 border-amber-500/30',
  'Baja':  'bg-zinc-700 text-zinc-400 border-zinc-600',
}

function fmtDate(d: string | null) {
  if (!d) return '—'
  const [y, m, day] = d.split('T')[0].split('-')
  return `${day}/${m}/${y}`
}

function Badge({ text, styleMap }: { text: string | null; styleMap: Record<string, string> }) {
  if (!text) return <span className="text-zinc-600 text-xs">—</span>
  const cls = styleMap[text] ?? 'bg-zinc-700 text-zinc-400 border-zinc-600'
  return (
    <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold uppercase tracking-wide whitespace-nowrap ${cls}`}>
      {text}
    </span>
  )
}

// ── Modal formulario garantía ──────────────────────────────────────────────────
function FormModal({
  garantia,
  terceros,
  onClose,
}: {
  garantia?:  Garantia
  terceros:   Tercero[]
  onClose:    () => void
}) {
  const router                       = useRouter()
  const [isPending, startTransition] = useTransition()
  const [error, setError]            = useState('')
  const isEdit = !!garantia

  const [clienteQuery, setClienteQuery] = useState(garantia?.cliente?.nombre ?? garantia?.nombre_cliente ?? '')
  const [clienteOpen,  setClienteOpen]  = useState(false)
  const [clienteId,    setClienteId]    = useState(garantia?.cliente_id ?? '')
  const clienteRef = useRef<HTMLDivElement>(null)
  const clientesFiltrados = clienteQuery.length > 0
    ? terceros.filter(t => t.nombre.toLowerCase().includes(clienteQuery.toLowerCase())).slice(0, 8)
    : []

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (clienteRef.current && !clienteRef.current.contains(e.target as Node)) setClienteOpen(false)
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [])

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError('')
    const fd = new FormData(e.currentTarget)
    if (clienteId) fd.set('cliente_id', clienteId)
    fd.set('nombre_cliente', clienteQuery)
    startTransition(async () => {
      try {
        if (isEdit) {
          const campos: Record<string, any> = {
            estado:            fd.get('estado'),
            prioridad:         fd.get('prioridad'),
            fecha:             fd.get('fecha'),
            nombre_cliente:    clienteQuery || null,
            cliente_id:        clienteId || null,
            comercial:         fd.get('comercial') || null,
            cotizacion_numero: fd.get('cotizacion_numero') || null,
            descripcion:       fd.get('descripcion'),
            diagnostico:       fd.get('diagnostico') || null,
            tecnico:           fd.get('tecnico') || null,
            fecha_cierre:      fd.get('fecha_cierre') || null,
            observaciones:     fd.get('observaciones') || null,
          }
          await actualizarGarantia(garantia!.id, campos)
        } else {
          await crearGarantia(fd)
        }
        router.refresh()
        onClose()
      } catch (err: any) {
        setError(err.message ?? 'Error al guardar')
      }
    })
  }

  const INPUT  = 'w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white placeholder-zinc-600 focus:outline-none focus:border-amber-500'
  const SELECT = `${INPUT} appearance-none`
  const LABEL  = 'text-xs text-zinc-400 mb-1 block font-medium'

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl w-full max-w-2xl shadow-2xl max-h-[90vh] overflow-y-auto">

        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-800 sticky top-0 bg-zinc-900 z-10">
          <div>
            <h3 className="text-white font-bold text-base">
              {isEdit ? 'Editar garantía' : 'Nueva Garantía'}
            </h3>
            {isEdit && <p className="text-zinc-500 text-xs font-mono mt-0.5">{garantia!.numero}</p>}
          </div>
          <button onClick={onClose} className="text-zinc-500 hover:text-white text-2xl leading-none">×</button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">

          {/* Fecha / Estado / Prioridad */}
          <div className="grid grid-cols-3 gap-4">
            <div>
              <label className={LABEL}>Fecha <span className="text-red-400">*</span></label>
              <input type="date" name="fecha" required
                defaultValue={garantia?.fecha?.split('T')[0] ?? new Date().toISOString().slice(0, 10)}
                className={`${INPUT} date-white`} />
            </div>
            <div>
              <label className={LABEL}>Estado</label>
              <select name="estado" defaultValue={garantia?.estado ?? 'Recibida'} className={SELECT}>
                {ESTADOS_GAR.map(e => <option key={e} value={e}>{e}</option>)}
              </select>
            </div>
            <div>
              <label className={LABEL}>Prioridad</label>
              <select name="prioridad" defaultValue={garantia?.prioridad ?? 'Media'} className={SELECT}>
                {PRIORIDADES.map(p => <option key={p} value={p}>{p}</option>)}
              </select>
            </div>
          </div>

          {/* Cliente */}
          <div ref={clienteRef} className="relative">
            <label className={LABEL}>Cliente</label>
            <input
              type="text"
              value={clienteQuery}
              onChange={e => { setClienteQuery(e.target.value); setClienteOpen(true); setClienteId('') }}
              onFocus={() => setClienteOpen(true)}
              placeholder="Nombre del cliente o empresa…"
              autoComplete="off"
              className={INPUT}
            />
            {clienteId && (
              <button type="button" onClick={() => { setClienteQuery(''); setClienteId('') }}
                className="absolute right-3 top-[34px] text-zinc-500 hover:text-white">×</button>
            )}
            {clienteOpen && clientesFiltrados.length > 0 && (
              <div className="absolute z-20 w-full mt-1 bg-zinc-800 border border-zinc-700 rounded-xl shadow-xl max-h-48 overflow-y-auto">
                {clientesFiltrados.map(t => (
                  <button key={t.id} type="button"
                    onClick={() => { setClienteQuery(t.nombre); setClienteId(t.id); setClienteOpen(false) }}
                    className="w-full text-left px-4 py-2.5 text-sm text-zinc-200 hover:bg-zinc-700 transition-colors">
                    {t.nombre}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Comercial / Cotización */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className={LABEL}>Comercial</label>
              <input type="text" name="comercial"
                defaultValue={garantia?.comercial ?? ''}
                placeholder="Nombre del comercial…"
                className={INPUT} />
            </div>
            <div>
              <label className={LABEL}>N° Cotización relacionada</label>
              <input type="text" name="cotizacion_numero"
                defaultValue={garantia?.cotizacion_numero ?? ''}
                placeholder="COT-…"
                className={INPUT} />
            </div>
          </div>

          {/* Descripción del problema */}
          <div>
            <label className={LABEL}>Descripción del problema <span className="text-red-400">*</span></label>
            <textarea name="descripcion" required rows={3}
              defaultValue={garantia?.descripcion ?? ''}
              placeholder="Describe el problema o defecto reportado por el cliente…"
              className={`${INPUT} resize-none`} />
          </div>

          {/* Diagnóstico / Técnico */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className={LABEL}>Diagnóstico</label>
              <textarea name="diagnostico" rows={2}
                defaultValue={garantia?.diagnostico ?? ''}
                placeholder="Diagnóstico técnico…"
                className={`${INPUT} resize-none`} />
            </div>
            <div>
              <label className={LABEL}>Técnico asignado</label>
              <input type="text" name="tecnico"
                defaultValue={garantia?.tecnico ?? ''}
                placeholder="Nombre del técnico…"
                className={INPUT} />
            </div>
          </div>

          {/* Fecha cierre / Observaciones */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className={LABEL}>Fecha de cierre</label>
              <input type="date" name="fecha_cierre"
                defaultValue={garantia?.fecha_cierre?.split('T')[0] ?? ''}
                className={`${INPUT} date-white`} />
            </div>
            <div>
              <label className={LABEL}>Observaciones</label>
              <input type="text" name="observaciones"
                defaultValue={garantia?.observaciones ?? ''}
                placeholder="Notas adicionales…"
                className={INPUT} />
            </div>
          </div>

          {error && <p className="text-red-400 text-sm">⚠ {error}</p>}

          <div className="flex gap-3 pt-1">
            <button type="submit" disabled={isPending}
              className="flex-1 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-bold text-sm transition-colors disabled:opacity-50">
              {isPending ? 'Guardando…' : isEdit ? '✓ Guardar cambios' : '+ Crear garantía'}
            </button>
            <button type="button" onClick={onClose}
              className="px-5 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-sm transition-colors">
              Cancelar
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

// ── Fila garantía ──────────────────────────────────────────────────────────────
function FilaGarantia({ g, terceros }: { g: Garantia; terceros: Tercero[] }) {
  const router                       = useRouter()
  const [isPending, startTransition] = useTransition()
  const [editando,   setEditando]    = useState(false)
  const [confirmDel, setConfirmDel]  = useState(false)

  async function handleDelete() {
    startTransition(async () => {
      await eliminarGarantia(g.id)
      router.refresh()
    })
  }

  const clienteLabel = g.cliente?.nombre ?? g.nombre_cliente ?? '—'

  return (
    <>
      <tr className="border-b border-zinc-800/60 hover:bg-zinc-900/40 transition-colors group">
        <td className="px-4 py-3 whitespace-nowrap">
          <span className="font-mono text-xs font-bold text-amber-400">{g.numero}</span>
        </td>
        <td className="px-4 py-3 whitespace-nowrap">
          <span className="text-zinc-400 text-xs">{fmtDate(g.fecha)}</span>
        </td>
        <td className="px-4 py-3">
          <Badge text={g.prioridad} styleMap={PRIO_STYLE} />
        </td>
        <td className="px-4 py-3">
          <Badge text={g.estado} styleMap={ESTADO_STYLE} />
        </td>
        <td className="px-4 py-3 max-w-[160px]">
          <p className="text-zinc-200 text-sm font-medium truncate" title={clienteLabel}>{clienteLabel}</p>
        </td>
        <td className="px-4 py-3 max-w-[220px]">
          <p className="text-zinc-300 text-xs truncate" title={g.descripcion}>{g.descripcion}</p>
        </td>
        <td className="px-4 py-3">
          <p className="text-zinc-400 text-xs whitespace-nowrap">{g.tecnico ?? '—'}</p>
        </td>
        <td className="px-4 py-3">
          {g.cotizacion_numero
            ? <span className="text-emerald-400 font-mono text-xs font-semibold">{g.cotizacion_numero}</span>
            : <span className="text-zinc-600 text-xs">—</span>}
        </td>
        <td className="px-4 py-3 whitespace-nowrap">
          <span className="text-zinc-500 text-xs">{fmtDate(g.fecha_cierre)}</span>
        </td>
        <td className="px-4 py-3">
          <div className="flex items-center gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
            <button onClick={() => setEditando(true)}
              className="p-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-400 hover:text-white text-xs transition-colors"
              title="Editar">✏</button>
            <button onClick={() => setConfirmDel(true)}
              className="p-1.5 rounded-lg bg-zinc-800 hover:bg-red-900/40 text-zinc-400 hover:text-red-400 text-xs transition-colors"
              title="Eliminar">🗑</button>
          </div>
        </td>
      </tr>

      {editando && createPortal(
        <FormModal garantia={g} terceros={terceros} onClose={() => setEditando(false)} />,
        document.body
      )}

      {confirmDel && createPortal(
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="bg-zinc-900 border border-zinc-700 rounded-2xl p-6 w-full max-w-sm text-center space-y-4">
            <div className="text-3xl">🗑</div>
            <h4 className="text-white font-bold">¿Eliminar garantía?</h4>
            <p className="text-zinc-400 text-sm font-mono">{g.numero}</p>
            <div className="flex gap-3">
              <button onClick={handleDelete} disabled={isPending}
                className="flex-1 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white font-semibold text-sm disabled:opacity-50 transition-colors">
                {isPending ? 'Eliminando…' : 'Sí, eliminar'}
              </button>
              <button onClick={() => setConfirmDel(false)}
                className="flex-1 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-sm transition-colors">
                Cancelar
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  )
}

// ── Tab Garantías ──────────────────────────────────────────────────────────────
function TabGarantias({ garantias, terceros }: { garantias: Garantia[]; terceros: Tercero[] }) {
  const [modal, setModal] = useState(false)

  const pendientes  = garantias.filter(g => g.estado === 'Recibida').length
  const enGestion   = garantias.filter(g => ['En Diagnóstico', 'En Reparación'].includes(g.estado)).length
  const reparadas   = garantias.filter(g => g.estado === 'Reparada').length
  const cerradas    = garantias.filter(g => g.estado === 'Cerrada').length

  return (
    <div className="space-y-5">
      <style>{`.date-white::-webkit-calendar-picker-indicator{filter:invert(1);cursor:pointer;opacity:.7}`}</style>

      {/* KPIs */}
      <div className="grid grid-cols-4 gap-3">
        {[
          { label: 'Recibidas',   val: pendientes, cls: 'text-amber-400' },
          { label: 'En Gestión',  val: enGestion,  cls: 'text-blue-400'  },
          { label: 'Reparadas',   val: reparadas,  cls: 'text-emerald-400' },
          { label: 'Cerradas',    val: cerradas,   cls: 'text-green-400' },
        ].map(k => (
          <div key={k.label} className="bg-zinc-900 border border-zinc-800 rounded-xl px-4 py-3">
            <p className="text-[11px] text-zinc-500 uppercase tracking-wider font-medium">{k.label}</p>
            <p className={`text-2xl font-bold font-mono mt-0.5 ${k.cls}`}>{k.val}</p>
          </div>
        ))}
      </div>

      {/* Botón nueva */}
      <div className="flex justify-end">
        <button
          onClick={() => setModal(true)}
          className="flex items-center gap-2 px-4 py-2 bg-amber-500 hover:bg-amber-400 text-black font-bold text-sm rounded-xl transition-colors">
          + Nueva Garantía
        </button>
      </div>

      {/* Tabla */}
      {garantias.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <div className="text-5xl mb-4">🛡</div>
          <p className="text-zinc-400 font-semibold text-base">Sin garantías registradas</p>
          <p className="text-zinc-600 text-sm mt-1">Registra la primera garantía con el botón de arriba.</p>
        </div>
      ) : (
        <div className="rounded-xl border border-zinc-800 overflow-x-auto bg-zinc-950/50">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-zinc-800 bg-zinc-900/80">
                {['N°', 'Fecha', 'Prioridad', 'Estado', 'Cliente', 'Descripción', 'Técnico', 'Cotización', 'F. Cierre', 'Acc.'].map(h => (
                  <th key={h} className="px-4 py-3 text-[11px] text-zinc-500 font-semibold uppercase tracking-wider whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/40">
              {garantias.map(g => (
                <FilaGarantia key={g.id} g={g} terceros={terceros} />
              ))}
            </tbody>
          </table>
        </div>
      )}

      {modal && createPortal(
        <FormModal terceros={terceros} onClose={() => setModal(false)} />,
        document.body
      )}
    </div>
  )
}

// ── Componente principal ───────────────────────────────────────────────────────
export default function PostVentasPanel({ visitas, garantias, terceros }: Props) {
  const [tab, setTab] = useState<'visitas' | 'garantias'>('visitas')

  return (
    <div className="p-6 space-y-5">

      {/* Header */}
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">Post-Ventas</h1>
          <p className="text-zinc-500 text-sm mt-0.5">Visitas técnicas y gestión de garantías</p>
        </div>

        {/* Botón contextual según tab */}
        {tab === 'visitas' && (
          <Link
            href="/ventas/visitas/nueva"
            className="shrink-0 px-4 py-2 bg-amber-500 hover:bg-amber-400 text-black font-semibold rounded-lg text-sm transition-colors">
            + Nueva Visita
          </Link>
        )}
      </div>

      {/* Pestañas */}
      <div className="flex gap-1 bg-zinc-900 border border-zinc-800 rounded-xl p-1 w-fit">
        {([
          { key: 'visitas',   label: '🔧 Visitas Técnicas', count: visitas.length   },
          { key: 'garantias', label: '🛡 Garantías',        count: garantias.length },
        ] as const).map(t => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`flex items-center gap-2 px-5 py-2 rounded-lg text-sm font-semibold transition-all ${
              tab === t.key
                ? 'bg-amber-500 text-black shadow'
                : 'text-zinc-400 hover:text-white'
            }`}>
            {t.label}
            <span className={`text-xs font-bold px-1.5 py-0.5 rounded-full ${
              tab === t.key ? 'bg-black/20 text-black' : 'bg-zinc-800 text-zinc-500'
            }`}>
              {t.count}
            </span>
          </button>
        ))}
      </div>

      {/* Contenido por pestaña */}
      {tab === 'visitas' && (
        <>
          {/* Quick stats visitas */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {(() => {
              const hoy = new Date()
              const hoyKey = `${hoy.getFullYear()}-${String(hoy.getMonth()+1).padStart(2,'0')}-${String(hoy.getDate()).padStart(2,'0')}`
              return [
                { label: 'Total',       val: visitas.length,                                                    cls: 'text-white'      },
                { label: 'Hoy',         val: visitas.filter(v => v.fecha_visita === hoyKey).length,             cls: 'text-amber-400'  },
                { label: 'Programadas', val: visitas.filter(v => v.estado === 'Programada').length,             cls: 'text-blue-400'   },
                { label: 'Completadas', val: visitas.filter(v => v.estado === 'Completada').length,             cls: 'text-green-400'  },
              ]
            })().map(k => (
              <div key={k.label} className="bg-zinc-950 border border-zinc-800 rounded-xl p-4">
                <p className="text-xs text-zinc-500 uppercase tracking-wide">{k.label}</p>
                <p className={`text-3xl font-black mt-1 ${k.cls}`}>{k.val}</p>
              </div>
            ))}
          </div>
          <VisitasCalendario visitas={visitas} />
        </>
      )}

      {tab === 'garantias' && (
        <TabGarantias garantias={garantias} terceros={terceros} />
      )}
    </div>
  )
}
