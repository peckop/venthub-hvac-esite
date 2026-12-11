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
  'Muhasebe kuralı: kural-notlari/banka-ekstre-ve-efatura-iptal-2026-12-11.md §4 (GİB e-Fatura İptal, İhtar/İtiraz Bildirim Kılavuzu V1.2 s.5 ve s.7; süre TBK 92/1, VUK 18/1)'

export const DUZELTMELER = {
  // Portaldan iptal yalnız Temel ve Hal senaryolarında ve e-Arşiv'de vardır; 8 gün alıcıya iletimden başlar, iletim
  // günü sayılmaz. Prototipteki "Düzeltme iade faturasıyla yapılır" cümlesi resmî metinde yok, kaldırıldı.
  'tk.h-iptal-sure': {
    kaynak: {
      tr: 'Fatura alıcıya iletileli 8 günden çok oldu; iptal edilemez. Düzeltme iade faturasıyla yapılır.',
      en: 'More than 8 days since the invoice was delivered to the buyer; it cannot be cancelled. Correct it with a return invoice.',
    },
    deger: {
      tr: 'Fatura alıcıya iletileli 8 günden çok oldu; portaldan iptal süresi geçti. Süre, iletim gününden sonraki gün başlar (Temel ve Hal senaryosu, e-Arşiv).',
      en: 'More than 8 days have passed since the invoice was delivered to the buyer; the portal cancellation period is over. The period starts the day after delivery (Basic and Hal scenarios, e-Archive).',
    },
    yasak: { tr: ['iade fatura'], en: ['return invoice', 'credit note'] },
    dayanak: MUHASEBE_EFATURA_IPTAL,
    kart: 'ALT-275',
  },
  // Ticari senaryoda portal iptali yoktur; iptal, alıcının ret yanıtıyla olur. "İptal edilemez" yazılmaz.
  'tk.h-iptal-sure-ticari': {
    kaynak: null,
    deger: {
      tr: 'Ticari senaryodaki faturanın portaldan iptali yoktur; iptal, alıcının ret yanıtıyla olur.',
      en: 'An invoice in the commercial scenario has no portal cancellation; it is cancelled by the rejection response of the buyer.',
    },
    yasak: { tr: ['iptal edilemez', 'iade fatura'], en: ['cannot be cancelled', 'return invoice', 'credit note'] },
    dayanak: MUHASEBE_EFATURA_IPTAL,
    kart: 'ALT-275',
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
