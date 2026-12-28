/**
 * Üretilmiş sözlüğün DÜZELTME KATMANI (ALT-275): prototipteki metin bir kurala (mevzuat, muhasebe) aykırıysa doğrusu
 * burada durur, `sozluk(dil)` onu üretilmiş değerin üstüne yazar (`i18n/index.ts`).
 *
 * Neden burada, üretilmiş dosyada değil: `tr.ts` ve `en.ts` prototipten ÜRETİLİR (`scripts/sozluk-birlestir.mjs`), elle
 * düzenlenmez; yeniden üretim elle düzeltmeyi siler. Doğru yer prototip kaynağıdır; kaynak düzelene kadar düzeltme
 * burada yaşar ve kaynak düzelince buradan silinir (katman zamanla boşalır).
 *
 * Kurallar (ölçen test: `i18n/duzeltme.test.ts`, INV-YENI-SITE-SOZLUK-4):
 *  1. Her satır, düzelttiği KAYNAK değerini aynen taşır (`kaynak.tr`, `kaynak.en`). Üretilmiş sözlükteki değer bundan
 *     farklıysa test kırmızıdır: prototip değişmiştir, düzeltme ya gereksizdir ya da yeni metne göre yeniden yazılmalıdır.
 *     `kaynak: null` = anahtar prototipte YOK, katman ekler; prototip aynı anahtarı eklerse test kırmızıdır.
 *  2. Her satırın dayanağı yazılıdır (`dayanak`: kural dosyası ve bölüm) ve kartı (`kart`).
 *  3. `yasak` listesindeki ifadeler düzeltilmiş metinde geçemez (kuralın "yazılmaz" dediği cümleler).
 *  4. TR ve EN birlikte düzeltilir; boş değer yok; site-ek anahtarlarıyla kesişmez.
 */

interface Ikili<T> {
  readonly tr: T
  readonly en: T
}

export interface SozlukDuzeltmesi {
  /** Üretilmiş sözlükteki (prototipten gelen) değer; null = anahtar prototipte yok, katman ekler. */
  readonly kaynak: Ikili<string> | null
  /** Düzeltilmiş metin. */
  readonly deger: Ikili<string>
  /** Düzeltilmiş metinde geçmemesi gereken ifadeler (dile göre, büyük-küçük harf duyarsız). */
  readonly yasak: Ikili<readonly string[]>
  /** Kuralın dayanağı (dosya ve bölüm). */
  readonly dayanak: string
  /** Düzeltmeyi getiren Kanban kartı. */
  readonly kart: string
}

const MUHASEBE_EFATURA_IPTAL_EK =
  'Muhasebe kuralı: kural-notlari/banka-ekstre-ve-efatura-iptal-2026-12-11.md §5 ve Muhasebe doğrulaması 11.12.2026 (e-Arşiv Kılavuzu V1.1 s.5 ve s.9; e-Fatura Kılavuzu V1.2 s.5-6, yayım 03.01.2025, erişim 11.12.2026; defter B-18, B-23, B-29)'

