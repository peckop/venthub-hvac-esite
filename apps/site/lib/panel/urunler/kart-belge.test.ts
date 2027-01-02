import { describe, expect, it } from 'vitest'

import { belgeDizini, seriKatalogu } from '@/lib/belgeler/veri'
import { GIZLI_AYRINTI, type KayitliIstek, KIRACI, sahteIstemci, type YanitSaglayici } from '@/lib/panel/urun-iliskileri/test-destek'

import { kartBelgesiniOku } from './kart-belge'

/** URN-423 C: ürün kartı Belgeler okuması. Vitrinin model sayfasıyla AYNI işlev (`seriKatalogu`) ve aynı dizin; ek okuma yalnız serinin `kod`'u. Gerçek Supabase istemcisi, fetch sahte PostgREST. */
const AILE = '22222222-2222-4222-8222-222222222222'
const AYAR = { pdfKok: 'https://katalog.venthub.com.tr', kapakKok: null }

const calis = (saglayici: YanitSaglayici) => {
  const istekler: KayitliIstek[] = []
  return { istemci: sahteIstemci(saglayici, istekler), istekler }
}

describe('kartBelgesiniOku', () => {
  it('kiracı yoksa ya da seri bağı yoksa hiçbir sorgu atılmaz', async () => {
    const { istemci, istekler } = calis(() => ({ veri: [{ kod: 'vortice-ariett' }] }))
    expect(await kartBelgesiniOku(istemci, null, AILE, AYAR)).toEqual({ durum: 'yetkisiz' })
    expect(await kartBelgesiniOku(istemci, KIRACI, null, AYAR)).toEqual({ durum: 'bos' })
    expect(istekler).toHaveLength(0)
  })

  it('seri kodu kiracı ve seri süzgeciyle okunur; belge vitrindeki seriKatalogu ile BİREBİR aynıdır', async () => {
    const { istemci, istekler } = calis(() => ({ veri: [{ kod: 'vortice-ariett' }] }))
    const sonuc = await kartBelgesiniOku(istemci, KIRACI, AILE, AYAR)
    const vitrin = seriKatalogu(belgeDizini(), 'vortice-ariett', AYAR)
    expect(vitrin).not.toBeNull()
    expect(sonuc).toEqual({ durum: 'tamam', katalog: vitrin })
    expect(istekler).toHaveLength(1)
    const adres = istekler[0]!.adres
    expect(adres.pathname.endsWith('/katalog_aile')).toBe(true)
    expect(adres.searchParams.get('tenant_id')).toBe(`eq.${KIRACI}`)
    expect(adres.searchParams.get('id')).toBe(`eq.${AILE}`)
  })

  it('dizinde serinin belgesi yoksa ya da seri kodu boşsa: bos (uydurma satır yok)', async () => {
    expect(await kartBelgesiniOku(calis(() => ({ veri: [{ kod: 'dizinde-olmayan-seri' }] })).istemci, KIRACI, AILE, AYAR)).toEqual({ durum: 'bos' })
    expect(await kartBelgesiniOku(calis(() => ({ veri: [{ kod: null }] })).istemci, KIRACI, AILE, AYAR)).toEqual({ durum: 'bos' })
  })

  it('seri bağı var ama satır dönmedi (yönetici olmayan rolde taslak aile okunmaz): bos değil yetkisiz', async () => {
    expect(await kartBelgesiniOku(calis(() => ({ veri: [] })).istemci, KIRACI, AILE, AYAR)).toEqual({ durum: 'yetkisiz' })
  })

  it('PDF kökü yapılandırılmamışsa adres uydurulmaz: bos', async () => {
    expect(await kartBelgesiniOku(calis(() => ({ veri: [{ kod: 'vortice-ariett' }] })).istemci, KIRACI, AILE, { pdfKok: null, kapakKok: null })).toEqual({ durum: 'bos' })
  })

  it('okuma hatası ≠ belge yok: 42501 yetkisiz, başka hata ve ağ hatası olculemedi; ayrıntı sızmaz', async () => {
    expect(await kartBelgesiniOku(calis(() => ({ kod: '42501' })).istemci, KIRACI, AILE, AYAR)).toEqual({ durum: 'yetkisiz' })
    expect(await kartBelgesiniOku(calis(() => ({ kod: 'XX000' })).istemci, KIRACI, AILE, AYAR)).toEqual({ durum: 'olculemedi' })
    const ag = await kartBelgesiniOku(calis(() => ({ ag: true })).istemci, KIRACI, AILE, AYAR)
    expect(ag).toEqual({ durum: 'olculemedi' })
    expect(JSON.stringify(ag)).not.toContain(GIZLI_AYRINTI)
  })
})
