import { supabase } from '@/lib/supabase'
import Link from 'next/link'
import CuarentenaTabla from '@/components/CuarentenaTabla'

export const revalidate = 30

export type LoteCuarentena = {
  id:                string
  numero_lote:       string
  referencia:        string
  descripcion:       string | null
  marca:             string | null
  fecha_ingreso:     string
  fecha_vencimiento: string | null
  cantidad_actual:   number
  ubicacion:         string | null
  notas:             string | null
  valor_estimado:    number
}

export default async function CuarentenaPage() {
  const { data: lotesRaw, error } = await supabase
    .from('lotes')
    .select('id, numero_lote, referencia, descripcion, fecha_ingreso, fecha_vencimiento, cantidad_actual, ubicacion, notas')
    .eq('estado', 'Cuarentena')
    .order('fecha_ingreso', { ascending: false })

  if (error?.code === '42P01') {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold text-white">Mercancía en Cuarentena</h1>
        <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-8 text-center space-y-3">
          <p className="text-amber-400 font-semibold">⚠️ Migración pendiente</p>
          <p className="text-zinc-500 text-xs">Ejecuta <code className="bg-zinc-900 px-1.5 py-0.5 rounded text-zinc-300">sql/fase5_lotes_seriales.sql</code></p>
        </div>
      </div>
    )
  }

  // Enriquecer con producto
  const refs = [...new Set((lotesRaw ?? []).map((l: any) => l.referencia as string))]
  const prodMap: Record<string, { descripcion: string | null; marca: string | null; costo: number }> = {}
  if (refs.length > 0) {
    const { data: prods } = await supabase
      .from('productos')
      .select('referencia, descripcion, marca, costo_promedio_cop, costo_unitario')
      .in('referencia', refs)
    ;(prods ?? []).forEach((p: any) => {
      prodMap[p.referencia] = {
        descripcion: p.descripcion ?? null,
        marca:       p.marca ?? null,
        costo:       Number(p.costo_promedio_cop ?? p.costo_unitario ?? 0),
      }
    })
  }

  const lotes: LoteCuarentena[] = (lotesRaw ?? []).map((l: any) => {
    const prod    = prodMap[l.referencia]
    const qty     = Number(l.cantidad_actual)
    const costo   = prod?.costo ?? 0
    return {
      id:                l.id,
      numero_lote:       l.numero_lote,
      referencia:        l.referencia,
      descripcion:       prod?.descripcion ?? l.descripcion,
      marca:             prod?.marca ?? null,
      fecha_ingreso:     l.fecha_ingreso,
      fecha_vencimiento: l.fecha_vencimiento,
      cantidad_actual:   qty,
      ubicacion:         l.ubicacion,
      notas:             l.notas,
      valor_estimado:    qty * costo,
    }
  })

  const totalUnidades = lotes.reduce((s, l) => s + l.cantidad_actual, 0)
  const totalValor    = lotes.reduce((s, l) => s + l.valor_estimado, 0)
  const fmtCOP = (v: number) =>
    new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(v)

  return (
    <div className="space-y-6">

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Mercancía en Cuarentena</h1>
          <p className="text-zinc-400 text-sm mt-0.5">
            Lotes bloqueados pendientes de revisión, liberación o destrucción
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Link href="/inventario/lotes"
            className="text-xs text-zinc-400 hover:text-zinc-300 border border-zinc-800 px-3 py-1.5 rounded-lg transition-colors">
            Ver todos los lotes
          </Link>
          <Link href="/inventario"
            className="text-xs text-zinc-400 hover:text-zinc-300 border border-zinc-800 px-3 py-1.5 rounded-lg transition-colors">
            ← Inventario
          </Link>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-3 gap-4">
        <div className={`bg-zinc-950 border-t-2 rounded-xl p-4 ${lotes.length > 0 ? 'border-yellow-500' : 'border-zinc-700'}`}>
          <p className={`text-2xl font-bold font-mono ${lotes.length > 0 ? 'text-yellow-400' : 'text-zinc-400'}`}>{lotes.length}</p>
          <p className="text-xs text-zinc-400 mt-1">Lotes en cuarentena</p>
        </div>
        <div className="bg-zinc-950 border-t-2 border-zinc-700 rounded-xl p-4">
          <p className="text-2xl font-bold font-mono text-white">{totalUnidades.toLocaleString('es-CO')}</p>
          <p className="text-xs text-zinc-400 mt-1">Unidades bloqueadas</p>
        </div>
        <div className="bg-zinc-950 border-t-2 border-zinc-700 rounded-xl p-4">
          <p className="text-2xl font-bold font-mono text-white">{fmtCOP(totalValor)}</p>
          <p className="text-xs text-zinc-400 mt-1">Valor estimado bloqueado</p>
        </div>
      </div>

      {lotes.length === 0 ? (
        <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-16 text-center">
          <p className="text-4xl mb-3">✅</p>
          <p className="text-zinc-400 text-sm">No hay mercancía en cuarentena</p>
          <p className="text-zinc-600 text-xs mt-1">
            Los lotes pasan a cuarentena desde la página de{' '}
            <Link href="/inventario/lotes" className="text-amber-400 hover:text-amber-300">Gestión de Lotes</Link>
          </p>
        </div>
      ) : (
        <CuarentenaTabla lotes={lotes} />
      )}

    </div>
  )
}
