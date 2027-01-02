import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@db/database.types'
import type { Dil } from '@/lib/dil'
import { modelAdresiniAyir } from '@/lib/katalog/model-adresi'
import { tumAileAgirlari, tumAileler, turSirasiylaDiz } from './aile'
import { paylasimAcikMi, surecArasiOku } from './derleme-paylasim'
import { KatalogOkumaHatasi } from './hata'
import { tumKategoriler } from './kategori'
import { markaSerileri } from './marka'
import { tumModelSiralari, tumModellerOzet, tumModellerTam, topluAileModelleri } from './model'
import {
  MODEL_OZET_KOLONLARI,
  type KatalogAile,
  type KatalogAileAgir,
  type KatalogAileTam,
  type KatalogKategori,
  type KatalogMarkaSerisi,
  type KatalogModel,
  type KatalogModelOzet,
  type KatalogUstAile,
} from './tipler'
import { tumUstAileler } from './ust-aile'

/**
 * DERLEME ANLIK GÖRÜNTÜSÜ (ALT-426, Dilim A): `next build` her sayfa için ayrı katalog sorgusu atıyordu (~794 istek: `katalog_aile` 315, `katalog_model` 192,
 * `katalog_kategori` 83, `katalog_ust_aile` 79; canlı veritabanı yükü). Derleme aşamasında (`derlemeAsamasiMi`) kategori, seri (aile), üst aile ve model
 * satırları TABLO BAŞINA SAYFALI TEK OKUMAYLA bir kez alınır (`birKezOku`) ve tek satır / küçük liste yükleyicileri bu bellekten cevaplanır: istek sayısı
 * sayfa ve model sayısıyla ARTMAZ, yalnız tablonun sayfa sayısı (500 satırlık sayfalar) ve derleme işçisi sayısı kadar olur (her işçi süreci kendi anlık görüntüsünü alır).
 *
 * AĞIR ALANLAR (ALT-460): seri anlık görüntüsü LİSTE kolonlarıyla kurulur (`olcu_cizimi` ve `seri_kaydi` yok); ikisi AYRI sayfalı okumadır (`tumAileAgirlari`, `id, olcu_cizimi, seri_kaydi`),
 * süreç başına bir kez okunur ve yalnız tek seri çıktılarına (`aileGetir`, `aileAgirGetir`) kimlikten birleşir.
 *
 * SÜREÇLER ARASI (ALT-460 madde 2): her tablo okuması ayrıca `surecArasiOku` (`derleme-paylasim.ts`) içinden geçer: derleme kimliği ve dizini varsa (`next build` ana süreci kurar) ilk okuyan
 * satırları `.next/cache/venthub-derleme/<kimlik>.<tablo>.json` dosyasına atomik yazar, diğer işçi süreçleri dosyadan okur; kimlik yoksa (çalışma anı, dev, test) doğrudan okuma. Anlık
 * görüntünün kurulumu (indeksler, kopya, sıra) bundan etkilenmez: dosyadan gelen satırlar PostgREST'in verdiği JSON'un aynısıdır, sayfa çıktısı aynı kalır.
 *
 * ALT-490 (b): `topluAileModelleri` ve `markaSerileri` bu anlık görüntülerden türer (seri listesi + özet satırları + `model-sira`); okuma ya da türetme düşerse bugünkü doğrudan okuma yolu.
 *
 * KAPSAM DIŞI (bilerek, Dilim A): sabit sayıda (sayfa sayısından bağımsız) okunan menü okumaları (`kategoriAgaci`, `kategoriModelSayilari`, `yayindakiSeriler`)
 * doğrudan sorgu olarak kalır: `kategoriModelSayilari` gömülü model kimliği sayar ve anlık görüntüde model tablosunun her işçide okunmasını zorunlu kılardı; menü ağı testleri
 * (`index.ag.test.ts`) bu sorguların biçimine bağlıdır. Dilim B adayı.
 *
 * ÇALIŞMA ANI DEĞİŞMEZ: bu modül yalnız yükleyicinin derleme kolundan çağrılır; çalışma anı yolu ve `katalogOnbellegi` sarmalı (anahtar: kiracı + dil + girdiler,
 * etiketler) aynen kalır, toplu okuma yalnız `oku` işlevinin içindedir. Her işlev, doğrudan servis işleviyle AYNI imzaya ve sonuç biçimine sahiptir
 * (`KatalogOkuyucu`, derleyici ve `derleme-okuma.test.ts` eşitliği ölçer).
 *
 * SIRA: anlık görüntü satırları ilgili sorgunun sırasının üst kümesiyle okunur (`sira, kod, id` / `sku, id` / `kademe, sira, kod, id`); süzülmüş alt dizi, sorgunun
 * kendi sırasını veritabanının harf sıralamasıyla birlikte korur (JS'te yeniden sıralama yok, yalnız sorgunun kendi `turSirasiylaDiz` adımı).
 *
 * KORUMA: anlık görüntü satırları paylaşılır, bu yüzden her çağrı DERİN KOPYA döndürür (`structuredClone`). Tüketici (sıralama, alan ekleme, `splice`) kendi kopyasını bozar,
 * haritayı bozmaz. Dondurma (`Object.freeze`) seçilmedi: tüketici `.sort()` gibi yerinde değiştiren çağrı yaparsa donmuş dizi derlemeyi TypeError ile düşürürdü (çalışma anında
 * aynı kod geçer); kopya maliyeti tek satır ya da küçük listeyle sınırlıdır (seri başına ~10 model özeti), anlık görüntünün kendisi tek sefer kurulur.
 *
 * BELLEK (ölçülmedi, tahmin): işçi başına ~1300 model özeti (`teknik` jsonb dahil), ~104 seri, ~33 kategori, ~17 üst aile; birkaç MB. Tam model satırları (`hiz_profili`, `isi_egrisi`:
 * ağır) YALNIZ `modelGetir`/`modelAdresiylaGetir` derlemede çağrılırsa ayrı ve tembel okunur; model sayfaları derlemede üretilmez (URN-248), yani bugün hiç okunmaz.
 *
 * HATA: okuma hatası yutulmaz ve yarım harita saklanmaz (reddedilen söz bellekten atılır, sonraki çağrı yeniden dener). Veri okuma sırasında değişirse işçi o derlemenin
 * sonuna dek anlık görüntüyü kullanır: derleme bir andır, çalışma anı tazelemesi (etiket + 24 saat emniyet) bayatlığı kapatır.
 */

