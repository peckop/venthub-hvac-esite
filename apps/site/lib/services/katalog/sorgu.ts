import type { Dil } from '@/lib/dil'
import { KatalogOkumaHatasi, type KatalogHataKaynagi } from './hata'

/**
 * Servislerin ortak sorgu yardımcıları (URN-188 D2).
 *
 * RLS zaten yalnız `durum = 'yayinda'` satırı gösterir; her sorgu bu süzgeci YİNE açıkça koyar (ek savunma:
 * politika bir gün gevşerse ya da servis yönetici oturumuyla çağrılırsa taslak vitrine sızmaz).
 */
export const YAYINDA = 'yayinda'

/** Kolon dizisini PostgREST select dizgisine çevirir; sonuç tipi birleşimin tam yazımıdır. */
type Birlestir<K extends readonly string[]> = K extends readonly [infer Ilk extends string, ...infer Kalan extends readonly string[]]
  ? Kalan extends readonly []
    ? Ilk
    : `${Ilk},${Birlestir<Kalan>}`
  : string

/**
 * `select('*')` kullanılmaz: M2 §11 anon için kolon düzeyi GRANT verdi, yıldız 42501 döner. Dizgi tam yazım tipiyle
 * döner (`'id,ad'`), böylece supabase-js sonuç tipini kolonlardan türetir ve `tipler.ts` türleriyle birebir uyuşur.
 */
export function secim<const K extends readonly string[]>(kolonlar: K): Birlestir<K> {
  return kolonlar.join(',') as Birlestir<K>
}

export function slugKolonu(dil: Dil): 'slug_tr' | 'slug_en' {
  return dil === 'tr' ? 'slug_tr' : 'slug_en'
}

interface Yanit<T> {
  data: T | null
  error: KatalogHataKaynagi | null
}

/** Hata varsa fırlatır; veri yoksa boş dizi (boş katalog hata değildir). */
export function listeSonucu<T>(tablo: string, yanit: Yanit<T[]>): T[] {
  if (yanit.error !== null) throw new KatalogOkumaHatasi(tablo, yanit.error)
  return yanit.data ?? []
}

/** Hata varsa fırlatır; satır yoksa null. */
export function tekilSonucu<T>(tablo: string, yanit: Yanit<T>): T | null {
  if (yanit.error !== null) throw new KatalogOkumaHatasi(tablo, yanit.error)
  return yanit.data
}
