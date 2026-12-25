import { ADRES_ONEKI } from '@/lib/panel/liste/adres'

/**
 * Sayfanın `searchParams`'ından liste kalıbının başlangıç sorgusunu üretir (LK-5): YALNIZ `lk-` önekli parametreler geçer (`bolum` gibi ötekiler istemciye taşınmaz),
 * her biri ilk değeriyle. Sunucu ve istemci ilk çizimi böylece aynı durumu görür. (Talepler sayfasının işleviyle aynı kural; sayfa dizinleri birbirini içe almaz.)
 */
export function listeSorgusu(parametreler: Record<string, string | string[] | undefined> | undefined): string {
  const p = new URLSearchParams()
  for (const [anahtar, deger] of Object.entries(parametreler ?? {})) {
    if (!anahtar.startsWith(ADRES_ONEKI)) continue
    const ilk = Array.isArray(deger) ? deger[0] : deger
    if (ilk !== undefined) p.set(anahtar, ilk)
  }
  return p.toString()
}
