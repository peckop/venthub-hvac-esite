// @vitest-environment node
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import { sozluk } from '@/i18n'
import { ROLLER } from './form/form-durumu'
import { ILLER, SEKTORLER } from './form/veri'
import { EN_COK_ADET } from './liste-deposu'
import {
  KVKK_AYDINLATMA_SURUMU,
  PAZARLAMA_IZNI_METIN_SURUMU,
  TALEP_EDGE_HATALARI,
  TALEP_HATA_ANAHTARLARI,
  TALEP_REFERANS_DESENI,
  TALEP_SINIRLARI,
  TALEP_SKU_DESENI,
  TALEP_UCU,
  talepGovdesiKur,
  type TalepGirdisi,
} from './misafir-talep'

/**
 * INV-SOZLESME-TALEP-1 (yeni site) · siteden gelen teklif talebi sözleşmesi, İSTEMCİ ayağı (STS-79, plan PR-D).
 *
 * UÇ (`supabase/functions/satis-talep-guest`, STS-46 PR-B, PR #3260) MASTER'DA HENÜZ YOK. Bu yüzden iki katman var:
 *  (1) SABİTLENMİŞ SÖZLEŞME (HER ZAMAN KOŞAR): ucun dogrulama.ts + index.ts dosyalarından STS-46 PR-B dalında (origin/claude/satis-sts46-b)
 *      okunup aşağıya elle yazılan anahtar, hata kodu ve küme listeleri; istemci çıktısı bunlara karşı sınanır. Beklenen DEĞERLER kodun
 *      kendi formülünden türetilmez.
 *  (2) UÇ KAYNAĞINA BAĞ (uç birleşene dek ATLANIR, birleşince kendiliğinden koşar): aynı listeler uç kaynağından okunup (1) ile eşitlenir.
 *      Dosya yokken atlamanın gerekçesi: PR #3260 birleşmeden bu testin CI'da kırmızı olması, yanlış bir ayrışma değil yalnız eksik dosya
 *      olurdu. Atlanan test başlığında "[UÇ YOK]" yazar; uç birleşir birleşmez `ucKaynagi` dolar ve test zorunlu olur.
 */

const UC_KLASORU = new URL('../../../../supabase/functions/satis-talep-guest/', import.meta.url)
const DOGRULAMA = fileURLToPath(new URL('dogrulama.ts', UC_KLASORU))
const UC_INDEX = fileURLToPath(new URL('index.ts', UC_KLASORU))
const ESKI_UC_INDEX = fileURLToPath(new URL('../../../../supabase/functions/quote-request-guest/index.ts', import.meta.url))

const ucKaynagi = fs.existsSync(DOGRULAMA) && fs.existsSync(UC_INDEX) ? { dogrulama: fs.readFileSync(DOGRULAMA, 'utf8'), index: fs.readFileSync(UC_INDEX, 'utf8') } : null

/** Uç gövdesinin ÜST DÜZEY anahtarları (dogrulama.ts `govde.<anahtar>` okumaları + index.ts honeypot ve KVKK). */
const UST_ANAHTARLAR = ['tur', 'yol', 'iletisim', 'donusKanallari', 'il', 'sektorler', 'projeDurumu', 'zaman', 'projeAdi', 'not', 'muadil', 'montaj', 'siklik', 'ihtiyac', 'teknik', 'urunler', 'kvkkOnay', 'kvkkAydinlatmaSurumu', 'website']
/**
 * Ticari ileti izni alanları (STS-81). Genel anahtar ve hata kodu eşitliği `UST_ANAHTARLAR`/`SABIT_HATA_KODLARI` üzerinden uç kaynağıyla
 * karşılaştırılırken bunlar ayrı tutulur; uç bunları okumaya başlayana dek (uç PR'ı birleşmeden) genel eşitlik kırılmasın diye. Uç kaynağında
 * `pazarlamaIzniDil` görününce AYRI pin ("UÇ KAYNAĞINA BAĞ", STS-81) bu alanları ve hata kodunu uç kaynağına zorunlu bağlar.
 */
