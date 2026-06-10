import { NextResponse } from 'next/server'

export const revalidate = 3600

function getDateStr(daysAgo = 0): string {
  const d = new Date()
  d.setDate(d.getDate() - daysAgo)
  return d.toISOString().split('T')[0]
}

// ── Historial USD — TRM oficial Banco de la República ────────────────────────
async function fetchUSDHistory(): Promise<{ date: string; rate: number }[]> {
  const url = 'https://www.datos.gov.co/resource/32sa-8pi3.json?$limit=35&$order=vigenciadesde+DESC'
  const res = await fetch(url, { next: { revalidate: 3600 } })
  if (!res.ok) throw new Error('Historial TRM oficial no disponible')
  const rows: { valor: string; vigenciadesde: string }[] = await res.json()
  return rows
    .map(r => ({
      date: r.vigenciadesde.split('T')[0],
      rate: Number(r.valor),
    }))
    .reverse() // más antiguo primero
}

// ── Historial EUR — fawazahmed0 (30 días en paralelo) ────────────────────────
async function fetchEURHistory(): Promise<{ date: string; rate: number }[]> {
  const results: { date: string; rate: number }[] = []

  const days = Array.from({ length: 30 }, (_, i) => i + 1).reverse()

  await Promise.all(
    days.map(async daysAgo => {
      const date = getDateStr(daysAgo)
      try {
        const url = `https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@${date}/v1/currencies/eur.min.json`
        const res = await fetch(url, { next: { revalidate: 86400 } })
        if (!res.ok) return
        const data = await res.json()
        const rate = (data['eur'] as Record<string, number>)['cop']
        if (rate) results.push({ date, rate })
      } catch {
        // día sin datos — ignorar
      }
    })
  )

  return results.sort((a, b) => a.date.localeCompare(b.date))
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const currency = searchParams.get('currency') ?? 'usd'

  try {
    const history = currency === 'eur'
      ? await fetchEURHistory()
      : await fetchUSDHistory()

    return NextResponse.json({ history })
  } catch (err) {
    console.error('[TRM/history]', err)
    return NextResponse.json({ history: [] })
  }
}
