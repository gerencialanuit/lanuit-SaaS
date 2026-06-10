/**
 * Utilidades de fecha que respetan la zona horaria local del equipo.
 *
 * - En componentes cliente: usa la zona horaria del navegador del usuario.
 * - En componentes servidor: usa la variable de entorno TZ si está definida,
 *   o la zona horaria del sistema del servidor (configurar TZ=America/Bogota en .env).
 *
 * NUNCA usar new Date().toISOString() para fechas de formulario —
 * toISOString() siempre devuelve UTC, lo que puede dar el día incorrecto.
 */

/**
 * Devuelve la fecha actual como string YYYY-MM-DD en hora local del equipo.
 * Equivalente seguro de: new Date().toISOString().split('T')[0]
 */
export function fechaHoy(): string {
  return localDateStr(new Date())
}

/**
 * Convierte un objeto Date a string YYYY-MM-DD usando la hora local.
 */
export function localDateStr(d: Date): string {
  const y   = d.getFullYear()
  const m   = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

/**
 * Suma N días calendario a hoy (hora local) y devuelve YYYY-MM-DD.
 * Usado para calcular fechas estimadas de llegada por lead time.
 */
export function sumarDiasAHoy(dias: number): string {
  const d = new Date()
  d.setDate(d.getDate() + dias)
  return localDateStr(d)
}

/**
 * Suma N días calendario a una fecha YYYY-MM-DD dada y devuelve YYYY-MM-DD.
 */
export function sumarDiasAFecha(fechaStr: string, dias: number): string {
  const [y, m, d] = fechaStr.split('-').map(Number)
  const date = new Date(y, m - 1, d)
  date.setDate(date.getDate() + dias)
  return localDateStr(date)
}

/**
 * Formatea una fecha ISO string de la base de datos para mostrar al usuario.
 * Devuelve formato DD/MM/YYYY sin usar toLocaleString (evita hidratación SSR).
 * Retorna '—' si el valor es null/undefined/vacío.
 */
export function fmtFecha(val: string | null | undefined): string {
  if (!val) return '—'
  // Soporta tanto "2026-03-21" como "2026-03-21T..."
  const parte = val.split('T')[0]
  const [y, m, d] = parte.split('-')
  if (!y || !m || !d) return val
  return `${d}/${m}/${y}`
}