const PAZARLAMA_ANAHTARLARI = ['pazarlamaIzni', 'pazarlamaIzniMetinSurumu', 'pazarlamaIzniDil']
const PAZARLAMA_HATA_KODU = 'pazarlama_izni_gecersiz'
/** `tf.izin` TR ve EN metninin özeti (SHA-256, ilk 16 hane). Metin değişince bu özet ve `PAZARLAMA_IZNI_METIN_SURUMU` birlikte güncellenir. */
const PAZARLAMA_METIN_OZETI = '898dbb98419ca916'
const ILETISIM_ANAHTARLARI = ['ad', 'eposta', 'telefon', 'firma', 'rol']
const TEKNIK_ANAHTARLARI = ['debi', 'basinc', 'ses']
const KALEM_ANAHTARLARI = ['sku', 'adet', 'not', 'secimBaglami']

/** Uç `error` kodlarının tamamı (index.ts + dogrulama.ts), alfabetik. */
const SABIT_HATA_KODLARI = [
  'CONFIG_MISSING', 'ad_gecersiz', 'ayar_okunamadi', 'ayni_talep_yeni_gonderildi', 'cok_fazla_istek', 'eposta_gecersiz', 'firma_gecersiz',
  'govde_cok_buyuk', 'govde_gecersiz', 'hmac_sirri_eksik', 'ihtiyac_gecersiz', 'ihtiyac_gerekli', 'il_gecersiz', 'iletisim_eksik', 'internal_error',
  'invalid_json', 'kanal_gecersiz', 'katalog_okunamadi', 'kvkk_onay_gerekli', 'kvkk_surum_gecersiz', 'method_not_allowed', 'montaj_gecersiz',
  'muadil_gecersiz', 'not_gecersiz', 'pazarlama_izni_gecersiz', 'proje_adi_gecersiz', 'proje_durumu_gecersiz', 'rate_limit_unavailable', 'rol_gecersiz', 'saklama_ayari_eksik',
  'sektor_gecersiz', 'siklik_gecersiz', 'tablo_yok', 'talep_yazilamadi', 'teknik_gecersiz', 'telefon_gecersiz', 'telefon_gerekli', 'tur_gecersiz',
  'urun_adet_gecersiz', 'urun_gecersiz', 'urun_gerekli', 'urun_not_gecersiz', 'urun_sayisi_gecersiz', 'urun_sku_gecersiz', 'urunler_cok_buyuk',
  'yol_gecersiz', 'zaman_gecersiz',
]
const SABIT_ROLLER = ['yapi-sahibi-son-kullanici', 'mekanik-muteahhit', 'proje-danismanlik-firmasi', 'bayi-satici', 'tesis-bina-yonetimi', 'diger']
const SABIT_SEKTORLER = ['konut', 'otel', 'restoran', 'kafe', 'ofis', 'avm-magaza', 'hastane-saglik', 'okul-egitim', 'fabrika-uretim', 'depo-lojistik', 'otopark', 'spor-havuz', 'laboratuvar', 'tarim-hayvancilik', 'diger']
const SABIT_IL_ADEDI = 81
const SABIT_KVKK_SURUM_DESENI = /^[A-Za-z0-9._-]{1,40}$/

/** Her isteğe bağlı alanı dolu, ürünlü bir girdi: gövdede çıkabilecek her anahtar görünür. */
const TAM_GIRDI: TalepGirdisi = {
  yol: 'a',
  iletisim: { ad: 'Ali', eposta: 'ali@x.com', telefon: '0532 111 22 33', firma: 'Acme', rol: 'mekanik-muteahhit' },
  donusKanallari: ['eposta'],
  il: 'Ankara',
  sektorler: ['otel'],
  projeDurumu: 'var',
  zaman: '1ay',
  projeAdi: 'P',
  not: 'N',
  muadil: 'evet',
  montaj: 'evet',
  siklik: 'tek',
  ihtiyac: 'I',
  teknik: { debi: '1', basinc: '2', ses: 'normal' },
  kalemler: [{ sku: 'A-1', adet: 1, not: 'k' }],
  kvkkOnay: true,
  pazarlamaIzni: true,
  pazarlamaIzniDil: 'tr',
}

function tamGovde(): Record<string, unknown> {
  const sonuc = talepGovdesiKur(TAM_GIRDI)
  if (sonuc.tur !== 'hazir') throw new Error('govde kurulamadi')
  return { ...sonuc.govde }
}

function tirnakli(kaynak: string, ifade: RegExp): string[] {
  return [...new Set([...kaynak.matchAll(ifade)].map((e) => e[1] ?? ''))].sort()
}

