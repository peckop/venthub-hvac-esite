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

const MUHASEBE_EFATURA_IPTAL =
  'Muhasebe kuralı: kural-notlari/banka-ekstre-ve-efatura-iptal-2026-12-11.md §4 ve Muhasebe doğrulaması 11.12.2026 (GİB e-Fatura İptal, İhtar/İtiraz Bildirim Kılavuzu V1.2 s.5 ve s.7, yayım 03.01.2025, erişim 11.12.2026; e-Arşiv İptal Kılavuzu V1.1 s.9)'

const MUHASEBE_EFATURA_IPTAL_EK =
  'Muhasebe kuralı: kural-notlari/banka-ekstre-ve-efatura-iptal-2026-12-11.md §5 ve Muhasebe doğrulaması 11.12.2026 (e-Arşiv Kılavuzu V1.1 s.5 ve s.9; e-Fatura Kılavuzu V1.2 s.5-6, yayım 03.01.2025, erişim 11.12.2026; defter B-18, B-23, B-29)'

export const DUZELTMELER = {
  // Portaldan iptal yalnız Temel ve Hal senaryolarında ve e-Arşiv'de vardır; 8 gün alıcıya iletim tarihinden işler
  // (kılavuz "iletilme tarihinden itibaren" der; "iletim günü sayılmaz" kılavuzda yazılı değil, yazılmaz).
  // Prototipteki "Düzeltme iade faturasıyla yapılır" cümlesi resmî metinde yok, kaldırıldı.
  'tk.h-iptal-sure': {
    kaynak: {
      tr: 'Fatura alıcıya iletileli 8 günden çok oldu; iptal edilemez. Düzeltme iade faturasıyla yapılır.',
      en: 'More than 8 days since the invoice was delivered to the buyer; it cannot be cancelled. Correct it with a return invoice.',
    },
    deger: {
      tr: 'Fatura alıcıya iletileli 8 günden çok oldu; iptal süresi geçti. Süre, alıcıya iletim tarihinden başlar (Temel ve Hal senaryosu, e-Arşiv).',
      en: 'More than 8 days have passed since the invoice was delivered to the buyer; the cancellation period is over. The period runs from the date of delivery to the buyer (Basic and Hal scenarios, e-Archive).',
    },
    yasak: { tr: ['iade fatura', 'sonraki gün'], en: ['return invoice', 'credit note', 'day after delivery'] },
    dayanak: MUHASEBE_EFATURA_IPTAL,
    kart: 'ALT-275',
  },
  // Ticari senaryoda portal iptali yoktur; iptal, alıcının 8 gün içindeki ret yanıtıyla olur (V1.2 s.5).
  // "İptal edilemez" yazılmaz.
  // e-Arşiv'de süre dolunca sistemden iptal yok (doğru); "düzeltme iade faturasıyla" kaynakta yok. Süre sonrası
  // düzeltme yolu mali müşavire sorulacak; yanıt gelene dek panel yol göstermez (§5 "Açık").
  'eb.sure-bitti-earsiv': {
    kaynak: {
      tr: 'Süre doldu: iptal edilemez; düzeltme iade faturasıyla.',
      en: 'Period ended: cannot be cancelled; correct with a credit note.',
    },
    deger: {
      tr: 'Süre doldu: bu e-Arşiv fatura sistemden iptal edilemez; düzeltme yolunu mali müşavirinizle belirleyin.',
      en: 'Period ended: this e-Archive invoice can no longer be cancelled in the system; determine the correction route with your accountant.',
    },
    yasak: { tr: ['iade fatura'], en: ['return invoice', 'credit note'] },
    dayanak: MUHASEBE_EFATURA_IPTAL_EK,
    kart: 'ALT-275',
  },
  // İade faturasını alıcı düzenler, yalnız mal iadesinde; IADE tipi TICARIFATURA profilinde reddedilir.
  'ga.n-iade': {
    kaynak: {
      tr: 'Kesilmiş e-Belge değişmez; iade faturasıyla düzeltilir',
      en: 'Issued e-Document cannot change; corrected with a return invoice',
    },
    deger: {
      tr: 'Kesilmiş e-Belge değiştirilemez; mal iadesi varsa iade faturasını alıcı düzenler, başka bir düzeltme için mali müşavirinize danışın.',
      en: 'An issued e-Document cannot be changed; if goods are returned, the buyer issues the return invoice; for any other correction, consult your accountant.',
    },
    yasak: { tr: ['iade faturasıyla düzeltilir'], en: ['corrected with a return invoice'] },
    dayanak: MUHASEBE_EFATURA_IPTAL_EK,
    kart: 'ALT-275',
  },
  // İptal talebi Temel ve Hal senaryosunda GİB portalından; e-Arşiv'de entegratörlü satıcı portaldan değil İptal Raporu
  // ile (entegratörden) iptal eder (e-Arşiv İptal Kılavuzu V1.1 s.9). Ticari senaryo ayrı anahtardadır.
  'ga.n-gib8': {
    kaynak: {
      tr: "İletimden 8 gün geçmedi: alıcıyla GİB'de iptal de mümkün",
      en: 'Within 8 days of delivery: cancellation at GİB with the buyer is also possible',
    },
    deger: {
      tr: "İletimden 8 gün geçmedi: iptal talebi açılabilir (Temel ve Hal senaryosunda GİB portalından; e-Arşiv'de portaldan ya da entegratörden).",
      en: 'Within 8 days of delivery: a cancellation request can be filed (Basic and Hal scenarios: through the GİB portal; e-Archive: through the portal or the integrator).',
    },
    yasak: { tr: ["GİB'de iptal de mümkün", 'ticari'], en: ['cancellation at GİB with the buyer', 'commercial'] },
    dayanak: MUHASEBE_EFATURA_IPTAL_EK,
    kart: 'ALT-275',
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
} as const satisfies Readonly<Record<string, SozlukDuzeltmesi>>

export type DuzeltmeAnahtari = keyof typeof DUZELTMELER

function dilDegerleri(dil: 'tr' | 'en'): Readonly<Record<DuzeltmeAnahtari, string>> {
  const sonuc = {} as Record<DuzeltmeAnahtari, string>
  for (const anahtar of Object.keys(DUZELTMELER) as DuzeltmeAnahtari[]) sonuc[anahtar] = DUZELTMELER[anahtar].deger[dil]
  return sonuc
}

export const trDuzeltme = dilDegerleri('tr')
export const enDuzeltme = dilDegerleri('en')
