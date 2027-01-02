'use server'

import { kiraciKimligiOku } from '@/lib/panel/urunler/kiraci'
import { seriyiEkle } from '@/lib/panel/urunler/seri-yazma'
import { urunuEkle, urunuGuncelle } from '@/lib/panel/urunler/yazma'
import type { YazmaSonucu } from '@/lib/panel/urunler/yazma-tipleri'
import type { SeriYazmaSonucu } from '@/lib/panel/urunler/yeni-seri-tipleri'
import { supabaseSunucuIstemcisi } from '@/lib/supabase/sunucu'
import { panelKapisi } from '@/lib/yetki'

/**
 * Panel › Ürün kartı sunucu eylemleri (TSR-260 PR2, D2 yazma; şartname VB-23, HL-7..HL-12). İNCE KABUK: karar `lib/panel/urunler/yazma.ts`'tedir (DI'lı,
 * çerezsiz testli). Dışa açık her işlev bir uç noktadır ve HERHANGİ BİR İSTEMCİ ÇAĞIRABİLİR; bu yüzden:
 *  - ilk ifade `await panelKapisi()` (INV-YENI-SITE-PANEL-KAPI-1: oturum + yönetici; yetkisizse 404);
 *  - KİRACI KİMLİĞİ İMZADA YOKTUR: yalnız oturum belirtecindeki `app_metadata.tenant_id`'den okunur (kural 12); istemci girdisi kiracıyı belirleyemez;
 *  - ürünün kaynağı (panel/UnoPIM) istemciden alınmaz, sunucuda okunur ve izinli alan listesi ona göre uygulanır;
 *  - dönüş SABİT şekil: ham hata metni, SQL ve kiracı kimliği istemciye gitmez (`YazmaSonucu`).
 * Dosya `'use server'` olduğundan yalnız async işlev dışa açılır (tipler `lib/panel/urunler/yazma-tipleri.ts`'te).
 */

/** Kayıtlı ürünü günceller. `beklenen` = istemcinin okuduğu `updated_at` HAM metni (iyimser kilit); `alanlar` yalnız DEĞİŞEN alanlardır. */
export async function kaydetUrun(sku: string, beklenen: string, alanlar: unknown): Promise<YazmaSonucu> {
  await panelKapisi()
  const supabase = await supabaseSunucuIstemcisi()
  return urunuGuncelle(supabase, await kiraciKimligiOku(supabase), sku, beklenen, alanlar)
}

/** Yeni ürün ekler (kaynak `panel` sabit; slug ve model kodu sunucuda türetilir). */
export async function ekleUrun(satir: unknown): Promise<YazmaSonucu> {
  await panelKapisi()
  const supabase = await supabaseSunucuIstemcisi()
  return urunuEkle(supabase, await kiraciKimligiOku(supabase), satir)
}

/**
 * "+ Yeni seri" (URN-409): `katalog_seri_ekle` ile taslak seri açar; aynı marka ve ad varsa mevcut seri döner (`islem: 'var'`). Girdi yalnız
 * ad, tür ve marka; kiracı imzada yoktur, oturumdan okunur.
 */
export async function seriEkle(girdi: unknown): Promise<SeriYazmaSonucu> {
  await panelKapisi()
  const supabase = await supabaseSunucuIstemcisi()
  return seriyiEkle(supabase, await kiraciKimligiOku(supabase), girdi)
}
