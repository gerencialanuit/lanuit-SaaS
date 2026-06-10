import { supabase } from '@/lib/supabase'
import { NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

// ── Defaults para condiciones comerciales ────────────────────────────────────
const COND_DEFAULTS: Record<string, string> = {
  validez_oferta:         '15 días calendario',
  liquidacion:            'El valor en pesos colombianos',
  impuestos:              'Valores antes de IVA',
  forma_pago:             'Si la luminaria se encuentra en stock, el pago será del 100%. Si la luminaria es por pedido, se hace el pago del 70% de anticipo para hacer el pedido a fábrica y el 30% restante 10 días antes de la entrega de la mercancía. El valor total de la compra debe ser cancelado antes del despacho de la mercancía. No se harán excepciones.',
  solicitud_mercancias:   'Es importante que el cliente haga llegar vía correo electrónico el comprobante de pago de la mercancía para que La Nuit pueda proceder a hacer los respectivos trámites con las fábricas en Europa. Este correo debe ser el del project manager que está atendiendo el proyecto.',
  tiempo_entrega:         'Por pedido, de 60 a 90 días.\n\nEl cliente reconoce y acepta que La Nuit dispone hasta de 120 hábiles para entregar la mercancía, teniendo en cuenta que la importación puede demorarse por los trámites de ingreso de mercancías al país.\n\nEs posible manejar un envío aéreo para que la mercancía llegue más rápido al país, pero el cliente debe ser quien asuma el 100% del valor de ese envío.',
  garantia_luminaria:     'De 3 a 5 años por defectos de fabricación a partir del momento de entrega del producto.\n\nEs necesario que el cliente envíe fotos del estado de la luminaria, del chip y de la conexión de la misma a la corriente.',
  garantia_bombillo:      '6 meses. Por favor conservar la factura para poder radicar las garantías.',
  instalacion:            'No está incluida.',
  bodegaje:               'Las demoras por aceptación, pago o recepción de la mercancía por parte del cliente en más de 5 días hábiles, generará un costo de bodegaje equivalente a 50,000 pesos m/c diarios por cada día que pase.',
  transporte:             'Está incluido únicamente dentro del casco urbano de la ciudad de Bogotá D.C. Para envíos a otras ciudades el transporte será cancelado contra entrega por el cliente, y el valor del mismo corresponderá a las tablas de envíos por ciudad.\n\nLa Nuit no se hace responsable por los daños que puedan ocasionarse a los productos en situaciones atípicas de transporte y entrega.\n\nEl despacho se programará conforme a las solicitudes del cliente, en términos de dirección y horarios, pero este a su vez debe tener una disponibilidad de 3 horas para recibir la mercancía.\n\nEl transportador dispone de 15 minutos para esperar ser atendido por la persona que recibirá la mercancía.',
  productos_descuento:    'Estos no tienen cambio y cuentan con 2 años de garantía para cualquiera de las marcas.',
  nota:                   'A partir de la aprobación de la presente cotización, La Nuit no acepta cambios o devoluciones.',
  aceptacion_condiciones: 'Las condiciones comerciales previamente establecidas son aceptadas por el cliente quien con la firma de aprobación de la cotización declara haberlas leído, entendido y se compromete a su estricto cumplimiento.',
}

const COND_LABELS: Record<string, string> = {
  validez_oferta:         'Validéz de la Oferta',
  liquidacion:            'Liquidación',
  impuestos:              'Impuestos',
  forma_pago:             'Forma de Pago',
  solicitud_mercancias:   'Solicitud de la Mercancía a Europa',
  tiempo_entrega:         'Tiempo de Entrega',
  garantia_luminaria:     'Garantía de la Luminaria',
  garantia_bombillo:      'Garantía del Bombillo',
  instalacion:            'Instalación',
  bodegaje:               'Bodegaje',
  transporte:             'Transporte',
  productos_descuento:    'Productos en Descuento',
  nota:                   'Nota',
  aceptacion_condiciones: 'Aceptación de Condiciones Comerciales',
}

function condicionesHtml(cot: Record<string, any>): string {
  function cv(key: string) {
    const v = cot[key] ?? COND_DEFAULTS[key] ?? ''
    return esc(v).replace(/\n/g, '<br/>')
  }

  // Fila compacta — 3 columnas
  const filaCompacta = `
    <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px 20px;margin-bottom:12px;">
      ${['validez_oferta','liquidacion','impuestos'].map(k => `
        <div>
          <div style="font-size:7pt;color:#C9A84C;text-transform:uppercase;font-weight:700;letter-spacing:0.4px;margin-bottom:2px;">${COND_LABELS[k]}</div>
          <div style="font-size:8.5pt;color:#222;font-weight:600;">${cv(k)}</div>
        </div>`).join('')}
    </div>`

  // Condiciones de texto largo — 2 columnas
  const claves2col = ['forma_pago','solicitud_mercancias','garantia_bombillo','instalacion',
                      'bodegaje','garantia_luminaria','productos_descuento','nota']
  const filas2col = claves2col.map(k => `
    <div>
      <div style="font-size:7pt;color:#C9A84C;text-transform:uppercase;font-weight:700;letter-spacing:0.4px;margin-bottom:3px;border-bottom:1px solid #eee;padding-bottom:2px;">${COND_LABELS[k]}</div>
      <div style="font-size:8pt;color:#333;line-height:1.45;">${cv(k)}</div>
    </div>`).join('')

  // Ancho completo — tiempo_entrega y transporte
  const filasFullWidth = ['tiempo_entrega','transporte'].map(k => `
    <div style="grid-column:span 2;">
      <div style="font-size:7pt;color:#C9A84C;text-transform:uppercase;font-weight:700;letter-spacing:0.4px;margin-bottom:3px;border-bottom:1px solid #eee;padding-bottom:2px;">${COND_LABELS[k]}</div>
      <div style="font-size:8pt;color:#333;line-height:1.45;">${cv(k)}</div>
    </div>`).join('')

  // Aceptación — full width al final
  const aceptacion = `
    <div style="grid-column:span 2;background:#f5f0e8;border:1px solid #C9A84C44;border-radius:6px;padding:8px 12px;margin-top:4px;">
      <div style="font-size:7pt;color:#C9A84C;text-transform:uppercase;font-weight:700;letter-spacing:0.4px;margin-bottom:3px;">${COND_LABELS['aceptacion_condiciones']}</div>
      <div style="font-size:8pt;color:#333;font-style:italic;">${cv('aceptacion_condiciones')}</div>
    </div>`

  // Nota — full width
  const nota = `
    <div style="grid-column:span 2;background:#fff8f0;border-left:3px solid #C9A84C;padding:6px 10px;margin-top:4px;">
      <div style="font-size:7pt;color:#C9A84C;text-transform:uppercase;font-weight:700;margin-bottom:2px;">${COND_LABELS['nota']}</div>
      <div style="font-size:8pt;color:#333;font-style:italic;font-weight:600;">${cv('nota')}</div>
      <div style="font-size:8pt;color:#cc0000;font-weight:700;margin-top:4px;">No incluye ningún tipo de obra civil ni pintura ni resane de ningún tipo.</div>
    </div>`

  return `
  <div style="page-break-before:always;">
    <!-- Título sección -->
    <div style="background:#111;color:#C9A84C;padding:7px 14px;border-radius:6px 6px 0 0;font-size:8pt;font-weight:700;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:12px;">
      Condiciones Comerciales
    </div>

    ${filaCompacta}

    <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px 24px;font-size:8.5pt;">
      ${filas2col}
      ${filasFullWidth}
      ${nota}
      ${aceptacion}
    </div>
  </div>`
}

function fmt(v: number) {
  return '$ ' + v.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })
}

