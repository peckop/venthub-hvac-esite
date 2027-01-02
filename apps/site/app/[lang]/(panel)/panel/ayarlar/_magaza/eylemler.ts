'use server'

import { seriMarkaZorunluYaz } from '@/lib/panel/ayar/magaza-yazma'
import type { MagazaYazmaSonucu } from '@/lib/panel/ayar/magaza-yazma'
import { kiraciKimligiOku } from '@/lib/panel/urunler/kiraci'
import { supabaseSunucuIstemcisi } from '@/lib/supabase/sunucu'
import { panelKapisi } from '@/lib/yetki'

/**
 * Panel › Ayarlar › Mağaza › Site bilgileri sunucu eylemi (OPS-988): "Yeni seri açarken marka zorunlu". İNCE KABUK: karar `lib/panel/ayar/magaza-yazma.ts`'tedir.
 * Dışa açık her işlev bir uç noktadır ve HERHANGİ BİR İSTEMCİ ÇAĞIRABİLİR; bu yüzden ilk ifade `await panelKapisi()` (INV-YENI-SITE-PANEL-KAPI-1), kiracı kimliği
 * imzada YOKTUR (yalnız oturum belirtecinden, kural 12) ve dönüş sabit şekildir (ham hata metni, SQL ve kiracı kimliği istemciye gitmez).
 * Yalnız bu bir anahtar yazılır; `FIRMA_KAYDI_ACIK` firma bilgileri içindir ve burada aranmaz (öbür `magaza` alanlarının kaydı TSR-287'ye kadar kapalıdır: bu işlev onlara dokunmaz).
 */

/** Anahtarı kaydeder. `beklenen` = istemcinin okuduğu `magaza` satırı `updated_at` HAM metni (satır yoktu → null). */
export async function kaydetSeriMarkaZorunlu(beklenen: string | null, zorunlu: boolean): Promise<MagazaYazmaSonucu> {
  await panelKapisi()
  const supabase = await supabaseSunucuIstemcisi()
  return seriMarkaZorunluYaz(supabase, await kiraciKimligiOku(supabase), beklenen, zorunlu)
}
