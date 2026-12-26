import { sozluk } from '@/i18n'
import type { Dil } from '@/lib/dil'
import type { DisaAktarMetni } from '@/lib/panel/kullanicilar/csv'
import { ROL_ANAHTARI } from '@/lib/panel/kullanicilar/gorunum'

import { doldur } from '../site-siparisleri/metin-dilden'
import type { KullaniciListesiMetni } from './toplu-rol'

/**
 * Panel › Kullanıcılar sayfasının sözlük anahtarları (STS-126). Sayfa sunucu bileşenidir; yalnız bu anahtarlar okunur.
 * Üretilmiş sözlükte AYNI değerle hazır olan metin o anahtara bağlıdır (site-ek kuralı 3): başlık (`ku.kullanicilar`), alt yazı (`ku.alt`), E-posta (`ku.eposta`),
 * Ad (`gk.ad`), Kayıt tarihi (`kh.c-kayit`), "siz" (`ku.ben`), Hepsi · {n} (`bb.s-hepsi`), CSV indir (`kh.csv`), Rol (`ca.rol`), Seçimi temizle (`t.secimi-temizle`), {n} seçili (`ds.secim-n`), rol adları (`pn.rol-*`).
 * Yalnız karşılığı olmayanlar `sy.ku-*` adıyla `i18n/sozluk/site-ek.ts` içindedir; ortak yazma ve hata iletileri `sy.hata-*`, `sy.uye-*`'dir.
 */
const SABIT_ANAHTARLAR = [
  'ku.kullanicilar',
  'ku.alt',
  'ku.eposta',
  'ku.ben',
  'gk.ad',
  'kh.c-kayit',
  'kh.csv',
  'liste.excel',
  'ku.oz-etkin',
  'ku.oz-rol',
  'ku.oz-davet',
  'ku.oz-maliyet',
  'bl.bos-suzgec',
  'bl.suzgec-temizle',
  'bb.s-hepsi',
  'ca.rol',
  'pu.henuz-acik-degil',
  'pu.yukleniyor',
  'liste.okunamadi',
  'sy.goruntuleme-yok',
  'sy.kayit-v',
  'sy.rol-kaydet',
  'sy.onayla',
  'mo.vazgec',
  'sy.hata-yok',
  'sy.hata-ag',
  'sy.hata-kayit',
  'sy.hata-dogrulama',
  'sy.hata-yetkisiz',
  'sy.uye-hata-son-sahip',
  'sy.uye-hata-kendi-rol',
  'sy.uye-rol-kaydedildi',
  'sy.ku-yalniz-sahip',
  'sy.ku-s-rol',
  'sy.ku-kesildi',
  'sy.ku-bos',
  'sy.ku-bos-ac',
  'sy.ku-sec',
  'sy.ku-sec-kapali',
  'sy.ku-tumunu-sec',
  'ds.secim-n',
  'sy.ku-toplu-rol',
  'sy.ku-toplu-uygula',
  't.secimi-temizle',
  'sy.ku-toplu-onay',
  'sy.ku-toplu-ozet',
  'sy.ku-toplu-hatali',
  'sy.ku-toplu-sinir',
  'sy.ku-hata-sahip',
  'sy.ku-eposta-yok',
  'sy.ku-csv-not',
  'sy.ku-csv-indi',
  'sy.ku-csv-kesildi',
  'sy.ku-csv-hata-iz',
  'sy.ku-csv-hata',
] as const

export const KULLANICI_ANAHTARLARI = [...SABIT_ANAHTARLAR, ...Object.values(ROL_ANAHTARI)] as const

export type KullaniciMetni = Readonly<Record<(typeof KULLANICI_ANAHTARLARI)[number], string>>

export function kullaniciMetniDilden(dil: Dil): KullaniciMetni {
  const kaynak: Readonly<Record<string, string>> = sozluk(dil)
  const metin = {} as Record<(typeof KULLANICI_ANAHTARLARI)[number], string>
  for (const anahtar of KULLANICI_ANAHTARLARI) metin[anahtar] = kaynak[anahtar] ?? ''
  return metin
}

export function rolAdi(metin: KullaniciMetni, kod: string): string {
  return Object.hasOwn(ROL_ANAHTARI, kod) ? metin[ROL_ANAHTARI[kod as keyof typeof ROL_ANAHTARI]] : kod
}

/** İstemci liste bileşeninin düz metin demeti (bileşen sözlüğü bilmez). */
export function listeMetni(metin: KullaniciMetni, dil: Dil): KullaniciListesiMetni {
  return {
    ben: metin['ku.ben'],
    bosBaslik: metin['sy.ku-bos'],
    bosAciklama: metin['sy.ku-bos-ac'],
    // Süzgeç sonucu boş (kayıt var, süzgece uyan yok): prototipin ayrı metni; {b} liste adıdır (küçük harf).
    bosSuzgec: doldur(metin['bl.bos-suzgec'], { b: metin['ku.kullanicilar'].toLocaleLowerCase(dil) }),
    suzgecTemizle: metin['bl.suzgec-temizle'],
    listeEtiketi: metin['ku.kullanicilar'],
    secTumu: metin['sy.ku-tumunu-sec'],
    sec: metin['sy.ku-sec'],
    secKapali: metin['sy.ku-sec-kapali'],
    topluN: metin['ds.secim-n'],
    topluRol: metin['sy.ku-toplu-rol'],
    topluUygula: metin['sy.ku-toplu-uygula'],
    topluTemizle: metin['t.secimi-temizle'],
    topluOnay: metin['sy.ku-toplu-onay'],
    topluOzet: metin['sy.ku-toplu-ozet'],
    topluHatali: metin['sy.ku-toplu-hatali'],
    topluSinir: metin['sy.ku-toplu-sinir'],
    onayla: metin['sy.onayla'],
    vazgec: metin['mo.vazgec'],
    csv: metin['kh.csv'],
    excel: metin['liste.excel'],
    csvNot: metin['sy.ku-csv-not'],
    csvIndi: metin['sy.ku-csv-indi'],
    csvKesildi: metin['sy.ku-csv-kesildi'],
    csvHataIz: metin['sy.ku-csv-hata-iz'],
    csvHata: metin['sy.ku-csv-hata'],
    rol: {
      baslik: metin['ca.rol'],
      kaydet: metin['sy.rol-kaydet'],
      kaydedildi: metin['sy.uye-rol-kaydedildi'],
      hata: hataMetinleri(metin),
    },
    hata: hataMetinleri(metin),
  }
}

function hataMetinleri(metin: KullaniciMetni): KullaniciListesiMetni['hata'] {
  return {
    'son-sahip': metin['sy.uye-hata-son-sahip'],
    'kendi-rol': metin['sy.uye-hata-kendi-rol'],
    sahip: metin['sy.ku-hata-sahip'],
    yetkisiz: metin['sy.hata-yetkisiz'],
    yok: metin['sy.hata-yok'],
    ag: metin['sy.hata-ag'],
    dogrulama: metin['sy.hata-dogrulama'],
    kayit: metin['sy.hata-kayit'],
  }
}

/** CSV başlıkları ve rol adları (sunucu eylemi kurar). */
export function csvMetniDilden(dil: Dil): DisaAktarMetni {
  const metin = kullaniciMetniDilden(dil)
  return { ad: metin['gk.ad'], eposta: metin['ku.eposta'], rol: metin['ca.rol'], kayit: metin['kh.c-kayit'], rolAdi: (kod) => rolAdi(metin, kod) }
}
