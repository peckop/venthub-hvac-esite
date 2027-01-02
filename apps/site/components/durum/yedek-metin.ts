/**
 * Durum sayfalarının (hata, yükleniyor) YEDEK metni. Normal yol sözlüktür (`durum-metni-dilden.ts`, sunucuda); bu tablo yalnız
 * sözlüğün ulaşamadığı yerde kullanılır: kök düzenin kendisi çöktüğünde (`app/global-error.tsx`, düzen yok) ve bağlam sağlayıcısı
 * olmayan bir ağaçta. İstemci dosyası sözlüğe doğrudan ulaşamaz (INV-YENI-SITE-SOZLUK-3), bu yüzden sabit ve küçüktür.
 * Değerler `tx.hataB`, `tx.hataM`, `tx.tekrar`, `tx.bildir`, `tx.hataKod`, `ds.konum-hata`, `tx.yukleniyor`, `ds.konum-yuk`,
 * `tx.e_anasayfa` sözlük satırlarıyla aynıdır; eşliği `durum.test.tsx` ölçer.
 */
export interface DurumMetni {
  dil: 'tr' | 'en'
  hataBaslik: string
  hataGovde: string
  tekrar: string
  bildir: string
  hataKodu: string
  konumHata: string
  yukleniyor: string
  konumYukleniyor: string
  anasayfa: string
  anasayfaAdresi: string
  /** Destek sayfası (rota tablosundan); yoksa `null` ve "Sorunu bildir" çizilmez. */
  destekAdresi: string | null
  /** SectionRail'in kısa sözcükleri (konum katlama): ds.konum-gizli-seviyeler, ds.bolumler, ds.diger-n, tx.e_konumN. */
  serit: Record<string, string>
}

/** Hata kodu yer tutucusu (prototip Durum.dc.html: `hataKod` verilmezse "VH-ERR-0000"). */
export const HATA_KODU_YER_TUTUCU = 'VH-ERR-0000'

export const YEDEK_METIN: Record<'tr' | 'en', DurumMetni> = {
  tr: {
    dil: 'tr',
    hataBaslik: 'Sayfa şu an yüklenemedi',
    hataGovde: 'Sunucudan cevap gelmedi. Girdileriniz ve teklif listeniz kayboldu değil; yeniden deneyin.',
    tekrar: 'Yeniden dene',
    bildir: 'Sorunu bildir',
    hataKodu: 'Hata kodu',
    konumHata: 'Bir sorun oluştu',
    yukleniyor: 'Modeller yükleniyor…',
    konumYukleniyor: 'Yükleniyor',
    anasayfa: 'Anasayfa',
    anasayfaAdresi: '/tr',
    destekAdresi: null,
    serit: {},
  },
  en: {
    dil: 'en',
    hataBaslik: 'This page could not be loaded',
    hataGovde: 'The server did not respond. Your inputs and quote list are not lost; please try again.',
    tekrar: 'Try again',
    bildir: 'Report the problem',
    hataKodu: 'Error code',
    konumHata: 'Something went wrong',
    yukleniyor: 'Loading models…',
    konumYukleniyor: 'Loading',
    anasayfa: 'Home',
    anasayfaAdresi: '/en',
    destekAdresi: null,
    serit: {},
  },
}
