import { supabase } from '@/lib/supabase'
import Link from 'next/link'
import SerialesTabla from '@/components/SerialesTabla'

export const revalidate = 30

export type Serial = {
  id:              string
  numero_serie:    string
  referencia:      string
  descripcion:     string | null
  estado:          'Disponible' | 'Despachado' | 'Dañado' | 'En Reparación' | 'Baja'
  fecha_ingreso:   string
  ubicacion:       string | null
  notas:           string | null
  created_at:      string
  // enriquecido
  descripcion_producto?: string | null
  marca?:                string | null
}

export default async function SerialesPage() {
  // Intentar fetch; si la tabla no existe aún, mostrar aviso de migración
  const { data: serialesRaw, error } = await supabase
    .from('seriales')
    .select('id, numero_serie, referencia, descripcion, estado, fecha_ingreso, ubicacion, notas, created_at')
    .order('created_at', { ascending: false })
    .limit(1000)

  if (error?.code === '42P01') {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-white">Números de Serie</h1>
          <p className="text-zinc-400 text-sm mt-0.5">Trazabilidad unitaria por número de serie</p>
        </div>
        <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-8 text-center space-y-3">
          <p className="text-amber-400 font-semibold">⚠️ Migración pendiente</p>
          <p className="text-zinc-400 text-sm">
            La tabla <code className="bg-zinc-900 px-1.5 py-0.5 rounded text-amber-300">seriales</code> aún no existe en la base de datos.
          </p>
          <p className="text-zinc-500 text-xs">
            Ejecuta el archivo <code className="bg-zinc-900 px-1.5 py-0.5 rounded text-zinc-300">sql/fase5_lotes_seriales.sql</code> en el SQL Editor de Supabase.
          </p>
        </div>
      </div>
    )
  }

  // Enriquecer con datos de productos
  const refs = [...new Set((serialesRaw ?? []).map((s: any) => s.referencia as string))]
  const prodMap: Record<string, { descripcion: string | null; marca: string | null }> = {}
  if (refs.length > 0) {
    const { data: prods } = await supabase
      .from('productos')
      .select('referencia, descripcion, marca')
      .in('referencia', refs)
    ;(prods ?? []).forEach((p: any) => { prodMap[p.referencia] = { descripcion: p.descripcion, marca: p.marca } })
  }

  const seriales: Serial[] = (serialesRaw ?? []).map((s: any) => ({
    id:              s.id,
    numero_serie:    s.numero_serie,
    referencia:      s.referencia,
    descripcion:     s.descripcion,
    estado:          s.estado,
    fecha_ingreso:   s.fecha_ingreso,
    ubicacion:       s.ubicacion,
    notas:           s.notas,
    created_at:      s.created_at,
    descripcion_producto: prodMap[s.referencia]?.descripcion ?? null,
    marca:           prodMap[s.referencia]?.marca ?? null,
  }))

  // KPIs
  const byEstado = {
    Disponible:    seriales.filter(s => s.estado === 'Disponible'),
    Despachado:    seriales.filter(s => s.estado === 'Despachado'),
    Dañado:        seriales.filter(s => s.estado === 'Dañado'),
    'En Reparación': seriales.filter(s => s.estado === 'En Reparación'),
    Baja:          seriales.filter(s => s.estado === 'Baja'),
  }

  return (
    <div className="space-y-6">

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Números de Serie</h1>
          <p className="text-zinc-400 text-sm mt-0.5">
            Trazabilidad unitaria — cada unidad identificada por su número de serie
          </p>
        </div>
        <Link href="/inventario"
          className="text-xs text-zinc-400 hover:text-zinc-300 border border-zinc-800 px-3 py-1.5 rounded-lg transition-colors">
          ← Inventario
        </Link>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-5 gap-4">
        <div className="bg-zinc-950 border-t-2 border-green-500 rounded-xl p-4">
          <p className="text-2xl font-bold font-mono text-green-400">{byEstado.Disponible.length}</p>
          <p className="text-xs text-zinc-400 mt-1">Disponibles</p>
        </div>
        <div className="bg-zinc-950 border-t-2 border-blue-500 rounded-xl p-4">
          <p className="text-2xl font-bold font-mono text-blue-400">{byEstado.Despachado.length}</p>
          <p className="text-xs text-zinc-400 mt-1">Despachados</p>
        </div>
        <div className={`bg-zinc-950 border-t-2 rounded-xl p-4 ${byEstado.Dañado.length > 0 ? 'border-red-500' : 'border-zinc-700'}`}>
          <p className={`text-2xl font-bold font-mono ${byEstado.Dañado.length > 0 ? 'text-red-400' : 'text-zinc-400'}`}>{byEstado.Dañado.length}</p>
          <p className="text-xs text-zinc-400 mt-1">Dañados</p>
        </div>
        <div className={`bg-zinc-950 border-t-2 rounded-xl p-4 ${byEstado['En Reparación'].length > 0 ? 'border-yellow-500' : 'border-zinc-700'}`}>
          <p className={`text-2xl font-bold font-mono ${byEstado['En Reparación'].length > 0 ? 'text-yellow-400' : 'text-zinc-400'}`}>{byEstado['En Reparación'].length}</p>
          <p className="text-xs text-zinc-400 mt-1">En Reparación</p>
        </div>
        <div className="bg-zinc-950 border-t-2 border-zinc-700 rounded-xl p-4">
          <p className="text-2xl font-bold font-mono text-zinc-400">{seriales.length}</p>
          <p className="text-xs text-zinc-400 mt-1">Total registrados</p>
        </div>
      </div>

      {/* Tabla interactiva */}
      <SerialesTabla seriales={seriales} />

    </div>
  )
}
