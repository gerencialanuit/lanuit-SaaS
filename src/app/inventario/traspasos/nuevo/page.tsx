import { supabase } from '@/lib/supabase'
import Link from 'next/link'
import NuevoTraspasoForm from '@/components/NuevoTraspasoForm'

export const revalidate = 0

export default async function NuevoTraspasoPage() {
  const [{ data: productos }, { data: ubicaciones }] = await Promise.all([
    supabase
      .from('productos')
      .select('referencia, descripcion, linea, unidad_medida')
      .eq('activo', true)
      .order('referencia'),
    supabase
      .from('ubicaciones')
      .select('codigo, nombre, tipo')
      .order('codigo'),
  ])

  // Stock por referencia
  const { data: stocks } = await supabase
    .from('inventario_resumen')
    .select('referencia, cantidad_disponible')

  const stockMap: Record<string, number> = {}
  for (const s of stocks ?? []) stockMap[s.referencia] = Number(s.cantidad_disponible ?? 0)

  return (
    <div className="space-y-5 max-w-2xl">
      {/* Breadcrumb */}
      <nav className="flex items-center gap-1.5 text-xs text-zinc-400">
        <Link href="/inventario/traspasos" className="hover:text-zinc-400 transition-colors">Traspasos</Link>
        <span>/</span>
        <span className="text-zinc-400 font-semibold">Nuevo</span>
      </nav>

      <div>
        <h1 className="text-xl font-bold text-white">Nuevo Traspaso</h1>
        <p className="text-zinc-400 text-sm mt-0.5">Solicita el movimiento de stock entre ubicaciones de bodega</p>
      </div>

      <NuevoTraspasoForm
        productos={(productos ?? []).map(p => ({ ...p, stock: stockMap[p.referencia] ?? 0 }))}
        ubicaciones={ubicaciones ?? []}
      />
    </div>
  )
}
