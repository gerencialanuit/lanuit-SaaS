export const FASES_CRM = [
  { id: 'FASE_1', num: 1, label: 'Sin Contactar',         hdr: '#3b1f6e', bdr: '#6d52b8' },
  { id: 'FASE_2', num: 2, label: 'Prospecto Contactado',  hdr: '#1e3a6e', bdr: '#2563bb' },
  { id: 'FASE_3', num: 3, label: 'Propuesta Comercial',   hdr: '#155e75', bdr: '#0891b2' },
  { id: 'FASE_4', num: 4, label: 'Confirmación de Venta', hdr: '#166534', bdr: '#16a34a' },
  { id: 'FASE_5', num: 5, label: 'Proceso Logístico',     hdr: '#854d0e', bdr: '#ca8a04' },
  { id: 'FASE_6', num: 6, label: 'Entregado',             hdr: '#065f46', bdr: '#059669' },
]

export type FaseCRM = typeof FASES_CRM[0]

export function getFase(id: string | null): FaseCRM {
  return FASES_CRM.find(f => f.id === id) ?? FASES_CRM[0]
}
