// @vitest-environment node
import { mkdtemp, readdir, readFile, rm, stat, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DERLEME_DIZINI_ENV, DERLEME_KIMLIGI_ENV } from '@/lib/supabase/derleme-kimligi'
import { VITRIN_KIRACI_ID } from '@/lib/tazeleme/kiraci'
import { derlemeKataloguKur } from './derleme-okuma'
import { paylasimAyari, surecArasiOku, ZARF_SURUMU, type PaylasimAyari } from './derleme-paylasim'
import { aileGetir, kategoriSerileri } from './aile'
import { sahteVeritabani, type SatirVerisi } from './test-destek'

/**
 * ALT-460 madde 2: derleme işçileri anlık görüntü tablolarını SÜREÇLER ARASI bir kez okur (ilk okuyan dosyaya atomik yazar, diğerleri dosyadan okur).
 * Gerçek dosya sistemi ve gerçek `wx` kilidi kullanılır (mock yok): eşzamanlı çağrılar işçi süreçlerinin yarışını aynı ilkellerle (kilit, rename) yaşar.
 */

let dizin: string
let ayar: PaylasimAyari
let uyarilar: string[]
let yazilan: ReturnType<typeof vi.spyOn>
let bilgiler: string[]
let bilgiYazilan: ReturnType<typeof vi.spyOn>

const KIMLIK = 'kimlik-a'
const SATIRLAR = [{ id: 'a', ad: 'Alfa', ic: { x: [1, 2] }, bos: null }, { id: 'b', ad: 'Beta', ic: null, bos: null }]

beforeEach(async () => {
  dizin = await mkdtemp(path.join(tmpdir(), 'vh-derleme-paylasim-'))
  ayar = { dizin, kimlik: KIMLIK, kiraci: VITRIN_KIRACI_ID, kaynak: 'https://proje.test' }
  uyarilar = []
  yazilan = vi.spyOn(process.stderr, 'write').mockImplementation((parca: unknown) => {
    uyarilar.push(String(parca))
    return true
  })
  bilgiler = []
  bilgiYazilan = vi.spyOn(process.stdout, 'write').mockImplementation((parca: unknown) => {
    if (String(parca).startsWith('[derleme-paylasim]')) bilgiler.push(String(parca).trimEnd())
    return true
  })
})

afterEach(async () => {
  yazilan.mockRestore()
  bilgiYazilan.mockRestore()
  await rm(dizin, { recursive: true, force: true })
})

const olaylar = (): string[] => uyarilar.map((s) => (JSON.parse(s) as { olay: string }).olay)
const ZARF = (veri: unknown, oz: Record<string, unknown> = {}) =>
  JSON.stringify({ surum: ZARF_SURUMU, kimlik: KIMLIK, kiraci: VITRIN_KIRACI_ID, kaynak: 'https://proje.test', ad: 'aile', veri, ...oz })

describe('paylasimAyari', () => {
  it('kimlik ya da dizin yoksa null (çalışma anı, dev, test: paylaşım kapalı)', () => {
    expect(paylasimAyari({})).toBeNull()
    expect(paylasimAyari({ [DERLEME_KIMLIGI_ENV]: 'k' })).toBeNull()
    expect(paylasimAyari({ [DERLEME_DIZINI_ENV]: '/d' })).toBeNull()
    expect(paylasimAyari({ [DERLEME_KIMLIGI_ENV]: '', [DERLEME_DIZINI_ENV]: '/d' })).toBeNull()
  })

  it('ikisi de varsa kimlik, dizin, vitrin kiracısı ve veritabanı adres kökü (yol ve anahtar atılır)', () => {
    expect(paylasimAyari({ [DERLEME_KIMLIGI_ENV]: 'k', [DERLEME_DIZINI_ENV]: '/d', NEXT_PUBLIC_SUPABASE_URL: 'https://proje.supabase.co/rest/v1?apikey=x' })).toEqual({
      dizin: '/d',
      kimlik: 'k',
      kiraci: VITRIN_KIRACI_ID,
      kaynak: 'https://proje.supabase.co',
    })
    expect(paylasimAyari({ [DERLEME_KIMLIGI_ENV]: 'k', [DERLEME_DIZINI_ENV]: '/d' })?.kaynak).toBe('')
  })
})

