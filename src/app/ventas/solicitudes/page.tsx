import { supabase } from '@/lib/supabase'
import SolicitudesPanel from '@/components/SolicitudesPanel'
export const revalidate = 0

export default async function SolicitudesPage() {
  const [
    { data: solicitudesRaw },
    { data: terceros },
    { data: comerciales },
  ] = await Promise.all([
    supabase
      .from('solicitudes')
      .select('*, cliente:terceros(id, nombre)')
      .order('created_at', { ascending: false }),
    supabase
      .from('terceros')
      .select('id, nombre')
      .eq('activo', true)
      .order('nombre'),
    supabase
      .from('comerciales')
      .select('id, nombre')
      .eq('activo', true)
      .order('nombre'),
  ])

  // Separar por tipo
  const solicitudesMuestras    = (solicitudesRaw ?? []).filter(s => s.tipo === 'MUESTRA')
  const solicitudesInstalacion = (solicitudesRaw ?? []).filter(s => s.tipo === 'INSTALACION')

  return (
    <SolicitudesPanel
      solicitudesMuestras={solicitudesMuestras}
      solicitudesInstalacion={solicitudesInstalacion}
      terceros={terceros ?? []}
      comerciales={(comerciales ?? []).map(c => c.nombre)}
    />
  )
}
