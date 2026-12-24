import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@db/database.types'
import type { Dil } from '@/lib/dil'
import { modelAdresiniAyir } from '@/lib/katalog/model-adresi'
import { tumAileler, turSirasiylaDiz } from './aile'
import { KatalogOkumaHatasi } from './hata'
import { tumKategoriler } from './kategori'
import { tumModellerOzet, tumModellerTam } from './model'
import {
  AILE_KOLONLARI,
  type KatalogAile,
  type KatalogKategori,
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
 * KAPSAM DIŞI (bilerek, Dilim A): sabit sayıda (sayfa sayısından bağımsız) okunan menü / marka okumaları (`kategoriAgaci`, `kategoriModelSayilari`, `markaSerileri`, `yayindakiSeriler`)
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

/** Servis işlevlerinin derlemede de aynen sağlandığı sözleşme (yükleyici yolu seçer, imza değişmez). */
export interface KatalogOkuyucu {
  aileGetir(supabase: SupabaseClient<Database>, slug: string, dil: Dil): Promise<KatalogAile | null>
  kategoriGetir(supabase: SupabaseClient<Database>, slug: string, dil: Dil): Promise<KatalogKategori | null>
  kategoriSerileri(supabase: SupabaseClient<Database>, kategoriId: string): Promise<KatalogAile[]>
  ustAileGetir(supabase: SupabaseClient<Database>, slug: string, dil: Dil): Promise<KatalogUstAile | null>
  ustAileKimlikleGetir(supabase: SupabaseClient<Database>, ustAileId: string): Promise<KatalogUstAile | null>
  ustAileSerileri(supabase: SupabaseClient<Database>, ustAileId: string): Promise<KatalogAile[]>
  aileModelleri(supabase: SupabaseClient<Database>, aileId: string): Promise<KatalogModelOzet[]>
  yayindakiSkular(supabase: SupabaseClient<Database>, skular: readonly string[]): Promise<string[]>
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

/** Seri satırından `AILE_KOLONLARI` alanları (`tur_sira` düşer): tek seri ve üst aile serileri sorguları o kolonları okur. */
function aileKolonlari(satir: TurluAile): KatalogAile {
  return Object.fromEntries(AILE_KOLONLARI.map((kolon) => [kolon, satir[kolon]])) as KatalogAile
}

export interface DerlemeKatalogu extends KatalogOkuyucu {
  /** Test için: anlık görüntüleri boşaltır (üretim kodu çağırmaz). */
  sifirla(): void
}

export function derlemeKataloguKur(): DerlemeKatalogu {
  const kategoriler = birKezOku(async (supabase) => {
    const satirlar = await tumKategoriler(supabase)
    return { slug: slugIndeksi(satirlar) }
  })
  const aileler = birKezOku(async (supabase) => {
    const satirlar = await tumAileler(supabase)
    return {
      slug: slugIndeksi(satirlar),
      kategoriye: grupla(satirlar, (s) => s.kategori_id),
      ustAileye: grupla(satirlar, (s) => s.ust_aile_id),
    }
  })
  const ustAileler = birKezOku(async (supabase) => {
    const satirlar = await tumUstAileler(supabase)
    return { slug: slugIndeksi(satirlar), kimlik: grupla(satirlar, (s) => s.id) }
  })
  const modeller = birKezOku(async (supabase) => {
    const satirlar = await tumModellerOzet(supabase)
    return { aileye: grupla(satirlar, (s) => s.aile_id), sku: grupla(satirlar, (s) => s.sku) }
  })
  const tamModeller = birKezOku(async (supabase) => {
    const satirlar = await tumModellerTam(supabase)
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
      return bulunan === null ? null : aileKolonlari(bulunan as TurluAile)
    },
    async kategoriSerileri(supabase, kategoriId) {
      if (kategoriId === '') return []
      const { kategoriye } = await aileler.al(supabase)
      return kopya(turSirasiylaDiz(kategoriye.get(kategoriId) ?? []))
    },
    async ustAileSerileri(supabase, ustAileId) {
      if (ustAileId === '') return []
      const { ustAileye } = await aileler.al(supabase)
      return kopya((ustAileye.get(ustAileId) ?? []).map(aileKolonlari))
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
      ustAileler.sifirla()
      modeller.sifirla()
      tamModeller.sifirla()
    },
  }
}

/** Süreç başına tek anlık görüntü kümesi: yükleyicinin derleme kolu bunu kullanır. */
export const derlemeKatalogu: DerlemeKatalogu = derlemeKataloguKur()
