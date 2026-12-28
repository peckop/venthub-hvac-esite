/**
 * Talepler sayfasının istemci metni (STS-47). Bu dosya `@/i18n` içe ALMAZ (istemci bileşeni tam sözlüğü taşımaz, kural 4):
 * sunucu, `app/[lang]/(panel)/panel/talepler/metin-dilden.ts` ile yalnız bu anahtarları ve öneklerini seçip verir.
 * Anahtarların hepsi ÜRETİLMİŞ sözlükte vardır; yalnız `talep.*` anahtarları `i18n/sozluk/site-ek.ts`'tedir.
 */

/** Sayfa ve liste bileşeninin kullandığı tek tek anahtarlar. */
export const TALEP_ANAHTARLARI = [
  // sayfa
  'pn.talepler', 'pn.anasayfa', 'pn.geri', 'tl.alt', 'tl.ekle', 'tl.bos', 'tl.bos-yeni',
  'pu.henuz-acik-degil', 'talep.okunamadi', 'talep.yetkisiz', 'talep.kesildi', 'talep.suzgec-bos', 'bl.suzgec-temizle',
  'talep.imha.hic-kosmadi', 'talep.imha.gecikti', 'talep.imha.eksik', 'talep.imha.olculemedi',
  // boş durum başlangıç kartları (STS-133; prototip PanelTalepler.dc.html:17): düğme adları `tl.ekle`, `bk.k-site-satis-d`, `bk.k-teklif-yeni-d`
  'bk.talep-baslik', 'bk.alt', 'bk.k-talep-yeni', 'bk.k-talep-yeni-m', 'bk.k-site-satis', 'bk.k-site-satis-m', 'bk.k-site-satis-d', 'bk.k-teklif-yeni', 'bk.k-teklif-yeni-m', 'bk.k-teklif-yeni-d',
  // tablo ve süzgeç
  'tl.c-kim', 'tl.c-kaynak', 'tl.c-urun', 'tl.c-durum', 'tl.c-tarih', 'tl.durum', 'tl.o-tur', 'isv.s-hepsi', 'lk.suzgec', 'ms.p-kayit-n', 't.ara-2',
  // araç çubuğu açılırları (STS-125; prototip PanelTalepler.dc.html:92-95) ve satır menüsü: Bölüm ▾ Tür ▾ ve "Talebi aç"
  'tl.o-bolum', 'pn.g-satis', 'tkp.hepsi', 'pf.g-hepsi', 'tl.e-ac',
  // durum, kaynak, tür, ret nedeni
  'tl.d-alindi', 'tl.d-teklif_hazirlaniyor', 'tl.d-teklif_gonderildi', 'tl.d-reddedildi', 'bl.d-kapandi', 'tl.d-cevaplandi', 'tl.d-servise_dondu', 'tk.tt-gorunumler',
  'tl.k-site', 'tl.k-eposta', 'tl.k-telefon', 'tl.k-whatsapp', 'tl.k-fuar',
  'tl.t-teklif', 'talep.t-geri-arama',
  'tl.r-stok-yok', 'tl.r-kapsam-disi', 'tl.r-fiyat', 'tl.r-mukerrer', 'tl.r-cevap-yok', 'tl.r-diger',
  // çekmece
  'tl.baslik-talep', 'tl.o-kaynak', 'tl.o-tarih', 'tl.o-kisi', 'tl.o-iletisim', 'tl.o-proje', 'tl.o-prj-durum', 'tl.o-kanal', 'tl.o-zaman',
  'tl.o-uygulama', 'tl.o-ihtiyac', 'tl.o-not', 'tl.o-red', 'tl.urunler', 'tl.urun-yok', 'tl.cevir', 'tl.reddet',
  'tl.o-izin', 'tl.izin-var', 'tl.izin-yok', 'tl.cari',
  'tf.zaman-hemen', 'tf.zaman-1ay', 'tf.zaman-3ay', 'tf.zaman-belirsiz',
  'ds.teklif-evet-proje-var', 'ds.teklif-mevcut-binada-degisiklik', 'ds.teklif-henuz-proje-yok',
  'ds.teklif-cok-sessiz-olmali', 'ds.teklif-normal', 'ds.teklif-onemli-degil', 'ds.teklif-bilmiyorum',
  'tf.kanal-eposta', 'tf.kanal-tel', 'tf.kanal-wa',
  'ds.teklif-yapi-sahibi-son-kullanici', 'ds.teklif-mekanik-muteahhit', 'ds.teklif-proje-danismanlik-firmasi',
  'ds.teklif-bayi-satici', 'ds.teklif-tesis-bina-yonetimi', 'ds.teklif-diger',
  // DS bileşenlerinin kendi anahtarları (Pagination, RecordPeek, Panel)
  'ds.onceki-sayfa', 'ds.sayfa-n', 'ds.sonraki-sayfa', 't.sayfalar', 't.kapat', 't.vazgec', 't.sutunlar',
  'pn.ac', 'pn.bagli', 'pn.onceki',
] as const

/** DataTable (`dt.*`), ListToolbar (`lt.*`) ve Panel (`pnl.*`) sözlüklerini bütün olarak ister. */
export const TALEP_ONEKLERI = ['dt.', 'lt.', 'pnl.'] as const

/** Sabit anahtarlar: her biri her zaman bir metindir (`talepMetniDilden` eksik anahtarı boş metinle doldurur), bu yüzden okuyan yerde `?? ''` gerekmez. */
export type TalepSabitMetni = Readonly<Record<(typeof TALEP_ANAHTARLARI)[number], string>>

/** Sabit anahtarlar (kesin tür) + `liste.*`/önek anahtarları (dinamik: dizinle okunur, boş olabilir). */
export type TalepMetni = TalepSabitMetni & Readonly<Record<string, string>>

/** Tür koruyucusu: sabit anahtarların hepsi dolu bir metin mi (dönüşüm `as` yerine ölçümle). */
export function talepMetniTamMi(metin: Readonly<Record<string, string>>): metin is TalepMetni {
  return TALEP_ANAHTARLARI.every((anahtar) => typeof metin[anahtar] === 'string')
}
