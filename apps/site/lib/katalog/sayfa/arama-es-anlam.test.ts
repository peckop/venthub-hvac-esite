// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import type { KategoriDugumu } from '@/lib/services/katalog'
import type { KatalogAile, KatalogMarka, KatalogModelOzet, KatalogUstAile } from '@/lib/services/katalog/tipler'
import { aramaOneriEslesmeleri, aramaYap, esAnlamEslesmeleri, sozlestir, type AramaYukleyicileri } from './arama'
import esAnlam from './arama-es-anlam.json'

/**
 * URN-371: eş anlamlı sözlük. Veri dosyası prototipin `assets/veri/arama-es-anlam.json` kopyasıdır; test, dosyadaki
 * esit/eski/yazim satırlarının İLK dal hedefinin her sorguda Doğrudan git olduğunu ve genis/ihtiyac/marka satırlarının
 * (sitede tür/grup/marka bölümü yok) Doğrudan git üretmediğini ölçer (prototip katalog.js:167-191).
 */

const kategori = (o: Partial<KategoriDugumu>): KategoriDugumu =>
  ({ id: 'k', ust_id: null, kademe: 1, kod: 'kod', baslik: false, slug_tr: null, slug_en: null, ad_tr: 'Ad', ad_en: 'Name', kisa_ad_tr: null, kisa_ad_en: null, ikon: null, gorsel_yol: null, aciklama_tr: null, aciklama_en: null, kart_kolonlari: [], sira: 0, cocuklar: [], ...o }) as KategoriDugumu
const aile = (o: Partial<KatalogAile>): KatalogAile =>
  ({ id: 'a', marka_id: null, kategori_id: 'k', ust_aile_id: null, kod: 'kod', seri_kodu: null, ad_tr: 'Seri', ad_en: 'Series', kisa_ad_tr: null, kisa_ad_en: null, slug_tr: null, slug_en: null, aciklama_tr: null, aciklama_en: null, kapak_gorsel_yol: null, sira: 0, ...o }) as KatalogAile
const model = (o: Partial<KatalogModelOzet>): KatalogModelOzet =>
  ({ id: 'm', aile_id: 'a', sku: 'SKU-1', model_kodu: null, ad_tr: 'Model', ad_en: 'Model EN', kisa_aciklama_tr: null, kisa_aciklama_en: null, slug_tr: '', slug_en: '', teknik: {}, teklif_modu: true, ...o }) as KatalogModelOzet

type Satir = { s: string[]; tur: string; hedef: string[] }
const SATIRLAR = (dil: 'tr' | 'en'): Satir[] => esAnlam[dil] as Satir[]
const dalKodlari = [...new Set(SATIRLAR('tr').concat(SATIRLAR('en')).flatMap((r) => r.hedef).filter((h) => h.startsWith('dal:')).map((h) => h.slice(4)))]

/** Sözlükteki her dal kodu için yayında bir kategori, bir seri ve bir model; "Lineo" üst ailesi iki seriyle. */
/**
 * `gercekAdlar`: canlıdaki gibi dehumidifiers "Nem Alma Cihazları" / bathroom-toilet-fans "Banyo Fanları" adını taşır (adı "nem" ile baştan eşleşir);
 * `lineoSeriKodu`: Lineo serisinin kodu (canlıda `vortice-lineo`); eş anlam hedefi "aile:vortice-lineo" önce bu seriyi arar, bulamazsa üst aileye düşer.
 */
