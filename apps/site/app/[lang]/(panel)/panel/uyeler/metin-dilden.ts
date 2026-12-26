import { sozluk } from '@/i18n'
import type { Dil } from '@/lib/dil'
import { ROL_ANAHTARI } from '@/lib/panel/uyeler/gorunum'
import type { RolFormuMetni } from './rol-formu'

/**
 * Panel › Site › Site kullanıcıları sayfasının sözlük anahtarları. Sayfa sunucu bileşenidir; yalnız bu anahtarlar okunur.
 * Üretilmiş sözlükte aynı değerle hazır olan metin o anahtara bağlıdır (site-ek kuralı 3): Hepsi · {n} (`bb.s-hepsi`), Rol (`ca.rol`), Neden (`es.f-neden`),
 * Yönetici / Depo / Satış / Müşteri (rol adları). Yalnız karşılığı olmayanlar `sy.*` adıyla `i18n/sozluk/site-ek.ts` içindedir (prototip adıyla aynı).
 * `sy.goruntuleme-yok` Kuponlar ekranıyla ORTAKTIR (aynı metin, kupon dalı birleşince çakışırsa tek satır kalır).
 */

const SABIT_ANAHTARLAR = [
  'pn.site-kullanicilar',
  'pn.anasayfa',
  'pn.geri',
  'pu.henuz-acik-degil',
  'pu.yukleniyor',
  'liste.okunamadi',
  'bb.s-hepsi',
  'sy.alt-uye',
  'sy.bos-uye',
  'sy.bos-ac-uye',
  'sy.s-musteri',
  'sy.s-personel',
  'sy.kayit-v',
  'sy.personel-git',
  'sy.uye-kesildi',
  'sy.goruntuleme-yok',
  'ca.rol',
  'es.f-neden',
  'sy.rol-kaydet',
  'sy.askiya-al',
  // Rolü kaydet (yazma dilimi): ortak hata iletileri `YAZMA_EKTE`'dedir (sy.hata-*, sy.onayla); `mo.vazgec` üretilmiş "Vazgeç"tir.
  'sy.onayla',
  'mo.vazgec',
  'sy.hata-yok',
  'sy.hata-ag',
  'sy.hata-kayit',
  'sy.hata-dogrulama',
  'sy.uye-hata-son-sahip',
  'sy.uye-hata-kendi-rol',
  'sy.uye-hata-yetkisiz',
  'sy.uye-rol-kaydedildi',
  'sy.uye-rol-onay',
  'sy.uye-rol-onay-ver',
] as const

export const UYE_ANAHTARLARI = [...SABIT_ANAHTARLAR, ...Object.values(ROL_ANAHTARI)] as const

export type UyeMetni = Readonly<Record<(typeof UYE_ANAHTARLARI)[number], string>>

/** `RolFormu` metni: ekranın çözdüğü sözlükten kısa adlara eşlenir (bileşen sözlüğü bilmez). */
export function rolFormuMetni(metin: UyeMetni): RolFormuMetni {
  return {
    baslik: metin['ca.rol'],
    kaydet: metin['sy.rol-kaydet'],
    onayla: metin['sy.onayla'],
    vazgec: metin['mo.vazgec'],
    onay: metin['sy.uye-rol-onay'],
    'onay-ver': metin['sy.uye-rol-onay-ver'],
    kaydedildi: metin['sy.uye-rol-kaydedildi'],
    'hata-son-sahip': metin['sy.uye-hata-son-sahip'],
    'hata-kendi-rol': metin['sy.uye-hata-kendi-rol'],
    'hata-yetkisiz': metin['sy.uye-hata-yetkisiz'],
    'hata-yok': metin['sy.hata-yok'],
    'hata-ag': metin['sy.hata-ag'],
    'hata-kayit': metin['sy.hata-kayit'],
    'hata-dogrulama': metin['sy.hata-dogrulama'],
  }
}

export function uyeMetniDilden(dil: Dil): UyeMetni {
  const kaynak: Readonly<Record<string, string>> = sozluk(dil)
  const metin = {} as Record<(typeof UYE_ANAHTARLARI)[number], string>
  for (const anahtar of UYE_ANAHTARLARI) metin[anahtar] = kaynak[anahtar] ?? ''
  return metin
}