/** `topluAileModelleri` çıktısı. */
export type ToplamAileModelleri = Awaited<ReturnType<typeof topluAileModelleri>>

/** Servis işlevlerinin derlemede de aynen sağlandığı sözleşme (yükleyici yolu seçer, imza değişmez). */
export interface KatalogOkuyucu {
  aileGetir(supabase: SupabaseClient<Database>, slug: string, dil: Dil): Promise<KatalogAileTam | null>
  aileAgirGetir(supabase: SupabaseClient<Database>, aileId: string): Promise<KatalogAileAgir | null>
  kategoriGetir(supabase: SupabaseClient<Database>, slug: string, dil: Dil): Promise<KatalogKategori | null>
  kategoriSerileri(supabase: SupabaseClient<Database>, kategoriId: string): Promise<KatalogAile[]>
  ustAileGetir(supabase: SupabaseClient<Database>, slug: string, dil: Dil): Promise<KatalogUstAile | null>
  ustAileKimlikleGetir(supabase: SupabaseClient<Database>, ustAileId: string): Promise<KatalogUstAile | null>
  ustAileSerileri(supabase: SupabaseClient<Database>, ustAileId: string): Promise<KatalogAile[]>
  aileModelleri(supabase: SupabaseClient<Database>, aileId: string): Promise<KatalogModelOzet[]>
  yayindakiSkular(supabase: SupabaseClient<Database>, skular: readonly string[]): Promise<string[]>
  /** Seri grubunun modelleri ve model sıraları (`topluAileModelleri`; ALT-490 b: derlemede anlık görüntüden türer). */
  topluAileModelleri(supabase: SupabaseClient<Database>, aileIdleri: readonly string[]): Promise<ToplamAileModelleri>
  /** Markaya göre seri listesi (`markaSerileri`; ALT-490 b: derlemede anlık görüntüden türer). */
  markaSerileri(supabase: SupabaseClient<Database>): Promise<KatalogMarkaSerisi[]>
  modelGetir(supabase: SupabaseClient<Database>, sku: string): Promise<KatalogModel | null>
  modelAdresiylaGetir(supabase: SupabaseClient<Database>, parca: string, dil: Dil): Promise<KatalogModel | null>
}

