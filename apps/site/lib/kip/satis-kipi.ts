import { cache } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@db/database.types'
import { DILLER } from '@/lib/dil'
import { katalogOnbellegi } from '@/lib/services/katalog/onbellek'
import { supabaseOkumaIstemcisi } from '@/lib/supabase/okuma'
import { etiket } from '@/lib/tazeleme/etiket'
import { VITRIN_KIRACI_ID } from '@/lib/tazeleme/kiraci'

/**
 * SATIŞ KİPİ OKUMASI (ALT-357, STS-49; karar 412). Yeni sitenin kipinin (teklif / satış) TEK okuma noktası: yeni bir yüzey
 * (fiyat, sepet, ödeme, site haritası) kipi bilmek istiyorsa kendi okumasını YAZMAZ, `satisKipiYukle`yi çağırır (hüküm tek yerde yaşar).
 * Cetvel: rendering-cache-standard.md; kaynak: eski sitenin `src/lib/kip/satisKipi.ts` (REC-168) kalıbı, `apps/site` için yeniden.
 *
 * KAYNAK: `site_settings.satis_kipi` (tek kaynak, karar 412) ve anon'a açık TEK yol `public.satis_kipi_oku()` RPC'sidir
 * (SECURITY DEFINER; yalnız `{acik: boolean, damga}` döner, tablo anon'a kapalıdır; satır yoksa ya da `acik` boolean değilse
 * `acik: false`). Migration gerekmedi.
 *
 * ÖNBELLEK: okuma mevcut kalıcı katmandan (`katalogOnbellegi`) geçer ve `etiket.satisKipi` etiketini taşır; `lib/tazeleme/esleme.ts`
 * `site_settings` kuralı bu etiketi çeker. Vitrin sayfaları ISR (`revalidate = 86400`) olduğundan etiketsiz okuma, kip değişince
 * sayfayı 24 saate kadar eski bırakırdı. `React.cache` yalnız aynı render içinde tekilleştirir.
 *
 * FAIL-CLOSED (OPS 22 Aralık): RPC hatası, zaman aşımı, ortam eksikliği, bozuk ya da boolean olmayan cevap → TEKLİF (`acik: false`) ve
 * bu sonuç ÖNBELLEĞE YAZILMAZ: okuma FIRLATIR (`unstable_cache` fırlatan çağrıyı yazmaz), `satisKipiYukle` yakalayıp o çağrıda kapalı
 * döner. Geçici bir hata kipi kalıcı kapalı tutmaz (webhook gelene kadar), ama "bilinmemek" de satış açmaz. Doğru ve boolean cevap
 * (`acik: false` dahil) yazılır: satırın INSERT/UPDATE'i etiketi zaten çeker.
 *
 * ⛔ SUNUCU SAYFASINDA `searchParams` / `headers()` / `cookies()` OKUNMAZ: sayfayı isteğe bağlı çizime çevirir (her ziyarette sorgu) ve
 * ISR'yi bozar. `?kip=` gerekiyorsa yalnız önizlemede, İSTEMCİ tarafında çözülür ve görünümü değiştirir; SATIŞI AÇAMAZ (sipariş ve ödeme
 * kararı yalnız bu okumadan gelir). Bekçi: `satis-kipi.test.ts`.
 *
 * KİRACI: `site_settings` kiracı kolonu taşımaz; bugün tek vitrin kiracısı (`VITRIN_KIRACI_ID`) tek satırı paylaşır. Çok kiracılı sürüm
 * ayrı iştir (RPC kiracı alır); o gün yalnız bu dosya değişir, çağıranlar değişmez.
 */

/** `satis_kipi_oku()` sonucu. `acik === true` yalnız satışın açık olduğu anlamına gelir; başka her şey teklif kipidir. */
export interface SatisKipi {
  /** true = satış kipi (ödeme yolu açık, fiyatlar görünür). false = teklif kipi. */
  acik: boolean
  /** Satırın `updated_at` damgası; satır yoksa ya da bilinmiyorsa null. */
  damga: string | null
}

/** Kapalı (teklif) kip: hata, belirsizlik ve satırın yokluğunda varsayılan. */
export const KAPALI: Readonly<SatisKipi> = Object.freeze({ acik: false, damga: null })

/** RPC'nin cevap vermesi için bekleme sınırı (ms). Aşılırsa istek iptal edilir ve okuma başarısız sayılır (teklif, yazılmaz). */
export const SATIS_KIPI_ZAMAN_ASIMI_MS = 5000

export class SatisKipiOkumaHatasi extends Error {
  constructor(mesaj: string) {
    super(mesaj)
    this.name = 'SatisKipiOkumaHatasi'
  }
}

/** Cevabı ELLE doğrular: yalnız `{ acik: boolean, damga?: string | null }` kabul edilir; başka biçim FIRLATIR (önbelleğe girmez). */
export function satisKipiCoz(ham: unknown): SatisKipi {
  if (ham === null || typeof ham !== 'object' || Array.isArray(ham)) throw new SatisKipiOkumaHatasi('satis_kipi_oku: nesne değil')
  const acik: unknown = Reflect.get(ham, 'acik')
  if (typeof acik !== 'boolean') throw new SatisKipiOkumaHatasi('satis_kipi_oku: acik boolean değil')
  const damga: unknown = Reflect.get(ham, 'damga')
  return { acik, damga: typeof damga === 'string' ? damga : null }
}

/** Saf okuma (önbelleksiz, DI): hata ve bozuk cevapta FIRLATIR. */
export async function satisKipiOku(supabase: SupabaseClient<Database>): Promise<SatisKipi> {
  const { data, error } = await supabase.rpc('satis_kipi_oku').abortSignal(AbortSignal.timeout(SATIS_KIPI_ZAMAN_ASIMI_MS))
  if (error) throw new SatisKipiOkumaHatasi(`satis_kipi_oku: ${error.code ?? 'hata'}`)
  return satisKipiCoz(data)
}

/**
 * Sunucu bileşenlerinin çağırdığı okuma: kalıcı önbellekli, `satis-kipi` etiketli, hata ve belirsizlikte TEKLİF. Hiçbir zaman fırlatmaz.
 * `React.cache` üstte yalnız tekilleştirir (aynı render'da tek çağrı).
 */
export const satisKipiYukle = cache(async (): Promise<SatisKipi> => {
  try {
    return await katalogOnbellegi({
      ad: 'satis-kipi',
      kiraciId: VITRIN_KIRACI_ID,
      diller: DILLER,
      girdiler: [],
      etiketler: (kiraciId, dil) => [etiket.satisKipi(kiraciId, dil)],
      oku: () => satisKipiOku(supabaseOkumaIstemcisi()),
    })
  } catch {
    return KAPALI
  }
})
