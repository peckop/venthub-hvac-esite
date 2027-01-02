import { describe, expect, it } from 'vitest'

import { type KayitliIstek, sahteIstemci, type YanitSaglayici } from './seri-test-destek'
import { markalariOku, seriBaglariniOku, turleriOku, yeniSeriSecenekleriniOku } from './yeni-seri-okuma'

/**
 * URN-409: "+ Yeni seri" bloğunun Tür ve Marka listeleri. Gerçek Supabase istemcisi + sahte PostgREST (`seri-test-destek.ts`): GET'ler gerçekten kurulur ve kaydedilir.
 * Tür = canlıda YAYINDA olan YAPRAK kategoriler (`katalog_kategori.kod` = prototipteki dal anahtarı); yaprak olmayana seri bağlanmaz (RPC 23514).
 */
const KIRACI = '11111111-1111-4111-8111-111111111111'

const kategori = (id: string, kod: string, adTr: string, ustId: string | null = null, adEn: string | null = null): Record<string, unknown> => ({ id, kod, ad_tr: adTr, ad_en: adEn, ust_id: ustId })

/** Üç kademe: iki grup (g1, g2), g1'in altında bir ara düğüm (a1) ve onun iki yaprağı; g2'nin doğrudan iki yaprağı (jet-fans dahil). */
const AGAC = [
  kategori('g1', 'fans', 'Fanlar'),
  kategori('a1', 'axial-grup', 'Aksiyel', 'g1'),
  kategori('y1', 'axial-fans', 'Aksiyel Fanlar', 'a1', 'Axial Fans'),
  kategori('y2', 'duct-fans', 'Kanal Fanları', 'a1', 'Duct Fans'),
  kategori('g2', 'ventilation', 'Havalandırma'),
  kategori('y3', 'jet-fans', 'Jet Fan', 'g2', 'Jet Fans'),
  kategori('y4', 'air-curtains', 'Hava Perdesi', 'g2'),
]

const sag =
  (kategoriler: unknown[], markalar: unknown[] = []): YanitSaglayici =>
  (istek) =>
    istek.kaynak === 'kategori' ? { veri: kategoriler } : istek.kaynak === 'marka' ? { veri: markalar } : undefined

