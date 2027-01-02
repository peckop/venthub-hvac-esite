import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GrupGovdesi, type GrupSayfaVerisi } from '@/app/[lang]/(vitrin)/[bolum]/_bilesen/grup-govdesi'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import { rotaAdresi } from '@/lib/rota'
import type { GrupIcerigi, GrupModeli } from './grup'
import { bulucuHesapla, bulucuPaketi, kosulSatirlari } from './grup-bulucu'
import { TASLAK_BULUCU_VERISI } from './grup-bulucu-veri'
import { bulucuMetni } from './grup-metin'

/* URN-360: satır tıklaması `useRouter` ister; bu testler gezinmeyi ölçmez, yalnız yönlendirici sağlar. */
vi.mock('next/navigation', async (orijinal) => ({ ...(await orijinal<typeof import('next/navigation')>()), useRouter: () => ({ push: vi.fn() }) }))

/**
 * Ürün bulucu ve "Hangi tür nerede" (URN-258, GR-31..41, 54..56). Beklenen sayılar ve metinler bağımsız kaynaktan elle yazılmıştır:
 * aşağıdaki 4 modelin tür, ATEX, motor, çap ve koruma değerleri ve prototip koşul tablosu (`kosul.K`) satırları.
 */

const model = (sku: string, tur: string, ek: Partial<GrupModeli> = {}): GrupModeli => ({
  sku,
  ad: sku,
  seri: 'Seri',
  tur,
  marka_suz: 'Vortice',
  degerler: [],
  adlar: { tr: sku, en: sku },
  adresler: { tr: null, en: null },
  ...ek,
})

const MODELLER: GrupModeli[] = [
  model('M1', 'k-kanal', { motor: 'EC', cap: 160, koruma: 'IP44', radon: true, alanKodlari: ['konut-havalandirmasi/mutfak-kanal'] }),
  model('M2', 'k-kanal', { motor: 'AC', cap: 200, seriKimlik: 'vortice-lineo-quiet', alanKodlari: ['konut-havalandirmasi/mutfak-kanal', 'ticari-alan-ofis/kanal'] }),
  model('M3', 'k-aksiyel', { atex: true, koruma: 'IP55' }),
  model('M4', 'k-aksiyel', { motor: 'AC', cap: 300 }),
]

const ICERIK: GrupIcerigi = {
  id: 'k-ticari',
  kod: 'ticari-fan',
  ad: 'Ticari ve Endüstriyel Fanlar',
  tanim: null,
  turSayisi: 2,
  modelSayisi: 4,
  sutunlar: [],
  turAdlari: { 'k-kanal': 'Kanal Tipi Fanlar', 'k-aksiyel': 'Aksiyel Fanlar', 'k-ticari': 'Ticari ve Endüstriyel Fanlar' },
  turler: [
    { id: 'k-kanal', kod: 'duct-fans', slug: 'kanal-tipi-fanlar', ad: 'Kanal Tipi Fanlar', modelSayisi: 2, markalar: '', seriler: [] },
    { id: 'k-aksiyel', kod: 'axial-industrial-fans', slug: 'aksiyel-fanlar', ad: 'Aksiyel Fanlar', modelSayisi: 2, markalar: '', seriler: [] },
  ],
  ilgili: [],
  modeller: MODELLER,
  sss: [],
}

const METIN = bulucuMetni('tr')

