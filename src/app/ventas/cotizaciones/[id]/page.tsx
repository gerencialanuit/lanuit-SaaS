import { supabase } from '@/lib/supabase'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import LineasCotizacionTable from '@/components/LineasCotizacionTable'
import EditarCotizacionModal from '@/components/EditarCotizacionModal'
import CondicionesPanel from '@/components/CondicionesPanel'
import AccionesCotizacion from '@/components/AccionesCotizacion'
import HistorialVersiones from '@/components/HistorialVersiones'
import PropuestasPanel from '@/components/PropuestasPanel'
import { actualizarEstadoCotizacion } from '@/app/actions'
import DescuentoEditor from '@/components/DescuentoEditor'
export const revalidate = 30

const ESTADO_STYLES: Record<string, string> = {
  'Borrador':                 'bg-zinc-700 text-zinc-300 border-zinc-600',
  'En Ajuste':                'bg-amber-500/20 text-amber-400 border-amber-500/30',
  'Enviada':                  'bg-blue-500/20 text-blue-400 border-blue-500/30',
  'Aprobada':                 'bg-green-500/20 text-green-400 border-green-500/30',
  'Aprobada Pendiente Anticipo':  'bg-emerald-500/20 text-emerald-400 border-emerald-500/30',
  'Rechazada':                'bg-red-500/20 text-red-400 border-red-500/30',
  'Ajustada':                 'bg-orange-500/20 text-orange-400 border-orange-500/30',
  'Vencida':                  'bg-orange-500/20 text-orange-400 border-orange-500/30',
  'Convertida FSM':               'bg-purple-500/20 text-purple-400 border-purple-500/30',
  'No Elegida':               'bg-zinc-800 text-zinc-500 border-zinc-700',
}

const ESTADOS_MANUALES = ['Borrador', 'En Ajuste', 'Enviada', 'Ajustada', 'Aprobada', 'Aprobada Pendiente Anticipo', 'Rechazada', 'No Elegida', 'Vencida', 'Convertida FSM']

function campo(label: string, value: any) {
  return (
    <div>
      <p className="text-xs text-zinc-500 mb-0.5">{label}</p>
      <p className="text-sm text-white">{value || '—'}</p>
    </div>
  )
}

