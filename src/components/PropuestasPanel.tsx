import Link from 'next/link'

export type PropuestaItem = {
  id:               string
  numero_cotizacion: string
  propuesta_numero:  number
  estado:           string
  created_at:       string | null
}

const DOT: Record<string, string> = {
  'Borrador':    'bg-zinc-400',
  'En Ajuste':   'bg-amber-400',
  'Enviada':     'bg-blue-400',
  'Aprobada':    'bg-green-400',
  'Ajustada':    'bg-orange-400',
  'En revisión': 'bg-yellow-400',
  'Rechazada':   'bg-red-400',
  'No Elegida':  'bg-zinc-600',
  'Vencida':     'bg-orange-400',
}

const BADGE: Record<string, string> = {
  'Borrador':    'text-zinc-400 border-zinc-600',
  'En Ajuste':   'text-amber-400 border-amber-500/40',
  'Enviada':     'text-blue-400 border-blue-500/40',
  'Aprobada':    'text-green-400 border-green-500/40',
  'Ajustada':    'text-orange-400 border-orange-500/40',
  'En revisión': 'text-yellow-400 border-yellow-500/40',
  'Rechazada':   'text-red-400 border-red-500/40',
  'No Elegida':  'text-zinc-500 border-zinc-700',
  'Vencida':     'text-orange-400 border-orange-500/40',
}

function fmtTs(str: string | null): string {
  if (!str) return '—'
  const d = new Date(str)
  return d.toLocaleDateString('es-CO', { day: '2-digit', month: '2-digit', year: 'numeric' })
}

type Props = {
  propuestas: PropuestaItem[]
  idActual:   string
}

export default function PropuestasPanel({ propuestas, idActual }: Props) {
  if (!propuestas || propuestas.length <= 1) return null

  const ordenadas = [...propuestas].sort((a, b) => a.propuesta_numero - b.propuesta_numero)

  return (
    <div className="bg-zinc-950 border border-amber-500/20 rounded-xl p-5">
      <h2 className="text-xs font-semibold text-amber-400/70 uppercase tracking-widest mb-4">
        Propuestas · {propuestas.length} opciones enviadas al cliente
      </h2>

      <div className="relative">
        <div className="absolute left-[7px] top-2 bottom-2 w-px bg-zinc-800" />

        <div className="space-y-3">
          {ordenadas.map(p => {
            const esActual    = p.id === idActual
            const esElegida   = p.estado !== 'No Elegida' && p.estado !== 'Rechazada' && !['Borrador', 'Enviada'].includes(p.estado)
            const dotClass    = DOT[p.estado]  ?? 'bg-zinc-500'
            const badgeClass  = BADGE[p.estado] ?? 'text-zinc-400 border-zinc-600'
            const noElegida   = p.estado === 'No Elegida'

            return (
              <div key={p.id} className="flex gap-3 pl-7 relative">
                <div className={`absolute left-0 top-2 w-3.5 h-3.5 rounded-full border-2 border-zinc-950 ${dotClass}`} />

                <div className={`flex-1 rounded-lg border px-4 py-3 transition-colors ${
                  noElegida
                    ? 'border-zinc-800 bg-zinc-900/20 opacity-50'
                    : esActual
                      ? 'border-amber-500/40 bg-amber-500/5'
                      : 'border-zinc-800 bg-zinc-900/40 hover:bg-zinc-900/70'
                }`}>
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2">
                      <Link
                        href={`/ventas/cotizaciones/${p.id}`}
                        className={`font-mono font-semibold text-sm hover:underline underline-offset-2 transition-colors ${
                          esActual ? 'text-amber-400' : noElegida ? 'text-zinc-600' : 'text-zinc-300 hover:text-amber-400'
                        }`}>
                        Propuesta {p.propuesta_numero}
                      </Link>
                      <span className="text-zinc-600 text-xs font-mono">
                        {p.numero_cotizacion}
                      </span>
                      {esActual && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-400 text-[10px] font-bold tracking-wide">
                          ACTUAL
                        </span>
                      )}
                      {esElegida && !noElegida && (
                        <span className="px-1.5 py-0.5 rounded bg-green-500/20 text-green-400 text-[10px] font-bold tracking-wide">
                          ✓ ELEGIDA
                        </span>
                      )}
                    </div>
                    <span className={`text-[11px] font-medium px-2 py-0.5 rounded-full border ${badgeClass}`}>
                      {p.estado}
                    </span>
                  </div>

                  <div className="mt-1 text-[11px] text-zinc-600">
                    Creada: {fmtTs(p.created_at)}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
