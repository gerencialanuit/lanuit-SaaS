import { supabase } from '@/lib/supabase'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import ProductoImageGallery from '@/components/ProductoImageGallery'

export const revalidate = 30

export default async function FichaProductoPage({ params }: { params: Promise<{ referencia: string }> }) {
  const { referencia } = await params
  const ref = decodeURIComponent(referencia)

  const { data: p } = await supabase
    .from('productos')
    .select('*')
    .eq('referencia', ref)
    .single()

  if (!p) return notFound()

  // Stock en tiempo real
  const { data: inv } = await supabase
    .from('inventario_resumen')
    .select('cantidad_total, cantidad_reservada, cantidad_disponible')
    .eq('referencia', ref)
    .single()

  // Movimientos recientes
  const { data: movs } = await supabase
    .from('movimientos')
    .select('fecha, tipo_movimiento, cantidad, ubicacion_origen, ubicacion_destino, context')
    .eq('referencia', ref)
    .order('fecha', { ascending: false })
    .limit(8)

  const campo = (label: string, value: any, mono = false) => (
    <div key={label}>
      <p className="text-xs text-zinc-500 mb-0.5">{label}</p>
      <p className={`text-sm text-white ${mono ? 'font-mono' : ''}`}>
        {value !== null && value !== undefined && value !== '' ? String(value) : '—'}
      </p>
    </div>
  )

  return (
    <div className="space-y-6 max-w-5xl">

      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-sm text-zinc-500">
        <Link href="/productos" className="hover:text-amber-400 transition-colors">Maestro</Link>
        <span>/</span>
        <span className="text-white font-mono">{p.referencia}</span>
      </div>

      {/* Header */}
      <div className="grid grid-cols-3 gap-6">

        {/* Imagen — galería con navegación si hay imagen de dimensiones */}
        <div className="col-span-1">
          <ProductoImageGallery
            imagenUrl={p.imagen_url ?? null}
            imagenDimensionesUrl={p.imagen_dimensiones_url ?? null}
            referencia={p.referencia}
          />
        </div>

        {/* Info principal */}
        <div className="col-span-2 space-y-4">
          <div>
            <div className="flex items-center gap-3 flex-wrap">
              <h1 className="text-2xl font-bold text-white font-mono">{p.referencia}</h1>
              {p.marca && (
                <span className="bg-blue-500/15 text-blue-300 border border-blue-500/20 px-2 py-0.5 rounded text-sm">
                  {p.marca}
                </span>
              )}
              <span className={`px-2 py-0.5 rounded-full text-xs ${p.activo ? 'bg-green-500/20 text-green-400' : 'bg-zinc-800 text-zinc-400'}`}>
                {p.activo ? 'Activo' : 'Inactivo'}
              </span>
            </div>
            <p className="text-zinc-300 mt-1 text-lg">{p.descripcion ?? '—'}</p>
            {p.linea && <p className="text-zinc-500 text-sm mt-0.5">{p.linea}{p.sublinea ? ` › ${p.sublinea}` : ''}</p>}
          </div>

          {/* Cards de stock */}
          <div className="grid grid-cols-3 gap-3">
            {[
              { label: 'Stock total',     value: Number(inv?.cantidad_total      ?? 0), color: 'text-white' },
              { label: 'Reservado',       value: Number(inv?.cantidad_reservada  ?? 0), color: 'text-yellow-400' },
              { label: 'Disponible',      value: Number(inv?.cantidad_disponible ?? 0), color: Number(inv?.cantidad_disponible ?? 0) > 0 ? 'text-green-400' : 'text-red-400' },
            ].map(c => (
              <div key={c.label} className="bg-zinc-950 border border-zinc-800 rounded-lg p-3 text-center">
                <p className={`text-2xl font-bold ${c.color}`}>{c.value.toLocaleString()}</p>
                <p className="text-xs text-zinc-500 mt-0.5">{c.label}</p>
              </div>
            ))}
          </div>

          {/* Precios */}
          <div className="grid grid-cols-3 gap-3">
            {[
              { label: 'Costo unitario',  value: p.costo_unitario  ? `$${Number(p.costo_unitario).toLocaleString()} ${p.moneda ?? ''}` : '—' },
              { label: 'Costo promedio',  value: p.costo_promedio  ? `$${Number(p.costo_promedio).toLocaleString()} ${p.moneda ?? ''}` : '—' },
              { label: 'Precio de venta', value: p.precio_venta    ? `$${Number(p.precio_venta).toLocaleString()} ${p.moneda ?? ''}` : '—' },
            ].map(c => (
              <div key={c.label} className="bg-zinc-950 border border-zinc-800 rounded-lg p-3">
                <p className="text-xs text-zinc-500 mb-0.5">{c.label}</p>
                <p className="text-sm font-semibold text-white">{c.value}</p>
              </div>
            ))}
          </div>

          {/* URL proveedor */}
          {p.url_proveedor && (
            <div className="bg-zinc-950 border border-zinc-800 rounded-lg px-4 py-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs text-zinc-500 mb-0.5">Ficha técnica / proveedor</p>
                <p className="text-xs text-zinc-400 truncate" title={p.url_proveedor}>{p.url_proveedor}</p>
              </div>
              <a
                href={p.url_proveedor}
                target="_blank"
                rel="noopener noreferrer"
                className="shrink-0 flex items-center gap-1.5 px-3 py-1.5 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 text-amber-400 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap">
                🔗 Ver proveedor ↗
              </a>
            </div>
          )}
        </div>
      </div>

      {/* Detalle completo */}
      <div className="grid grid-cols-2 gap-4">

        {/* Datos generales */}
        <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-5">
          <h2 className="text-sm font-semibold text-zinc-400 uppercase mb-4">Datos generales</h2>
          <div className="grid grid-cols-2 gap-y-4 gap-x-6">
            {campo('ID Producto',         p.id_producto,         true)}
            {campo('Tipo de producto',    p.tipo_producto)}
            {campo('Unidad de medida',    p.unidad_medida)}
            {campo('Moneda',              p.moneda)}
            {campo('Código de barras',    p.codigo_barras,       true)}
            {campo('Peso / Volumen',      p.peso_volumen)}
          </div>
        </div>

        {/* Abastecimiento */}
        <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-5">
          <h2 className="text-sm font-semibold text-zinc-400 uppercase mb-4">Abastecimiento</h2>
          <div className="grid grid-cols-2 gap-y-4 gap-x-6">
            {campo('País de origen',      p.pais_origen)}
            {campo('Tipo abastecimiento', p.tipo_abastecimiento)}
            {campo('Lead time (días)',    p.lead_time_dias)}
            {campo('MOQ',                 p.moq)}
            {campo('Stock mínimo',        p.stock_min)}
            {campo('Stock máximo',        p.stock_max)}
            {campo('Stock de seguridad',  p.stock_seguridad)}
            {campo('Permite negativo',    p.permite_negativo ? 'Sí' : 'No')}
          </div>
        </div>

        {/* Fechas */}
        <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-5">
          <h2 className="text-sm font-semibold text-zinc-400 uppercase mb-4">Registro</h2>
          <div className="grid grid-cols-2 gap-y-4 gap-x-6">
            {campo('Fecha de creación',       p.fecha_creacion       ? new Date(p.fecha_creacion).toLocaleString('es-CO') : null)}
            {campo('Última actualización',    p.fecha_actualizacion  ? new Date(p.fecha_actualizacion).toLocaleString('es-CO') : null)}
          </div>
        </div>

        {/* Movimientos recientes */}
        <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-zinc-400 uppercase">Últimos movimientos</h2>
            <Link href={`/inventario/kardex?ref=${encodeURIComponent(p.referencia)}`}
              className="text-[10px] text-amber-400 hover:text-amber-300 font-semibold transition-colors">
              Ver Kardex →
            </Link>
          </div>
          {(!movs || movs.length === 0) ? (
            <p className="text-zinc-500 text-sm">Sin movimientos registrados</p>
          ) : (
            <div className="space-y-2">
              {movs.map((m, i) => (
                <div key={i} className="flex items-center justify-between text-xs border-b border-zinc-800 pb-2 last:border-0">
                  <div>
                    <span className={`px-1.5 py-0.5 rounded text-xs mr-2 ${
                      m.tipo_movimiento === 'ENTRADA'   ? 'bg-green-500/20 text-green-400' :
                      m.tipo_movimiento === 'SALIDA'    ? 'bg-red-500/20 text-red-400' :
                      m.tipo_movimiento === 'TRASLADO'  ? 'bg-blue-500/20 text-blue-400' :
                      'bg-zinc-800 text-zinc-400'
                    }`}>
                      {m.tipo_movimiento}
                    </span>
                    <span className="text-zinc-400">{m.fecha}</span>
                  </div>
                  <span className="text-white font-semibold">{Number(m.cantidad).toLocaleString()}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Acciones de pie */}
      <div className="flex items-center gap-3">
        <Link href="/productos"
          className="inline-flex items-center gap-2 text-sm text-zinc-400 hover:text-white border border-zinc-700 hover:border-zinc-500 rounded-lg px-4 py-2 transition-colors">
          ← Volver al Maestro
        </Link>
        <Link href={`/inventario/kardex?ref=${encodeURIComponent(p.referencia)}`}
          className="inline-flex items-center gap-2 text-sm text-amber-400 hover:text-amber-300 border border-amber-500/30 hover:border-amber-400/60 bg-amber-500/10 hover:bg-amber-500/15 rounded-lg px-4 py-2 transition-colors">
          📋 Ver Kardex
        </Link>
      </div>

    </div>
  )
}
