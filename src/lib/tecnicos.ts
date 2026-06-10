/**
 * Catálogo de técnicos de campo — editar esta lista para agregar/quitar técnicos.
 * Si en el futuro se crea una tabla `tecnicos` en Supabase, migrar el origen aquí.
 */
export const TECNICOS: string[] = [
  'Carlos Martínez',
  'Juan Pérez',
  'Andrés López',
  'Miguel Torres',
  'David Ramírez',
  'Luis García',
]

export const TIPOS_VISITA: string[] = [
  'Instalación',
  'Revisión',
  'Mantenimiento',
  'Diagnóstico',
  'Capacitación',
  'Otro',
]

export const ESTADOS_VISITA: string[] = [
  'Programada',
  'En Curso',
  'Completada',
  'Cancelada',
  'Reprogramada',
]

export const ESTADO_VISITA_COLORS: Record<string, string> = {
  'Programada':   'bg-blue-500/20 text-blue-300 border-blue-500/30',
  'En Curso':     'bg-amber-500/20 text-amber-300 border-amber-500/30',
  'Completada':   'bg-green-500/20 text-green-300 border-green-500/30',
  'Cancelada':    'bg-red-500/20 text-red-300 border-red-500/30',
  'Reprogramada': 'bg-purple-500/20 text-purple-300 border-purple-500/30',
}

/** Devuelve índice de color para un técnico dado (consistente por nombre). */
export function tecnicoColorIndex(tecnico: string, allTecnicos: string[]): number {
  const idx = allTecnicos.indexOf(tecnico)
  return idx < 0 ? 0 : idx % TECH_PALETTE.length
}

export const TECH_PALETTE = [
  { border: 'border-l-blue-500',   badge: 'bg-blue-500/20 text-blue-300',    dot: 'bg-blue-500'   },
  { border: 'border-l-purple-500', badge: 'bg-purple-500/20 text-purple-300', dot: 'bg-purple-500' },
  { border: 'border-l-emerald-500',badge: 'bg-emerald-500/20 text-emerald-300', dot: 'bg-emerald-500'},
  { border: 'border-l-orange-500', badge: 'bg-orange-500/20 text-orange-300', dot: 'bg-orange-500' },
  { border: 'border-l-pink-500',   badge: 'bg-pink-500/20 text-pink-300',     dot: 'bg-pink-500'   },
  { border: 'border-l-cyan-500',   badge: 'bg-cyan-500/20 text-cyan-300',     dot: 'bg-cyan-500'   },
  { border: 'border-l-yellow-500', badge: 'bg-yellow-500/20 text-yellow-300', dot: 'bg-yellow-500' },
  { border: 'border-l-rose-500',   badge: 'bg-rose-500/20 text-rose-300',     dot: 'bg-rose-500'   },
]
