'use client'
import { useState, useTransition } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { aprobarCotizacionPorFinanciera, rechazarCotizacionPorFinanciera } from '@/app/actions'

// ── Tipos ──────────────────────────────────────────────────────────────────────
export type CotizacionFinanciera = {
  id:                 string
  numero_cotizacion:  string
  tipo_cotizacion:    string | null
  nombre_proyecto:    string | null
  cliente_nombre:     string
  comercial_solicita: string | null
  subtotal:           number
  abono:              number
  fecha_abono:        string | null
  comprobante_urls:   string[] | null
}

type Props = {
  cotizaciones: CotizacionFinanciera[]
}

const fmtCOP = (v: number) =>
  new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(v)

function fmtFecha(iso: string | null) {
  if (!iso) return '—'
  return new Date(iso).toLocaleString('es-CO', {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  })
}

const TIPO_BADGE: Record<string, { label: string; cls: string }> = {
  Productos:    { label: 'Prod.',   cls: 'bg-zinc-700 text-zinc-300 border-zinc-600' },
  Instalacion:  { label: 'Instal.', cls: 'bg-blue-500/20 text-blue-400 border-blue-500/30' },
  Reparaciones: { label: 'Repar.',  cls: 'bg-orange-500/20 text-orange-400 border-orange-500/30' },
}

// ── Modal de rechazo ───────────────────────────────────────────────────────────
const MOTIVOS_RECHAZO = [
  'Comprobante ilegible',
  'Comprobante no corresponde al monto',
  'Comprobante de entidad diferente',
  'Transacción no encontrada',
  'Datos del remitente no coinciden',
  'Fecha del comprobante no corresponde',
  'Comprobante ya utilizado',
  'Otro',
]

