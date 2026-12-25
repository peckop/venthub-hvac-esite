import type { Dil } from '@/lib/dil'
import { ADRES_ONEKI } from '@/lib/panel/liste/adres'
import { type ListeDurumu, SAYFA_BOYUTU, type Sira } from '@/lib/panel/liste/tipler'

import type { BirimSatiri } from './tipler'

/**
 * Panel › Ölçü birimleri liste mantığı (URN-389). Saf: DOM, ağ ve React yok. Birimler BÜTÜN olarak gelir (`okuma.ts`); arama, sıralama ve sayfalama burada,
 * SUNUCUDA yapılır ve istemciye yalnız sayfa satırları (50) gider. Adres durumu (`lk-` parametreleri, `lib/panel/liste/adres.ts`) beyaz listeden geçer:
 * bilinmeyen sıralama sütunu sonucu etkilemez; bu listede süzgeç yoktur, adresteki süzgeç parametreleri yok sayılır.
 */

export const BIRIM_BOYUT = SAYFA_BOYUTU
export const SIRA_KOD = 'kod'
export const SIRA_AD = 'ad'
export const SIRA_TAM = 'tam'
export const SIRA_PASIF = 'pasif'
export const VARSAYILAN_SIRA: Sira = { id: SIRA_KOD, yon: 'artan' }
export const BIRIM_ARAMA_SINIRI = 100

const SIRALAR: readonly string[] = [SIRA_KOD, SIRA_AD, SIRA_TAM, SIRA_PASIF]

/** Sayfanın `searchParams`'ından sorguyu üretir: yalnız `lk-` parametreleri (ilk değer). Başka parametre istemciye taşınmaz. */
export function birimSorgusuUret(parametreler: Record<string, string | string[] | undefined> | undefined): string {
  const p = new URLSearchParams()
  for (const [anahtar, deger] of Object.entries(parametreler ?? {})) {
    const ilk = Array.isArray(deger) ? deger[0] : deger
    if (ilk !== undefined && anahtar.startsWith(ADRES_ONEKI)) p.set(anahtar, ilk)
  }
  return p.toString()
}

/** Dile göre ad (EN yoksa TR). Ad TR'de zorunludur; kod yalnız okunamayan veride düşer, burada uydurulmaz. */
export function gorunenBirimAdi(s: Pick<BirimSatiri, 'adTr' | 'adEn'>, dil: Dil): string {
  return dil === 'en' && s.adEn !== null ? s.adEn : s.adTr
}

/** Arama için büyük-küçük harf ve Türkçe İ/ı farkını eler (`İ`.toLocaleLowerCase('en-US') = i + birleşik nokta; nokta atılır, `ı` → `i`). */
export function aramaIcinSadelestir(metin: string): string {
  return metin.toLocaleLowerCase('en-US').replaceAll('\u0307', '').replaceAll('ı', 'i').replaceAll('\u00a0', ' ').trim()
}

/** Arama: kod ve TR/EN ad; sözcük sırası önemsiz, her sözcük geçmeli. */
function aramaEslesir(s: BirimSatiri, ara: string): boolean {
  if (ara === '') return true
  const metin = aramaIcinSadelestir([s.kod, s.adTr, s.adEn ?? ''].join('\n'))
  return ara.split(/\s+/).every((parca) => metin.includes(parca))
}

export interface BirimSayfasi {
  satirlar: readonly BirimSatiri[]
  /** Aramadan sonraki toplam satır. */
  toplam: number
  sayfa: number
  boyut: number
}

function karsilastir(a: BirimSatiri, b: BirimSatiri, sira: Sira, dil: Dil): number {
  const yon = sira.yon === 'azalan' ? -1 : 1
  const toplayici = new Intl.Collator(dil === 'en' ? 'en-GB' : 'tr-TR', { numeric: true, sensitivity: 'base' })
  const metin = (x: string, y: string): number => toplayici.compare(x, y)
  let fark = 0
  if (sira.id === SIRA_AD) fark = metin(gorunenBirimAdi(a, dil), gorunenBirimAdi(b, dil))
  else if (sira.id === SIRA_TAM) fark = Number(a.tamSayi) - Number(b.tamSayi)
  else if (sira.id === SIRA_PASIF) fark = Number(a.pasif) - Number(b.pasif)
  else fark = metin(a.kod, b.kod)
  if (fark !== 0) return fark * yon
  // Kararlı sayfalama için sabit ikinci anahtarlar (yön bunlara uygulanmaz): kod, ad, kimlik.
  return metin(a.kod, b.kod) || metin(gorunenBirimAdi(a, dil), gorunenBirimAdi(b, dil)) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
}

/** Adres durumunu (arama, sıra, sayfa) bütün birimlere uygular ve istenen sayfayı döndürür. Sayfa toplamı aşarsa son sayfa verilir. */
export function birimSayfasi(satirlar: readonly BirimSatiri[], durum: ListeDurumu, dil: Dil, boyut: number = BIRIM_BOYUT): BirimSayfasi {
  const ara = aramaIcinSadelestir(durum.arama.slice(0, BIRIM_ARAMA_SINIRI))
  const suzulen = satirlar.filter((s) => aramaEslesir(s, ara))
  const sira: Sira = durum.sira !== null && SIRALAR.includes(durum.sira.id) ? durum.sira : VARSAYILAN_SIRA
  const sirali = [...suzulen].sort((a, b) => karsilastir(a, b, sira, dil))
  const b = Math.max(1, boyut)
  const sonSayfa = Math.max(1, Math.ceil(sirali.length / b))
  const sayfa = Math.min(sonSayfa, Math.max(1, Math.trunc(durum.sayfa) || 1))
  return { satirlar: sirali.slice((sayfa - 1) * b, sayfa * b), toplam: sirali.length, sayfa, boyut: b }
}
