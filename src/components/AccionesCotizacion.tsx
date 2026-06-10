'use client'
import { useState, useMemo, useRef } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import {
  marcarCotizacionEnviada,
  marcarCotizacionAprobada,
  marcarCotizacionPorAprobarFinanciera,
  aprobarCotizacionPorFinanciera,
  marcarCotizacionPendientePago,
  crearNuevaVersionCotizacion,
  marcarCotizacionRechazada,
  marcarPropuestaElegida,
} from '@/app/actions'
import { supabase } from '@/lib/supabase'

type PropuestaRef = {
  id:               string
  propuesta_numero: number
  estado:           string
}

type Props = {
  id:               string
  estado:           string
  version:          number
  numeroCotizacion: string
  subtotal:         number
  iva:              number
  total:            number
  fsmAsociadoId:    string | null
  propuestas?:      PropuestaRef[]
}

const CAUSAS_RECHAZO = [
  'Precio',
  'Cancelación de proyecto',
  'Eligió otro proveedor',
  'Tiempo de entrega',
  'Producto no disponible',
  'Cambio de presupuesto',
  'Sin presupuesto',
  'Compra aplazada',
  'Especificación técnica no cumple',
  'Garantía insuficiente',
  'Condiciones de pago no aceptadas',
  'No hay causa',
]

const fmtCOP = (v: number) =>
  new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(v)