describe('surecArasiOku', () => {
  it('paylaşım kapalıysa (ayar null) her çağrı doğrudan okur, dosya yazılmaz', async () => {
    const oku = vi.fn(async () => SATIRLAR)
    await surecArasiOku('aile', oku, null)
    await surecArasiOku('aile', oku, null)
    expect(oku).toHaveBeenCalledTimes(2)
    expect(await readdir(dizin)).toEqual([])
  })

  it('6 eşzamanlı işçi: tek okuma, hepsi aynı veriyi alır; kilit ve geçici dosya kalmaz', async () => {
    const oku = vi.fn(async () => {
      await new Promise((coz) => setTimeout(coz, 60))
      return SATIRLAR
    })
    const sonuc = await Promise.all(Array.from({ length: 6 }, () => surecArasiOku('aile', oku, ayar, { bekleme_araligi_ms: 5 })))
    expect(oku).toHaveBeenCalledTimes(1)
    for (const s of sonuc) expect(s).toEqual(SATIRLAR)
    expect(await readdir(dizin)).toEqual([`${KIMLIK}.aile.json`])
    expect(uyarilar).toEqual([])
  })

  it('sonradan gelen işçi dosyadan okur (okuma yok); veri JSON gidiş-dönüşünde kayıpsız (iç içe, null)', async () => {
    await surecArasiOku('aile', async () => SATIRLAR, ayar)
    const oku = vi.fn(async () => [])
    expect(await surecArasiOku('aile', oku, ayar)).toEqual(SATIRLAR)
    expect(oku).not.toHaveBeenCalled()
  })

  it('tablolar birbirinden bağımsızdır (ad dosya adındadır)', async () => {
    await surecArasiOku('aile', async () => [{ id: 'a' }], ayar)
    expect(await surecArasiOku('kategori', async () => [{ id: 'k' }], ayar)).toEqual([{ id: 'k' }])
    expect((await readdir(dizin)).sort()).toEqual([`${KIMLIK}.aile.json`, `${KIMLIK}.kategori.json`])
  })

  it('BAYATLIK: başka derlemenin (kimlik) dosyası okunmaz; yeni kimlik canlı okur ve kendi dosyasını yazar', async () => {
    await surecArasiOku('aile', async () => [{ id: 'eski' }], ayar)
    const yeni = { ...ayar, kimlik: 'kimlik-b' }
    const oku = vi.fn(async () => [{ id: 'taze' }])
    expect(await surecArasiOku('aile', oku, yeni)).toEqual([{ id: 'taze' }])
    expect(oku).toHaveBeenCalledTimes(1)
    expect((await readdir(dizin)).sort()).toEqual([`${KIMLIK}.aile.json`, 'kimlik-b.aile.json'])
  })

  it.each([
    ['JSON değil', '{yarım', 'JSON değil'],
    ['dizi olmayan veri', ZARF({ id: 'a' }), 'veri dizi değil'],
    ['başka kiracı (kural 12)', ZARF([{ id: 'x' }], { kiraci: 'baska-kiraci' }), 'başka kiracının dosyası'],
    ['başka veritabanı', ZARF([{ id: 'x' }], { kaynak: 'https://baska.test' }), 'başka veritabanının dosyası'],
    ['başka tablo', ZARF([{ id: 'x' }], { ad: 'kategori' }), 'başka tablonun dosyası'],
    ['başka derleme kimliği', ZARF([{ id: 'x' }], { kimlik: 'kimlik-z' }), 'başka derlemenin dosyası'],
    ['başka zarf sürümü', ZARF([{ id: 'x' }], { surum: 99 }), 'zarf sürümü farklı'],
    ['nesne olmayan zarf', '42', 'zarf nesne değil'],
  ])('SESSİZ HATA YOK, geçersiz dosya (%s): uyarı yazılır, canlı okunur, dosya yenilenir', async (_ad, icerik, neden) => {
    const dosya = path.join(dizin, `${KIMLIK}.aile.json`)
    await writeFile(dosya, icerik, 'utf8')
    const oku = vi.fn(async () => SATIRLAR)
    expect(await surecArasiOku('aile', oku, ayar)).toEqual(SATIRLAR)
    expect(oku).toHaveBeenCalledTimes(1)
    expect(olaylar()).toEqual(['katalog-derleme-paylasim-dosya-gecersiz'])
    expect(uyarilar[0]).toContain(neden)
    // Yenilenen dosya artık geçerli: sonraki işçi okumaz.
    expect(await surecArasiOku('aile', vi.fn(async () => []), ayar)).toEqual(SATIRLAR)
    expect(JSON.parse(await readFile(dosya, 'utf8')).veri).toEqual(SATIRLAR)
  })

  it('YARIŞ: kilit alındığı anda dosya belirmişse (önceki okuyucu yazıp kilidi bıraktı) canlı okuma YAPILMAZ, dosyadaki veri kullanılır', async () => {
    const oku = vi.fn(async () => [{ id: 'canli' }])
    const veri = await surecArasiOku('aile', oku, ayar, {
      kilitten_sonra: async () => {
        await writeFile(path.join(dizin, `${KIMLIK}.aile.json`), ZARF(SATIRLAR), 'utf8')
      },
    })
    expect(veri).toEqual(SATIRLAR)
    expect(oku).not.toHaveBeenCalled()
    expect(bilgiler).toEqual([`[derleme-paylasim] dosyadan tablo=aile pid=${process.pid}`])
    expect(await readdir(dizin)).toEqual([`${KIMLIK}.aile.json`]) // kilit bırakıldı
  })

  it('ÖLÇÜM GÜNLÜĞÜ: canlı okuma tablo başına tek satır (kimlik ilk 8 hane, pid), dosyadan okuyan ayrı satır; sır yok, paylaşım kapalıyken satır yok', async () => {
    const uzun = { ...ayar, kimlik: 'abcdef12-3456-7890' }
    await surecArasiOku('aile', async () => SATIRLAR, uzun)
    await surecArasiOku('aile', async () => [], uzun)
    await surecArasiOku('kategori', async () => SATIRLAR, uzun)
    expect(bilgiler).toEqual([
      `[derleme-paylasim] canli-okuma tablo=aile kimlik=abcdef12 pid=${process.pid}`,
      `[derleme-paylasim] dosyadan tablo=aile pid=${process.pid}`,
      `[derleme-paylasim] canli-okuma tablo=kategori kimlik=abcdef12 pid=${process.pid}`,
    ])
    bilgiler.length = 0
    await surecArasiOku('aile', async () => SATIRLAR, null)
    expect(bilgiler).toEqual([])
  })

  it('okuma hatası yutulmaz: aynen yükselir, kilit bırakılır, yarım dosya yazılmaz; sonraki çağrı yeniden dener', async () => {
    const hata = new Error('baglanti koptu')
    await expect(surecArasiOku('aile', async () => Promise.reject(hata), ayar)).rejects.toBe(hata)
    expect(await readdir(dizin)).toEqual([])
    expect(await surecArasiOku('aile', async () => SATIRLAR, ayar)).toEqual(SATIRLAR)
  })

  it('okuyucu düşünce bekleyen işçiler sırayla canlı dener; hepsi aynı hatayı görür (boş veri yayınlanmaz)', async () => {
    const oku = vi.fn(async () => {
      await new Promise((coz) => setTimeout(coz, 20))
      throw new Error('522')
    })
    const sonuc = await Promise.allSettled(Array.from({ length: 3 }, () => surecArasiOku('aile', oku, ayar, { bekleme_araligi_ms: 5 })))
    expect(sonuc.map((s) => s.status)).toEqual(['rejected', 'rejected', 'rejected'])
    expect(oku).toHaveBeenCalledTimes(3)
    expect(await readdir(dizin)).toEqual([])
  })

  it('ölü okuyucunun kilidi (eski) kaldırılır ve okuma yapılır', async () => {
    const kilit = path.join(dizin, `${KIMLIK}.aile.lock`)
    await writeFile(kilit, '', 'utf8')
    const eski = new Date(Date.now() - 10_000)
    await utimes(kilit, eski, eski)
    expect(await surecArasiOku('aile', async () => SATIRLAR, ayar, { kilit_omru_ms: 1_000, bekleme_araligi_ms: 5 })).toEqual(SATIRLAR)
    expect(await readdir(dizin)).toEqual([`${KIMLIK}.aile.json`])
  })

  it('kilit taze ama okuyucu dosyayı hiç yazmazsa bekleme süresi dolunca KENDİ canlı okuması (uyarılı); başkasının kilidi silinmez', async () => {
    const kilit = path.join(dizin, `${KIMLIK}.aile.lock`)
    await writeFile(kilit, '', 'utf8')
    const oku = vi.fn(async () => SATIRLAR)
    expect(await surecArasiOku('aile', oku, ayar, { bekleme_zaman_asimi_ms: 40, bekleme_araligi_ms: 5 })).toEqual(SATIRLAR)
    expect(oku).toHaveBeenCalledTimes(1)
    expect(olaylar()).toEqual(['katalog-derleme-paylasim-bekleme-doldu'])
    expect((await stat(kilit)).isFile()).toBe(true)
  })

  it('dizin açılamazsa (yol bir dosya) uyarı ve canlı okuma', async () => {
    const dosyaYolu = path.join(dizin, 'dizin-degil')
    await writeFile(dosyaYolu, 'x', 'utf8')
    const oku = vi.fn(async () => SATIRLAR)
    expect(await surecArasiOku('aile', oku, { ...ayar, dizin: path.join(dosyaYolu, 'alt') })).toEqual(SATIRLAR)
    expect(olaylar()).toEqual(['katalog-derleme-paylasim-dizin-acilamadi'])
  })

  it('yol kaçırma yok: yol ayırıcılı ad ya da kimlik paylaşıma girmez (uyarı, canlı okuma, dosya yok)', async () => {
    const oku = vi.fn(async () => SATIRLAR)
    await surecArasiOku('../kacak', oku, ayar)
    await surecArasiOku('aile', oku, { ...ayar, kimlik: '../x' })
    expect(oku).toHaveBeenCalledTimes(2)
    expect(olaylar()).toEqual(['katalog-derleme-paylasim-gecersiz-ad', 'katalog-derleme-paylasim-gecersiz-ad'])
    expect(await readdir(dizin)).toEqual([])
  })

  it('eski derlemelerin 24 saatten eski dosyaları okuyucu tarafından silinir; taze dosyalara ve kendi kimliğine dokunulmaz', async () => {
    const eskiDosya = path.join(dizin, 'baska.aile.json')
    const tazeDosya = path.join(dizin, 'baska2.aile.json')
    await writeFile(eskiDosya, '{}', 'utf8')
    await writeFile(tazeDosya, '{}', 'utf8')
    const eski = new Date(Date.now() - 25 * 60 * 60 * 1000)
    await utimes(eskiDosya, eski, eski)
    await surecArasiOku('aile', async () => SATIRLAR, ayar)
    expect((await readdir(dizin)).sort()).toEqual(['baska2.aile.json', `${KIMLIK}.aile.json`])
  })
})

