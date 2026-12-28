// @vitest-environment node
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DILLER, type Dil } from '@/lib/dil'
import { tazelemeKarari, type OlayTuru, type WebhookOlayi } from '@/lib/tazeleme/esleme'
import { etiket, etiketCoz } from '@/lib/tazeleme/etiket'
import { VITRIN_KIRACI_ID } from '@/lib/tazeleme/kiraci'
// test-destek, `next/cache`i içe alan './yukleyici'den ÖNCE gelir (AsyncLocalStorage kurulumu, test-destek.ts başı).
import { sahteNextOnbellegi, sahteVeritabani, type SahteVeritabani, type SatirVerisi } from './test-destek'
import * as yukleyici from './yukleyici'

/**
 * URN-193: katalog yükleyicilerinin kalıcı önbelleği ile webhook'un tazeleme eşlemesinin UYUMU.
 * `unstable_cache` gerçektir; depo (`globalThis.__incrementalCache`) bellek içi taklittir (test-destek.ts).
 *
 *  A. Her katalog yükleyicisi kalıcı önbelleğe yazar; ikinci çağrı (başka istek) veritabanına gitmez.
 *  B. Etiketler tam olarak beklenen kiracı, dil, alan ve kimliği taşır (kural 12).
 *  C. Tablo -> etiket: yükleyicinin OKUDUĞU her tablonun INSERT/UPDATE/DELETE olayı (gerçek `tazelemeKarari`), yükleyicinin
 *     taşıdığı etiketlerden en az birini her dilde çeker. Okunan tablolar yükleyici ÇALIŞTIRILARAK bulunur, elle yazılmaz.
 *  D. Uçtan uca: olay gelmeden sayfa eski veriyi gösterir, olay gelince (karardaki etiketler geçersiz kılınınca) yenisini.
 *     Yasal metin (URN-197) ayrıca TARİHE bağlıdır: yürürlük günü dönünce olay yoktur, anahtardaki gün değişince yeni sürüm görünür.
 *  E. Hata yolları, fiyatın ve çerezli istemcinin önbelleğe girmemesi.
 */
const { sunucuIstemcisi, okumaIstemcisi } = vi.hoisted(() => ({ sunucuIstemcisi: vi.fn(), okumaIstemcisi: vi.fn() }))
vi.mock('@/lib/supabase/sunucu', () => ({ supabaseSunucuIstemcisi: sunucuIstemcisi }))
vi.mock('@/lib/supabase/okuma', () => ({ supabaseOkumaIstemcisi: okumaIstemcisi }))

const K = VITRIN_KIRACI_ID
const BASKA_KIRACI = '99999999-9999-4999-8999-999999999999'
const uuid = (n: number): string => `aaaaaaaa-0000-4000-8000-${String(n).padStart(12, '0')}`

const TEMEL = { tenant_id: K, durum: 'yayinda' }
const KATEGORI: SatirVerisi = {
  ...TEMEL, id: uuid(1), ust_id: null, kademe: 1, kod: 'fans', baslik: false, slug_tr: 'fanlar', slug_en: 'fans', ad_tr: 'Fanlar', ad_en: 'Fans', sira: 1,
}
const MARKA: SatirVerisi = { ...TEMEL, id: uuid(2), kod: 'vortice', slug: 'vortice', ad: 'Vortice', sira: 1 }
const UST_AILE: SatirVerisi = { ...TEMEL, id: uuid(3), marka_id: uuid(2), kod: 'lineo-hat', ad: 'Lineo', slug_tr: 'lineo-serisi', slug_en: 'lineo-range', sira: 1 }
const AILE: SatirVerisi = {
  ...TEMEL, id: uuid(4), marka_id: uuid(2), kategori_id: uuid(1), ust_aile_id: uuid(3), kod: 'lineo', ad_tr: 'Lineo', ad_en: 'Lineo', slug_tr: 'lineo-tr', slug_en: 'lineo-en', sira: 1, tur_sira: 0,
}
const MODEL: SatirVerisi = {
  ...TEMEL, id: uuid(5), aile_id: uuid(4), sku: 'VRT-1', ad_tr: 'M1', ad_en: 'M1', slug_tr: 'm1-tr', slug_en: 'm1-en', teknik: {}, teklif_modu: true,
}
const GORSEL: SatirVerisi = { ...TEMEL, id: uuid(6), model_id: uuid(5), yol: 'https://medya.venthub.com.tr/a.jpg', foto_turu: 'model', sira: 1 }
const OZELLIK_GRUP: SatirVerisi = { ...TEMEL, id: uuid(7), kod: 'performans', etiket_tr: 'Performans', etiket_en: 'Performance', sira: 1 }
const OZELLIK: SatirVerisi = { ...TEMEL, id: uuid(8), anahtar: 'debi_m3h', etiket_tr: 'Debi', etiket_en: 'Airflow', grup: 'performans', sira: 1 }
const OZELLIK_DEGER: SatirVerisi = { ...TEMEL, id: uuid(9), ozellik_id: uuid(8), kod: 'a', etiket_tr: 'A', etiket_en: 'A', sira: 1 }
const ALAN: SatirVerisi = {
  ...TEMEL, id: uuid(10), kume_id: null, kod: 'mutfak', sira: 1, ad_tr: 'Mutfak', ad_en: 'Kitchen', adres_tr: '/tr/uygulama-alanlari/mutfak', adres_en: '/en/applications/mutfak',
}
const BAGLANTI: SatirVerisi = { ...TEMEL, id: uuid(11), aile_id: uuid(4), alan_id: uuid(10) }
const MAHAL: SatirVerisi = { ...TEMEL, id: uuid(21), kod: 'konut', tip: 'bina', ad_tr: 'Konut', ad_en: 'Residential', mekanlar: [] }
const PARCA: SatirVerisi = { ...TEMEL, id: uuid(22), mahal_id: uuid(21), bolum_id: uuid(23), sira: 0 }
const BOLUM: SatirVerisi = { ...TEMEL, id: uuid(23), alan_id: uuid(10), kod: 'banyo', sira: 0, ad_tr: 'Banyo', ad_en: 'Bath', kural_etiket: null, kural_tur: [] }
const KALEM: SatirVerisi = { ...TEMEL, id: uuid(24), bolum_id: uuid(23), aile_id: uuid(4), sira: 0, haric: false }
const KADEME: SatirVerisi = {
  ...TEMEL, id: uuid(12), model_id: uuid(5), kademe_no: 1, etiket_tr: 'En düşük', etiket_en: 'Lowest', guc_w: 12, debi_m3h: 180, ses_lp_dba: 28, basinc_turu: 'statik',
}
const SSS: SatirVerisi = {
  ...TEMEL, id: uuid(13), kategori_id: uuid(1), sira: 1, soru_tr: 'Fan nasıl seçilir?', soru_en: 'How to choose a fan?', cevap_tr: 'Debiye göre.', cevap_en: 'By airflow.',
}
const AYAR: SatirVerisi = { ...TEMEL, id: uuid(14), garanti_yil: 2, stok_gosterimi: 'gizle' }
const YASAL: SatirVerisi = {
  ...TEMEL, id: uuid(15), kod: 'kvkk', baslik_tr: 'KVKK Aydınlatma Metni', baslik_en: 'Privacy Notice', govde_tr: 'Gövde', govde_en: 'Body', surum: '1.0', yururluk: '2026-01-01',
}
/** Yasal metin okumalarının "bugün"ü: sürüm kuralının günü (yururluk <= bugün); anahtarın parçasıdır. */
const BUGUN = '2026-12-14'
const YAZI: SatirVerisi = {
  ...TEMEL, id: uuid(31), kod: 'fan', tur: 'rehber', slug_tr: 'fan-nedir', slug_en: null, baslik_tr: 'Fan', baslik_en: null, kart_ozeti_tr: 'Özet', kart_ozeti_en: null, raf: 'konfor',
}
const YAZI_AILE: SatirVerisi = { ...TEMEL, id: uuid(32), yazi_id: uuid(31), aile_id: uuid(4), sira: 10 }

type Tablolar = Record<string, SatirVerisi[]>
const temelTablolar = (): Tablolar => ({
  katalog_kategori: [KATEGORI],
  katalog_marka: [MARKA],
  katalog_ust_aile: [UST_AILE],
  katalog_aile: [AILE],
  katalog_model: [MODEL],
  katalog_model_gorsel: [GORSEL],
  katalog_ozellik_grup: [OZELLIK_GRUP],
  katalog_ozellik: [OZELLIK],
  katalog_ozellik_deger: [OZELLIK_DEGER],
  uygulama_alani: [ALAN],
  katalog_aile_uygulama: [BAGLANTI],
  uygulama_mahal: [MAHAL],
  uygulama_mahal_parca: [PARCA],
  uygulama_bolumu: [BOLUM],
  uygulama_bolum_kalemi: [KALEM],
  katalog_model_kademe: [KADEME],
  katalog_kategori_sss: [SSS],
  vitrin_ayari: [AYAR],
  icerik_yasal: [YASAL],
  icerik_yazi: [YAZI],
  icerik_yazi_aile: [YAZI_AILE],
})

const depo = sahteNextOnbellegi()
let tablolar: Tablolar
let sahte: SahteVeritabani

function veritabaniKur(rpcler?: Parameters<typeof sahteVeritabani>[0]['rpcler']): void {
  sahte = sahteVeritabani({ tablolar, ...(rpcler === undefined ? {} : { rpcler }) })
}

beforeEach(() => {
  depo.temizle()
  tablolar = temelTablolar()
  veritabaniKur()
  sunucuIstemcisi.mockReset()
  sunucuIstemcisi.mockImplementation(async () => sahte.istemci)
  okumaIstemcisi.mockReset()
  okumaIstemcisi.mockImplementation(() => sahte.istemci)
})
afterAll(() => depo.sok())
afterEach(() => {
  vi.useRealTimers()
})

const ikiDil = (uret: (dil: Dil) => string[]): string[] => DILLER.flatMap(uret)

/** Menü verisinin TEK etiketi (her iki dil): kabuk her sayfada çizildiği için menü, bir sayfa listesinin etiketini taşımaz. */
const MENU_ETIKETLERI = ikiDil((d) => [etiket.liste(K, d, 'menu')])

