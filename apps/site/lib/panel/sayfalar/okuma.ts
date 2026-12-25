import type { Dil } from '@/lib/dil'
import { SABIT_SAYFALAR } from '@/lib/harita/girdiler'
import { rotaAdresi } from '@/lib/rota'

import type { SabitSayfa } from './suzgec'

/**
 * Panel › Mağaza › Sayfalar liste kaynağı (TSR-261; şartname sartname-panelsayfa SY-2, SY-3, C bölümü). Canlıda sayfa KAYIT tablosu YOKTUR (25 Aralık ölçümü:
 * public'te yalnız icerik_yazi, icerik_yasal, site_settings); bu yüzden liste, sitenin bugün kodda çizdiği sabit sayfalardır (`SABIT_SAYFALAR`, harita
 * girdilerinin kaynağı). Hiçbiri kayıtlı içerik gibi gösterilmez: düzenleme, silme, durum değiştirme ve "Yeni sayfa" açılana dek "Henüz açık değil" kalır.
 * Veri tabanına istek yoktur (kapı ve yetki sayfada; yazma yok). Adresler yalnız rota tablosundan (kural 7): çözülmeyen dilde adres boş döner.
 */

/** Sabit sayfa kimliği → sayfa adının sözlük anahtarı (site haritası ve altbilgiyle aynı adlar). */
export const SAYFA_AD_ANAHTARI: Readonly<Record<string, string>> = {
  belgeler: 'ds.belgeler',
  hesapla: 't.hesapla',
  destek: 'ds.destek-baslik',
  iletisim: 'f.iletisim',
  hakkimizda: 'f.hak',
  'site-haritasi': 'f.harita',
  'yasal-kvkk': 'f.kvkk',
  'yasal-gizlilik': 'f.gizlilik',
  'yasal-cerez': 'f.cerez',
  'yasal-kullanim': 'f.kullanim',
  'yasal-garanti': 'f.garanti',
  'yasal-iade': 'f.iade',
  'yasal-teslimat': 'f.teslimat',
}

/** Liste satırları, sayfa adına göre (etkin dilin yerel sıralaması). Adı sözlükte olmayan kimlik kodla görünür; adresi çözülmeyen satır yine listelenir. */
export function sabitSayfalar(dil: Dil, sozluk: Readonly<Record<string, string>>): readonly SabitSayfa[] {
  const satirlar = SABIT_SAYFALAR.map((kod): SabitSayfa => {
    const anahtar = SAYFA_AD_ANAHTARI[kod]
    const ad = anahtar === undefined ? '' : (sozluk[anahtar] ?? '')
    return { kod, ad: ad === '' ? kod : ad, adres: rotaAdresi('sabit', kod, dil) ?? '' }
  })
  return satirlar.sort((a, b) => a.ad.localeCompare(b.ad, dil === 'en' ? 'en' : 'tr'))
}