function localDate(iso: string | null) {
  if (!iso) return '—'
  const [y, m, d] = iso.split('-')
  return `${d}/${m}/${y}`
}

function buildTitle(cot: Record<string, any>): string {
  const num     = cot.numero_cotizacion ?? 'COT'
  const cliente = cot.cliente?.nombre?.trim() ?? ''
  const proyecto = (cot.nombre_proyecto ?? '').trim()
  const fecha   = cot.fecha_solicitud
    ? (() => { const [y,m,d] = cot.fecha_solicitud.split('-'); return `${d}-${m}-${y}` })()
    : ''

  const partes = [num]
  if (cliente)  partes.push(cliente)
  if (proyecto) partes.push(proyecto)
  if (fecha)    partes.push(fecha)

  // Caracteres no permitidos en nombres de archivo: / \ : * ? " < > |
  return partes.join(' — ').replace(/[\/\\:*?"<>|]/g, '-')
}

function esc(s: string | null | undefined) {
  if (!s) return '—'
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params

  const { data: cot, error: cotError } = await supabase
    .from('cotizaciones')
    .select('*, cliente:terceros(nombre)')
    .eq('id', id)
    .single()

  if (cotError || !cot) {
    return NextResponse.json(
      { error: cotError?.message ?? 'No encontrado', id },
      { status: 404 }
    )
  }

  // Buscar datos del comercial en el catálogo
  const { data: comercialData } = cot.comercial_solicita
    ? await supabase
        .from('comerciales')
        .select('nombre, cargo, telefono')
        .ilike('nombre', cot.comercial_solicita.trim())
        .limit(1)
        .maybeSingle()
    : { data: null }

  const { data: lineasRaw } = await supabase
    .from('cotizaciones_detalle')
    .select('*')
    .eq('cotizacion_id', id)
    .order('lineal', { ascending: true, nullsFirst: false })
    .order('orden')

  const referencias = [...new Set((lineasRaw ?? []).map((l: any) => l.referencia))]
  const { data: prods } = referencias.length > 0
    ? await supabase.from('productos').select('referencia, imagen_url, imagen_dimensiones_url').in('referencia', referencias)
    : { data: [] }

  const imgMap: Record<string, string | null> = Object.fromEntries(
    (prods ?? []).map((p: any) => [p.referencia, p.imagen_url ?? null])
  )
  const dimMap: Record<string, string | null> = Object.fromEntries(
    (prods ?? []).map((p: any) => [p.referencia, p.imagen_dimensiones_url ?? null])
  )
  const lineas = (lineasRaw ?? []).map((l: any) => ({
    ...l,
    imagen_url:            imgMap[l.referencia] ?? null,
    imagen_dimensiones_url: dimMap[l.referencia] ?? null,
  }))

  // Ordenar líneas
  const grupos: Record<string, any[]> = {}
  const sinLineal: any[] = []
  lineas.forEach((l: any) => {
    if (l.lineal) { grupos[l.lineal] = [...(grupos[l.lineal] ?? []), l] }
    else sinLineal.push(l)
  })
  const todasEnOrden = [
    ...Object.keys(grupos).sort().flatMap(k => grupos[k]),
    ...sinLineal,
  ]

  // Totales: subtotal bruto por línea → descuento global → base imponible → IVA
  const subtotalBruto = todasEnOrden.reduce((sum: number, l: any) => {
    if (l.valor_subtotal) return sum + l.valor_subtotal
    const p = l.precio_unitario ?? 0
    const d = l.descuento_pct ?? 0
    return sum + l.cantidad * p * (1 - d / 100)
  }, 0)
  const descPct        = Math.min(Math.max(Number(cot.descuento_pct ?? 0), 0), 100)
  const descuentoValor = subtotalBruto * (descPct / 100)
  const subtotal       = subtotalBruto - descuentoValor   // base imponible (valor antes de impuestos)
  const iva            = subtotal * 0.19
  const total          = subtotal + iva

  // Instalación y Reparaciones no llevan columnas de imagen ni dimensiones
  const sinImagenes = cot.tipo_cotizacion === 'Instalacion' || cot.tipo_cotizacion === 'Reparaciones'

  // Filas HTML
  const filas = todasEnOrden.map((l: any, idx: number) => {
    // Precio unitario sin IVA
    const unitSinIVA = l.valor_unitario_antes_iva ?? l.precio_unitario ?? null

    // Subtotal de la línea = unitario × cantidad
    const lineaSubtotal = unitSinIVA != null ? unitSinIVA * l.cantidad : null

    const imgHtml = l.imagen_url
      ? `<img src="${esc(l.imagen_url)}" alt="" style="width:130px;height:130px;object-fit:cover;border-radius:4px;display:block;margin:0 auto;" />`
      : `<div style="width:130px;height:130px;background:#f5f5f5;border-radius:4px;display:flex;align-items:center;justify-content:center;font-size:7pt;color:#bbb;margin:0 auto;">sin foto</div>`

    const dimHtml = l.imagen_dimensiones_url
      ? `<img src="${esc(l.imagen_dimensiones_url)}" alt="" style="width:130px;height:130px;object-fit:contain;border-radius:4px;display:block;margin:0 auto;" />`
      : `<div style="width:130px;height:130px;background:#f5f5f5;border-radius:4px;display:flex;align-items:center;justify-content:center;font-size:7pt;color:#bbb;margin:0 auto;">—</div>`

    const linealHtml = l.lineal
      ? `<span style="display:inline-block;background:#C9A84C22;color:#C9A84C;border:1px solid #C9A84C55;padding:2px 7px;border-radius:4px;font-weight:700;font-size:8pt;">${esc(l.lineal)}</span>`
      : `<span style="color:#aaa;">${idx + 1}</span>`

    return `
      <tr>
        <td style="padding:8px;text-align:center;vertical-align:middle;">${linealHtml}</td>
        ${sinImagenes ? '' : `
        <td style="padding:8px;text-align:center;vertical-align:middle;">${imgHtml}</td>
        <td style="padding:8px;text-align:center;vertical-align:middle;">${dimHtml}</td>`}
        <td style="padding:8px;color:#333;vertical-align:middle;">${esc(l.descripcion)}</td>
        <td style="padding:8px;text-align:center;font-weight:600;vertical-align:middle;">${l.cantidad}</td>
        <td style="padding:8px;text-align:right;vertical-align:middle;">${unitSinIVA != null ? fmt(unitSinIVA) : '—'}</td>
        <td style="padding:8px;text-align:right;font-weight:700;color:#C9A84C;vertical-align:middle;">${lineaSubtotal != null ? fmt(lineaSubtotal) : '—'}</td>
      </tr>`
  }).join('')

  const infoHtml = `
    <div style="font-size:9pt;color:#111;line-height:1.7;">
      <span style="font-size:10pt;font-weight:700;color:#111;">Señores:</span><br/>
      <span style="font-size:9pt;font-weight:700;color:#C9A84C;">${esc(cot.cliente?.nombre)}</span><br/>
      <span style="font-size:10pt;font-weight:700;color:#111;">Proyecto:</span> <span style="font-size:9pt;font-weight:700;color:#C9A84C;">${esc(cot.nombre_proyecto)}</span>
    </div>
    ${cot.encabezado ? `
    <div style="margin-top:10px;padding-top:10px;border-top:1px solid #eee;font-size:9pt;color:#444;line-height:1.7;">
      ${esc(cot.encabezado)}
    </div>` : ''}`

  const html = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${buildTitle(cot as any)}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: Arial, sans-serif;
      background: #fff;
      color: #111;
      font-size: 9pt;
    }
    @page {
      size: letter portrait;
      margin: 15mm 18mm;
    }
    @media print {
      .no-print { display: none !important; }
    }
    .pagina {
      max-width: 720px;
      margin: 0 auto;
      padding: 24px 0;
    }
    table { border-collapse: collapse; width: 100%; border: 0.3px solid #bbb; }
    th {
      background: #111;
      color: #C9A84C;
      padding: 7px 8px;
      text-align: center;
      font-size: 7.5pt;
      text-transform: uppercase;
      letter-spacing: 0.4px;
      border: 0.3px solid #bbb;
    }
    td { border: 0.3px solid #bbb; }
    th.right  { text-align: right; }
    th.left   { text-align: left; }
    th.center { text-align: center; }
    tbody tr:nth-child(even) { background: #fafafa; }
  </style>
</head>
<body>

<!-- Botón imprimir -->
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

  <!-- Encabezado empresa -->
  <div style="display:flex;align-items:center;justify-content:space-between;border-bottom:3px solid #C9A84C;padding-bottom:12px;margin-bottom:18px;">
    <div>
      <img src="https://tpcrxteodhysjrrdipoy.supabase.co/storage/v1/object/public/Logos%20Nauit/Logo%20Claro%20La%20Nuit.jpg"
        alt="La Nuit" style="height:52px;width:auto;display:block;" />
    </div>
    <div style="text-align:right;line-height:1.6;">
      <div style="font-size:14pt;font-weight:700;color:#C9A84C;font-family:monospace;">${esc(cot.numero_cotizacion)}</div>
      <div style="font-size:8.5pt;color:#555;margin-top:2px;"><span style="color:#888;">Fecha:</span> ${localDate(cot.fecha_solicitud)}</div>
      <div style="font-size:8.5pt;color:#555;"><span style="color:#888;">Vigencia:</span> ${localDate(cot.fecha_vigencia)}</div>
    </div>
  </div>

  <!-- Info cotización -->
  <div style="background:#fff;border-radius:8px;padding:8px 0;border:1px solid #fff;margin-bottom:18px;">
    ${infoHtml}
  </div>

  <!-- Tabla de referencias -->
  <table style="margin-bottom:18px;font-size:8.5pt;">
    <thead>
      <tr>
        <th class="center" style="width:52px;">Lineal</th>
        ${sinImagenes ? '' : `
        <th class="center" style="width:146px;">Imagen</th>
        <th class="center" style="width:146px;">Dimensiones</th>`}
        <th>Descripción</th>
        <th class="center" style="width:44px;">Cant.</th>
        <th class="right" style="width:100px;">V. Unit.</th>
        <th class="right" style="width:110px;">V. Subtotal</th>
      </tr>
    </thead>
    <tbody>
      ${filas}
    </tbody>
  </table>

  <!-- Totales -->
  <div style="display:flex;justify-content:flex-end;margin-bottom:20px;">
    <div style="min-width:280px;border:1px solid #eee;border-radius:8px;overflow:hidden;">
      <div style="display:flex;justify-content:space-between;padding:7px 16px;border-bottom:1px solid #f0f0f0;font-size:9pt;color:#555;">
        <span>Subtotal</span><span style="font-weight:600;color:#111;">${fmt(subtotalBruto)}</span>
      </div>
      ${descPct > 0 ? `
      <div style="display:flex;justify-content:space-between;padding:7px 16px;border-bottom:1px solid #f0f0f0;font-size:9pt;color:#e11d48;">
        <span>DTCO ${descPct}%</span><span style="font-weight:600;">-${fmt(descuentoValor)}</span>
      </div>
      <div style="display:flex;justify-content:space-between;padding:7px 16px;border-bottom:1px solid #f0f0f0;font-size:9pt;color:#555;">
        <span>Subtotal / DTCO</span><span style="font-weight:600;color:#111;">${fmt(subtotal)}</span>
      </div>` : ''}
      <div style="display:flex;justify-content:space-between;padding:7px 16px;border-bottom:1px solid #f0f0f0;font-size:9pt;color:#555;">
        <span>IVA 19%</span><span style="font-weight:600;color:#111;">${fmt(iva)}</span>
      </div>
      <div style="display:flex;justify-content:space-between;padding:11px 16px;background:#111;color:#C9A84C;font-size:11pt;font-weight:700;">
        <span>TOTAL</span><span>${fmt(total)}</span>
      </div>
    </div>
  </div>

  ${cot.observaciones ? `
  <!-- Observaciones -->
  <div style="background:#f8f8f8;border:1px solid #eee;border-radius:8px;padding:10px 14px;margin-bottom:14px;font-size:8.5pt;color:#444;">
    <div style="font-weight:700;font-size:7.5pt;text-transform:uppercase;color:#888;margin-bottom:5px;letter-spacing:0.5px;">Observaciones</div>
    <div>${esc(cot.observaciones)}</div>
  </div>` : ''}

  <!-- Condiciones comerciales -->
  ${condicionesHtml(cot as any)}

  <!-- Firma del comercial -->
  ${cot.comercial_solicita ? `
  <div style="margin-top:24px;padding-top:16px;border-top:1px solid #eee;min-width:220px;">
    <div style="font-size:8.5pt;color:#111;line-height:2;white-space:nowrap;">
      <div style="font-weight:700;font-size:9.5pt;">${esc(cot.comercial_solicita)}</div>
      <div style="color:#555;">${esc(comercialData?.cargo ?? 'Asesor Comercial')}</div>
      <div style="color:#555;">${esc(comercialData?.telefono ?? '+57 (1) 317 4370')}</div>
    </div>
  </div>` : ''}

  <!-- Footer -->
  <div style="margin-top:20px;border-top:1px solid #ddd;padding-top:10px;text-align:center;font-size:7.5pt;color:#aaa;line-height:1.8;">
    <div>La Nuit &nbsp;·&nbsp; ${esc(cot.numero_cotizacion)} &nbsp;·&nbsp; Válido hasta ${localDate(cot.fecha_vigencia)}</div>
    <div style="margin-top:4px;">La Nuit Cra 9 # 77-67, Bogotá. Teléfono +57 (1) 317 4370</div>
    <div>Contacto: info@lanuit.net.co &nbsp;·&nbsp; http://lanuit.net.co/</div>
  </div>

</div>
</body>
</html>`

  return new Response(html, {
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
  })
}
