import { supabase } from '@/lib/supabase'
import MuestrasCliente from '@/components/MuestrasCliente'
export const revalidate = 30

export default async function MuestrasPage() {
  const [
    { data: muestras },
    { data: productosRaw },
    { data: stockRaw },
    { data: proyectos },
    { data: comerciales },
  ] = await Promise.all([
    supabase
      .from('solicitudes_muestras')
      .select('*')
      .order('created_at', { ascending: false }),
    supabase
      .from('productos')
      .select('referencia, descripcion')
      .eq('activo', true)
      .order('referencia'),
    supabase
      .from('inventario_resumen')
      .select('referencia, cantidad_disponible'),
    supabase
      .from('proyectos')
      .select('id, codigo, nombre')
      .eq('activo', true)
      .order('nombre'),
    supabase
      .from('comerciales')
      .select('id, nombre')
      .eq('activo', true)
      .order('nombre'),
  ])

  // Mapa referencia → stock
  const stockMap: Record<string, number> = {}
  ;(stockRaw ?? []).forEach((r: { referencia: string; cantidad_disponible: number | null }) => {
    stockMap[r.referencia] = Number(r.cantidad_disponible ?? 0)
  })

  const productos = (productosRaw ?? []).map(p => ({
    referencia:  p.referencia,
    descripcion: p.descripcion,
    stock:       stockMap[p.referencia] ?? 0,
  }))

  return (
    <MuestrasCliente
      muestras={muestras ?? []}
      productos={productos}
      proyectos={proyectos ?? []}
      comerciales={comerciales ?? []}
    />
  )
}
