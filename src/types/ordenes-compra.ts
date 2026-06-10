export type OC = {
  id: string
  numero_oc: string
  proveedor: string
  estado: string
  total_estimado: number | null
  moneda: string | null
  fecha_estimada_entrega: string | null
  fecha_creacion: string | null
  total_lineas: number
  cant_solicitada_total: number
  cant_recibida_total: number
  fsm_numeros: string[]
}