function ModalRechazo({
  cot,
  onClose,
  onConfirm,
  loading,
}: {
  cot: CotizacionFinanciera
  onClose: () => void
  onConfirm: (motivo: string) => void
  loading: boolean
}) {
  const [motivo, setMotivo] = useState('')
  const [otro,   setOtro]   = useState('')

  const motivoFinal = motivo === 'Otro' ? (otro.trim() || 'Sin motivo') : motivo

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="bg-zinc-900 border border-zinc-700 rounded-2xl p-6 w-full max-w-md space-y-5 shadow-2xl">

        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-white font-bold text-base">Rechazar comprobante</h3>
            <p className="text-zinc-500 text-xs mt-0.5 font-mono">{cot.numero_cotizacion}</p>
          </div>
          <button onClick={onClose} className="text-zinc-500 hover:text-white text-2xl leading-none">×</button>
        </div>

        <div className="bg-red-500/10 border border-red-500/20 rounded-xl p-3 text-xs text-red-300 leading-relaxed">
          La cotización volverá a estado <span className="font-semibold">Enviada</span> y el comercial deberá cargar un nuevo comprobante.
        </div>

        <div className="space-y-3">
          <label className="text-xs text-zinc-400 font-medium block">
            Motivo del rechazo <span className="text-red-400">*</span>
          </label>
          <div className="grid grid-cols-1 gap-1.5">
            {MOTIVOS_RECHAZO.map(m => (
              <button
                key={m}
                type="button"
                onClick={() => setMotivo(m)}
                className={`text-left px-3 py-2 rounded-lg text-xs font-medium transition-colors border ${
                  motivo === m
                    ? 'bg-red-500/15 border-red-500/40 text-red-300'
                    : 'bg-zinc-800 border-zinc-700 text-zinc-400 hover:border-zinc-600 hover:text-zinc-300'
                }`}>
                {m}
              </button>
            ))}
          </div>
          {motivo === 'Otro' && (
            <input
              type="text"
              value={otro}
              onChange={e => setOtro(e.target.value)}
              placeholder="Describe el motivo…"
              className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white placeholder-zinc-600 focus:outline-none focus:border-red-500"
            />
          )}
        </div>

        <div className="flex gap-2 pt-1">
          <button
            onClick={() => onConfirm(motivoFinal)}
            disabled={!motivo || loading}
            className="flex-1 py-2.5 rounded-lg bg-red-600 hover:bg-red-500 text-white font-semibold text-sm disabled:opacity-50 transition-colors">
            {loading ? 'Rechazando…' : '✕ Confirmar rechazo'}
          </button>
          <button onClick={onClose}
            className="px-4 py-2.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-sm transition-colors">
            Cancelar
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Modal visor de imágenes ────────────────────────────────────────────────────
function VisorImagenes({ urls, onClose }: { urls: string[]; onClose: () => void }) {
  const [idx, setIdx] = useState(0)
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/90 backdrop-blur-sm p-4">
      <div className="relative flex flex-col items-center gap-4 max-w-3xl w-full">
        <button onClick={onClose}
          className="absolute -top-2 -right-2 w-8 h-8 bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 rounded-full text-zinc-300 font-bold text-sm flex items-center justify-center">
          ✕
        </button>

        {/* Imagen principal */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={urls[idx]}
          alt={`Comprobante ${idx + 1}`}
          className="max-h-[70vh] max-w-full object-contain rounded-xl border border-zinc-700 shadow-2xl"
        />

        {/* Miniaturas */}
        {urls.length > 1 && (
          <div className="flex gap-2">
            {urls.map((u, i) => (
              <button key={i} onClick={() => setIdx(i)}
                className={`w-14 h-14 rounded-lg overflow-hidden border-2 transition-colors ${i === idx ? 'border-violet-500' : 'border-zinc-700 hover:border-zinc-500'}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={u} alt="" className="w-full h-full object-cover" />
              </button>
            ))}
          </div>
        )}

        {/* Link descarga */}
        <a href={urls[idx]} target="_blank" rel="noopener noreferrer"
          className="text-xs text-violet-400 hover:text-violet-300 underline underline-offset-2 transition-colors">
          Abrir imagen en nueva pestaña ↗
        </a>
      </div>
    </div>
  )
}

// ── Fila individual ────────────────────────────────────────────────────────────
function FilaCotizacion({ cot }: { cot: CotizacionFinanciera }) {
  const router                         = useRouter()
  const [isPending, startTransition]   = useTransition()
  const [modalRechazo, setModalRechazo] = useState(false)
  const [visorUrls,   setVisorUrls]    = useState<string[] | null>(null)
  const [error,       setError]        = useState('')
  const [accionando,  setAccionando]   = useState<'aprobar' | 'rechazar' | null>(null)

  const tipo      = cot.tipo_cotizacion ?? 'Productos'
  const tipoBadge = TIPO_BADGE[tipo] ?? TIPO_BADGE.Productos
  const urls      = cot.comprobante_urls ?? []

  async function handleAprobar() {
    setError('')
    setAccionando('aprobar')
    startTransition(async () => {
      try {
        await aprobarCotizacionPorFinanciera(cot.id)
        router.refresh()
      } catch (e: any) {
        setError(e.message ?? 'Error al aprobar')
      } finally {
        setAccionando(null)
      }
    })
  }

  async function handleRechazar(motivo: string) {
    setError('')
    setAccionando('rechazar')
    startTransition(async () => {
      try {
        await rechazarCotizacionPorFinanciera(cot.id, motivo)
        setModalRechazo(false)
        router.refresh()
      } catch (e: any) {
        setError(e.message ?? 'Error al rechazar')
      } finally {
        setAccionando(null)
      }
    })
  }

  return (
    <>
      <tr className="border-b border-zinc-800/60 hover:bg-zinc-900/40 transition-colors group">

        {/* CÓDIGO */}
        <td className="px-4 py-3 whitespace-nowrap">
          <Link
            href={`/ventas/cotizaciones/${cot.id}`}
            className="font-mono font-bold text-amber-400 hover:text-amber-300 hover:underline underline-offset-2 text-sm transition-colors">
            {cot.numero_cotizacion}
          </Link>
        </td>

        {/* TIPO */}
        <td className="px-4 py-3">
          <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold whitespace-nowrap ${tipoBadge.cls}`}>
            {tipoBadge.label}
          </span>
        </td>

        {/* CLIENTE */}
        <td className="px-4 py-3 max-w-[180px]">
          <p className="text-zinc-200 text-sm font-medium truncate" title={cot.cliente_nombre}>
            {cot.cliente_nombre}
          </p>
        </td>

        {/* PROYECTO */}
        <td className="px-4 py-3 max-w-[200px]">
          <p className="text-zinc-400 text-xs truncate" title={cot.nombre_proyecto ?? ''}>
            {cot.nombre_proyecto ?? '—'}
          </p>
        </td>

        {/* COMERCIAL */}
        <td className="px-4 py-3">
          <p className="text-zinc-400 text-xs whitespace-nowrap">{cot.comercial_solicita ?? '—'}</p>
        </td>

        {/* SUBTOTAL */}
        <td className="px-4 py-3 text-right">
          <p className="text-white font-mono text-sm font-semibold">{fmtCOP(cot.subtotal)}</p>
        </td>

        {/* ABONO */}
        <td className="px-4 py-3 text-right">
          <p className="text-emerald-400 font-mono text-sm font-bold">{fmtCOP(cot.abono)}</p>
          {cot.subtotal > 0 && (
            <p className="text-[10px] text-zinc-500 text-right mt-0.5">
              {((cot.abono / (cot.subtotal * 1.19)) * 100).toFixed(0)}% del total
            </p>
          )}
        </td>

        {/* FECHA CARGUE ABONO */}
        <td className="px-4 py-3 whitespace-nowrap">
          <p className="text-zinc-400 text-xs">{fmtFecha(cot.fecha_abono)}</p>
        </td>

        {/* LINK IMAGEN */}
        <td className="px-4 py-3 text-center">
          {urls.length > 0 ? (
            <button
              onClick={() => setVisorUrls(urls)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-violet-500/15 hover:bg-violet-500/25 border border-violet-500/30 text-violet-300 text-xs font-semibold transition-colors">
              🖼 {urls.length > 1 ? `${urls.length} imgs` : 'Ver'}
            </button>
          ) : (
            <span className="text-zinc-600 text-xs">Sin imagen</span>
          )}
        </td>

        {/* ACEPTAR / RECHAZAR */}
        <td className="px-4 py-3">
          {error && (
            <p className="text-red-400 text-[10px] mb-1">⚠ {error}</p>
          )}
          <div className="flex items-center gap-2">
            <button
              onClick={handleAprobar}
              disabled={isPending}
              title="Confirmar pago y aprobar cotización"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-green-600 hover:bg-green-500 text-white text-xs font-semibold transition-colors disabled:opacity-50 whitespace-nowrap">
              {accionando === 'aprobar' ? '…' : '✅ Aceptar'}
            </button>
            <button
              onClick={() => { setError(''); setModalRechazo(true) }}
              disabled={isPending}
              title="Rechazar comprobante"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600/80 hover:bg-red-600 text-white text-xs font-semibold transition-colors disabled:opacity-50 whitespace-nowrap">
              {accionando === 'rechazar' ? '…' : '✕ Rechazar'}
            </button>
          </div>
        </td>
      </tr>

      {/* Modal rechazo — portal para evitar anidamiento inválido dentro de tbody */}
      {modalRechazo && createPortal(
        <ModalRechazo
          cot={cot}
          onClose={() => setModalRechazo(false)}
          onConfirm={handleRechazar}
          loading={isPending && accionando === 'rechazar'}
        />,
        document.body
      )}

      {/* Visor de imágenes — portal */}
      {visorUrls && createPortal(
        <VisorImagenes urls={visorUrls} onClose={() => setVisorUrls(null)} />,
        document.body
      )}
    </>
  )
}

// ── Componente principal ───────────────────────────────────────────────────────
export default function AprobacionFinancieraTabla({ cotizaciones }: Props) {
  return (
    <div className="space-y-6">

      {/* Header */}
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-xl font-bold text-white">Cotiz. por Aprobar Financiera</h1>
          <p className="text-zinc-500 text-sm mt-0.5">
            Cotizaciones con abono registrado pendientes de confirmación de pago
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 px-4 py-2 bg-violet-500/10 border border-violet-500/25 rounded-xl">
            <div className="w-2 h-2 rounded-full bg-violet-400 animate-pulse" />
            <span className="text-violet-300 font-semibold text-sm">{cotizaciones.length}</span>
            <span className="text-zinc-500 text-xs">pendiente{cotizaciones.length !== 1 ? 's' : ''}</span>
          </div>
        </div>
      </div>

      {/* Tabla */}
      {cotizaciones.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <div className="text-5xl mb-4">🏦</div>
          <p className="text-zinc-400 font-semibold text-base">Sin cotizaciones pendientes</p>
          <p className="text-zinc-600 text-sm mt-1">
            No hay abonos esperando confirmación financiera en este momento.
          </p>
        </div>
      ) : (
        <div className="rounded-xl border border-zinc-800 overflow-x-auto bg-zinc-950/50">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-zinc-800 bg-zinc-900/80">
                <th className="px-4 py-3 text-[11px] text-zinc-500 font-semibold uppercase tracking-wider whitespace-nowrap">Código</th>
                <th className="px-4 py-3 text-[11px] text-zinc-500 font-semibold uppercase tracking-wider whitespace-nowrap">Tipo Cotiz.</th>
                <th className="px-4 py-3 text-[11px] text-zinc-500 font-semibold uppercase tracking-wider whitespace-nowrap">Cliente</th>
                <th className="px-4 py-3 text-[11px] text-zinc-500 font-semibold uppercase tracking-wider whitespace-nowrap">Proyecto</th>
                <th className="px-4 py-3 text-[11px] text-zinc-500 font-semibold uppercase tracking-wider whitespace-nowrap">Comercial</th>
                <th className="px-4 py-3 text-[11px] text-zinc-500 font-semibold uppercase tracking-wider whitespace-nowrap text-right">Subtotal</th>
                <th className="px-4 py-3 text-[11px] text-zinc-500 font-semibold uppercase tracking-wider whitespace-nowrap text-right">Abono</th>
                <th className="px-4 py-3 text-[11px] text-zinc-500 font-semibold uppercase tracking-wider whitespace-nowrap">Fecha Cargue Abono</th>
                <th className="px-4 py-3 text-[11px] text-zinc-500 font-semibold uppercase tracking-wider whitespace-nowrap text-center">Comprobante</th>
                <th className="px-4 py-3 text-[11px] text-zinc-500 font-semibold uppercase tracking-wider whitespace-nowrap">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/40">
              {cotizaciones.map(cot => (
                <FilaCotizacion key={cot.id} cot={cot} />
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Nota informativa */}
      <div className="flex items-start gap-3 px-4 py-3 bg-zinc-900/60 border border-zinc-800 rounded-xl text-xs text-zinc-500">
        <span className="text-base shrink-0">ℹ️</span>
        <span>
          <span className="font-semibold text-zinc-400">Aceptar</span> confirma el pago y aprueba la cotización para continuar al pedido FSM.{' '}
          <span className="font-semibold text-zinc-400">Rechazar</span> devuelve la cotización a estado <span className="text-zinc-300">Enviada</span> para que el comercial cargue un comprobante correcto.
        </span>
      </div>
    </div>
  )
}
