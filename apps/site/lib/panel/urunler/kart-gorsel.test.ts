import { describe, expect, it } from 'vitest'

import { GIZLI_AYRINTI, type KayitliIstek, KIRACI, sahteIstemci, type YanitSaglayici } from '@/lib/panel/urun-iliskileri/test-destek'

import { GORSEL_SECIM } from '@/lib/panel/gorseller/okuma'

import { KART_GORSEL_TAVANI, kartGorselleriniCoz, kartGorselleriniOku } from './kart-gorsel'

/** URN-404 (UK-3) ve URN-423: ürün kartı fotoğraf okuması (önizleme + Görseller sekmesi). Gerçek Supabase istemcisi, fetch sahte PostgREST (ağ yok). */
const MODEL = 'm1'
const adres = (n: number): string => `https://medya.venthub.com.tr/model/fan-${n}.jpg`
/** Görseller ekranının okuduğu tam satır (`GORSEL_SECIM`): kimlik, model, tür, sıra, durum, tarih. */
const satir = (n: number, ek: Record<string, unknown> = {}): Record<string, unknown> => ({
  id: `g${n}`,
  model_id: MODEL,
  yol: adres(n),
  foto_turu: 'model',
  sira: n,
  alt_tr: `Fan ${n}`,
  alt_en: null,
  durum: 'yayinda',
  created_at: '2026-12-01T10:00:00Z',
  ...ek,
})

describe('kartGorselleriniCoz (saf)', () => {
  it('adres Görseller ekranıyla aynı çözücüden geçer (kırpılır, yalnız https); alt metin boşsa null', () => {
    expect(kartGorselleriniCoz([satir(1, { yol: `  ${adres(1)}  `, alt_tr: '  ' })])).toEqual([{ adres: adres(1), altTr: null, altEn: null }])
  })

  it('adresi çözülemeyen (http, boş, şema dışı) satır listelenmez; adres uydurulmaz', () => {
    expect(kartGorselleriniCoz([satir(1, { yol: 'http://medya.venthub.com.tr/a.jpg' }), satir(2, { yol: '' }), satir(3, { yol: 'javascript:alert(1)' }), satir(4)])).toEqual([
      { adres: adres(4), altTr: 'Fan 4', altEn: null },
    ])
  })

  it('bozuk satır ya da dizi olmayan yanıt: null (yarım liste yok)', () => {
    expect(kartGorselleriniCoz([satir(1), { alt_tr: 'x' }])).toBeNull()
    expect(kartGorselleriniCoz([satir(1, { foto_turu: 'belge' })])).toBeNull()
    expect(kartGorselleriniCoz({})).toBeNull()
    expect(kartGorselleriniCoz(null)).toBeNull()
  })
})

describe('kartGorselleriniOku', () => {
  const calis = (saglayici: YanitSaglayici) => {
    const istekler: KayitliIstek[] = []
    return { istemci: sahteIstemci(saglayici, istekler), istekler }
  }

  it('kiracı yoksa hiçbir sorgu atılmaz: yetkisiz', async () => {
    const { istemci, istekler } = calis(() => ({ veri: [] }))
    expect(await kartGorselleriniOku(istemci, null, MODEL)).toEqual({ durum: 'yetkisiz' })
    expect(istekler).toHaveLength(0)
  })

  it('önizleme sekiz görselle sınırlı DEĞİL: Görseller sekmesi modelin bütün fotoğraflarını okur (sınır yalnız PostgREST tavanı)', async () => {
    const tum = Array.from({ length: 12 }, (_, i) => satir(i + 1))
    const sonuc = await kartGorselleriniOku(calis(() => ({ veri: tum })).istemci, KIRACI, MODEL)
    expect(sonuc.durum === 'tamam' ? sonuc.gorseller.length : -1).toBe(12)
  })

  it('tavana varan yanıt kesilmiş olabilir: olculemedi (eksik liste doğru gibi gösterilmez)', async () => {
    const tum = Array.from({ length: KART_GORSEL_TAVANI }, (_, i) => satir(i + 1))
    expect(await kartGorselleriniOku(calis(() => ({ veri: tum })).istemci, KIRACI, MODEL)).toEqual({ durum: 'olculemedi' })
  })

  it('tek GET: açık kiracı ve model süzgeci, sıra (sira, id), tavan; seçim Görseller ekranıyla AYNI (GORSEL_SECIM); iç kolon (kaynak) seçilmez', async () => {
    const { istemci, istekler } = calis(() => ({ veri: [satir(1), satir(2)] }))
    const sonuc = await kartGorselleriniOku(istemci, KIRACI, MODEL)
    expect(sonuc).toEqual({ durum: 'tamam', gorseller: [{ adres: adres(1), altTr: 'Fan 1', altEn: null }, { adres: adres(2), altTr: 'Fan 2', altEn: null }] })
    expect(istekler).toHaveLength(1)
    const u = istekler[0]?.adres.searchParams
    expect(istekler[0]?.yontem).toBe('GET')
    expect(u?.get('tenant_id')).toBe(`eq.${KIRACI}`)
    expect(u?.get('model_id')).toBe(`eq.${MODEL}`)
    expect(u?.get('order')).toBe('sira.asc,id.asc')
    expect(u?.get('limit')).toBe(String(KART_GORSEL_TAVANI))
    expect(u?.get('select')).toBe(GORSEL_SECIM.replace(/ /g, ''))
    expect(u?.get('select')).not.toContain('kaynak')
  })

  it('görsel yok → bos; hepsinin adresi çözülemezse de bos (yok), okunamadı değil', async () => {
    expect(await kartGorselleriniOku(calis(() => ({ veri: [] })).istemci, KIRACI, MODEL)).toEqual({ durum: 'bos' })
    expect(await kartGorselleriniOku(calis(() => ({ veri: [satir(1, { yol: 'http://x/a.jpg' })] })).istemci, KIRACI, MODEL)).toEqual({ durum: 'bos' })
  })

  it('42501 yetkisiz; ağ hatası, başka kod ve bozuk satır olculemedi; ayrıntı hiçbir çıktıda yok', async () => {
    expect(await kartGorselleriniOku(calis(() => ({ kod: '42501' })).istemci, KIRACI, MODEL)).toEqual({ durum: 'yetkisiz' })
    for (const yanit of [{ ag: true as const }, { kod: 'XX000' }, { veri: [{ alt_tr: 'x' }] }]) {
      const sonuc = await kartGorselleriniOku(calis(() => yanit).istemci, KIRACI, MODEL)
      expect(sonuc).toEqual({ durum: 'olculemedi' })
      expect(JSON.stringify(sonuc)).not.toContain(GIZLI_AYRINTI)
    }
  })
})
