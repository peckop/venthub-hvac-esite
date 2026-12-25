/**
 * KTL-338 (OPS-910 düz kolon dilimi): model sırası, seri görünen adı ve rehber yazısı EN alanları için yeni betik gerekmez.
 * KTL-271 / KTL-272 / KTL-289 manifestleri genel paket biçimine çevrilir, genel yazıcının kurallarından geçer ve yazıcının kuru koşusu
 * "canlı zaten yazılan hâlde" durumunda hiçbir şey yazmaz. Ağa çıkmaz (sahte Supabase); çeviri yalnız bu testtedir.
 * Sayılar manifestlerden ve eski kural dosyalarının bildirdiği sabitlerden okunur.
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { calis, metinIcerikIhlalleri } from '../veri-paketi-yaz.mjs'
import { ONAYLI_KIRACI, TABLOLAR, paketIhlalleri } from '../veri-paketi-kurallar.mjs'
import { BEKLENEN_AILE, BEKLENEN_SAYIM } from '../ktl271-seri-adi-kurallar.mjs'
import { BEKLENEN_MODEL, BEKLENEN_SERI } from '../ktl272-model-sirasi-kurallar.mjs'
import { BEKLENEN_HUCRE, BEKLENEN_YAZI } from '../ktl289-yazi-en-kurallar.mjs'

interface Satir { tablo: string; anahtar: string; hucre: string; yeni: unknown; beklenen_eski: unknown; kaynak: string; alinti: string }
interface AdSatiri { kod: string; alan: string; onceki?: string | null; deger: string; kaynak: string; alinti: string }
interface SiraSatiri { sku: string; seri: string; sira: number }

const oku = (ad: string) => JSON.parse(readFileSync(join(__dirname, '..', `${ad}-manifest.json`), 'utf8'))
const m271 = oku('ktl271-seri-adi')
const m272 = oku('ktl272-model-sirasi')
const m289 = oku('ktl289-yazi-en')

const metinSatiri = (tablo: string) => (s: AdSatiri): Satir => ({ tablo, anahtar: s.kod, hucre: s.alan, yeni: s.deger, beklenen_eski: s.onceki ?? null, kaynak: s.kaynak, alinti: s.alinti })

/** Onaylı kayıttan genel pakete: sayım ve hedef satırlardan türetilir (eski sayım sabitleri ayrıca denetlenir). */
function paketKur(paket: string, onayNo: string, satirlar: Satir[], tur: 'metin' | 'sayi', kaynakDosyalar: unknown[] = []) {
  const sayim: Record<string, number> = {}
  for (const s of satirlar) sayim[`${s.tablo}.${s.hucre}`] = (sayim[`${s.tablo}.${s.hucre}`] ?? 0) + 1
  return {
    paket, onay_no: onayNo, kiraci: ONAYLI_KIRACI,
    kaynak_dosyalar: kaynakDosyalar,
    ...(kaynakDosyalar.length ? {} : { kaynak_dosyasiz_gerekce: 'eski manifestte kaynak dosya listesi yok' }),
    alan_kurallari: Object.fromEntries(Object.keys(sayim).map((ad) => [ad, { tur }])),
    beklenen_sayim: sayim,
    beklenen_hedef: new Set(satirlar.map((s) => `${s.tablo}/${s.anahtar}`)).size,
    satirlar,
  }
}
const numara = (x: string) => x.replace(/^OPS-/, '')

const PAKETLER = {
  'ktl271-seri-adi': paketKur('ktl271-seri-adi', numara(m271.onay_kalemi), (m271.satirlar as AdSatiri[]).map(metinSatiri('katalog_aile')), 'metin'),
  // ktl272 satırında kaynak/alıntı alanı yok: manifest başlığındaki kaynak ve satırın seri+sıra bilgisi yazılır. Kaynak dosya yolu manifestin `kaynak` metninden gelir.
  'ktl272-model-sirasi': paketKur(
    'ktl272-model-sirasi',
    numara(m272.onay),
    (m272.model_siralari as SiraSatiri[]).map((s): Satir => ({ tablo: 'katalog_model', anahtar: s.sku, hucre: 'sira', yeni: s.sira, beklenen_eski: null, kaynak: String(m272.kaynak), alinti: `aile[${s.seri}].urun sırası ${s.sira}` })),
    'sayi',
    [{ yol: /(\S+katalog-\S+?\.json)/.exec(String(m272.kaynak))?.[1], sha256: m272.kaynak_dosya_sha256 }],
  ),
  // KTL-289 manifesti numara taşımaz: eski yazıcının başlığındaki OPS numarası
  'ktl289-yazi-en': paketKur('ktl289-yazi-en', '895', (m289.yazi_en as AdSatiri[]).map(metinSatiri('icerik_yazi')), 'metin', m289.kaynak_dosyalar),
}
const ADLAR = Object.keys(PAKETLER) as (keyof typeof PAKETLER)[]
const kolonlari = (ad: keyof typeof PAKETLER) => [...new Set(PAKETLER[ad].satirlar.map((s) => `${s.tablo}.${s.hucre}`))].sort()

