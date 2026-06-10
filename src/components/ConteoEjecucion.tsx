'use client'
import { useState, useTransition, useRef } from 'react'
import { useRouter } from 'next/navigation'
import type { ConteoLinea } from '@/app/inventario/conteos/[id]/page'
import {
  iniciarConteo,
  registrarCantidadContada,
  reconciliarConteo,
  cancelarConteo,
} from '@/app/actions'

const fmtNum = (n: number) => n.toLocaleString('es-CO', { maximumFractionDigits: 2 })

function DiferenciaBadge({ diff }: { diff: number | null }) {
  if (diff === null) return <span className="text-zinc-600">—</span>
  if (diff === 0)    return <span className="text-green-400 font-semibold">±0</span>
  if (diff > 0)      return <span className="text-blue-400 font-semibold">+{fmtNum(diff)}</span>
  return <span className="text-red-400 font-semibold">{fmtNum(diff)}</span>
}

/* ─── Fila de captura (hito 5.13) ────────────────────────────── */
function LineaConteo({
  linea,
  disabled,
  onSaved,
}: {
  linea: ConteoLinea
  disabled: boolean
  onSaved: () => void
}) {
  const [valor, setValor]     = useState(linea.cantidad_contada?.toString() ?? '')
  const [notas, setNotas]     = useState(linea.notas ?? '')
  const [saving, setSaving]   = useState(false)
  const [saved, setSaved]     = useState(linea.estado_linea !== 'Pendiente')
  const inputRef              = useRef<HTMLInputElement>(null)

  async function guardar() {
    const qty = parseFloat(valor)
    if (isNaN(qty) || qty < 0) {
      inputRef.current?.focus()
      return
    }
    setSaving(true)
    try {
      await registrarCantidadContada({
        detalle_id:       linea.id,
        cantidad_contada: qty,
        notas:            notas || null,
      })
      setSaved(true)
      onSaved()
    } catch (e: any) {
      alert('Error al guardar: ' + e.message)
    } finally {
      setSaving(false)
    }
  }

  const diff = valor !== '' ? parseFloat(valor) - linea.cantidad_sistema : null

  return (
    <tr className={`transition-colors ${saved ? 'bg-green-500/5' : 'hover:bg-zinc-900/40'}`}>
      <td className="px-4 py-2.5 font-mono text-amber-400 font-bold text-[11px]">{linea.referencia}</td>
      <td className="px-4 py-2.5 text-white text-xs max-w-[160px]">
        <span className="block truncate" title={linea.descripcion ?? ''}>{linea.descripcion ?? '—'}</span>
      </td>
      <td className="px-3 py-2.5 text-zinc-400 text-xs">{linea.ubicacion ?? '—'}</td>
      <td className="px-4 py-2.5 text-right font-mono text-zinc-300 tabular-nums text-xs">{fmtNum(linea.cantidad_sistema)}</td>

      {/* Columna CONTADO — input o valor guardado */}
      <td className="px-4 py-2.5">
        {saved ? (
          <span className={`font-mono font-bold text-xs tabular-nums ${
            linea.diferencia === 0 ? 'text-green-400' :
            linea.diferencia !== null ? 'text-amber-300' : 'text-white'
          }`}>
            {fmtNum(linea.cantidad_contada ?? parseFloat(valor))}
          </span>
        ) : (
          <input
            ref={inputRef}
            type="number"
            min={0}
            step="any"
            value={valor}
            onChange={e => setValor(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') guardar() }}
            disabled={disabled || saving}
            placeholder="0"
            className="w-24 px-2 py-1 bg-zinc-900 border border-zinc-700 rounded text-xs text-white font-mono text-right focus:outline-none focus:border-amber-500 disabled:opacity-50 tabular-nums"
          />
        )}
      </td>

      {/* Columna DIFERENCIA */}
      <td className="px-4 py-2.5 text-right tabular-nums text-xs">
        <DiferenciaBadge diff={saved ? linea.diferencia : diff} />
      </td>

      {/* Columna NOTAS */}
      <td className="px-3 py-2.5">
        {!saved && !disabled && (
          <input
            type="text"
            value={notas}
            onChange={e => setNotas(e.target.value)}
            placeholder="Nota…"
            className="w-24 px-2 py-1 bg-zinc-900 border border-zinc-700 rounded text-[10px] text-zinc-400 focus:outline-none focus:border-zinc-500"
          />
        )}
        {saved && linea.notas && (
          <span className="text-[10px] text-zinc-500 truncate max-w-[80px] block" title={linea.notas}>{linea.notas}</span>
        )}
      </td>

      {/* Columna ACCIÓN — Guardar o Corregir */}
      <td className="px-3 py-2.5 text-center w-24">
        {disabled ? (
          /* Solo lectura (conteo reconciliado/cancelado) */
          linea.ajuste_generado
            ? <span className="text-[9px] text-green-500 font-bold">Ajustado</span>
            : <span className="text-[10px] font-bold text-green-400">✓</span>
        ) : saved ? (
          /* Línea guardada → botón para corregir */
          <button
            onClick={() => { setSaved(false); setTimeout(() => inputRef.current?.focus(), 50) }}
            className="text-[10px] font-semibold px-2.5 py-1 bg-zinc-800 hover:bg-zinc-700 border border-zinc-600 hover:border-zinc-500 text-zinc-300 hover:text-white rounded transition-colors">
            ✎ Corregir
          </button>
        ) : (
          /* Editando → botón para guardar */
          <button
            onClick={guardar}
            disabled={saving || valor === ''}
            className="text-[10px] font-bold px-2.5 py-1 bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-black rounded transition-colors">
            {saving ? '…' : '✓ OK'}
          </button>
        )}
      </td>
    </tr>
  )
}

/* ─── Componente principal ───────────────────────────────────── */
export default function ConteoEjecucion({
  conteo,
  lineas: lineasIniciales,
}: {
  conteo: any
  lineas: ConteoLinea[]
}) {
  const router                          = useRouter()
  const [isPending, startTransition]    = useTransition()
  // lineas viene siempre del servidor (router.refresh() + key en el parent)
  const lineas                          = lineasIniciales
  const contadasCount                   = lineasIniciales.filter(l => l.estado_linea !== 'Pendiente').length
  const [error, setError]               = useState<string | null>(null)
  const [confirmCancelar, setConfirmCancelar] = useState(false)
  const [reconciliando, setReconciliando] = useState(false)
  const [soloConDiferencia, setSoloConDiferencia] = useState(false)

  const estado          = conteo.estado
  const totalLineas     = lineas.length
  const todasContadas   = contadasCount === totalLineas && totalLineas > 0
  const conDiferencia   = lineas.filter(l => l.diferencia !== null && l.diferencia !== 0 && !l.ajuste_generado)
  const lineasVisibles  = soloConDiferencia
    ? lineas.filter(l => l.diferencia !== null && l.diferencia !== 0)
    : lineas

  function onLineaSaved() {
    router.refresh()  // trae nuevas lineasIniciales del servidor → key en parent remonta
  }

  /* ── Iniciar conteo ── */
  async function handleIniciar() {
    setError(null)
    startTransition(async () => {
      try {
        await iniciarConteo(conteo.id)
        router.refresh()
      } catch (e: any) { setError(e.message) }
    })
  }

  /* ── Finalizar conteo (todas las líneas contadas) ── */
  async function handleFinalizar() {
    setError(null)
    startTransition(async () => {
      try {
        // El server action detecta que todas las líneas están contadas y cambia estado a 'Contado'
        // Esta acción es solo un refresco; el cambio de estado lo dispara registrarCantidadContada
        // en la última línea. Aquí solo forzamos el refresh.
        router.refresh()
      } catch (e: any) { setError(e.message) }
    })
  }

  /* ── Reconciliar ── */
  async function handleReconciliar() {
    if (conDiferencia.length === 0) {
      router.refresh()
      return
    }
    setReconciliando(true)
    setError(null)
    startTransition(async () => {
      try {
        await reconciliarConteo({
          conteo_id: conteo.id,
          lineas_con_diferencia: conDiferencia.map(l => ({
            detalle_id:       l.id,
            referencia:       l.referencia,
            diferencia:       l.diferencia!,
            cantidad_sistema: l.cantidad_sistema,
          })),
        })
        router.refresh()
      } catch (e: any) { setError(e.message) }
      finally { setReconciliando(false) }
    })
  }

  /* ── Cancelar ── */
  async function handleCancelar() {
    setError(null)
    startTransition(async () => {
      try {
        await cancelarConteo(conteo.id)
        router.push('/inventario/conteos')
      } catch (e: any) { setError(e.message) }
    })
  }

  /* ════════════════════════════════════════════════════════════
     Vista: PROGRAMADO
  ════════════════════════════════════════════════════════════ */
  if (estado === 'Programado') {
    return (
      <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-10 text-center space-y-5">
        <p className="text-4xl">📋</p>
        <div>
          <p className="text-white font-semibold">Conteo programado</p>
          <p className="text-zinc-400 text-sm mt-1">
            Al iniciar se generará el snapshot del inventario actual y podrás capturar las cantidades físicas.
          </p>
        </div>
        {error && <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-4 py-2">{error}</p>}
        <div className="flex items-center justify-center gap-3">
          <button onClick={handleIniciar} disabled={isPending}
            className="px-8 py-3 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-black font-bold rounded-xl transition-colors">
            {isPending ? 'Iniciando…' : '▶ Iniciar conteo'}
          </button>
          {!confirmCancelar ? (
            <button onClick={() => setConfirmCancelar(true)}
              className="px-4 py-3 text-sm text-zinc-500 hover:text-red-400 transition-colors">
              Cancelar conteo
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <span className="text-xs text-zinc-400">¿Confirmar cancelación?</span>
              <button onClick={handleCancelar} disabled={isPending}
                className="px-3 py-1.5 bg-red-500/20 border border-red-500/30 text-red-400 text-xs rounded-lg hover:bg-red-500/30 transition-colors">
                Sí, cancelar
              </button>
              <button onClick={() => setConfirmCancelar(false)} className="text-xs text-zinc-500 hover:text-zinc-300">No</button>
            </div>
          )}
        </div>
      </div>
    )
  }

  /* ════════════════════════════════════════════════════════════
     Vista: CANCELADO / RECONCILIADO
  ════════════════════════════════════════════════════════════ */
  if (estado === 'Cancelado') {
    return (
      <div className="bg-red-500/5 border border-red-500/20 rounded-2xl p-10 text-center">
        <p className="text-red-400 font-semibold">Conteo cancelado</p>
        <p className="text-zinc-500 text-sm mt-1">Este conteo fue cancelado y no puede ser retomado.</p>
      </div>
    )
  }

  if (estado === 'Reconciliado') {
    const ajustados = lineas.filter(l => l.ajuste_generado)
    return (
      <div className="space-y-4">
        <div className="bg-green-500/5 border border-green-500/20 rounded-2xl p-6">
          <div className="flex items-center gap-3 mb-4">
            <span className="text-2xl">✅</span>
            <div>
              <p className="text-green-400 font-semibold">Conteo reconciliado</p>
              <p className="text-zinc-400 text-sm">
                {ajustados.length} ajuste{ajustados.length !== 1 ? 's' : ''} generado{ajustados.length !== 1 ? 's' : ''} ·
                IRA: {lineas.filter(l => l.diferencia === 0).length} de {lineas.length} referencias sin diferencia
              </p>
            </div>
          </div>
        </div>
        <TablaLineas lineas={lineas} conteo={conteo} disabled={true} soloConDiferencia={soloConDiferencia} setSoloConDiferencia={setSoloConDiferencia} lineasVisibles={lineasVisibles} onLineaSaved={onLineaSaved} />
      </div>
    )
  }

  /* ════════════════════════════════════════════════════════════
     Vista: EN CURSO (hito 5.13) y CONTADO (hito 5.14)
  ════════════════════════════════════════════════════════════ */
  const enCurso = estado === 'En Curso'

  return (
    <div className="space-y-4">

      {/* Barra de acciones */}
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          {enCurso && todasContadas && (
            <button onClick={handleFinalizar} disabled={isPending}
              className="px-4 py-2 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-black font-bold text-sm rounded-lg transition-colors">
              {isPending ? '…' : '✓ Finalizar captura'}
            </button>
          )}
          {!enCurso && estado === 'Contado' && (
            <button onClick={handleReconciliar} disabled={isPending || reconciliando}
              className="px-5 py-2 bg-green-600 hover:bg-green-500 disabled:opacity-50 text-white font-bold text-sm rounded-lg transition-colors">
              {isPending ? 'Procesando…' : `⚖ Reconciliar (${conDiferencia.length} diferencias)`}
            </button>
          )}
        </div>
        <div className="flex items-center gap-3">
          {lineas.some(l => l.diferencia !== null && l.diferencia !== 0) && (
            <button onClick={() => setSoloConDiferencia(!soloConDiferencia)}
              className={`text-xs px-3 py-1.5 rounded-lg border transition-all ${
                soloConDiferencia ? 'bg-red-500/15 border-red-500/30 text-red-400' : 'bg-zinc-900 border-zinc-700 text-zinc-400 hover:text-white'
              }`}>
              {soloConDiferencia ? '🔴 Solo diferencias' : 'Ver diferencias'}
            </button>
          )}
          <span className="text-xs text-zinc-500">
            {contadasCount}/{totalLineas} contadas
          </span>
        </div>
      </div>

      {error && (
        <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-4 py-2">{error}</p>
      )}

      {estado === 'Contado' && conDiferencia.length === 0 && (
        <div className="bg-green-500/5 border border-green-500/20 rounded-xl px-5 py-3">
          <p className="text-green-400 text-sm">✓ Sin diferencias — todas las referencias cuentan con el stock del sistema. Puedes reconciliar directamente.</p>
        </div>
      )}

      <TablaLineas
        lineas={lineas}
        conteo={conteo}
        disabled={estado !== 'En Curso' && estado !== 'Contado'}
        soloConDiferencia={soloConDiferencia}
        setSoloConDiferencia={setSoloConDiferencia}
        lineasVisibles={lineasVisibles}
        onLineaSaved={onLineaSaved}
      />
    </div>
  )
}

/* ─── Subcomponente tabla (compartido) ───────────────────────── */
function TablaLineas({
  lineas,
  conteo,
  disabled,
  soloConDiferencia,
  setSoloConDiferencia,
  lineasVisibles,
  onLineaSaved,
}: {
  lineas: ConteoLinea[]
  conteo: any
  disabled: boolean
  soloConDiferencia: boolean
  setSoloConDiferencia: (v: boolean) => void
  lineasVisibles: ConteoLinea[]
  onLineaSaved: () => void
}) {
  return (
    <div className="bg-zinc-950 border border-zinc-800 rounded-2xl overflow-hidden">
      <div className="px-5 py-3 border-b border-zinc-800 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-white">
          Líneas del conteo
          <span className="ml-2 text-xs text-zinc-400 font-normal">{lineasVisibles.length} mostradas</span>
        </h2>
        <div className="flex items-center gap-2">
          {disabled && (
            <span className="text-[10px] text-zinc-500">Solo lectura</span>
          )}
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="text-zinc-500 uppercase tracking-wider border-b border-zinc-800 bg-zinc-900/40">
              <th className="text-left px-4 py-3">Referencia</th>
              <th className="text-left px-4 py-3">Descripción</th>
              <th className="text-left px-3 py-3">Ubicación</th>
              <th className="text-right px-4 py-3">Sistema</th>
              <th className="text-right px-4 py-3">Contado</th>
              <th className="text-right px-4 py-3">Diferencia</th>
              <th className="text-left px-3 py-3">Notas</th>
              <th className="text-center px-3 py-3 w-24">Acción</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800/50">
            {lineasVisibles.map(linea => (
              <LineaConteo
                key={linea.id}
                linea={linea}
                disabled={disabled}
                onSaved={onLineaSaved}
              />
            ))}
          </tbody>
        </table>
      </div>
      {lineasVisibles.length === 0 && (
        <div className="py-12 text-center">
          <p className="text-zinc-500 text-sm">Sin líneas para mostrar</p>
        </div>
      )}
    </div>
  )
}