interface Yukleyici {
  ad: string
  cagir(): Promise<unknown>
  /** Yükleyicinin taşıması gereken etiketlerin TAMAMI (elle yazılmış beklenti). */
  etiketler: string[]
  /**
   * Yükleyicinin okuduğu her tablo ve o tablonun bu okumayla ilgili satırı (webhook kaydı olarak). `eskiFark`: UPDATE olayında ESKİ satıra
   * uygulanan fark, yani yükleyicinin OKUDUĞU bir alanın gerçekten değiştiği güncelleme. Menü eşlemesi koşulludur (esleme.ts kural 6: alanı
   * değişmeyen UPDATE menüyü çekmez); verilmezse eski satır yenisiyle aynıdır ve etiketi koşulsuz çeken tablolar (liste, sayfa) için yeter.
   */
  olaylar: ReadonlyArray<{ tablo: string; kayit: SatirVerisi; eskiFark?: SatirVerisi }>
  /** Etiketlerin kapsaması gereken diller. */
  diller: readonly Dil[]
  /**
   * Tablo -> etiket eşlemesi (`esleme.ts`) bu yükleyicinin etiketini henüz çekmiyorsa kartın adı. C testi o zaman "olay etiketi çeker" yerine
   * TERSİNİ ölçer (çekmiyor); eşleme kurulunca test "listeden çıkar" diye kırmızı olur (`bekleme.ts` ile aynı kalıp: liste bayatlamaz).
   * Şu an hiçbir yükleyici kullanmıyor: menü yükleyicilerinin eşlemesi `esleme.ts` kural 6 ile kuruldu (ALT-313 P3, #3048). Mekanizma, eşlemesi
   * sonradan kurulacak yükleyiciler için durur.
   */
  eslemeBekleyen?: string
}