describe('bulucuPaketi', () => {
  it('veri yoksa bulucu yok', () => {
    expect(bulucuPaketi(ICERIK, null, 'tr')).toBeNull()
  })

  it('eşleşen iş 2\'den azsa bulucu yok (yalnız bir türün modeli)', () => {
    const tek: GrupIcerigi = { ...ICERIK, turler: [ICERIK.turler[0]!], modeller: [MODELLER[1]!] }
    expect(bulucuPaketi(tek, TASLAK_BULUCU_VERISI, 'tr')).toBeNull()
  })

  it('işler tür koduyla eşlenir; ön süzgeçli iş modeli olmadan çıkar; eşlenmeyen iş atılır', () => {
    const p = bulucuPaketi(ICERIK, TASLAK_BULUCU_VERISI, 'tr')
    // Süzülemeyen üç iş (ana türü kanal fanı sayfada) prototipteki yerlerinde; davlumbaz (santrifüj fan yok) çizilmez.
    expect(p?.isler.map((i) => i.id)).toEqual(['atex', 'ev-havalandirma', 'ofis-havalandirma', 'duvardan-egzoz', 'radon', 'sessiz'])
    expect(p?.sorunlar.map((s) => s.id)).toEqual(['koku', 'havasiz', 'sicak', 'radon'])
    expect(p?.ustAnahtari).toBe('ds.bul-fan-b')
    expect(p?.modeller.map((m) => [m.k, m.a === true, m.m, m.c, m.i])).toEqual([
      ['duct-fans', false, 'EC', 160, 'ic'],
      ['duct-fans', false, 'AC', 200, undefined],
      ['axial-industrial-fans', true, undefined, undefined, 'dis'],
      ['axial-industrial-fans', false, 'AC', 300, undefined],
    ])
  })

  it('ticari fan dışında erişilebilir ad "Ne için arıyorsunuz?" anahtarıdır; İngilizce iş adı', () => {
    const p = bulucuPaketi({ ...ICERIK, kod: 'konut' }, TASLAK_BULUCU_VERISI, 'en')
    expect(p?.ustAnahtari).toBe('ds.bul-is-b')
    expect(p?.isler[0]?.ad).toBe('Explosive atmosphere (ATEX)')
  })
})

describe('bulucuHesapla', () => {
  const p = bulucuPaketi(ICERIK, TASLAK_BULUCU_VERISI, 'tr')
  if (p === null) throw new Error('paket kurulamadı')

  it('seçim yokken sonuç yok, işlerde model sayısı, hızlı seçim aynı küme', () => {
    const h = bulucuHesapla(p, {}, METIN)
    expect(h.props.sonuc).toBeNull()
    expect(h.turSayilari).toBeNull()
    expect(h.props.adet).toBe(4)
    expect(h.props.isler?.map((i) => [i.id, i.n])).toEqual([['atex', 1], ['ev-havalandirma', 2], ['ofis-havalandirma', 1], ['duvardan-egzoz', 1], ['radon', 1], ['sessiz', 1]])
    // Süzülen her işte sayı var (GR-41: Ev, Ofis, Sessiz artık süzülür; yalnız Davlumbaz yönlendirir ve bu grupta çizilmez).
    for (const i of h.props.isler ?? []) expect('n' in i, i.id).toBe(true)
    expect(h.props.hizli?.length).toBe(6)
    expect(h.props.ust).toBe('Fan ne iş yapacak?')
  })

  it('teknik sorular veriden: motor, çap (sayısal sıra, Ø etiketi), koruma sınıfı; 2 seçenekten azsa sorulmaz', () => {
    const q = bulucuHesapla(p, {}, METIN).props.sorular ?? []
    const motor = q.find((x) => x.id === 'motor')
    expect(motor?.secenekler.map((o) => [o.id, o.n]).sort()).toEqual([['AC', 2], ['EC', 1]])
    expect(q.find((x) => x.id === 'cap')?.secenekler.map((o) => o.ad)).toEqual(['\u00D8160 mm', '\u00D8200 mm', '\u00D8300 mm'])
    expect(q.find((x) => x.id === 'ip')?.secenekler.map((o) => o.id).sort()).toEqual(['dis', 'ic'])
  })

  it('iş seçimi: sonuç iş modelleriyle sınırlı, tür sayıları ve tek seçenek kalan koşul kendiliğinden dolar', () => {
    const h = bulucuHesapla(p, { t: 'is', id: 'atex' }, METIN)
    expect(h.props.sonuc).toEqual({ n: 1, turN: 1 })
    expect(h.turSayilari).toEqual({ 'k-aksiyel': 1 })
    const montaj = h.props.sorular?.find((x) => x.id === 'montaj')
    expect(montaj?.sabit).toBe(true)
    expect(montaj?.sabitAd).toBe('duvara ya da pencereye')
  })

  it('cevap seçime eklenir: duvardan egzoz + koruma "dış" yalnız ATEX\'siz dış modeli bırakmaz (M4 korumasız)', () => {
    const h = bulucuHesapla(p, { t: 'is', id: 'duvardan-egzoz', c: { ip: 'dis' } }, METIN)
    expect(h.props.sonuc).toEqual({ n: 0, turN: 0 })
    const h2 = bulucuHesapla(p, { t: 'is', id: 'duvardan-egzoz', c: { motor: 'AC' } }, METIN)
    expect(h2.props.sonuc).toEqual({ n: 1, turN: 1 })
  })

  it('geçersiz seçim (bu grupta olmayan iş) sessizce düşer ve girdi değişmez', () => {
    const girdi = { t: 'is' as const, id: 'yok', c: { motor: 'EC' } }
    const once = JSON.stringify(girdi)
    const h = bulucuHesapla(p, girdi, METIN)
    expect(h.props.secim).toEqual({ c: { motor: 'EC' } })
    expect(JSON.stringify(girdi)).toBe(once)
  })

  it('ihtiyaç ("Bir ihtiyacım var"): koşul tablosundan, sayım model düzeyinde', () => {
    const h = bulucuHesapla(p, {}, METIN)
    expect(h.props.ihtiyaclar?.map((i) => [i.id, i.n])).toEqual([['egzoz', 4], ['taze', 4]])
  })
})

