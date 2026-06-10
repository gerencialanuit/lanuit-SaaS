import { supabase } from '@/lib/supabase'
import PrereservasTabla from '@/components/PrereservasTabla'

export const revalidate = 0

export default async function PrereservasVentasPage() {
  // Fetch prereservas activas
  const { data: prereservasBase } = await supabase
    .from('prereservas_cotizacion')
    .select('id, cotizacion_id, cotizacion_numero, referencia, cantidad, estado, created_at, motivo')
    .eq('estado', 'ACTIVA')
    .order('created_at', { ascending: false })

  // Enriquecer con datos de cotización y cliente
  const cotIds = [...new Set((prereservasBase ?? []).map(p => p.cotizacion_id).filter(Boolean))]
  let cotMap: Record<string, {
    numero_cotizacion: string | null
    nombre_proyecto: string | null
    comercial_solicita: string | null
    cliente_id: string | null
  }> = {}

  if (cotIds.length > 0) {
    const { data: cotizaciones } = await supabase
      .from('cotizaciones')
      .select('id, numero_cotizacion, nombre_proyecto, comercial_solicita, cliente_id')
      .in('id', cotIds)
    ;(cotizaciones ?? []).forEach(c => { cotMap[c.id] = c })
  }

  const clienteIds = [...new Set(Object.values(cotMap).map(c => c.cliente_id).filter(Boolean))]
  let clienteMap: Record<string, string> = {}
  if (clienteIds.length > 0) {
    const { data: terceros } = await supabase
      .from('terceros')
      .select('id, nombre')
      .in('id', clienteIds)
    ;(terceros ?? []).forEach(t => { clienteMap[t.id] = t.nombre })
  }

  const prereservas = (prereservasBase ?? []).map(p => ({
    ...p,
    cotizacion: cotMap[p.cotizacion_id]
      ? {
          numero_cotizacion:  cotMap[p.cotizacion_id].numero_cotizacion,
          nombre_proyecto:    cotMap[p.cotizacion_id].nombre_proyecto,
          comercial_solicita: cotMap[p.cotizacion_id].comercial_solicita,
          cliente: cotMap[p.cotizacion_id].cliente_id
            ? { nombre: clienteMap[cotMap[p.cotizacion_id].cliente_id!] ?? '—' }
            : null,
        }
      : null,
  }))

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-white">Aprobar P-Reservas</h1>
        <p className="text-zinc-400 text-sm mt-0.5">Revisión y aprobación de pre-reservas activas vinculadas a cotizaciones</p>
      </div>

      <PrereservasTabla prereservas={prereservas as any} />
    </div>
  )
}
