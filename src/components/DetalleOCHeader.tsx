'use client'
import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { supabaseBrowser } from '@/lib/supabase-browser'
import { actualizarOC, cambiarEstadoOC, actualizarRecepcionLinea, actualizarFechaEtaOC } from '@/app/actions'

type OCHeader = {
  id: string
  numero_oc: string
  proveedor: string
  estado: string
  total_estimado: number | null
  moneda: string | null
  fecha_estimada_entrega: string | null
  observaciones: string | null
  numero_oc_proveedor?: string | null
  confirmacion_proveedor_url?: string | null
}

type LineaOC = {
  id: string
  referencia: string
  descripcion: string | null
  cantidad_solicitada: number
  cantidad_recibida: number
  estado_linea_oc: string
  ubicacion_id?: string | null
  ubicacion_nombre?: string | null
}

type UbicacionOpt = { id: string; nombre: string }

type CambioEta = {
  id: string
  fecha_anterior: string | null
  fecha_nueva: string
  motivo: string | null
  usuario: string | null
  created_at: string
}

type Props = {
  oc: OCHeader
  diasETA: number | null
  lineas?: LineaOC[]
  historialEta?: CambioEta[]
  fsmNumeros?: string[]
  fsmPedidoMap?: Record<string, string>   // numero_fsm → pedido id
}

const ESTADO_CONFIG: Record<string, { bg: string; text: string; border: string; dot: string; icono: string }> = {
  'Borrador':        { bg: 'bg-zinc-800',         text: 'text-zinc-300',   border: 'border-zinc-600',      dot: 'bg-zinc-400',   icono: '📝' },
  'Enviada':         { bg: 'bg-blue-500/10',       text: 'text-blue-300',   border: 'border-blue-500/30',   dot: 'bg-blue-400',   icono: '📤' },
  'Confirmada':      { bg: 'bg-purple-500/10',     text: 'text-purple-300', border: 'border-purple-500/30', dot: 'bg-purple-400', icono: '✅' },
  'En Tránsito':     { bg: 'bg-sky-500/10',        text: 'text-sky-300',    border: 'border-sky-500/30',    dot: 'bg-sky-400',    icono: '🚚' },
  'Entrega Parcial': { bg: 'bg-amber-500/10',      text: 'text-amber-300',  border: 'border-amber-500/30',  dot: 'bg-amber-400',  icono: '📦' },
  'Recibida':        { bg: 'bg-green-500/10',      text: 'text-green-300',  border: 'border-green-500/30',  dot: 'bg-green-400',  icono: '✓' },
  'Cancelada':       { bg: 'bg-red-500/10',        text: 'text-red-300',    border: 'border-red-500/30',    dot: 'bg-red-400',    icono: '✗' },
}

const fmt = {
  fecha: (iso: string | null) => {
    if (!iso) return null
    const [y, m, d] = iso.split('T')[0].split('-')
    return `${d}/${m}/${y}`
  },
  cop: (v: number | null) =>
    v != null ? new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(v) : null,
  isoDate: (iso: string | null) => iso ? iso.split('T')[0] : '',
}

const fmtNum = (v: number) => new Intl.NumberFormat('es-CO', { maximumFractionDigits: 2 }).format(v)

