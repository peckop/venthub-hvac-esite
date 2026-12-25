import { sozluk } from '@/i18n'
import type { Dil } from '@/lib/dil'

/**
 * Panel › Site › Kuponlar sayfasının sözlük anahtarları. Sayfa sunucu bileşenidir; yalnız bu anahtarlar okunur.
 * Üretilmiş sözlükte AYNI değerle (iki dilde de aynı anlamla) hazır olan metin o anahtara bağlıdır (site-ek kuralı 3): Etkin, Kaydet, Durdur,
 * Etkinleştir, Süresiz, Hepsi · {n}. Yalnız karşılığı olmayanlar `sy.*` adıyla `i18n/sozluk/site-ek.ts` içindedir (prototip adıyla aynı).
 */

const SABIT_ANAHTARLAR = [
  'pn.site-kuponlar',
  'pu.henuz-acik-degil',
  'pu.yukleniyor',
  'liste.okunamadi',
  'bb.s-hepsi',
  'sy.s-aktif',
  'sy.s-pasif',
  'sy.alt-kupon',
  'sy.bos-kupon',
  'sy.bos-ac-kupon',
  'sy.yeni-kupon',
  'sy.kupon-kesildi',
  'sy.goruntuleme-yok',
  'sy.pasif',
  'ku.d-etkin',
  'sy.tur-percent',
  'sy.tur-fixed',
  'sy.yuzde-v',
  'sy.tutar-v',
  'sy.gecerlilik-v',
  'se.bitis-yok',
  'sy.kullanim-v',
  'sy.enaz-v',
  'sy.dene',
  'sy.dene-ac',
  'sy.dene-ok',
  'sy.dene-not_applicable',
  'sy.dene-zero_discount',
  'sy.dene-gecersiz',
  'sy.f-tur',
  'sy.f-deger',
  'sy.f-baslangic',
  'sy.f-bitis',
  'sy.f-sinir',
  'sy.f-enaz',
  'sy.f-dene',
  'es.kaydet',
  't.durdur',
  'ku.e-etkin',
  // İşlem geçmişi (STS-112): başlık, boş hâl ve okunamadı sipariş ekranının anahtarlarıdır.
  'sy.gecmis',
  'sy.gecmis-yok',
  'sy.gecmis-okunamadi',
  'sy.k-gecmis-goster',
  'sy.k-a-insert',
  'sy.k-a-update',
  'sy.k-a-delete',
  'sy.k-a-diger',
  'sy.k-f-durum',
  'sy.k-f-sinir',
  'sy.k-fark',
  'sy.k-fark-yeni',
] as const

export const KUPON_ANAHTARLARI = SABIT_ANAHTARLAR

export type KuponMetni = Readonly<Record<(typeof KUPON_ANAHTARLARI)[number], string>>

export function kuponMetniDilden(dil: Dil): KuponMetni {
  const kaynak: Readonly<Record<string, string>> = sozluk(dil)
  const metin = {} as Record<(typeof KUPON_ANAHTARLARI)[number], string>
  for (const anahtar of KUPON_ANAHTARLARI) metin[anahtar] = kaynak[anahtar] ?? ''
  return metin
}