const YUKLEYICILER: Yukleyici[] = [
  {
    ad: 'kategoriAgaciYukle',
    cagir: () => yukleyici.kategoriAgaciYukle(),
    etiketler: ikiDil((d) => [etiket.liste(K, d, 'kategori')]),
    olaylar: [{ tablo: 'katalog_kategori', kayit: KATEGORI }],
    diller: DILLER,
  },
  {
    ad: 'kategoriYukle',
    cagir: () => yukleyici.kategoriYukle('fanlar', 'tr'),
    etiketler: [etiket.sayfa(K, 'tr', '/tr/urunler/fanlar')],
    olaylar: [{ tablo: 'katalog_kategori', kayit: KATEGORI }],
    diller: ['tr'],
  },
  {
    // EN satırları: tek dilli yükleyicinin İngilizce kolonu ve etiketi (`/en/products/...`). Yalnız TR satırı olsaydı
    // EN etiketini bozan mutant sağ kalırdı (N1).
    ad: 'kategoriYukle (en)',
    cagir: () => yukleyici.kategoriYukle('fans', 'en'),
    etiketler: [etiket.sayfa(K, 'en', '/en/products/fans')],
    olaylar: [{ tablo: 'katalog_kategori', kayit: KATEGORI }],
    diller: ['en'],
  },
  {
    ad: 'markaListesiYukle',
    cagir: () => yukleyici.markaListesiYukle(),
    etiketler: ikiDil((d) => [etiket.liste(K, d, 'marka')]),
    olaylar: [{ tablo: 'katalog_marka', kayit: MARKA }],
    diller: DILLER,
  },
  {
    ad: 'markaYukle',
    cagir: () => yukleyici.markaYukle('vortice'),
    etiketler: [etiket.sayfa(K, 'tr', '/tr/markalar/vortice'), etiket.sayfa(K, 'en', '/en/brands/vortice')],
    olaylar: [{ tablo: 'katalog_marka', kayit: MARKA }],
    diller: DILLER,
  },
  {
    // URN-202: marka listesi ve marka sayfasının serileri; okuma seri (katalog_aile) ve gömülü model (katalog_model) tablolarındandır.
    ad: 'markaSerileriYukle',
    cagir: () => yukleyici.markaSerileriYukle(),
    etiketler: ikiDil((d) => [etiket.liste(K, d, 'aile'), etiket.liste(K, d, 'urun')]),
    olaylar: [
      { tablo: 'katalog_aile', kayit: AILE },
      { tablo: 'katalog_model', kayit: MODEL },
    ],
    diller: DILLER,
  },
  {
    ad: 'aileYukle',
    cagir: () => yukleyici.aileYukle('lineo-tr', 'tr'),
    etiketler: [etiket.sayfa(K, 'tr', '/tr/urunler/lineo-tr')],
    olaylar: [{ tablo: 'katalog_aile', kayit: AILE }],
    diller: ['tr'],
  },
  {
    ad: 'aileYukle (en)',
    cagir: () => yukleyici.aileYukle('lineo-en', 'en'),
    etiketler: [etiket.sayfa(K, 'en', '/en/products/lineo-en')],
    olaylar: [{ tablo: 'katalog_aile', kayit: AILE }],
    diller: ['en'],
  },
  {
    // ALT-460. Serinin AĞIR alanları (olcu_cizimi, seri_kaydi) kimlikle: seri olayı liste(aile)yi çeker (iki dil); model ve karşılaştır sayfaları bu girdiyi okur.
    ad: 'aileAgirYukle',
    cagir: () => yukleyici.aileAgirYukle(uuid(4)),
    etiketler: ikiDil((d) => [etiket.liste(K, d, 'aile')]),
    olaylar: [{ tablo: 'katalog_aile', kayit: AILE }],
    diller: DILLER,
  },
  {
    ad: 'aileModelleriYukle',
    cagir: () => yukleyici.aileModelleriYukle(uuid(4)),
    etiketler: ikiDil((d) => [etiket.liste(K, d, 'urun')]),
    olaylar: [{ tablo: 'katalog_model', kayit: MODEL }],
    diller: DILLER,
  },
  {
    // ALT-460 madde 5 (ikinci PR): toplu seri modelleri parçası, `aileModelleriYukle` ile AYNI etiket ve olay.
    ad: 'seriModelleriTopluYukle (tek serilik parça)',
    cagir: () => yukleyici.seriModelleriTopluYukle([uuid(4)]),
    etiketler: ikiDil((d) => [etiket.liste(K, d, 'urun')]),
    olaylar: [{ tablo: 'katalog_model', kayit: MODEL }],
    diller: DILLER,
  },
  {
    // URN-286. Serinin model sırası (`katalog_model.sira`): model listesiyle AYNI etiket ve olay (model satırı değişince sıra da tazelenir).
    ad: 'aileModelSiralariYukle',
    cagir: () => yukleyici.aileModelSiralariYukle(uuid(4)),
    etiketler: ikiDil((d) => [etiket.liste(K, d, 'urun')]),
    olaylar: [{ tablo: 'katalog_model', kayit: MODEL }],
    diller: DILLER,
  },
  {
    // URN-346. Seri ölçü tablosundaki kardeş model SKU'larından yayındakiler: model listesiyle AYNI etiket ve olay (model değişince liste(urun) tazelenir).
    ad: 'yayindakiModelAdlariYukle',
    cagir: () => yukleyici.yayindakiModelAdlariYukle(['VRT-65155']),
    etiketler: ikiDil((d) => [etiket.liste(K, d, 'urun')]),
    olaylar: [{ tablo: 'katalog_model', kayit: MODEL }],
    diller: DILLER,
  },
  {
    ad: 'yayindakiSkularYukle',
    cagir: () => yukleyici.yayindakiSkularYukle(['VRT-65155']),
    etiketler: ikiDil((d) => [etiket.liste(K, d, 'urun')]),
    olaylar: [{ tablo: 'katalog_model', kayit: MODEL }],
    diller: DILLER,
  },
  {
    ad: 'ustAileYukle',
    cagir: () => yukleyici.ustAileYukle('lineo-serisi', 'tr'),
    etiketler: [etiket.sayfa(K, 'tr', '/tr/urunler/lineo-serisi')],
    olaylar: [{ tablo: 'katalog_ust_aile', kayit: UST_AILE }],
    diller: ['tr'],
  },
  {
    ad: 'ustAileYukle (en)',
    cagir: () => yukleyici.ustAileYukle('lineo-range', 'en'),
    etiketler: [etiket.sayfa(K, 'en', '/en/products/lineo-range')],
    olaylar: [{ tablo: 'katalog_ust_aile', kayit: UST_AILE }],
    diller: ['en'],
  },
  {
    // URN-260: kimlikle okuma slug bilmez; katalog_ust_aile olayı liste(aileSayfa) etiketini esleme.ts'te zaten çeker.
    ad: 'ustAileKimlikleYukle',
    cagir: () => yukleyici.ustAileKimlikleYukle(uuid(3)),
    etiketler: ikiDil((d) => [etiket.liste(K, d, 'aileSayfa')]),
    olaylar: [{ tablo: 'katalog_ust_aile', kayit: UST_AILE }],
    diller: DILLER,
  },
  {
    // URN-333: icerik (jsonb) AYRI okumadır; kimlikle okur, sayfa slug'ı bilmez: katalog_ust_aile olayı liste(aileSayfa) etiketini esleme.ts'te zaten çeker.
    ad: 'ustAileIcerikYukle',
    cagir: () => yukleyici.ustAileIcerikYukle(uuid(3)),
    etiketler: ikiDil((d) => [etiket.liste(K, d, 'aileSayfa')]),
    olaylar: [{ tablo: 'katalog_ust_aile', kayit: UST_AILE }],
    diller: DILLER,
  },
  {
    ad: 'ustAileSerileriYukle',
    cagir: () => yukleyici.ustAileSerileriYukle(uuid(3)),
    etiketler: ikiDil((d) => [etiket.liste(K, d, 'aile')]),
    olaylar: [{ tablo: 'katalog_aile', kayit: AILE }],
    diller: DILLER,
  },
  {
    // URN-189 D1: kategori sayfasının seri listesi. Seri eklenince, çıkınca ya da kategorisi değişince katalog_aile olayı gelir.
    ad: 'kategoriSerileriYukle',
    cagir: () => yukleyici.kategoriSerileriYukle(uuid(1)),
    etiketler: ikiDil((d) => [etiket.liste(K, d, 'aile')]),
    // KTL-225 (URN-337): UPDATE'te YALNIZ `tur_sira` değişir (slug, sira, durum aynı): tür sayfasının seri listesi yine tazelenir.
    olaylar: [{ tablo: 'katalog_aile', kayit: AILE, eskiFark: { tur_sira: 7 } }],
    diller: DILLER,
  },
  {
    // URN-213: mega menü sayıları ve seri kapakları. Seri (katalog_aile: kategori, kapak) VE gömülü model sayımı (katalog_model) tek sorguda.
    // Etiket YALNIZ `liste(menu)`: kabuk her sayfada çizilir, `liste(urun)` taşırsa tek bir model yazımı bütün siteyi bayatlatırdı.
    // Gömülü okunan tablo ayrı `from` değildir; C testi gömülü tabloları da okunan sayar (cagrilar[].gomulu).
    ad: 'kategoriModelSayilariYukle',
    cagir: () => yukleyici.kategoriModelSayilariYukle(),
    etiketler: ikiDil((d) => [etiket.liste(K, d, 'menu')]),
    // Menünün okuduğu alanlar: seri başka kategoriye taşındı (`kategori_id`), model başka seriye taşındı (`aile_id`).
    olaylar: [
      { tablo: 'katalog_aile', kayit: AILE, eskiFark: { kategori_id: uuid(80) } },
      { tablo: 'katalog_model', kayit: MODEL, eskiFark: { aile_id: uuid(81) } },
    ],
    diller: DILLER,
  },
  {
    // URN-213: menünün kategori ağacı. Sayfaların ağacından (`kategoriAgaciYukle`, `liste(kategori)`) AYRI okumadır (ayrı önbellek girdisi, ayrı etiket), veri
    // aynı servisten gelir (`kategoriAgaci`). Menü etiketi yalnız `liste(menu)`.
    ad: 'menuKategoriAgaciYukle',
    cagir: () => yukleyici.menuKategoriAgaciYukle(),
    etiketler: ikiDil((d) => [etiket.liste(K, d, 'menu')]),
    // Menünün okuduğu alan: kategori adı (UPDATE'te eski ad farklıdır).
    olaylar: [{ tablo: 'katalog_kategori', kayit: KATEGORI, eskiFark: { ad_tr: 'Eski ad' } }],
    diller: DILLER,
  },
  {
    // SKU ile okuma sayfa adresini bilmez: katalog_model olayının HER ZAMAN çektiği liste etiketini taşır (fazla tazeler, bayat kalmaz).
    ad: 'modelYukle',
    cagir: () => yukleyici.modelYukle('VRT-1'),
    etiketler: ikiDil((d) => [etiket.liste(K, d, 'urun')]),
    olaylar: [{ tablo: 'katalog_model', kayit: MODEL }],
    diller: DILLER,
  },
  {
    ad: 'modelAdresiyleYukle',
    cagir: () => yukleyici.modelAdresiyleYukle('m1-tr-p-vrt-1', 'tr'),
    etiketler: [etiket.sayfa(K, 'tr', '/tr/urunler/m1-tr-p-vrt-1')],
    olaylar: [{ tablo: 'katalog_model', kayit: MODEL }],
    diller: ['tr'],
  },
  {
    ad: 'modelAdresiyleYukle (en)',
    cagir: () => yukleyici.modelAdresiyleYukle('m1-en-p-vrt-1', 'en'),
    etiketler: [etiket.sayfa(K, 'en', '/en/products/m1-en-p-vrt-1')],
    olaylar: [{ tablo: 'katalog_model', kayit: MODEL }],
    diller: ['en'],
  },
  {
    // Çocuk okuma: ebeveyn satırın kimliğiyle ve kimliksiz GENİŞ etiketle (UUID olmayan FK geniş etiket çeker).
    ad: 'modelGorselleriYukle',
    cagir: () => yukleyici.modelGorselleriYukle(uuid(5)),
    etiketler: ikiDil((d) => [etiket.gorsel(K, d, uuid(5)), etiket.gorsel(K, d)]),
    olaylar: [{ tablo: 'katalog_model_gorsel', kayit: GORSEL }],
    diller: DILLER,
  },
  {
    // ALT-460 madde 5: toplu galeri parçası, içindeki HER modelin `gorsel(model)` etiketini ve kimliksiz geniş etiketi taşır (tek model parçası burada).
    ad: 'modelGalerileriYukle (tek modelli parça)',
    cagir: () => yukleyici.modelGalerileriYukle([uuid(5)]),
    etiketler: ikiDil((d) => [etiket.gorsel(K, d, uuid(5)), etiket.gorsel(K, d)]),
    olaylar: [{ tablo: 'katalog_model_gorsel', kayit: GORSEL }],
    diller: DILLER,
  },
  {
    // URN-212: ana sayfa şerit seçimi, hangi modelin fotoğraflı olduğunu tek okumada ister (kimliksiz, tüm galeri). Galeri olayı
    // (`katalog_model_gorsel`) `liste(urun)` etiketini çeker: okuma onu taşır (yeni fotoğraf ya da kalkan fotoğraf şerit sırasını değiştirir).
    ad: 'fotografliModellerYukle',
    cagir: () => yukleyici.fotografliModellerYukle(),
    etiketler: ikiDil((d) => [etiket.liste(K, d, 'urun')]),
    olaylar: [{ tablo: 'katalog_model_gorsel', kayit: GORSEL }],
    diller: DILLER,
  },
  {
    // URN-245: SKU adlı seri fotoğrafı şerit seçiminde modelin fotoğrafı sayılır; aynı galeri olayı bunu da tazeler.
    ad: 'seriGorselYollariYukle',
    cagir: () => yukleyici.seriGorselYollariYukle(),
    etiketler: ikiDil((d) => [etiket.liste(K, d, 'urun')]),
    olaylar: [{ tablo: 'katalog_model_gorsel', kayit: GORSEL }],
    diller: DILLER,
  },
  {
    ad: 'ozellikSozlugunuYukle',
    cagir: () => yukleyici.ozellikSozlugunuYukle(),
    etiketler: ikiDil((d) => [etiket.ozellik(K, d)]),
    olaylar: [
      { tablo: 'katalog_ozellik_grup', kayit: OZELLIK_GRUP },
      { tablo: 'katalog_ozellik', kayit: OZELLIK },
      { tablo: 'katalog_ozellik_deger', kayit: OZELLIK_DEGER },
    ],
    diller: DILLER,
  },
  {
    ad: 'uygulamaAlanlariYukle',
    cagir: () => yukleyici.uygulamaAlanlariYukle(),
    etiketler: ikiDil((d) => [etiket.liste(K, d, 'uygulama')]),
    olaylar: [{ tablo: 'uygulama_alani', kayit: ALAN }],
    diller: DILLER,
  },
  {
    ad: 'aileUygulamaAlanlariYukle',
    cagir: () => yukleyici.aileUygulamaAlanlariYukle(uuid(4)),
    etiketler: ikiDil((d) => [etiket.liste(K, d, 'uygulama')]),
    olaylar: [
      { tablo: 'katalog_aile_uygulama', kayit: BAGLANTI },
      { tablo: 'uygulama_alani', kayit: ALAN },
    ],
    diller: DILLER,
  },
  {
    // URN-212 D3: ana sayfa mahal seçimi. Mahal, parça, bölüm ve kalem tablolarının her olayı `liste(uygulama)` çeker (esleme.ts); `liste(urun)`, `liste(aile)` taşımazlar.
    ad: 'mahalListesiYukle',
    cagir: () => yukleyici.mahalListesiYukle(),
    etiketler: ikiDil((d) => [etiket.liste(K, d, 'uygulama')]),
    olaylar: [{ tablo: 'uygulama_mahal', kayit: MAHAL }],
    diller: DILLER,
  },
  {
    ad: 'mahalParcalariYukle',
    cagir: () => yukleyici.mahalParcalariYukle(),
    etiketler: ikiDil((d) => [etiket.liste(K, d, 'uygulama')]),
    olaylar: [{ tablo: 'uygulama_mahal_parca', kayit: PARCA }],
    diller: DILLER,
  },
  {
    ad: 'uygulamaBolumleriYukle',
    cagir: () => yukleyici.uygulamaBolumleriYukle(),
    etiketler: ikiDil((d) => [etiket.liste(K, d, 'uygulama')]),
    olaylar: [{ tablo: 'uygulama_bolumu', kayit: BOLUM }],
    diller: DILLER,
  },
  {
    ad: 'bolumKalemleriYukle',
    cagir: () => yukleyici.bolumKalemleriYukle(),
    etiketler: ikiDil((d) => [etiket.liste(K, d, 'uygulama')]),
    olaylar: [{ tablo: 'uygulama_bolum_kalemi', kayit: KALEM }],
    diller: DILLER,
  },
  {
    // Seri etiketi olayı `liste(aile)` ve `liste(uygulama)` çeker: ikisi de taşınır.
    ad: 'aileUygulamaEtiketleriYukle',
    cagir: () => yukleyici.aileUygulamaEtiketleriYukle(),
    etiketler: ikiDil((d) => [etiket.liste(K, d, 'aile'), etiket.liste(K, d, 'uygulama')]),
    olaylar: [{ tablo: 'katalog_aile_uygulama', kayit: BAGLANTI }],
    diller: DILLER,
  },
  {
    ad: 'yayindakiSerilerYukle',
    cagir: () => yukleyici.yayindakiSerilerYukle(),
    etiketler: ikiDil((d) => [etiket.liste(K, d, 'aile')]),
    olaylar: [{ tablo: 'katalog_aile', kayit: AILE }],
    diller: DILLER,
  },
  {
    // URN-195. Üç yükleyici de iki dilin kolonlarını birlikte getirir: etiketleri her iki dili (TR ve EN) kapsar, anahtarında `tr+en` yazar.
    // Çocuk okuma (kademe, SSS): ebeveyn satırın kimliğiyle ve kimliksiz GENİŞ etiketle (UUID olmayan FK geniş etiket çeker).
    ad: 'modelKademeleriYukle',
    cagir: () => yukleyici.modelKademeleriYukle(uuid(5)),
    etiketler: ikiDil((d) => [etiket.kademe(K, d, uuid(5)), etiket.kademe(K, d)]),
    olaylar: [{ tablo: 'katalog_model_kademe', kayit: KADEME }],
    diller: DILLER,
  },
  {
    // URN-260. Serinin ses kademeleri TEK toplu okuma; TEK dil (sayfanın dili): her modelin kademe etiketi + kimliksiz geniş etiket. Mevcut kademe
    // olayı (model kimliği taşır) bu girdiyi de düşürür.
    ad: 'seriSesKademeleriYukle',
    cagir: () => yukleyici.seriSesKademeleriYukle([uuid(5)], 'tr'),
    etiketler: [etiket.kademe(K, 'tr'), etiket.kademe(K, 'tr', uuid(5))],
    olaylar: [{ tablo: 'katalog_model_kademe', kayit: KADEME }],
    diller: ['tr'],
  },
  {
    // URN-278. Serinin eğri kademeleri (`egri_pq`) TEK toplu okuma; ses kademeleriyle aynı etiket kalıbı (kademe olayı model kimliği taşır).
    ad: 'seriEgriKademeleriYukle',
    cagir: () => yukleyici.seriEgriKademeleriYukle([uuid(5)], 'tr'),
    etiketler: [etiket.kademe(K, 'tr'), etiket.kademe(K, 'tr', uuid(5))],
    olaylar: [{ tablo: 'katalog_model_kademe', kayit: KADEME }],
    diller: ['tr'],
  },
  {
    ad: 'rehberListesiYukle',
    cagir: () => yukleyici.rehberListesiYukle(),
    etiketler: ikiDil((d) => [etiket.liste(K, d, 'rehber')]),
    olaylar: [{ tablo: 'icerik_yazi', kayit: YAZI }],
    diller: DILLER,
  },
  {
    // URN-204. Bilgi Merkezi özetleri: argümansız TEK toplu okuma; olay `liste(rehber)` çeker.
    ad: 'yaziOzetleriYukle',
    cagir: () => yukleyici.yaziOzetleriYukle(),
    etiketler: ikiDil((d) => [etiket.liste(K, d, 'rehber')]),
    olaylar: [{ tablo: 'icerik_yazi', kayit: YAZI }],
    diller: DILLER,
  },
  {
    // URN-204. Tek yazı gövdesi (yazı koduyla): etiket yine `liste(rehber)`; `icerik_yazi` olayı onu çeker, gövde bayat kalmaz.
    ad: 'yaziYukle',
    cagir: () => yukleyici.yaziYukle('fan'),
    etiketler: ikiDil((d) => [etiket.liste(K, d, 'rehber')]),
    olaylar: [{ tablo: 'icerik_yazi', kayit: YAZI }],
    diller: DILLER,
  },
  {
    // Yazı ↔ seri bağının olayı `liste(rehber)` ve `liste(aile)` çeker: ikisi de taşınır.
    ad: 'rehberAileBaglariYukle',
    cagir: () => yukleyici.rehberAileBaglariYukle(),
    etiketler: ikiDil((d) => [etiket.liste(K, d, 'rehber'), etiket.liste(K, d, 'aile')]),
    olaylar: [{ tablo: 'icerik_yazi_aile', kayit: YAZI_AILE }],
    diller: DILLER,
  },
  {
    ad: 'kategoriSssYukle',
    cagir: () => yukleyici.kategoriSssYukle(uuid(1)),
    etiketler: ikiDil((d) => [etiket.sss(K, d, uuid(1)), etiket.sss(K, d)]),
    olaylar: [{ tablo: 'katalog_kategori_sss', kayit: SSS }],
    diller: DILLER,
  },
  {
    ad: 'tumSssYukle',
    cagir: () => yukleyici.tumSssYukle(),
    etiketler: ikiDil((d) => [etiket.liste(K, d, 'kategori')]),
    olaylar: [{ tablo: 'katalog_kategori_sss', kayit: SSS }],
    diller: DILLER,
  },
  {
    // Geniş okuma: tek satırlı ayar tablosunun kimliği yoktur, etiket yalnız kiracı ve dildir.
    ad: 'vitrinAyariYukle',
    cagir: () => yukleyici.vitrinAyariYukle(),
    etiketler: ikiDil((d) => [etiket.vitrinAyari(K, d)]),
    olaylar: [{ tablo: 'vitrin_ayari', kayit: AYAR }],
    diller: DILLER,
  },
  {
    // URN-197. Başlık ve gövde iki dilde birlikte gelir (TR ve EN): etiketi her iki dili kapsar, anahtarda `tr+en` yazar. Kimliksiz geniş etiket
    // `yasal` (tablo olayı kod ve sürüm değil yalnız kiracı ve dil taşır); anahtar ayrıca kodu ve BUGÜNÜ taşır (tarih bayatlığı: bkz. D).
    ad: 'yasalMetniYukle',
    cagir: () => yukleyici.yasalMetniYukle('kvkk', BUGUN),
    etiketler: ikiDil((d) => [etiket.yasal(K, d)]),
    olaylar: [{ tablo: 'icerik_yasal', kayit: YASAL }],
    diller: DILLER,
  },
  {
    ad: 'yasalMetinleriYukle',
    cagir: () => yukleyici.yasalMetinleriYukle(BUGUN),
    etiketler: ikiDil((d) => [etiket.yasal(K, d)]),
    olaylar: [{ tablo: 'icerik_yasal', kayit: YASAL }],
    diller: DILLER,
  },
]

