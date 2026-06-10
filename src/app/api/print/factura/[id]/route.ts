import { supabase } from '@/lib/supabase'
import { NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

function fmt(v: number) {
  return '$ ' + v.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })
}

function localDate(iso: string | null) {
  if (!iso) return '—'
  const d = new Date(iso)
  return d.toLocaleDateString('es-CO', { day: '2-digit', month: 'long', year: 'numeric' })
}

function esc(s: string | null | undefined) {
  if (!s) return '—'
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

const ESTADO_LABEL: Record<string, string> = {
  Borrador:              'BORRADOR',
  Emitida:               'FACTURA EMITIDA',
  'Parcialmente Pagada': 'PARCIALMENTE PAGADA',
  Pagada:                'PAGADA',
  Vencida:               'VENCIDA',
  Anulada:               'ANULADA',
}

const ESTADO_COLOR: Record<string, string> = {
  Borrador:              '#6b7280',
  Emitida:               '#3b82f6',
  'Parcialmente Pagada': '#f59e0b',
  Pagada:                '#10b981',
  Vencida:               '#ef4444',
  Anulada:               '#374151',
}

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params

  // ── Factura principal ──
  const { data: factura, error } = await supabase
    .from('facturas')
    .select('*, pedido:pedidos(numero_fsm, nombre_proyecto), cotizacion:cotizaciones(numero_cotizacion)')
    .eq('id', id)
    .single()

  if (error || !factura) {
    return NextResponse.json({ error: 'Factura no encontrada' }, { status: 404 })
  }

  // ── Cliente ──
  const { data: cliente } = factura.cliente_id
    ? await supabase.from('terceros').select('nombre, nit, tipo_identificacion, identificacion, direccion, ciudad, telefono, email').eq('id', factura.cliente_id).single()
    : { data: null }

  // ── Líneas ──
  const { data: lineasRaw } = await supabase
    .from('facturas_detalle')
    .select('*')
    .eq('factura_id', id)
    .order('orden', { ascending: true })

  const lineas = lineasRaw ?? []

  // ── Cuotas ──
  const { data: cuotas } = await supabase
    .from('facturas_cuotas')
    .select('numero_cuota, fecha_vencimiento, valor, estado, valor_pagado')
    .eq('factura_id', id)
    .order('numero_cuota', { ascending: true })

  // ── Anticipos aplicados ──
  const { data: anticipos } = await supabase
    .from('facturas_anticipos')
    .select('monto, descripcion')
    .eq('factura_id', id)

  // ── Comercial ──
  const { data: comercialData } = factura.comercial
    ? await supabase.from('comerciales').select('nombre, cargo, telefono').ilike('nombre', factura.comercial.trim()).limit(1).maybeSingle()
    : { data: null }

  // ── Resolución vigente ──
  const { data: resolucion } = await supabase
    .from('resoluciones_facturacion')
    .select('numero_resolucion, fecha_resolucion, prefijo, rango_desde, rango_hasta, fecha_vigencia_hasta')
    .eq('activa', true)
    .order('fecha_resolucion', { ascending: false })
    .limit(1)
    .maybeSingle()

  const estadoColor = ESTADO_COLOR[factura.estado] ?? '#6b7280'
  const estadoLabel = ESTADO_LABEL[factura.estado] ?? factura.estado

  // ── Filas de líneas ──
  const filas = lineas.map((l: any, idx: number) => `
    <tr>
      <td style="padding:7px 8px;text-align:center;color:#888;">${idx + 1}</td>
      <td style="padding:7px 8px;font-family:monospace;color:#C9A84C;font-size:8pt;">${esc(l.referencia)}</td>
      <td style="padding:7px 8px;color:#333;">${esc(l.descripcion)}</td>
      <td style="padding:7px 8px;text-align:center;font-weight:600;">${l.cantidad}</td>
      <td style="padding:7px 8px;text-align:right;">${fmt(l.precio_unitario)}</td>
      ${l.descuento_pct > 0
        ? `<td style="padding:7px 8px;text-align:center;color:#e11d48;">${l.descuento_pct}%</td>`
        : `<td style="padding:7px 8px;text-align:center;color:#bbb;">—</td>`}
      <td style="padding:7px 8px;text-align:right;font-weight:700;color:#C9A84C;">${fmt(l.valor_neto)}</td>
    </tr>`).join('')

  // ── Sección cuotas ──
  const cuotasHtml = cuotas && cuotas.length > 1 ? `
    <div style="margin-top:16px;">
      <div style="background:#111;color:#C9A84C;padding:6px 12px;border-radius:6px 6px 0 0;font-size:7.5pt;font-weight:700;text-transform:uppercase;letter-spacing:0.5px;">
        Plan de Cuotas
      </div>
      <table style="margin-bottom:0;">
        <thead>
          <tr>
            <th class="center" style="width:50px;">#</th>
            <th class="left">Vencimiento</th>
            <th class="right">Valor</th>
            <th class="right">Pagado</th>
            <th class="center">Estado</th>
          </tr>
        </thead>
        <tbody>
          ${(cuotas ?? []).map((c: any) => `
          <tr>
            <td style="padding:6px 8px;text-align:center;">${c.numero_cuota}</td>
            <td style="padding:6px 8px;">${localDate(c.fecha_vencimiento)}</td>
            <td style="padding:6px 8px;text-align:right;font-weight:600;">${fmt(c.valor)}</td>
            <td style="padding:6px 8px;text-align:right;color:#10b981;">${fmt(c.valor_pagado ?? 0)}</td>
            <td style="padding:6px 8px;text-align:center;">
              <span style="font-size:7pt;padding:2px 7px;border-radius:4px;font-weight:600;
                background:${c.estado === 'Pagada' ? '#10b98122' : c.estado === 'Vencida' ? '#ef444422' : '#f59e0b22'};
                color:${c.estado === 'Pagada' ? '#10b981' : c.estado === 'Vencida' ? '#ef4444' : '#f59e0b'};">
                ${c.estado}
              </span>
            </td>
          </tr>`).join('')}
        </tbody>
      </table>
    </div>` : ''

  // ── Anticipos HTML ──
  const anticiposHtml = anticipos && anticipos.length > 0 ? `
    ${(anticipos).map((a: any) => `
    <div style="display:flex;justify-content:space-between;padding:7px 16px;border-bottom:1px solid #f0f0f0;font-size:9pt;color:#10b981;">
      <span>Anticipo: ${esc(a.descripcion)}</span>
      <span style="font-weight:600;">-${fmt(Number(a.monto))}</span>
    </div>`).join('')}` : ''

  // ── Resolución legal ──
  const resolucionHtml = resolucion ? `
    <div style="margin-top:14px;padding:8px 12px;background:#fffbf0;border:1px solid #C9A84C33;border-radius:6px;font-size:7.5pt;color:#666;line-height:1.6;">
      <span style="font-weight:700;color:#C9A84C;">Autorización DIAN:</span>
      Resolución No. ${esc(resolucion.numero_resolucion)} del ${localDate(resolucion.fecha_resolucion)},
      rango ${esc(String(resolucion.rango_desde))} al ${esc(String(resolucion.rango_hasta))},
      vigente hasta ${localDate(resolucion.fecha_vigencia_hasta)}.
    </div>` : ''

  const nit_cliente = cliente
    ? `${esc(cliente.tipo_identificacion ?? 'NIT')} ${esc(cliente.identificacion ?? cliente.nit ?? '')}`
    : '—'

  const html = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <title>Factura ${esc(factura.numero_factura)}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: Arial, sans-serif; background: #fff; color: #111; font-size: 9pt; }
    @page { size: letter portrait; margin: 15mm 18mm; }
    @media print { .no-print { display: none !important; } }
    .pagina { max-width: 720px; margin: 0 auto; padding: 24px 0; }
    table { border-collapse: collapse; width: 100%; border: 0.3px solid #bbb; }
    th {
      background: #111; color: #C9A84C; padding: 7px 8px;
      font-size: 7.5pt; text-transform: uppercase; letter-spacing: 0.4px;
      border: 0.3px solid #bbb;
    }
    td { border: 0.3px solid #bbb; }
    th.right { text-align: right; }
    th.left  { text-align: left; }
    th.center { text-align: center; }
    tbody tr:nth-child(even) { background: #fafafa; }
  </style>
</head>
<body>

<div class="no-print" style="position:fixed;top:16px;right:16px;display:flex;gap:8px;z-index:100;">
  <button onclick="window.print()"
    style="padding:8px 18px;background:#C9A84C;color:#000;border:none;border-radius:8px;font-size:13px;font-weight:700;cursor:pointer;">
    🖨️ Imprimir / Guardar PDF
  </button>
  <button onclick="window.close()"
    style="padding:8px 14px;background:#222;color:#ccc;border:1px solid #444;border-radius:8px;font-size:13px;cursor:pointer;">
    ✕ Cerrar
  </button>
</div>

<div class="pagina">

  <!-- Encabezado -->
  <div style="display:flex;align-items:flex-start;justify-content:space-between;border-bottom:3px solid #C9A84C;padding-bottom:12px;margin-bottom:18px;">
    <div>
      <img src="https://tpcrxteodhysjrrdipoy.supabase.co/storage/v1/object/public/Logos%20Nauit/Logo%20Claro%20La%20Nuit.jpg"
        alt="La Nuit" style="height:52px;width:auto;display:block;margin-bottom:6px;" />
      <div style="font-size:7.5pt;color:#666;line-height:1.7;">
        <div>La Nuit · NIT 901.234.567-0</div>
        <div>Cra 9 # 77-67, Bogotá D.C.</div>
        <div>Tel: +57 (1) 317 4370 · info@lanuit.net.co</div>
      </div>
    </div>
    <div style="text-align:right;line-height:1.7;">
      <div style="font-size:7.5pt;font-weight:700;color:#888;text-transform:uppercase;letter-spacing:1px;margin-bottom:2px;">Factura de Venta</div>
      <div style="font-size:16pt;font-weight:700;color:#C9A84C;font-family:monospace;">${esc(factura.numero_factura)}</div>
      <div style="margin-top:4px;">
        <span style="display:inline-block;padding:3px 10px;border-radius:4px;font-size:7.5pt;font-weight:700;background:${estadoColor}22;color:${estadoColor};border:1px solid ${estadoColor}44;">
          ${estadoLabel}
        </span>
      </div>
      <div style="font-size:8pt;color:#555;margin-top:6px;"><span style="color:#888;">Emisión:</span> ${localDate(factura.fecha_emision)}</div>
      ${factura.fecha_vencimiento ? `<div style="font-size:8pt;color:#555;"><span style="color:#888;">Vencimiento:</span> ${localDate(factura.fecha_vencimiento)}</div>` : ''}
      ${factura.condiciones_pago ? `<div style="font-size:8pt;color:#555;"><span style="color:#888;">Condiciones:</span> ${esc(factura.condiciones_pago)}</div>` : ''}
    </div>
  </div>

  <!-- Cliente + Referencias -->
  <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:18px;">
    <div style="padding:10px 14px;background:#f9f9f9;border:1px solid #eee;border-radius:8px;">
      <div style="font-size:7pt;color:#C9A84C;font-weight:700;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:6px;">Facturar a</div>
      <div style="font-size:10pt;font-weight:700;color:#111;">${esc(cliente?.nombre)}</div>
      <div style="font-size:8.5pt;color:#555;margin-top:2px;">${nit_cliente}</div>
      ${cliente?.direccion ? `<div style="font-size:8pt;color:#777;margin-top:2px;">${esc(cliente.direccion)}${cliente.ciudad ? `, ${esc(cliente.ciudad)}` : ''}</div>` : ''}
      ${cliente?.telefono ? `<div style="font-size:8pt;color:#777;">${esc(cliente.telefono)}</div>` : ''}
      ${cliente?.email ? `<div style="font-size:8pt;color:#777;">${esc(cliente.email)}</div>` : ''}
    </div>
    <div style="padding:10px 14px;background:#f9f9f9;border:1px solid #eee;border-radius:8px;">
      <div style="font-size:7pt;color:#C9A84C;font-weight:700;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:6px;">Proyecto</div>
      <div style="font-size:9.5pt;font-weight:700;color:#111;">${esc(factura.pedido?.nombre_proyecto ?? factura.cotizacion?.nombre_proyecto ?? '—')}</div>
      ${factura.pedido?.numero_fsm ? `<div style="font-size:8pt;color:#555;margin-top:3px;"><span style="color:#888;">FSM:</span> <span style="font-family:monospace;color:#C9A84C;">${esc(factura.pedido.numero_fsm)}</span></div>` : ''}
      ${factura.cotizacion?.numero_cotizacion ? `<div style="font-size:8pt;color:#555;"><span style="color:#888;">Cotización:</span> <span style="font-family:monospace;">${esc(factura.cotizacion.numero_cotizacion)}</span></div>` : ''}
      ${factura.comercial ? `<div style="font-size:8pt;color:#555;margin-top:3px;"><span style="color:#888;">Comercial:</span> ${esc(factura.comercial)}</div>` : ''}
      ${factura.moneda_origen !== 'COP' ? `<div style="font-size:8pt;color:#555;"><span style="color:#888;">Moneda:</span> ${esc(factura.moneda_origen)} · TRM ${Number(factura.trm_aplicada).toLocaleString('es-CO')}</div>` : ''}
    </div>
  </div>

  <!-- Tabla de líneas -->
  <table style="margin-bottom:18px;font-size:8.5pt;">
    <thead>
      <tr>
        <th class="center" style="width:28px;">#</th>
        <th class="left" style="width:90px;">Referencia</th>
        <th class="left">Descripción</th>
        <th class="center" style="width:40px;">Cant.</th>
        <th class="right" style="width:100px;">V. Unitario</th>
        <th class="center" style="width:48px;">Desc.%</th>
        <th class="right" style="width:110px;">Subtotal</th>
      </tr>
    </thead>
    <tbody>
      ${filas}
    </tbody>
  </table>

  <!-- Totales -->
  <div style="display:flex;justify-content:flex-end;margin-bottom:16px;">
    <div style="min-width:300px;border:1px solid #eee;border-radius:8px;overflow:hidden;">
      <div style="display:flex;justify-content:space-between;padding:7px 16px;border-bottom:1px solid #f0f0f0;font-size:9pt;color:#555;">
        <span>Subtotal</span><span style="font-weight:600;color:#111;">${fmt(factura.subtotal)}</span>
      </div>
      ${factura.descuento_pct > 0 ? `
      <div style="display:flex;justify-content:space-between;padding:7px 16px;border-bottom:1px solid #f0f0f0;font-size:9pt;color:#e11d48;">
        <span>Descuento ${factura.descuento_pct}%</span><span style="font-weight:600;">-${fmt(factura.descuento_valor)}</span>
      </div>
      <div style="display:flex;justify-content:space-between;padding:7px 16px;border-bottom:1px solid #f0f0f0;font-size:9pt;color:#555;">
        <span>Base gravable</span><span style="font-weight:600;color:#111;">${fmt(factura.subtotal_neto)}</span>
      </div>` : ''}
      <div style="display:flex;justify-content:space-between;padding:7px 16px;border-bottom:1px solid #f0f0f0;font-size:9pt;color:#555;">
        <span>IVA ${factura.iva_pct}%</span><span style="font-weight:600;color:#111;">${fmt(factura.iva_valor)}</span>
      </div>
      ${factura.rte_fuente > 0 ? `
      <div style="display:flex;justify-content:space-between;padding:7px 16px;border-bottom:1px solid #f0f0f0;font-size:8.5pt;color:#f97316;">
        <span>(-) RteFuente</span><span style="font-weight:600;">-${fmt(factura.rte_fuente)}</span>
      </div>` : ''}
      ${factura.rte_iva > 0 ? `
      <div style="display:flex;justify-content:space-between;padding:7px 16px;border-bottom:1px solid #f0f0f0;font-size:8.5pt;color:#f97316;">
        <span>(-) RteIVA</span><span style="font-weight:600;">-${fmt(factura.rte_iva)}</span>
      </div>` : ''}
      ${factura.rte_ica > 0 ? `
      <div style="display:flex;justify-content:space-between;padding:7px 16px;border-bottom:1px solid #f0f0f0;font-size:8.5pt;color:#f97316;">
        <span>(-) RteICA</span><span style="font-weight:600;">-${fmt(factura.rte_ica)}</span>
      </div>` : ''}
      <div style="display:flex;justify-content:space-between;padding:9px 16px;border-bottom:1px solid #f0f0f0;font-size:10pt;font-weight:700;color:#111;">
        <span>Total Neto</span><span>${fmt(factura.total_neto)}</span>
      </div>
      ${anticiposHtml}
      ${factura.anticipos_aplicados > 0 ? `
      <div style="display:flex;justify-content:space-between;padding:7px 16px;border-bottom:1px solid #f0f0f0;font-size:9pt;color:#10b981;">
        <span style="font-weight:600;">Total anticipos</span><span style="font-weight:700;">-${fmt(factura.anticipos_aplicados)}</span>
      </div>` : ''}
      <div style="display:flex;justify-content:space-between;padding:11px 16px;background:#111;color:#C9A84C;font-size:12pt;font-weight:700;">
        <span>SALDO A PAGAR</span><span>${fmt(factura.saldo_pendiente)}</span>
      </div>
    </div>
  </div>

  ${cuotasHtml}

  ${factura.observaciones ? `
  <div style="margin-top:14px;background:#f8f8f8;border:1px solid #eee;border-radius:8px;padding:10px 14px;font-size:8.5pt;color:#444;">
    <div style="font-weight:700;font-size:7.5pt;text-transform:uppercase;color:#888;margin-bottom:4px;letter-spacing:0.5px;">Observaciones</div>
    <div>${esc(factura.observaciones)}</div>
  </div>` : ''}

  ${resolucionHtml}

  <!-- Firma comercial -->
  ${factura.comercial ? `
  <div style="margin-top:24px;padding-top:16px;border-top:1px solid #eee;">
    <div style="font-size:8.5pt;color:#111;line-height:2;">
      <div style="font-weight:700;font-size:9.5pt;">${esc(factura.comercial)}</div>
      <div style="color:#555;">${esc(comercialData?.cargo ?? 'Asesor Comercial')}</div>
      <div style="color:#555;">${esc(comercialData?.telefono ?? '+57 (1) 317 4370')}</div>
    </div>
  </div>` : ''}

  <!-- Footer -->
  <div style="margin-top:20px;border-top:1px solid #ddd;padding-top:10px;text-align:center;font-size:7.5pt;color:#aaa;line-height:1.8;">
    <div>La Nuit &nbsp;·&nbsp; ${esc(factura.numero_factura)} &nbsp;·&nbsp; ${localDate(factura.fecha_emision)}</div>
    <div style="margin-top:4px;">Cra 9 # 77-67, Bogotá. Teléfono +57 (1) 317 4370</div>
    <div>info@lanuit.net.co &nbsp;·&nbsp; lanuit.net.co</div>
  </div>

</div>
</body>
</html>`

  return new Response(html, {
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
  })
}