describe('eski paketlerin genel pakete çevirisi', () => {
  it('satır sayıları manifestle ve eski paketin bildirdiği sayımla aynıdır', () => {
    const a = PAKETLER['ktl271-seri-adi']
    expect(a.satirlar).toHaveLength(m271.satirlar.length)
    expect(a.beklenen_sayim).toEqual(Object.fromEntries(Object.entries(BEKLENEN_SAYIM).map(([k, n]) => [`katalog_aile.${k}`, n])))
    expect(a.beklenen_hedef).toBe(BEKLENEN_AILE)

    const b = PAKETLER['ktl272-model-sirasi']
    expect(b.satirlar).toHaveLength(m272.model_siralari.length)
    expect(b.satirlar).toHaveLength(BEKLENEN_MODEL)
    expect(b.beklenen_hedef).toBe(BEKLENEN_MODEL)
    expect(m272.seri_sayisi).toBe(BEKLENEN_SERI)
    expect(new Set((m272.model_siralari as SiraSatiri[]).map((s) => s.seri)).size).toBe(BEKLENEN_SERI)

    const c = PAKETLER['ktl289-yazi-en']
    expect(c.satirlar).toHaveLength(m289.yazi_en.length)
    expect(c.satirlar).toHaveLength(BEKLENEN_HUCRE)
    expect(c.beklenen_hedef).toBe(BEKLENEN_YAZI)
  })

  it('eski önceki ve yeni değerler aynen korunur', () => {
    const cift = (l: Satir[]) => l.map((s) => [s.anahtar, s.hucre, s.beklenen_eski, s.yeni])
    const eski = (l: AdSatiri[]) => l.map((s) => [s.kod, s.alan, s.onceki ?? null, s.deger])
    expect(cift(PAKETLER['ktl271-seri-adi'].satirlar)).toEqual(eski(m271.satirlar))
    expect(cift(PAKETLER['ktl289-yazi-en'].satirlar)).toEqual(eski(m289.yazi_en))
    expect(cift(PAKETLER['ktl272-model-sirasi'].satirlar)).toEqual((m272.model_siralari as SiraSatiri[]).map((s) => [s.sku, 'sira', null, s.sira]))
  })

  it.each(ADLAR)('%s: bütün satırlar genel yazıcının kurallarından engelsiz geçer', (ad) => {
    for (const s of PAKETLER[ad].satirlar) expect(TABLOLAR[s.tablo as keyof typeof TABLOLAR].kolonlar).toContain(s.hucre)
    expect(paketIhlalleri(PAKETLER[ad])).toEqual([])
    expect(metinIcerikIhlalleri(PAKETLER[ad])).toEqual([])
  })

  it('izinli kolon listesi dardır: üç iş yalnız bu kolonlara dokunur, listeler genişlememiştir', () => {
    expect(kolonlari('ktl271-seri-adi')).toEqual(['katalog_aile.kisa_ad_en', 'katalog_aile.kisa_ad_tr'])
    expect(kolonlari('ktl272-model-sirasi')).toEqual(['katalog_model.sira'])
    expect(kolonlari('ktl289-yazi-en')).toEqual(['icerik_yazi.baslik_en', 'icerik_yazi.kart_ozeti_en'])
    expect(TABLOLAR.katalog_aile.kolonlar).toEqual(['olcu_cizimi', 'seri_kaydi', 'aciklama_tr', 'aciklama_en', 'kisa_ad_tr', 'kisa_ad_en', 'kapak_gorsel_yol'])
    expect(TABLOLAR.katalog_model.kolonlar).toEqual(['teknik', 'sira', 'kisa_aciklama_tr', 'kisa_aciklama_en', 'ad_en', 'slug_tr', 'slug_en', 'ekstra', 'kontrol', 'hiz_profili', 'hiz_profili_kaynak', 'isi_egrisi', 'isi_egrisi_kaynak'])
    expect(TABLOLAR.icerik_yazi.kolonlar).toEqual(['baslik_en', 'ozet_en', 'kart_ozeti_en'])
  })

  it.each([
    ['ktl271-seri-adi', 'ad_tr'],
    ['ktl271-seri-adi', 'durum'],
    ['ktl272-model-sirasi', 'ad_tr'],
    ['ktl272-model-sirasi', 'durum'],
    ['ktl289-yazi-en', 'slug_en'],
    ['ktl289-yazi-en', 'baslik_tr'],
  ] as const)('%s: izinsiz kolon %s reddedilir', (ad, hucre) => {
    const p = structuredClone(PAKETLER[ad])
    p.satirlar[0].hucre = hucre
    expect(paketIhlalleri(p).join(' | ')).toContain('hücre bu tabloda yazılamaz')
  })
})

