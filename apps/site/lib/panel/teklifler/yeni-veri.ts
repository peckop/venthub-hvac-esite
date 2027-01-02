import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'

import { kiraciKimligiBelirtecten } from '@/lib/panel/urunler/kiraci'
import type { DogrulanmisKimlik } from '@/lib/yetki/oturum'
import { rolOku } from '@/lib/yetki/roller'

import { type CariOzeti, carileriOku, kurlariOku, type KurTablosu, type Okuma, type ProjeOzeti, projeleriOku } from './musteri-okuma'
import { type AdayOkumasi, sorumluAdaylariOku } from './sorumlu-yazma'
import { yoneticiMi } from './sorumlu-kurali'
import { maliyetGorurMu } from './yetki'

/**
 * Yeni teklif ekranının sunucuda okunan AÇILIŞ verisi (STS-169): cariler, projeler, kur, sorumlu adayları ve çağıranın yetkisi. DI'lı (ilk parametre oturumlu istemci, kural 2).
 * Kiracı, rol ve kimlik YALNIZ doğrulanmış belirteçten gelir (kural 12); okumalar birbirinden bağımsızdır ve paralel koşar, biri düşerse yalnız o alan "okunamadı" olur.
 * Yetki alanları (`yonetici`, `maliyetYetkisi`) sunucuda hesaplanır; istemci rolü kendisi belirleyemez.
 */
export interface YeniTeklifVerisi {
  readonly cariler: Okuma<readonly CariOzeti[]>
  readonly projeler: Okuma<readonly ProjeOzeti[]>
  readonly kurlar: Okuma<KurTablosu>
  readonly adaylar: AdayOkumasi
  readonly kullanici: {
    readonly id: string | null
    readonly ad: string
    /** Oturum rolü yönetici (`super_admin`/`admin`): başkasını sorumlu seçebilir. */
    readonly yonetici: boolean
    /** Kâr/maliyet değerini görebilen rol: Kâr özeti kartı yalnız buna çizilir. */
    readonly maliyetYetkisi: boolean
  }
  /** Teklif tarihi (İstanbul), YYYY-AA-GG; sunucudan gelir (hidrasyon uyuşmazlığı olmaz). */
  readonly bugun: string
}

/** İstanbul takvim günü (YYYY-AA-GG). */
export function istanbulBugunu(simdi: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(simdi)
}

export async function yeniTeklifVerisiOku(supabase: SupabaseClient<Database>, kimlik: DogrulanmisKimlik | null, simdi: Date = new Date()): Promise<YeniTeklifVerisi> {
  const kiraciId = kimlik === null ? null : kiraciKimligiBelirtecten(kimlik.app_metadata)
  const bugun = istanbulBugunu(simdi)
  const [cariler, projeler, kurlar, adaylar] = await Promise.all([carileriOku(supabase, kiraciId), projeleriOku(supabase, kiraciId), kurlariOku(supabase, kiraciId, bugun), sorumluAdaylariOku(supabase, kiraciId)])
  const benimId = kimlik === null ? null : kimlik.id
  const ad = adaylar.durum === 'tamam' ? (adaylar.adaylar.find((a) => a.id === benimId)?.ad ?? '') : ''
  return { cariler, projeler, kurlar, adaylar, kullanici: { id: benimId, ad, yonetici: yoneticiMi(rolOku(kimlik)), maliyetYetkisi: maliyetGorurMu(kimlik) }, bugun }
}