describe('alan süzgeçli işler: Ev ve Ofis (GR-41)', () => {
  it('yalnız serisi o uygulama alanına bağlı modeller sayılır; bağ yoksa iş çizilmez', () => {
    const p = bulucuPaketi(ICERIK, TASLAK_BULUCU_VERISI, 'tr')
    if (p === null) throw new Error('paket kurulamadı')
    expect(p.modeller.filter((m) => m.u !== undefined).map((m) => m.u)).toEqual([['konut-havalandirmasi/mutfak-kanal'], ['konut-havalandirmasi/mutfak-kanal', 'ticari-alan-ofis/kanal']])
    expect(bulucuHesapla(p, { t: 'is', id: 'ofis-havalandirma' }, METIN).props.sonuc).toEqual({ n: 1, turN: 1 })
    const bagsiz: GrupIcerigi = { ...ICERIK, modeller: MODELLER.map((m) => { const k = { ...m }; delete k.alanKodlari; return k }) }
    const ids = bulucuPaketi(bagsiz, TASLAK_BULUCU_VERISI, 'tr')?.isler.map((i) => i.id) ?? []
    expect(ids).not.toContain('ev-havalandirma')
    expect(ids).not.toContain('ofis-havalandirma')
  })
})

describe('seri süzgeçli iş: Sessiz çalışması gereken yer (GR-41)', () => {
  it('yalnız o serinin modelleri sayılır; serinin modeli sayfada yoksa iş çizilmez', () => {
    const p = bulucuPaketi(ICERIK, TASLAK_BULUCU_VERISI, 'tr')
    if (p === null) throw new Error('paket kurulamadı')
    expect(p.modeller.filter((m) => m.z !== undefined).map((m) => m.z)).toEqual(['vortice-lineo-quiet'])
    const h = bulucuHesapla(p, { t: 'is', id: 'sessiz' }, METIN)
    expect(h.props.sonuc).toEqual({ n: 1, turN: 1 })
    expect(h.turSayilari).toEqual({ 'k-kanal': 1 })
    const yok: GrupIcerigi = { ...ICERIK, modeller: MODELLER.map((m) => { const k = { ...m }; delete k.seriKimlik; return k }) }
    expect(bulucuPaketi(yok, TASLAK_BULUCU_VERISI, 'tr')?.isler.map((i) => i.id)).not.toContain('sessiz')
  })
})