describe('turleriOku: yayında yaprak kategoriler', () => {
  it('yalnız yapraklar döner (altında kategori olan grup ve ara düğüm değil); kod, TR ve EN ad taşır; jet-fans görünür', async () => {
    const sonuc = await turleriOku(sahteIstemci(sag(AGAC)), KIRACI)
    expect(sonuc).toEqual({
      durum: 'tamam',
      turler: [
        { deger: 'y1', kod: 'axial-fans', ad: 'Aksiyel Fanlar', adEn: 'Axial Fans' },
        { deger: 'y2', kod: 'duct-fans', ad: 'Kanal Fanları', adEn: 'Duct Fans' },
        { deger: 'y3', kod: 'jet-fans', ad: 'Jet Fan', adEn: 'Jet Fans' },
        { deger: 'y4', kod: 'air-curtains', ad: 'Hava Perdesi', adEn: null },
      ],
    })
  })

  it('tek GET: kiracı süzgeçli (tenant_id) ve yalnız yayındaki kategoriler (durum=yayinda); kiracı oturumdan, istemci girdisi değil', async () => {
    const istekler: KayitliIstek[] = []
    await turleriOku(sahteIstemci(sag(AGAC), istekler), KIRACI)
    expect(istekler).toHaveLength(1)
    const adres = istekler[0]?.adres
    expect(istekler[0]?.yontem).toBe('GET')
    expect(adres?.searchParams.get('tenant_id')).toBe(`eq.${KIRACI}`)
    expect(adres?.searchParams.get('durum')).toBe('eq.yayinda')
    expect(adres?.searchParams.get('select')).toBe('id,kod,ad_tr,ad_en,ust_id')
  })

  it('ebeveyni listede olmayan (yayında olmayan ya da başka sayfadaki) çocuk yine yapraktır; boş kategori listesi boş tür listesidir (okunamadı değil)', async () => {
    const tek = await turleriOku(sahteIstemci(sag([kategori('c', 'tek', 'Tek', 'yok-boyle-bir-ust')])), KIRACI)
    expect(tek).toMatchObject({ durum: 'tamam', turler: [{ deger: 'c' }] })
    expect(await turleriOku(sahteIstemci(sag([])), KIRACI)).toEqual({ durum: 'tamam', turler: [] })
  })

  it('kiracı yoksa hiç sorgu atılmaz: olculemedi', async () => {
    const istekler: KayitliIstek[] = []
    expect(await turleriOku(sahteIstemci(sag(AGAC), istekler), null)).toEqual({ durum: 'olculemedi' })
    expect(istekler).toHaveLength(0)
  })

  it('hata kodu, ağ kopması, dizi olmayan yanıt ve bozuk satır olculemedi: yarım liste sunulmaz', async () => {
    expect(await turleriOku(sahteIstemci(() => ({ kod: '42501' })), KIRACI)).toEqual({ durum: 'olculemedi' })
    expect(await turleriOku(sahteIstemci(() => ({ kod: 'XX000' })), KIRACI)).toEqual({ durum: 'olculemedi' })
    expect(await turleriOku(sahteIstemci(() => ({ ag: true })), KIRACI)).toEqual({ durum: 'olculemedi' })
    expect(await turleriOku(sahteIstemci(() => ({ veri: { yok: true } })), KIRACI)).toEqual({ durum: 'olculemedi' })
    expect(await turleriOku(sahteIstemci(sag([...AGAC, { id: 'x', kod: 'x', ad_tr: '', ad_en: null, ust_id: null }])), KIRACI)).toEqual({ durum: 'olculemedi' })
    expect(await turleriOku(sahteIstemci(sag([...AGAC, { kod: 'x', ad_tr: 'X', ad_en: null, ust_id: null }])), KIRACI)).toEqual({ durum: 'olculemedi' })
  })

  it('500 satırlık sayfalarla okunur (PostgREST 1000\'de sessiz keser): ikinci sayfa istenir ve birleşir', async () => {
    const ilk = Array.from({ length: 500 }, (_, i) => kategori(`k${i}`, `kod-${i}`, `Ad ${i}`, 'ust'))
    const ikinci = [kategori('son', 'son-kod', 'Son')]
    const istekler: KayitliIstek[] = []
    const sonuc = await turleriOku(sahteIstemci((istek) => (Number(istek.adres.searchParams.get('offset') ?? '0') === 0 ? { veri: ilk } : { veri: ikinci }), istekler), KIRACI)
    expect(istekler.map((i) => i.adres.searchParams.get('offset'))).toEqual(['0', '500'])
    expect(sonuc.durum === 'tamam' ? sonuc.turler.length : -1).toBe(501)
  })

  it('tavan (10 sayfa) dolarsa eksik liste sunulmaz: olculemedi', async () => {
    const dolu = Array.from({ length: 500 }, (_, i) => kategori(`k${i}`, `kod-${i}`, `Ad ${i}`))
    expect(await turleriOku(sahteIstemci(() => ({ veri: dolu })), KIRACI)).toEqual({ durum: 'olculemedi' })
  })
})

