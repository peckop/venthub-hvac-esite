import { sozluk } from '@/i18n'
import type { Dil } from '@/lib/dil'
import { YAZMA_ANAHTARLARI, yazmaMetni } from '@/lib/panel/yazma-ortak/metin'
import type { KuponFormMetni } from './kupon-yazma'

/**
 * Panel › Site › Kuponlar sayfasının sözlük anahtarları. Sayfa sunucu bileşenidir; yalnız bu anahtarlar okunur.
 * Üretilmiş sözlükte AYNI değerle (iki dilde de aynı anlamla) hazır olan metin o anahtara bağlıdır (site-ek kuralı 3): Etkin, Kaydet, Durdur,
 * Etkinleştir, Süresiz, Hepsi · {n}. Yalnız karşılığı olmayanlar `sy.*` adıyla `i18n/sozluk/site-ek.ts` içindedir (prototip adıyla aynı).
 */

const SABIT_ANAHTARLAR = [
  'pn.site-kuponlar',
  'pn.anasayfa',
  'pn.geri',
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
  // Yazma (STS-115): yeni kupon formu, alan hataları ve geri bildirim; ortak neden alanı ve hata iletileri `YAZMA_ANAHTARLARI`ndadır.
  'ck.kupon',
  'sy.kupon-yeni-baslik',
  'sy.kupon-not',
  'sy.kupon-duzen-not',
  'sy.kupon-kod-var',
  'hs.k-adr-zorunlu',
  'sy.alan-gecersiz',
  'sy.oldu-kupon',
  'sy.oldu-islem',
] as const

export const KUPON_ANAHTARLARI = [...SABIT_ANAHTARLAR, ...YAZMA_ANAHTARLARI] as const

export type KuponMetni = Readonly<Record<(typeof KUPON_ANAHTARLARI)[number], string>>

/** Yazma yüzeylerinin (`kupon-yazma.tsx`) metni: ekranın çözdüğü sözlükten kısa adlara eşlenir (bileşen sözlüğü bilmez). */
export function kuponFormMetni(metin: KuponMetni): KuponFormMetni {
  return {
    yazma: yazmaMetni(metin),
    kod: metin['ck.kupon'],
    tur: metin['sy.f-tur'],
    deger: metin['sy.f-deger'],
    baslangic: metin['sy.f-baslangic'],
    bitis: metin['sy.f-bitis'],
    sinir: metin['sy.f-sinir'],
    enaz: metin['sy.f-enaz'],
    turYuzde: metin['sy.tur-percent'],
    turSabit: metin['sy.tur-fixed'],
    kodNotu: metin['sy.kupon-not'],
    duzenNotu: metin['sy.kupon-duzen-not'],
    kodVar: metin['sy.kupon-kod-var'],
    zorunlu: metin['hs.k-adr-zorunlu'],
    gecersiz: metin['sy.alan-gecersiz'],
    kaydet: metin['es.kaydet'],
    yeniDugme: metin['sy.yeni-kupon'],
    yeniBaslik: metin['sy.kupon-yeni-baslik'],
    durdur: metin['t.durdur'],
    etkinlestir: metin['ku.e-etkin'],
    kuponKaydedildi: metin['sy.oldu-kupon'],
    islemKaydedildi: metin['sy.oldu-islem'],
    henuzAcik: metin['pu.henuz-acik-degil'],
  }
}

export function kuponMetniDilden(dil: Dil): KuponMetni {
  const kaynak: Readonly<Record<string, string>> = sozluk(dil)
  const metin = {} as Record<(typeof KUPON_ANAHTARLARI)[number], string>
  for (const anahtar of KUPON_ANAHTARLARI) metin[anahtar] = kaynak[anahtar] ?? ''
  return metin
}
