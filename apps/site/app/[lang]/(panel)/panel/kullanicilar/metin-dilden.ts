import { LISTE_ANAHTARLARI, LISTE_ONEKLERI, type ListeMetni } from '@/components/panel/liste/metin'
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
  'pn.anasayfa',
  'pn.geri',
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
  // STS-135 PR-B: roller, yetki matrisi, işlem günlüğü. Üretilmiş sözlükten hazır gelenler `ku.*`, `ek.*`, `pn.*`; yalnız karşılığı olmayanlar `sy.ku-*`.
  'ku.roller',
  'ku.s-rol',
  'ku.s-tur',
  'ku.s-kapsam',
  'ku.s-kisi',
  'ku.tur-firma',
  'ku.tur-sistem',
  'ku.rol-ekle',
  'ku.r-kopya',
  'ku.r-duzenle',
  'ku.r-sil',
  'ku.matris',
  'ku.matris-indir',
  'ku.s-modul',
  'ku.okur',
  'ku.yazar',
  'ku.iz-g',
  'ku.iz-e',
  'ku.iz-d',
  'ku.iz-s',
  'ku.bk-yok',
  'ku.oz-okur',
  'ku.oz-yazar',
  'ku.oz-bos',
  'ku.oneri-muhasebe',
  'pn.rol-user',
  'ku.kapsam-super_admin',
  'ku.kapsam-admin',
  'ku.kapsam-moderator',
  'ku.kapsam-warehouse',
  'ku.kapsam-sales',
  'ku.kapsam-viewer',
  'ku.kapsam-user',
  'ku.m-siparis',
  'ku.m-lojistik',
  'ku.m-iade',
  'ku.m-servis',
  'ku.m-teklif',
  'ku.m-kupon',
  'ku.m-urun',
  'ku.m-kategori',
  'ku.m-stok',
  'ku.m-stok-ayar',
  'ku.m-fiyat',
  'ku.m-satinalma',
  'ku.m-fatura',
  'ku.m-site-ayar',
  'ku.m-icerik',
  'ku.m-kullanici',
  'ku.m-denetim',
  'ku.gunluk-b',
  'ku.g-kim',
  'ku.g-kayit',
  'ku.g-ne',
  'ak.t-degisiklik',
  'ku.g-bos',
  'ku.g-t-olustu',
  'ku.g-t-degisti',
  'ek.c-tarih',
  'ek.csv',
  'sy.ku-okunamadi',
  'ku.roller-alt',
  'ku.matris-alt',
  'ku.gunluk-alt',
  'ku.e-esik',
  'ku.g-deg',
  'ku.s-kim',
  'ku.e-rol',
  'ku.bk-onay',
  'ku.bk-maliyet',
  'ku.bk-yetki',
  'ku.bk-acik',
  'ku.bk-kapali',
  'pn.anasayfa',
  'pn.geri',
  'pf.g-hepsi',
  't.evet',
  't.hayir',
  'sb.baslik',
  'sb.alt',
  'sb.bos',
  'sb.c-ad',
  'sb.c-adres',
  'sb.c-depo',
  'sb.c-kisi',
  'sb.dep',
  'sb.dep-ac',
  'sb.dep-kaydet',
  'sb.ekle',
  'sy.ku-roller-yetkisiz',
  'sy.ku-roller-olculemedi',
  'sy.ku-kapsam-muhasebe',
  'sy.ku-izin-okunamadi',
  'sy.ku-atama-okunamadi',
  'sy.ku-gunluk-n',
  'sy.ku-gunluk-yetkisiz',
  'sy.ku-gunluk-olculemedi',
  'sy.ku-g-sildi',
  'sy.ku-g-ozel',
  'sy.ku-g-rol-servis',
  'sy.ku-g-rol-degisti',
  'sy.ku-g-rol-eklendi',
  'sy.ku-g-rol-silindi',
  'sy.ku-g-rol-eklendi-servis',
  'sy.ku-g-bilinmiyor',
  'sy.ku-g-gizlendi',
  't.diger-2',
  // STS-135 şablon tamamlama: üretilmiş sözlükte hazır olan prototip metinleri.
  'pn.kullanicilar-roller',
  'ku.davet',
  'ku.durum',
  'ku.s-durum',
  'ku.s-son',
  'ku.kullanicilar-alt',
  'ku.e-yeniden',
  'ku.e-pasif',
  'ku.e-etkin',
  'ku.e-kaldir',
  'ku.e-kesik',
  'sb.e-ata',
  'sb.kaldir',
  'sb.sube',
  'sb.departman',
  'sb.kapsam',
  'ku.bk-tam',
  'ku.degisebilir',
  'ku.degisebilir-ac',
  'ku.oneri',
  'ku.oneri-teknisyen',
  'ku.d-etkin',
  'ku.davetler',
  'ku.davetler-n',
  'ku.davetler-alt',
  'ku.s-gonderildi',
  'ku.d-davet',
  'ku.d-bitti',
  'ku.rol-ad',
  'ku.rol-ad-ipucu',
  'ku.rol-temel',
  'ku.rol-izin-ac',
  'ku.rol-onay',
  'ku.rol-maliyet',
  'ku.rol-geri-al',
  'ku.rol-ozel',
  'ku.rol-kilit',
  'ku.rol-kaydet2',
  'ku.esik-baslik',
  'ku.esik-isk',
  'ku.esik-tutar',
  'ku.esik-bos',
  'ku.esik-ac',
  't.vazgec',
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