describe('Davlumbaz egzoz fanı: QBK SAL KC Evo ailesine göre süzer (GR-41, URN-328)', () => {
  const QBK = 'vortice-vort-qbk-sal-kc-evo'
  const radyal = { id: 'k-radyal', kod: 'centrifugal-fans', slug: 'radyal-fanlar', ad: 'Radyal Fanlar', modelSayisi: 3, markalar: '', seriler: [] }
  const icerik = (qbkKimlik: boolean): GrupIcerigi => ({
    ...ICERIK,
    turSayisi: 3,
    modelSayisi: 7,
    turler: [...ICERIK.turler, radyal],
    modeller: [
      ...MODELLER,
      model('Q1', 'k-radyal', qbkKimlik ? { seriKimlik: QBK } : {}),
      model('Q2', 'k-radyal', qbkKimlik ? { seriKimlik: QBK } : {}),
      model('R3', 'k-radyal', { seriKimlik: 'vortice-vorticent-cms-atex' }),
    ],
  })
  const adres = (tur: string, kimlik: string): string | null => (tur === 'kategori' && kimlik === 'centrifugal-fans' ? '/tr/urunler/radyal-fanlar' : null)

  it('aile sayfada okunuyorsa kart süzer: sayı veriden (yalnız QBK modelleri), yönlendirme ve bağlantı yok', () => {
    const p = bulucuPaketi(icerik(true), TASLAK_BULUCU_VERISI, 'tr', adres)
    if (p === null) throw new Error('paket kurulamadı')
    const is = p.isler.find((i) => i.id === 'mutfak-davlumbaz')
    expect(is?.yonlendir).toBeUndefined()
    expect(is?.hedef).toEqual([['centrifugal-fans', `seri:${QBK}`]])
    const h = bulucuHesapla(p, {}, METIN)
    const kart = h.props.isler?.find((i) => i.id === 'mutfak-davlumbaz')
    expect(kart?.n).toBe(2)
    expect(kart?.href).toBeUndefined()
    // Seçilince sonuç yalnız QBK modelleridir (R3 başka seri).
    expect(bulucuHesapla(p, { t: 'is', id: 'mutfak-davlumbaz' }, METIN).uyanlar).toEqual(['Q1', 'Q2'])
  })

  it('aile sayfada okunmuyorsa bugünkü davranış: sayısız bağlantı kartı', () => {
    const p = bulucuPaketi(icerik(false), TASLAK_BULUCU_VERISI, 'tr', adres)
    if (p === null) throw new Error('paket kurulamadı')
    const is = p.isler.find((i) => i.id === 'mutfak-davlumbaz')
    expect(is?.hedef).toEqual([])
    expect(is?.yonlendir).toEqual({ adres: '/tr/urunler/radyal-fanlar' })
    const kart = bulucuHesapla(p, {}, METIN).props.isler?.find((i) => i.id === 'mutfak-davlumbaz')
    expect('n' in (kart ?? {})).toBe(false)
    expect(kart?.href).toBe('/tr/urunler/radyal-fanlar')
  })
})

