'use server'

import { panelKapisi } from '@/lib/yetki'
import { yardimiKur } from './olustur'
import type { YardimIcerigi } from './tipler'

/**
 * Panel yardımı (TSR-279): yardım sözlüğü (`panel-yardim.<dil>.json`, 66 sayfa) yalnız SUNUCUDA okunur; istemci paketine girmez. Rota düzeni
 * (sunucu) bu eylemi kabuğa prop olarak verir; yardım paneli açılınca kabuk onu çağırır ve yalnız bulunulan sayfanın bölümlerini ve
 * "Bütün konular" için AÇIK ekranların yardımını alır. Kabuk (istemci) bu dosyayı içe ALMAZ: eylem sözlüğü okur, içe alma kapanışı sözlüğe
 * ulaşamaz (INV-YENI-SITE-SOZLUK-3).
 * Dışa açık her işlev bir uç noktadır: ilk ifade `panelKapisi`; dil ve `secili` istemciden gelir ama `yardimiKur` doğrular (bilinmeyen kimlik →
 * bölümsüz, ekranda `yd.bos`); sonuç yalnız metindir, ham hata ya da sözlük sızmaz.
 */
export async function panelYardimiGetir(dil: string, secili: string): Promise<YardimIcerigi> {
  await panelKapisi()
  return yardimiKur(dil, secili)
}
