import { supabase } from '@/lib/supabase'
import { NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

export async function GET() {
  const [{ data: proyectosRaw, error }, { data: terceros }] = await Promise.all([
    supabase.from('proyectos').select('*').order('nombre'),
    supabase.from('terceros').select('id, id_tercero, nombre, comercial').eq('activo', true),
  ])

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  const tercerosMap = Object.fromEntries(
    (terceros ?? []).map(t => [t.id, t])
  )
  const proyectos = (proyectosRaw ?? []).map(p => ({
    ...p,
    cliente: p.cliente_id ? (tercerosMap[p.cliente_id] ?? null) : null,
  }))

  return NextResponse.json(proyectos)
}
