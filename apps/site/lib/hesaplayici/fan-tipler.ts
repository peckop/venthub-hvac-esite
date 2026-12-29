/**
 * Hesapla aracı fan seçimi: veri sözleşmesi (TSR-311, şartname HS2-105…HS2-107).
 * Ürün katmanı bu tiplere kurar; seçim işlevleri (`fan-secim.ts`) veriyi PARAMETRE olarak alır, modül içinde veri tutmaz
 * (1.238 modelin listesi ~514 KB; tarayıcıya gitmez, sunucuda önbellekli okunur, istemciye küçük uç verisi iner).
 * Saf tip modülü: çalışma zamanı kodu yok, sözlüğe, rotaya, ağa ulaşmaz.
 */
import type { EgriNokta } from '@/components/ds/data/fanEgrisi'

/** Fanın montaj biçimi (çizim `veri-uret.py` TIP_SERI/TIP_DAL): kanalın ucuna/içine, duvara ya da çatıya. Bilinmiyorsa `null` (öne alınmaz). */
export type FanTipi = 'kanal' | 'duvar' | 'cati'

/** Hattın çıkışı: kanalla dışarı ya da duvardan dışarı (HS2-73). */
export type FanCikis = 'kanal' | 'duvar'

/** HS2-105: fan modeli (alan adları çizim verisiyle aynı, kısa). */
export interface FanAday {
  /** SKU */
  s: string
  /** Model adı */
  a: string
  /** Seri kimliği (`kullanim` anahtarı) */
  f: string
  /** Ürün grubu (dal) kimliği: `duct-fans`, `roof-fans`, `smoke-exhaust-fans`, `centrifugal-fans`… */
  d: string
  /** Bağlantı (ağız) çapı, mm; kayıtsızsa null (HS2-108: pervane çapı ağız sayılmaz) */
  c: number | null
  /** Montaj biçimi; belirsizse null */
  y: FanTipi | null
  /** Eğri kimliği (`FanVeriSeti.egri` sırası); eğrisiz modelde null */
  e: number | null
  /** Kademe adları (eğrinin kademe sırasıyla); kayıtsızsa null, tek tek boş olabilir */
  k: ReadonlyArray<string | null> | null
  /** Ses basıncı seviyesi, dB(A), 3 m, kademe sırasıyla; kayıtsızsa null (HS2-112) */
  lp: ReadonlyArray<number> | null
}

/** Bir kademenin eğrisi: [basınç-debi noktaları `[debi m³/h, basınç Pa]`, güç-debi noktaları `[debi, W]` ya da null] (HS2-106). */
export type FanKademeEgrisi = readonly [pq: EgriNokta[], pw: EgriNokta[] | null]

/** Bir eğri kimliğinin bütün kademeleri; tekrarlı eğriler tek kayıtta durur. */
export type FanEgriKaydi = readonly FanKademeEgrisi[]

/** HS2-107: seri → mekân anahtarı → [uygun, kaynak]. `uygun`: "evet" | "kosullu" | "teyit" | "hayir"; seçim yalnız evet ve kosullu'yu alır. */
export type FanKullanim = Readonly<Record<string, Readonly<Record<string, readonly [uygun: string, kaynak: string]>>>>

/** Seçimin okuduğu kısım: model listesi, eğriler, mekân uygunluğu. */
export interface FanSecimVeri {
  model: readonly FanAday[]
  egri: readonly FanEgriKaydi[]
  kullanim: FanKullanim
}

/** Tam veri seti: seçim verisi + ürün grubu kimliğinden görünen ada sözlük (kart satırı için). */
export interface FanVeriSeti extends FanSecimVeri {
  dal: Readonly<Record<string, string>>
}
