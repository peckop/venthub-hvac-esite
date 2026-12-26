import { sozluk } from '@/i18n'
import type { Dil } from '@/lib/dil'
import { YAZMA_ANAHTARLARI } from '@/lib/panel/yazma-ortak/metin'

/**
 * Panel › Site siparişleri sayfasının sözlük anahtarları (STS-107). Sayfa sunucu bileşenidir; yalnız bu anahtarlar okunur.
 * Prototip metni üretilmiş sözlükte AYNI değerle başka bir anahtarda hazırsa o anahtara bağlanır (site-ek kuralı 3); yalnız karşılığı
 * olmayanlar `sy.*` adıyla `i18n/sozluk/site-ek.ts` içindedir.
 */

/** Sipariş durum kodu → rozet metni anahtarı. */
export const DURUM_ANAHTARI = {
  pending: 'bb.d-bekliyor',
  confirmed: 'mt.d-onaylandi',
  processing: 'ck.d-hazir',
  shipped: 'js.Kargoda',
  delivered: 'sk.a-teslim',
  cancelled: 'bl.d-iptal',
} as const

/** Ödeme durum kodu → rozet metni anahtarı. */
export const ODEME_ANAHTARI = {
  pending: 'ck.d-odeme',
  paid: 'bl.d-odendi',
  failed: 'sy.o-failed',
  partial_refunded: 'sy.o-partial_refunded',
  refunded: 'hesap.durum.iade_edildi',
} as const

/** Sonraki durum düğmesi adı anahtarı (hedef durum koduna göre). */
export const EYLEM_ANAHTARI = {
  confirmed: 'bl.e-onayla',
  processing: 'sy.e-processing',
  shipped: 'sy.e-shipped',
  delivered: 'sk.a-teslim',
  cancelled: 'bl.e-iptal',
} as const

const SABIT_ANAHTARLAR = [
  'pn.site-siparis-durum',
  'pn.anasayfa',
  'pn.geri',
  'pu.henuz-acik-degil',
  'pu.yukleniyor',
  'liste.okunamadi',
  'kh.csv',
  'bb.s-hepsi',
  'js.Havale',
  'tk.kalemler',
  'bl.adr-teslimat',
  'es.f-neden',
  'sv.kargo',
  'cp.y-not',
  'sy.alt-siparis',
  'sy.bos-siparis',
  'sy.bos-ac-siparis',
  'sy.s-acik',
  'sy.s-kargo',
  'sy.s-bitti',
  'sy.odeme-kart',
  'sy.teslim-kargo',
  'sy.misafir',
  'sy.kalem',
  'sy.notlar',
  'sy.not-yok',
  'sy.notlar-okunamadi',
  'sy.gecmis',
  'sy.gecmis-yok',
  'sy.gecmis-okunamadi',
  'sy.f-not',
  'sy.f-takip',
  'ck.y-magaza',
  'sy.iade-ac',
  'sy.erp-ac',
  'sy.son-durum',
  'sy.goruntuleme-yok',
  'sy.siparis-kesildi',
  'sy.kupon-v',
  'sy.kargo-v',
  // Durum geçişi yazma (STS-115): geri bildirim; ortak neden alanı ve hata iletileri `YAZMA_ANAHTARLARI`ndadır.
  'sy.oldu-islem',
] as const

export const SIPARIS_ANAHTARLARI = [
  ...SABIT_ANAHTARLAR,
  ...YAZMA_ANAHTARLARI,
  ...Object.values(DURUM_ANAHTARI),
  ...Object.values(ODEME_ANAHTARI),
  ...Object.values(EYLEM_ANAHTARI),
] as const

export type SiparisMetni = Readonly<Record<(typeof SIPARIS_ANAHTARLARI)[number], string>>

export function siparisMetniDilden(dil: Dil): SiparisMetni {
  const kaynak: Readonly<Record<string, string>> = sozluk(dil)
  const metin = {} as Record<(typeof SIPARIS_ANAHTARLARI)[number], string>
  for (const anahtar of SIPARIS_ANAHTARLARI) metin[anahtar] = kaynak[anahtar] ?? ''
  return metin
}

/** `{ad}` yer tutucularını doldurur. */
export function doldur(sablon: string, degerler: Readonly<Record<string, string | number>>): string {
  let s = sablon
  for (const [k, v] of Object.entries(degerler)) s = s.split(`{${k}}`).join(String(v))
  return s
}

/** Bilinen koda metni, bilinmeyen koda ham kodu verir (yeni bir durum eklenirse ekran çökmez, kod görünür). */
export function kodMetni(metin: SiparisMetni, harita: Readonly<Record<string, keyof SiparisMetni>>, kod: string): string {
  const anahtar = Object.hasOwn(harita, kod) ? harita[kod] : undefined
  return anahtar === undefined ? kod : metin[anahtar]
}