describe('süzülemeyen işler ve veri alanı bekleyen çipler (URN-258)', () => {
  const adres = (tur: string, kimlik: string): string | null => (tur === 'uygulama' && kimlik === 'konut' ? '/tr/uygulama-alanlari/konut-havalandirmasi' : null)
  const p = bulucuPaketi(ICERIK, TASLAK_BULUCU_VERISI, 'tr', (tur, kimlik) => adres(tur, kimlik))
  if (p === null) throw new Error('paket kurulamadı')

  it('hedef adres rota çözücüden gelir; çözülemezse adressiz (düğme bir şey yapmaz)', () => {
    // Ev ve Ofis artık uygulama alanı bağıyla süzülür (GR-41); yönlendirme yalnız Davlumbaz'da kaldı.
    expect(p.isler.find((i) => i.id === 'ev-havalandirma')?.yonlendir).toBeUndefined()
    expect(p.isler.find((i) => i.id === 'ev-havalandirma')?.hedef).toEqual([['duct-fans', 'alan:konut-havalandirmasi/mutfak-kanal']])
    expect(p.isler.find((i) => i.id === 'ofis-havalandirma')?.hedef).toEqual([['duct-fans', 'alan:ticari-alan-ofis/kanal']])
    // Sessiz iş artık süzülür (GR-41): seri süzgeci, yönlendirme yok.
    expect(p.isler.find((i) => i.id === 'sessiz')?.yonlendir).toBeUndefined()
    expect(p.isler.find((i) => i.id === 'sessiz')?.hedef).toEqual([['duct-fans', 'seri:vortice-lineo-quiet']])
  })

  it('dört hızlı seçimin hedefi rota tablosunda var (iki dilde); beklenen adresler tohumdan elle yazıldı', () => {
    const beklenen: Array<[string, string, string, string]> = [
      ['kategori', 'centrifugal-fans', '/tr/urunler/radyal-fanlar', '/en/products/centrifugal-fans'],
      ['uygulama', 'konut', '/tr/uygulama-alanlari/konut-havalandirmasi', '/en/applications/residential-ventilation'],
      ['uygulama', 'ofis-ticari', '/tr/uygulama-alanlari/ofis-ve-ticari-bina-havalandirmasi', '/en/applications/office-and-commercial-building-ventilation'],
      ['aile', 'vortice-lineo-quiet', '/tr/urunler/vortice-lineo-quiet-sessiz-kanal-fanlari', '/en/products/vortice-lineo-quiet-inline-duct-fans'],
    ]
    for (const [tur, kimlik, tr, en] of beklenen) {
      expect(rotaAdresi(tur as 'kategori' | 'uygulama' | 'aile', kimlik, 'tr')).toBe(tr)
      expect(rotaAdresi(tur as 'kategori' | 'uygulama' | 'aile', kimlik, 'en')).toBe(en)
    }
    // Veri tablosundaki hedefler de bunlardır.
    const hedefler = TASLAK_BULUCU_VERISI.isler.flatMap((i) => (i.yonlendir === undefined ? [] : [[i.id, i.yonlendir.tur, i.yonlendir.kimlik]]))
    expect(hedefler).toEqual([
      ['mutfak-davlumbaz', 'kategori', 'centrifugal-fans'],
    ])
  })

  it('süzülemeyen iş eşik sayımına girmez: tek gerçek iş varken bulucu yok', () => {
    const tek: GrupIcerigi = { ...ICERIK, turler: [ICERIK.turler[0]!], modeller: [MODELLER[0]!] }
    expect(bulucuPaketi(tek, TASLAK_BULUCU_VERISI, 'tr')).toBeNull()
  })

  it('veri alanı modelde yoksa besleme, ses, sıcaklık çipleri yer tutucu: seçeneksiz, sonucu ve sayıyı değiştirmez; kontrol çizilmez (GR-37)', () => {
    const h = bulucuHesapla(p, {}, METIN)
    const q = h.props.sorular ?? []
    for (const id of ['faz', 'ses', 'sicak']) {
      const s = q.find((x) => x.id === id)
      expect(s?.kat).toBe(2)
      expect(s?.secenekler).toEqual([])
      expect(s?.deger).toBeNull()
    }
    // Prototipte kontrol tek seçenekli olduğu için sorulmaz; çip sırası faz, motor, çap, ses, sıcaklık, koruma (sıcaklık 5.).
    expect(q.find((x) => x.id === 'kontrol')).toBeUndefined()
    const teknik = ['faz', 'motor', 'cap', 'ses', 'sicak', 'ip']
    expect(q.map((x) => x.id).filter((id) => teknik.includes(id))).toEqual(teknik)
    expect(h.props.adet).toBe(4)
    expect(h.props.sonuc).toBeNull()
  })

  it('alan modelde varsa çip gerçek soru olur (yer tutucu kalmaz) ve süzer', () => {
    const dolu: GrupIcerigi = { ...ICERIK, modeller: [{ ...MODELLER[0]!, faz: 1, ses: 38, sicak: 80, kontrol: 'nem' }, { ...MODELLER[1]!, faz: 3, ses: 47, sicak: 40, kontrol: 'sade' }, MODELLER[2]!, MODELLER[3]!] }
    const pd = bulucuPaketi(dolu, TASLAK_BULUCU_VERISI, 'tr')
    if (pd === null) throw new Error('paket kurulamadı')
    const q = bulucuHesapla(pd, {}, METIN).props.sorular ?? []
    expect(q.find((x) => x.id === 'faz')?.secenekler.map((o) => o.id).sort()).toEqual(['1', '3'])
    expect(q.find((x) => x.id === 'ses')?.secenekler.map((o) => o.id).sort()).toEqual(['a', 'b'])
    expect(q.find((x) => x.id === 'sicak')?.secenekler.map((o) => o.id).sort()).toEqual(['var', 'yok'])
    expect(bulucuHesapla(pd, { c: { faz: '1' } }, METIN).props.sonuc).toEqual({ n: 1, turN: 1 })
  })
})

