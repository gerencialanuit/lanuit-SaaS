import { supabase } from '@/lib/supabase'
import Link from 'next/link'
import LotesTabla from '@/components/LotesTabla'

export const revalidate = 30

export type Lote = {
  id:                string
  numero_lote:       string
  referencia:        string
  descripcion:       string | null
  fecha_ingreso:     string
  fecha_vencimiento: string | null
  cantidad_inicial:  number
  cantidad_actual:   number
  ubicacion:         string | null
  estado:            'Activo' | 'Agotado' | 'Vencido' | 'Cuarentena'
  notas:             string | null
  created_at:        string
  // enriquecido
  descripcion_producto?: string | null
  marca?:                string | null
  dias_vencimiento:      number | null   // positivo = días restantes, negativo = ya vencido
}

export default async function LotesPage() {
  // Intentar fetch; si la tabla no existe aún, mostrar aviso de migración
  const { data: lotesRaw, error } = await supabase
    .from('lotes')
    .select('*')
    .order('fecha_vencimiento', { ascending: true, nullsFirst: false })
    .limit(500)

  if (error?.code === '42P01') {
    // tabla no existe aún
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-white">Gestión de Lotes</h1>
          <p className="text-zinc-400 text-sm mt-0.5">Trazabilidad por lote, fechas de vencimiento y cantidades</p>
        </div>
        <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-8 text-center space-y-3">
          <p className="text-amber-400 font-semibold">⚠️ Migración pendiente</p>
          <p className="text-zinc-400 text-sm">
            La tabla <code className="bg-zinc-900 px-1.5 py-0.5 rounded text-amber-300">lotes</code> aún no existe en la base de datos.
          </p>
          <p className="text-zinc-500 text-xs">
            Ejecuta el archivo <code className="bg-zinc-900 px-1.5 py-0.5 rounded text-zinc-300">sql/fase5_lotes_seriales.sql</code> en el SQL Editor de Supabase.
          </p>
        </div>
      </div>
    )
  }

  // Obtener descripciones de productos
  const refs = [...new Set((lotesRaw ?? []).map((l: any) => l.referencia as string))]
  const prodMap: Record<string, { descripcion: string | null; marca: string | null }> = {}
  if (refs.length > 0) {
    const { data: prods } = await supabase
      .from('productos')
      .select('referencia, descripcion, marca')
      .in('referencia', refs)
    ;(prods ?? []).forEach((p: any) => { prodMap[p.referencia] = { descripcion: p.descripcion, marca: p.marca } })
  }

  const hoy = new Date(); hoy.setHours(0, 0, 0, 0)

  const lotes: Lote[] = (lotesRaw ?? []).map((l: any) => {
    const prod = prodMap[l.referencia]
    let diasVencimiento: number | null = null
    if (l.fecha_vencimiento) {
      const fv = new Date(l.fecha_vencimiento)
      diasVencimiento = Math.floor((fv.getTime() - hoy.getTime()) / 86400000)
    }
    return {
      id:                l.id,
      numero_lote:       l.numero_lote,
      referencia:        l.referencia,
      descripcion:       l.descripcion,
      fecha_ingreso:     l.fecha_ingreso,
      fecha_vencimiento: l.fecha_vencimiento,
      cantidad_inicial:  Number(l.cantidad_inicial),
      cantidad_actual:   Number(l.cantidad_actual),
      ubicacion:         l.ubicacion,
      estado:            l.estado,
      notas:             l.notas,
      created_at:        l.created_at,
      descripcion_producto: prod?.descripcion ?? null,
      marca:             prod?.marca ?? null,
      dias_vencimiento:  diasVencimiento,
    }
  })

  // KPIs
  const activos         = lotes.filter(l => l.estado === 'Activo')
  const porVencer       = activos.filter(l => l.dias_vencimiento != null && l.dias_vencimiento >= 0 && l.dias_vencimiento <= 30)
  const vencidos        = lotes.filter(l => l.estado === 'Activo' && l.dias_vencimiento != null && l.dias_vencimiento < 0)
  const cuarentena      = lotes.filter(l => l.estado === 'Cuarentena')
  const totalUnidades   = activos.reduce((s, l) => s + l.cantidad_actual, 0)

  return (
    <div className="space-y-6">

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Gestión de Lotes</h1>
          <p className="text-zinc-400 text-sm mt-0.5">
            Trazabilidad por lote, fechas de vencimiento y control de cantidades
          </p>
        </div>
        <Link href="/inventario"
          className="text-xs text-zinc-400 hover:text-zinc-300 border border-zinc-800 px-3 py-1.5 rounded-lg transition-colors">
          ← Inventario
        </Link>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-5 gap-4">
        <div className="bg-zinc-950 border-t-2 border-zinc-700 rounded-xl p-4">
          <p className="text-2xl font-bold font-mono text-white">{activos.length}</p>
          <p className="text-xs text-zinc-400 mt-1">Lotes activos</p>
        </div>
        <div className="bg-zinc-950 border-t-2 border-amber-500 rounded-xl p-4">
          <p className="text-2xl font-bold font-mono text-amber-400">{porVencer.length}</p>
          <p className="text-xs text-zinc-400 mt-1">Vencen en 30 días</p>
        </div>
        <div className={`bg-zinc-950 border-t-2 rounded-xl p-4 ${vencidos.length > 0 ? 'border-red-500' : 'border-zinc-700'}`}>
          <p className={`text-2xl font-bold font-mono ${vencidos.length > 0 ? 'text-red-400' : 'text-zinc-400'}`}>{vencidos.length}</p>
          <p className="text-xs text-zinc-400 mt-1">Vencidos (activos aún)</p>
        </div>
        <div className={`bg-zinc-950 border-t-2 rounded-xl p-4 ${cuarentena.length > 0 ? 'border-yellow-500' : 'border-zinc-700'}`}>
          <p className={`text-2xl font-bold font-mono ${cuarentena.length > 0 ? 'text-yellow-400' : 'text-zinc-400'}`}>{cuarentena.length}</p>
          <p className="text-xs text-zinc-400 mt-1">En cuarentena</p>
        </div>
        <div className="bg-zinc-950 border-t-2 border-zinc-700 rounded-xl p-4">
          <p className="text-2xl font-bold font-mono text-white">{totalUnidades.toLocaleString('es-CO')}</p>
          <p className="text-xs text-zinc-400 mt-1">Unidades en lotes activos</p>
        </div>
      </div>

      {/* Tabla interactiva */}
      <LotesTabla lotes={lotes} />

    </div>
  )
}
