import { NextResponse } from 'next/server'

export const revalidate = 3600 // refresca cada hora

function getDateStr(daysAgo = 0): string {
  const d = new Date()
  d.setDate(d.getDate() - daysAgo)
  return d.toISOString().split('T')[0]
}

// ── TRM oficial USD/COP — Banco de la República vía datos.gov.co ─────────────
async function fetchTRMOficial(limit = 2): Promise<{ valor: number; vigenciadesde: string }[]> {
  const url = `https://www.datos.gov.co/resource/32sa-8pi3.json?$limit=${limit}&$order=vigenciadesde+DESC`
  const res = await fetch(url, { next: { revalidate: 3600 } })
  if (!res.ok) throw new Error('TRM oficial no disponible')
  return res.json()
}

// ── EUR/COP — fawazahmed0 (no existe TRM oficial EUR en Colombia) ─────────────
async function fetchEUR(date = 'latest'): Promise<number> {
  const tag = date === 'latest' ? 'latest' : date
  const url = `https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@${tag}/v1/currencies/eur.min.json`
  const res = await fetch(url, { next: { revalidate: 3600 } })
  if (!res.ok) throw new Error('Tasa EUR no disponible')
  const data = await res.json()
  return (data['eur'] as Record<string, number>)['cop']
}

export async function GET() {
  try {
    const yesterday = getDateStr(1)

    const [trmRows, eurHoy, eurAyer] = await Promise.all([
      fetchTRMOficial(2),
      fetchEUR('latest'),
      fetchEUR(yesterday),
    ])

    // TRM oficial: primer registro = hoy, segundo = ayer
    const usdRate = Number(trmRows[0]?.valor ?? 0)
    const usdPrev = Number(trmRows[1]?.valor ?? usdRate)

    return NextResponse.json({
      usd: {
        rate:   usdRate,
        change: usdPrev > 0 ? ((usdRate - usdPrev) / usdPrev) * 100 : 0,
        source: 'Banco de la República',
        date:   trmRows[0]?.vigenciadesde?.split('T')[0] ?? getDateStr(),
      },
      eur: {
        rate:   eurHoy,
        change: eurAyer > 0 ? ((eurHoy - eurAyer) / eurAyer) * 100 : 0,
        source: 'Mercado (fawazahmed0)',
        date:   getDateStr(),
      },
      date: getDateStr(),
    })
  } catch (err) {
    console.error('[TRM]', err)
    return NextResponse.json({ error: 'No se pudo obtener la TRM' }, { status: 500 })
  }
}
