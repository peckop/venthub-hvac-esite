// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import type { HesaplaYukleyicileri } from '@/lib/katalog/sayfa/hesapla-urunler'
import type { KatalogAile, KatalogMarka, KatalogModel, KatalogModelGorsel } from '@/lib/services/katalog/tipler'
import { fanUrunBilgileri, satirlariZenginlestir } from './fan-urun-bilgi'
import { FAN_FIKSTUR } from './fan-secim.fikstur'
import { secHesapla, type SecYaniti } from './hesapla-sec'

/** OPS incelemesi (TSR-311 #4103): fan öneri satırlarının marka, seri, fotoğraf ve adresi. Adres gerçek rota tablosundan (tohum `adres.json`, AVE-01801). */
const AILE = {
  id: 'a-1', marka_id: 'mk-1', kategori_id: 'k', ust_aile_id: null, kod: 'avens-hiz-anahtarlari', seri_kodu: null, ad_tr: 'AVenS Hız Anahtarları',
  ad_en: 'AVenS Speed Switches', kisa_ad_tr: null, kisa_ad_en: null, slug_tr: 'avens-hiz-anahtarlari', slug_en: 'avens-speed-switches', aciklama_tr: null,
  aciklama_en: null, kapak_gorsel_yol: null, sira: 0,
} as KatalogAile
const MARKA = {
  id: 'mk-1', kod: 'avens', slug: 'avens', ad: 'AVenS', grup: null, merkez: null, mensei_tr: null, mensei_en: null, kurulus_yili: null,
  yetkili_distributor: false, web_url: null, logo_yol: null, foto_yollari: [], sira: 1,
} as KatalogMarka
const MODEL = {
  id: 'm-1', aile_id: 'a-1', sku: 'AVE-01801', model_kodu: null, ad_tr: '5 A Hız Anahtarı', ad_en: 'AVenS 5 A Speed Controller', kisa_aciklama_tr: null,
  kisa_aciklama_en: null, slug_tr: 'avens-5a-hiz-anahtari', slug_en: 'avens-5a-speed-controller', teknik: {}, teklif_modu: true, ekstra: null, kontrol: null,
  hiz_profili: null, isi_egrisi: null,
} as KatalogModel
const GORSEL = { id: 'g', model_id: 'm-1', yol: 'https://medya.venthub.com.tr/model.webp', foto_turu: 'model', sira: 1, alt_tr: null, alt_en: null } as KatalogModelGorsel

const yukleyiciler = () => ({
  model: vi.fn(async (sku: string) => (sku === 'AVE-01801' ? MODEL : null)),
  modelGorselleri: vi.fn(async (): Promise<readonly KatalogModelGorsel[]> => [GORSEL]),
  yayindakiSeriler: vi.fn(async (): Promise<readonly KatalogAile[]> => [AILE]),
  markaListesi: vi.fn(async (): Promise<readonly KatalogMarka[]> => [MARKA]),
}) satisfies HesaplaYukleyicileri

describe('fanUrunBilgileri', () => {
  it('marka, seri adı, ilk fotoğraf ve model adresi SKU anahtarıyla gelir (dile göre)', async () => {
    const tr = await fanUrunBilgileri('tr', ['AVE-01801'], yukleyiciler())
    expect(tr['AVE-01801']).toEqual({
      marka: 'AVenS', seri: 'Hız Anahtarları', gorsel: 'https://medya.venthub.com.tr/model.webp', href: '/tr/urunler/avens-5a-hiz-anahtari-p-ave-01801',
    })
    const en = await fanUrunBilgileri('en', ['AVE-01801'], yukleyiciler())
    expect(en['AVE-01801']?.href).toBe('/en/products/avens-5a-speed-controller-p-ave-01801')
    expect(en['AVE-01801']?.seri).toBe('Speed Switches')
  })

  it('boş SKU listesinde hiçbir okuma yapılmaz; katalogda olmayan SKU sonuçta yoktur; aynı SKU bir kez okunur', async () => {
    const y = yukleyiciler()
    expect(await fanUrunBilgileri('tr', [], y)).toEqual({})
    expect(y.model).not.toHaveBeenCalled()
    const s = await fanUrunBilgileri('tr', ['AVE-01801', 'YOK-1', 'AVE-01801'], y)
    expect(Object.keys(s)).toEqual(['AVE-01801'])
    expect(y.model).toHaveBeenCalledTimes(2)
  })

  it('fotoğrafı olmayan modelde gorsel alanı yazılmaz (boş kutu çizilmez)', async () => {
    const y = yukleyiciler()
    y.modelGorselleri.mockResolvedValue([])
    const s = await fanUrunBilgileri('tr', ['AVE-01801'], y)
    expect(Object.keys(s['AVE-01801'] ?? {})).not.toContain('gorsel')
  })
})

describe('satirlariZenginlestir', () => {
  const yanit = (): SecYaniti => {
    const s = secHesapla(FAN_FIKSTUR, { dil: 'tr', q: 325, p: 130, kul: 'yasam-calisma-alani', cikis: 'kanal', cap: 200, tur: null, alt: [] })
    if (!s) throw new Error('yanıt yok')
    return s
  }

  it('okuyucuya yalnız dönen satırların SKU ları gider; satırlar marka, seri, gorsel, href ile dolar; girdi değişmez', async () => {
    const ham = yanit()
    const once = JSON.stringify(ham)
    const oku = vi.fn(async (_dil: string, skular: readonly string[]) => Object.fromEntries(skular.map((k) => [k, { marka: 'M', seri: 'S', gorsel: 'g-' + k, href: '/h/' + k }])))
    const z = await satirlariZenginlestir(ham, 'tr', oku)
    expect(z.tamam).toBe(true)
    expect(oku).toHaveBeenCalledTimes(1)
    expect(oku.mock.calls[0]?.[1]).toEqual(ham.satirlar.map((s) => s.sku))
    expect(ham.satirlar.length).toBeLessThanOrEqual(25)
    for (const s of z.yanit.satirlar) expect(s).toMatchObject({ marka: 'M', seri: 'S', gorsel: 'g-' + s.sku, href: '/h/' + s.sku })
    expect(JSON.stringify(ham)).toBe(once)
  })

  it('katalogda bulunamayan SKU nun satırı eksik alanlı kalır, öbürleri dolar', async () => {
    const ham = yanit()
    const ilk = ham.satirlar[0]?.sku ?? ''
    const z = await satirlariZenginlestir(ham, 'tr', async () => ({ [ilk]: { marka: 'M', href: '/h' } }))
    expect(z.tamam).toBe(true)
    expect(z.yanit.satirlar[0]).toMatchObject({ marka: 'M', href: '/h' })
    expect(z.yanit.satirlar[1]?.marka).toBeUndefined()
  })

  it('okuma düşerse satırlar olduğu gibi döner, tamam=false, hata bildirilir (ayrıntı yalnız günlüğe)', async () => {
    const ham = yanit()
    const bildir = vi.fn()
    const z = await satirlariZenginlestir(ham, 'tr', async () => { throw new Error('gizli') }, bildir)
    expect(z.tamam).toBe(false)
    expect(z.yanit).toBe(ham)
    expect(bildir).toHaveBeenCalledTimes(1)
  })

  it('satırsız yanıtta okuma yapılmaz', async () => {
    const oku = vi.fn()
    const z = await satirlariZenginlestir({ ...yanit(), satirlar: [] }, 'tr', oku)
    expect(z.tamam).toBe(true)
    expect(oku).not.toHaveBeenCalled()
  })
})
