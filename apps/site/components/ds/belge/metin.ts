/**
 * Belge metin sözlüğü (DS `metin` kalıbı): bileşenler metin taşımaz, çağıran verir. Eksik anahtar `⟦anahtar⟧` basar.
 * Üretilmiş sözlükte aynı metin varsa `BELGE_SOZLUK_KARSILIGI` onu bağlar; kalan anahtarlar çağıranın `ek`idir.
 */
import type { Sozluk, SozlukAnahtari } from '@/i18n'

export const BELGE_ANAHTARLARI = [
  'bg.vd', 'bg.vkn', 'bg.tckn', 'bg.mersis', 'bg.sicil', 'bg.sayfa', 'bg.kapali-baslik', 'bg.kapali-not', 'bg.eksik-baslik', 'bg.eksik-not',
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