export const DUZELTMELER = {
  // ALT-479 (27 Aralık): prototip güncel bölmesi `tk.h-iptal-sure`, `eb.sure-bitti-earsiv` ve `ga.n-gib8` için Muhasebe düzeltmesini
  // kaynağında taşıyor (metin bayt bayt aynı); bu üç satır kaynak düzeldiği için katmandan silindi (kural: katman zamanla boşalır).
  // İade faturasını alıcı düzenler, yalnız mal iadesinde; IADE tipi TICARIFATURA profilinde reddedilir.
  // ALT-479: prototip bu anahtarı yeniden yazdı (internet satışı / gider pusulası ayrımı); Muhasebe metni yeni kaynağa göre değerlendirene dek
  // mevcut düzeltilmiş metin korunur (görünen yazı değişmedi). Karar OPS → Muhasebe.
  'ga.n-iade': {
    kaynak: {
      tr: 'Malı geri gönderen müşteri KDV mükellefiyse iade faturasını o düzenler, siz alış olarak kaydedersiniz; nihai tüketiciyse siz gider pusulası düzenlersiniz (internet satışında e-Arşiv faturasının iade bölümü doldurulmuşsa o belge yeter).',
      en: 'If the customer returning the goods is VAT-registered, they issue the return invoice and you record it as a purchase; if they are a final consumer, you issue an expense voucher (for an internet sale, a filled-in return section on the e-Archive invoice is enough).',
    },
    deger: {
      tr: 'Kesilmiş e-Belge değiştirilemez; mal iadesi varsa iade faturasını alıcı düzenler, başka bir düzeltme için mali müşavirinize danışın.',
      en: 'An issued e-Document cannot be changed; if goods are returned, the buyer issues the return invoice; for any other correction, consult your accountant.',
    },
    yasak: { tr: ['iade faturasıyla düzeltilir'], en: ['corrected with a return invoice'] },
    dayanak: MUHASEBE_EFATURA_IPTAL_EK,
    kart: 'ALT-275',
  },
  // Ana sayfada telefon arama kutusu 375 px'te ~140 px yazı alanı verir (kutu 198 px: simge 22, dolgu 2×14, aralık 8); 20 karakter 150 px, üç nokta ile kesiliyordu.
  'ds.arama-ph-kisa': {
    kaynak: { tr: 'Model, kod veya ürün', en: 'Model, code or product' },
    deger: { tr: 'Model, kod, ürün', en: 'Model, code, item' },
    yasak: { tr: [], en: [] },
    dayanak: 'URN-422 (6): TASARIM 28 Aralık vitrin düzen bakışı, 375 px ana sayfa arama kutusu yer tutucusu 150 > 140 px; prototipte yer tutucu hiç kısaltılmamış (uzun metin üç nokta ile kesilir)',
    kart: 'URN-422',
  },
  // Telefon arama kutusunda dönen örnekler aynı ~140 px yazı alanında gösterilir; masaüstünde uzun "Örn. …" hâli sığar ve prototipteki gibi kalır.
  // Kısa hâl yalnız telefonda (`bant-arama.tsx`, `mobil`), en çok 18 karakter; yeni anahtarlar, `ds.arama-ornek-1..3` dokunulmaz.
  'ds.arama-ornek-kisa-1': {
    kaynak: null,
    deger: { tr: 'Ø125 kanal fanı', en: 'Ø125 duct fan' },
    yasak: { tr: [], en: [] },
    dayanak: 'URN-422: OPS 28 Aralık, telefon arama kutusu dönen örnekler en çok 18 karakter (375 px, ~140 px yazı alanı); prototipte aynı kusur, prototip paketine yazıldı',
    kart: 'URN-422',
  },
  'ds.arama-ornek-kisa-2': {
    kaynak: null,
    deger: { tr: 'VRT-17161', en: 'VRT-17161' },
    yasak: { tr: [], en: [] },
    dayanak: 'URN-422: OPS 28 Aralık, telefon arama kutusu dönen örnekler en çok 18 karakter (375 px)',
    kart: 'URN-422',
  },
  'ds.arama-ornek-kisa-3': {
    kaynak: null,
    deger: { tr: '60 m² ofis fanı', en: '60 m² office fan' },
    yasak: { tr: [], en: [] },
    dayanak: 'URN-422: OPS 28 Aralık, telefon arama kutusu dönen örnekler en çok 18 karakter (375 px)',
    kart: 'URN-422',
  },
  // Ticari faturada GİB'de iptal yoktur; iptal alıcının ret yanıtıyla olur (e-Fatura Kılavuzu V1.2 s.5-6).
  // Çerez bandı yer adı vermez: telefonda alt bilgi çizilmez, "Çerez tercihleri" tam ekran menüdedir (site-alt-bant.tsx).
  't.site-calismasi-icin-gerekli-kayitlari-tarayicini': {
    kaynak: {
      tr: 'Site, çalışması için gerekli kayıtları tarayıcınıza yazar. Ölçüm isteğe bağlıdır; seçiminizi altbilgideki “Çerez tercihleri” bağlantısından istediğiniz zaman değiştirebilirsiniz.',
      en: 'The site writes the records it needs to work to your browser. Measurement is optional; you can change your choice at any time from the “Cookie preferences” link in the footer.',
    },
    deger: {
      tr: 'Site, çalışması için gerekli kayıtları tarayıcınıza yazar. Ölçüm isteğe bağlıdır; seçiminizi “Çerez tercihleri” bağlantısından istediğiniz zaman değiştirebilirsiniz.',
      en: 'The site writes the records it needs to work to your browser. Measurement is optional; you can change your choice at any time from the “Cookie preferences” link.',
    },
    yasak: { tr: ['altbilgi'], en: ['footer'] },
    dayanak: 'OPS kararı 12.12.2026: metin her ekran genişliğinde doğru olmalı, yer adı verilmez',
    kart: 'TSR-110',
  },
  // Mağaza ayarları seçenek adları "Yalnız satış" ve "Teklif ve satış"; not "Satış" / "İkisi" diyordu, ekranda hiçbir seçenek bu adı taşımıyor.
  'ma.teklif-not': {
    kaynak: {
      tr: 'Site şu an yalnız teklif alıyor. Ödeme ve kargo ayarları "Satış" ya da "İkisi" seçilince açılır.',
      en: 'The site currently only takes quote requests. Payment and shipping settings open when "Sales" or "Both" is chosen.',
    },
    deger: {
      tr: 'Site şu an yalnız teklif alıyor. Ödeme ve kargo ayarları "Yalnız satış" ya da "Teklif ve satış" seçilince açılır.',
      en: 'The site currently only takes quote requests. Payment and shipping settings open when "Sales only" or "Quotes and sales" is chosen.',
    },
    yasak: { tr: ['"İkisi"'], en: ['"Both"'] },
    dayanak: 'Ekrandaki seçenek adlarıyla (ma.kip-satis, ma.kip-ikisi) tutarlılık; OPS isteği 25.12.2026',
    kart: 'TSR-263',
  },
  // Menü kaydetme yolu yokken "Kaydedince bu liste geçerli olur" yanlış söz verir; kayıt açılınca (Menüler yazma işi) kaynak ve bu satır birlikte güncellenir.
  'mn.varsayilanda': {
    kaynak: {
      tr: 'Henüz kaydedilmiş menü yok; sitede varsayılan bağlantılar görünüyor. Kaydedince bu liste geçerli olur.',
      en: 'No saved menu yet; the site shows the default links. Once saved, this list takes effect.',
    },
    deger: {
      tr: 'Henüz kaydedilmiş menü yok; sitede varsayılan bağlantılar görünüyor.',
      en: 'No saved menu yet; the site shows the default links.',
    },
    yasak: { tr: ['kaydedince'], en: ['once saved'] },
    dayanak: 'Yazma yolu açık değilken söz verilmez; OPS isteği 25.12.2026',
    kart: 'TSR-263',
  },
  // ALT-479: prototip artık `sy.oldu-kupon`u "{k} kaydedildi." diye taşıyor (kupon kodu yer tutucusu); kupon ekranı (`kuponlar/metin-dilden.ts`) bu
  // anahtarı düz metin olarak veriyor ve {k}'yi doldurmuyor, ekranda "{k} kaydedildi." çıkardı. Çağıran yer tutucuyu doldurana (Satış) dek önceki metin korunur.
  'sy.oldu-kupon': {
    kaynak: { tr: '{k} kaydedildi.', en: '{k} saved.' },
    deger: { tr: 'Kupon kaydedildi.', en: 'Coupon saved.' },
    yasak: { tr: ['{k}'], en: ['{k}'] },
    dayanak: 'Çağıran yer tutucuyu doldurmuyor (app/[lang]/(panel)/panel/kuponlar/metin-dilden.ts:106); görünen metin değişmesin diye korundu',
    kart: 'ALT-479',
  },
} as const satisfies Readonly<Record<string, SozlukDuzeltmesi>>

export type DuzeltmeAnahtari = keyof typeof DUZELTMELER

function dilDegerleri(dil: 'tr' | 'en'): Readonly<Record<DuzeltmeAnahtari, string>> {
  const sonuc = {} as Record<DuzeltmeAnahtari, string>
  for (const anahtar of Object.keys(DUZELTMELER) as DuzeltmeAnahtari[]) sonuc[anahtar] = DUZELTMELER[anahtar].deger[dil]
  return sonuc
}

export const trDuzeltme = dilDegerleri('tr')
export const enDuzeltme = dilDegerleri('en')