function olay(tur: OlayTuru, tablo: string, kayit: SatirVerisi, eski: SatirVerisi = kayit): WebhookOlayi {
  return { type: tur, table: tablo, record: tur === 'DELETE' ? null : kayit, old_record: tur === 'INSERT' ? null : eski }
}

function olayEtiketleri(o: WebhookOlayi): string[] {
  const karar = tazelemeKarari(o)
  if (karar.sonuc !== 'tazele') throw new Error(`${o.table}: ${karar.sonuc}`)
  return karar.etiketler.map((e) => e.etiket)
}

const sirali = (liste: readonly string[]): string[] => [...liste].sort()

describe('0. tamlık: yukleyici.ts\'in önbellekli her yükleyicisi YUKLEYICILER tablosundadır', () => {
  // Tabloya girmeyen yükleyici A-E testlerinden kaçar (yazı yükleyicileri URN-204'te böyle dışarıda kalmıştı): kaynak taranır, eksik varsa kırmızı.
  it('`export const X = cache(` ile dışa verilen her ad tabloda vardır', () => {
    const kaynak = readFileSync(fileURLToPath(new URL('./yukleyici.ts', import.meta.url)), 'utf8')
    const adlar = [...kaynak.matchAll(/^export const (\w+) = cache\(/gm)].map((e) => e[1])
    expect(adlar.length).toBeGreaterThan(30)
    expect(adlar.filter((a) => !YUKLEYICILER.some((y) => y.ad === a))).toEqual([])
  })
})

describe('A. kalıcı önbellek: her katalog yükleyicisi yazar, ikinci çağrı (başka istek) veritabanına gitmez', () => {
  it.each(YUKLEYICILER)('$ad', async ({ cagir }) => {
    const ilk = await cagir()
    expect(depo.yazimlar).toHaveLength(1)
    const sorgu = sahte.cagrilar.length
    expect(sorgu).toBeGreaterThan(0)
    expect(await cagir()).toEqual(ilk)
    expect(sahte.cagrilar).toHaveLength(sorgu)
    expect(depo.yazimlar).toHaveLength(1)
  })
})

describe('B. etiketler: kiracı, dil, alan ve kimlik (kural 12)', () => {
  it.each(YUKLEYICILER)('$ad: etiket kümesi beklenenle tam eşleşir', async ({ cagir, etiketler }) => {
    await cagir()
    expect(sirali(depo.yazimlar[0]?.etiketler ?? [])).toEqual(sirali(etiketler))
  })

  it.each(YUKLEYICILER)('$ad: her etiket çözülür, kiracısı vitrin kiracısıdır, dili kapsanan dillerdendir; fiyat ve satış kipi etiketi yoktur', async ({ cagir, diller }) => {
    await cagir()
    const cozulen = (depo.yazimlar[0]?.etiketler ?? []).map((e) => etiketCoz(e))
    expect(cozulen.length).toBeGreaterThan(0)
    for (const parca of cozulen) {
      expect(parca).not.toBeNull()
      expect(parca?.kiraciId).toBe(K)
      expect(diller).toContain(parca?.dil)
      expect(['fiyat', 'satis-kipi', 'stok']).not.toContain(parca?.alan)
    }
    expect(new Set(cozulen.map((p) => p?.dil))).toEqual(new Set(diller))
  })

  it.each(YUKLEYICILER)('$ad: önbellek anahtarı vitrin kiracısını ve kapsadığı dilleri taşır', async ({ cagir, diller }) => {
    await cagir()
    const ham = depo.yazimlar[0]?.ham ?? ''
    expect(ham).toContain(K)
    expect(ham).toContain(diller.join('+'))
  })

  it.each(['menuKategoriAgaciYukle', 'kategoriModelSayilariYukle'] as const)(
    'menü yükleyicisi %s: etiket TAM OLARAK liste(menu) (tr ve en); liste(urun), liste(aile), liste(kategori) yok (URN-213)',
    async (ad) => {
      await yukleyici[ad]()
      const etiketler = depo.yazimlar[0]?.etiketler ?? []
      expect(sirali(etiketler)).toEqual(sirali(MENU_ETIKETLERI))
      for (const dil of DILLER) {
        for (const tur of ['urun', 'aile', 'kategori'] as const) expect(etiketler, `${dil} ${tur}`).not.toContain(etiket.liste(K, dil, tur))
      }
    },
  )

  it('sayfaların kategori ağacı menü etiketini taşımaz, menünün ağacı da sayfa etiketini (iki ayrı önbellek girdisi, tek veri kaynağı)', async () => {
    await yukleyici.kategoriAgaciYukle()
    await yukleyici.menuKategoriAgaciYukle()
    expect(depo.yazimlar).toHaveLength(2)
    const [sayfa, menu] = depo.yazimlar.map((y) => sirali(y.etiketler))
    expect(sayfa).toEqual(sirali(ikiDil((d) => [etiket.liste(K, d, 'kategori')])))
    expect(menu).toEqual(sirali(MENU_ETIKETLERI))
  })

  it('girdi ömrü emniyet kemeridir: 24 saat', async () => {
    await yukleyici.kategoriAgaciYukle()
    // Menü okumaları (URN-213) yalnız `liste(menu)` etiketine bağlıdır; tablo -> `liste(menu)` eşlemesi `esleme.ts` kural 6'dadır (ALT-313 P3), 24 saat yine emniyet kemeridir.
    await yukleyici.menuKategoriAgaciYukle()
    await yukleyici.kategoriModelSayilariYukle()
    expect(depo.yazimlar.map((y) => y.revalidate)).toEqual([86400, 86400, 86400])
  })
})

describe('C. tablo -> etiket: yükleyicinin okuduğu her tablonun olayı onun etiketini çeker (gerçek tazelemeKarari)', () => {
  it.each(YUKLEYICILER)('$ad', async ({ cagir, olaylar, diller, eslemeBekleyen }) => {
    await cagir()
    // Okunan tablolar yükleyici çalıştırılarak bulunur: tabloya bakan yeni bir sorgu eklenirse bu test onun olayını da ister.
    // (Eşleme bekleyen yükleyicide de ölçülür: Altyapı tetik eşlemesini bu listeye göre kurar.)
    const okunan = [...new Set(sahte.cagrilar.flatMap((c) => [c.tablo, ...(c.gomulu ?? [])]))].sort()
    expect(okunan).toEqual([...new Set(olaylar.map((o) => o.tablo))].sort())

    const yazilan = depo.yazimlar[0]?.etiketler ?? []
    const bekliyor = eslemeBekleyen !== undefined
    for (const { tablo, kayit, eskiFark } of olaylar) {
      for (const tur of ['INSERT', 'UPDATE', 'DELETE'] as const) {
        // UPDATE'te eski satır yükleyicinin okuduğu alanda gerçekten farklıdır (`eskiFark`); INSERT ve DELETE'te yoktur / eski satır kayıttır.
        const cekilen = olayEtiketleri(olay(tur, tablo, kayit, tur === 'UPDATE' ? { ...kayit, ...eskiFark } : kayit))
        for (const dil of diller) {
          const bu = cekilen.filter((e) => etiketCoz(e)?.dil === dil)
          const cekiyor = bu.some((e) => yazilan.includes(e))
          expect(
            cekiyor,
            bekliyor
              ? `${tablo} ${tur} (${dil}) artık yükleyicinin etiketini çekiyor: eşleme kuruldu, bu yükleyicinin eslemeBekleyen (${eslemeBekleyen}) alanı silinmeli`
              : `${tablo} ${tur} (${dil}) yükleyicinin etiketini çekmiyor`,
          ).toBe(!bekliyor)
        }
      }
    }
  })

  it('negatif kontrol: başka tablonun olayı bu yükleyicinin etiketini çekmez (kesişim ayırt edicidir)', async () => {
    await yukleyici.markaListesiYukle()
    const yazilan = depo.yazimlar[0]?.etiketler ?? []
    const cekilen = olayEtiketleri(olay('UPDATE', 'katalog_kategori', KATEGORI))
    expect(cekilen.some((e) => yazilan.includes(e))).toBe(false)
  })
})

describe('D. uçtan uca: webhook olayı geçersiz kılınca sayfa yeni veriyi okur', () => {
  it('kategori: olay gelmeden önbellekten eski ad, olaydan sonra yeni ad', async () => {
    expect((await yukleyici.kategoriYukle('fanlar', 'tr'))?.ad_tr).toBe('Fanlar')
    const yeni = { ...KATEGORI, ad_tr: 'Havalandırma Fanları' }
    tablolar.katalog_kategori = [yeni]

    expect((await yukleyici.kategoriYukle('fanlar', 'tr'))?.ad_tr).toBe('Fanlar')
    expect(depo.gecersizKil(olayEtiketleri(olay('UPDATE', 'katalog_kategori', yeni, KATEGORI)))).toBe(1)
    expect((await yukleyici.kategoriYukle('fanlar', 'tr'))?.ad_tr).toBe('Havalandırma Fanları')
  })

  it('bulunamayan sayfa (null) önbelleklenir; satırın INSERT olayı onu düşürür ve sayfa görünür', async () => {
    tablolar.katalog_kategori = []
    expect(await yukleyici.kategoriYukle('fanlar', 'tr')).toBeNull()
    tablolar.katalog_kategori = [KATEGORI]
    expect(await yukleyici.kategoriYukle('fanlar', 'tr')).toBeNull()
    expect(depo.gecersizKil(olayEtiketleri(olay('INSERT', 'katalog_kategori', KATEGORI)))).toBe(1)
    expect(await yukleyici.kategoriYukle('fanlar', 'tr')).toMatchObject({ id: uuid(1) })
  })

  it('slug değişimi: eski adresin girdisi de düşer (UPDATE eski adresi etiketler)', async () => {
    expect(await yukleyici.kategoriYukle('fanlar', 'tr')).toMatchObject({ id: uuid(1) })
    const yeni = { ...KATEGORI, slug_tr: 'fan-sistemleri' }
    tablolar.katalog_kategori = [yeni]
    expect(depo.gecersizKil(olayEtiketleri(olay('UPDATE', 'katalog_kategori', yeni, KATEGORI)))).toBe(1)
    expect(await yukleyici.kategoriYukle('fanlar', 'tr')).toBeNull()
    expect(await yukleyici.kategoriYukle('fan-sistemleri', 'tr')).toMatchObject({ id: uuid(1) })
  })

  it('üst aile içeriği (URN-333, KTL-224): icerik-only UPDATE (slug aynı) aile sayfasının ve seri sayfasının okumalarını düşürür; sayfa yeni metni okur', async () => {
    const ICERIK_ESKI = { iddia: { tr: 'Eski iddia', en: 'Old claim' } }
    const ICERIK_YENI = { iddia: { tr: 'Yeni iddia', en: 'New claim' } }
    const eski = { ...UST_AILE, icerik: ICERIK_ESKI }
    const yeni = { ...UST_AILE, icerik: ICERIK_YENI }
    tablolar.katalog_ust_aile = [eski]
    // Aile sayfası: slug ile üst aile satırı (sayfa etiketi) + kimlikle içerik; seri sayfası: kimlikle satır + kimlikle içerik.
    expect((await yukleyici.ustAileIcerikYukle(uuid(3)))?.iddia?.tr).toBe('Eski iddia')
    expect((await yukleyici.ustAileYukle('lineo-serisi', 'tr'))?.id).toBe(uuid(3))
    expect((await yukleyici.ustAileKimlikleYukle(uuid(3)))?.id).toBe(uuid(3))
    tablolar.katalog_ust_aile = [yeni]

    // Olay gelmeden önbellekteki eski içerik sunulur.
    expect((await yukleyici.ustAileIcerikYukle(uuid(3)))?.iddia?.tr).toBe('Eski iddia')
    // Yalnız icerik değişti: slug, durum ve ad aynı. Gerçek tazelemeKarari kararı etiketleri verir; içerik girdisi düşer.
    const etiketler = olayEtiketleri(olay('UPDATE', 'katalog_ust_aile', yeni, eski))
    expect(etiketler).toContain(etiket.sayfa(K, 'tr', '/tr/urunler/lineo-serisi'))
    expect(depo.gecersizKil(etiketler)).toBe(3)
    expect((await yukleyici.ustAileIcerikYukle(uuid(3)))?.iddia?.tr).toBe('Yeni iddia')
  })

  it('üst aile içeriği: kolon null ise null önbelleklenir ve yayından kalkan üst aile içeriğini sızdırmaz', async () => {
    tablolar.katalog_ust_aile = [{ ...UST_AILE, icerik: null }]
    expect(await yukleyici.ustAileIcerikYukle(uuid(3))).toBeNull()
    const dolu = { ...UST_AILE, icerik: { iddia: { tr: 'İddia', en: 'Claim' } } }
    tablolar.katalog_ust_aile = [dolu]
    expect(await yukleyici.ustAileIcerikYukle(uuid(3))).toBeNull()
    depo.gecersizKil(olayEtiketleri(olay('UPDATE', 'katalog_ust_aile', dolu, UST_AILE)))
    expect((await yukleyici.ustAileIcerikYukle(uuid(3)))?.iddia?.en).toBe('Claim')
    const arsiv = { ...dolu, durum: 'arsiv' }
    tablolar.katalog_ust_aile = [arsiv]
    depo.gecersizKil(olayEtiketleri(olay('UPDATE', 'katalog_ust_aile', arsiv, dolu)))
    expect(await yukleyici.ustAileIcerikYukle(uuid(3))).toBeNull()
  })

  it('liste: yeni marka eklenince marka listesi yenilenir', async () => {
    expect(await yukleyici.markaListesiYukle()).toHaveLength(1)
    const yeni = { ...MARKA, id: uuid(20), kod: 'sodeca', slug: 'sodeca', ad: 'Sodeca', sira: 2 }
    tablolar.katalog_marka = [MARKA, yeni]
    expect(await yukleyici.markaListesiYukle()).toHaveLength(1)
    depo.gecersizKil(olayEtiketleri(olay('INSERT', 'katalog_marka', yeni)))
    expect(await yukleyici.markaListesiYukle()).toHaveLength(2)
  })

  it('menü sayıları (URN-213): model yayınlanınca ve seri yayından kalkınca sayı olayla yenilenir; olay gelmeden önbellekteki sayı sunulur', async () => {
    expect(await yukleyici.kategoriModelSayilariYukle()).toMatchObject([{ kategori_id: uuid(1), model_sayisi: 1, kapak_gorsel_yol: null }])
    const yeniModel = { ...MODEL, id: uuid(70), sku: 'VRT-2', slug_tr: 'm2-tr', slug_en: 'm2-en' }
    tablolar.katalog_model = [MODEL, yeniModel]

    expect(await yukleyici.kategoriModelSayilariYukle()).toMatchObject([{ kategori_id: uuid(1), model_sayisi: 1, kapak_gorsel_yol: null }])
    // Yeni modelin INSERT olayı (gerçek `tazelemeKarari`, `esleme.ts` kural 6) menünün girdisini düşürür.
    expect(depo.gecersizKil(olayEtiketleri(olay('INSERT', 'katalog_model', yeniModel)))).toBe(1)
    const yenilenen = await yukleyici.kategoriModelSayilariYukle()
    expect(yenilenen).toMatchObject([{ kategori_id: uuid(1), model_sayisi: 2, kapak_gorsel_yol: null }])
    // URN-244: seri listesi (menünün seri kademesi) AYNI girdiden yenilenir: yeni modelin serisi 2 modelli görünür.
    expect(yenilenen[0]?.seriler?.map((s) => [s.id, s.model_sayisi])).toEqual([[AILE.id, 2]])

    // Seri yayından kalkınca (durum -> arsiv) o serinin modelleri sayıdan düşer; kategoride model kalmadıysa kategori listede yoktur.
    const arsivAile = { ...AILE, durum: 'arsiv' }
    tablolar.katalog_aile = [arsivAile]
    expect(depo.gecersizKil(olayEtiketleri(olay('UPDATE', 'katalog_aile', arsivAile, AILE)))).toBe(1)
    expect(await yukleyici.kategoriModelSayilariYukle()).toEqual([])
  })

  it('menü sayıları, menüde OKUNMAYAN alan (ALT-313 P3): model teknik alanı ve seri açıklaması değişince olay menünün girdisini düşürmez', async () => {
    expect(await yukleyici.kategoriModelSayilariYukle()).toMatchObject([{ kategori_id: uuid(1), model_sayisi: 1, kapak_gorsel_yol: null }])
    const teknik = { ...MODEL, teknik: { debi_m3h: 999 } }
    // Seri ADI, KISA ADI ve SLUG'ı artık menünün seri kademesinde okunur (URN-244) ama `esleme.ts` `MENU_AILE_ALANLARI` (EDGE alanı) henüz bu alanları içermez:
    // o üçünün değişimi 24 saat emniyet süresine kadar menüde bayat kalır. Alan listesi genişleyince bu test onları da ister (EDGE'e raporlandı).
    const adli = { ...AILE, aciklama_tr: 'Yeni seri açıklaması' }
    // İki olay da kendi sayfa ve liste etiketlerini çeker ama `liste(menu)`yu çekmez; menü girdisi bu etiketleri taşımaz.
    expect(depo.gecersizKil(olayEtiketleri(olay('UPDATE', 'katalog_model', teknik, MODEL)))).toBe(0)
    expect(depo.gecersizKil(olayEtiketleri(olay('UPDATE', 'katalog_aile', adli, AILE)))).toBe(0)
    const sorgu = sahte.cagrilar.length
    await yukleyici.kategoriModelSayilariYukle()
    expect(sahte.cagrilar).toHaveLength(sorgu)
  })

  it('menü ağacı (URN-213): kategori adı değişince yalnız menü etiketi menünün girdisini düşürür; sayfaların ağacı ayrı girdidir', async () => {
    expect((await yukleyici.menuKategoriAgaciYukle())[0]?.ad_tr).toBe('Fanlar')
    expect((await yukleyici.kategoriAgaciYukle())[0]?.ad_tr).toBe('Fanlar')
    tablolar.katalog_kategori = [{ ...KATEGORI, ad_tr: 'Havalandırma Fanları' }]

    // Sayfaların `liste(kategori)` etiketi menünün girdisine DOKUNMAZ (menü kendi etiketiyle düşer), menü etiketi de sayfa ağacına dokunmaz.
    expect(depo.gecersizKil(ikiDil((d) => [etiket.liste(K, d, 'kategori')]))).toBe(1)
    expect((await yukleyici.menuKategoriAgaciYukle())[0]?.ad_tr).toBe('Fanlar')
    expect((await yukleyici.kategoriAgaciYukle())[0]?.ad_tr).toBe('Havalandırma Fanları')

    expect(depo.gecersizKil(MENU_ETIKETLERI)).toBe(1)
    expect((await yukleyici.menuKategoriAgaciYukle())[0]?.ad_tr).toBe('Havalandırma Fanları')
  })

  it('menü ağacı, gerçek olay (ALT-313 P3): kategori adı UPDATE olayı menünün girdisini düşürür; menüde okunmayan alan (açıklama) düşürmez', async () => {
    expect((await yukleyici.menuKategoriAgaciYukle())[0]?.ad_tr).toBe('Fanlar')
    const yeni = { ...KATEGORI, ad_tr: 'Havalandırma Fanları' }
    tablolar.katalog_kategori = [yeni]

    // Açıklama menüde okunmaz: olay `liste(menu)`yu çekmez, girdi (eski ad) sunulmaya devam eder.
    expect(depo.gecersizKil(olayEtiketleri(olay('UPDATE', 'katalog_kategori', { ...KATEGORI, aciklama_tr: 'Yeni açıklama' }, KATEGORI)))).toBe(0)
    expect((await yukleyici.menuKategoriAgaciYukle())[0]?.ad_tr).toBe('Fanlar')

    expect(depo.gecersizKil(olayEtiketleri(olay('UPDATE', 'katalog_kategori', yeni, KATEGORI)))).toBe(1)
    expect((await yukleyici.menuKategoriAgaciYukle())[0]?.ad_tr).toBe('Havalandırma Fanları')
  })

  it('çocuk satır: model görseli olayı yalnız o modelin galerisini düşürür, başka modelinkini değil', async () => {
    const baskaModel = uuid(30)
    tablolar.katalog_model_gorsel = [GORSEL, { ...GORSEL, id: uuid(31), model_id: baskaModel, sira: 1 }]
    expect(await yukleyici.modelGorselleriYukle(uuid(5))).toHaveLength(1)
    expect(await yukleyici.modelGorselleriYukle(baskaModel)).toHaveLength(1)

    const yeni = { ...GORSEL, id: uuid(32), sira: 2 }
    tablolar.katalog_model_gorsel = [GORSEL, yeni, { ...GORSEL, id: uuid(31), model_id: baskaModel, sira: 1 }]
    const cekilen = olayEtiketleri(olay('INSERT', 'katalog_model_gorsel', yeni))
    expect(cekilen).toContain(etiket.gorsel(K, 'tr', uuid(5)))
    depo.gecersizKil(cekilen)
    expect(await yukleyici.modelGorselleriYukle(uuid(5))).toHaveLength(2)
    const sorgu = sahte.cagrilar.length
    expect(await yukleyici.modelGorselleriYukle(baskaModel)).toHaveLength(1)
    expect(sahte.cagrilar).toHaveLength(sorgu)
  })

  it('toplu galeri (ALT-460): 120 modelin galerisi 3 parça ve 3 okumayla gelir; bir modelin galeri olayı YALNIZ onun parçasını düşürür, öbür parçalar sunulmaya devam eder', async () => {
    const kimlikler = Array.from({ length: 120 }, (_, i) => uuid(100 + i))
    tablolar.katalog_model_gorsel = kimlikler.map((model_id, i) => ({ ...GORSEL, id: uuid(400 + i), model_id, sira: i }))
    const once = sahte.cagrilar.length
    const ilk = await yukleyici.modelGalerileriYukle(kimlikler)
    expect(ilk.size).toBe(120)
    expect(ilk.get(kimlikler[7] as string)).toHaveLength(1)
    expect(sahte.cagrilar.length - once).toBe(3)
    // Aynı küme ikinci çağrıda okuma atmaz.
    await yukleyici.modelGalerileriYukle(kimlikler)
    expect(sahte.cagrilar.length - once).toBe(3)

    // Parça başına etiket sayısı Next'in 128 sınırının altındadır (50 model × 2 dil + 2 geniş = 102).
    const hedef = kimlikler[3] as string
    const yeni = { ...GORSEL, id: uuid(999), model_id: hedef, sira: 5 }
    tablolar.katalog_model_gorsel = [...tablolar.katalog_model_gorsel, yeni]
    const cekilen = olayEtiketleri(olay('INSERT', 'katalog_model_gorsel', yeni))
    expect(cekilen).toContain(etiket.gorsel(K, 'tr', hedef))
    depo.gecersizKil(cekilen)
    const sorgu = sahte.cagrilar.length
    const son = await yukleyici.modelGalerileriYukle(kimlikler)
    expect(son.get(hedef)).toHaveLength(2)
    expect(sahte.cagrilar.length - sorgu).toBe(1)
  })

  it('çocuk satır: kademe olayı yalnız o modelin kademelerini düşürür, başka modelinkini değil (URN-195)', async () => {
    const baskaModel = uuid(33)
    const baskaKademe = { ...KADEME, id: uuid(34), model_id: baskaModel }
    tablolar.katalog_model_kademe = [KADEME, baskaKademe]
    expect(await yukleyici.modelKademeleriYukle(uuid(5))).toHaveLength(1)
    expect(await yukleyici.modelKademeleriYukle(baskaModel)).toHaveLength(1)

    const yeni = { ...KADEME, id: uuid(35), kademe_no: 2, etiket_tr: 'Orta', etiket_en: 'Medium' }
    tablolar.katalog_model_kademe = [KADEME, yeni, baskaKademe]
    // Olay gelmeden sayfa önbellekteki eski kademe listesini görür.
    expect(await yukleyici.modelKademeleriYukle(uuid(5))).toHaveLength(1)
    const cekilen = olayEtiketleri(olay('INSERT', 'katalog_model_kademe', yeni))
    expect(cekilen).toContain(etiket.kademe(K, 'tr', uuid(5)))
    expect(cekilen).toContain(etiket.kademe(K, 'en', uuid(5)))
    expect(depo.gecersizKil(cekilen)).toBe(1)
    expect((await yukleyici.modelKademeleriYukle(uuid(5))).map((k) => k.kademe_no)).toEqual([1, 2])
    const sorgu = sahte.cagrilar.length
    expect(await yukleyici.modelKademeleriYukle(baskaModel)).toHaveLength(1)
    expect(sahte.cagrilar).toHaveLength(sorgu)
  })

  it('çocuk satır (sil-yaz): SSS paketi kategorinin satırlarını silip yeniden yazınca yalnız o kategorinin SSS girdisi düşer (URN-195)', async () => {
    const baskaKategori = uuid(36)
    const baskaSss = { ...SSS, id: uuid(37), kategori_id: baskaKategori }
    tablolar.katalog_kategori_sss = [SSS, baskaSss]
    expect(await yukleyici.kategoriSssYukle(uuid(1))).toHaveLength(1)
    expect(await yukleyici.kategoriSssYukle(baskaKategori)).toHaveLength(1)

    // M2: kategori başına SİL-YAZ, kimlikler her yüklemede yenilenir (eski satır DELETE, yeni satırlar INSERT olayıdır).
    const yeni1 = { ...SSS, id: uuid(38), sira: 1, soru_tr: 'Yeni soru' }
    const yeni2 = { ...SSS, id: uuid(39), sira: 2 }
    tablolar.katalog_kategori_sss = [yeni1, yeni2, baskaSss]
    expect(await yukleyici.kategoriSssYukle(uuid(1))).toHaveLength(1)
    const silme = olayEtiketleri(olay('DELETE', 'katalog_kategori_sss', SSS))
    expect(silme).toContain(etiket.sss(K, 'tr', uuid(1)))
    expect(silme).toContain(etiket.sss(K, 'en', uuid(1)))
    expect(depo.gecersizKil(silme)).toBe(1)
    expect((await yukleyici.kategoriSssYukle(uuid(1))).map((s) => s.id)).toEqual([uuid(38), uuid(39)])
    const sorgu = sahte.cagrilar.length
    expect(await yukleyici.kategoriSssYukle(baskaKategori)).toHaveLength(1)
    expect(sahte.cagrilar).toHaveLength(sorgu)
  })

  it('vitrin ayarı: garanti süresi değişince ve ayar yayından kalkınca yenilenir (URN-195)', async () => {
    expect(await yukleyici.vitrinAyariYukle()).toMatchObject({ garanti_yil: 2, stok_gosterimi: 'gizle' })
    const yeni = { ...AYAR, garanti_yil: 5 }
    tablolar.vitrin_ayari = [yeni]
    expect(await yukleyici.vitrinAyariYukle()).toMatchObject({ garanti_yil: 2 })
    expect(depo.gecersizKil(olayEtiketleri(olay('UPDATE', 'vitrin_ayari', yeni, AYAR)))).toBe(1)
    expect(await yukleyici.vitrinAyariYukle()).toMatchObject({ garanti_yil: 5 })

    const arsiv = { ...yeni, durum: 'arsiv' }
    tablolar.vitrin_ayari = [arsiv]
    expect(depo.gecersizKil(olayEtiketleri(olay('UPDATE', 'vitrin_ayari', arsiv, yeni)))).toBe(1)
    expect(await yukleyici.vitrinAyariYukle()).toBeNull()
  })

  it('yasal metin: yeni sürüm yayınlanınca olay yeni metni getirir; olay gelmeden önbellekteki eski sürüm sunulur (URN-197)', async () => {
    expect(await yukleyici.yasalMetniYukle('kvkk', BUGUN)).toMatchObject({ surum: '1.0', govde_tr: 'Gövde', govde_en: 'Body' })
    const yeni = { ...YASAL, id: uuid(60), surum: '2.0', yururluk: '2026-12-01', govde_tr: 'Yeni gövde', govde_en: 'New body' }
    tablolar.icerik_yasal = [YASAL, yeni]

    expect((await yukleyici.yasalMetniYukle('kvkk', BUGUN))?.surum).toBe('1.0')
    expect(depo.gecersizKil(olayEtiketleri(olay('INSERT', 'icerik_yasal', yeni)))).toBe(1)
    expect(await yukleyici.yasalMetniYukle('kvkk', BUGUN)).toMatchObject({ id: uuid(60), surum: '2.0', govde_tr: 'Yeni gövde', govde_en: 'New body' })
  })

  it('yasal metin, TARİH: gelecek tarihli sürümün olayı onu erken göstermez; yürürlük günü olay GELMEDEN yeni gün anahtarıyla görünür (tarih bayatlığı yok)', async () => {
    const yarin = { ...YASAL, id: uuid(61), surum: '2.0', yururluk: '2026-12-15', govde_tr: 'Yarının gövdesi' }
    tablolar.icerik_yasal = [YASAL, yarin]
    expect((await yukleyici.yasalMetniYukle('kvkk', '2026-12-14'))?.surum).toBe('1.0')

    // Yeni sürümün INSERT olayı girdiyi düşürür ama yeniden okuma yine 1.0 verir: sürüm henüz yürürlükte değil.
    expect(depo.gecersizKil(olayEtiketleri(olay('INSERT', 'icerik_yasal', yarin)))).toBe(1)
    expect((await yukleyici.yasalMetniYukle('kvkk', '2026-12-14'))?.surum).toBe('1.0')

    // Gün dönünce hiçbir olay yoktur; anahtar günü taşıdığı için dünkü girdi yeni günün okumasına hizmet etmez.
    const sorgu = sahte.cagrilar.length
    expect(await yukleyici.yasalMetniYukle('kvkk', '2026-12-15')).toMatchObject({ surum: '2.0', govde_tr: 'Yarının gövdesi' })
    expect(sahte.cagrilar).toHaveLength(sorgu + 1)
    // Aynı gün ikinci okuma önbellekten gelir.
    expect((await yukleyici.yasalMetniYukle('kvkk', '2026-12-15'))?.surum).toBe('2.0')
    expect(sahte.cagrilar).toHaveLength(sorgu + 1)
    // Dün hâlâ dünün cevabını verir (girdi günlüdür, bugünün sonucu dünün girdisini ezmez).
    expect((await yukleyici.yasalMetniYukle('kvkk', '2026-12-14'))?.surum).toBe('1.0')
    expect(sahte.cagrilar).toHaveLength(sorgu + 1)
  })

  it('yasal metin, varsayılan gün: bugün verilmezse İstanbul takvim günü anahtara girer; gece yarısı (UTC 21:00) anahtar değişir', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-14T20:59:59Z'))
    await yukleyici.yasalMetniYukle('kvkk')
    vi.setSystemTime(new Date('2026-12-14T21:00:00Z'))
    await yukleyici.yasalMetniYukle('kvkk')
    expect(depo.yazimlar).toHaveLength(2)
    expect(depo.yazimlar[0]?.ham).toContain('2026-12-14')
    expect(depo.yazimlar[1]?.ham).toContain('2026-12-15')
  })

  it('yasal metin, bulunamadı: null önbelleklenir (boş metin değil); yürürlükteki sürümün INSERT olayı onu düşürür ve metin görünür', async () => {
    tablolar.icerik_yasal = []
    expect(await yukleyici.yasalMetniYukle('kvkk', BUGUN)).toBeNull()
    tablolar.icerik_yasal = [YASAL]
    expect(await yukleyici.yasalMetniYukle('kvkk', BUGUN)).toBeNull()
    expect(depo.gecersizKil(olayEtiketleri(olay('INSERT', 'icerik_yasal', YASAL)))).toBe(1)
    expect(await yukleyici.yasalMetniYukle('kvkk', BUGUN)).toMatchObject({ id: uuid(15), surum: '1.0' })

    // Yalnız gelecek tarihli sürüm: bulunamadı, olaydan sonra da (tarih gelmedikçe).
    tablolar.icerik_yasal = [{ ...YASAL, id: uuid(62), yururluk: '2027-01-01' }]
    depo.gecersizKil(olayEtiketleri(olay('UPDATE', 'icerik_yasal', YASAL)))
    expect(await yukleyici.yasalMetniYukle('kvkk', BUGUN)).toBeNull()
  })

  it('yasal metin, yürürlük tarihi: tarihsiz (null) sürüm görünmez; yürürlük tarihi yazılınca UPDATE olayı onu görünür yapar (OPS kararı c)', async () => {
    const tarihsiz = { ...YASAL, yururluk: null }
    tablolar.icerik_yasal = [tarihsiz]
    expect(await yukleyici.yasalMetniYukle('kvkk', BUGUN)).toBeNull()
    expect(await yukleyici.yasalMetinleriYukle(BUGUN)).toEqual([])

    tablolar.icerik_yasal = [YASAL]
    // Olay gelmeden önbellekteki "bulunamadı" sunulur; olay iki girdiyi (metin ve liste) de düşürür.
    expect(await yukleyici.yasalMetniYukle('kvkk', BUGUN)).toBeNull()
    expect(depo.gecersizKil(olayEtiketleri(olay('UPDATE', 'icerik_yasal', YASAL, tarihsiz)))).toBe(2)
    expect(await yukleyici.yasalMetniYukle('kvkk', BUGUN)).toMatchObject({ id: uuid(15), yururluk: '2026-01-01' })
    expect((await yukleyici.yasalMetinleriYukle(BUGUN)).map((m) => m.kod)).toEqual(['kvkk'])
  })

  it('yasal metin, yayından kaldırma: en yeni sürüm arşive alınınca bir önceki yürürlüklü sürüm görünür', async () => {
    const yeni = { ...YASAL, id: uuid(63), surum: '2.0', yururluk: '2026-12-01' }
    tablolar.icerik_yasal = [YASAL, yeni]
    expect((await yukleyici.yasalMetniYukle('kvkk', BUGUN))?.surum).toBe('2.0')
    const arsiv = { ...yeni, durum: 'arsiv' }
    tablolar.icerik_yasal = [YASAL, arsiv]
    expect(depo.gecersizKil(olayEtiketleri(olay('UPDATE', 'icerik_yasal', arsiv, yeni)))).toBe(1)
    expect((await yukleyici.yasalMetniYukle('kvkk', BUGUN))?.surum).toBe('1.0')
  })

  it('yasal liste: yeni kod eklenince liste yenilenir; yürürlüğü gelmemiş kod listede görünmez; başka kodun girdisi bu kodun olayından etkilenmez (geniş etiket)', async () => {
    expect((await yukleyici.yasalMetinleriYukle(BUGUN)).map((m) => m.kod)).toEqual(['kvkk'])
    const yeni = { ...YASAL, id: uuid(64), kod: 'cerez', baslik_tr: 'Çerez Politikası', baslik_en: 'Cookie Policy' }
    const gelecek = { ...YASAL, id: uuid(65), kod: 'iade', yururluk: '2027-01-01' }
    tablolar.icerik_yasal = [YASAL, yeni, gelecek]
    expect((await yukleyici.yasalMetinleriYukle(BUGUN)).map((m) => m.kod)).toEqual(['kvkk'])
    depo.gecersizKil(olayEtiketleri(olay('INSERT', 'icerik_yasal', yeni)))
    expect((await yukleyici.yasalMetinleriYukle(BUGUN)).map((m) => m.kod)).toEqual(['cerez', 'kvkk'])
  })

  it('özellik sözlüğü: üç tablodan birindeki değişim sözlüğü yeniler', async () => {
    expect((await yukleyici.ozellikSozlugunuYukle()).ozellikler).toHaveLength(1)
    const yeni = { ...OZELLIK, id: uuid(40), anahtar: 'guc_w', etiket_tr: 'Güç', etiket_en: 'Power', sira: 2 }
    tablolar.katalog_ozellik = [OZELLIK, yeni]
    depo.gecersizKil(olayEtiketleri(olay('INSERT', 'katalog_ozellik', yeni)))
    expect((await yukleyici.ozellikSozlugunuYukle()).ozellikler).toHaveLength(2)
  })

  it('dil ayrımı: Türkçe etiketin düşmesi İngilizce girdiyi düşürmez', async () => {
    await yukleyici.kategoriYukle('fanlar', 'tr')
    await yukleyici.kategoriYukle('fans', 'en')
    expect(depo.yazimlar).toHaveLength(2)
    expect(depo.gecersizKil([etiket.sayfa(K, 'tr', '/tr/urunler/fanlar')])).toBe(1)
    const sorgu = sahte.cagrilar.length
    await yukleyici.kategoriYukle('fans', 'en')
    expect(sahte.cagrilar).toHaveLength(sorgu)
    await yukleyici.kategoriYukle('fanlar', 'tr')
    expect(sahte.cagrilar).toHaveLength(sorgu + 1)
  })

  it('kiracı ayrımı: başka kiracının olayı bu kiracının girdisini düşürmez', async () => {
    await yukleyici.kategoriYukle('fanlar', 'tr')
    await yukleyici.markaListesiYukle()
    const baskasi = olayEtiketleri(olay('UPDATE', 'katalog_kategori', { ...KATEGORI, tenant_id: BASKA_KIRACI }))
    expect(baskasi.every((e) => etiketCoz(e)?.kiraciId === BASKA_KIRACI)).toBe(true)
    expect(depo.gecersizKil(baskasi)).toBe(0)
  })

  it('başka sayfanın olayı bu sayfanın girdisini düşürmez (sayfa etiketi satırın kendi adresidir)', async () => {
    await yukleyici.kategoriYukle('fanlar', 'tr')
    const baskaKategori = { ...KATEGORI, id: uuid(50), kod: 'iklimlendirme', slug_tr: 'iklimlendirme', slug_en: 'hvac' }
    // Kategori olayı `liste kategori` etiketini de çeker; tek kayıt okuması onu taşımaz.
    expect(depo.gecersizKil(olayEtiketleri(olay('UPDATE', 'katalog_kategori', baskaKategori)))).toBe(0)
  })
})

