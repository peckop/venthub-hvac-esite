/**
 * Belge metin sözlüğü (DS `metin` kalıbı): bileşenler metin taşımaz, çağıran verir. Eksik anahtar `⟦anahtar⟧` basar.
 * Üretilmiş sözlükte aynı metin varsa `BELGE_SOZLUK_KARSILIGI` onu bağlar; kalan anahtarlar çağıranın `ek`idir.
 */
import type { Sozluk, SozlukAnahtari } from '@/i18n'

export const BELGE_ANAHTARLARI = [
  'bg.vd', 'bg.vkn', 'bg.tckn', 'bg.mersis', 'bg.sicil', 'bg.sayfa', 'bg.sayfa-etiket', 'bg.kapali-baslik', 'bg.kapali-not', 'bg.eksik-baslik', 'bg.eksik-not',
  'bg.alan-unvan', 'bg.alan-adres', 'bg.alan-vkn', 'bg.alan-vergi-dairesi', 'bg.alan-mersis',
  'bg.kalemler', 'bg.kalem-sayisi', 'bg.kalem-sayisi-kdvli', 'bg.kalem-adet', 'bg.sira', 'bg.kod', 'bg.urun', 'bg.mal-hizmet', 'bg.adet', 'bg.birim', 'bg.birim-adet', 'bg.birim-fiyat', 'bg.iskonto-kisa', 'bg.kdv', 'bg.tutar',
  'bg.ara-toplam', 'bg.mal-toplami', 'bg.iskonto', 'bg.net', 'bg.kdv-oran', 'bg.hesaplanan-kdv', 'bg.tevkifat', 'bg.kargo', 'bg.odenecek', 'bg.genel-toplam', 'bg.genel-toplam-buyuk', 'bg.yerel',
  'bg.bedel-dahil', 'bg.bedel-haric', 'bg.bedel-bedelsiz', 'bg.alternatif', 'bg.opsiyonel',
  'bg.kosullar', 'bg.gecerlilik', 'bg.odeme', 'bg.teslim', 'bg.teslim-sekli', 'bg.kosul-fiyat', 'bg.kosul-kur', 'bg.kosul-nakliye', 'bg.kosul-garanti', 'bg.banka', 'bg.iban-eksik', 'bg.vade',
  'bg.tarih', 'bg.para-birimi', 'bg.teslim-adresi', 'bg.fatura-adresi', 'bg.fatura-bilgisi', 'bg.proje', 'bg.bagli-belgeler',
  'bg.imza-kase', 'bg.kase-imza', 'bg.ad-tarih-imza', 'bg.ad-tarih-kase-imza', 'bg.musteri-kabulu', 'bg.mali-degil',
  'bg.pf-baslik', 'bg.pf-alt-baslik', 'bg.pf-no', 'bg.pf-ref', 'bg.siparis-no', 'bg.satici', 'bg.alici', 'bg.dayanak-teklif', 'bg.belge-niteligi', 'bg.pf-nitelik', 'bg.duzenleyen',
  'bg.tk-baslik', 'bg.tk-no', 'bg.iletim-tarihi', 'bg.muhatap', 'bg.revizyon-zinciri', 'bg.hazirlayan',
  'bg.tk4-baslik', 'bg.tk4-rev', 'bg.tk4-no', 'bg.tk4-tarih', 'bg.tk4-gecerlilik', 'bg.tk4-para', 'bg.musteri', 'bg.ilgili-kisi', 'bg.proje-satir', 'bg.tk4-bolum', 'bg.urun-teknik',
  'bg.kalem-bitti', 'bg.metin-bitti', 'bg.yaziyla', 'bg.kurus', 'bg.para-TRY', 'bg.para-USD', 'bg.para-EUR', 'bg.ticari-kosullar', 'bg.elle-degisiklik', 'bg.satici-paraf', 'bg.musteri-paraf', 'bg.dogrulama', 'bg.imza-ozet',
  'bg.hazirlayan-satici', 'bg.siparis-onayi-musteri', 'bg.kase-imza-alan', 'bg.tarih-bos', 'bg.yetkili-kase-imza', 'bg.cevrimici-onay', 'bg.kod-okut',
  'bg.sp-baslik', 'bg.sp-sahibi', 'bg.sp-ref', 'bg.sp-fiyat-notu', 'bg.sp-kabul-metni',
  'bg.sp-durum-taslak', 'bg.sp-durum-odeme-bekliyor', 'bg.sp-durum-acik', 'bg.sp-durum-kismi-sevk', 'bg.sp-durum-sevk-edildi', 'bg.sp-durum-faturalandi', 'bg.sp-durum-kapandi', 'bg.sp-durum-iptal',
  'bg.tk-durum-taslak', 'bg.tk-durum-gonderildi', 'bg.tk-durum-kabul', 'bg.tk-durum-kayip', 'bg.tk-durum-iptal', 'bg.tk-durum-suresi-doldu', 'bg.tk-durum-eski-surum',
  'bg.tk-kapanis-kayip', 'bg.tk-kapanis-iptal', 'bg.tk-kapanis-suresi-doldu', 'bg.tk-kapanis-eski-surum',
  'bg.tk-kabul-notu', 'bg.tk-kanal', 'bg.tk-toplam-notu', 'bg.tk-revizyon-metni', 'bg.tk-revizyon-ref', 'bg.tk-numarasiz',
  'bg.vade-ad', 'bg.aciklama', 'bg.belge',
  // Tahsilat makbuzu / ödeme dekontu
  'bg.th-baslik', 'bg.th-baslik-odeme', 'bg.th-alt', 'bg.th-alt-odeme', 'bg.th-ref', 'bg.th-ref-odeme', 'bg.th-makbuz-no', 'bg.th-dekont-no', 'bg.th-kur',
  'bg.th-taraf', 'bg.th-taraf-odeme', 'bg.th-tutar', 'bg.th-tutar-odeme', 'bg.th-yalniz', 'bg.th-tl', 'bg.th-odeme-bilgisi', 'bg.th-sekil',
  'bg.th-sekil-nakit', 'bg.th-sekil-havale', 'bg.th-sekil-kredi-karti', 'bg.th-sekil-cek', 'bg.th-sekil-senet', 'bg.th-hesap', 'bg.th-portfoy',
  'bg.th-cek-no', 'bg.th-cek-banka', 'bg.th-kesideci', 'bg.th-senet-no', 'bg.th-borclu', 'bg.th-odeme-yeri',
  'bg.th-kapatilan', 'bg.th-kapatilan-tutar', 'bg.th-tur-fatura', 'bg.th-tur-alis', 'bg.th-tur-iade',
  'bg.th-imza-sol', 'bg.th-imza-sol-odeme', 'bg.th-imza-sag', 'bg.th-imza-sag-odeme', 'bg.th-cizgi-sol', 'bg.th-cizgi-sag',
  'bg.th-birim-TRY', 'bg.th-alt-birim-TRY', 'bg.th-birim-USD', 'bg.th-alt-birim-USD', 'bg.th-birim-EUR', 'bg.th-alt-birim-EUR', 'bg.th-sifir',
  // Cari mutabakat
  'bg.cm-baslik', 'bg.cm-alt', 'bg.cm-ref', 'bg.cm-no', 'bg.cm-duzenleme', 'bg.cm-donem', 'bg.cm-sayin', 'bg.cm-giris', 'bg.cm-sure-gun', 'bg.cm-sure-en-kisa',
  'bg.cm-itibariyla', 'bg.cm-yon-borc', 'bg.cm-yon-alacak', 'bg.cm-yon-yok', 'bg.cm-hesap-ozeti', 'bg.cm-ozet', 'bg.cm-borc', 'bg.cm-alacak', 'bg.cm-bakiye',
  'bg.cm-b', 'bg.cm-a', 'bg.cm-devir', 'bg.cm-cevap', 'bg.cm-mutabik', 'bg.cm-mutabik-degil', 'bg.cm-tutar-yon', 'bg.cm-fark', 'bg.cm-gonderen', 'bg.cm-cevaplayan',
  // Satınalma belgeleri (mal kabul, sipariş, teklif isteği)
  'bg.br-adet', 'bg.br-paket', 'bg.br-koli', 'bg.sa-ad', 'bg.sa-adres', 'bg.sa-yetkili', 'bg.sa-eposta', 'bg.sa-tel', 'bg.sa-vergi-no', 'bg.sa-firma', 'bg.sa-vkn', 'bg.sa-tedarikci', 'bg.sa-aciklama', 'bg.sa-imza',
  'bg.gr-baslik', 'bg.gr-alt', 'bg.gr-ref', 'bg.gr-irs-no', 'bg.gr-irs-not', 'bg.gr-fis-no', 'bg.gr-ettn', 'bg.gr-depo-yeri', 'bg.gr-kabul-zamani', 'bg.gr-kabul-eden', 'bg.gr-po-no', 'bg.gr-po-tarih', 'bg.gr-tasiyici', 'bg.gr-son-durum', 'bg.gr-kismi', 'bg.gr-tam',
  'bg.gr-kalemler', 'bg.gr-satir', 'bg.gr-siparis', 'bg.gr-once', 'bg.gr-bu', 'bg.gr-red', 'bg.gr-acik', 'bg.gr-satir-say', 'bg.gr-adet-say', 'bg.gr-kabul-adet', 'bg.gr-kontrol', 'bg.gr-k1', 'bg.gr-k2', 'bg.gr-k3', 'bg.gr-k4', 'bg.gr-notlar', 'bg.gr-not-notu', 'bg.gr-depo', 'bg.gr-kontrol-eden', 'bg.gr-kanit',
  'bg.po-baslik', 'bg.po-alt', 'bg.po-ref', 'bg.po-no', 'bg.po-tarih', 'bg.po-termin', 'bg.po-alici', 'bg.po-teslim-yeri', 'bg.po-kalemler', 'bg.po-ozet', 'bg.po-miktar', 'bg.po-genel', 'bg.po-incoterms', 'bg.po-ambalaj', 'bg.po-ambalaj-metni', 'bg.po-belgeler', 'bg.po-belgeler-metni', 'bg.po-kabul', 'bg.po-kabul-metni', 'bg.po-durum',
  'bg.po-durum-draft', 'bg.po-durum-ordered', 'bg.po-durum-partially', 'bg.po-durum-received', 'bg.po-onaylayan', 'bg.po-ted-onay', 'bg.po-ted-onay-metni',
  'bg.rf-baslik', 'bg.rf-alt', 'bg.rf-ref', 'bg.rf-no', 'bg.rf-tarih', 'bg.rf-son-tarih', 'bg.rf-para', 'bg.rf-kime', 'bg.rf-kimden', 'bg.rf-giris', 'bg.rf-kalemler', 'bg.rf-satir', 'bg.rf-miktar', 'bg.rf-termin', 'bg.rf-moq', 'bg.rf-bos', 'bg.rf-not', 'bg.rf-belirtin',
  'bg.rf-i1-ad', 'bg.rf-i1', 'bg.rf-i2-ad', 'bg.rf-i2', 'bg.rf-i3-ad', 'bg.rf-i3', 'bg.rf-i4-ad', 'bg.rf-i4', 'bg.rf-i5-ad', 'bg.rf-i5', 'bg.rf-i6-ad', 'bg.rf-i6',
  'bg.rf-isteyen', 'bg.rf-ted-ref', 'bg.rf-ted-no', 'bg.rf-ted-gecerlilik',
  // Servis iş emri
  'bg.se-baslik', 'bg.se-ref', 'bg.se-no', 'bg.se-acilis', 'bg.se-plan', 'bg.se-tamamlanma', 'bg.se-yeri', 'bg.se-cihaz', 'bg.se-seri', 'bg.se-kurulum', 'bg.se-garanti', 'bg.se-garantide', 'bg.se-garanti-disi-bitti', 'bg.se-garanti-disi',
  'bg.se-ariza-baslik', 'bg.se-ariza', 'bg.se-yapilan', 'bg.se-parca', 'bg.se-toplam', 'bg.se-not-garanti', 'bg.se-not-ucretli', 'bg.se-teknisyen', 'bg.se-cizgi-teknisyen', 'bg.se-onay', 'bg.se-onay-metni',
  'bg.se-alt-garanti', 'bg.se-alt-ucretli', 'bg.se-durum-taslak', 'bg.se-durum-planlandi', 'bg.se-durum-sahada', 'bg.se-durum-tamamlandi', 'bg.se-durum-iptal', 'bg.se-garanti-satiri',
  // Sevk irsaliyesi
  'bg.sv-baslik', 'bg.sv-baslik-e', 'bg.sv-alt', 'bg.sv-alt-e', 'bg.sv-durum-taslak', 'bg.sv-durum-reddedildi', 'bg.sv-ref', 'bg.sv-no', 'bg.sv-duzenleme', 'bg.sv-sevk-tarih', 'bg.sv-saat', 'bg.sv-ettn', 'bg.sv-ettn-bekliyor', 'bg.sv-senaryo', 'bg.sv-kayit-no', 'bg.sv-bagli',
  'bg.sv-tur-teklif', 'bg.sv-tur-siparis', 'bg.sv-tur-irsaliye', 'bg.sv-tur-fatura', 'bg.sv-alici', 'bg.sv-sevk-adresi', 'bg.sv-tasima', 'bg.sv-tasiyici', 'bg.sv-plaka', 'bg.sv-sofor', 'bg.sv-koli',
  'bg.sv-tip-kara', 'bg.sv-tip-deniz', 'bg.sv-tip-hava', 'bg.sv-tip-demir', 'bg.sv-tip-posta', 'bg.sv-mallar', 'bg.sv-cinsi', 'bg.sv-gtip', 'bg.sv-mensei', 'bg.sv-ozet', 'bg.sv-notlar', 'bg.sv-dayanak', 'bg.sv-not', 'bg.sv-belge', 'bg.sv-belge-e', 'bg.sv-belge-kagit',
  'bg.sv-teslim-eden', 'bg.sv-teslim-alan', 'bg.sv-beyan', 'bg.sv-cizgi-eden', 'bg.sv-cizgi-alan', 'bg.sv-kare',
  // Tedarikçi uygunsuzluk raporu
  'bg.ur-baslik', 'bg.ur-alt', 'bg.ur-ref', 'bg.ur-no', 'bg.ur-tarih', 'bg.ur-acan', 'bg.ur-cevap', 'bg.ur-dayanak', 'bg.ur-mk-no', 'bg.ur-irs', 'bg.ur-kalemler', 'bg.ur-kaynak', 'bg.ur-gelen', 'bg.ur-kabul', 'bg.ur-neden', 'bg.ur-nitelik', 'bg.ur-bulgu', 'bg.ur-eylem', 'bg.ur-eylem-metni', 'bg.ur-acan-b', 'bg.ur-ted-cevap', 'bg.ur-ted-ref', 'bg.ur-onlem',
  'bg.ur-tip-eksik', 'bg.ur-tip-hasar', 'bg.ur-tip-yanlis', 'bg.ur-tip-teknik', 'bg.ur-tip-belge', 'bg.ur-tip-ambalaj', 'bg.ur-ey-degistir', 'bg.ur-ey-eksik', 'bg.ur-ey-iade-fatura', 'bg.ur-ey-iade-al', 'bg.ur-ey-belge',
  // E-fatura görünümü ve önizleme
  'bg.th-birim-GBP', 'bg.th-alt-birim-GBP',
  'bg.ef-tip-kagit', 'bg.ef-tip-earsiv', 'bg.ef-tip-temel', 'bg.ef-tip-ticari', 'bg.ef-baslik-kagit', 'bg.ef-baslik-earsiv', 'bg.ef-baslik-efatura',
  'bg.ef-fatura-no', 'bg.ef-ettn-bekliyor', 'bg.ef-irs-no', 'bg.ef-irs-tarih', 'bg.ef-alici', 'bg.ef-vergi-no', 'bg.ef-yurtdisi', 'bg.ef-vergi-dairesi', 'bg.ef-kalemler', 'bg.ef-aciklama', 'bg.ef-kdv-tutari',
  'bg.ef-istisna-satiri', 'bg.ef-istisna-eksik', 'bg.ef-tevkifat-satiri', 'bg.ef-ara', 'bg.ef-iskonto', 'bg.ef-matrah', 'bg.ef-vergili', 'bg.ef-tevkifat-toplam', 'bg.ef-yalniz',
  'bg.ef-notlar', 'bg.ef-sip', 'bg.ef-istisna', 'bg.ef-istisna-not', 'bg.ef-kodsuz', 'bg.ef-tevkifat', 'bg.ef-tevkifat-not', 'bg.ef-koli', 'bg.ef-internet', 'bg.ef-internet-ibare', 'bg.ef-web', 'bg.ef-araci', 'bg.ef-odeme-tarihi', 'bg.ef-tasiyan', 'bg.ef-gonderim', 'bg.ef-ifa', 'bg.ef-belge-kagit', 'bg.ef-belge-earsiv', 'bg.ef-belge-efatura',
  'bg.ef-iade', 'bg.ef-iade-ad', 'bg.ef-iade-adres', 'bg.ef-iade-imza', 'bg.ef-iade-cinsi', 'bg.ef-iade-miktar', 'bg.ef-iade-fiyat', 'bg.ef-iade-tutar',
  'bg.ef-ist-301', 'bg.ef-ist-302', 'bg.ef-ist-350', 'bg.ef-ist-351',
  'bg.ef-tvk-601', 'bg.ef-tvk-602', 'bg.ef-tvk-603', 'bg.ef-tvk-612', 'bg.ef-tvk-613', 'bg.ef-tvk-614', 'bg.ef-tvk-615', 'bg.ef-tvk-624', 'bg.ef-tvk-625', 'bg.ef-tvk-626', 'bg.ef-tvk-627',
  'bg.on-kayit-yok', 'bg.on-tur-yok', 'bg.on-veri-bozuk', 'bg.on-geri', 'bg.on-filigran', 'bg.on-not-bagsiz', 'bg.on-not-esitlenmedi',
  // Fiyat listesi
  'bg.fl-baslik', 'bg.fl-ref', 'bg.fl-ref-numarasiz', 'bg.fl-bayi', 'bg.fl-cari', 'bg.fl-no', 'bg.fl-grup', 'bg.fl-kapsam', 'bg.fl-kapsam-tum', 'bg.fl-fiyatlar',
  'bg.fl-kdv-dahil', 'bg.fl-kdv-haric', 'bg.fl-gecerlilik', 'bg.fl-kur', 'bg.fl-ozet', 'bg.fl-urunler', 'bg.fl-liste-fiyati', 'bg.fl-bayi-fiyati', 'bg.fl-adet', 'bg.fl-not',
] as const