describe('genel yazıcının kuru koşusu (sahte canlı: eski paketler uygulanmış)', () => {
  let dizin: string
  let istekler: { yontem: string; adres: string }[]
  let gunluk: string[]

  beforeEach(() => {
    dizin = mkdtempSync(join(tmpdir(), 'ktl338-'))
    istekler = []
    gunluk = []
    vi.stubEnv('SUPABASE_URL', 'http://sahte.local')
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'sahte-anahtar')
    vi.spyOn(console, 'log').mockImplementation((m) => { gunluk.push(String(m)) })
    vi.spyOn(console, 'error').mockImplementation((m) => { gunluk.push(String(m)) })
  })
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    rmSync(dizin, { recursive: true, force: true })
  })

  async function kos(ad: keyof typeof PAKETLER, boz?: (canli: Map<string, Record<string, unknown>>) => void) {
    const p = PAKETLER[ad]
    const tablo = p.satirlar[0].tablo as keyof typeof TABLOLAR
    const anahtarKolonu = TABLOLAR[tablo].anahtar
    const canli = new Map<string, Record<string, unknown>>()
    for (const s of p.satirlar) canli.set(s.anahtar, { ...(canli.get(s.anahtar) ?? { [anahtarKolonu]: s.anahtar, durum: 'yayinda' }), [s.hucre]: s.yeni })
    boz?.(canli)
    vi.stubGlobal('fetch', async (adres: string, secenek: RequestInit = {}) => {
      istekler.push({ yontem: secenek.method ?? 'GET', adres })
      const istenen = new URL(adres).searchParams.get(anahtarKolonu)?.replace(/^in\.\(|\)$/g, '').split(',') ?? []
      return new Response(JSON.stringify(istenen.flatMap((x) => canli.get(x) ?? [])), { status: 200 })
    })
    const yol = join(dizin, `${ad}.json`)
    writeFileSync(yol, JSON.stringify(p))
    const cikis = await calis({ paket: ad, cikti: dizin }, p, yol)
    const plan = JSON.parse(readFileSync(join(dizin, `plan-${ad}.json`), 'utf8')) as { satirlar: { durum: string }[] }
    return { cikis, plan }
  }

  it.each(ADLAR)('%s: her hücre zaten-yeni, yalnız dar okuma, RPC yok', async (ad) => {
    const { cikis, plan } = await kos(ad)
    expect(cikis).toBe(0)
    expect(plan.satirlar).toHaveLength(PAKETLER[ad].satirlar.length)
    expect(new Set(plan.satirlar.map((s) => s.durum))).toEqual(new Set(['zaten-yeni']))
    expect(gunluk.join('\n')).toContain('Yazılacak satır yok')
    const izinliKolonlar = new Set(['durum', TABLOLAR[PAKETLER[ad].satirlar[0].tablo as keyof typeof TABLOLAR].anahtar, ...PAKETLER[ad].satirlar.map((s) => s.hucre)])
    for (const i of istekler) {
      expect(i.yontem).toBe('GET')
      expect(i.adres).not.toContain('rpc/')
      for (const k of new URL(i.adres).searchParams.get('select')!.split(',')) expect(izinliKolonlar).toContain(k)
    }
  })

  it('canlıda başka dolu değer varsa zaten-yeni sayılmaz ve hiçbir şey yazılmaz', async () => {
    const ilk = PAKETLER['ktl272-model-sirasi'].satirlar[0]
    const { cikis } = await kos('ktl272-model-sirasi', (c) => { c.set(ilk.anahtar, { ...c.get(ilk.anahtar), sira: Number(ilk.yeni) + 1000 }) })
    expect(cikis).toBe(3)
    expect(gunluk.join('\n')).toContain('dolu-farkli')
    expect(istekler.every((i) => i.yontem === 'GET')).toBe(true)
  })
})