describe('URN-445: ticari fan kümesinde de "+ kontrol" çipi veri varsa çizilir (29 Aralık prototipi esas; #3632 24 Aralık hükmü eskidi)', () => {
  const modeller: GrupIcerigi['modeller'] = [{ ...MODELLER[0]!, kontrol: 'nem' }, { ...MODELLER[1]!, kontrol: 'sade' }, MODELLER[2]!, MODELLER[3]!]
  const kontrolVar = (kod: string): boolean => {
    const pd = bulucuPaketi({ ...ICERIK, kod, modeller }, TASLAK_BULUCU_VERISI, 'tr')
    if (pd === null) throw new Error('paket kurulamadı')
    return (bulucuHesapla(pd, {}, METIN).props.sorular ?? []).some((x) => x.id === 'kontrol')
  }
  it('veride nem ve sade iki değer varsa ticari-fan kümesinde de kontrol çipi çıkar (konut ile aynı)', () => {
    expect(kontrolVar('ticari-fan')).toBe(true)
    expect(kontrolVar('konut')).toBe(true)
  })
})

describe('GR-37: "+ sıcaklık" çipi prototip koşuluyla (en az iki ayrı değer)', () => {
  const sorular = (modeller: GrupIcerigi['modeller']) => {
    const pd = bulucuPaketi({ ...ICERIK, modeller }, TASLAK_BULUCU_VERISI, 'tr')
    if (pd === null) throw new Error('paket kurulamadı')
    return bulucuHesapla(pd, {}, METIN).props.sorular ?? []
  }
  it('alan yalnız bazı modellerde dolu ve hepsi aynı değerdeyse (hepsi 60 °C üstü) çip çizilmez: prototip `ayirir` k.length >= 2 (katalog.js, bulucuIs)', () => {
    const q = sorular([{ ...MODELLER[0]!, sicak: 80 }, { ...MODELLER[1]!, sicak: 70 }, MODELLER[2]!, MODELLER[3]!])
    expect(q.find((x) => x.id === 'sicak')).toBeUndefined()
  })
  it('aynı grupta iki ayrı değer varsa (60 °C üstü ve altı) çip çizilir, "var" ve "yok" seçenekleri sayımla gelir', () => {
    const s = sorular([{ ...MODELLER[0]!, sicak: 80 }, { ...MODELLER[1]!, sicak: 50 }, MODELLER[2]!, MODELLER[3]!]).find((x) => x.id === 'sicak')
    expect(s?.kat).toBe(2)
    expect(s?.secenekler.map((o) => [o.id, o.n]).sort()).toEqual([['var', 1], ['yok', 1]])
  })
})

