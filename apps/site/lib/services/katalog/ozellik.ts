import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database, Json } from '@db/database.types'
import type { Dil } from '@/lib/dil'
import { YAYINDA, listeOku, secim } from './sorgu'
import {
  OZELLIK_DEGER_KOLONLARI,
  OZELLIK_GRUP_KOLONLARI,
  OZELLIK_KOLONLARI,
  type KatalogOzellik,
  type KatalogOzellikDeger,
  type KatalogOzellikGrup,
} from './tipler'

/** Yayındaki özellik sözlüğü: gruplar, özellikler ve kapalı değerli özelliklerin değer listesi. */
export interface OzellikSozlugu {
  gruplar: KatalogOzellikGrup[]
  ozellikler: KatalogOzellik[]
  degerler: KatalogOzellikDeger[]
}

/**
 * Çizilecek tek özellik satırı. `deger` teknik özellikteki HAM değerdir (biçimleme `bicim` sözlüğü tanımlanana dek
 * çizen tarafın işidir; M2 yorumu: `bicim` tipi henüz tanımsız). `degerEtiketi` yalnız kapalı değerli özellikte doludur.
 */
export interface OzellikSatiri {
  anahtar: string
  etiket: string
  birim: string | null
  bicim: string | null
  deger: Json
  degerEtiketi: string | null
}

export interface OzellikGrubu {
  kod: string
  etiket: string
  ozellikler: OzellikSatiri[]
}

/** Sözlüğü üç tablodan paralel okur; hepsi yayındaki satırlarla, `sira` ve kod sırasıyla. */
export async function ozellikSozlugu(supabase: SupabaseClient<Database>): Promise<OzellikSozlugu> {
  // Her sorgu KENDİ başına yeniden denenir (üçü paralel; geçici hata veren yalnız kendini tekrarlar).
  const [gruplar, ozellikler, degerler] = await Promise.all([
    listeOku(
      'katalog_ozellik_grup',
      supabase.from('katalog_ozellik_grup').select(secim(OZELLIK_GRUP_KOLONLARI)).eq('durum', YAYINDA).order('sira').order('kod'),
    ),
    listeOku(
      'katalog_ozellik',
      supabase.from('katalog_ozellik').select(secim(OZELLIK_KOLONLARI)).eq('durum', YAYINDA).order('sira').order('anahtar'),
    ),
    listeOku(
      'katalog_ozellik_deger',
      supabase.from('katalog_ozellik_deger').select(secim(OZELLIK_DEGER_KOLONLARI)).eq('durum', YAYINDA).order('sira').order('kod'),
    ),
  ])
  return { gruplar, ozellikler, degerler }
}

/** Dile göre etiket; İngilizce etiket boşsa Türkçeye düşer (EN zorunluluğu yalnız yayındaki kategori, seri ve modelde vardır). */
function etiketSec(tr: string, en: string | null, dil: Dil): string {
  if (dil === 'en' && en !== null && en.trim() !== '') return en
  return tr
}

/** Birim kolonu (`katalog_ozellik.birim`) yalnız Türkçe yazılır; İngilizce sayfada karşılığı farklı olan birimler (KS-21: devir "d/dk" → "rpm"). */
const EN_BIRIM: Readonly<Record<string, string>> = { 'd/dk': 'rpm' }

function birimSec(birim: string | null, dil: Dil): string | null {
  if (dil !== 'en' || birim === null) return birim
  return EN_BIRIM[birim.trim()] ?? birim
}

function bosMu(deger: Json | undefined): boolean {
  if (deger === undefined || deger === null) return true
  if (typeof deger === 'string') return deger.trim() === ''
  if (Array.isArray(deger)) return deger.length === 0
  return false
}

/**
 * Modelin `teknik` özelliğini sözlükle gruplu satırlara çevirir (saf fonksiyon; sorgu atmaz).
 * Kurallar:
 *  - Yalnız sözlükte yayında olan özellik ve yayında olan grubu gösterilir; sözlükte olmayan anahtar düşer (ham
 *    anahtar vitrine çıkmaz).
 *  - Boş değer (null, boş metin, boş dizi) çizilmez; 0 ve false gerçek değerdir.
 *  - Hiç satırı kalmayan grup düşer. Gruplar `sira`, özellikler `sira` sonra anahtar ile dizilir.
 */
export function ozellikleriCoz(teknik: Json, sozluk: OzellikSozlugu, dil: Dil): OzellikGrubu[] {
  if (typeof teknik !== 'object' || teknik === null || Array.isArray(teknik)) return []

  const degerlerOzellige: Map<string, KatalogOzellikDeger[]> = new Map()
  for (const deger of sozluk.degerler) {
    const liste = degerlerOzellige.get(deger.ozellik_id) ?? []
    liste.push(deger)
    degerlerOzellige.set(deger.ozellik_id, liste)
  }

  const gruplar = [...sozluk.gruplar].sort((a, b) => a.sira - b.sira || a.kod.localeCompare(b.kod, 'en'))
  const ozellikler = [...sozluk.ozellikler].sort((a, b) => a.sira - b.sira || a.anahtar.localeCompare(b.anahtar, 'en'))

  const sonuc: OzellikGrubu[] = []
  for (const grup of gruplar) {
    const satirlar: OzellikSatiri[] = []
    for (const ozellik of ozellikler) {
      if (ozellik.grup !== grup.kod) continue
      const deger = teknik[ozellik.anahtar]
      if (deger === undefined || bosMu(deger)) continue
      const kapali = typeof deger === 'string' ? degerlerOzellige.get(ozellik.id)?.find((d) => d.kod === deger) : undefined
      satirlar.push({
        anahtar: ozellik.anahtar,
        etiket: etiketSec(ozellik.etiket_tr, ozellik.etiket_en, dil),
        birim: birimSec(ozellik.birim, dil),
        bicim: ozellik.bicim,
        deger,
        degerEtiketi: kapali === undefined ? null : etiketSec(kapali.etiket_tr, kapali.etiket_en, dil),
      })
    }
    if (satirlar.length > 0) sonuc.push({ kod: grup.kod, etiket: etiketSec(grup.etiket_tr, grup.etiket_en, dil), ozellikler: satirlar })
  }
  return sonuc
}

/** Sözlüğü okuyup modelin `teknik` özelliğini çözer. Sözlük okunamazsa hata yükselir (özellik tablosu sessizce boşalmaz). */
export async function modelOzellikleri(supabase: SupabaseClient<Database>, teknik: Json, dil: Dil): Promise<OzellikGrubu[]> {
  return ozellikleriCoz(teknik, await ozellikSozlugu(supabase), dil)
}
