import { LISTE_ANAHTARLARI, LISTE_ONEKLERI } from '@/components/panel/liste/metin'
import { sozluk } from '@/i18n'
import type { Dil } from '@/lib/dil'

import { UI_DURUMLARI, durumAnahtari, type UiDurum } from './durum'
import type { TeklifCsvMetni } from './csv'

/**
 * Panel › Satış › Teklifler sözlüğü (STS-141). Sayfa sunucu bileşenidir; istemciye YALNIZ bu anahtarlar gider (tam sözlük değil, kural 4).
 * Üretilmiş sözlükte hazır olan her metin o anahtara bağlıdır (`SOZLUK_ANAHTARLARI`: prototip `tk.*`, `bl.*`, `pj.*`...). Yalnız karşılığı OLMAYAN metinler
 * burada, kendi alanımızda, `tkl.*` adıyla durur (ortak `site-ek.ts`'e dokunulmaz; iki dilde birlikte, parite testi `metin.test.ts`'tedir).
 */
export const SOZLUK_ANAHTARLARI = [
  'pn.teklifler', 'tk.yeni', 'kh.csv', 't.liste', 'pu.henuz-acik-degil', 'pu.yukleniyor', 'sy.goruntuleme-yok',
  'tk.ozet', 'tk.gor-etiket', 'tk.gor-pano', 'tk.liste-bos-suzgec', 'bl.suzgec-temizle',
  'pn.anasayfa', 'pn.geri', 'tk.tt-gorunumler', 'tk.tt-durumlar', 'pj.tum-durumlar', 'tk.tt-t7', 'tk.tt-t30', 'tk.tt-ttum', 'lt.gorunum-sil', 'pj.durum',
  'tk.hz-baslik', 'tk.hz-tumu', 'tk.hz-acik', 'tk.hz-suresi', 'tk.hz-onay', 'tk.hz-siparise', 'tk.hz-dolacak', 'tk.hz-cevapsiz', 'tk.hz-kazanilan', 'tk.hz-kaybedilen', 'tk.hz-musterisiz', 'tk.hz-benim', 'tk.pano-s-eski', 'lt.gorunum-kaydet',
  'tk.tt-tarih', 'tk.tt-tumu', 'tk.tt-c-tarih', 'tk.tt-doldu', 'tk.tt-kar', 'tk.tt-kalemler','tk.tt-onizleme',
  'tk.tt-grup', 'tk.tt-onz-bos', 'tk.tt-net', 'tk.tt-gorusmeler',
  'tk.pano-gun', 'tk.pano-gecti', 'tk.pano-gecikti', 'tk.pano-gecikti-cevapsiz', 'tk.pano-gecikti-gecerlilik', 'tk.pano-gecikti-surec', 'tk.pano-o-kar',
  'tk.pano-kapali', 'tk.pano-n', 'tk.pano-kalem', 'tk.pano-musterisiz', 'tk.pano-cevapsiz-ipucu', 'tk.pano-pay', 'tk.pano-s-kar', 'tk.pano-sira',
  'tk.pano-bekle', 'tk.pano-bekle-ipucu',
  'so.s-kazanma', 'so.kisi-alt',
  'pj.t-no', 'pj.t-cari', 'pj.t-durum', 'pj.t-tutar', 'pj.t-vergisiz', 'lc.kdv', 'pj.t-tarih', 'pj.t-sorumlu', 'pj.t-revizyon', 'pj.proje', 'pj.t-teslim',
  'ta.gecerlilik_t', 'lc.musteri-ref', 'tk.genel', 'tk.satirlar', 'pn.ac',
  'bl.e-gonder', 'bl.e-kabul', 'bl.e-siparise', 'bl.e-revize', 'bl.e-kayip', 'bl.e-iptal', 'tk.sil',
  // Satır menüsü (prototip 184-190, durum eylemleri belge.js:28-39), Tablo özeti, çipler ve kâr (maliyet yetkisi) metinleri.
  'bl.e-hazirla', 'bl.e-onayla', 'bl.e-reddet', 'bl.e-kabul_taslak', 'bl.e-sure_doldu', 'bl.e-kalani_kapat', 'bl.e-is_emri_git', 'bl.e-geri_cek', 'bl.e-cogalt', 'tk.onizle', 'cp.y-not', 'cp.y-gorev',
  'tk.pano-rev', 'tk.say-toplam', 'tk.say-yok', 'tk.tt-gosterilen', 'dt.toplam', 'dt.toplam-para', 'pu.temizle', 'tk.k-oran', 'tk.tt-kar-aralik', 'tk.tt-kar18', 'tk.tt-kar20',
  'tk.toplu-pdf', 'tk.sorumlu-degistir', 'dt.disa-aktar',
  // Aşama B: "Nerede aransın" alanları, Pano (ekle düğmesi), sağ önizleme (maliyet) ve boş liste başlangıç kartları.
  'lt.a-musteri', 'lt.a-proje', 'lt.a-urun', 'lt.a-durum', 'lt.a-sorumlu', 'lt.a-ptur', 'lt.a-belge-no', 'lt.a-urun-kodu', 'tk.pano-ekle', 'tk.tt-maliyet',
  'nm.yazdir', 'nm.no-kopyala', 'nm.bag-kopyala', 'nm.kopyalandi',
  // Numara hücresi menüsü adları (prototip belge.js `noMenuOgeler`): satır menüsünün `bl.e-*` adlarından ayrı anahtarlar.
  'nm.cogalt', 'nm.revize', 'nm.sil', 'gp.tek',
  // Belge zinciri (zincir.ts): halka adları ve durum yazıları; eksik olunca düğmenin erişilebilir adı ile ipucu boş çıkıyordu (STS-156 ölçümü).
  'bl.tur-teklif', 'bl.tur-siparis', 'bl.tur-irsaliye', 'bl.tur-fatura', 'pn.mu-tahsilat', 'tk.z-tamam', 'tk.z-sirada', 'tk.z-bos', 'tk.z-bekliyor', 'tk.z-henuz', 'tk.z-bitti',
  'bk.teklif-baslik', 'bk.alt', 'bk.k-teklif-yeni', 'bk.k-teklif-yeni-m', 'bk.k-teklif-yeni-d', 'bk.k-talepten', 'bk.k-talepten-m', 'bk.k-talepten-d', 'bk.k-firsattan', 'bk.k-firsattan-m', 'bk.k-firsattan-d',
  ...UI_DURUMLARI.filter((d) => d !== 'is_emrine_dondu').map(durumAnahtari),
] as const

