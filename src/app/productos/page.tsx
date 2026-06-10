import { supabase } from '@/lib/supabase'
import ProductosTabla from '@/components/ProductosTabla'

export const revalidate = 30

export default async function ProductosPage() {
  const { data: productos } = await supabase
    .from('productos')
    .select('id_producto, referencia, descripcion, marca, linea, sublinea, tipo_producto, unidad_medida, pais_origen, lead_time_dias, tipo_abastecimiento, moq, costo_unitario, costo_promedio, precio_venta, moneda, stock_min, stock_max, stock_seguridad, permite_negativo, activo, imagen_url, imagen_dimensiones_url, peso_volumen, codigo_barras, url_proveedor')
    .order('referencia')

  const total   = (productos ?? []).length
  const activos = (productos ?? []).filter(p => p.activo).length

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Maestro de Productos</h1>
          <p className="text-zinc-400 text-sm">
            Haz clic en la <span className="text-amber-400">referencia</span> para ver la ficha — pasa el mouse sobre una fila para editar
          </p>
        </div>
        <div className="flex gap-3">
          <div className="bg-zinc-950 border border-zinc-800 rounded-lg px-4 py-2 text-center">
            <p className="text-xl font-bold text-white">{total}</p>
            <p className="text-xs text-zinc-500">Total</p>
          </div>
          <div className="bg-zinc-950 border border-zinc-800 rounded-lg px-4 py-2 text-center">
            <p className="text-xl font-bold text-green-400">{activos}</p>
            <p className="text-xs text-zinc-500">Activos</p>
          </div>
        </div>
      </div>

      <ProductosTabla productos={productos ?? []} />
    </div>
  )
}