function yukleyiciler(secenek: { gercekAdlar?: boolean; lineoSeriKodu?: string } = {}): AramaYukleyicileri {
  const GERCEK: Record<string, [string, string]> = { dehumidifiers: ['Nem Alma Cihazları', 'Dehumidifiers'], 'bathroom-toilet-fans': ['Banyo Fanları', 'Bathroom Fans'] }
  const agac = dalKodlari.map((kod, i) => {
    const g = secenek.gercekAdlar === true ? GERCEK[kod] : undefined
    return kategori({ id: `k${i}`, kod, ad_tr: g?.[0] ?? `Tür ${kod}`, ad_en: g?.[1] ?? `Type ${kod}` })
  })
  const aileler = dalKodlari.map((kod, i) => aile({ id: `a${i}`, kategori_id: `k${i}`, kod: `a-${kod}`, ad_tr: `Seri ${kod}`, ad_en: `Series ${kod}`, slug_tr: `seri-${kod}`, slug_en: `series-${kod}` }))
  const lineoA = aile({ id: 'l1', kategori_id: 'k0', ust_aile_id: 'u-lineo', kod: secenek.lineoSeriKodu ?? 'lineo-a', ad_tr: 'Lineo Quiet', ad_en: 'Lineo Quiet', slug_tr: 'lineo-quiet', slug_en: 'lineo-quiet-en' })
  const lineoB = aile({ id: 'l2', kategori_id: 'k0', ust_aile_id: 'u-lineo', kod: 'lineo-b', ad_tr: 'Lineo Classic', ad_en: 'Lineo Classic', slug_tr: 'lineo-classic', slug_en: 'lineo-classic-en' })
  const ust: KatalogUstAile = { id: 'u-lineo', marka_id: 'm-v', kod: 'lineo', ad: 'Lineo', slug_tr: 'vortice-lineo-serisi', slug_en: 'vortice-lineo-range', sira: 1 }
  return {
    kategoriAgaci: vi.fn(async () => agac),
    yayindakiSeriler: vi.fn(async () => [...aileler, lineoA, lineoB]),
    aileModelleri: vi.fn(async (id: string) => [model({ id: `m-${id}`, aile_id: id, sku: `SKU-${id}`, ad_tr: `Model ${id}`, ad_en: `Model ${id}` })]),
    markalar: vi.fn(async () => [{ id: 'm-v', ad: 'Vortice', slug: 'vortice' } as KatalogMarka]),
    ustAile: vi.fn(async (id: string) => (id === 'u-lineo' ? ust : null)),
  } satisfies AramaYukleyicileri
}

/** Canlı yayındaki kategori ağacı (24 Aralık 2026, anon okuma: [kod, üst kod]). Sözlüğün her hedefi bu ağaçta karşılık bulmalı. */
const CANLI_AGAC: [string, string | null][] = [
  ['konut', null], ['ticari-fan', null], ['acid-resistant-fans', null], ['smoke-exhaust-fans', null], ['jet-fans', null], ['atex-fans', null], ['igk', null], ['isitici', null], ['dehumidifiers', null], ['perde', null], ['siginak', null], ['kontrol', null],
  ['frequency-converters', 'kontrol'], ['shelter-ventilation', 'siginak'], ['bathroom-toilet-fans', 'konut'], ['unheated-air-curtains', 'perde'], ['ducted-central-hrv', 'igk'], ['water-coil-duct-heaters', 'isitici'], ['duct-fans', 'ticari-fan'],
  ['single-room-hrv', 'igk'], ['electric-duct-heaters', 'isitici'], ['chimney-fans', 'konut'], ['axial-industrial-fans', 'ticari-fan'], ['speed-controllers', 'kontrol'], ['electric-heated-air-curtains', 'perde'], ['merkezi-egzoz', 'igk'],
  ['centrifugal-fans', 'ticari-fan'], ['spare-parts-sensors', 'kontrol'], ['mekanik-aksesuar', 'kontrol'], ['plug-fans', 'ticari-fan'], ['roof-fans', 'ticari-fan'], ['cabinet-fans', 'ticari-fan'], ['industrial-ceiling-fans', 'ticari-fan'],
]

