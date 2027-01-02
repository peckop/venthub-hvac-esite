import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'

import { KatalogOkumaHatasi, kategoriAgaci } from '@/lib/services/katalog'
import { tumAileler } from '@/lib/services/katalog/aile'

import { type YaziSatiri, seoEnvanteri } from './envanter'
import type { SeoOkuma, SeoSayfasi } from './tipler'

/**
 * Panel › Arama motoru okuma katmanı (URN-390; şartname SS-8). Servis kalıbı: ilk parametre oturumlu istemci (kural 2), yönetici anahtarı yok, YAZMA YOK.
 * Veri kaynağı mevcut katalog servisleridir (`kategoriAgaci`, `tumAileler`: yalnız yayındaki satırlar, kolon izinli seçim, 500'lük sayfalar) ve Bilgi Merkezi yazı
 * başlığı/özeti (`icerik_yazi`, aynı yayın süzgeci). Kiracı süzgeci: üç okuma da (`icerik_yazi`, `kategoriAgaci`, `tumAileler`) `tenant_id` ile açıkça süzülür
 * (kural 12; URN-397, RLS tek koruma olmasın; servislerde kiracı parametresi isteğe bağlıdır, vitrin çağrıları kiracısız kalır). Bir okuma düşerse bütün okuma düşer (yarım liste yok: eksik seri bir sayfayı "yok" gösterirdi). Hata ayrıntısı (mesaj, tablo) çağırana
 * ve log'a GİTMEZ: yalnız `yetkisiz` (42501) ya da `olculemedi`.
 */

const SAYFA_BOYUTU = 500
/** Kaçak döngü koruması: bu kadar sayfadan sonra okuma `olculemedi` olur (10 000 yazı gerçek dışıdır). */
const EN_COK_SAYFA = 20

/** Yayındaki Bilgi Merkezi yazılarının başlık, adres parçası ve meta açıklaması (`ozet_tr`); `kod` sırasıyla, sayfalı. */
async function yazilariOku(supabase: SupabaseClient<Database>, kiraciId: string): Promise<YaziSatiri[]> {
  const hepsi: YaziSatiri[] = []
  for (let sayfa = 0; sayfa < EN_COK_SAYFA; sayfa++) {
    const bas = sayfa * SAYFA_BOYUTU
    const yanit = await supabase
      .from('icerik_yazi')
      .select('kod, slug_tr, baslik_tr, ozet_tr')
      .eq('tenant_id', kiraciId)
      .eq('durum', 'yayinda')
      .eq('tur', 'rehber')
      .order('kod')
      .order('id')
      .range(bas, bas + SAYFA_BOYUTU - 1)
    if (yanit.error !== null) throw new KatalogOkumaHatasi('icerik_yazi', yanit.error)
    const satirlar = yanit.data ?? []
    for (const s of satirlar) hepsi.push({ kod: s.kod, slug_tr: s.slug_tr ?? '', baslik_tr: s.baslik_tr ?? '', ozet_tr: s.ozet_tr })
    if (satirlar.length < SAYFA_BOYUTU) return hepsi
  }
  throw new Error('yazı listesi sayfa sınırını aştı')
}

const yetkisizMi = (hata: unknown): boolean => hata instanceof KatalogOkumaHatasi && hata.kod === '42501'

/** Envanterden okuma durumu: sayfa yoksa `bos` (sabit sayfalar her zaman vardır; boş küme yalnız envanterin kendisi boşalırsa görülür). */
export function envanterdenOkuma(sayfalar: readonly SeoSayfasi[]): SeoOkuma {
  return sayfalar.length === 0 ? { durum: 'bos' } : { durum: 'tamam', sayfalar }
}

/** `kiraciId` oturum belirtecinden gelir (`kiraciKimligiOku`); yoksa (`null`) hiçbir sorgu atılmaz, durum `yetkisiz` olur (kural 12, URN-382 kalıbı). */
export async function seoSayfalariOku(supabase: SupabaseClient<Database>, kiraciId: string | null): Promise<SeoOkuma> {
  if (kiraciId === null) return { durum: 'yetkisiz' }
  try {
    const agac = await kategoriAgaci(supabase, kiraciId)
    const seriler = await tumAileler(supabase, kiraciId)
    const yazilar = await yazilariOku(supabase, kiraciId)
    return envanterdenOkuma(seoEnvanteri({ agac, seriler, yazilar }))
  } catch (hata) {
    return yetkisizMi(hata) ? { durum: 'yetkisiz' } : { durum: 'olculemedi' }
  }
}
