'use client'
import { useState } from 'react'

type Props = {
  data: {
    validez_oferta?: string | null
    liquidacion?: string | null
    impuestos?: string | null
    forma_pago?: string | null
    solicitud_mercancias?: string | null
    tiempo_entrega?: string | null
    garantia_luminaria?: string | null
    garantia_bombillo?: string | null
    instalacion?: string | null
    bodegaje?: string | null
    transporte?: string | null
    productos_descuento?: string | null
    nota?: string | null
    aceptacion_condiciones?: string | null
  }
}

const DEFAULTS: Record<string, string> = {
  validez_oferta:         '15 días calendario',
  liquidacion:            'El valor en pesos colombianos',
  impuestos:              'Valores antes de IVA',
  forma_pago:             'Si la luminaria se encuentra en stock, el pago será del 100%. Si la luminaria es por pedido, se hace el pago del 70% de anticipo para hacer el pedido a fábrica y el 30% restante 10 días antes de la entrega de la mercancía.',
  solicitud_mercancias:   'Es importante que el cliente haga llegar vía correo electrónico el comprobante de pago de la mercancía para que La Nuit pueda proceder a hacer los respectivos trámites con las fábricas en Europa.',
  tiempo_entrega:         'Por pedido, de 60 a 90 días.',
  garantia_luminaria:     'De 3 a 5 años por defectos de fabricación a partir del momento de entrega del producto.',
  garantia_bombillo:      '6 meses. Por favor conservar la factura para poder radicar las garantías.',
  instalacion:            'No está incluida.',
  bodegaje:               'Las demoras por aceptación, pago o recepción de la mercancía por parte del cliente en más de 5 días hábiles, generará un costo de bodegaje equivalente a 50,000 pesos m/c diarios por cada día que pase.',
  transporte:             'Está incluido únicamente dentro del casco urbano de la ciudad de Bogotá D.C.',
  productos_descuento:    'Estos no tienen cambio y cuentan con 2 años de garantía para cualquiera de las marcas.',
  nota:                   'A partir de la aprobación de la presente cotización, La Nuit no acepta cambios o devoluciones.',
  aceptacion_condiciones: 'Las condiciones comerciales previamente establecidas son aceptadas por el cliente quien con la firma de aprobación de la cotización declara haberlas leído, entendido y se compromete a su estricto cumplimiento.',
}

const LABELS: Record<string, string> = {
  validez_oferta:         'Validez de la Oferta',
  liquidacion:            'Liquidación',
  impuestos:              'Impuestos',
  forma_pago:             'Forma de Pago',
  solicitud_mercancias:   'Solicitud de Mercancía a Europa',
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

const ORDER = [
  'validez_oferta', 'liquidacion', 'impuestos', 'forma_pago',
  'solicitud_mercancias', 'tiempo_entrega', 'garantia_luminaria',
  'garantia_bombillo', 'instalacion', 'bodegaje', 'transporte',
  'productos_descuento', 'nota', 'aceptacion_condiciones',
]

function get(data: Props['data'], key: string): string {
  const v = (data as any)[key]
  return v ?? DEFAULTS[key] ?? ''
}

export default function CondicionesPanel({ data }: Props) {
  const [open, setOpen] = useState(false)

  return (
    <div className="border border-zinc-800 rounded-xl overflow-hidden">
      {/* Botón toggle */}
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center justify-between px-4 py-3 bg-zinc-900 hover:bg-zinc-800 transition-colors text-sm font-medium text-white"
      >
        <span>Condiciones comerciales</span>
        <span className={`text-amber-400 font-bold text-lg leading-none transition-transform duration-200 ${open ? 'rotate-45' : ''}`}>
          +
        </span>
      </button>

      {/* Contenido expandible */}
      {open && (
        <div className="px-5 py-5 bg-zinc-950 space-y-4">
          {/* Fila compacta: validez, liquidación, impuestos */}
          <div className="grid grid-cols-3 gap-4">
            {['validez_oferta', 'liquidacion', 'impuestos'].map(k => (
              <div key={k}>
                <p className="text-xs text-zinc-500 uppercase tracking-wider mb-1">{LABELS[k]}</p>
                <p className="text-sm text-white">{get(data, k)}</p>
              </div>
            ))}
          </div>

          <div className="border-t border-zinc-800" />

          {/* Resto de condiciones */}
          <div className="grid grid-cols-2 gap-x-8 gap-y-4">
            {ORDER.slice(3).map(k => {
              const val = get(data, k)
              if (!val) return null
              return (
                <div key={k} className={k === 'transporte' || k === 'tiempo_entrega' ? 'col-span-2' : ''}>
                  <p className="text-xs text-amber-400/80 uppercase tracking-wider font-semibold mb-1">
                    {LABELS[k]}
                  </p>
                  <p className="text-sm text-zinc-300 leading-relaxed whitespace-pre-line">{val}</p>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
