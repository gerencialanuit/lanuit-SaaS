'use client'
import { useState, useTransition, useRef, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { useRouter } from 'next/navigation'
import { crearSolicitud, actualizarSolicitud, eliminarSolicitud } from '@/app/actions'

// ── Tipos ──────────────────────────────────────────────────────────────────────
export type Solicitud = {
  id:                string
  numero:            string
  tipo:              'MUESTRA' | 'INSTALACION'
  estado:            string
  prioridad:         string | null
  fecha:             string
  cliente_id:        string | null
  nombre_cliente:    string | null
  comercial:         string | null
  proyecto:          string | null
  descripcion:       string | null
  observaciones:     string | null
  cotizacion_numero: string | null
  // Instalación
  direccion:         string | null
  ciudad:            string | null
  tipo_instalacion:  string | null
  fecha_visita:      string | null
  created_at:        string
  cliente?:          { id: string; nombre: string } | null
}

type Tercero   = { id: string; nombre: string }
type Props = {
  solicitudesMuestras:   Solicitud[]
  solicitudesInstalacion: Solicitud[]
  terceros:   Tercero[]
  comerciales: string[]
}

// ── Constantes ────────────────────────────────────────────────────────────────
const ESTADOS_MUE = ['Pendiente', 'En Gestión', 'Cotizada', 'Cerrada', 'Cancelada']
const ESTADOS_INS = ['Pendiente', 'En Gestión', 'Visita Agendada', 'Cotizada', 'Cerrada', 'Cancelada']
const PRIORIDADES = ['Alta', 'Media', 'Baja']
const TIPOS_INS   = ['Luminarias', 'Sistema eléctrico', 'Automatización', 'Domótica', 'Reparación', 'Otro']

const ESTADO_STYLE: Record<string, string> = {
  'Pendiente':        'bg-amber-500/15 text-amber-400 border-amber-500/30',
  'En Gestión':       'bg-blue-500/15 text-blue-400 border-blue-500/30',
  'Visita Agendada':  'bg-violet-500/15 text-violet-300 border-violet-500/30',
  'Cotizada':         'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
  'Cerrada':          'bg-green-500/15 text-green-400 border-green-500/30',
  'Cancelada':        'bg-red-500/15 text-red-400 border-red-500/30',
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

// ── Badge ──────────────────────────────────────────────────────────────────────
function Badge({ text, styleMap }: { text: string | null; styleMap: Record<string, string> }) {
  if (!text) return <span className="text-zinc-600 text-xs">—</span>
  const cls = styleMap[text] ?? 'bg-zinc-700 text-zinc-400 border-zinc-600'
  return (
    <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold uppercase tracking-wide whitespace-nowrap ${cls}`}>
      {text}
    </span>
  )
}

// ── Modal formulario ───────────────────────────────────────────────────────────
function FormModal({
  tipo,
  solicitud,
  terceros,
  comerciales,
  onClose,
}: {
  tipo:        'MUESTRA' | 'INSTALACION'
  solicitud?:  Solicitud
  terceros:    Tercero[]
  comerciales: string[]
  onClose:     () => void
}) {
  const router                       = useRouter()
  const [isPending, startTransition] = useTransition()
  const [error, setError]            = useState('')
  const isEdit = !!solicitud

  // Combobox cliente
  const [clienteQuery, setClienteQuery] = useState(solicitud?.cliente?.nombre ?? solicitud?.nombre_cliente ?? '')
  const [clienteOpen,  setClienteOpen]  = useState(false)
  const [clienteId,    setClienteId]    = useState(solicitud?.cliente_id ?? '')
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
    fd.set('tipo', tipo)
    if (clienteId) fd.set('cliente_id', clienteId)
    fd.set('nombre_cliente', clienteQuery)
    startTransition(async () => {
      try {
        if (isEdit) {
          // Construir objeto con los campos del formulario
          const campos: Record<string, any> = {
            estado:            fd.get('estado'),
            prioridad:         fd.get('prioridad'),
            fecha:             fd.get('fecha'),
            nombre_cliente:    clienteQuery || null,
            cliente_id:        clienteId || null,
            comercial:         fd.get('comercial') || null,
            proyecto:          fd.get('proyecto') || null,
            descripcion:       fd.get('descripcion') || null,
            observaciones:     fd.get('observaciones') || null,
            cotizacion_numero: fd.get('cotizacion_numero') || null,
          }
          if (tipo !== 'MUESTRA') {
            campos.direccion        = fd.get('direccion') || null
            campos.ciudad           = fd.get('ciudad') || null
            campos.tipo_instalacion = fd.get('tipo_instalacion') || null
            campos.fecha_visita     = fd.get('fecha_visita') || null
          }
          await actualizarSolicitud(solicitud!.id, campos)
        } else {
          await crearSolicitud(fd)
        }
        router.refresh()
        onClose()
      } catch (err: any) {
        setError(err.message ?? 'Error al guardar')
      }
    })
  }

  const INPUT = 'w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white placeholder-zinc-600 focus:outline-none focus:border-amber-500'
  const SELECT = `${INPUT} appearance-none`
  const LABEL = 'text-xs text-zinc-400 mb-1 block font-medium'
  const esMuestra = tipo === 'MUESTRA'

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl w-full max-w-2xl shadow-2xl max-h-[90vh] overflow-y-auto">

        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-800 sticky top-0 bg-zinc-900 z-10">
          <div>
            <h3 className="text-white font-bold text-base">
              {isEdit ? 'Editar solicitud' : `Nueva Solicitud de ${esMuestra ? 'Muestra' : 'Instalación'}`}
            </h3>
            {isEdit && <p className="text-zinc-500 text-xs font-mono mt-0.5">{solicitud!.numero}</p>}
          </div>
          <button onClick={onClose} className="text-zinc-500 hover:text-white text-2xl leading-none">×</button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">

          {/* Fila 1: Fecha / Estado / Prioridad */}
          <div className="grid grid-cols-3 gap-4">
            <div>
              <label className={LABEL}>Fecha <span className="text-red-400">*</span></label>
              <input type="date" name="fecha" required
                defaultValue={solicitud?.fecha?.split('T')[0] ?? new Date().toISOString().slice(0,10)}
                className={`${INPUT} date-white`} />
            </div>
            <div>
              <label className={LABEL}>Estado</label>
              <select name="estado" defaultValue={solicitud?.estado ?? 'Pendiente'} className={SELECT}>
                {(esMuestra ? ESTADOS_MUE : ESTADOS_INS).map(e => (
                  <option key={e} value={e}>{e}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={LABEL}>Prioridad</label>
              <select name="prioridad" defaultValue={solicitud?.prioridad ?? 'Media'} className={SELECT}>
                {PRIORIDADES.map(p => <option key={p} value={p}>{p}</option>)}
              </select>
            </div>
          </div>

          {/* Fila 2: Cliente */}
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

          {/* Fila 3: Comercial / Proyecto */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className={LABEL}>Comercial</label>
              <input type="text" name="comercial" list="lista-comerciales"
                defaultValue={solicitud?.comercial ?? ''}
                placeholder="Nombre del comercial…"
                className={INPUT} />
              <datalist id="lista-comerciales">
                {comerciales.map(c => <option key={c} value={c} />)}
              </datalist>
            </div>
            <div>
              <label className={LABEL}>Proyecto</label>
              <input type="text" name="proyecto"
                defaultValue={solicitud?.proyecto ?? ''}
                placeholder="Nombre o código del proyecto…"
                className={INPUT} />
            </div>
          </div>

          {/* Descripción */}
          <div>
            <label className={LABEL}>
              {esMuestra ? 'Descripción de la muestra' : 'Descripción del trabajo'}{' '}
              <span className="text-red-400">*</span>
            </label>
            <textarea name="descripcion" required rows={3}
              defaultValue={solicitud?.descripcion ?? ''}
              placeholder={esMuestra
                ? 'Detalla la muestra o producto solicitado…'
                : 'Detalla el trabajo de instalación requerido…'}
              className={`${INPUT} resize-none`} />
          </div>

          {/* Campos exclusivos de instalación */}
          {!esMuestra && (
            <>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className={LABEL}>Dirección</label>
                  <input type="text" name="direccion"
                    defaultValue={solicitud?.direccion ?? ''}
                    placeholder="Dirección del trabajo…"
                    className={INPUT} />
                </div>
                <div>
                  <label className={LABEL}>Ciudad</label>
                  <input type="text" name="ciudad"
                    defaultValue={solicitud?.ciudad ?? ''}
                    placeholder="Ciudad…"
                    className={INPUT} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className={LABEL}>Tipo de instalación</label>
                  <select name="tipo_instalacion"
                    defaultValue={solicitud?.tipo_instalacion ?? ''}
                    className={SELECT}>
                    <option value="">— Seleccionar —</option>
                    {TIPOS_INS.map(t => <option key={t} value={t}>{t}</option>)}
                  </select>
                </div>
                <div>
                  <label className={LABEL}>Fecha visita estimada</label>
                  <input type="date" name="fecha_visita"
                    defaultValue={solicitud?.fecha_visita?.split('T')[0] ?? ''}
                    className={`${INPUT} date-white`} />
                </div>
              </div>
            </>
          )}

          {/* Cotización y Observaciones */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className={LABEL}>N° Cotización generada</label>
              <input type="text" name="cotizacion_numero"
                defaultValue={solicitud?.cotizacion_numero ?? ''}
                placeholder="COT-…"
                className={INPUT} />
            </div>
            <div>
              <label className={LABEL}>Observaciones</label>
              <input type="text" name="observaciones"
                defaultValue={solicitud?.observaciones ?? ''}
                placeholder="Notas adicionales…"
                className={INPUT} />
            </div>
          </div>

          {error && <p className="text-red-400 text-sm">⚠ {error}</p>}

          <div className="flex gap-3 pt-1">
            <button type="submit" disabled={isPending}
              className="flex-1 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-bold text-sm transition-colors disabled:opacity-50">
              {isPending ? 'Guardando…' : isEdit ? '✓ Guardar cambios' : '+ Crear solicitud'}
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

// ── Fila de tabla ──────────────────────────────────────────────────────────────
function FilaSolicitud({
  s,
  terceros,
  comerciales,
}: {
  s:           Solicitud
  terceros:    Tercero[]
  comerciales: string[]
}) {
  const router                       = useRouter()
  const [isPending, startTransition] = useTransition()
  const [editando,  setEditando]     = useState(false)
  const [confirmDel, setConfirmDel]  = useState(false)

  const esMuestra = s.tipo === 'MUESTRA'

  async function handleDelete() {
    startTransition(async () => {
      await eliminarSolicitud(s.id)
      router.refresh()
    })
  }

  const clienteLabel = s.cliente?.nombre ?? s.nombre_cliente ?? '—'

  return (
    <>
      <tr className="border-b border-zinc-800/60 hover:bg-zinc-900/40 transition-colors group">
        {/* Número */}
        <td className="px-4 py-3 whitespace-nowrap">
          <span className="font-mono text-xs font-bold text-amber-400">{s.numero}</span>
        </td>
        {/* Fecha */}
        <td className="px-4 py-3 whitespace-nowrap">
          <span className="text-zinc-400 text-xs">{fmtDate(s.fecha)}</span>
        </td>
        {/* Prioridad */}
        <td className="px-4 py-3">
          <Badge text={s.prioridad} styleMap={PRIO_STYLE} />
        </td>
        {/* Estado */}
        <td className="px-4 py-3">
          <Badge text={s.estado} styleMap={ESTADO_STYLE} />
        </td>
        {/* Cliente */}
        <td className="px-4 py-3 max-w-[160px]">
          <p className="text-zinc-200 text-sm font-medium truncate" title={clienteLabel}>{clienteLabel}</p>
        </td>
        {/* Comercial */}
        <td className="px-4 py-3">
          <p className="text-zinc-400 text-xs whitespace-nowrap">{s.comercial ?? '—'}</p>
        </td>
        {/* Proyecto */}
        <td className="px-4 py-3 max-w-[160px]">
          <p className="text-zinc-400 text-xs truncate" title={s.proyecto ?? ''}>{s.proyecto ?? '—'}</p>
        </td>
        {/* Descripción */}
        <td className="px-4 py-3 max-w-[220px]">
          <p className="text-zinc-300 text-xs truncate" title={s.descripcion ?? ''}>{s.descripcion ?? '—'}</p>
        </td>
        {/* Campos instalación */}
        {!esMuestra && (
          <>
            <td className="px-4 py-3">
              <p className="text-zinc-400 text-xs whitespace-nowrap">{s.tipo_instalacion ?? '—'}</p>
            </td>
            <td className="px-4 py-3">
              <p className="text-zinc-400 text-xs whitespace-nowrap">{fmtDate(s.fecha_visita)}</p>
            </td>
            <td className="px-4 py-3 max-w-[160px]">
              <p className="text-zinc-400 text-xs truncate">{s.ciudad ?? '—'}</p>
            </td>
          </>
        )}
        {/* Cotización */}
        <td className="px-4 py-3">
          {s.cotizacion_numero
            ? <span className="text-emerald-400 font-mono text-xs font-semibold">{s.cotizacion_numero}</span>
            : <span className="text-zinc-600 text-xs">—</span>}
        </td>
        {/* Acciones */}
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

      {/* Modal editar */}
      {editando && (
        <FormModal
          tipo={s.tipo}
          solicitud={s}
          terceros={terceros}
          comerciales={comerciales}
          onClose={() => setEditando(false)}
        />
      )}

      {/* Confirm eliminar — portal para evitar div inválido dentro de tbody */}
      {confirmDel && createPortal(
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="bg-zinc-900 border border-zinc-700 rounded-2xl p-6 w-full max-w-sm text-center space-y-4">
            <div className="text-3xl">🗑</div>
            <h4 className="text-white font-bold">¿Eliminar solicitud?</h4>
            <p className="text-zinc-400 text-sm font-mono">{s.numero}</p>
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

// ── Tabla de solicitudes ───────────────────────────────────────────────────────
function TablaSolicitudes({
  solicitudes,
  tipo,
  terceros,
  comerciales,
}: {
  solicitudes: Solicitud[]
  tipo:        'MUESTRA' | 'INSTALACION'
  terceros:    Tercero[]
  comerciales: string[]
}) {
  const esMuestra = tipo === 'MUESTRA'

  if (solicitudes.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center">
        <div className="text-5xl mb-4">{esMuestra ? '🧪' : '🔧'}</div>
        <p className="text-zinc-400 font-semibold text-base">Sin solicitudes registradas</p>
        <p className="text-zinc-600 text-sm mt-1">
          Crea la primera solicitud de {esMuestra ? 'muestra' : 'instalación'} con el botón de arriba.
        </p>
      </div>
    )
  }

  return (
    <div className="rounded-xl border border-zinc-800 overflow-x-auto bg-zinc-950/50">
      <table className="w-full text-left">
        <thead>
          <tr className="border-b border-zinc-800 bg-zinc-900/80">
            <th className="px-4 py-3 text-[11px] text-zinc-500 font-semibold uppercase tracking-wider whitespace-nowrap">N°</th>
            <th className="px-4 py-3 text-[11px] text-zinc-500 font-semibold uppercase tracking-wider whitespace-nowrap">Fecha</th>
            <th className="px-4 py-3 text-[11px] text-zinc-500 font-semibold uppercase tracking-wider whitespace-nowrap">Prioridad</th>
            <th className="px-4 py-3 text-[11px] text-zinc-500 font-semibold uppercase tracking-wider whitespace-nowrap">Estado</th>
            <th className="px-4 py-3 text-[11px] text-zinc-500 font-semibold uppercase tracking-wider whitespace-nowrap">Cliente</th>
            <th className="px-4 py-3 text-[11px] text-zinc-500 font-semibold uppercase tracking-wider whitespace-nowrap">Comercial</th>
            <th className="px-4 py-3 text-[11px] text-zinc-500 font-semibold uppercase tracking-wider whitespace-nowrap">Proyecto</th>
            <th className="px-4 py-3 text-[11px] text-zinc-500 font-semibold uppercase tracking-wider whitespace-nowrap">Descripción</th>
            {!esMuestra && (
              <>
                <th className="px-4 py-3 text-[11px] text-zinc-500 font-semibold uppercase tracking-wider whitespace-nowrap">Tipo Instal.</th>
                <th className="px-4 py-3 text-[11px] text-zinc-500 font-semibold uppercase tracking-wider whitespace-nowrap">F. Visita</th>
                <th className="px-4 py-3 text-[11px] text-zinc-500 font-semibold uppercase tracking-wider whitespace-nowrap">Ciudad</th>
              </>
            )}
            <th className="px-4 py-3 text-[11px] text-zinc-500 font-semibold uppercase tracking-wider whitespace-nowrap">Cotización</th>
            <th className="px-4 py-3 text-[11px] text-zinc-500 font-semibold uppercase tracking-wider whitespace-nowrap">Acc.</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-800/40">
          {solicitudes.map(s => (
            <FilaSolicitud key={s.id} s={s} terceros={terceros} comerciales={comerciales} />
          ))}
        </tbody>
      </table>
    </div>
  )
}

// ── Componente principal ───────────────────────────────────────────────────────
export default function SolicitudesPanel({ solicitudesMuestras, solicitudesInstalacion, terceros, comerciales }: Props) {
  const [tab,     setTab]     = useState<'MUESTRA' | 'INSTALACION'>('MUESTRA')
  const [modal,   setModal]   = useState(false)

  const solicitudesActivas = tab === 'MUESTRA' ? solicitudesMuestras : solicitudesInstalacion

  // KPIs de la pestaña activa
  const pendientes  = solicitudesActivas.filter(s => s.estado === 'Pendiente').length
  const enGestion   = solicitudesActivas.filter(s => s.estado === 'En Gestión' || s.estado === 'Visita Agendada').length
  const cotizadas   = solicitudesActivas.filter(s => s.estado === 'Cotizada').length
  const cerradas    = solicitudesActivas.filter(s => s.estado === 'Cerrada').length

  return (
    <div className="space-y-5">
      <style>{`.date-white::-webkit-calendar-picker-indicator{filter:invert(1);cursor:pointer;opacity:.7}`}</style>

      {/* Header */}
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-xl font-bold text-white">Solicitudes</h1>
          <p className="text-zinc-500 text-sm mt-0.5">Gestión de solicitudes de muestras y de instalación</p>
        </div>
        <button
          onClick={() => setModal(true)}
          className="flex items-center gap-2 px-4 py-2 bg-amber-500 hover:bg-amber-400 text-black font-bold text-sm rounded-xl transition-colors">
          + Nueva {tab === 'MUESTRA' ? 'Solicitud de Muestra' : 'Solicitud de Instalación'}
        </button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-4 gap-3">
        {[
          { label: 'Pendientes',   val: pendientes, cls: 'text-amber-400' },
          { label: 'En Gestión',   val: enGestion,  cls: 'text-blue-400' },
          { label: 'Cotizadas',    val: cotizadas,  cls: 'text-emerald-400' },
          { label: 'Cerradas',     val: cerradas,   cls: 'text-green-400' },
        ].map(k => (
          <div key={k.label} className="bg-zinc-900 border border-zinc-800 rounded-xl px-4 py-3">
            <p className="text-[11px] text-zinc-500 uppercase tracking-wider font-medium">{k.label}</p>
            <p className={`text-2xl font-bold font-mono mt-0.5 ${k.cls}`}>{k.val}</p>
          </div>
        ))}
      </div>

      {/* Pestañas */}
      <div className="flex gap-1 bg-zinc-900 border border-zinc-800 rounded-xl p-1 w-fit">
        {([
          { key: 'MUESTRA',     label: '🧪 Solicitudes de Muestras',    count: solicitudesMuestras.length },
          { key: 'INSTALACION', label: '🔧 Solicitudes de Instalación', count: solicitudesInstalacion.length },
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

      {/* Tabla de la pestaña activa */}
      <TablaSolicitudes
        solicitudes={solicitudesActivas}
        tipo={tab}
        terceros={terceros}
        comerciales={comerciales}
      />

      {/* Modal nueva solicitud */}
      {modal && (
        <FormModal
          tipo={tab}
          terceros={terceros}
          comerciales={comerciales}
          onClose={() => setModal(false)}
        />
      )}
    </div>
  )
}