describe('E. hata yolları ve önbelleğe GİRMEYENLER', () => {
  it('veritabanı hatası önbelleğe yazılmaz: hata yükselir, düzelince sağlam sonuç okunur ve yazılır', async () => {
    sahte = sahteVeritabani({ tablolar, hatalar: { katalog_kategori: { message: 'koptu', code: '08006' } } })
    await expect(yukleyici.kategoriAgaciYukle()).rejects.toMatchObject({ name: 'KatalogOkumaHatasi', tablo: 'katalog_kategori', kod: '08006' })
    await expect(yukleyici.kategoriYukle('fanlar', 'tr')).rejects.toMatchObject({ name: 'KatalogOkumaHatasi' })
    expect(depo.yazimlar).toHaveLength(0)

    veritabaniKur()
    expect(await yukleyici.kategoriAgaciYukle()).toHaveLength(1)
    expect(depo.yazimlar).toHaveLength(1)
  })

  it('okuma istemcisi kurulamazsa (ortam eksik) hata yükselir ve bir şey yazılmaz', async () => {
    okumaIstemcisi.mockImplementation(() => {
      throw new Error('Supabase ortam değişkeni eksik: NEXT_PUBLIC_SUPABASE_URL')
    })
    await expect(yukleyici.markaListesiYukle()).rejects.toThrow('NEXT_PUBLIC_SUPABASE_URL')
    expect(depo.yazimlar).toHaveLength(0)
  })

  it('kural dışı slug önbellek girdisi açmaz: önbelleksiz okunur (null), her çağrıda sorgu atılır', async () => {
    expect(await yukleyici.kategoriYukle('Büyük Harf', 'tr')).toBeNull()
    expect(await yukleyici.kategoriYukle('Büyük Harf', 'tr')).toBeNull()
    expect(await yukleyici.aileYukle('../etc/passwd', 'en')).toBeNull()
    expect(depo.yazimlar).toHaveLength(0)
    expect(depo.okumaSayisi()).toBe(0)
    expect(sahte.cagrilar).toHaveLength(3)
  })

  it.each<[string, () => Promise<unknown>, (deger: unknown) => void]>([
    ['katalog_model_kademe', () => yukleyici.modelKademeleriYukle(uuid(5)), (deger) => expect(deger).toHaveLength(1)],
    ['katalog_kategori_sss', () => yukleyici.kategoriSssYukle(uuid(1)), (deger) => expect(deger).toHaveLength(1)],
    ['vitrin_ayari', () => yukleyici.vitrinAyariYukle(), (deger) => expect(deger).toMatchObject({ garanti_yil: 2 })],
    ['icerik_yasal', () => yukleyici.yasalMetniYukle('kvkk', BUGUN), (deger) => expect(deger).toMatchObject({ kod: 'kvkk', surum: '1.0' })],
    ['icerik_yasal', () => yukleyici.yasalMetinleriYukle(BUGUN), (deger) => expect(deger).toHaveLength(1)],
  ])('%s okunamazsa hata yükselir ve önbelleğe yazılmaz; düzelince sağlam sonuç okunur ve yazılır (URN-195, URN-197)', async (tablo, cagir, sagliklimi) => {
    sahte = sahteVeritabani({ tablolar, hatalar: { [tablo]: { message: 'koptu', code: '08006' } } })
    await expect(cagir()).rejects.toMatchObject({ name: 'KatalogOkumaHatasi', tablo, kod: '08006' })
    expect(depo.yazimlar).toHaveLength(0)

    veritabaniKur()
    sagliklimi(await cagir())
    expect(depo.yazimlar).toHaveLength(1)
  })

  it('kural dışı ya da boş kimlik önbellek girdisi açmaz: kademe ve SSS okuması önbelleksiz yapılır (URN-195)', async () => {
    // Kimlik ':' içeremez (etiket ayrıştırması belirsizleşir) ve boş olamaz: etiket üretilemez, okuma önbelleksiz kalır.
    expect(await yukleyici.modelKademeleriYukle('a:b')).toEqual([])
    expect(await yukleyici.kategoriSssYukle('a:b')).toEqual([])
    expect(depo.yazimlar).toHaveLength(0)
    expect(depo.okumaSayisi()).toBe(0)
    expect(sahte.cagrilar).toHaveLength(2)

    // Boş kimlik sorguyu hiç atmaz (servis kapısı) ve girdi açmaz.
    expect(await yukleyici.modelKademeleriYukle('')).toEqual([])
    expect(await yukleyici.kategoriSssYukle('')).toEqual([])
    expect(depo.yazimlar).toHaveLength(0)
    expect(sahte.cagrilar).toHaveLength(2)
  })

  it('yasal metin: kural dışı kod ya da tarih önbellek girdisi açmaz; kod null (sorgusuz), tarih RangeError verir (URN-197)', async () => {
    // Kod CHECK kalıbına uymuyorsa veritabanında olamaz: sınırsız önbellek girdisi açılamasın diye önbelleksiz okunur, servis sorgu da atmaz.
    expect(await yukleyici.yasalMetniYukle('KVKK', BUGUN)).toBeNull()
    expect(await yukleyici.yasalMetniYukle('../etc/passwd', BUGUN)).toBeNull()
    expect(await yukleyici.yasalMetniYukle('', BUGUN)).toBeNull()
    expect(depo.yazimlar).toHaveLength(0)
    expect(depo.okumaSayisi()).toBe(0)
    expect(sahte.cagrilar).toHaveLength(0)

    // Bozuk gün anahtar kurmaz (her uydurma tarih ayrı girdi açardı) ve sessizce yanlış sürüm seçmez.
    await expect(yukleyici.yasalMetniYukle('kvkk', '14.12.2026')).rejects.toThrow(RangeError)
    await expect(yukleyici.yasalMetinleriYukle('2026-13-45')).rejects.toThrow(RangeError)
    expect(depo.yazimlar).toHaveLength(0)
    expect(depo.okumaSayisi()).toBe(0)
    expect(sahte.cagrilar).toHaveLength(0)
  })

  it('kanonik olmayan model adresi sorgu atmaz ve girdi açmaz', async () => {
    expect(await yukleyici.modelAdresiyleYukle('m1-tr', 'tr')).toBeNull()
    expect(depo.yazimlar).toHaveLength(0)
    expect(sahte.cagrilar).toHaveLength(0)
  })

  it('FİYAT önbelleğe girmez: her istekte RPC atılır, depoya ne yazılır ne sorulur (oturuma bağlı sonuç paylaşılmaz)', async () => {
    veritabaniKur({ vitrin_fiyat: () => ({ data: [{ model_id: uuid(5), net: 1000, brut: 1200, para_birimi: 'TRY' }], error: null }) })
    const ilk = await yukleyici.modelFiyatiYukle(uuid(5))
    const ikinci = await yukleyici.modelFiyatiYukle(uuid(5))
    const toplu = await yukleyici.vitrinFiyatlariYukle([uuid(5)])
    expect(ilk).toEqual({ durum: 'fiyat', net: 1000, brut: 1200, para: 'TRY' })
    expect(ikinci).toEqual(ilk)
    expect(toplu.get(uuid(5))).toEqual(ilk)
    // `React.cache` vitest'te sürmez (her çağrı yeniden çalışır): üç çağrı, üç RPC. Kalıcı önbellek olsaydı biri yeterdi.
    expect(sahte.rpcCagrilari).toHaveLength(3)
    expect(depo.yazimlar).toHaveLength(0)
    expect(depo.okumaSayisi()).toBe(0)
  })

  it('fiyat çerezli sunucu istemcisiyle, katalog çerezsiz okuma istemcisiyle okunur: çerezli istemci önbelleğe sızmaz', async () => {
    veritabaniKur({ vitrin_fiyat: () => ({ data: [], error: null }) })
    await Promise.all(YUKLEYICILER.map((y) => y.cagir()))
    expect(sunucuIstemcisi).not.toHaveBeenCalled()
    expect(okumaIstemcisi).toHaveBeenCalled()
    expect(depo.yazimlar).toHaveLength(YUKLEYICILER.length)

    await yukleyici.modelFiyatiYukle(uuid(5))
    expect(sunucuIstemcisi).toHaveBeenCalledTimes(1)
    expect(depo.yazimlar).toHaveLength(YUKLEYICILER.length)
  })
})
