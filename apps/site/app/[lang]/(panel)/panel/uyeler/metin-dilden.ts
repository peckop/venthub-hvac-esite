import { sozluk } from '@/i18n'
import type { Dil } from '@/lib/dil'
import { ROL_ANAHTARI } from '@/lib/panel/uyeler/gorunum'

/**
 * Panel › Site › Site kullanıcıları sayfasının sözlük anahtarları. Sayfa sunucu bileşenidir; yalnız bu anahtarlar okunur.
 * Üretilmiş sözlükte aynı değerle hazır olan metin o anahtara bağlıdır (site-ek kuralı 3): Hepsi · {n} (`bb.s-hepsi`), Rol (`ca.rol`), Neden (`es.f-neden`),
 * Yönetici / Depo / Satış / Müşteri (rol adları). Yalnız karşılığı olmayanlar `sy.*` adıyla `i18n/sozluk/site-ek.ts` içindedir (prototip adıyla aynı).
 * `sy.goruntuleme-yok` Kuponlar ekranıyla ORTAKTIR (aynı metin, kupon dalı birleşince çakışırsa tek satır kalır).
 */

const SABIT_ANAHTARLAR = [
  'pn.site-kullanicilar',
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
] as const

export const UYE_ANAHTARLARI = [...SABIT_ANAHTARLAR, ...Object.values(ROL_ANAHTARI)] as const

export type UyeMetni = Readonly<Record<(typeof UYE_ANAHTARLARI)[number], string>>

export function uyeMetniDilden(dil: Dil): UyeMetni {
  const kaynak: Readonly<Record<string, string>> = sozluk(dil)
  const metin = {} as Record<(typeof UYE_ANAHTARLARI)[number], string>
  for (const anahtar of UYE_ANAHTARLARI) metin[anahtar] = kaynak[anahtar] ?? ''
  return metin
}
