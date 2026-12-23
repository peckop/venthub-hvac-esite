import type { GrupIcerigi } from './grup'
import { bulucuPaketi, type GrupBulucuPaketi } from './grup-bulucu'
import type { GrupBulucuVerisi } from './grup-bulucu-veri'

/**
 * Ürünler kökü "Ürün bulucu" (URN-314, UK-9..11, 18, 21; prototip `Urunler.dc.html:20-23`, `katalog.js` `bulucu.kurIs` 505-545): grup sayfasındaki
 * bulucunun (URN-258) AYNI kuralı, bütün grupların türleri ve modelleriyle. Yeni kural yazılmadı: gruplar tek birleşik "grup"ta toplanır ve
 * `bulucuPaketi`/`bulucuHesapla` aynen çalışır (prototipte de `kurIs` kökte `turlerG`'ye tüm grupların türlerini verir). SAF: okuma yok.
 *
 * Birleşik grubun adı/kodu yoktur (bulucu başlığı kök için `ds.bul-is-b`); her türün hangi gruba bağlı olduğu `turGrup` ile taşınır
 * (bulucuda işin grubu, sonuç bölümlerinde grup adı). Veri olmayan (modeli ya da koşulu olmayan) tür bulucuya girmez, uydurma yoktur.
 */

export interface KokBulucuGrubu {
  id: string
  ad: string
}

export interface KokBulucuPaketi {
  paket: GrupBulucuPaketi
  /** Tür kimliği → bağlı olduğu grup. */
  turGrup: Record<string, KokBulucuGrubu>
  /** Gruplar, kökteki sırayla (bulucuda işin grup başlığı). */
  gruplar: KokBulucuGrubu[]
}

/** Gruplardan tek birleşik grup: türler ve modeller art arda, sayımlar toplanır; süzgeç ve koşul kodu için gereken her alan korunur. */
export function birlesikGrup(gruplar: readonly GrupIcerigi[]): GrupIcerigi {
  const ilk = gruplar[0]
  const turler = gruplar.flatMap((g) => g.turler)
  const turAdlari = Object.fromEntries(gruplar.flatMap((g) => Object.entries(g.turAdlari)))
  return {
    id: 'kok',
    kod: 'kok',
    ad: '',
    tanim: null,
    turSayisi: turler.length,
    modelSayisi: gruplar.reduce((t, g) => t + g.modelSayisi, 0),
    turler,
    ilgili: [],
    modeller: gruplar.flatMap((g) => g.modeller),
    sutunlar: ilk?.sutunlar ?? [],
    turAdlari,
    sss: [],
  }
}

/**
 * Kök bulucu paketi; veri yoksa ya da bulucu eşiği (≥2 iş, ≥2 tür) aşılmıyorsa `null` (bölüm çizilmez, yalnız grup kartları kalır).
 * `adres`: süzülemeyen işin hedef adresi (sunucuda rota tablosundan).
 */
export function kokBulucuPaketi(
  gruplar: readonly GrupIcerigi[],
  veri: GrupBulucuVerisi | null,
  dil: 'tr' | 'en',
  adres: (tur: 'kategori' | 'uygulama' | 'aile', kimlik: string) => string | null,
): KokBulucuPaketi | null {
  const dolu = gruplar.filter((g) => g.modelSayisi > 0 && g.turler.length > 0)
  if (dolu.length === 0) return null
  const paket = bulucuPaketi(birlesikGrup(dolu), veri, dil, adres)
  if (paket === null) return null
  const turGrup: Record<string, KokBulucuGrubu> = {}
  for (const g of dolu) for (const t of g.turler) turGrup[t.id] = { id: g.id, ad: g.ad }
  return { paket, turGrup, gruplar: dolu.map((g) => ({ id: g.id, ad: g.ad })) }
}
