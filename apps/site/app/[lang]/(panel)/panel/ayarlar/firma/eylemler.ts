'use server'

import { FIRMA_KAYDI_ACIK } from '@/lib/panel/ayar/firma-kayit-bayragi'
import { firmaAyariniYaz } from '@/lib/panel/ayar/firma-yazma'
import type { FirmaYazmaSonucu } from '@/lib/panel/ayar/firma-yazma'
import { kiraciKimligiOku } from '@/lib/panel/urunler/kiraci'
import { supabaseSunucuIstemcisi } from '@/lib/supabase/sunucu'
import { panelKapisi } from '@/lib/yetki'

/**
 * Panel › Ayarlar › Firma bilgileri sunucu eylemi (TSR-256 PR2). İNCE KABUK: karar `lib/panel/ayar/firma-yazma.ts`'tedir (DI'lı, çerezsiz testli).
 * Dışa açık her işlev bir uç noktadır ve HERHANGİ BİR İSTEMCİ ÇAĞIRABİLİR; bu yüzden:
 *  - ilk ifade `await panelKapisi()` (INV-YENI-SITE-PANEL-KAPI-1: oturum + yönetici; yetkisizse 404);
 *  - KİRACI KİMLİĞİ İMZADA YOKTUR: yalnız oturum belirtecindeki `app_metadata.tenant_id`'den okunur (kural 12);
 *  - dönüş SABİT şekil: ham hata metni, SQL ve kiracı kimliği istemciye gitmez (`FirmaYazmaSonucu`).
 * Dosya `'use server'` olduğundan yalnız async işlev dışa açılır (tipler `lib/panel/ayar/firma-yazma.ts`'te).
 */

/** Firma bilgilerini kaydeder. `beklenen` = istemcinin okuduğu `firma` satırı `updated_at` HAM metni (satır yoktu → null); `girdi` formun tüm değerleridir. */
export async function kaydetFirma(beklenen: string | null, girdi: unknown): Promise<FirmaYazmaSonucu> {
  await panelKapisi()
  // Denetim izi tetiği canlıya girene dek kayıt kapalı: istemci bu işlevi doğrudan çağırsa da hiçbir sorgu atılmaz (kural 11).
  if (!FIRMA_KAYDI_ACIK) return { ok: false, hata: { kod: 'kayit-yapilamadi' } }
  const supabase = await supabaseSunucuIstemcisi()
  return firmaAyariniYaz(supabase, await kiraciKimligiOku(supabase), beklenen, girdi)
}