export default function DetalleOCHeader({ oc, diasETA, lineas = [], historialEta = [], fsmNumeros = [], fsmPedidoMap = {} }: Props) {
  const router  = useRouter()
  const estado  = ESTADO_CONFIG[oc.estado] ?? ESTADO_CONFIG['Borrador']

  const [editando,           setEditando]           = useState(false)
  const [cargando,           setCargando]           = useState(false)
  const [confirmModal,       setConfirmModal]       = useState<{ estado: string; titulo: string; desc: string } | null>(null)
  const [motivoCambio,       setMotivoCambio]       = useState('')
  const [modalFechaEntrega,  setModalFechaEntrega]  = useState(false)
  const [error,              setError]              = useState('')
  const [exito,              setExito]              = useState('')

  // Modal cambio de Fecha Est. Entrega FSM con trazabilidad
  const [modalCambioEta,  setModalCambioEta]  = useState(false)
  const [inputNuevaEta,   setInputNuevaEta]   = useState(fmt.isoDate(oc.fecha_estimada_entrega))
  const [inputMotivoEta,  setInputMotivoEta]  = useState('')
  const [errorEta,        setErrorEta]        = useState('')
  const [historialLocal,  setHistorialLocal]  = useState<CambioEta[]>(historialEta)

  const handleCambiarEta = async () => {
    setErrorEta('')
    if (!inputNuevaEta)         { setErrorEta('Selecciona una fecha'); return }
    if (!inputMotivoEta.trim()) { setErrorEta('El motivo es obligatorio para registrar el cambio'); return }
    setCargando(true)
    try {
      await actualizarFechaEtaOC({
        orden_compra_id: oc.id,
        fecha_nueva:     inputNuevaEta,
        motivo:          inputMotivoEta.trim(),
        usuario:         'comprador',
      })
      // Actualizar historial local optimistamente
      setHistorialLocal(prev => [{
        id:             Date.now().toString(),
        fecha_anterior: oc.fecha_estimada_entrega,
        fecha_nueva:    inputNuevaEta,
        motivo:         inputMotivoEta.trim(),
        usuario:        'comprador',
        created_at:     new Date().toISOString(),
      }, ...prev])
      setModalCambioEta(false)
      setInputMotivoEta('')
      setExito('Fecha Est. Entrega FSM actualizada')
      setTimeout(() => setExito(''), 4000)
      router.refresh()
    } catch (err: any) {
      setErrorEta(err.message ?? 'Error al guardar')
    } finally {
      setCargando(false)
    }
  }

  // Modal registrar ingresos bulk
  const [modalIngresos,      setModalIngresos]      = useState(false)
  const [ingresos,           setIngresos]           = useState<Record<string, string>>({})
  const [ubicacionesIngreso, setUbicacionesIngreso] = useState<Record<string, string>>({})
  const [ubicacionesOpts,    setUbicacionesOpts]    = useState<UbicacionOpt[]>([])
  const [guardandoIngr,      setGuardandoIngr]      = useState(false)
  const [errIngresos,        setErrIngresos]        = useState('')

  // Cargar bodegas principales para el selector del modal
  useEffect(() => {
    fetch('/api/ubicaciones')
      .then(r => r.json())
      .then((data: any[]) => {
        const BODEGAS = ['bogotá', 'bogota', 'medellín', 'medellin']
        setUbicacionesOpts(
          (data ?? [])
            .filter(u => u.permite_stock && u.activo &&
              BODEGAS.some(b => u.nombre?.toLowerCase().includes(b)) &&
              u.nombre?.toLowerCase().includes('principal'))
            .map(u => ({ id: u.id, nombre: u.nombre }))
        )
      })
      .catch(() => {})
  }, [])

  const abrirModalIngresos = () => {
    setIngresos({})
    setErrIngresos('')
    // Pre-llenar ubicación desde el FSM de cada línea
    const preUb: Record<string, string> = {}
    lineas.forEach(l => { if (l.ubicacion_id) preUb[l.id] = l.ubicacion_id })
    setUbicacionesIngreso(preUb)
    setModalIngresos(true)
  }

  const guardarIngresos = async () => {
    const lineasConIngreso = lineas.filter(l => {
      const v = parseFloat(ingresos[l.id] ?? '')
      return !isNaN(v) && v > 0
    })
    if (lineasConIngreso.length === 0) { setErrIngresos('Ingresa al menos una cantidad'); return }

    const lineasSinUbicacion = lineasConIngreso.filter(l => !ubicacionesIngreso[l.id])
    if (lineasSinUbicacion.length > 0) {
      setErrIngresos(`Selecciona ubicación para: ${lineasSinUbicacion.map(l => l.referencia).join(', ')}`)
      return
    }

    setGuardandoIngr(true)
    setErrIngresos('')
    try {
      for (const linea of lineasConIngreso) {
        const ingreso = parseFloat(ingresos[linea.id])
        const nuevaRecibida = linea.cantidad_recibida + ingreso
        const nuevoEstado = nuevaRecibida >= linea.cantidad_solicitada ? 'Completada' : nuevaRecibida > 0 ? 'Parcial' : 'Pendiente'
        await actualizarRecepcionLinea({
          linea_id:         linea.id,
          cantidad_recibida: nuevaRecibida,
          estado_linea_oc:  nuevoEstado as any,
        })
      }
      setModalIngresos(false)
      setIngresos({})
      setExito(`${lineasConIngreso.length} línea(s) actualizadas`)
      setTimeout(() => setExito(''), 4000)
      router.refresh()
    } catch (err: any) {
      setErrIngresos(err.message ?? 'Error al guardar')
    } finally {
      setGuardandoIngr(false)
    }
  }

  const [formData, setFormData] = useState({
    proveedor:              oc.proveedor,
    fecha_estimada_entrega: fmt.isoDate(oc.fecha_estimada_entrega),
    observaciones:          oc.observaciones ?? '',
    total_estimado:         oc.total_estimado?.toString() ?? '',
  })

  // Modal confirmación proveedor
  const [numOCProveedor,       setNumOCProveedor]       = useState(oc.numero_oc_proveedor ?? '')
  const [nuevaFechaEntrega,    setNuevaFechaEntrega]    = useState(fmt.isoDate(oc.fecha_estimada_entrega))
  const [confirmacionFile,     setConfirmacionFile]     = useState<File | null>(null)
  const [confirmacionPreview,  setConfirmacionPreview]  = useState<string | null>(oc.confirmacion_proveedor_url ?? null)
  const [uploadProgress,       setUploadProgress]       = useState(false)

  const handleGuardar = async () => {
    setCargando(true); setError('')
    try {
      await actualizarOC({
        orden_compra_id:        oc.id,
        proveedor:              formData.proveedor.trim(),
        fecha_estimada_entrega: formData.fecha_estimada_entrega || null,
        observaciones:          formData.observaciones.trim() || null,
        total_estimado:         formData.total_estimado ? parseFloat(formData.total_estimado) : undefined,
      })
      setEditando(false)
      setExito('Datos actualizados')
      setTimeout(() => setExito(''), 3000)
      router.refresh()
    } catch (err: any) {
      setError(err.message ?? 'Error al actualizar')
    } finally {
      setCargando(false)
    }
  }

  const handleCambiarEstado = async (nuevoEstado: string) => {
    setCargando(true); setError('')
    try {
      await cambiarEstadoOC({ orden_compra_id: oc.id, nuevo_estado: nuevoEstado as any, motivo: motivoCambio || undefined })
      setConfirmModal(null); setMotivoCambio('')
      setExito(`Estado actualizado a ${nuevoEstado}`)
      setTimeout(() => setExito(''), 3000)
      if (nuevoEstado === 'Confirmada') { setModalFechaEntrega(true) } else { router.refresh() }
    } catch (err: any) {
      setError(err.message ?? 'Error al cambiar estado')
    } finally {
      setCargando(false)
    }
  }

  // Botones de flujo
  const botonesRapidos: { label: string; desc: string; estado: string; color: string }[] = []
  if (oc.estado === 'Borrador')   botonesRapidos.push({ label: 'Marcar como Enviada',          desc: 'La OC fue enviada al proveedor.',          estado: 'Enviada',      color: 'bg-blue-600 hover:bg-blue-500 text-white' })
  if (oc.estado === 'Enviada')    botonesRapidos.push({ label: 'Confirmación de proveedor',      desc: 'El proveedor confirmó la orden.',          estado: 'Confirmada',   color: 'bg-purple-600 hover:bg-purple-500 text-white' })
  if (oc.estado === 'Confirmada') botonesRapidos.push({ label: '🚚 Confirmar tránsito a destino', desc: 'La mercancía está en camino al destino.',   estado: 'En Tránsito',  color: 'bg-sky-600 hover:bg-sky-500 text-white' })

  const etaColor = diasETA === null ? 'text-zinc-400'
    : diasETA < 0  ? 'text-red-400'
    : diasETA < 7  ? 'text-orange-400'
    : diasETA < 14 ? 'text-amber-400'
    : 'text-zinc-300'

  const etaLabel = diasETA === null ? null
    : diasETA < 0  ? `Vencida hace ${Math.abs(diasETA)}d`
    : diasETA === 0 ? 'Vence hoy'
    : `${diasETA} días restantes`

  const inp = 'w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white placeholder-zinc-600 focus:outline-none focus:border-amber-500 disabled:opacity-40'

  return (
    <>
      {/* ── TARJETA PRINCIPAL ─────────────────────────────────── */}
      <div className="relative bg-zinc-950 border border-zinc-800 rounded-2xl overflow-hidden">

        {/* Tira de color de estado arriba */}
        <div className={`h-1 w-full ${
          oc.estado === 'Recibida'        ? 'bg-green-500' :
          oc.estado === 'Entrega Parcial' ? 'bg-amber-500' :
          oc.estado === 'En Tránsito'     ? 'bg-sky-500' :
          oc.estado === 'Confirmada'      ? 'bg-purple-500' :
          oc.estado === 'Enviada'         ? 'bg-blue-500' :
          oc.estado === 'Cancelada'       ? 'bg-red-500' :
          'bg-zinc-700'
        }`} />

        <div className="p-6">
          {/* Fila superior: número + estado */}
          <div className="flex items-start justify-between gap-4 mb-6">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.15em] text-zinc-400 mb-1">Orden de Compra</p>
              <h1 className="font-mono text-3xl font-black text-amber-400 tracking-tight leading-none">
                {oc.numero_oc}
              </h1>
            </div>
            <div className={`flex items-center gap-2 px-3.5 py-2 rounded-xl border text-sm font-semibold ${estado.bg} ${estado.text} ${estado.border}`}>
              <span className={`w-1.5 h-1.5 rounded-full ${estado.dot} shrink-0`} />
              {oc.estado}
            </div>
          </div>

          {/* Grid de datos */}
          {!editando ? (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-px bg-zinc-800/60 rounded-xl overflow-hidden mb-6">
              {/* Proveedor */}
              <div className="bg-zinc-950 px-5 py-4">
                <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-zinc-400 mb-1.5">Proveedor</p>
                <p className="text-base font-bold text-white">{oc.proveedor}</p>
              </div>
              {/* ETA */}
              <div className="bg-zinc-950 px-5 py-4">
                <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-zinc-400 mb-1.5">Fecha Est. Entrega FSM</p>
                <p className={`text-base font-bold ${etaColor}`}>
                  {fmt.fecha(oc.fecha_estimada_entrega) ?? '—'}
                </p>
                {etaLabel && <p className={`text-xs mt-0.5 ${etaColor} opacity-80`}>{etaLabel}</p>}
                {oc.estado !== 'Cancelada' && oc.estado !== 'Recibida' && (
                  <button
                    onClick={() => { setInputNuevaEta(fmt.isoDate(oc.fecha_estimada_entrega)); setErrorEta(''); setModalCambioEta(true) }}
                    className="mt-2 text-[10px] text-zinc-500 hover:text-amber-400 transition-colors underline underline-offset-2">
                    📅 Cambiar fecha
                  </button>
                )}
                {historialLocal.length > 0 && (
                  <p className="mt-1 text-[10px] text-zinc-600">
                    {historialLocal.length} cambio{historialLocal.length > 1 ? 's' : ''} registrado{historialLocal.length > 1 ? 's' : ''}
                  </p>
                )}
              </div>
              {/* Total */}
              <div className="bg-zinc-950 px-5 py-4">
                <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-zinc-400 mb-1.5">Total estimado</p>
                <p className="text-base font-bold text-amber-400">
                  {fmt.cop(oc.total_estimado) ?? '—'}
                </p>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-6">
              <div>
                <label className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-500 mb-1.5">Proveedor</label>
                <input type="text" value={formData.proveedor}
                  onChange={e => setFormData({ ...formData, proveedor: e.target.value })}
                  disabled={cargando} className={inp} />
              </div>
              <div>
                <label className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-500 mb-1.5">Fecha Est. Entrega FSM</label>
                <input type="date" value={formData.fecha_estimada_entrega}
                  onChange={e => setFormData({ ...formData, fecha_estimada_entrega: e.target.value })}
                  disabled={cargando} className={inp} />
                <p className="text-[10px] text-zinc-600 mt-1">Para registrar el motivo usa "Cambiar fecha" desde la vista principal</p>
              </div>
              <div>
                <label className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-500 mb-1.5">Total estimado (COP)</label>
                <input type="number" value={formData.total_estimado}
                  onChange={e => setFormData({ ...formData, total_estimado: e.target.value })}
                  disabled={cargando} className={inp} />
              </div>
              <div className="sm:col-span-3">
                <label className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-500 mb-1.5">Observaciones</label>
                <textarea value={formData.observaciones}
                  onChange={e => setFormData({ ...formData, observaciones: e.target.value })}
                  disabled={cargando} rows={2} className={`${inp} resize-none`} />
              </div>
            </div>
          )}

          {/* FSMs asociadas */}
          {!editando && fsmNumeros.length > 0 && (
            <div className="mb-6 px-4 py-3 bg-zinc-900/50 border border-zinc-800 rounded-xl">
              <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-zinc-500 mb-2">
                FSMs asociadas
                <span className="ml-2 px-1.5 py-0.5 rounded-full bg-zinc-800 text-zinc-400 font-semibold">{fsmNumeros.length}</span>
              </p>
              <div className="flex flex-wrap gap-2">
                {fsmNumeros.map(fsm => {
                  const pedidoId = fsmPedidoMap[fsm]
                  const from = encodeURIComponent(`/operaciones/ordenes-compra/${oc.id}`)
                  if (pedidoId) {
                    return (
                      <Link key={fsm}
                        href={`/ventas/pedidos/${pedidoId}?from=${from}`}
                        className="font-mono text-xs font-bold px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 hover:border-amber-500/50 text-amber-400 hover:text-amber-300 transition-colors flex items-center gap-1.5">
                        {fsm}
                        <span className="text-zinc-600 text-[10px]">↗</span>
                      </Link>
                    )
                  }
                  return (
                    <span key={fsm}
                      className="font-mono text-xs font-bold px-2.5 py-1 rounded-lg bg-zinc-800 border border-zinc-700 text-zinc-400">
                      {fsm}
                    </span>
                  )
                })}
              </div>
            </div>
          )}

          {/* Datos de confirmación del proveedor (si existen) */}
          {!editando && (oc.numero_oc_proveedor || oc.confirmacion_proveedor_url) && (
            <div className="flex flex-wrap items-center gap-3 mb-6 px-4 py-3 bg-purple-500/5 border border-purple-500/20 rounded-xl">
              <span className="text-purple-400 text-sm">✅</span>
              {oc.numero_oc_proveedor && (
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-600">OC Proveedor</span>
                  <span className="font-mono text-sm text-purple-300 font-bold">{oc.numero_oc_proveedor}</span>
                </div>
              )}
              {oc.numero_oc_proveedor && oc.confirmacion_proveedor_url && (
                <span className="text-zinc-700">·</span>
              )}
              {oc.confirmacion_proveedor_url && (
                <a href={oc.confirmacion_proveedor_url} target="_blank" rel="noopener noreferrer"
                  className="flex items-center gap-1.5 text-xs text-purple-400 hover:text-purple-300 underline underline-offset-2 transition-colors">
                  📎 Ver confirmación adjunta
                </a>
              )}
            </div>
          )}

          {/* Observaciones (solo lectura) */}
          {!editando && oc.observaciones && (
            <div className="mb-6 px-4 py-3 bg-zinc-900/60 border border-zinc-800 rounded-xl">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-600 mb-1">Observaciones</p>
              <p className="text-sm text-zinc-400">{oc.observaciones}</p>
            </div>
          )}

          {/* Acciones */}
          <div className="flex flex-wrap gap-2.5">
            {!editando ? (
              <>
                <button onClick={() => setEditando(true)}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold bg-zinc-800 hover:bg-zinc-700 text-zinc-300 border border-zinc-700 transition-colors">
                  <span className="text-base leading-none">✏️</span> Editar
                </button>

                {oc.estado !== 'Cancelada' && oc.estado !== 'Recibida' && (
                  <button onClick={abrirModalIngresos}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold bg-amber-500 hover:bg-amber-400 text-black transition-colors">
                    <span className="text-base leading-none">📥</span> Registrar ingresos
                  </button>
                )}

                {botonesRapidos.map(b => (
                  <button key={b.estado}
                    onClick={() => setConfirmModal({ estado: b.estado, titulo: b.label, desc: b.desc })}
                    disabled={cargando}
                    className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-colors disabled:opacity-50 ${b.color}`}>
                    {b.label}
                  </button>
                ))}

                {oc.estado !== 'Recibida' && oc.estado !== 'Cancelada' && (
                  <button
                    onClick={() => setConfirmModal({ estado: 'Cancelada', titulo: 'Cancelar OC', desc: 'Esta acción cancelará la orden. Las líneas volverán al sugerido de compras.' })}
                    disabled={cargando}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold bg-transparent hover:bg-red-500/10 text-red-500 border border-red-500/30 hover:border-red-500/50 transition-colors disabled:opacity-50 ml-auto">
                    ✗ Cancelar OC
                  </button>
                )}
              </>
            ) : (
              <>
                <button onClick={handleGuardar} disabled={cargando}
                  className="px-5 py-2 rounded-xl text-sm font-bold bg-amber-500 hover:bg-amber-400 text-black transition-colors disabled:opacity-50">
                  {cargando ? 'Guardando…' : '✓ Guardar cambios'}
                </button>
                <button onClick={() => setEditando(false)} disabled={cargando}
                  className="px-4 py-2 rounded-xl text-sm font-semibold bg-zinc-800 hover:bg-zinc-700 text-zinc-400 transition-colors disabled:opacity-50">
                  Cancelar
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* ── MENSAJES ──────────────────────────────────────────── */}
      {error && (
        <div className="flex items-center gap-3 px-4 py-3 bg-red-500/10 border border-red-500/25 rounded-xl">
          <span className="text-red-400 text-lg">✗</span>
          <p className="text-sm text-red-400">{error}</p>
        </div>
      )}
      {exito && (
        <div className="flex items-center gap-3 px-4 py-3 bg-green-500/10 border border-green-500/25 rounded-xl">
          <span className="text-green-400 text-lg">✓</span>
          <p className="text-sm text-green-400">{exito}</p>
        </div>
      )}

      {/* ── MODAL: Confirmación de proveedor ─────────────────── */}
      {modalFechaEntrega && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-zinc-950 border border-zinc-800 rounded-2xl max-w-lg w-full shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between px-6 pt-6 pb-4 border-b border-zinc-800">
              <div>
                <h3 className="text-white font-bold text-base">Registrar confirmación de proveedor</h3>
                <p className="text-zinc-500 text-xs mt-0.5">Guarda los datos de la confirmación recibida</p>
              </div>
              <button onClick={() => { setModalFechaEntrega(false); router.refresh() }}
                className="w-8 h-8 flex items-center justify-center rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-400 hover:text-white text-lg transition-colors">
                ×
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-500 mb-1.5">Nº de OC / Referencia del proveedor</label>
                <input type="text" value={numOCProveedor} onChange={e => setNumOCProveedor(e.target.value)}
                  placeholder="Ej: PO-2026-00123" className={inp} />
              </div>
              <div>
                <label className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-500 mb-1.5">Fecha Est. Entrega FSM</label>
                <input type="date" value={nuevaFechaEntrega} onChange={e => setNuevaFechaEntrega(e.target.value)} className={inp} />
                <p className="text-[10px] text-zinc-600 mt-1">Se registrará automáticamente como confirmación de proveedor</p>
              </div>
              <div>
                <label className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-500 mb-1.5">Documento de confirmación</label>
                {confirmacionPreview && !confirmacionFile && (
                  <a href={confirmacionPreview} target="_blank" rel="noopener noreferrer"
                    className="flex items-center gap-2 text-xs text-amber-400 hover:text-amber-300 mb-2 underline">
                    📎 Ver adjunto actual
                  </a>
                )}
                {confirmacionFile && (
                  <div className="flex items-center gap-2 text-xs text-zinc-400 bg-zinc-900 rounded-lg px-3 py-2 border border-zinc-700 mb-2">
                    <span>📄</span><span className="truncate flex-1">{confirmacionFile.name}</span>
                    <button onClick={() => setConfirmacionFile(null)} className="text-red-400 hover:text-red-300">✕</button>
                  </div>
                )}
                <label className="flex items-center justify-center gap-2 w-full border-2 border-dashed border-zinc-700 hover:border-amber-500/50 rounded-xl px-4 py-3 cursor-pointer transition-colors">
                  <span className="text-sm text-zinc-500">
                    {confirmacionFile ? '🔄 Cambiar archivo' : '📎 Adjuntar imagen o PDF'}
                  </span>
                  <input type="file" accept="image/*,.pdf" className="hidden"
                    onChange={e => {
                      const f = e.target.files?.[0] ?? null
                      setConfirmacionFile(f)
                      if (f?.type.startsWith('image/')) setConfirmacionPreview(URL.createObjectURL(f))
                    }} />
                </label>
                {confirmacionFile?.type.startsWith('image/') && confirmacionPreview && (
                  <img src={confirmacionPreview} alt="preview"
                    className="mt-2 max-h-28 rounded-xl border border-zinc-800 object-contain w-full" />
                )}
              </div>
              <div className="flex gap-3 pt-1">
                <button
                  onClick={async () => {
                    setCargando(true); setUploadProgress(false)
                    let urlImagen: string | null = confirmacionPreview && !confirmacionFile ? confirmacionPreview : null
                    let errMsg = ''
                    try {
                      if (confirmacionFile) {
                        setUploadProgress(true)
                        const ext  = confirmacionFile.name.split('.').pop() ?? 'jpg'
                        const path = `confirmaciones-oc/${oc.id}-${Date.now()}.${ext}`
                        const { error: upErr } = await supabaseBrowser.storage.from('confirmaciones-oc').upload(path, confirmacionFile, { upsert: true })
                        if (upErr) errMsg = `Error al subir: ${upErr.message}`
                        else { const { data } = supabaseBrowser.storage.from('confirmaciones-oc').getPublicUrl(path); urlImagen = data.publicUrl }
                        setUploadProgress(false)
                      }
                      // Si se estableció una fecha, loguear el cambio con trazabilidad
                      if (nuevaFechaEntrega) {
                        await actualizarFechaEtaOC({
                          orden_compra_id: oc.id,
                          fecha_nueva:     nuevaFechaEntrega,
                          motivo:          'Confirmación de proveedor',
                          usuario:         'comprador',
                        })
                      }
                      // Guardar numero OC proveedor y URL de confirmación
                      await actualizarOC({ orden_compra_id: oc.id, numero_oc_proveedor: numOCProveedor.trim() || null, confirmacion_proveedor_url: urlImagen })
                      setExito('Confirmación registrada')
                      setTimeout(() => setExito(''), 4000)
                    } catch (err: any) { errMsg = err.message ?? 'Error' }
                    finally { setCargando(false); setUploadProgress(false); setModalFechaEntrega(false); if (errMsg) setError(errMsg); router.refresh() }
                  }}
                  disabled={cargando}
                  className="flex-1 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-bold text-sm disabled:opacity-50 transition-colors">
                  {uploadProgress ? 'Subiendo…' : cargando ? 'Guardando…' : '✓ Guardar confirmación'}
                </button>
                <button onClick={() => { setModalFechaEntrega(false); router.refresh() }} disabled={cargando}
                  className="flex-1 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-400 text-sm transition-colors">
                  Omitir
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL: Registrar ingresos bulk ───────────────────── */}
      {modalIngresos && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-zinc-950 border border-zinc-800 rounded-2xl max-w-2xl w-full shadow-2xl max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between px-6 pt-6 pb-4 border-b border-zinc-800">
              <div>
                <h3 className="text-white font-bold text-base">Registrar ingresos</h3>
                <p className="text-zinc-400 text-xs mt-0.5">Ingresa las cantidades recibidas por referencia</p>
              </div>
              <button onClick={() => setModalIngresos(false)}
                className="w-8 h-8 flex items-center justify-center rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-400 hover:text-white text-lg transition-colors">
                ×
              </button>
            </div>
            <div className="overflow-y-auto flex-1">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-xs font-semibold uppercase tracking-wider text-white border-b border-zinc-800 bg-zinc-900/40">
                    <th className="text-left px-5 py-3">Referencia</th>
                    <th className="text-left px-4 py-3">Descripción</th>
                    <th className="text-center px-4 py-3">Ya recibido</th>
                    <th className="text-center px-4 py-3">Solicitado</th>
                    <th className="text-center px-4 py-3 w-36">Ingreso</th>
                    <th className="text-left px-4 py-3 w-52">Ubicación destino</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/50">
                  {lineas.filter(l => l.estado_linea_oc !== 'Completada' && l.estado_linea_oc !== 'Cancelada').map(linea => (
                    <tr key={linea.id} className="hover:bg-zinc-900/40">
                      <td className="px-5 py-3 font-mono font-bold text-amber-400">{linea.referencia}</td>
                      <td className="px-4 py-3 text-white">{linea.descripcion ?? '—'}</td>
                      <td className="px-4 py-3 text-center text-amber-400 font-semibold">{fmtNum(linea.cantidad_recibida)}</td>
                      <td className="px-4 py-3 text-center text-white font-semibold">{fmtNum(linea.cantidad_solicitada)}</td>
                      <td className="px-4 py-3 text-center">
                        <input
                          type="number" min="0" step="any"
                          value={ingresos[linea.id] ?? ''}
                          onChange={e => setIngresos(prev => ({ ...prev, [linea.id]: e.target.value }))}
                          placeholder="0"
                          className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-1.5 text-white text-center text-sm focus:outline-none focus:border-amber-500"
                        />
                      </td>
                      <td className="px-4 py-3">
                        <select
                          value={ubicacionesIngreso[linea.id] ?? ''}
                          onChange={e => setUbicacionesIngreso(prev => ({ ...prev, [linea.id]: e.target.value }))}
                          className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-2 py-1.5 text-white text-xs focus:outline-none focus:border-amber-500">
                          <option value="">— Seleccionar —</option>
                          {ubicacionesOpts.map(u => (
                            <option key={u.id} value={u.id}>{u.nombre}</option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {errIngresos && (
              <p className="mx-6 mt-3 text-sm text-red-400 bg-red-500/10 border border-red-500/20 rounded-xl px-3 py-2">
                {errIngresos}
              </p>
            )}
            <div className="flex gap-3 px-6 py-4 border-t border-zinc-800">
              <button onClick={guardarIngresos} disabled={guardandoIngr}
                className="flex-1 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-bold text-sm disabled:opacity-50 transition-colors">
                {guardandoIngr ? 'Guardando…' : '✓ Guardar ingresos'}
              </button>
              <button onClick={() => setModalIngresos(false)}
                className="flex-1 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-400 text-sm transition-colors">
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL: Cambio de Fecha Est. Entrega FSM ─────────── */}
      {modalCambioEta && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-zinc-950 border border-zinc-800 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-white font-bold text-base">Cambiar Fecha Est. Entrega FSM</h3>
                <p className="text-zinc-500 text-xs mt-0.5">El cambio queda registrado con el motivo para trazabilidad</p>
              </div>
              <button onClick={() => setModalCambioEta(false)}
                className="w-8 h-8 flex items-center justify-center rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-400 hover:text-white text-lg transition-colors shrink-0">
                ×
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-500 mb-1.5">
                  Fecha anterior
                </label>
                <p className="text-sm text-zinc-400 bg-zinc-900 rounded-lg px-3 py-2 border border-zinc-800">
                  {fmt.fecha(oc.fecha_estimada_entrega) ?? '—'}
                </p>
              </div>
              <div>
                <label className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-500 mb-1.5">
                  Nueva fecha *
                </label>
                <input type="date" value={inputNuevaEta}
                  onChange={e => setInputNuevaEta(e.target.value)}
                  className={inp} />
              </div>
              <div>
                <label className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-500 mb-1.5">
                  Motivo del cambio *
                </label>
                <textarea value={inputMotivoEta}
                  onChange={e => setInputMotivoEta(e.target.value)}
                  rows={3}
                  placeholder="Ej: Retraso en puerto por inspección de aduana, nuevo ETA confirmado por naviera…"
                  className={`${inp} resize-none`} />
              </div>

              {errorEta && (
                <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">
                  ⚠️ {errorEta}
                </p>
              )}

              <div className="flex gap-3 pt-1">
                <button onClick={handleCambiarEta} disabled={cargando}
                  className="flex-1 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-bold text-sm disabled:opacity-50 transition-colors">
                  {cargando ? 'Guardando…' : '✓ Registrar cambio'}
                </button>
                <button onClick={() => setModalCambioEta(false)} disabled={cargando}
                  className="flex-1 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-400 text-sm transition-colors">
                  Cancelar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── HISTORIAL DE CAMBIOS ETA ──────────────────────────── */}
      {historialLocal.length > 0 && (
        <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-5">
          <h3 className="text-sm font-bold text-white mb-4 flex items-center gap-2">
            <span className="text-zinc-500">📅</span>
            Historial cambios — Fecha Est. Entrega FSM
            <span className="px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-400 text-xs font-semibold">
              {historialLocal.length}
            </span>
          </h3>
          <div className="relative pl-5">
            <div className="absolute left-[7px] top-2 bottom-2 w-px bg-zinc-800" />
            <div className="space-y-4">
              {historialLocal.map(h => {
                const fmtD = (iso: string | null) => {
                  if (!iso) return '—'
                  const [y, m, d] = iso.split('T')[0].split('-')
                  return `${d}/${m}/${y}`
                }
                const fmtTs = (iso: string) => {
                  const dt = new Date(iso)
                  return dt.toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' }) +
                    ' ' + dt.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit', hour12: false })
                }
                return (
                  <div key={h.id} className="relative flex gap-3">
                    <div className="absolute -left-5 top-1 w-3 h-3 rounded-full border-2 border-zinc-950 bg-amber-500 shrink-0" />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-baseline gap-2 flex-wrap">
                        <div className="flex items-center gap-1.5 text-xs">
                          {h.fecha_anterior && (
                            <>
                              <span className="text-zinc-500 line-through">{fmtD(h.fecha_anterior)}</span>
                              <span className="text-zinc-600">→</span>
                            </>
                          )}
                          <span className="text-white font-semibold">{fmtD(h.fecha_nueva)}</span>
                        </div>
                        <span className="ml-auto text-[10px] text-zinc-600 tabular-nums shrink-0">{fmtTs(h.created_at)}</span>
                      </div>
                      {h.motivo && (
                        <p className="mt-1 text-xs text-zinc-300 bg-zinc-900 border border-zinc-800 rounded-lg px-2.5 py-1">
                          {h.motivo}
                        </p>
                      )}
                      {h.usuario && h.usuario !== 'sistema' && (
                        <p className="mt-0.5 text-[10px] text-zinc-600">por {h.usuario}</p>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL: Confirmar cambio de estado ────────────────── */}
      {confirmModal && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-zinc-950 border border-zinc-800 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <h3 className="text-lg font-bold text-white">{confirmModal.titulo}</h3>
            <p className="text-sm text-zinc-400">{confirmModal.desc}</p>
            <textarea value={motivoCambio} onChange={e => setMotivoCambio(e.target.value)}
              placeholder="Motivo / notas (opcional)" rows={2}
              className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-3 py-2 text-sm text-white placeholder-zinc-600 focus:outline-none focus:border-amber-500 resize-none" />
            <div className="flex gap-3">
              <button onClick={() => handleCambiarEstado(confirmModal.estado)} disabled={cargando}
                className="flex-1 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-bold text-sm disabled:opacity-50 transition-colors">
                {cargando ? 'Procesando…' : 'Confirmar'}
              </button>
              <button onClick={() => { setConfirmModal(null); setMotivoCambio('') }}
                className="flex-1 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-400 text-sm transition-colors">
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
