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
