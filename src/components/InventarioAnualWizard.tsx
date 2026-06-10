'use client'
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { iniciarInventarioAnual, congelarInventario, descongelarInventario } from '@/app/actions'

type Props = {
  congelado:    boolean
  conteoActivo: any | null   // fila de conteos_inventario
  totalRefs:    number
}

const PASOS = [
  { n: 1, label: 'Preparación'  },
  { n: 2, label: 'Congelación'  },
  { n: 3, label: 'Conteo físico'},
  { n: 4, label: 'Diferencias'  },
  { n: 5, label: 'Cierre'       },
]

export default function InventarioAnualWizard({ congelado, conteoActivo, totalRefs }: Props) {
  const [isPending, startTransition] = useTransition()
  const [error,    setError]    = useState<string | null>(null)
  const [fecha,    setFecha]    = useState(new Date().toISOString().split('T')[0])
  const [congelarAhora, setCongelarAhora] = useState(true)
  const router = useRouter()

  // Determinar paso actual
  let paso = 1
  if (!congelado && !conteoActivo)                                      paso = 1
  else if (!congelado && conteoActivo && conteoActivo.estado === 'En Curso') paso = 2
  else if (congelado  && conteoActivo && conteoActivo.estado === 'En Curso') paso = 3
  else if (congelado  && conteoActivo && conteoActivo.estado === 'Contado')  paso = 4
  else if (conteoActivo?.estado === 'Reconciliado')                     paso = 5

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  function run(fn: () => Promise<any>) {
    setError(null)
    startTransition(async () => {
      try { await fn(); router.refresh() }
      catch (e: any) { setError(e.message) }
    })
  }

  return (
    <div className="bg-zinc-950 border border-zinc-800 rounded-2xl overflow-hidden">

      {/* ── Stepper ── */}
      <div className="px-6 pt-5 pb-4 border-b border-zinc-800">
        <div className="flex items-center gap-0">
          {PASOS.map((p, i) => {
            const done    = p.n < paso
            const active  = p.n === paso
            const pending = p.n > paso
            return (
              <div key={p.n} className="flex items-center flex-1">
                <div className="flex flex-col items-center gap-1">
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-black border-2 transition-colors ${
                    done    ? 'bg-green-500/20 border-green-500 text-green-400' :
                    active  ? 'bg-amber-500/20 border-amber-500 text-amber-400' :
                              'bg-zinc-900 border-zinc-700 text-zinc-600'
                  }`}>
                    {done ? '✓' : p.n}
                  </div>
                  <span className={`text-[9px] whitespace-nowrap font-medium ${
                    done ? 'text-green-500' : active ? 'text-amber-400' : 'text-zinc-600'
                  }`}>{p.label}</span>
                </div>
                {i < PASOS.length - 1 && (
                  <div className={`flex-1 h-0.5 mx-1 mb-4 rounded-full ${done ? 'bg-green-500/40' : 'bg-zinc-800'}`} />
                )}
              </div>
            )
          })}
        </div>
      </div>

      {/* ── Contenido por paso ── */}
      <div className="p-6 space-y-5">

        {/* PASO 1 — Preparación */}
        {paso === 1 && (
          <div className="space-y-5">
            <div>
              <h3 className="text-base font-bold text-white">Preparación para inventario anual</h3>
              <p className="text-zinc-400 text-sm mt-1">
                Antes de iniciar, asegúrate de que no haya órdenes de compra pendientes de recibir
                ni despachos en tránsito que puedan alterar las cantidades.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="bg-zinc-900 rounded-xl p-4">
                <p className="text-2xl font-black font-mono text-white">{totalRefs.toLocaleString('es-CO')}</p>
                <p className="text-xs text-zinc-400 mt-1">Referencias con stock</p>
              </div>
              <div className="bg-amber-500/10 border border-amber-500/20 rounded-xl p-4">
                <p className="text-xs text-amber-300 font-semibold">📋 Checklist previo</p>
                <ul className="mt-2 space-y-1 text-[11px] text-zinc-400">
                  <li>✓ OC pendientes recibidas</li>
                  <li>✓ Despachos en tránsito registrados</li>
                  <li>✓ Ajustes pendientes aprobados</li>
                </ul>
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label className="text-[10px] text-zinc-400 uppercase tracking-widest block mb-1">
                  Fecha del inventario
                </label>
                <input
                  type="date"
                  value={fecha}
                  onChange={e => setFecha(e.target.value)}
                  className="px-3 py-2 bg-zinc-900 border border-zinc-700 rounded-lg text-sm text-white focus:outline-none focus:border-amber-500"
                />
              </div>

              <label className="flex items-center gap-2.5 cursor-pointer select-none">
                <div
                  onClick={() => setCongelarAhora(v => !v)}
                  className={`w-10 h-5 rounded-full transition-colors relative ${congelarAhora ? 'bg-amber-500' : 'bg-zinc-700'}`}
                >
                  <div className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${congelarAhora ? 'translate-x-5' : 'translate-x-0.5'}`} />
                </div>
                <span className="text-sm text-zinc-300">Congelar inventario al iniciar</span>
              </label>
              {congelarAhora && (
                <p className="text-[11px] text-amber-400/80 ml-12">
                  ⚠ Los movimientos de entrada/salida quedarán bloqueados durante el conteo.
                </p>
              )}
            </div>

            {error && (
              <p className="text-red-400 text-xs bg-red-500/10 border border-red-500/20 px-3 py-2 rounded-lg">{error}</p>
            )}

            <button
              onClick={() => run(() => iniciarInventarioAnual({ fecha, congelar: congelarAhora }))}
              disabled={isPending || !fecha}
              className="w-full py-3 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-black font-bold rounded-xl transition-colors"
            >
              {isPending ? 'Iniciando…' : `🚀 Iniciar inventario anual (${totalRefs.toLocaleString('es-CO')} refs)`}
            </button>
          </div>
        )}

        {/* PASO 2 — Congelar (conteo creado pero aún no congelado) */}
        {paso === 2 && conteoActivo && (
          <div className="space-y-5">
            <div>
              <h3 className="text-base font-bold text-white">Congelación pendiente</h3>
              <p className="text-zinc-400 text-sm mt-1">
                El conteo <span className="font-mono text-amber-400">{conteoActivo.numero_conteo}</span> ya está creado.
                Congela el inventario para bloquear movimientos durante el conteo.
              </p>
            </div>
            <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-4 text-sm text-amber-300">
              ⚠ Una vez congelado, no se podrán registrar entradas ni salidas hasta que se descongele.
            </div>
            <div className="flex gap-3">
              <Link
                href={`/inventario/conteos/${conteoActivo.id}`}
                className="flex-1 py-2.5 text-center text-sm text-zinc-300 hover:text-white border border-zinc-700 rounded-xl transition-colors"
              >
                Ver conteo →
              </Link>
              <button
                onClick={() => run(() => congelarInventario())}
                disabled={isPending}
                className="flex-1 py-2.5 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-black font-bold rounded-xl transition-colors"
              >
                {isPending ? 'Congelando…' : '🔒 Congelar inventario'}
              </button>
            </div>
            {error && (
              <p className="text-red-400 text-xs bg-red-500/10 border border-red-500/20 px-3 py-2 rounded-lg">{error}</p>
            )}
          </div>
        )}

        {/* PASO 3 — Conteo en curso */}
        {paso === 3 && conteoActivo && (
          <div className="space-y-5">
            <div>
              <h3 className="text-base font-bold text-white">Conteo físico en curso</h3>
              <p className="text-zinc-400 text-sm mt-1">
                Ingresa las cantidades físicas contadas para cada referencia.
                El inventario está <span className="text-red-400 font-medium">congelado</span>.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-zinc-900 rounded-xl p-4">
                <p className="text-2xl font-black font-mono text-white">{conteoActivo.total_referencias}</p>
                <p className="text-xs text-zinc-400 mt-1">Referencias totales</p>
              </div>
              <div className="bg-zinc-900 rounded-xl p-4">
                <p className="text-2xl font-black font-mono text-green-400">{conteoActivo.total_contadas ?? 0}</p>
                <p className="text-xs text-zinc-400 mt-1">Contadas hasta ahora</p>
              </div>
            </div>
            {conteoActivo.total_referencias > 0 && (
              <div>
                <div className="flex justify-between text-xs text-zinc-400 mb-1">
                  <span>Progreso</span>
                  <span className="font-mono">
                    {Math.round(((conteoActivo.total_contadas ?? 0) / conteoActivo.total_referencias) * 100)}%
                  </span>
                </div>
                <div className="h-2 bg-zinc-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-amber-500 rounded-full transition-all"
                    style={{ width: `${Math.min(100, Math.round(((conteoActivo.total_contadas ?? 0) / conteoActivo.total_referencias) * 100))}%` }}
                  />
                </div>
              </div>
            )}
            <Link
              href={`/inventario/conteos/${conteoActivo.id}`}
              className="flex items-center justify-center gap-2 w-full py-3 bg-amber-500 hover:bg-amber-400 text-black font-bold rounded-xl transition-colors"
            >
              Ir al conteo →
            </Link>
          </div>
        )}

        {/* PASO 4 — Contado, pendiente de reconciliar */}
        {paso === 4 && conteoActivo && (
          <div className="space-y-5">
            <div>
              <h3 className="text-base font-bold text-white">Listo para reconciliar</h3>
              <p className="text-zinc-400 text-sm mt-1">
                Todas las referencias han sido contadas. Revisa las diferencias y genera
                los ajustes de inventario.
              </p>
            </div>
            <div className="bg-green-500/10 border border-green-500/20 rounded-xl p-4 text-sm text-green-300">
              ✅ Conteo completado — {conteoActivo.total_referencias} referencias procesadas.
            </div>
            <Link
              href={`/inventario/conteos/${conteoActivo.id}`}
              className="flex items-center justify-center gap-2 w-full py-3 bg-green-500 hover:bg-green-400 text-black font-bold rounded-xl transition-colors"
            >
              Revisar diferencias y reconciliar →
            </Link>
          </div>
        )}

        {/* PASO 5 — Reconciliado, descongelar */}
        {paso === 5 && (
          <div className="space-y-5">
            {conteoActivo?.estado === 'Reconciliado' ? (
              <>
                <div>
                  <h3 className="text-base font-bold text-white">Inventario reconciliado</h3>
                  <p className="text-zinc-400 text-sm mt-1">
                    Los ajustes han sido aplicados. {congelado ? 'Descongela el inventario para reanudar operaciones.' : 'El inventario está operativo.'}
                  </p>
                </div>
                <div className="bg-green-500/10 border border-green-500/20 rounded-xl p-4 text-sm text-green-300">
                  ✅ Inventario <span className="font-mono text-amber-400">{conteoActivo.numero_conteo}</span> reconciliado correctamente.
                </div>
                {congelado && (
                  <>
                    <div className="bg-red-500/10 border border-red-500/20 rounded-xl p-4 text-sm text-red-300">
                      🔒 El inventario aún está congelado. Descongélalo para permitir movimientos.
                    </div>
                    {error && (
                      <p className="text-red-400 text-xs bg-red-500/10 border border-red-500/20 px-3 py-2 rounded-lg">{error}</p>
                    )}
                    <button
                      onClick={() => run(() => descongelarInventario())}
                      disabled={isPending}
                      className="w-full py-3 bg-green-500 hover:bg-green-400 disabled:opacity-50 text-black font-bold rounded-xl transition-colors"
                    >
                      {isPending ? 'Descongelando…' : '🔓 Descongelar inventario'}
                    </button>
                  </>
                )}
                {!congelado && (
                  <div className="text-center py-4">
                    <p className="text-4xl mb-2">🎉</p>
                    <p className="text-zinc-300 font-semibold">Inventario anual completado</p>
                    <p className="text-zinc-500 text-xs mt-1">El sistema está operativo nuevamente.</p>
                  </div>
                )}
              </>
            ) : (
              /* Si llegamos al paso 5 por otro motivo, mostrar estado genérico */
              <div className="text-center py-8">
                <p className="text-4xl mb-3">✅</p>
                <p className="text-zinc-300 text-sm">Proceso completado</p>
              </div>
            )}
          </div>
        )}

      </div>
    </div>
  )
}