/**
 * Rol görünen adı, TÜM sistem rolleri için (`rolAdi` yalnız personel rollerini bilir): `user` müşteri rolü ve `muhasebe` de adlanır.
 * Tanınmayan kod ham gösterilir (firma rolünün adı çağıranda veritabanından gelir, buraya uğramaz).
 */
export function sistemRolAdi(metin: KullaniciMetni, kod: string): string {
  if (kod === 'user') return metin['pn.rol-user']
  if (kod === 'muhasebe') return metin['ku.oneri-muhasebe']
  return rolAdi(metin, kod)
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
    secKapali: metin['sy.ku-sec-kapali'],
    topluRol: metin['sy.ku-toplu-rol'],
    topluUygula: metin['sy.ku-toplu-uygula'],
    topluOnay: metin['sy.ku-toplu-onay'],
    topluOzet: metin['sy.ku-toplu-ozet'],
    topluHatali: metin['sy.ku-toplu-hatali'],
    topluSinir: metin['sy.ku-toplu-sinir'],
    onayla: metin['sy.onayla'],
    vazgec: metin['mo.vazgec'],
    // Prototip `rolAc` (mantik:81): seçili rolün kapsam açıklaması; kapsamı genişleyebilen roller (moderator, viewer) " {ku.degisebilir-ac}" ile biter.
    rolPaneli: {
      baslik: metin['ku.e-rol'],
      rol: metin['ca.rol'],
      kaydet: metin['ku.rol-kaydet2'],
      vazgec: metin['t.vazgec'],
      hata: hataMetinleri(metin),
      aciklama: {
        admin: metin['ku.kapsam-admin'],
        moderator: `${metin['ku.kapsam-moderator']} ${metin['ku.degisebilir-ac']}`,
        warehouse: metin['ku.kapsam-warehouse'],
        sales: metin['ku.kapsam-sales'],
        viewer: `${metin['ku.kapsam-viewer']} ${metin['ku.degisebilir-ac']}`,
      },
    },
    hata: hataMetinleri(metin),
    kimSutunu: metin['ku.s-kim'],
    rolSutunu: metin['ca.rol'],
    rolDegistirAd: metin['ku.e-rol'],
    durumSutunu: metin['ku.s-durum'],
    etkin: metin['ku.d-etkin'],
    sureDoldu: metin['ku.d-bitti'],
    sonSutunu: metin['ku.s-son'],
    henuzAcik: metin['pu.henuz-acik-degil'],
    csvIndi: metin['sy.ku-csv-indi'],
    csvKesildi: metin['sy.ku-csv-kesildi'],
    csvHataIz: metin['sy.ku-csv-hata-iz'],
    csvHata: metin['sy.ku-csv-hata'],
    kapaliEylemler: { sube: metin['sb.e-ata'], limit: metin['ku.e-kesik'], pasif: metin['ku.e-pasif'], kaldir: metin['ku.e-kaldir'] },
    bakis: { eposta: metin['ku.eposta'], onay: metin['ku.bk-onay'], maliyet: metin['ku.bk-maliyet'], kapsam: metin['ku.bk-yetki'] },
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

/**
 * İstemci tabloları (DataTable, ortak liste kalıbı) için sözlük parçası: kalıbın kendi anahtarları ve DS önekleri (`dt.`, `lt.`, `pnl.`). Tam sözlük istemciye gitmez (kural 4).
 */
export function tabloMetniDilden(dil: Dil): ListeMetni {
  const kaynak: Readonly<Record<string, string>> = sozluk(dil)
  const metin: Record<string, string> = {}
  for (const anahtar of LISTE_ANAHTARLARI) metin[anahtar] = kaynak[anahtar] ?? ''
  for (const [anahtar, deger] of Object.entries(kaynak)) {
    if (LISTE_ONEKLERI.some((onek) => anahtar.startsWith(onek))) metin[anahtar] = deger
  }
  // Kayıtlı görünümler bloğunun başlığı (prototip `tk.tt-gorunumler`); kalıp önekleri arasında değil.
  metin['tk.tt-gorunumler'] = kaynak['tk.tt-gorunumler'] ?? ''
  return metin
}

/**
 * Roller bölümü alt yazısı (prototip `ku.roller-alt`): metindeki sistem rolü sayısı veritabanındaki gerçek sayıyla DEĞİŞTİRİLİR (üretilmiş metin "7" der;
 * veritabanında müşteri rolü `user` dahil sekiz sistem rolü okunur). Metinde sayı yoksa metin aynen döner.
 */
export function rolAltYazisi(metin: KullaniciMetni, sistemRolSayisi: number): string {
  return metin['ku.roller-alt'].replace(/\d+/, String(sistemRolSayisi))
}

/** Günlük alt yazısı: prototipin ilk cümlesi; ikinci cümle ("Canlıda veritabanı denetim kaydı.") prototipin sunum notudur, YAZILMAZ. */
export function gunlukAltYazisi(metin: KullaniciMetni): string {
  const ilk = metin['ku.gunluk-alt'].split('. ')[0] ?? ''
  return ilk.endsWith('.') ? ilk : `${ilk}.`
}

/**
 * Alt durum şeridi yazısı (prototip `ku.durum`: "{n} etkin · {d} davet bekliyor"; OPS kararı 12-27: prototip metnini izler). Davet verisi üretimde YOKTUR: kaynak
 * (`bekleyenDavet`, bugün yalnız ölçüm sayfasının örnek daveti) verilmezse d = 0 yazılır. Okuma sınırına takıldıysa etkin sayı "200+" olur (kesik sayı tam sayı gibi sunulmaz).
 */
export function durumSatiri(metin: KullaniciMetni, etkin: number, kesildi = false, bekleyenDavet = 0): string {
  return metin['ku.durum'].replace('{n}', `${etkin}${kesildi ? '+' : ''}`).replace('{d}', String(bekleyenDavet))
}

/** CSV başlıkları ve rol adları (sunucu eylemi kurar). */
export function csvMetniDilden(dil: Dil): DisaAktarMetni {
  const metin = kullaniciMetniDilden(dil)
  return { ad: metin['gk.ad'], eposta: metin['ku.eposta'], rol: metin['ca.rol'], kayit: metin['kh.c-kayit'], rolAdi: (kod) => rolAdi(metin, kod) }
}
