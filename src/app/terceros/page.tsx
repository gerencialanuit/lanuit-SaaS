import { supabase } from '@/lib/supabase'
import TercerosCliente from '@/components/TercerosCliente'
export const revalidate = 30

export default async function TercerosPage() {
  const [
    { data: terceros },
    { data: comerciales },
    { data: ciudades },
    { data: origenesLead },
    { data: tiposCliente },
  ] = await Promise.all([
    supabase.from('terceros').select('*').order('nombre'),
    supabase.from('comerciales').select('nombre').eq('activo', true).order('nombre'),
    supabase.from('ciudades').select('id, nombre, departamento, activo').eq('activo', true).order('nombre'),
    supabase.from('origenes_lead').select('id, canal, subcanal, activo').eq('activo', true).order('canal').order('subcanal'),
    supabase.from('tipos_cliente').select('id, nombre, activo').eq('activo', true).order('nombre'),
  ])

  return (
    <TercerosCliente
      terceros={terceros ?? []}
      comerciales={(comerciales ?? []).map(c => c.nombre)}
      ciudades={ciudades ?? []}
      origenesLead={origenesLead ?? []}
      tiposCliente={tiposCliente ?? []}
    />
  )
}