describe('markalariOku: mevcut markalar', () => {
  it('kimlik ve ad döner; kiracı süzgeçli tek GET; ada göre sıralı istenir', async () => {
    const istekler: KayitliIstek[] = []
    const sonuc = await markalariOku(sahteIstemci(sag([], [{ id: 'm1', ad: 'Vortice' }, { id: 'm2', ad: 'Systemair' }]), istekler), KIRACI)
    expect(sonuc).toEqual({ durum: 'tamam', markalar: [{ deger: 'm1', ad: 'Vortice' }, { deger: 'm2', ad: 'Systemair' }] })
    expect(istekler).toHaveLength(1)
    expect(istekler[0]?.adres.searchParams.get('tenant_id')).toBe(`eq.${KIRACI}`)
    expect(istekler[0]?.adres.searchParams.get('select')).toBe('id,ad')
    expect(istekler[0]?.adres.searchParams.get('order')).toContain('ad.asc')
  })

  it('kiracı yok, hata, ağ kopması, bozuk satır: olculemedi; boş liste okunmuş boş listedir', async () => {
    expect(await markalariOku(sahteIstemci(sag([], [])), null)).toEqual({ durum: 'olculemedi' })
    expect(await markalariOku(sahteIstemci(() => ({ kod: '42501' })), KIRACI)).toEqual({ durum: 'olculemedi' })
    expect(await markalariOku(sahteIstemci(() => ({ ag: true })), KIRACI)).toEqual({ durum: 'olculemedi' })
    expect(await markalariOku(sahteIstemci(sag([], [{ id: 'm1' }])), KIRACI)).toEqual({ durum: 'olculemedi' })
    expect(await markalariOku(sahteIstemci(sag([], [])), KIRACI)).toEqual({ durum: 'tamam', markalar: [] })
  })
})

describe('yeniSeriSecenekleriniOku: iki okuma birbirini düşürmez', () => {
  it('biri okunamazsa öteki yine gelir; ikisi de kendi durumunu taşır', async () => {
    const yalnizMarka = await yeniSeriSecenekleriniOku(sahteIstemci((istek) => (istek.kaynak === 'marka' ? { veri: [{ id: 'm1', ad: 'Vortice' }] } : { kod: 'XX000' })), KIRACI)
    expect(yalnizMarka).toEqual({ turler: { durum: 'olculemedi' }, markalar: { durum: 'tamam', markalar: [{ deger: 'm1', ad: 'Vortice' }] }, markaZorunlu: true })
    const ikisi = await yeniSeriSecenekleriniOku(sahteIstemci(sag(AGAC, [{ id: 'm1', ad: 'Vortice' }])), KIRACI)
    expect(ikisi.turler.durum).toBe('tamam')
    expect(ikisi.markalar.durum).toBe('tamam')
  })
})

describe('seriBaglariniOku (URN-430): seri → tür ve marka kimliği', () => {
  it('kiracı süzgeçli tek GET; tür ve marka kimliği döner, boş olan null olur', async () => {
    const istekler: KayitliIstek[] = []
    const sonuc = await seriBaglariniOku(sahteIstemci((i) => (i.kaynak === 'aile' ? { veri: [{ id: 's1', marka_id: 'm1', kategori_id: 'y1' }, { id: 's2', marka_id: null, kategori_id: 'y2' }] } : undefined), istekler), KIRACI)
    expect(sonuc).toEqual({ durum: 'tamam', baglar: { s1: { kategoriId: 'y1', markaId: 'm1' }, s2: { kategoriId: 'y2', markaId: null } } })
    expect(istekler).toHaveLength(1)
    expect(istekler[0]?.yontem).toBe('GET')
    expect(istekler[0]?.adres.searchParams.get('tenant_id')).toBe(`eq.${KIRACI}`)
  })

  it('kiracı yoksa sorgu atılmaz; hata, ağ kopması ve bozuk satır olculemedi', async () => {
    const istekler: KayitliIstek[] = []
    expect(await seriBaglariniOku(sahteIstemci(() => ({ veri: [] }), istekler), null)).toEqual({ durum: 'olculemedi' })
    expect(istekler).toHaveLength(0)
    expect(await seriBaglariniOku(sahteIstemci(() => ({ kod: '42501' })), KIRACI)).toEqual({ durum: 'olculemedi' })
    expect(await seriBaglariniOku(sahteIstemci(() => ({ ag: true })), KIRACI)).toEqual({ durum: 'olculemedi' })
    expect(await seriBaglariniOku(sahteIstemci(() => ({ veri: [{ marka_id: 'm1' }] })), KIRACI)).toEqual({ durum: 'olculemedi' })
  })
})
