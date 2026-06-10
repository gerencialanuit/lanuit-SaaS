import { supabase } from '@/lib/supabase'
import CatalogosCliente from '@/components/CatalogosCliente'
export const revalidate = 30

export default async function ConfiguracionPage() {
  const [
    { data: comerciales },
    { data: ciudades },
    { data: marcas },
    { data: origenesLead },
    { data: tiposCliente },
  ] = await Promise.all([
    supabase.from('comerciales').select('id, nombre, alias, cargo, telefono, activo').order('nombre'),
    supabase.from('ciudades').select('id, nombre, departamento, activo').order('nombre'),
    supabase.from('marcas').select('id, nombre, pais_origen, moneda, margen, activo').order('nombre'),
    supabase.from('origenes_lead').select('id, canal, subcanal, activo').order('canal').order('subcanal'),
    supabase.from('tipos_cliente').select('id, nombre, activo').order('nombre'),
  ])

  return (
    <CatalogosCliente
      comerciales={comerciales ?? []}
      ciudades={ciudades ?? []}
      marcas={marcas ?? []}
      origenesLead={origenesLead ?? []}
      tiposCliente={tiposCliente ?? []}
    />
  )
}