const YEREL = {
  tr: {
    'tkl.alt': 'Her teklif tek satır, son revizyonuyla. Satıra basınca hızlı bakış açılır.',
    'tkl.bos': 'Henüz teklif yok.',
    'tkl.okunamadi': 'Teklifler okunamadı. Liste boş değil, okuma başarısız oldu; biraz sonra yeniden deneyin.',
    'tkl.sorumlu-okunamadi': 'Sorumlu bilgisi okunamadı. Size atanmış teklif olmadığı anlamına gelmez; biraz sonra yeniden deneyin.',
    'tkl.kesildi': 'En yeni {n} teklif gösteriliyor; daha eskileri bu listede yok.',
    'tkl.kaynak': 'Kaynak',
    'tkl.kaynak-site': 'Site',
    'tkl.cip-kaldir': 'Süzgeci kaldır',
    'tkl.kopya-yok': 'Panoya kopyalanamadı: tarayıcı panoya erişime izin vermedi.',
    'tkl.sayac-toplam': 'Toplam {t}',
    'tkl.sayac-yok': 'Yok',
    'tkl.sayac-grup': 'İşi bekleyen teklifler',
    'tkl.csv-not': 'KVKK: Bu dosya müşteri adı (kişisel veri) içerir. Yalnız yetkili satış işleri için kullanın ve paylaşmayın. E-posta ve telefon dosyaya konmaz.',
    'tkl.csv-indi': 'CSV indirildi: {n} teklif.',
    'tkl.csv-kesildi': 'Liste yalnız en yeni tekliflerle sınırlı; süzgeç bunlar içinden uygulandı, daha eski teklifler dosyada yok ({n} satır).',
    'tkl.csv-hata-iz': 'Denetim izi yazılamadı; dosya verilmedi. Biraz sonra yeniden deneyin.',
    'tkl.csv-hata': 'Dosya hazırlanamadı. Biraz sonra yeniden deneyin.',
    'tkl.csv-hata-suzgec': 'Süzgeç tanınmadı; dosya verilmedi. Süzgeci temizleyip yeniden deneyin.',
    'tkl.csv-hata-secim': 'Seçim tanınmadı; dosya verilmedi. Seçimi yenileyip yeniden deneyin.',
    'tkl.csv-cok-secim': 'Tek seferde en çok 500 teklif dışa aktarılır; seçimi daraltın.',
    'tkl.csv-secim-eksik': '{n} seçili tekliften {m} tanesi dosyaya girdi (okunamayan ya da bu firmaya ait olmayan kayıtlar girmez).',
    'tkl.csv-suzgec-tasinamaz': 'Bu sütun süzgeci dosyaya aktarılamaz; dosya eksik olmasın diye indirme kapalı. Süzgeci temizleyin.',
    'tkl.csv-yetkisiz': 'Bu dosyayı indirme yetkiniz yok.',
    'tkl.csv-ag': 'Bağlantı kesildi; dosya indirilmedi.',
    'tkl.acik-degil-not': 'Yazan işlemler bu ekranda henüz açık değil; liste yalnız okunur.',
    'tkl.musteri': 'Müşteri',
    'tkl.para': 'Para birimi',
    'tkl.d-is_emrine_dondu': 'İş emrine döndü',
    'tkl.gor-takvim': 'Takvim',
    'tkl.ara': 'Teklif no, cari, ürün, durum',
    'tkl.belgeleri-goster': 'belgeleri göster',
    // Tekil kayıtlar (İngilizcede "1 line"; Türkçede çoğul biçimi yoktur, aynı metin). `doldurSayili`, n = 1 iken bunları kullanır.
    'tkl.kalem-tek': '{n} kalem',
    'tkl.teklif-tek': '{n} teklif',
    'tkl.ozet-tek': '{n} teklif · {a} açık · süzgece uyan {b}',
    'tkl.gosterilen-tek': '{n} tekliften {m} tanesi gösteriliyor',
    'tkl.csv-indi-tek': 'CSV indirildi: {n} teklif.',
    'tkl.csv-secim-eksik-tek': '{n} seçili tekliften {m} tanesi dosyaya girdi (okunamayan ya da bu firmaya ait olmayan kayıtlar girmez).',
    'tkl.sorumlu-not-tek': 'Seçili {n} teklife aynı sorumlu atanır.',
    'tkl.sorumlu-yapildi-tek': '{n} teklifin sorumlusu: {a}.',
    'tkl.sorumlu-h-kismi-tek': '{n} teklife atandı, {h} teklife atanamadı. Yeniden deneyin.',
    // Sorumlu değiştir paneli (STS-154; prototip tk.sorumlu-* / tk.m-sorumlu yazıları AYNEN; paylaşılan sözlükte yok, anahtarın sahibi Tasarım: aşağıdakiler bu ekranın yerel yazılarıdır).
    'tkl.sorumlu-ata': 'Ata',
    'tkl.sorumlu-vazgec': 'Vazgeç',
    'tkl.sorumlu-alan': 'Sorumlu',
    'tkl.sorumlu-sec': 'Sorumlu seçin',
    'tkl.sorumlu-not': 'Seçili {n} teklife aynı sorumlu atanır.',
    'tkl.sorumlu-yapildi': '{n} teklifin sorumlusu: {a}.',
    'tkl.sorumlu-aday-yok': 'Atanabilecek kişi bulunamadı.',
    'tkl.sorumlu-okunamadi-kisi': 'Kişi listesi okunamadı; biraz sonra yeniden deneyin.',
    'tkl.sorumlu-h-yetkisiz': 'Teklif sorumlusunu değiştirme yetkiniz yok.',
    'tkl.sorumlu-h-teklif-yok': 'Bir teklif bulunamadı (silinmiş olabilir). Sayfayı yenileyip yeniden deneyin.',
    'tkl.sorumlu-h-hedef': 'Seçilen kişi artık bu firmanın personeli değil. Başka bir kişi seçin.',
    'tkl.sorumlu-h-ag': 'Bağlantı kesildi; sorumlu atanmadı. Yeniden deneyin.',
    'tkl.sorumlu-h-genel': 'Sorumlu atanamadı. Biraz sonra yeniden deneyin.',
    'tkl.sorumlu-h-kismi': '{n} teklife atandı, {h} teklife atanamadı. Yeniden deneyin.',
  },
  en: {
    'tkl.alt': 'Each quote is one row, at its latest revision. Press a row for a quick look.',
    'tkl.bos': 'No quotes yet.',
    'tkl.okunamadi': 'Quotes could not be read. The list is not empty, the read failed; try again shortly.',
    'tkl.sorumlu-okunamadi': 'Owner information could not be read. This does not mean no quotes are assigned to you; try again shortly.',
    'tkl.kesildi': 'Showing the newest {n} quotes; older ones are not in this list.',
    'tkl.kaynak': 'Source',
    'tkl.kaynak-site': 'Site',
    'tkl.cip-kaldir': 'Remove filter',
    'tkl.kopya-yok': 'Could not copy to the clipboard: the browser did not allow clipboard access.',
    'tkl.sayac-toplam': 'Total {t}',
    'tkl.sayac-yok': 'None',
    'tkl.sayac-grup': 'Quotes waiting on you',
    'tkl.csv-not': 'KVKK: This file contains customer names (personal data). Use it only for authorised sales work and do not share it. E-mail and phone are not included.',
    'tkl.csv-indi': 'CSV downloaded: {n} quotes.',
    'tkl.csv-kesildi': 'The list is limited to the newest quotes; the filter was applied within them, older quotes are not in the file ({n} rows).',
    'tkl.csv-hata-iz': 'The audit record could not be written; no file was provided. Try again shortly.',
    'tkl.csv-hata': 'The file could not be prepared. Try again shortly.',
    'tkl.csv-hata-suzgec': 'The filter was not recognised; no file was provided. Clear the filter and try again.',
    'tkl.csv-hata-secim': 'The selection was not recognised; no file was provided. Refresh the selection and try again.',
    'tkl.csv-cok-secim': 'At most 500 quotes can be exported at once; narrow the selection.',
    'tkl.csv-secim-eksik': '{m} of {n} selected quotes were included in the file (records that could not be read or do not belong to this company are left out).',
    'tkl.csv-suzgec-tasinamaz': 'This column filter cannot be carried into the file; the download is off so the file is not incomplete. Clear the filter.',
    'tkl.csv-yetkisiz': 'You do not have permission to download this file.',
    'tkl.csv-ag': 'Connection lost; the file was not downloaded.',
    'tkl.acik-degil-not': 'Actions that write are not open on this screen yet; the list is read-only.',
    'tkl.musteri': 'Customer',
    'tkl.para': 'Currency',
    'tkl.d-is_emrine_dondu': 'Converted to work order',
    'tkl.gor-takvim': 'Calendar',
    'tkl.ara': 'Quote no, account, product, status',
    'tkl.kalem-tek': '{n} line',
    'tkl.teklif-tek': '{n} quote',
    'tkl.ozet-tek': '{n} quote · {a} open · {b} match the filter',
    'tkl.gosterilen-tek': 'Showing {m} of {n} quote',
    'tkl.csv-indi-tek': 'CSV downloaded: {n} quote.',
    'tkl.csv-secim-eksik-tek': '{m} of {n} selected quote was included in the file (records that could not be read or do not belong to this company are left out).',
    'tkl.sorumlu-not-tek': 'The same owner is assigned to {n} selected quote.',
    'tkl.sorumlu-yapildi-tek': 'Owner of {n} quote: {a}.',
    'tkl.sorumlu-h-kismi-tek': 'Assigned to {n} quote; {h} could not be assigned. Try again.',
    'tkl.belgeleri-goster': 'show documents',
    'tkl.sorumlu-ata': 'Assign',
    'tkl.sorumlu-vazgec': 'Cancel',
    'tkl.sorumlu-alan': 'Owner',
    'tkl.sorumlu-sec': 'Select owner',
    'tkl.sorumlu-not': 'The same owner is assigned to {n} selected quotes.',
    'tkl.sorumlu-yapildi': 'Owner of {n} quotes: {a}.',
    'tkl.sorumlu-aday-yok': 'No one is available to assign.',
    'tkl.sorumlu-okunamadi-kisi': 'The list of people could not be read; try again shortly.',
    'tkl.sorumlu-h-yetkisiz': 'You are not allowed to change the quote owner.',
    'tkl.sorumlu-h-teklif-yok': 'A quote was not found (it may have been deleted). Refresh the page and try again.',
    'tkl.sorumlu-h-hedef': 'The selected person is no longer staff of this company. Choose someone else.',
    'tkl.sorumlu-h-ag': 'Connection lost; the owner was not assigned. Try again.',
    'tkl.sorumlu-h-genel': 'The owner could not be assigned. Try again shortly.',
    'tkl.sorumlu-h-kismi': 'Assigned to {n} quotes; {h} could not be assigned. Try again.',
  },
} as const satisfies Record<Dil, Record<string, string>>