/** Bir okumayı süreç başına BİR KEZ yapar; sonuç sözü paylaşılır, hata atılınca sıfırlanır (yarım harita ya da kalıcı hata saklanmaz). */
export function birKezOku<T>(oku: (supabase: SupabaseClient<Database>) => Promise<T>): { al: (supabase: SupabaseClient<Database>) => Promise<T>; sifirla: () => void } {
  let soz: Promise<T> | null = null
  return {
    al: (supabase) => {
      if (soz === null) {
        const yeni = oku(supabase)
        soz = yeni
        yeni.catch(() => {
          if (soz === yeni) soz = null
        })
      }
      return soz
    },
    sifirla: () => {
      soz = null
    },
  }
}

/** Tüketicinin değiştiremeyeceği kopya (bkz. dosya başı KORUMA). */
const kopya = <T>(deger: T): T => structuredClone(deger)

function grupla<T>(satirlar: readonly T[], anahtar: (satir: T) => string | null): Map<string, T[]> {
  const harita = new Map<string, T[]>()
  for (const satir of satirlar) {
    const a = anahtar(satir)
    if (a === null) continue
    const liste = harita.get(a)
    if (liste === undefined) harita.set(a, [satir])
    else liste.push(satir)
  }
  return harita
}

/** `maybeSingle` karşılığı: satır yok `null`, tek satır kendisi, birden çok satır PostgREST'in PGRST116 hatası (sorgu yolu ile aynı). */
function tekil<T>(tablo: string, adaylar: readonly T[] | undefined): T | null {
  if (adaylar === undefined || adaylar.length === 0) return null
  if (adaylar.length > 1) throw new KatalogOkumaHatasi(tablo, { message: 'JSON object requested, multiple (or no) rows returned', code: 'PGRST116' })
  return kopya(adaylar[0] as T)
}

function slugIndeksi<T extends { slug_tr: string | null; slug_en: string | null }>(satirlar: readonly T[]): Record<Dil, Map<string, T[]>> {
  return { tr: grupla(satirlar, (s) => s.slug_tr), en: grupla(satirlar, (s) => s.slug_en) }
}

type TurluAile = KatalogAile & { tur_sira: number }

/** Liste satırından `ustAileSerileri` sorgusunun kolonları: `tur_sira` düşer (o sorgu `AILE_LISTE_KOLONLARI` okur, sıra kolonu yok). */
function listeKolonlari(satir: TurluAile): KatalogAile {
  return disla(satir, 'tur_sira')
}

/** Satırdan adlı anahtarları düşürür (kullanılmayan rest değişkeni bırakmadan; ESLint `noInlineConfig`). */
function disla<T extends object, K extends keyof T>(satir: T, ...anahtarlar: K[]): Omit<T, K> {
  const ad = (k: string): boolean => anahtarlar.some((a) => String(a) === k)
  return Object.fromEntries(Object.entries(satir).filter(([k]) => !ad(k))) as Omit<T, K>
}

/**
 * Tek seri satırı (`aileGetir` sorgusunun kolonları = `AILE_KOLONLARI`): liste satırının hafif kolonları ve AYRI okunmuş ağır alanlar (`tur_sira` ve `kisa_ad_kayit` düşer:
 * tek seri sorgusu onları okumaz). Ağır satır yoksa (liste ile ağır okuma arasında yayına girmiş seri) iki alan da `null`: sorgu yolunda boş kolonla aynı görünür,
 * sayfa ölçü ve seri kaydı bölümlerini boş çizer.
 */
function tamAile(satir: TurluAile, agir: KatalogAileAgir | undefined): KatalogAileTam {
  return { ...disla(satir, 'tur_sira', 'kisa_ad_kayit'), olcu_cizimi: agir?.olcu_cizimi ?? null, seri_kaydi: agir?.seri_kaydi ?? null }
}

/** Tam model satırları, süreçler arası bir kez (hem tam anlık görüntü hem paylaşım açıkken özet bunu kullanır: tek paylaşım adı `model-tam`). */
const tamSatirlariOku = (supabase: SupabaseClient<Database>): Promise<KatalogModel[]> => surecArasiOku('model-tam', () => tumModellerTam(supabase))

/** Tam model satırından özet satırı: yalnız `MODEL_OZET_KOLONLARI` (özet okumasının `select`i ile aynı anahtarlar ve sıra). */
export function ozeteIndir(model: KatalogModel): KatalogModelOzet {
  return Object.fromEntries(MODEL_OZET_KOLONLARI.map((k) => [k, model[k]])) as unknown as KatalogModelOzet
}