describe('SABİTLENMİŞ SÖZLEŞME (uç kaynağı gerekmez)', () => {
  it('uç adı', () => {
    expect(TALEP_UCU).toBe('satis-talep-guest')
  })

  it('gövde anahtarları: istemci çıktısı uç şemasıyla aynı kümedir, fazla ya da eksik anahtar yok', () => {
    const govde = tamGovde()
    expect(Object.keys(govde).sort()).toEqual([...UST_ANAHTARLAR, ...PAZARLAMA_ANAHTARLARI].sort())
    expect(Object.keys(govde.iletisim as object).sort()).toEqual([...ILETISIM_ANAHTARLARI].sort())
    expect(Object.keys(govde.teknik as object).sort()).toEqual([...TEKNIK_ANAHTARLARI].sort())
    const kalem = (govde.urunler as Array<Record<string, unknown>>)[0] ?? {}
    expect(Object.keys(kalem).sort()).toEqual([...KALEM_ANAHTARLARI].filter((a) => a !== 'secimBaglami').sort())
  })

  it('sabit değerler: tur "teklif", honeypot boş, KVKK onayı true; ürün ADI gövdede yok', () => {
    const govde = tamGovde()
    expect(govde.tur).toBe('teklif')
    expect(govde.website).toBe('')
    expect(govde.kvkkOnay).toBe(true)
    expect(JSON.stringify(govde)).not.toMatch(/productName|urunAdi|"ad":"A-1"/)
  })

  it('ticari ileti izni: alan adları ve biçim (boolean her zaman, sürüm yalnız izin true iken, ISO tarih biçiminde)', () => {
    const acik = tamGovde()
    expect(acik.pazarlamaIzni).toBe(true)
    expect(acik.pazarlamaIzniMetinSurumu).toBe(PAZARLAMA_IZNI_METIN_SURUMU)
    expect(PAZARLAMA_IZNI_METIN_SURUMU).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(acik.pazarlamaIzniDil).toBe('tr')
    // İzin false ya da yok iken dil girdide DOLU olsa bile gövdeye girmez.
    for (const izin of [false, undefined]) {
      const sonuc = talepGovdesiKur({ ...TAM_GIRDI, pazarlamaIzni: izin })
      if (sonuc.tur !== 'hazir') throw new Error('govde kurulamadi')
      expect(sonuc.govde.pazarlamaIzni).toBe(false)
      expect(sonuc.govde).not.toHaveProperty('pazarlamaIzniMetinSurumu')
      expect(sonuc.govde).not.toHaveProperty('pazarlamaIzniDil')
    }
    // Yalnız boolean true izin sayılır.
    const bozuk: TalepGirdisi = { ...TAM_GIRDI }
    Reflect.set(bozuk, 'pazarlamaIzni', 'true')
    const sonuc = talepGovdesiKur(bozuk)
    if (sonuc.tur !== 'hazir') throw new Error('govde kurulamadi')
    expect(sonuc.govde.pazarlamaIzni).toBe(false)
  })

  it('ticari ileti izni metni (TR ve EN) değişirse sürüm artırılmak zorunda: özet sabit', () => {
    const normal = (m: string) => m.normalize('NFC').replace(/\s+/g, ' ').trim()
    const metin = `${normal(sozluk('tr')['tf.izin'] ?? '')}\n${normal(sozluk('en')['tf.izin'] ?? '')}`
    expect(metin.length).toBeGreaterThan(20)
    expect(createHash('sha256').update(metin).digest('hex').slice(0, 16)).toBe(PAZARLAMA_METIN_OZETI)
  })

  it('hata kodu kümesi uçtakiyle aynı; her kod eşlenir (mükerrer hariç)', () => {
    expect([...TALEP_EDGE_HATALARI].sort()).toEqual([...SABIT_HATA_KODLARI].sort())
    for (const kod of SABIT_HATA_KODLARI.filter((k) => k !== 'ayni_talep_yeni_gonderildi')) {
      expect(Object.keys(TALEP_HATA_ANAHTARLARI), kod).toContain(kod)
    }
  })

  it('kümeler: roller, sektörler, il adedi uç listeleriyle aynı', () => {
    expect([...ROLLER]).toEqual(SABIT_ROLLER)
    expect(SEKTORLER.map((s) => s.id)).toEqual(SABIT_SEKTORLER)
    expect(ILLER.length).toBe(SABIT_IL_ADEDI)
  })

  it('aydınlatma sürümü: biçim uçtakiyle aynı ve EŞKİ UÇTAKİ (aynı metni gösteren) sabitle eşit', () => {
    expect(KVKK_AYDINLATMA_SURUMU).toMatch(SABIT_KVKK_SURUM_DESENI)
    const eski = fs.readFileSync(ESKI_UC_INDEX, 'utf8')
    const eslesme = /const AYDINLATMA_SURUMU = '([^']+)'/.exec(eski)
    expect(eslesme?.[1], 'quote-request-guest AYDINLATMA_SURUMU sabiti bulunamadı').toBeDefined()
    expect(KVKK_AYDINLATMA_SURUMU).toBe(eslesme?.[1])
  })

  it('sınırlar: istemci sınırları uç `SINIR` değerleriyle aynı (kalem 50, kalem notu 300, adet 999, sku 64) ve SKU deseni uçtakiyle aynı', () => {
    expect(TALEP_SINIRLARI).toEqual({ kalem: 50, kalemNotu: 300, adet: 999, sku: 64, projeAdi: 200, projeNotu: 4000, ihtiyac: 4000 })
    expect(String(TALEP_SKU_DESENI)).toBe('/^[A-Z0-9-]+$/')
    expect(EN_COK_ADET).toBe(999)
  })

  it('referans biçimi: kimliğin son 8 hanesi, büyük harf', () => {
    // Harfli örnek: küçük harf kimlik büyük harfe çevrilir (rakamlı örnek bu kuralı sınamazdı).
    const kimlik = '123e4567-e89b-12d3-a456-4266141abcde'
    const referans = kimlik.replace(/-/g, '').slice(-8).toUpperCase()
    expect(referans).toBe('141ABCDE')
    expect(TALEP_REFERANS_DESENI.test(referans)).toBe(true)
    expect(TALEP_REFERANS_DESENI.test('abc12345')).toBe(false)
  })
})