export type BelgeAnahtar = (typeof BELGE_ANAHTARLARI)[number]
export type BelgeMetni = Readonly<Partial<Record<BelgeAnahtar, string | null>>>
export type BelgeM = (anahtar: BelgeAnahtar, degerler?: Record<string, string | number>) => string

export function belgeM(metin: BelgeMetni): BelgeM {
  return (anahtar, degerler) => {
    let s = metin[anahtar]
    if (s == null) return '⟦' + anahtar + '⟧'
    for (const ad in degerler) s = s.split('{' + ad + '}').join(String(degerler[ad]))
    return s
  }
}

/** Üretilmiş sözlükte aynı metni taşıyan anahtarlar (eşitlik testle sabit). */
export const BELGE_SOZLUK_KARSILIGI = {
  'bg.alici': 'bl.alici',
  'bg.bagli-belgeler': 'bl.bagli',
  'bg.birim': 'bl.birim',
  'bg.pf-baslik': 'bl.proforma',
  'bg.musteri': 'bl.taraf-musteri',
  'bg.tk-baslik': 'bl.tur-teklif',
  'bg.kalemler': 'bu.kalemler',
  'bg.proje': 'bu.ks-proje',
  'bg.banka': 'ca.b-banka',
  'bg.tutar': 'ca.m-tutar',
  'bg.tarih': 'ca.oz-tarih',
  'bg.para-birimi': 'ca.para',
  'bg.odeme': 'ck.a3',
  'bg.fatura-adresi': 'ck.fat-adres',
  'bg.kargo': 'ck.kargo',
  'bg.kdv': 'ck.kdv',
  'bg.ara-toplam': 'ds.bk-ara',
  'bg.kod': 'ds.kod',
  'bg.kosullar': 'ds.kosul-ince',
  'bg.adet': 'go.c-adet',
  'bg.urun': 'go.c-urun',
  'bg.ilgili-kisi': 'ak.ilgili',
} as const satisfies Partial<Record<BelgeAnahtar, SozlukAnahtari>>

/** Sunucuda: sözlükteki karşılıklar + çağıranın belgeye özel metinleri. */
export function belgeMetni(sozluk: Sozluk, ek: BelgeMetni = {}): BelgeMetni {
  const sonuc: Partial<Record<BelgeAnahtar, string>> = {}
  for (const [anahtar, kaynak] of Object.entries(BELGE_SOZLUK_KARSILIGI) as Array<[BelgeAnahtar, SozlukAnahtari]>) sonuc[anahtar] = sozluk[kaynak]
  return { ...sonuc, ...ek }
}