describe('ticari fan: seçenek sayıları prototiple aynı (GR-36/41)', () => {
  const KODLAR = ['duct-fans', 'axial-industrial-fans', 'centrifugal-fans', 'plug-fans', 'roof-fans', 'cabinet-fans', 'industrial-ceiling-fans']
  const turler = KODLAR.map((kod) => ({ id: `k-${kod}`, kod, slug: kod, ad: kod, modelSayisi: 1, markalar: '', seriler: [] }))
  const icerik: GrupIcerigi = {
    ...ICERIK,
    turSayisi: 7,
    modelSayisi: 7,
    turler,
    turAdlari: Object.fromEntries(turler.map((t) => [t.id, t.ad])),
    modeller: KODLAR.map((kod, i) => model(`T${i}`, `k-${kod}`, { motor: 'AC', cap: 200 + i * 50, ...(i === 0 ? { radon: true, seriKimlik: 'vortice-lineo-quiet', alanKodlari: ['konut-havalandirmasi/mutfak-kanal', 'ticari-alan-ofis/kanal'] } : {}) })),
  }
  const pk = bulucuPaketi(icerik, TASLAK_BULUCU_VERISI, 'tr')
  if (pk === null) throw new Error('paket kurulamadı')
  const h = bulucuHesapla(pk, {}, METIN)

  it('"Bir sorunum var" yalnız modeli olan sorunları çizer, "Bir ihtiyacım var" ile 7 seçenek, hızlı seçim 10', () => {
    for (const s of h.props.sorunlar ?? []) expect(s.n, s.id).toBeGreaterThan(0)
    expect((h.props.sorunlar?.length ?? 0) + (h.props.ihtiyaclar?.length ?? 0)).toBe(7)
    expect(h.props.hizli?.length).toBe(10)
  })

  it('GR-41: Ofis ve mağaza ofis/kanal bölümünün hücreli aspiratör modellerini de sayar (prototipte tür kısıtı yok)', () => {
    const ALAN = ['ticari-alan-ofis/kanal']
    const ofisli: GrupIcerigi = {
      ...icerik,
      modeller: [
        model('K1', 'k-duct-fans', { alanKodlari: ALAN }),
        model('K2', 'k-duct-fans', { alanKodlari: ALAN }),
        model('H1', 'k-cabinet-fans', { alanKodlari: ALAN }),
        model('H2', 'k-cabinet-fans', { alanKodlari: ALAN }),
        model('H3', 'k-cabinet-fans', {}),
        model('R1', 'k-roof-fans', { alanKodlari: ALAN }),
      ],
    }
    const po = bulucuPaketi(ofisli, TASLAK_BULUCU_VERISI, 'tr')
    if (po === null) throw new Error('paket kurulamadı')
    const ho = bulucuHesapla(po, {}, METIN)
    // 2 kanal fanı + 2 hücreli aspiratör; ofis/kanal anahtarı olmayan hücreli ve tür dışı çatı fanı sayılmaz.
    expect(ho.props.hizli?.find((x) => x.id === 'ofis-havalandirma')?.n).toBe(4)
  })

  it('modeli olmayan sorun atılır, seçimi geçersiz sayılır', () => {
    const az: GrupIcerigi = { ...icerik, turler: [turler[1]!, turler[2]!], modeller: icerik.modeller.slice(1, 3) }
    const pa = bulucuPaketi(az, TASLAK_BULUCU_VERISI, 'tr')
    if (pa === null) throw new Error('paket kurulamadı')
    const ha = bulucuHesapla(pa, {}, METIN)
    expect(ha.props.sorunlar?.length ?? 0).toBeLessThan(h.props.sorunlar?.length ?? 99)
    for (const s of ha.props.sorunlar ?? []) expect(s.n).toBeGreaterThan(0)
  })
})

describe('kosulSatirlari', () => {
  it('iki tür için prototip koşul satırları, hücreler sözlükten', () => {
    const p = bulucuPaketi(ICERIK, TASLAK_BULUCU_VERISI, 'tr')
    const s = kosulSatirlari(ICERIK, p, METIN)
    expect(s).toEqual([
      { turId: 'k-kanal', ad: 'Kanal Tipi Fanlar', ne: 'egzoz için, taze hava için', nerede: 'binanın içine', nereye: 'kanal hattına' },
      { turId: 'k-aksiyel', ad: 'Aksiyel Fanlar', ne: 'egzoz için, taze hava için', nerede: 'binanın içine, binanın dışına', nereye: 'duvara ya da pencereye' },
    ])
  })

  it('bulucu yoksa ya da satır 2\'den azsa tablo yok', () => {
    expect(kosulSatirlari(ICERIK, null, METIN)).toEqual([])
    const p = bulucuPaketi(ICERIK, TASLAK_BULUCU_VERISI, 'tr')
    expect(kosulSatirlari({ ...ICERIK, turler: [ICERIK.turler[0]!] }, p, METIN)).toEqual([])
  })
})