describe('UÇ KAYNAĞINA BAĞ', () => {
  const uc = it.skipIf(ucKaynagi === null)
  const ek = ucKaynagi === null ? ' [UÇ YOK: PR #3260 birleşince kendiliğinden koşar]' : ''

  uc(`hata kodları uç kaynağındaki kodlarla birebir${ek}`, () => {
    const kaynak = ucKaynagi
    if (kaynak === null) return
    const kodlar = [...tirnakli(kaynak.dogrulama, /hata: '([A-Za-z_]+)'/g), ...tirnakli(kaynak.index, /error: '([A-Za-z_]+)'/g)].filter((k) => k !== PAZARLAMA_HATA_KODU)
    expect([...new Set(kodlar)].sort()).toEqual([...TALEP_EDGE_HATALARI].filter((k) => k !== PAZARLAMA_HATA_KODU).sort())
  })

  // STS-81 izin alanları ve hata kodu: uç kaynağı `pazarlamaIzniDil` okumaya başlayınca ZORUNLU bağ (uç PR'ı birleşmeden atlanır).
  const izinUcta = ucKaynagi !== null && ucKaynagi.dogrulama.includes('pazarlamaIzniDil')
  const izinPin = it.skipIf(!izinUcta)
  const izinEk = izinUcta ? '' : ' [UÇ HENÜZ İZİN ALANLARINI OKUMUYOR: uç PR\'ı birleşince kendiliğinden koşar]'

  izinPin(`ticari ileti izni: gövde alanları, hata kodu ve yayımlanmış sürüm listesi uç kaynağıyla aynı${izinEk}`, () => {
    const kaynak = ucKaynagi
    if (kaynak === null) return
    const okunan = tirnakli(kaynak.dogrulama, /govde\.(pazarlama[A-Za-z]+)/g)
    expect(okunan).toEqual([...PAZARLAMA_ANAHTARLARI].sort())
    const kodlar = [...tirnakli(kaynak.dogrulama, /hata: '([A-Za-z_]+)'/g)]
    expect(kodlar).toContain(PAZARLAMA_HATA_KODU)
    expect(TALEP_EDGE_HATALARI).toContain(PAZARLAMA_HATA_KODU)
    expect(TALEP_HATA_ANAHTARLARI[PAZARLAMA_HATA_KODU]).toBe('teklifIste.hata-kalici')
    const liste = /export const YAYIMLANMIS_IZIN_SURUMLERI: readonly string\[\] = \[([^\]]*)\]/.exec(kaynak.dogrulama)
    expect(liste?.[1], 'uçta YAYIMLANMIS_IZIN_SURUMLERI bulunamadı').toBeDefined()
    expect([...(liste?.[1] ?? '').matchAll(/'([^']+)'/g)].map((e) => e[1])).toContain(PAZARLAMA_IZNI_METIN_SURUMU)
    const diller = /export const IZIN_DILLERI: readonly string\[\] = \[([^\]]*)\]/.exec(kaynak.dogrulama)
    expect([...(diller?.[1] ?? '').matchAll(/'([^']+)'/g)].map((e) => e[1])).toEqual(['tr', 'en'])
  })

  uc(`gövde anahtarları uç şemasının okuduğu anahtarlarla aynı${ek}`, () => {
    const kaynak = ucKaynagi
    if (kaynak === null) return
    const okunan = tirnakli(kaynak.dogrulama, /govde\.([A-Za-z]+)/g).filter((a) => !PAZARLAMA_ANAHTARLARI.includes(a))
    const ustler = [...new Set([...okunan, 'kvkkOnay', 'website'])].sort()
    expect(ustler).toEqual([...UST_ANAHTARLAR].sort())
    expect(tirnakli(kaynak.dogrulama, /\bil\.([A-Za-z]+)/g)).toEqual([...ILETISIM_ANAHTARLARI].sort())
    expect(tirnakli(kaynak.dogrulama, /govde\.teknik\.([A-Za-z]+)/g)).toEqual([...TEKNIK_ANAHTARLARI].sort())
    // `ham.replace` telefonBicimle'nin dize parametresidir (kalem alanı değil).
    expect(tirnakli(kaynak.dogrulama, /\bham\.([A-Za-z]+)/g).filter((a) => a !== 'replace')).toEqual([...KALEM_ANAHTARLARI].sort())
  })

  uc(`küme değerleri (rol, il, sektör) ve KVKK sürüm deseni uçtakiyle aynı${ek}`, () => {
    const kaynak = ucKaynagi
    if (kaynak === null) return
    const dizi = (ad: string) => {
      const m = new RegExp(`export const ${ad}: readonly string\\[\\] = \\[([\\s\\S]*?)\\]`).exec(kaynak.dogrulama)
      return [...(m?.[1] ?? '').matchAll(/'([^']+)'/g)].map((e) => e[1])
    }
    expect(dizi('ROLLER')).toEqual([...ROLLER])
    expect(dizi('SEKTORLER')).toEqual(SEKTORLER.map((s) => s.id))
    expect(dizi('ILLER')).toEqual([...ILLER])
    expect(kaynak.dogrulama).toContain(String(SABIT_KVKK_SURUM_DESENI))
  })

  uc(`sınırlar ve SKU deseni uç kaynağındaki SINIR ile aynı${ek}`, () => {
    const kaynak = ucKaynagi
    if (kaynak === null) return
    const sayi = (ad: string) => Number(new RegExp(`\\b${ad}: (\\d+)`).exec(kaynak.dogrulama)?.[1])
    expect(sayi('kalem')).toBe(TALEP_SINIRLARI.kalem)
    expect(sayi('kalemNot')).toBe(TALEP_SINIRLARI.kalemNotu)
    expect(sayi('adetEn')).toBe(TALEP_SINIRLARI.adet)
    expect(sayi('sku')).toBe(TALEP_SINIRLARI.sku)
    expect(sayi('projeAdi')).toBe(TALEP_SINIRLARI.projeAdi)
    expect(sayi('ekNot')).toBe(TALEP_SINIRLARI.projeNotu)
    expect(sayi('ihtiyac')).toBe(TALEP_SINIRLARI.ihtiyac)
    expect(kaynak.dogrulama).toContain(`SKU_DESENI = ${String(TALEP_SKU_DESENI)}`)
  })

  uc(`referans biçimi ve honeypot adı uçtakiyle aynı${ek}`, () => {
    const kaynak = ucKaynagi
    if (kaynak === null) return
    expect(kaynak.dogrulama).toContain(".replace(/-/g, '').slice(-8).toUpperCase()")
    expect(kaynak.index).toContain('govde.website')
    expect(kaynak.index).toContain('govde.kvkkOnay !== true')
  })
})