export default function AccionesCotizacion({ id, estado, version, numeroCotizacion, subtotal, iva, total, fsmAsociadoId, propuestas }: Props) {
  const router = useRouter()

  const [estadoLocal, setEstadoLocal] = useState(estado)
  const [loading, setLoading] = useState(false)
  const [error,   setError]   = useState('')
  const [loadingElegir, setLoadingElegir] = useState(false)

  // Modal post-elección: ¿Modificar o Aprobar?
  const [modalElegir,    setModalElegir]    = useState(false)
  const [modalModificar, setModalModificar] = useState(false)
  const [loadingVersion, setLoadingVersion] = useState(false)

  const hayPropuestas = propuestas && propuestas.length > 1
  const otrasPropuestasSinElegir = hayPropuestas && propuestas!.some(
    p => p.id !== id && p.estado !== 'No Elegida' && p.estado !== 'Rechazada'
  )

  // Modal nueva versión
  const [modal,  setModal]  = useState(false)
  const [motivo, setMotivo] = useState('')

  // Modal rechazo
  const [modalRechazo,  setModalRechazo]  = useState(false)
  const [motivoRechazo, setMotivoRechazo] = useState('')
  const [obsRechazo,    setObsRechazo]    = useState('')

  // Métodos de pago
  const METODOS_PAGO = [
    'Link de Wompi',
    'Transf. Bancaria',
    'Datafono',
    'Efectivo ($)',
    'Transf. Dólares',
    'Efectivo (USD)',
    'Efectivo($) - Trans. Bancaria',
    'Efectivo(USD) - Trans. Bancaria',
  ]

  // ── Modal aprobación / abono ──
  const [modalAprobacion, setModalAprobacion] = useState(false)
  const [pasoAbono,       setPasoAbono]       = useState<'pregunta' | 'formulario' | 'confirmacion'>('pregunta')
  const [abonoInput,      setAbonoInput]      = useState('')
  const [metodoPago,      setMetodoPago]      = useState('')
  const [observaciones,   setObservaciones]   = useState('')

  // ── Comprobantes de pago ──
  const [comprobantes,    setComprobantes]    = useState<File[]>([])
  const fileInputRef                          = useRef<HTMLInputElement>(null)

  // Cálculos derivados del abono
  const abonoNum        = useMemo(() => { const v = parseInt(abonoInput.replace(/[^0-9]/g, ''), 10); return isNaN(v) ? 0 : v }, [abonoInput])
  const saldoConIva     = useMemo(() => Math.max(total - abonoNum, 0), [total, abonoNum])
  const saldoSinIva     = useMemo(() => Math.max(subtotal - abonoNum, 0), [subtotal, abonoNum])
  const porcentajeAbono = useMemo(() => total > 0 ? Math.min((abonoNum / total) * 100, 100) : 0, [total, abonoNum])

  // ── Handlers ──

  async function handleEnviada() {
    setLoading(true); setError('')
    try {
      await marcarCotizacionEnviada(id)
      setEstadoLocal('Enviada')
      router.refresh()
    }
    catch (e: any) { setError(e.message) }
    finally { setLoading(false) }
  }

  function abrirModalAprobacion() {
    setError('')
    setPasoAbono('pregunta')
    setAbonoInput('')
    setMetodoPago('')
    setObservaciones('')
    setComprobantes([])
    setModalAprobacion(true)
  }

  /** Cliente NO abonó → Aprobada Pendiente Anticipo */
  async function handleSinAbono() {
    setLoading(true); setError('')
    try {
      await marcarCotizacionPendientePago(id)
      setEstadoLocal('Aprobada Pendiente Anticipo')
      setModalAprobacion(false)
      router.refresh()
    }
    catch (e: any) { setError(e.message) }
    finally { setLoading(false) }
  }

  /** Cliente SÍ abonó → formulario de abono */
  function handleSiAbono() {
    setPasoAbono('formulario')
    setAbonoInput('')
    setMetodoPago('')
    setObservaciones('')
    setComprobantes([])
  }

  /** Sube comprobantes al bucket de Supabase Storage y retorna las URLs públicas */
  async function subirComprobantes(): Promise<string[]> {
    if (comprobantes.length === 0) return []
    const urls: string[] = []
    for (const file of comprobantes) {
      const ext  = file.name.split('.').pop() ?? 'jpg'
      const slug = `${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`
      const path = `cotizaciones/${id}/${slug}`
      const { error: errUp } = await supabase.storage
        .from('comprobantes')
        .upload(path, file, { upsert: false })
      if (errUp) throw new Error(`Error al subir comprobante: ${errUp.message}`)
      const { data: urlData } = supabase.storage
        .from('comprobantes')
        .getPublicUrl(path)
      urls.push(urlData.publicUrl)
    }
    return urls
  }

  /** Confirmar aprobación con abono → queda "Por Aprobar Financiera" */
  async function handleConfirmarAbono() {
    if (abonoNum <= 0)    { setError('Ingresa un monto de abono válido'); return }
    if (abonoNum > total) { setError('El abono no puede superar el total con IVA'); return }
    if (!metodoPago)      { setError('Selecciona un método de pago'); return }
    setLoading(true); setError('')
    try {
      const urls = await subirComprobantes()
      await marcarCotizacionPorAprobarFinanciera(id, abonoNum, metodoPago, observaciones, urls)
      setEstadoLocal('Por Aprobar Financiera')
      setPasoAbono('confirmacion')
    }
    catch (e: any) { setError(e.message) }
    finally { setLoading(false) }
  }

  /** El área financiera confirma el pago → "Aprobada" */
  async function handleAprobarFinanciera() {
    setLoading(true); setError('')
    try {
      await aprobarCotizacionPorFinanciera(id)
      setEstadoLocal('Aprobada')
      router.push(`/ventas/pedidos/nuevo?cotizacion_id=${id}`)
    }
    catch (e: any) { setError(e.message) }
    finally { setLoading(false) }
  }

  /** Desde estado "Aprobada Pendiente Anticipo" — el comercial indica que ya abonó */
  function abrirFormularioAbono() {
    setError('')
    setPasoAbono('formulario')
    setAbonoInput('')
    setMetodoPago('')
    setObservaciones('')
    setComprobantes([])
    setModalAprobacion(true)
  }

  async function handleNuevaVersion(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true); setError('')
    try {
      const nuevaId = await crearNuevaVersionCotizacion(id, motivo)
      setEstadoLocal('Ajustada')
      router.push(`/ventas/cotizaciones/${nuevaId}`)
    } catch (e: any) {
      setError(e.message)
      setLoading(false)
    }
  }

  async function handleRechazada(e: React.FormEvent) {
    e.preventDefault()
    if (!motivoRechazo) { setError('Selecciona la causa de rechazo'); return }
    setLoading(true); setError('')
    try {
      await marcarCotizacionRechazada(id, motivoRechazo, obsRechazo)
      setEstadoLocal('Rechazada')
      setModalRechazo(false)
      router.refresh()
    } catch (e: any) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }

  const numeroBase = numeroCotizacion.replace(/-V\d+$/, '')

  return (
    <>
      <div className="flex items-center gap-2 flex-wrap">

        {/* ── BORRADOR: único paso es marcar como Enviada ── */}
        {estadoLocal === 'Borrador' && (
          <button onClick={handleEnviada} disabled={loading}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white font-semibold text-sm rounded-lg transition-colors disabled:opacity-50">
            📤 {loading ? 'Procesando…' : 'Marcar como Enviada'}
          </button>
        )}

        {/* ── ENVIADA ── */}
        {estadoLocal === 'Enviada' && (
          <>
            {otrasPropuestasSinElegir ? (
              /* Hay otras propuestas activas → mostrar SOLO el botón de elección */
              <button
                onClick={async () => {
                  setLoadingElegir(true)
                  setError('')
                  try {
                    await marcarPropuestaElegida(id)
                    setModalElegir(true)
                  } catch (e: any) {
                    setError(e.message ?? 'Error al marcar propuesta')
                  } finally {
                    setLoadingElegir(false)
                  }
                }}
                disabled={loadingElegir}
                className="flex items-center gap-2 px-4 py-2 bg-teal-600 hover:bg-teal-500 text-white font-semibold text-sm rounded-lg transition-colors disabled:opacity-50">
                ⭐ {loadingElegir ? 'Procesando…' : 'Cliente eligió esta propuesta'}
              </button>
            ) : (
              /* Sin otras propuestas activas → flujo normal */
              <>
                <button onClick={abrirModalAprobacion} disabled={loading}
                  className="flex items-center gap-2 px-4 py-2 bg-green-600 hover:bg-green-500 text-white font-semibold text-sm rounded-lg transition-colors disabled:opacity-50">
                  ✅ {loading ? 'Procesando…' : 'Aprobar cotización'}
                </button>
                <button
                  onClick={() => { setMotivoRechazo(''); setObsRechazo(''); setError(''); setModalRechazo(true) }}
                  disabled={loading}
                  className="flex items-center gap-2 px-4 py-2 bg-red-600 hover:bg-red-500 text-white font-semibold text-sm rounded-lg transition-colors disabled:opacity-50">
                  ✕ Rechazada
                </button>
                <button onClick={() => { setMotivo(''); setError(''); setModal(true) }} disabled={loading}
                  className="flex items-center gap-2 px-4 py-2 bg-amber-500 hover:bg-amber-400 text-black font-semibold text-sm rounded-lg transition-colors disabled:opacity-50">
                  🔄 Cliente pide cambios → V{version + 1}
                </button>
              </>
            )}
          </>
        )}

        {/* ── NO ELEGIDA: informativo ── */}
        {estadoLocal === 'No Elegida' && (
          <div className="flex items-center gap-2 px-3 py-2 bg-zinc-800/60 border border-zinc-700 rounded-lg text-xs text-zinc-500">
            ✗ Propuesta no elegida por el cliente
          </div>
        )}

        {/* ── APROBADA PENDIENTE PAGO: botón para registrar abono ── */}
        {estadoLocal === 'Aprobada Pendiente Anticipo' && (
          <button onClick={abrirFormularioAbono} disabled={loading}
            className="flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm rounded-lg transition-colors disabled:opacity-50 animate-pulse">
            💰 {loading ? 'Procesando…' : 'Cliente ya abonó → Aprobar cotización'}
          </button>
        )}

        {/* ── EN AJUSTE: esta versión es la nueva que se está ajustando ── */}
        {estadoLocal === 'En Ajuste' && (
          <button onClick={handleEnviada} disabled={loading}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white font-semibold text-sm rounded-lg transition-colors disabled:opacity-50">
            📤 {loading ? 'Procesando…' : 'Enviar ajuste'}
          </button>
        )}

        {/* ── AJUSTADA: informativo ── */}
        {estadoLocal === 'Ajustada' && (
          <div className="flex items-center gap-2 px-3 py-2 bg-orange-500/10 border border-orange-500/30 rounded-lg text-xs text-orange-400">
            ✎ Versión ajustada — existe una versión más reciente en ajuste
          </div>
        )}

        {/* ── AJUSTADA (incluye legacy "En revisión"): informativo ── */}
        {(estadoLocal === 'Ajustada' || estadoLocal === 'En revisión') && (
          <div className="flex items-center gap-2 px-3 py-2 bg-orange-500/10 border border-orange-500/30 rounded-lg text-xs text-orange-400">
            ✎ Versión ajustada — existe una versión más reciente en ajuste
          </div>
        )}

        {/* ── POR APROBAR FINANCIERA ── */}
        {estadoLocal === 'Por Aprobar Financiera' && (
          <div className="flex items-center gap-2 px-3 py-2 bg-violet-500/10 border border-violet-500/30 rounded-lg text-xs text-violet-300 font-semibold">
            🏦 Pendiente confirmación financiera
          </div>
        )}

        {/* ── APROBADA: link a crear FSM si no existe, o badge si ya existe ── */}
        {estadoLocal === 'Aprobada' && (
          fsmAsociadoId
            ? (
              <div className="flex items-center gap-2 px-3 py-2 bg-green-500/10 border border-green-500/30 rounded-lg text-xs text-green-400">
                ✅ Cotización aprobada — Pedido FSM ya generado
              </div>
            ) : (
              <Link
                href={`/ventas/pedidos/nuevo?cotizacion_id=${id}`}
                className="flex items-center gap-2 px-3 py-2 bg-green-600 hover:bg-green-500 border border-green-500 rounded-lg text-xs text-white font-semibold transition-colors">
                ✅ Cotización aprobada — Generar Pedido FSM →
              </Link>
            )
        )}

        {/* ── RECHAZADA: informativo ── */}
        {estadoLocal === 'Rechazada' && (
          <div className="flex items-center gap-2 px-3 py-2 bg-red-500/10 border border-red-500/30 rounded-lg text-xs text-red-400">
            ✕ Cotización rechazada
          </div>
        )}

        {error && (
          <p className="text-red-400 text-xs flex items-center gap-1">
            <span>⚠</span> {error}
          </p>
        )}
      </div>

      {/* ── MODAL APROBACIÓN / ABONO ──────────────────────────────────── */}
      {modalAprobacion && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-zinc-900 border border-zinc-700 rounded-2xl p-6 w-full max-w-lg space-y-5 shadow-2xl">

            {/* Header */}
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-white font-bold text-lg">Aprobar cotización</h3>
                <p className="text-zinc-500 text-xs mt-0.5 font-mono">{numeroCotizacion}</p>
              </div>
              <button onClick={() => setModalAprobacion(false)}
                className="text-zinc-500 hover:text-white text-2xl leading-none">×</button>
            </div>

            {/* ── Paso 1: Pregunta ── */}
            {pasoAbono === 'pregunta' && (
              <div className="space-y-4">
                <div className="bg-zinc-800/60 border border-zinc-700 rounded-xl p-5 text-center space-y-3">
                  <div className="text-3xl">💳</div>
                  <p className="text-white font-semibold text-base">¿El cliente realizó abono?</p>
                  <p className="text-zinc-400 text-xs">
                    Si el cliente aún no ha abonado, la cotización quedará en estado
                    <span className="text-amber-400 font-semibold"> Aprobada Pendiente Anticipo</span> hasta que se registre el abono.
                  </p>
                </div>

                {/* Resumen rápido */}
                <div className="grid grid-cols-3 gap-2">
                  <div className="bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-center">
                    <p className="text-[10px] text-zinc-500 uppercase tracking-wider font-medium">Subtotal</p>
                    <p className="text-sm font-bold text-white font-mono">{fmtCOP(subtotal)}</p>
                  </div>
                  <div className="bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-center">
                    <p className="text-[10px] text-zinc-500 uppercase tracking-wider font-medium">IVA 19%</p>
                    <p className="text-sm font-bold text-zinc-300 font-mono">{fmtCOP(iva)}</p>
                  </div>
                  <div className="bg-green-500/10 border border-green-500/40 rounded-lg px-3 py-2 text-center">
                    <p className="text-[10px] text-green-400/80 uppercase tracking-wider font-medium">Total</p>
                    <p className="text-sm font-bold text-green-400 font-mono">{fmtCOP(total)}</p>
                  </div>
                </div>

                <div className="flex gap-3 pt-1">
                  <button onClick={handleSinAbono} disabled={loading}
                    className="flex-1 py-2.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-400 font-semibold text-sm disabled:opacity-50 transition-colors">
                    {loading ? 'Procesando…' : 'No, aún no abonó'}
                  </button>
                  <button onClick={handleSiAbono} disabled={loading}
                    className="flex-1 py-2.5 rounded-lg bg-green-600 hover:bg-green-500 text-white font-semibold text-sm disabled:opacity-50 transition-colors">
                    Sí, registrar abono
                  </button>
                </div>
              </div>
            )}

            {/* ── Paso 2: Formulario de abono ── */}
            {pasoAbono === 'formulario' && (
              <div className="space-y-4">

                {/* Resumen financiero */}
                <div className="bg-zinc-800/60 border border-zinc-700 rounded-xl overflow-hidden">
                  <div className="px-4 py-2.5 bg-zinc-800 border-b border-zinc-700">
                    <p className="text-xs text-zinc-400 font-semibold uppercase tracking-wider">Resumen financiero</p>
                  </div>
                  <div className="p-4 space-y-2">
                    <div className="flex justify-between text-sm">
                      <span className="text-zinc-400">Subtotal</span>
                      <span className="text-white font-mono font-semibold">{fmtCOP(subtotal)}</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-zinc-400">IVA 19%</span>
                      <span className="text-zinc-300 font-mono">{fmtCOP(iva)}</span>
                    </div>
                    <div className="flex justify-between text-sm border-t border-zinc-700 pt-2">
                      <span className="text-green-400 font-semibold">Total con IVA</span>
                      <span className="text-green-400 font-mono font-bold">{fmtCOP(total)}</span>
                    </div>
                  </div>
                </div>

                {/* Input de abono */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs text-zinc-400 font-medium">
                      Monto del abono (COP) <span className="text-red-400">*</span>
                    </label>
                    <span className="text-xs text-zinc-500">
                      Abono mínimo 50%:{' '}
                      <span className="text-emerald-400 font-mono font-semibold">{fmtCOP(Math.ceil(total * 0.5))}</span>
                    </span>
                  </div>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500 text-sm font-mono">$</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={abonoInput}
                      onChange={e => {
                        const raw = e.target.value.replace(/[^0-9]/g, '')
                        if (raw === '') { setAbonoInput(''); return }
                        setAbonoInput(Number(raw).toLocaleString('es-CO'))
                      }}
                      placeholder="0"
                      autoFocus
                      className={`w-full bg-zinc-800 border rounded-lg pl-7 pr-3 py-2.5 text-white text-lg font-mono font-bold focus:outline-none placeholder-zinc-600 text-right transition-colors
                        ${abonoNum > 0 && abonoNum < total * 0.5
                          ? 'border-amber-500 focus:border-amber-400'
                          : 'border-zinc-700 focus:border-green-500'}`}
                    />
                  </div>
                  {abonoNum > 0 && abonoNum < total * 0.5 && (
                    <p className="mt-1.5 flex items-center gap-1.5 text-xs text-amber-400">
                      <span>⚠</span>
                      El abono está por debajo del mínimo del 50% ({fmtCOP(Math.ceil(total * 0.5))})
                    </p>
                  )}
                </div>

                {/* Método de pago */}
                <div>
                  <label className="text-xs text-zinc-400 mb-1.5 block font-medium">
                    Método de pago <span className="text-red-400">*</span>
                  </label>
                  <select
                    value={metodoPago}
                    onChange={e => setMetodoPago(e.target.value)}
                    className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-green-500 appearance-none">
                    <option value="">— Selecciona método —</option>
                    {METODOS_PAGO.map(m => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                </div>

                {/* ── Comprobante de pago ── */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs text-zinc-400 font-medium">
                      Comprobante de pago <span className="text-zinc-600">(imágenes)</span>
                    </label>
                    {comprobantes.length > 0 && (
                      <span className="text-xs text-emerald-400 font-semibold">
                        {comprobantes.length} archivo{comprobantes.length > 1 ? 's' : ''} adjunto{comprobantes.length > 1 ? 's' : ''}
                      </span>
                    )}
                  </div>

                  {/* Input oculto */}
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    onChange={e => {
                      const files = Array.from(e.target.files ?? [])
                      if (files.length > 0) {
                        setComprobantes(prev => {
                          const combined = [...prev, ...files]
                          // máximo 5 imágenes
                          return combined.slice(0, 5)
                        })
                      }
                      // reset para permitir re-seleccionar el mismo archivo
                      e.target.value = ''
                    }}
                  />

                  {/* Zona de drop / botón */}
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full border-2 border-dashed border-zinc-700 hover:border-zinc-500 rounded-xl p-4 flex flex-col items-center gap-2 transition-colors group">
                    <span className="text-2xl">📎</span>
                    <span className="text-xs text-zinc-400 group-hover:text-zinc-300 transition-colors text-center">
                      Haz clic para adjuntar comprobante<br/>
                      <span className="text-zinc-600">PNG, JPG, WEBP — máx. 5 imágenes</span>
                    </span>
                  </button>

                  {/* Miniaturas */}
                  {comprobantes.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {comprobantes.map((file, idx) => {
                        const url = URL.createObjectURL(file)
                        return (
                          <div key={idx} className="relative group">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={url}
                              alt={file.name}
                              className="w-16 h-16 object-cover rounded-lg border border-zinc-700"
                            />
                            <button
                              type="button"
                              onClick={() => setComprobantes(prev => prev.filter((_, i) => i !== idx))}
                              className="absolute -top-1.5 -right-1.5 w-5 h-5 bg-red-600 hover:bg-red-500 rounded-full text-white text-[10px] font-bold flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                              ✕
                            </button>
                            <p className="text-[9px] text-zinc-500 truncate max-w-[64px] mt-0.5">{file.name}</p>
                          </div>
                        )
                      })}
                      {comprobantes.length < 5 && (
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="w-16 h-16 rounded-lg border-2 border-dashed border-zinc-700 hover:border-zinc-500 flex items-center justify-center text-zinc-500 hover:text-zinc-400 text-xl transition-colors">
                          +
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Observaciones */}
                <div>
                  <label className="text-xs text-zinc-400 mb-1.5 block font-medium">
                    Observaciones <span className="text-zinc-600">(opcional)</span>
                  </label>
                  <textarea
                    value={observaciones}
                    onChange={e => setObservaciones(e.target.value)}
                    rows={2}
                    placeholder="Ej: Ref. transferencia 123456, número de recibo, etc."
                    className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white placeholder-zinc-600 focus:outline-none focus:border-green-500 resize-none"
                  />
                </div>

                {/* Cálculos derivados — solo si hay abono */}
                {abonoNum > 0 && (
                  <div className="bg-zinc-800/60 border border-zinc-700 rounded-xl overflow-hidden">
                    <div className="px-4 py-2.5 bg-zinc-800 border-b border-zinc-700">
                      <p className="text-xs text-zinc-400 font-semibold uppercase tracking-wider">Resultado del abono</p>
                    </div>
                    <div className="p-4 space-y-2">
                      <div className="flex justify-between text-sm">
                        <span className="text-zinc-400">Abono recibido</span>
                        <span className="text-emerald-400 font-mono font-bold">{fmtCOP(abonoNum)}</span>
                      </div>
                      <div className="flex justify-between text-sm">
                        <span className="text-zinc-400">Saldo pendiente con IVA</span>
                        <span className="text-amber-400 font-mono font-semibold">{fmtCOP(saldoConIva)}</span>
                      </div>
                      <div className="flex justify-between text-sm">
                        <span className="text-zinc-400">Saldo pendiente sin IVA</span>
                        <span className="text-zinc-300 font-mono">{fmtCOP(saldoSinIva)}</span>
                      </div>
                      <div className="flex justify-between text-sm border-t border-zinc-700 pt-2">
                        <span className="text-zinc-400">% Abono / Total con IVA</span>
                        <span className={`font-mono font-bold ${porcentajeAbono >= 50 ? 'text-green-400' : 'text-amber-400'}`}>
                          {porcentajeAbono.toFixed(1)}%
                        </span>
                      </div>
                      {/* Barra visual del porcentaje */}
                      <div className="h-2 rounded-full bg-zinc-700 overflow-hidden mt-1">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${porcentajeAbono >= 50 ? 'bg-green-500' : 'bg-amber-500'}`}
                          style={{ width: `${Math.min(porcentajeAbono, 100)}%` }}
                        />
                      </div>
                    </div>
                  </div>
                )}

                {error && <p className="text-red-400 text-sm">⚠ {error}</p>}

                <div className="flex gap-2 pt-1">
                  <button onClick={handleConfirmarAbono} disabled={loading || abonoNum <= 0}
                    className="flex-1 py-2.5 rounded-lg bg-green-600 hover:bg-green-500 text-white font-semibold text-sm disabled:opacity-50 transition-colors">
                    {loading ? 'Enviando…' : '✅ Aprobar cotización con abono'}
                  </button>
                  <button type="button" onClick={() => {
                    if (estadoLocal === 'Aprobada Pendiente Anticipo') {
                      setModalAprobacion(false)
                    } else {
                      setPasoAbono('pregunta')
                    }
                  }}
                    className="px-4 py-2.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-sm transition-colors">
                    {estadoLocal === 'Aprobada Pendiente Anticipo' ? 'Cancelar' : 'Volver'}
                  </button>
                </div>
              </div>
            )}

            {/* ── Paso 3: Confirmación financiera ── */}
            {pasoAbono === 'confirmacion' && (
              <div className="space-y-5 text-center">
                <div className="flex flex-col items-center gap-3 py-4">
                  <div className="w-16 h-16 rounded-full bg-violet-500/15 border border-violet-500/30 flex items-center justify-center text-3xl">
                    🏦
                  </div>
                  <div>
                    <h4 className="text-white font-bold text-base">Abono registrado</h4>
                    <p className="text-violet-300 font-semibold text-sm mt-1">
                      El Área Financiera confirmará Pago para Aprobación de Cotización
                    </p>
                  </div>
                </div>

                <div className="bg-violet-500/10 border border-violet-500/25 rounded-xl px-4 py-4 text-left space-y-2">
                  <p className="text-xs text-zinc-400 leading-relaxed">
                    La cotización quedó en estado{' '}
                    <span className="text-violet-300 font-semibold">Por Aprobar Financiera</span>.
                    El equipo financiero revisará el comprobante y, una vez confirmado el pago,
                    aprobará la cotización para continuar con el proceso.
                  </p>
                  <div className="flex items-center gap-2 pt-1">
                    <div className="w-2 h-2 rounded-full bg-violet-400 animate-pulse" />
                    <p className="text-xs text-zinc-500">Abono: <span className="text-white font-mono font-semibold">{fmtCOP(abonoNum)}</span></p>
                    <span className="text-zinc-700">·</span>
                    <p className="text-xs text-zinc-500">{metodoPago}</p>
                    {comprobantes.length > 0 && (
                      <>
                        <span className="text-zinc-700">·</span>
                        <p className="text-xs text-emerald-400">📎 {comprobantes.length} comprobante{comprobantes.length > 1 ? 's' : ''}</p>
                      </>
                    )}
                  </div>
                </div>

                <button
                  onClick={() => { setModalAprobacion(false); router.refresh() }}
                  className="w-full py-2.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 font-semibold text-sm transition-colors">
                  Cerrar
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── MODAL: ¿Modificar o Aprobar propuesta elegida? ───────────── */}
      {modalElegir && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="bg-zinc-900 border border-zinc-700 rounded-2xl w-full max-w-md shadow-2xl p-8 text-center">
            <div className="text-4xl mb-4">⭐</div>
            <h3 className="text-white font-bold text-xl mb-2">Propuesta elegida</h3>
            <p className="text-zinc-400 text-sm mb-6 leading-relaxed">
              Las otras propuestas han sido <span className="text-red-400 font-semibold">rechazadas</span>.<br/>
              ¿Qué deseas hacer con esta propuesta?
            </p>
            <div className="flex flex-col gap-3">
              <button
                onClick={() => {
                  setModalElegir(false)
                  abrirModalAprobacion()
                }}
                className="w-full px-5 py-3 rounded-xl bg-green-600 hover:bg-green-500 text-white font-bold text-sm transition-colors">
                ✅ Aprobar propuesta
              </button>
              <button
                onClick={() => { setModalElegir(false); setModalModificar(true) }}
                className="w-full px-5 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-bold text-sm transition-colors">
                ✎ Necesito modificarla primero
              </button>
            </div>
            {error && <p className="mt-3 text-red-400 text-sm">⚠ {error}</p>}
          </div>
        </div>
      )}

      {/* ── MODAL: Confirmar modificación post-elección ───────────────── */}
      {modalModificar && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="bg-zinc-900 border border-zinc-700 rounded-2xl w-full max-w-md shadow-2xl p-8 text-center">
            <div className="text-4xl mb-4">✎</div>
            <h3 className="text-white font-bold text-xl mb-2">Modificar propuesta</h3>
            <p className="text-zinc-400 text-sm mb-6 leading-relaxed">
              Se creará una nueva versión de esta propuesta para aplicar los ajustes.
            </p>
            <div className="flex flex-col gap-3">
              <button
                disabled={loadingVersion}
                onClick={async () => {
                  setLoadingVersion(true)
                  setError('')
                  try {
                    const newId = await crearNuevaVersionCotizacion(id, 'Ajuste post-elección de propuesta')
                    setModalModificar(false)
                    router.push(`/ventas/cotizaciones/${newId}`)
                  } catch (e: any) {
                    setError(e.message ?? 'Error al crear versión')
                    setLoadingVersion(false)
                  }
                }}
                className="w-full px-5 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-bold text-sm transition-colors disabled:opacity-50">
                {loadingVersion ? 'Creando versión…' : 'Sí, crear nueva versión'}
              </button>
              <button
                onClick={() => { setModalModificar(false); setModalElegir(true) }}
                className="w-full px-5 py-3 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 font-medium text-sm transition-colors border border-zinc-700">
                Volver
              </button>
            </div>
            {error && <p className="mt-3 text-red-400 text-sm">⚠ {error}</p>}
          </div>
        </div>
      )}

      {/* ── MODAL NUEVA VERSIÓN ─────────────────────────────────────── */}
      {modal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-zinc-900 border border-zinc-700 rounded-2xl p-6 w-full max-w-md space-y-4 shadow-2xl">

            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-white font-bold text-lg">Nueva versión</h3>
                <p className="text-zinc-500 text-xs mt-0.5">
                  Se creará{' '}
                  <span className="text-amber-400 font-mono font-semibold">
                    {numeroBase}-V{version + 1}
                  </span>
                </p>
              </div>
              <button onClick={() => setModal(false)}
                className="text-zinc-500 hover:text-white text-2xl leading-none">×</button>
            </div>

            <div className="bg-zinc-800/60 border border-zinc-700 rounded-lg px-4 py-3 text-xs space-y-1.5 text-zinc-400">
              <p>
                <span className="text-zinc-300 font-semibold">Versión actual</span>{' '}
                <span className="font-mono text-yellow-400">{numeroCotizacion}</span>{' '}
                pasará a estado <span className="text-orange-400">Ajustada</span>.
              </p>
              <p>
                La nueva versión <span className="font-mono text-amber-400">{numeroBase}-V{version + 1}</span>{' '}
                quedará en <span className="text-amber-400">En Ajuste</span> lista para editar.
              </p>
            </div>

            <form onSubmit={handleNuevaVersion} className="space-y-4">
              <div>
                <label className="text-xs text-zinc-400 mb-1 block">
                  Motivo de la revisión{' '}
                  <span className="text-zinc-600">(opcional pero recomendado)</span>
                </label>
                <textarea
                  value={motivo}
                  onChange={e => setMotivo(e.target.value)}
                  rows={3}
                  placeholder="Ej: Cliente solicitó agregar lámpara para sala y ajustar precio de línea 2…"
                  className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white placeholder-zinc-600 focus:outline-none focus:border-amber-500 resize-none"
                />
              </div>

              {error && <p className="text-red-400 text-sm">⚠ {error}</p>}

              <div className="flex gap-2 pt-1">
                <button type="submit" disabled={loading}
                  className="flex-1 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-semibold text-sm disabled:opacity-50 transition-colors">
                  {loading ? 'Creando versión…' : `Crear V${version + 1}`}
                </button>
                <button type="button" onClick={() => setModal(false)}
                  className="px-4 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-sm transition-colors">
                  Cancelar
                </button>
              </div>
            </form>

          </div>
        </div>
      )}

      {/* ── MODAL RECHAZO ───────────────────────────────────────────── */}
      {modalRechazo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-zinc-900 border border-zinc-700 rounded-2xl p-6 w-full max-w-md space-y-4 shadow-2xl">

            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-white font-bold text-lg">Rechazar cotización</h3>
                <p className="text-zinc-500 text-xs mt-0.5 font-mono">{numeroCotizacion}</p>
              </div>
              <button onClick={() => setModalRechazo(false)}
                className="text-zinc-500 hover:text-white text-2xl leading-none">×</button>
            </div>

            <div className="bg-red-500/10 border border-red-500/20 rounded-lg px-4 py-3 text-xs text-red-400">
              Esta acción marcará la cotización como <span className="font-semibold">Rechazada</span> y quedará registrada para trazabilidad. No se puede deshacer desde aquí.
            </div>

            <form onSubmit={handleRechazada} className="space-y-4">
              <div>
                <label className="text-xs text-zinc-400 mb-1 block">
                  Rechazada por <span className="text-red-400">*</span>
                </label>
                <select
                  value={motivoRechazo}
                  onChange={e => setMotivoRechazo(e.target.value)}
                  required
                  className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-red-500 appearance-none">
                  <option value="">— Selecciona la causa —</option>
                  {CAUSAS_RECHAZO.map(c => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs text-zinc-400 mb-1 block">
                  Observaciones{' '}
                  <span className="text-zinc-600">(opcional)</span>
                </label>
                <textarea
                  value={obsRechazo}
                  onChange={e => setObsRechazo(e.target.value)}
                  rows={3}
                  placeholder="Detalle adicional sobre el rechazo, feedback del cliente, etc."
                  className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white placeholder-zinc-600 focus:outline-none focus:border-red-500 resize-none"
                />
              </div>

              {error && <p className="text-red-400 text-sm">⚠ {error}</p>}

              <div className="flex gap-2 pt-1">
                <button type="submit" disabled={loading}
                  className="flex-1 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white font-semibold text-sm disabled:opacity-50 transition-colors">
                  {loading ? 'Guardando…' : 'Confirmar rechazo'}
                </button>
                <button type="button" onClick={() => setModalRechazo(false)}
                  className="px-4 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-sm transition-colors">
                  Cancelar
                </button>
              </div>
            </form>

          </div>
        </div>
      )}
    </>
  )
}
