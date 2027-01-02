import type { Dil } from '@/lib/dil'

/**
 * Panel › Sayfalar liste süzgeci (TSR-261). Rota tablosunu İÇE ALMAZ: istemci bileşeni bunu kullanır ve adres tablosunun tarayıcı paketine girmesi istenmez
 * (güvenlik okuması bulgusu); tablo yalnız sunucudaki `okuma.ts`'tedir.
 */

export interface SabitSayfa {
  /** Rota tablosu kimliği (liste anahtarı, arama alanı "kod"). */
  kod: string
  /** Panelin etkin dilindeki ad; sözlükte yoksa kod. */
  ad: string
  /** Etkin dilin adresi (`/tr/...`); o dilde sayfa çizilmiyorsa boş. */
  adres: string
}

/** Arama (SY-2): kod, ad ve adres içinde, büyük-küçük harf ve Türkçe i/İ ayrımı gözetmeden. */
export function sayfalariSuz(satirlar: readonly SabitSayfa[], sorgu: string, dil: Dil): readonly SabitSayfa[] {
  const yerel = dil === 'en' ? 'en' : 'tr'
  const q = sorgu.trim().toLocaleLowerCase(yerel)
  if (q === '') return satirlar
  return satirlar.filter((s) => `${s.kod} ${s.ad} ${s.adres}`.toLocaleLowerCase(yerel).includes(q))
}