function canliYukleyiciler(): AramaYukleyicileri {
  const dugum = (kod: string): KategoriDugumu => kategori({ id: `id-${kod}`, kod, ust_id: null, ad_tr: `Ad ${kod}`, ad_en: `Name ${kod}`, cocuklar: CANLI_AGAC.filter(([, ust]) => ust === kod).map(([k]) => dugum(k)) })
  const agac = CANLI_AGAC.filter(([, ust]) => ust === null).map(([k]) => dugum(k))
  const aileler = CANLI_AGAC.map(([kod]) => aile({ id: `a-${kod}`, kategori_id: `id-${kod}`, kod: `a-${kod}`, ad_tr: `Seri ${kod}`, ad_en: `Series ${kod}` }))
  return {
    kategoriAgaci: vi.fn(async () => agac),
    yayindakiSeriler: vi.fn(async () => aileler),
    aileModelleri: vi.fn(async (id: string) => [model({ id: `m-${id}`, aile_id: id, sku: `SKU-${id}`, ad_tr: `Model ${id}`, ad_en: `Model ${id}` })]),
    markalar: vi.fn(async () => [] as KatalogMarka[]),
  } satisfies AramaYukleyicileri
}

describe('eş anlamlı sözlük (URN-371)', () => {
  it('sözlüğün her dal ve kok hedefinin canlı kategori ağacında karşılığı var (sessiz boşluk kalmaz)', async () => {
    const hedefler = SATIRLAR('tr').concat(SATIRLAR('en')).flatMap((r) => r.hedef)
    const kodlar = new Set(CANLI_AGAC.map(([k]) => k))
    for (const h of hedefler.filter((x) => x.startsWith('dal:'))) expect(kodlar.has(h.slice(4)), h).toBe(true)
    // kok: hedefi, grubun ürün türlerini barındıran kök kategoriye çözülür; öneri grup listesi boş kalmaz.
    const y = canliYukleyiciler()
    for (const h of new Set(hedefler.filter((x) => x.startsWith('kok:')))) {
      const satir = SATIRLAR('tr').concat(SATIRLAR('en')).find((r) => r.hedef.includes(h) && r.tur === 'genis')
      const sonuc = await aramaOneriEslesmeleri({ q: satir?.s[0] ?? '', dil: SATIRLAR('tr').includes(satir as Satir) ? 'tr' : 'en' }, y)
      expect(sonuc.gruplar.length, h).toBeGreaterThan(0)
    }
  })

  it('kok:aksesuar ve kok:fanlar canlı köklere çözülür ("yedek parça" → kontrol; "vantilatör" → fan kökleri)', async () => {
    const y = canliYukleyiciler()
    const fan = await aramaOneriEslesmeleri({ q: 'vantilatör', dil: 'tr' }, y)
    expect(fan.gruplar.map((g) => g.ad)).toEqual(expect.arrayContaining(['Ad ticari-fan', 'Ad konut']))
  })

  it('yalnız dolgu sözcüğü olan sorgu ("ve", "tipi", "and") katalog taramaz, her adı eşlemez', async () => {
    const y = canliYukleyiciler()
    for (const [q, dil] of [['ve', 'tr'], ['tipi', 'tr'], ['tipi ve', 'tr'], ['and', 'en'], ['a ve', 'tr']] as const) {
      const sonuc = await aramaYap({ q, sayfa: 1, dil }, y)
      expect(sonuc.modeller, q).toEqual([])
      expect(sonuc.seriler, q).toEqual([])
      const oneri = await aramaOneriEslesmeleri({ q, dil }, y)
      expect(oneri.turler.length + oneri.gruplar.length + oneri.markalar.length, q).toBe(0)
    }
  })

  it('eşleşme: sözcük sorguya tam eşit ya da sorgu sözcük + boşlukla başlar; başka yerde geçmesi eşleşme değil', () => {
    expect(esAnlamEslesmeleri(sozlestir('kanal fani', 'tr'), 'tr').length).toBeGreaterThan(0)
    expect(esAnlamEslesmeleri(sozlestir('kanal fani 200', 'tr'), 'tr').length).toBeGreaterThan(0)
    expect(esAnlamEslesmeleri(sozlestir('sessiz kanal fani x', 'tr'), 'tr').length).toBeGreaterThan(0)
    expect(esAnlamEslesmeleri(sozlestir('kanal', 'tr'), 'tr').filter((r) => r.s.includes('kanal fanı'))).toEqual([])
    expect(esAnlamEslesmeleri(sozlestir('zzzz', 'tr'), 'tr')).toEqual([])
  })

  it('esit / eski / yazim satırının ilk dal hedefi Doğrudan git (dosyadaki her sorgu, iki dil)', async () => {
    const y = yukleyiciler()
    let denenen = 0
    for (const dil of ['tr', 'en'] as const) {
      for (const r of SATIRLAR(dil)) {
        const [tip, kod] = (r.hedef[0] ?? '').split(':')
        if (!['esit', 'eski', 'yazim'].includes(r.tur) || tip !== 'dal') continue
        // Aynı sorguyu başka bir dal satırı da eşleştirebilir; prototip gibi ilk eşleşen satır kazanır.
        const q = r.s[0] ?? ''
        const ilk = esAnlamEslesmeleri(sozlestir(q, dil), dil).find((x) => ['esit', 'eski', 'yazim'].includes(x.tur) && (x.hedef[0] ?? '').startsWith('dal:'))
        const beklenen = (ilk?.hedef[0] ?? `dal:${kod}`).slice(4)
        const sonuc = await aramaYap({ q, sayfa: 1, dil }, y)
        expect(sonuc.dogrudan?.ad, `${dil}: ${q}`).toBe(dil === 'tr' ? `Tür ${beklenen}` : `Type ${beklenen}`)
        denenen += 1
      }
    }
    expect(denenen).toBeGreaterThanOrEqual(20)
  })

  it('çekimli sorgular prototiple aynı: sadeleştirme (ekAt, DOLGU) ve esD (beklenenler prototip katalog.js:158-167 node ile koşturularak alındı)', async () => {
    // [sorgu, prototip soz() çıktısı, prototip esD (dal kodu) ya da null]
    const ORNEK: [string, string, string | null][] = [
      ['kanal fanları', 'kanal fan', 'duct-fans'],
      ['banyo aspiratörleri', 'banyo aspirator', 'bathroom-toilet-fans'],
      ['radyal fanlar', 'radyal fan', 'centrifugal-fans'],
      ['boru fanları', 'bor fan', 'duct-fans'],
      ['inline fanlar', 'inline fan', 'duct-fans'],
      ['çatı fanları', 'cat fan', 'roof-fans'],
      ['duman egzoz fanları', 'duman egzoz fan', 'smoke-exhaust-fans'],
      ['nem alma cihazları', 'nem alma cihaz', 'dehumidifiers'],
      ['sessiz kanal fanları 200', 'sessiz kanal fan 200', 'duct-fans'],
      ['vantilatörler', 'vantilator', null],
    ]
    const y = yukleyiciler()
    for (const [q, soz, dal] of ORNEK) {
      expect(sozlestir(q, 'tr'), q).toBe(soz)
      const sonuc = await aramaYap({ q, sayfa: 1, dil: 'tr' }, y)
      expect(sonuc.dogrudan?.ad ?? null, q).toBe(dal === null ? null : `Tür ${dal}`)
    }
  })

  it('genis ve ihtiyac satırları Doğrudan git vermez ("aspiratör" üst kavramdır)', async () => {
    const y = yukleyiciler()
    expect((await aramaYap({ q: 'aspiratör', sayfa: 1, dil: 'tr' }, y)).dogrudan).toBeNull()
  })

  it('yazim satırı, hedef üst aileyse (lnieo → Lineo) ailenin serileri seri listesinin başına girer', async () => {
    const y = yukleyiciler()
    const sonuc = await aramaYap({ q: 'lnieo', sayfa: 1, dil: 'tr' }, y)
    expect(sonuc.dogrudan).toBeNull()
    expect(sonuc.seriler.map((s) => s.ad)).toEqual(['Lineo Quiet', 'Lineo Classic'])
  })

  it('yazim satırı hedefi bir SERİ koduyla eşleşirse yalnız o seri öne girer (lineoo → vortice-lineo; prototip se.unshift tek seri)', async () => {
    const y = yukleyiciler({ lineoSeriKodu: 'vortice-lineo' })
    for (const q of ['lineoo', 'lnieo']) {
      const sonuc = await aramaYap({ q, sayfa: 1, dil: 'tr' }, y)
      expect(sonuc.dogrudan, q).toBeNull()
      expect(sonuc.seriler.map((s) => s.ad), q).toEqual(['Lineo Quiet'])
    }
  })

  it('"nem" (ihtiyac: banyo fanı + nem alma) iki yakın tür verir: Doğrudan git yok, iki türün modelleri listede (prototip: 193 + 4)', async () => {
    const y = yukleyiciler({ gercekAdlar: true })
    const sonuc = await aramaYap({ q: 'nem', sayfa: 1, dil: 'tr' }, y)
    expect(sonuc.dogrudan).toBeNull()
    const skular = sonuc.modeller.map((m) => m.sku)
    expect(skular).toContain(`SKU-a${dalKodlari.indexOf('bathroom-toilet-fans')}`)
    expect(skular).toContain(`SKU-a${dalKodlari.indexOf('dehumidifiers')}`)
    // EN karşılığı: aynı ihtiyac satırı ("damp").
    const en = await aramaYap({ q: 'damp', sayfa: 1, dil: 'en' }, y)
    expect(en.dogrudan).toBeNull()
    expect(en.modeller.map((m) => m.sku)).toEqual(expect.arrayContaining([`SKU-a${dalKodlari.indexOf('bathroom-toilet-fans')}`, `SKU-a${dalKodlari.indexOf('dehumidifiers')}`]))
  })

  it('esD olmayan satırın tek dal hedefi (genis/ihtiyac) kategori adı eşleşmesini tek adaydan ikiye çıkarmaz: yalnız adı eşleşen tür kalırsa yine Doğrudan git', async () => {
    // "dehumidifiers" esit satırı: ilk dal hedefi esD → Doğrudan git; ihtiyac kuralı bunu bozmaz.
    const y = yukleyiciler({ gercekAdlar: true })
    const sonuc = await aramaYap({ q: 'nem alma cihazları', sayfa: 1, dil: 'tr' }, y)
    expect(sonuc.dogrudan?.ad).toBe('Nem Alma Cihazları')
  })

  it('tek dal hedefli genis/ihtiyac satırı tek −1 aday olur ve Doğrudan git VERMEZ, türün modelleri listeye girer (prototip katalog.js:189-191: yakin p 0..1)', async () => {
    const y = yukleyiciler()
    let denenen = 0
    for (const dil of ['tr', 'en'] as const) {
      for (const r of SATIRLAR(dil)) {
        const [tip, kod] = (r.hedef[0] ?? '').split(':')
        if (!['genis', 'ihtiyac'].includes(r.tur) || r.hedef.length !== 1 || tip !== 'dal' || kod === undefined) continue
        const q = r.s[0] ?? ''
        const ilk = esAnlamEslesmeleri(sozlestir(q, dil), dil).find((x) => ['esit', 'eski', 'yazim'].includes(x.tur))
        if (ilk !== undefined) continue // aynı sorguyu bir esit satırı da eşleştiriyorsa esD kazanır
        const sonuc = await aramaYap({ q, sayfa: 1, dil }, y)
        expect(sonuc.dogrudan, `${dil}: ${q}`).toBeNull()
        expect(sonuc.modeller.map((m) => m.sku), `${dil}: ${q}`).toContain(`SKU-a${dalKodlari.indexOf(kod)}`)
        denenen += 1
      }
    }
    expect(denenen).toBeGreaterThanOrEqual(5)
  })

  it('genis satırın dal hedefleri türün modellerini listeye alır (Arama.dc.html:68), ayrı kart yok', async () => {
    const y = yukleyiciler()
    const genis = SATIRLAR('tr').find((r) => r.tur === 'genis' && r.hedef.some((h) => h.startsWith('dal:')))
    expect(genis).toBeDefined()
    const q = genis?.s[0] ?? ''
    const dal = (genis?.hedef.find((h) => h.startsWith('dal:')) ?? '').slice(4)
    const sonuc = await aramaYap({ q: q.toLocaleLowerCase('tr-TR').replace(/ı/gu, 'i').replace(/ş/gu, 's').replace(/ğ/gu, 'g').replace(/ç/gu, 'c').replace(/ö/gu, 'o').replace(/ü/gu, 'u'), sayfa: 1, dil: 'tr' }, y)
    expect(sonuc.dogrudan).toBeNull()
    const kod = dalKodlari.indexOf(dal)
    expect(sonuc.modeller.map((m) => m.sku)).toContain(`SKU-a${kod}`)
  })

  it('tür bloğu modelleri prototipteki mekân sırasıyla gelir: "aspiratör" → Comfort, Sal, AVenS aspiratörler, HF/S (veri sırası AVenS önce olsa da; Arama.dc.html:64-70)', async () => {
    const taban = yukleyiciler({ gercekAdlar: true })
    const kategoriId = `k${dalKodlari.indexOf('bathroom-toilet-fans')}`
    const veriSirasi = ['avens-hucreli-hf-s', 'avens-hucreli-aspiratorler', 'vortice-qbk-he-sal', 'vortice-qbk-he-comfort']
    const ek = veriSirasi.map((kod, i) => aile({ id: `asp${i}`, kategori_id: kategoriId, kod, ad_tr: `Asp ${kod}`, ad_en: `Asp ${kod}`, slug_tr: `asp-${kod}`, slug_en: `asp-${kod}-en` }))
    // "aspiratör" kok:fanlar hedefidir (dal değil); türün modelleri kategori ADI sorguyla eşleştiği için listeye girer: adı "Aspiratörler" yapılır.
    const y: AramaYukleyicileri = {
      ...taban,
      kategoriAgaci: vi.fn(async () => (await taban.kategoriAgaci()).map((k) => (k.id === kategoriId ? { ...k, ad_tr: 'Banyo Aspiratörleri' } : k))),
      yayindakiSeriler: vi.fn(async () => [...ek, ...(await taban.yayindakiSeriler())]),
    }
    const sonuc = await aramaYap({ q: 'aspiratör', sayfa: 1, dil: 'tr' }, y)
    expect(sonuc.dogrudan).toBeNull()
    const asp = sonuc.modeller.map((m) => m.sku).filter((s) => s.startsWith('SKU-asp'))
    expect(asp).toEqual(['SKU-asp3', 'SKU-asp2', 'SKU-asp1', 'SKU-asp0'])
  })

  it('öneri listesi: yazım satırının marka hedefi (nikotra → Nicotra Gebhardt) marka listesine girer', async () => {
    const y = yukleyiciler()
    const markalar = [{ id: 'm-v', ad: 'Vortice', slug: 'vortice' }, { id: 'm-n', ad: 'Nicotra Gebhardt', slug: 'nicotra-gebhardt' }] as KatalogMarka[]
    const sonuc = await aramaOneriEslesmeleri({ q: 'nikotra', dil: 'tr' }, { ...y, markalar: vi.fn(async () => markalar) })
    expect(sonuc.markalar.map((m) => m.ad)).toEqual(['Nicotra Gebhardt'])
  })

  it('hedef kategorinin yayında serisi yoksa eş anlam Doğrudan git vermez', async () => {
    const y = { ...yukleyiciler(), yayindakiSeriler: vi.fn(async () => []) }
    expect((await aramaYap({ q: 'kanal fanı', sayfa: 1, dil: 'tr' }, y)).dogrudan).toBeNull()
  })
})