describe('GrupGovdesi: bulucu ve tablo', () => {
  beforeEach(() => window.localStorage.clear())
  afterEach(cleanup)

  const veri = (bulucu: GrupSayfaVerisi['bulucu']): GrupSayfaVerisi => ({ icerik: ICERIK, agac: { dugumler: [], bulunulan: '' }, bulucu, adres: '/tr/urunler/fanlar' })
  const ciz = (mobil: boolean, bulucu: GrupSayfaVerisi['bulucu']) =>
    render(
      <OlcuBaglam.Provider value={mobil}>
        <GrupGovdesi dil="tr" veri={veri(bulucu)} />
      </OlcuBaglam.Provider>,
    )

  it('bulucu yokken ne bulucu ne tablo çizilir', () => {
    ciz(false, null)
    expect(screen.queryByRole('region', { name: 'Fan ne iş yapacak?' })).toBeNull()
    expect(screen.queryByText('Hangi tür nerede kullanılır?')).toBeNull()
  })

  it('bulucu varken bölüm adı, hızlı seçim ve "N modeli göster" düğmesi; seçim sayıyı değiştirir', () => {
    ciz(false, bulucuPaketi(ICERIK, TASLAK_BULUCU_VERISI, 'tr'))
    expect(screen.getByRole('region', { name: 'Fan ne iş yapacak?' })).toBeTruthy()
    expect(screen.getByText('Hızlı seçim')).toBeTruthy()
    expect(screen.getByRole('button', { name: /^4\s*modeli göster/ })).toBeTruthy()
    fireEvent.click(screen.getByRole('option', { name: /Patlayıcı ortam \(ATEX\)/ }))
    expect(screen.getByRole('button', { name: /^1\s*modeli göster/ })).toBeTruthy()
  })

  it('Ev ve daire havalandırması uygulama alanına bağlı serilerin modellerini süzer (GR-41)', () => {
    ciz(false, bulucuPaketi(ICERIK, TASLAK_BULUCU_VERISI, 'tr'))
    const kart = screen.getByRole('option', { name: /Ev ve daire havalandırması/ })
    expect(screen.getByRole('option', { name: /Sessiz çalışması gereken yer/ })).toBeTruthy()
    fireEvent.click(kart)
    expect(screen.getByRole('button', { name: /^2\s*modeli göster/ })).toBeTruthy()
  })

  it('tablo: başlık, açık gelir, üç sütun ve tür satırı; düğme aria-expanded', () => {
    ciz(false, bulucuPaketi(ICERIK, TASLAK_BULUCU_VERISI, 'tr'))
    const dugme = screen.getByRole('button', { name: /Hangi tür nerede kullanılır\?/ })
    expect(dugme.getAttribute('aria-expanded')).toBe('true')
    for (const ad of ['Ne için', 'Nerede durur', 'Nereye kurulur']) expect(screen.getByRole('columnheader', { name: new RegExp(ad) })).toBeTruthy()
    expect(screen.getAllByText('egzoz için, taze hava için').length).toBe(2)
    fireEvent.click(dugme)
    expect(dugme.getAttribute('aria-expanded')).toBe('false')
  })

  it('telefon: bulucuda önceki/sonraki okları yok, masaüstünde var', () => {
    const paket = bulucuPaketi(ICERIK, TASLAK_BULUCU_VERISI, 'tr')
    ciz(true, paket)
    expect(screen.queryByRole('button', { name: 'Önceki' })).toBeNull()
    cleanup()
    ciz(false, paket)
    expect(screen.getByRole('button', { name: 'Önceki' })).toBeTruthy()
  })
})