export const YEREL_ANAHTARLAR = Object.keys(YEREL.tr)
export const YEREL_METINLER = YEREL

export type TeklifMetni = Readonly<Record<string, string>>

/** SUNUCU: istemciye giden sözlük parçası yalnız bu ekranın anahtarlarıdır, tam sözlük değil. Eksik sabit anahtar sessizce boş kalmaz (hata). */
export function teklifMetniDilden(dil: Dil): TeklifMetni {
  const kaynak: Readonly<Record<string, string>> = sozluk(dil)
  const metin: Record<string, string> = {}
  for (const a of SOZLUK_ANAHTARLARI) {
    const deger = kaynak[a]
    if (deger === undefined || deger === '') throw new Error(`teklif metni: sözlük anahtarı eksik: ${a}`)
    metin[a] = deger
  }
  // Panel liste kalıbının kendi anahtarları (TSR-258) ve DS önekleri (DataTable, ListToolbar, Panel).
  for (const a of LISTE_ANAHTARLARI) metin[a] = kaynak[a] ?? metin[a] ?? ''
  for (const [a, d] of Object.entries(kaynak)) if (LISTE_ONEKLERI.some((o) => a.startsWith(o))) metin[a] = d
  Object.assign(metin, YEREL[dil])
  return metin
}

export function csvMetniDilden(dil: Dil): TeklifCsvMetni {
  const m = teklifMetniDilden(dil)
  return {
    no: m['pj.t-no'] ?? '',
    revizyon: m['pj.t-revizyon'] ?? '',
    musteri: m['tkl.musteri'] ?? '',
    durum: m['pj.t-durum'] ?? '',
    genel: m['pj.t-tutar'] ?? '',
    vergisiz: m['pj.t-vergisiz'] ?? '',
    para: m['tkl.para'] ?? '',
    gecerlilik: m['ta.gecerlilik_t'] ?? '',
    tarih: m['pj.t-tarih'] ?? '',
    kvkkNotu: m['tkl.csv-not'] ?? '',
    durumAdi: (d: UiDurum) => m[durumAnahtari(d)] ?? d,
  }
}
