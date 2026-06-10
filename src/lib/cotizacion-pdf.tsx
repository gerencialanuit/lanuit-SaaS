import {
  Document, Page, Text, View, StyleSheet, Image, Font,
} from '@react-pdf/renderer'

// ── Estilos ──────────────────────────────────────────────────────────────────
const S = StyleSheet.create({
  page:        { fontFamily: 'Helvetica', fontSize: 8, color: '#1a1a1a', padding: '18mm 16mm' },
  // Header
  header:      { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', borderBottom: '2px solid #C9A84C', paddingBottom: 8, marginBottom: 12 },
  logo:        { fontSize: 20, fontFamily: 'Helvetica-Bold', color: '#C9A84C', letterSpacing: 1 },
  logoSub:     { fontSize: 7, color: '#888', marginTop: 2 },
  numCot:      { fontSize: 13, fontFamily: 'Helvetica-Bold', color: '#111', textAlign: 'right' },
  estadoBadge: { fontSize: 7, color: '#C9A84C', borderColor: '#C9A84C', border: '1px solid #C9A84C', borderRadius: 10, paddingHorizontal: 6, paddingVertical: 2, marginTop: 4, alignSelf: 'flex-end' },
  // Info
  infoBox:     { backgroundColor: '#f8f8f8', border: '1px solid #eee', borderRadius: 4, padding: 10, marginBottom: 10 },
  infoGrid:    { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  infoItem:    { width: '45%' },
  infoLabel:   { fontSize: 6.5, color: '#888', textTransform: 'uppercase', marginBottom: 1 },
  infoVal:     { fontSize: 8, fontFamily: 'Helvetica-Bold', color: '#111' },
  // Tabla
  tableHead:   { flexDirection: 'row', backgroundColor: '#111', color: '#C9A84C', padding: '5px 4px' },
  tableRow:    { flexDirection: 'row', borderBottom: '0.5px solid #eee', padding: '5px 4px' },
  tableRowAlt: { flexDirection: 'row', borderBottom: '0.5px solid #eee', padding: '5px 4px', backgroundColor: '#fafafa' },
  thText:      { fontSize: 6.5, fontFamily: 'Helvetica-Bold', color: '#C9A84C', textTransform: 'uppercase' },
  tdText:      { fontSize: 7.5, color: '#222' },
  // Totales
  totalBox:    { alignItems: 'flex-end', marginBottom: 12, marginTop: 4 },
  totalInner:  { border: '1px solid #eee', borderRadius: 4, overflow: 'hidden', minWidth: 200 },
  totalRow:    { flexDirection: 'row', justifyContent: 'space-between', padding: '5px 10px', borderBottom: '0.5px solid #f0f0f0' },
  totalFinal:  { flexDirection: 'row', justifyContent: 'space-between', padding: '7px 10px', backgroundColor: '#111' },
  totalLabel:  { fontSize: 8, color: '#555' },
  totalVal:    { fontSize: 8, fontFamily: 'Helvetica-Bold', color: '#555' },
  totalLabelF: { fontSize: 9, fontFamily: 'Helvetica-Bold', color: '#C9A84C' },
  totalValF:   { fontSize: 9, fontFamily: 'Helvetica-Bold', color: '#C9A84C' },
  // Obs
  obsBox:      { backgroundColor: '#f8f8f8', border: '1px solid #eee', borderRadius: 4, padding: 8, marginBottom: 8 },
  obsLabel:    { fontSize: 6.5, color: '#888', textTransform: 'uppercase', marginBottom: 3 },
  obsText:     { fontSize: 7.5, color: '#333', lineHeight: 1.4 },
  // Condiciones
  condPage:    { fontFamily: 'Helvetica', fontSize: 7.5, color: '#1a1a1a', padding: '18mm 16mm' },
  condHeader:  { backgroundColor: '#111', padding: '6px 10px', borderRadius: '4px 4px 0 0', marginBottom: 10 },
  condHTitle:  { fontSize: 9, fontFamily: 'Helvetica-Bold', color: '#C9A84C', textTransform: 'uppercase', letterSpacing: 0.5 },
  condGrid3:   { flexDirection: 'row', gap: 16, marginBottom: 12 },
  condItem:    { flex: 1 },
  condLabel:   { fontSize: 6, color: '#C9A84C', textTransform: 'uppercase', fontFamily: 'Helvetica-Bold', marginBottom: 2, borderBottom: '0.5px solid #eee', paddingBottom: 1 },
  condVal:     { fontSize: 7.5, color: '#333', lineHeight: 1.4 },
  condGrid2:   { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  condItem2:   { width: '47%' },
  condItemFull:{ width: '100%' },
  notaBox:     { borderLeft: '2px solid #C9A84C', paddingLeft: 6, marginBottom: 6 },
  aceptBox:    { backgroundColor: '#fdf8ee', border: '1px solid #C9A84C44', borderRadius: 3, padding: 6 },
  // Footer
  footer:      { borderTop: '0.5px solid #ddd', paddingTop: 6, marginTop: 12, textAlign: 'center', fontSize: 6.5, color: '#aaa' },
})

function fmt(v: number) {
  return '$ ' + v.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })
}
function fd(iso: string | null) {
  if (!iso) return '—'
  const [y, m, d] = iso.split('-')
  return `${d}/${m}/${y}`
}

const COND_DEFAULTS: Record<string, string> = {
  validez_oferta:         '15 días calendario',
  liquidacion:            'El valor en pesos colombianos',
  impuestos:              'Valores antes de IVA',
  forma_pago:             'Si la luminaria se encuentra en stock, el pago será del 100%. Si la luminaria es por pedido, se hace el pago del 70% de anticipo para hacer el pedido a fábrica y el 30% restante 10 días antes de la entrega de la mercancía.',
  solicitud_mercancias:   'Es importante que el cliente haga llegar vía correo electrónico el comprobante de pago de la mercancía para que La Nuit pueda proceder a hacer los respectivos trámites con las fábricas en Europa.',
  tiempo_entrega:         'Por pedido, de 60 a 90 días. El cliente reconoce y acepta que La Nuit dispone hasta de 120 hábiles para entregar la mercancía.',
  garantia_luminaria:     'De 3 a 5 años por defectos de fabricación a partir del momento de entrega del producto.',
  garantia_bombillo:      '6 meses. Por favor conservar la factura para poder radicar las garantías.',
  instalacion:            'No está incluida.',
  bodegaje:               'Las demoras por aceptación, pago o recepción de la mercancía por parte del cliente en más de 5 días hábiles, generará un costo de bodegaje equivalente a 50,000 pesos m/c diarios por cada día que pase.',
  transporte:             'Está incluido únicamente dentro del casco urbano de la ciudad de Bogotá D.C. Para envíos a otras ciudades el transporte será cancelado contra entrega por el cliente.',
  productos_descuento:    'Estos no tienen cambio y cuentan con 2 años de garantía para cualquiera de las marcas.',
  nota:                   'A partir de la aprobación de la presente cotización, La Nuit no acepta cambios o devoluciones.',
  aceptacion_condiciones: 'Las condiciones comerciales previamente establecidas son aceptadas por el cliente quien con la firma de aprobación de la cotización declara haberlas leído, entendido y se compromete a su estricto cumplimiento.',
}
const COND_LABELS: Record<string, string> = {
  validez_oferta:'Validez de la Oferta', liquidacion:'Liquidación', impuestos:'Impuestos',
  forma_pago:'Forma de Pago', solicitud_mercancias:'Solicitud de Mercancía a Europa',
  tiempo_entrega:'Tiempo de Entrega', garantia_luminaria:'Garantía de la Luminaria',
  garantia_bombillo:'Garantía del Bombillo', instalacion:'Instalación', bodegaje:'Bodegaje',
  transporte:'Transporte', productos_descuento:'Productos en Descuento',
  nota:'Nota', aceptacion_condiciones:'Aceptación de Condiciones Comerciales',
}

function cv(cot: any, k: string) { return cot[k] ?? COND_DEFAULTS[k] ?? '' }

// ── Documento ────────────────────────────────────────────────────────────────
export function CotizacionPDFDoc({ cot, lineas }: { cot: any; lineas: any[] }) {
  // Subtotal bruto: suma por línea (usa valor_subtotal guardado o recalcula)
  const subtotalBruto = lineas.reduce((s, l) => {
    if (l.valor_subtotal != null) return s + Number(l.valor_subtotal)
    const p = l.precio_unitario ?? 0
    const d = l.descuento_pct  ?? 0
    return s + l.cantidad * p * (1 - d / 100)
  }, 0)
  const descuentoPct   = Math.min(Math.max(Number(cot.descuento_pct ?? 0), 0), 100)
  const descuentoValor = subtotalBruto * (descuentoPct / 100)
  const subtotalNeto   = subtotalBruto - descuentoValor   // base imponible
  const iva19          = subtotalNeto * 0.19
  const total          = subtotalNeto + iva19

  const cols = [
    { label: 'Ítem',        w: '6%',  align: 'center' as const },
    { label: 'Ref.',        w: '12%', align: 'left'   as const },
    { label: 'Descripción', w: '26%', align: 'left'   as const },
    { label: 'Marca',       w: '10%', align: 'left'   as const },
    { label: 'Und.',        w: '6%',  align: 'center' as const },
    { label: 'Cant.',       w: '7%',  align: 'right'  as const },
    { label: 'P. Unit.',    w: '13%', align: 'right'  as const },
    { label: 'Dcto',        w: '7%',  align: 'right'  as const },
    { label: 'Total',       w: '13%', align: 'right'  as const },
  ]

  return (
    <Document>
      {/* ── Página 1: datos + líneas ── */}
      <Page size="LETTER" style={S.page}>

        {/* Header */}
        <View style={S.header}>
          <View>
            <Text style={S.logo}>LUNIX</Text>
            <Text style={S.logoSub}>Lanuit Cloud · Gestión de Inventarios Comercial</Text>
          </View>
          <View>
            <Text style={S.numCot}>{cot.numero_cotizacion}</Text>
            <Text style={S.estadoBadge}>{cot.estado}</Text>
          </View>
        </View>

        {/* Info */}
        <View style={S.infoBox}>
          <View style={S.infoGrid}>
            {[
              ['Cliente',          cot.cliente?.nombre],
              ['Proyecto',         cot.nombre_proyecto],
              ['Comercial',        cot.comercial_solicita],
              ['Fecha solicitud',  fd(cot.fecha_solicitud)],
              ['Vigencia hasta',   fd(cot.fecha_vigencia)],
              ['Entrega estimada', fd(cot.fecha_entrega_estimada)],
              ['Dirección',        cot.direccion_entrega],
              ['Celular',          cot.numero_celular],
            ].filter(([,v]) => v).map(([label, val]) => (
              <View key={label as string} style={S.infoItem}>
                <Text style={S.infoLabel}>{label as string}</Text>
                <Text style={S.infoVal}>{val as string}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* Tabla encabezado */}
        <View style={S.tableHead}>
          {cols.map(c => (
            <Text key={c.label} style={[S.thText, { width: c.w, textAlign: c.align }]}>{c.label}</Text>
          ))}
        </View>

        {/* Filas */}
        {lineas.map((l, i) => {
          const lineaTotal = l.precio_unitario
            ? l.cantidad * l.precio_unitario * (1 - (l.descuento_pct ?? 0) / 100)
            : null
          const Row = i % 2 === 0 ? S.tableRow : S.tableRowAlt
          return (
            <View key={l.id ?? i} style={Row}>
              <Text style={[S.tdText,{width:'6%',textAlign:'center',color:'#C9A84C',fontFamily:'Helvetica-Bold'}]}>{l.lineal ?? i+1}</Text>
              <Text style={[S.tdText,{width:'12%',fontFamily:'Helvetica-Bold',color:'#C9A84C'}]}>{l.referencia}</Text>
              <Text style={[S.tdText,{width:'26%'}]}>{l.descripcion ?? '—'}</Text>
              <Text style={[S.tdText,{width:'10%',color:'#555'}]}>{l.marca ?? '—'}</Text>
              <Text style={[S.tdText,{width:'6%',textAlign:'center'}]}>{l.unidad_medida}</Text>
              <Text style={[S.tdText,{width:'7%',textAlign:'right',fontFamily:'Helvetica-Bold'}]}>{l.cantidad}</Text>
              <Text style={[S.tdText,{width:'13%',textAlign:'right'}]}>{l.precio_unitario ? fmt(l.precio_unitario) : '—'}</Text>
              <Text style={[S.tdText,{width:'7%',textAlign:'right'}]}>{l.descuento_pct ? `${l.descuento_pct}%` : '—'}</Text>
              <Text style={[S.tdText,{width:'13%',textAlign:'right',fontFamily:'Helvetica-Bold',color:'#C9A84C'}]}>{lineaTotal ? fmt(lineaTotal) : '—'}</Text>
            </View>
          )
        })}

        {/* Total */}
        <View style={S.totalBox}>
          <View style={S.totalInner}>
            <View style={S.totalRow}>
              <Text style={S.totalLabel}>Subtotal</Text>
              <Text style={S.totalVal}>{fmt(subtotalBruto)}</Text>
            </View>
            {descuentoPct > 0 && (
              <>
                <View style={S.totalRow}>
                  <Text style={[S.totalLabel, { color: '#e11d48' }]}>DTCO {descuentoPct}%</Text>
                  <Text style={[S.totalVal,   { color: '#e11d48' }]}>-{fmt(descuentoValor)}</Text>
                </View>
                <View style={S.totalRow}>
                  <Text style={S.totalLabel}>Subtotal / DTCO</Text>
                  <Text style={S.totalVal}>{fmt(subtotalNeto)}</Text>
                </View>
              </>
            )}
            <View style={S.totalRow}>
              <Text style={S.totalLabel}>IVA 19%</Text>
              <Text style={S.totalVal}>{fmt(iva19)}</Text>
            </View>
            <View style={S.totalFinal}>
              <Text style={S.totalLabelF}>TOTAL</Text>
              <Text style={S.totalValF}>{fmt(total)}</Text>
            </View>
          </View>
        </View>

        {/* Observaciones */}
        {cot.observaciones && (
          <View style={S.obsBox}>
            <Text style={S.obsLabel}>Observaciones</Text>
            <Text style={S.obsText}>{cot.observaciones}</Text>
          </View>
        )}

        {/* Footer */}
        <View style={S.footer}>
          <Text>Documento generado por Lunix Lanuit Cloud · {cot.numero_cotizacion} · Válido hasta {fd(cot.fecha_vigencia)}</Text>
        </View>
      </Page>

      {/* ── Página 2: condiciones comerciales ── */}
      <Page size="LETTER" style={S.condPage}>
        <View style={S.condHeader}>
          <Text style={S.condHTitle}>Condiciones Comerciales</Text>
        </View>

        {/* Fila 3 compactos */}
        <View style={S.condGrid3}>
          {['validez_oferta','liquidacion','impuestos'].map(k => (
            <View key={k} style={S.condItem}>
              <Text style={S.condLabel}>{COND_LABELS[k]}</Text>
              <Text style={[S.condVal,{fontFamily:'Helvetica-Bold'}]}>{cv(cot,k)}</Text>
            </View>
          ))}
        </View>

        {/* Grid 2 columnas */}
        <View style={S.condGrid2}>
          {['forma_pago','solicitud_mercancias','garantia_luminaria','garantia_bombillo',
            'instalacion','bodegaje','productos_descuento'].map(k => (
            <View key={k} style={S.condItem2}>
              <Text style={S.condLabel}>{COND_LABELS[k]}</Text>
              <Text style={S.condVal}>{cv(cot,k)}</Text>
            </View>
          ))}
        </View>

        {/* Ancho completo */}
        {['tiempo_entrega','transporte'].map(k => (
          <View key={k} style={[S.condItemFull, {marginTop:8}]}>
            <Text style={S.condLabel}>{COND_LABELS[k]}</Text>
            <Text style={S.condVal}>{cv(cot,k)}</Text>
          </View>
        ))}

        {/* Nota */}
        <View style={[S.notaBox, {marginTop:10}]}>
          <Text style={S.condLabel}>{COND_LABELS['nota']}</Text>
          <Text style={[S.condVal,{fontFamily:'Helvetica-Bold',fontStyle:'italic'}]}>{cv(cot,'nota')}</Text>
          <Text style={[S.condVal,{fontFamily:'Helvetica-Bold',color:'#cc0000',marginTop:3}]}>No incluye ningún tipo de obra civil ni pintura ni resane de ningún tipo.</Text>
        </View>

        {/* Aceptación */}
        <View style={S.aceptBox}>
          <Text style={S.condLabel}>{COND_LABELS['aceptacion_condiciones']}</Text>
          <Text style={[S.condVal,{fontStyle:'italic'}]}>{cv(cot,'aceptacion_condiciones')}</Text>
        </View>

        <View style={S.footer}>
          <Text>Documento generado por Lunix Lanuit Cloud · {cot.numero_cotizacion}</Text>
        </View>
      </Page>
    </Document>
  )
}
