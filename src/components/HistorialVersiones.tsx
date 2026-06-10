import Link from 'next/link'

export type VersionItem = {
  id:                string
  numero_cotizacion: string
  version:           number
  estado:            string
  fecha_solicitud:   string | null
  fecha_envio:       string | null
  fecha_aprobacion:  string | null
  fecha_ajuste:      string | null
  motivo_revision:   string | null
  created_at:        string | null
}

const DOT: Record<string, string> = {
  'Borrador':    'bg-zinc-400',
  'En Ajuste':   'bg-amber-400',
  'Enviada':     'bg-blue-400',
  'Aprobada':    'bg-green-400',
  'Ajustada':    'bg-orange-400',
  'En revisión': 'bg-yellow-400',
  'Rechazada':   'bg-red-400',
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
  'Vencida':     'text-orange-400 border-orange-500/40',
}

function fmtTs(str: string | null): string {
  if (!str) return '—'
  const d = new Date(str)
  return (
    d.toLocaleDateString('es-CO', { day: '2-digit', month: '2-digit', year: 'numeric' }) +
    ' ' +
    d.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' })
  )
}

type Props = {
  versiones: VersionItem[]
  idActual:  string
}

export default function HistorialVersiones({ versiones, idActual }: Props) {
  // Solo mostrar el panel si hay más de 1 versión
  if (!versiones || versiones.length <= 1) return null

  // Mostrar de más reciente a más antigua
  const ordenadas = [...versiones].sort((a, b) => b.version - a.version)

  return (
    <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-5">
      <h2 className="text-xs font-semibold text-zinc-500 uppercase tracking-widest mb-5">
        Historial de versiones · {versiones.length} versiones
      </h2>

      <div className="relative">
        {/* Línea vertical del timeline */}
        <div className="absolute left-[7px] top-2 bottom-2 w-px bg-zinc-800" />

        <div className="space-y-3">
          {ordenadas.map(v => {
            const esActual  = v.id === idActual
            const dotClass  = DOT[v.estado]  ?? 'bg-zinc-500'
            const badgeClass = BADGE[v.estado] ?? 'text-zinc-400 border-zinc-600'

            return (
              <div key={v.id} className="flex gap-3 pl-7 relative">
                {/* Dot del timeline */}
                <div className={`absolute left-0 top-2 w-3.5 h-3.5 rounded-full border-2 border-zinc-950 ${dotClass}`} />

                {/* Tarjeta de versión */}
                <div className={`flex-1 rounded-lg border px-4 py-3 transition-colors ${
                  esActual
                    ? 'border-amber-500/40 bg-amber-500/5'
                    : 'border-zinc-800 bg-zinc-900/40 hover:bg-zinc-900/70'
                }`}>

                  {/* Header de la tarjeta */}
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2">
                      <Link
                        href={`/ventas/cotizaciones/${v.id}`}
                        className={`font-mono font-semibold text-sm hover:underline underline-offset-2 transition-colors ${
                          esActual ? 'text-amber-400' : 'text-zinc-300 hover:text-amber-400'
                        }`}>
                        {v.numero_cotizacion}
                      </Link>
                      {esActual && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-400 text-[10px] font-bold tracking-wide">
                          ACTUAL
                        </span>
                      )}
                    </div>
                    <span className={`text-[11px] font-medium px-2 py-0.5 rounded-full border ${badgeClass}`}>
                      {v.estado}
                    </span>
                  </div>

                  {/* Timestamps */}
                  <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-0.5">
                    <span className="text-[11px] text-zinc-600">
                      Creada: {fmtTs(v.created_at)}
                    </span>
                    {v.fecha_envio && (
                      <span className="text-[11px] text-blue-400/70">
                        Enviada: {fmtTs(v.fecha_envio)}
                      </span>
                    )}
                    {v.fecha_ajuste && (
                      <span className="text-[11px] text-orange-400/70">
                        Ajustada: {fmtTs(v.fecha_ajuste)}
                      </span>
                    )}
                    {v.fecha_aprobacion && (
                      <span className="text-[11px] text-green-400/70">
                        Aprobada: {fmtTs(v.fecha_aprobacion)}
                      </span>
                    )}
                  </div>

                  {/* Motivo de revisión */}
                  {v.motivo_revision && (
                    <p className="mt-1.5 text-[11px] text-yellow-400/80 italic leading-snug">
                      📝 {v.motivo_revision}
                    </p>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
