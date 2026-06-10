import { supabase } from '@/lib/supabase'
import { crearOC, crearOCDetalle, crearImportacion, crearRecepcion, crearTransito } from '@/app/actions'
import TransaccionesTabs from '@/components/TransaccionesTabs'

export const revalidate = 30

export default async function TransaccionesPage() {
  const [
    { data: ocs },
    { data: ocDetalle },
    { data: importaciones },
    { data: recepciones },
    { data: transitos },
    { data: productos },
    { data: ubicaciones },
    { data: terceros },
  ] = await Promise.all([
    supabase.from('ordenes_compra').select('*').order('created_at', { ascending: false }),
    supabase.from('oc_detalle').select('*').order('created_at', { ascending: false }),
    supabase.from('importaciones').select('*').order('created_at', { ascending: false }),
    supabase.from('recepciones').select('*').order('created_at', { ascending: false }),
    supabase.from('transitos').select('*').order('created_at', { ascending: false }),
    supabase.from('productos').select('referencia,descripcion').eq('activo', true),
    supabase.from('ubicaciones').select('codigo,nombre').eq('activo', true),
    supabase.from('terceros').select('id_tercero,nombre').eq('activo', true),
  ])

  const ocIds = (ocs ?? []).map(o => o.id_oc)
  const impIds = (importaciones ?? []).map(i => i.id_importacion)

  return (
    <TransaccionesTabs
      ocs={ocs ?? []}
      ocDetalle={ocDetalle ?? []}
      importaciones={importaciones ?? []}
      recepciones={recepciones ?? []}
      transitos={transitos ?? []}
      productos={productos ?? []}
      ubicaciones={ubicaciones ?? []}
      terceros={terceros ?? []}
      ocIds={ocIds}
      impIds={impIds}
      actions={{ crearOC, crearOCDetalle, crearImportacion, crearRecepcion, crearTransito }}
    />
  )
}
