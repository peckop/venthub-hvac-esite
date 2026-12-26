import { sozluk } from '@/i18n'
import type { Dil } from '@/lib/dil'
import { YAZMA_ANAHTARLARI } from '@/lib/panel/yazma-ortak/metin'

/**
 * Panel › Site › İadeler sayfasının sözlük anahtarları. Sayfa sunucu bileşenidir; yalnız bu anahtarlar okunur.
 * Üretilmiş sözlükte AYNI değerle hazır olan metin o anahtara bağlıdır (site-ek kuralı 3); yalnız karşılığı olmayanlar
 * `sy.*` adıyla `i18n/sozluk/site-ek.ts` içindedir (prototip adıyla aynı).
 */

/** İade durum kodu → rozet metni anahtarı (prototip kodları). */
export const DURUM_ANAHTARI = {
  requested: 'sy.d-requested',
  approved: 'mt.d-onaylandi',
  in_transit: 'sk.a-yolda',
  received: 'sy.d-received',
  refunded: 'hesap.durum.para_iade',
  rejected: 'bb.d-reddedildi',
  cancelled: 'bl.d-iptal',
} as const

/** Sonraki durum düğmesi adı anahtarı (hedef durum koduna göre). */
export const EYLEM_ANAHTARI = {
  approved: 'bl.e-onayla',
  rejected: 'bb.reddet',
  in_transit: 'sk.a-yolda',
  received: 'sy.d-received',
  refunded: 'sy.e-refunded',
  cancelled: 'bl.e-iptal',
} as const

const SABIT_ANAHTARLAR = [
  'pn.site-iadeler',
  'pn.anasayfa',
  'pn.geri',
  'pu.henuz-acik-degil',
  'pu.yukleniyor',
  'liste.okunamadi',
  'bb.s-hepsi',
  'sy.s-acik',
  'sy.s-bitti',
  'sy.alt-iade',
  'sy.bos-iade',
  'sy.bos-ac-iade',
  'sy.yeni-iade',
  'sy.sip-git',
  'sy.iade-sip',
  'sy.iade-baslik',
  'sy.iade-sip-okunamadi',
  'sy.iade-kesildi',
  'sy.iade-tarihler',
  'sy.t-isleme',
  'bl.d-tamamlandi',
  'sy.f-iade-tutar',
  'sy.i-tutar',
  'sy.iade-tutar-v',
  'sy.f-not',
  'sy.not-yok',
  'sy.f-takip',
  'sy.misafir',
  'sy.son-durum',
  'sy.goruntuleme-yok',
  'es.f-neden',
  'es.f-aciklama',
  'sv.kargo',
] as const

/** Durum geçişi yazma (STS-115): geri bildirim + ortak neden alanı ve hata iletileri. */
const YAZMA_ANAHTARLARI_IADE = ['sy.oldu-islem', ...YAZMA_ANAHTARLARI] as const

export const IADE_ANAHTARLARI = [...SABIT_ANAHTARLAR, ...YAZMA_ANAHTARLARI_IADE, ...Object.values(DURUM_ANAHTARI), ...Object.values(EYLEM_ANAHTARI)] as const

export type IadeMetni = Readonly<Record<(typeof IADE_ANAHTARLARI)[number], string>>

export function iadeMetniDilden(dil: Dil): IadeMetni {
  const kaynak: Readonly<Record<string, string>> = sozluk(dil)
  const metin = {} as Record<(typeof IADE_ANAHTARLARI)[number], string>
  for (const anahtar of IADE_ANAHTARLARI) metin[anahtar] = kaynak[anahtar] ?? ''
  return metin
}

/** Bilinen koda metni, bilinmeyen koda ham kodu verir (yeni bir durum eklenirse ekran çökmez, kod görünür). */
export function kodMetni(metin: IadeMetni, harita: Readonly<Record<string, keyof IadeMetni>>, kod: string): string {
  const anahtar = Object.hasOwn(harita, kod) ? harita[kod] : undefined
  return anahtar === undefined ? kod : metin[anahtar]
}