describe('derleme anlık görüntüsüyle uçtan uca (iki işçi süreci = iki katalog örneği)', () => {
  const ORTAK = { tenant_id: 'kiraci-1', kaynak: 'ic-kaynak', created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z' }
  const tablolar = (): Record<string, SatirVerisi[]> => ({
    katalog_kategori: [
      { id: 'k-1', ust_id: null, kademe: 1, kod: 'konut', baslik: false, slug_tr: 'konut', slug_en: 'residential', ad_tr: 'K', ad_en: 'K', kisa_ad_tr: null, kisa_ad_en: null, ikon: null, gorsel_yol: null, aciklama_tr: null, aciklama_en: null, kart_kolonlari: null, sira: 1, durum: 'yayinda', ...ORTAK },
    ],
    katalog_ust_aile: [],
    katalog_aile: [
      { id: 'a-1', marka_id: 'm', kategori_id: 'k-1', ust_aile_id: null, kod: 'a-seri', seri_kodu: null, ad_tr: 'A', ad_en: 'A', kisa_ad_tr: null, kisa_ad_en: null, slug_tr: 'a-seri', slug_en: 'a-range', aciklama_tr: null, aciklama_en: null, kapak_gorsel_yol: null, olcu_cizimi: { w: 1 }, seri_kaydi: { kisaAd: { tr: 'A', en: 'A' } }, sira: 1, tur_sira: 1, durum: 'yayinda', ...ORTAK },
    ],
    katalog_model: [],
  })

  beforeEach(() => {
    vi.stubEnv(DERLEME_KIMLIGI_ENV, 'kimlik-uctan-uca')
    vi.stubEnv(DERLEME_DIZINI_ENV, dizin)
  })
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('ikinci süreç Supabase\'e HİÇ istek atmaz ve çıktıları doğrudan servisle ve ilk süreçle aynıdır (kopya, sıra, ağır alan birleşimi)', async () => {
    const birinci = sahteVeritabani({ tablolar: tablolar() })
    const ikinci = sahteVeritabani({ tablolar: tablolar() })
    const dogrudan = sahteVeritabani({ tablolar: tablolar() })
    const ilk = derlemeKataloguKur()
    const diger = derlemeKataloguKur()

    const a1 = await ilk.aileGetir(birinci.istemci, 'a-seri', 'tr')
    const k1 = await ilk.kategoriSerileri(birinci.istemci, 'k-1')
    expect(birinci.istekler.length).toBeGreaterThan(0)

    const a2 = await diger.aileGetir(ikinci.istemci, 'a-seri', 'tr')
    const k2 = await diger.kategoriSerileri(ikinci.istemci, 'k-1')
    expect(ikinci.istekler).toEqual([])
    expect(a2).toEqual(a1)
    expect(k2).toEqual(k1)
    expect(a2).toEqual(await aileGetir(dogrudan.istemci, 'a-seri', 'tr'))
    expect(k2).toEqual(await kategoriSerileri(dogrudan.istemci, 'k-1'))
    expect(a2).toMatchObject({ olcu_cizimi: { w: 1 }, seri_kaydi: { kisaAd: { tr: 'A', en: 'A' } } })
  })
})

describe('kaynak bekçisi', () => {
  const KLASOR = path.dirname(fileURLToPath(import.meta.url))
  const okuma = readFileSync(path.join(KLASOR, 'derleme-okuma.ts'), 'utf8')

  it('anlık görüntünün altı tablo okumasının HEPSİ surecArasiOku içinden geçer (çıplak `await tum…(supabase)` yok)', () => {
    const cıplak = okuma.match(/await tum[A-Za-z]+\(supabase\)/g) ?? []
    expect(cıplak).toEqual([])
    const sarili = [...okuma.matchAll(/surecArasiOku\('([a-z-]+)', \(\) => (tum[A-Za-z]+)\(supabase\)\)/g)].map((m) => `${m[1]}:${m[2]}`)
    expect(sarili.sort()).toEqual([
      'aile-agir:tumAileAgirlari',
      'aile:tumAileler',
      'kategori:tumKategoriler',
      'model-ozet:tumModellerOzet',
      'model-sira:tumModelSiralari',
      'model-tam:tumModellerTam',
      'ust-aile:tumUstAileler',
    ])
  })

  it('her tablonun paylaşım adı benzersiz ve dosya adı için güvenli', () => {
    const adlar = [...okuma.matchAll(/surecArasiOku\('([^']+)'/g)].map((m) => m[1])
    expect(new Set(adlar).size).toBe(adlar.length)
    for (const ad of adlar) expect(ad).toMatch(/^[a-z0-9-]+$/)
  })

  it('kimlik yalnız derleme komutunda kurulur: next.config.ts derlemeKimligiHazirla çağırır; paylaşım modülü ortamı yalnız iki adlı değişkenden okur', () => {
    const yapilandirma = readFileSync(path.join(KLASOR, '..', '..', '..', 'next.config.ts'), 'utf8')
    expect(yapilandirma).toMatch(/derlemeKimligiHazirla\(process\.argv, process\.env, process\.cwd\(\)\)/)
    const paylasim = readFileSync(path.join(KLASOR, 'derleme-paylasim.ts'), 'utf8')
    expect([...paylasim.matchAll(/process\.env/g)].length).toBe(1) // yalnız `paylasimAyari` varsayılan parametresi
  })
})
