import { LISTE_ANAHTARLARI, LISTE_ONEKLERI, type ListeMetni } from '@/components/panel/liste/metin'
import { sozluk } from '@/i18n'
import type { Dil } from '@/lib/dil'
import type { DisaAktarMetni } from '@/lib/panel/kullanicilar/csv'
import { ROL_ANAHTARI } from '@/lib/panel/kullanicilar/gorunum'
import type { GunlukCsvMetni } from '@/lib/panel/kullanicilar/gunluk-csv'
import { eylemAnahtari, turAnahtari } from '@/lib/panel/kullanicilar/gunluk-gorunum'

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
    kimSutunu: metin['ku.s-kim'],
    rolSutunu: metin['ca.rol'],
    kayitSutunu: metin['kh.c-kayit'],
    rolDegistirAd: metin['ku.e-rol'],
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

export const ALAN_ANAHTARI = {
  siparis: 'ku.m-siparis',
  lojistik: 'ku.m-lojistik',
  iade: 'ku.m-iade',
  servis: 'ku.m-servis',
  teklif: 'ku.m-teklif',
  kupon: 'ku.m-kupon',
  urun: 'ku.m-urun',
  kategori: 'ku.m-kategori',
  stok: 'ku.m-stok',
  'stok-ayar': 'ku.m-stok-ayar',
  fiyat: 'ku.m-fiyat',
  satinalma: 'ku.m-satinalma',
  fatura: 'ku.m-fatura',
  'site-ayar': 'ku.m-site-ayar',
  icerik: 'ku.m-icerik',
  kullanici: 'ku.m-kullanici',
  denetim: 'ku.m-denetim',
} as const satisfies Readonly<Record<string, keyof KullaniciMetni>>

/** Bölüm adı; tanınmayan kod ham gösterilir. */
export function alanAdi(metin: KullaniciMetni, alan: string): string {
  return Object.hasOwn(ALAN_ANAHTARI, alan) ? metin[ALAN_ANAHTARI[alan as keyof typeof ALAN_ANAHTARI]] : alan
}

/** İşlem sütunu metni: eylem yoksa "—", tanınmayan eylem "Diğer" (ham kod yazılmaz). */
export function islemAdi(metin: KullaniciMetni, eylem: string | null): string {
  if (eylem === null) return '—'
  const anahtar = eylemAnahtari(eylem)
  return anahtar === null ? metin['t.diger-2'] : metin[anahtar]
}

/** Yetki tablosu dışı satırda Eski → yeni sütunu değer YAZMAZ: işlemin türü (oluşturdu / değiştirdi / sildi), İşlem sütunuyla aynı metinse boş. */
export function turYazisi(metin: KullaniciMetni, eylem: string | null, islem: string): string | null {
  if (eylem === null) return null
  const t = turAnahtari(eylem)
  if (t === null) return null
  return metin[t] === islem ? null : metin[t]
}

/** Tanınan yetki tablolarının okunur adı (prototip "Kayıt" alt satırı); tanınmayan teknik ad ham kalır. */
export function tabloAdi(metin: KullaniciMetni, tablo: string | null): string {
  switch (tablo) {
    case 'user_profiles':
      return metin['ku.kullanicilar']
    case 'role_permissions':
      return metin['ku.matris']
    case 'kullanici_rol':
    case 'tenant_roles':
      return metin['ku.roller']
    // Dışa aktarma izi (STS-138) bu tabloya yazılır; günlükte okunur adı "İşlem günlüğü" olur.
    case 'admin_audit_log':
      return metin['ku.gunluk-b']
    default:
      return tablo ?? '—'
  }
}

/** İşlem günlüğü CSV'sinin başlıkları ve ad çözücüleri (sunucu eylemi kurar). Kişi adı çözücüsü YOKTUR: dosyada ad ve e-posta bulunmaz. */
export function gunlukCsvMetniDilden(dil: Dil): GunlukCsvMetni {
  const metin = kullaniciMetniDilden(dil)
  return {
    tarih: metin['ek.c-tarih'],
    kim: metin['ku.g-kim'],
    kayit: metin['ku.g-kayit'],
    islem: metin['ku.g-ne'],
    degisim: metin['ku.g-deg'],
    bilinmiyor: metin['sy.ku-g-bilinmiyor'],
    gizlendi: metin['sy.ku-g-gizlendi'],
    islemAdi: (eylem) => islemAdi(metin, eylem),
    tabloAdi: (tablo) => tabloAdi(metin, tablo),
    turAdi: (eylem, islem) => turYazisi(metin, eylem, islem),
    rolAdi: (kod) => sistemRolAdi(metin, kod),
    alanAdi: (alan) => alanAdi(metin, alan),
  }
}

/** CSV başlıkları ve rol adları (sunucu eylemi kurar). */
export function csvMetniDilden(dil: Dil): DisaAktarMetni {
  const metin = kullaniciMetniDilden(dil)
  return { ad: metin['gk.ad'], eposta: metin['ku.eposta'], rol: metin['ca.rol'], kayit: metin['kh.c-kayit'], rolAdi: (kod) => rolAdi(metin, kod) }
}