export default async function CotizacionDetallePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params

  const { data: cot } = await supabase
    .from('cotizaciones')
    .select('*, cliente:terceros(nombre)')
    .eq('id', id)
    .single()

  if (!cot) return notFound()

  // Historial de versiones: buscar toda la familia (raíz + hijos)
  const raizId = cot.cotizacion_raiz_id ?? cot.id
  const { data: versionesData } = await supabase
    .from('cotizaciones')
    .select('id, numero_cotizacion, version, estado, fecha_solicitud, fecha_envio, fecha_aprobacion, fecha_ajuste, motivo_revision, created_at')
    .or(`id.eq.${raizId},cotizacion_raiz_id.eq.${raizId}`)
    .order('version', { ascending: true })

  const versiones       = versionesData ?? []
  const versionActual   = (cot.version as number | null) ?? 1

  // Propuestas del mismo grupo (si existe propuesta_grupo_id)
  const grupoId = cot.propuesta_grupo_id ?? null
  const propuestaNumeroActual = (cot.propuesta_numero as number | null) ?? 1
  let propuestas: any[] = []
  if (grupoId) {
    const { data: propuestasData } = await supabase
      .from('cotizaciones')
      .select('id, numero_cotizacion, propuesta_numero, estado, created_at')
      .or(`id.eq.${grupoId},propuesta_grupo_id.eq.${grupoId}`)
      .order('propuesta_numero', { ascending: true })
    propuestas = propuestasData ?? []
  } else if (propuestaNumeroActual === 1) {
    // Puede ser la primera propuesta que aún no tiene grupo (grupo = su propio id)
    const { data: propuestasData } = await supabase
      .from('cotizaciones')
      .select('id, numero_cotizacion, propuesta_numero, estado, created_at')
      .eq('propuesta_grupo_id', id)
      .order('propuesta_numero', { ascending: true })
    // Si existen hermanas, incluir la actual también
    if (propuestasData && propuestasData.length > 0) {
      propuestas = [
        { id: cot.id, numero_cotizacion: cot.numero_cotizacion, propuesta_numero: 1, estado: cot.estado, created_at: cot.created_at },
        ...propuestasData,
      ]
    }
  }

  // Pre-reservas activas/confirmadas de esta cotización
  const { data: prereservasData } = await supabase
    .from('prereservas_cotizacion')
    .select('id, referencia, cantidad, estado')
    .eq('cotizacion_id', id)
    .in('estado', ['ACTIVA', 'CONFIRMADA'])

  const prereservas       = prereservasData ?? []
  const preConfirmadas    = prereservas.filter(p => p.estado === 'CONFIRMADA')
  const preActivas        = prereservas.filter(p => p.estado === 'ACTIVA')
  const todasConfirmadas  = prereservas.length > 0 && preActivas.length === 0
  const algunaConfirmada  = preConfirmadas.length > 0 && preActivas.length > 0

  const { data: terceros } = await supabase
    .from('terceros')
    .select('id, nombre, comercial')
    .order('nombre')

  const { data: lineasRaw } = await supabase
    .from('cotizaciones_detalle')
    .select('*')
    .eq('cotizacion_id', id)
    .order('lineal', { ascending: true, nullsFirst: false })
    .order('orden')

  // Traer imagen_url, lead_time_dias desde productos + stock desde inventario_resumen
  const referencias = [...new Set((lineasRaw ?? []).map(l => l.referencia))]
  const [{ data: prods }, { data: stockData }] = await Promise.all([
    referencias.length > 0
      ? supabase.from('productos').select('referencia, imagen_url, imagen_dimensiones_url, lead_time_dias').in('referencia', referencias)
      : { data: [] },
    referencias.length > 0
      ? supabase.from('inventario_resumen').select('referencia, cantidad_disponible').in('referencia', referencias)
      : { data: [] },
  ])
  const imgMap:    Record<string, string | null> = Object.fromEntries((prods ?? []).map(p => [p.referencia, p.imagen_url ?? null]))
  const imgDimMap: Record<string, string | null> = Object.fromEntries((prods ?? []).map(p => [p.referencia, p.imagen_dimensiones_url ?? null]))
  const ltMap:     Record<string, number>        = Object.fromEntries((prods ?? []).map(p => [p.referencia, p.lead_time_dias ?? 0]))
  const stockMap:  Record<string, number>        = Object.fromEntries((stockData ?? []).map(s => [s.referencia, s.cantidad_disponible ?? 0]))

  const lineas = (lineasRaw ?? []).map(l => ({
    ...l,
    imagen_url:              imgMap[l.referencia]    ?? null,
    imagen_dimensiones_url:  imgDimMap[l.referencia] ?? null,
    lead_time_dias:          ltMap[l.referencia]     ?? 0,
    stock_disponible:        stockMap[l.referencia]  ?? 0,
  }))

  // Totales banner — usa valor_subtotal guardado o recalcula
  const fmtCOP = (v: number) =>
    new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(v)

  // Fórmula idéntica a LineasCotizacionTable para que el banner coincida
  const subtotalBrutoCot = lineas.reduce((sum, l) => {
    if (l.valor_subtotal != null) return sum + Number(l.valor_subtotal)
    const qt            = Number(l.cantidad || 1)
    const vc            = Number(l.valor_costo  ?? 0)
    const trm           = Number(l.trm          ?? 0)
    const fm            = Number(l.factor_margen ?? 0)
    const pu            = Number(l.precio_unitario ?? 0)
    const costoCop      = vc && trm ? vc * trm : 0
    const vUnitCost     = fm && costoCop ? fm * costoCop : 0
    // Si no hay fórmula de costo, usar precio_unitario directo
    const valorUnitario = vUnitCost || pu
    return sum + valorUnitario * qt
  }, 0)
  // Descuento global de la cotización (campo en header)
  const descuentoPctCot   = Math.min(Math.max(Number(cot.descuento_pct ?? 0), 0), 100)
  const descuentoValorCot = subtotalBrutoCot * (descuentoPctCot / 100)
  const subtotalCot       = subtotalBrutoCot - descuentoValorCot  // base imponible
  const iva19Cot          = subtotalCot * 0.19
  const totalCot          = subtotalCot + iva19Cot

  // TRM promedio por moneda (solo líneas con moneda USD o EUR y trm > 0)
  const lineasUsd = lineas.filter(l => l.moneda === 'USD' && l.trm && Number(l.trm) > 0)
  const lineasEur = lineas.filter(l => l.moneda === 'EUR' && l.trm && Number(l.trm) > 0)
  const trmPromUsd = lineasUsd.length > 0
    ? Math.round(lineasUsd.reduce((s, l) => s + Number(l.trm), 0) / lineasUsd.length)
    : null
  const trmPromEur = lineasEur.length > 0
    ? Math.round(lineasEur.reduce((s, l) => s + Number(l.trm), 0) / lineasEur.length)
    : null
  const fmtTrm = (v: number) =>
    new Intl.NumberFormat('es-CO', { maximumFractionDigits: 0 }).format(v)

  // Disponibilidad — misma lógica que DisponibilidadPanel en CotizacionForm
  const dispActivas   = lineas.filter(l => l.referencia && l.cantidad > 0 && l.stock_disponible !== null && l.stock_disponible !== undefined)
  const dispTotal     = dispActivas.length
  const dispCompletas = dispActivas.filter(l => (l.stock_disponible ?? 0) >= l.cantidad)
  const dispParciales = dispActivas.filter(l => (l.stock_disponible ?? 0) > 0 && (l.stock_disponible ?? 0) < l.cantidad)
  const dispSinStock  = dispActivas.filter(l => (l.stock_disponible ?? 0) <= 0)
  const dispConFalta  = dispActivas.filter(l => (l.stock_disponible ?? 0) < l.cantidad)
  const dispEsTodo    = dispTotal > 0 && dispCompletas.length === dispTotal
  const dispEsParcial = dispCompletas.length > 0 && dispCompletas.length < dispTotal
  const maxLeadTime   = dispConFalta.length > 0
    ? Math.max(...dispConFalta.map(l => l.lead_time_dias ?? 0))
    : 0

  return (
    <div className="space-y-5">

      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-sm text-zinc-500">
        <Link href="/ventas/cotizaciones" className="hover:text-amber-400 transition-colors">Cotizaciones</Link>
        <span>/</span>
        <span className="text-amber-400 font-mono font-semibold">{cot.numero_cotizacion}</span>
      </div>

      {/* Header */}
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-2xl font-bold text-white">{cot.numero_cotizacion}</h1>
            <span className={`px-2 py-0.5 rounded-full text-xs font-semibold border ${ESTADO_STYLES[cot.estado] ?? 'bg-zinc-800 text-zinc-400 border-zinc-700'}`}>
              {cot.estado}
            </span>
            {todasConfirmadas && (
              <span className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border bg-green-500/15 text-green-400 border-green-500/30">
                🔒 P-Reserva confirmada · {preConfirmadas.length} ref{preConfirmadas.length !== 1 ? 's' : ''}
              </span>
            )}
            {algunaConfirmada && (
              <span className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border bg-amber-500/15 text-amber-400 border-amber-500/30">
                🔒 P-Reserva parcial · {preConfirmadas.length}/{prereservas.length} confirmadas
              </span>
            )}
            {!todasConfirmadas && !algunaConfirmada && preActivas.length > 0 && (
              <span className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border bg-violet-500/15 text-violet-400 border-violet-500/30">
                🔒 P-Reserva activa · {preActivas.length} ref{preActivas.length !== 1 ? 's' : ''}
              </span>
            )}
            <span className="text-2xl font-bold text-amber-400 font-mono tracking-tight">
              {fmtCOP(totalCot)}
            </span>
          </div>
          <p className="text-zinc-400 mt-1">{cot.nombre_proyecto}</p>
        </div>

        {/* Acciones contextuales por estado + utilidades */}
        <div className="flex flex-col items-end gap-2">
          {/* Botones de ciclo de vida */}
          <AccionesCotizacion
            id={cot.id}
            estado={cot.estado}
            version={versionActual}
            numeroCotizacion={cot.numero_cotizacion}
            subtotal={subtotalCot}
            iva={iva19Cot}
            total={totalCot}
            fsmAsociadoId={cot.fsm_asociado_id ?? null}
            propuestas={propuestas.length > 1 ? propuestas : undefined}
          />
          {/* Utilidades: PDF + Editar + cambio manual de estado */}
          <div className="flex items-center gap-2 flex-wrap justify-end">
            <a href={`/api/print/cotizacion/${id}`} target="_blank"
              className="flex items-center gap-2 px-3 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white border border-zinc-700 rounded-lg text-sm transition-colors">
              🖨️ PDF
            </a>
            {['Borrador', 'En Ajuste'].includes(cot.estado) && (
              <EditarCotizacionModal cot={cot} terceros={terceros ?? []} />
            )}
          </div>
        </div>
      </div>

      {/* Banner sticky — Subtotal / DTCO / IVA / Total / Disponibilidad */}
      {subtotalBrutoCot > 0 && (
        <div className="sticky top-0 z-30 bg-zinc-950/95 backdrop-blur border-b border-zinc-800 -mx-6 px-6 py-2 flex items-center gap-2 flex-wrap">
          <div className="bg-zinc-900 border border-zinc-700 rounded-lg px-4 py-1.5 text-center">
            <p className="text-[10px] text-zinc-500 uppercase tracking-wider font-medium">Subtotal</p>
            <p className="text-sm font-bold text-white font-mono">{fmtCOP(subtotalBrutoCot)}</p>
          </div>
          {/* DTCO — editable en estados abiertos */}
          <DescuentoEditor
            cotizacionId={cot.id}
            descuentoInicial={descuentoPctCot}
            subtotalBruto={subtotalBrutoCot}
            editable={!['Aprobada', 'Por Aprobar Financiera', 'Rechazada', 'No Elegida', 'Convertida FSM', 'Ajustada'].includes(cot.estado)}
          />
          <div className="bg-zinc-900 border border-zinc-700 rounded-lg px-4 py-1.5 text-center">
            <p className="text-[10px] text-zinc-500 uppercase tracking-wider font-medium">IVA 19%</p>
            <p className="text-sm font-bold text-zinc-300 font-mono">{fmtCOP(iva19Cot)}</p>
          </div>
          <div className="bg-green-500/10 border border-green-500/50 rounded-lg px-4 py-1.5 text-center">
            <p className="text-[10px] text-green-400/80 uppercase tracking-wider font-medium">Total</p>
            <p className="text-base font-bold text-green-400 font-mono">{fmtCOP(totalCot)}</p>
          </div>
          <div className="bg-amber-500/10 border border-amber-500/40 rounded-lg px-4 py-1.5 text-center">
            <p className="text-[10px] text-amber-400/80 uppercase tracking-wider font-medium">Abono mínimo 50%</p>
            <p className="text-base font-bold text-amber-400 font-mono">{fmtCOP(totalCot * 0.5)}</p>
          </div>

          {dispTotal > 0 && (() => {
            const borderColor = dispEsTodo ? 'border-green-500/40' : dispEsParcial ? 'border-yellow-500/40' : 'border-red-500/40'
            const bgColor     = dispEsTodo ? 'bg-green-500/10'     : dispEsParcial ? 'bg-yellow-500/10'     : 'bg-red-500/10'
            const dotColor    = dispEsTodo ? 'bg-green-400'        : dispEsParcial ? 'bg-yellow-400'        : 'bg-red-400'
            const textColor   = dispEsTodo ? 'text-green-400'      : dispEsParcial ? 'text-yellow-400'      : 'text-red-400'
            const label       = dispEsTodo
              ? '100% disponible en inventario'
              : dispEsParcial
              ? 'Disponibilidad parcial'
              : 'Sin disponibilidad en inventario'
            return (
              <div className={`flex items-center gap-3 px-4 py-1.5 rounded-lg border ${bgColor} ${borderColor}`}>
                <span className={`w-2 h-2 rounded-full ${dotColor} shrink-0`} />
                <div>
                  <p className={`text-sm font-semibold ${textColor}`}>{label}</p>
                  <p className="text-[10px] text-zinc-500 leading-tight mt-0.5">
                    {dispCompletas.length}/{dispTotal} referencias con stock suficiente
                    {dispParciales.length > 0 && ` · ${dispParciales.length} parciales`}
                    {dispSinStock.length > 0 && ` · ${dispSinStock.length} sin stock`}
                    {maxLeadTime > 0 && ` · LT ${maxLeadTime} días`}
                  </p>
                </div>
              </div>
            )
          })()}
        </div>
      )}

      {/* Datos del encabezado */}
      <div className="grid grid-cols-2 gap-4">
        <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-5">
          <h2 className="text-xs font-semibold text-zinc-500 uppercase tracking-widest mb-4">Datos de la cotización</h2>
          <div className="grid grid-cols-2 gap-y-4 gap-x-6">
            {campo('Comercial',          cot.comercial_solicita)}
            {campo('Cliente',            cot.cliente?.nombre)}
            {campo('Fecha solicitud',    cot.fecha_solicitud)}
            {campo('Vigencia hasta',     cot.fecha_vigencia)}
            {campo('Entrega estimada',   cot.fecha_entrega_estimada)}
            {campo('Dirección entrega',  cot.direccion_entrega)}
            {campo('Persona recibe',     cot.persona_recibe)}
            {campo('Celular',            cot.numero_celular)}

            {/* TRM promedio — visible solo si hay líneas con moneda extranjera */}
            {(trmPromUsd !== null || trmPromEur !== null) && (
              <div className="col-span-2 pt-2 border-t border-zinc-800">
                <p className="text-xs text-zinc-500 mb-2 uppercase tracking-wider font-medium">TRM Promedio utilizado</p>
                <div className="flex gap-3 flex-wrap">
                  {trmPromUsd !== null && (
                    <div className="flex items-center gap-2 bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-1.5">
                      <span className="text-[11px] text-zinc-500 font-medium">USD</span>
                      <span className="text-sm font-bold text-white font-mono">
                        $ {fmtTrm(trmPromUsd)}
                      </span>
                      {lineasUsd.length > 1 && (
                        <span className="text-[10px] text-zinc-600">({lineasUsd.length} líneas)</span>
                      )}
                    </div>
                  )}
                  {trmPromEur !== null && (
                    <div className="flex items-center gap-2 bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-1.5">
                      <span className="text-[11px] text-zinc-500 font-medium">EUR</span>
                      <span className="text-sm font-bold text-white font-mono">
                        $ {fmtTrm(trmPromEur)}
                      </span>
                      {lineasEur.length > 1 && (
                        <span className="text-[10px] text-zinc-600">({lineasEur.length} líneas)</span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
        <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-5 space-y-4">
          <div>
            <h2 className="text-xs font-semibold text-zinc-500 uppercase tracking-widest mb-3">Observaciones</h2>
            <p className="text-sm text-zinc-300 leading-relaxed">{cot.observaciones || 'Sin observaciones'}</p>
            {cot.fsm_asociado_id && (
              <div className="mt-4 pt-4 border-t border-zinc-800">
                <p className="text-xs text-zinc-500 mb-1">FSM asociado</p>
                <Link href={`/ventas/pedidos/${cot.fsm_asociado_id}`}
                  className="text-amber-400 hover:underline text-sm">
                  Ver pedido FSM →
                </Link>
              </div>
            )}
          </div>
          {/* Encabezado */}
          {cot.encabezado && (
            <div>
              <h2 className="text-xs font-semibold text-zinc-500 uppercase tracking-widest mb-2">Encabezado</h2>
              <p className="text-sm text-zinc-300 leading-relaxed whitespace-pre-line">{cot.encabezado}</p>
            </div>
          )}
          <CondicionesPanel data={cot} />
        </div>
      </div>

      {/* Líneas */}
      <div className="bg-zinc-950 border border-zinc-800 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-zinc-800 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-white">Referencias solicitadas</h2>
          <span className="text-xs text-zinc-500">{lineas?.length ?? 0} líneas</span>
        </div>
        <LineasCotizacionTable
          lineas={lineas ?? []}
          cotizacionId={id}
          cotCreatedAt={cot.created_at ?? ''}
          version={versionActual}
        />
      </div>

      {/* Panel de propuestas — visible si esta cotización tiene hermanas en el mismo grupo */}
      {propuestas.length > 1 && (
        <PropuestasPanel propuestas={propuestas} idActual={id} />
      )}

      {/* Historial de versiones — solo visible si hay más de 1 versión */}
      <HistorialVersiones versiones={versiones as any} idActual={id} />

      <Link href="/ventas/cotizaciones"
        className="inline-flex items-center gap-2 text-sm text-zinc-400 hover:text-white border border-zinc-700 hover:border-zinc-500 rounded-lg px-4 py-2 transition-colors">
        ← Volver a Cotizaciones
      </Link>
    </div>
  )
}