export interface DerlemeKatalogu extends KatalogOkuyucu {
  /** Test için: anlık görüntüleri boşaltır (üretim kodu çağırmaz). */
  sifirla(): void
}

export function derlemeKataloguKur(): DerlemeKatalogu {
  const kategoriler = birKezOku(async (supabase) => {
    const satirlar = await surecArasiOku('kategori', () => tumKategoriler(supabase))
    return { slug: slugIndeksi(satirlar) }
  })
  const aileler = birKezOku(async (supabase) => {
    const satirlar = await surecArasiOku('aile', () => tumAileler(supabase))
    return {
      slug: slugIndeksi(satirlar),
      kategoriye: grupla(satirlar, (s) => s.kategori_id),
      ustAileye: grupla(satirlar, (s) => s.ust_aile_id),
      liste: satirlar,
    }
  })
  // AĞIR alanlar (ALT-460): liste anlık görüntüsü (`aileler`) `olcu_cizimi` ve `seri_kaydi` taşımaz; ikisi AYNI sayfalı okumayla, süreç başına BİR KEZ, kimlik anahtarlı gelir
  // ve yalnız tek seri çıktılarına (`aileGetir`, `aileAgirGetir`) birleşir. Liste çıktıları (`kategoriSerileri`, `ustAileSerileri`) ağır alan taşımaz.
  const agirAlanlar = birKezOku(async (supabase) => {
    const satirlar = await surecArasiOku('aile-agir', () => tumAileAgirlari(supabase))
    return new Map<string, KatalogAileAgir>(satirlar.map((s) => [s.id, { olcu_cizimi: s.olcu_cizimi, seri_kaydi: s.seri_kaydi }]))
  })
  const ustAileler = birKezOku(async (supabase) => {
    const satirlar = await surecArasiOku('ust-aile', () => tumUstAileler(supabase))
    return { slug: slugIndeksi(satirlar), kimlik: grupla(satirlar, (s) => s.id) }
  })
  const modeller = birKezOku(async (supabase) => {
    // ALT-490: özet kolonları tam satırın ÖN kümesidir (`MODEL_KOLONLARI = [...MODEL_OZET_KOLONLARI, ...]`, aynı süzgeç ve sıra): derlemede (paylaşım açık) tam satırlar
    // süreçler arası bir kez okunur ve özet bellekten türetilir (ayrı 1,5 MB'lık özet okuması düşer). Paylaşım kapalıyken eski özet okuması.
    const satirlar = paylasimAcikMi()
      ? (await tamSatirlariOku(supabase)).map(ozeteIndir)
      : await surecArasiOku('model-ozet', () => tumModellerOzet(supabase))
    return { aileye: grupla(satirlar, (s) => s.aile_id), sku: grupla(satirlar, (s) => s.sku) }
  })
  // ALT-490 b: model `sira` değerleri (tam model satırı `sira` taşımaz): `id, sira` çifti, küçük paylaşımlı okuma; geçerlilik kuralı `aileModelSiralari` ile aynı.
  const modelSiralari = birKezOku(async (supabase) => {
    const satirlar = await surecArasiOku('model-sira', () => tumModelSiralari(supabase))
    const harita = new Map<string, number>()
    for (const s of satirlar) {
      const sira: unknown = s.sira
      if (typeof sira === 'number' && Number.isInteger(sira) && sira >= 1) harita.set(s.id, sira)
    }
    return harita
  })
  const tamModeller = birKezOku(async (supabase) => {
    const satirlar = await tamSatirlariOku(supabase)
    return { sku: grupla(satirlar, (s) => s.sku) }
  })

  return {
    async kategoriGetir(supabase, slug, dil) {
      if (slug === '') return null
      const { slug: indeks } = await kategoriler.al(supabase)
      // Sayfasız başlık düğümleri (`baslik = true`) bulunmaz (sorgu yolundaki `.eq('baslik', false)`).
      return tekil('katalog_kategori', indeks[dil].get(slug)?.filter((k) => k.baslik === false))
    },
    async aileGetir(supabase, slug, dil) {
      if (slug === '') return null
      const { slug: indeks } = await aileler.al(supabase)
      const bulunan = tekil('katalog_aile', indeks[dil].get(slug))
      if (bulunan === null) return null
      const agir = (await agirAlanlar.al(supabase)).get(bulunan.id)
      return tamAile(bulunan, agir === undefined ? undefined : kopya(agir))
    },
    async aileAgirGetir(supabase, aileId) {
      if (aileId === '') return null
      const agir = (await agirAlanlar.al(supabase)).get(aileId)
      return agir === undefined ? null : kopya(agir)
    },
    async kategoriSerileri(supabase, kategoriId) {
      if (kategoriId === '') return []
      const { kategoriye } = await aileler.al(supabase)
      return kopya(turSirasiylaDiz(kategoriye.get(kategoriId) ?? []))
    },
    async ustAileSerileri(supabase, ustAileId) {
      if (ustAileId === '') return []
      const { ustAileye } = await aileler.al(supabase)
      return kopya((ustAileye.get(ustAileId) ?? []).map(listeKolonlari))
    },
    async ustAileGetir(supabase, slug, dil) {
      if (slug === '') return null
      const { slug: indeks } = await ustAileler.al(supabase)
      return tekil('katalog_ust_aile', indeks[dil].get(slug))
    },
    async ustAileKimlikleGetir(supabase, ustAileId) {
      if (ustAileId === '') return null
      const { kimlik } = await ustAileler.al(supabase)
      return tekil('katalog_ust_aile', kimlik.get(ustAileId))
    },
    async aileModelleri(supabase, aileId) {
      const { aileye } = await modeller.al(supabase)
      return kopya(aileye.get(aileId) ?? [])
    },
    async yayindakiSkular(supabase, skular) {
      if (skular.length === 0) return []
      const { sku } = await modeller.al(supabase)
      return [...new Set(skular)].filter((s) => sku.has(s))
    },
    async topluAileModelleri(supabase, aileIdleri) {
      // ALT-490 b: anlık görüntüden türetme; okuma ya da türetme hatasında BUGÜNKÜ doğrudan okuma yolu (aynı sözleşme).
      try {
        const { aileye } = await modeller.al(supabase)
        const siralar = await modelSiralari.al(supabase)
        const sonModeller = new Map<string, KatalogModelOzet[]>()
        const sonSiralar = new Map<string, Map<string, number>>()
        for (const aile of [...new Set(aileIdleri)].sort()) {
          const liste = aileye.get(aile)
          if (liste === undefined || liste.length === 0) continue
          sonModeller.set(aile, kopya(liste))
          for (const m of liste) {
            const sira = siralar.get(m.id)
            if (sira === undefined) continue
            const harita = sonSiralar.get(aile) ?? new Map<string, number>()
            harita.set(m.id, sira)
            sonSiralar.set(aile, harita)
          }
        }
        return { modeller: sonModeller, siralar: sonSiralar }
      } catch {
        return topluAileModelleri(supabase, aileIdleri)
      }
    },
    async markaSerileri(supabase) {
      try {
        const { liste } = await aileler.al(supabase)
        const { aileye } = await modeller.al(supabase)
        const gorulen = new Set<string>()
        const seriler: KatalogMarkaSerisi[] = []
        for (const aile of liste) {
          if (gorulen.has(aile.id)) continue
          gorulen.add(aile.id)
          const sayi = aileye.get(aile.id)?.length ?? 0
          if (sayi === 0) continue
          seriler.push({ ...aile, model_sayisi: sayi })
        }
        return kopya(seriler)
      } catch {
        return markaSerileri(supabase)
      }
    },
    async modelGetir(supabase, sku) {
      if (sku === '') return null
      return tekil('katalog_model', (await tamModeller.al(supabase)).sku.get(sku))
    },
    async modelAdresiylaGetir(supabase, parca, dil) {
      const ayrik = modelAdresiniAyir(parca)
      if (ayrik === null) return null
      const adaylar = (await tamModeller.al(supabase)).sku.get(ayrik.sku)?.filter((m) => (dil === 'tr' ? m.slug_tr : m.slug_en) === ayrik.slug)
      return tekil('katalog_model', adaylar)
    },
    sifirla() {
      kategoriler.sifirla()
      aileler.sifirla()
      agirAlanlar.sifirla()
      ustAileler.sifirla()
      modeller.sifirla()
      modelSiralari.sifirla()
      tamModeller.sifirla()
    },
  }
}

/** Süreç başına tek anlık görüntü kümesi: yükleyicinin derleme kolu bunu kullanır. */
export const derlemeKatalogu: DerlemeKatalogu = derlemeKataloguKur()
