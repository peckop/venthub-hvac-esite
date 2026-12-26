import type { SozlukAnahtari } from '@/i18n'

/**
 * İletişim sayfasının verisi (URN-240). Prototip `templates/iletisim/Iletisim.dc.html`: dört konu satırı ilgili sayfaya götürür
 * (formu bu sayfada çizilmez), doğrudan kanallar ve firma kartı yalnız KİRACI BİLGİSİ varsa çizilir. Bilgi yoksa boş bırakılır,
 * hiçbir numara ya da adres uydurulmaz (şirket henüz kurulmadı).
 */

/** Konu satırının gideceği sabit sayfa (rota tablosundaki `sabit` kimliği). */
export interface IletisimKonusu {
  baslik: SozlukAnahtari
  alt: SozlukAnahtari
  sag: SozlukAnahtari
  hedef: 'teklif-iste' | 'destek' | 'belgeler' | 'hesap'
  /**
   * Satır çizilsin mi. OPS kuralı (Recep, 21 Aralık): yeni site önizlemedir, prototipte görünen satır hedef sayfası henüz yoksa da
   * görünür kalır (404 önizlemede kabul), sayfa gelince kendiliğinden çalışır. Bayrak, prototipte olmayan bir satırı gizlemek içindir.
   */
  hazir: boolean
}

/** Prototipteki sıra ve sözlük anahtarları (konular dizisi K); sıra numarası çizilen satırlara göre sayfada verilir. */
export const ILETISIM_KONULARI: readonly IletisimKonusu[] = [
  { baslik: 't.teklif-almak-istiyorum', alt: 't.model-ya-da-proje-icin-teklif-formu', sag: 'js.Teklif formu', hedef: 'teklif-iste', hazir: true },
  { baslik: 't.teknik-sorum-var', alt: 't.montaj-kurulum-ya-da-ariza', sag: 'js.Destek formu', hedef: 'destek', hazir: true },
  { baslik: 'tx.e_belgeAriyorum', alt: 't.katalog-teknik-foy-debi-basinc-egrisi', sag: 'js.Belgeler', hedef: 'belgeler', hazir: true },
  { baslik: 't.talebim-ya-da-siparisim-hakkinda', alt: 't.hesabinizdaki-talepler-ve-belgeler', sag: 'tx.hesabim', hedef: 'hesap', hazir: true },
]

/** Kiracının (firmanın) iletişim bilgisi; her alan isteğe bağlı. */
export interface KiraciIletisimi {
  whatsapp?: string
  eposta?: string
  unvan?: string
  adres?: string
  telefon?: string
  saat?: string
}

/**
 * Kiracı bilgisi. Bugün tek kaynak WhatsApp numarasıdır (ortam değişkeni; kabuk bandıyla aynı kural: en az 10 rakam). Telefon,
 * e-posta, ünvan, adres ve saat için kaynak yok; uydurulmaz. Kaynak (Mağaza ayarları) bağlanınca yalnız bu işlev değişir.
 */
export function kiraciIletisimi(): KiraciIletisimi {
  const whatsapp = (process.env.NEXT_PUBLIC_SHOP_WHATSAPP ?? '').replace(/\D/g, '')
  return whatsapp.length >= 10 ? { whatsapp, eposta: SATICI_EPOSTA } : { eposta: SATICI_EPOSTA }
}

/**
 * Satıcı e-postası (OPS-906, 24 Aralık). TEK kaynak: İletişim sayfasının e-posta kanalı (`kiraciIletisimi`) ve yasal metinlerdeki `‹sellerEmail›`
 * alanı (`PROTOTIP_DEGERLERI`) buradan okur. Telefon, ünvan, adres ve saat için kaynak yok; uydurulmaz.
 */
export const SATICI_EPOSTA = 'info@venthub.com.tr'

export interface DogrudanKanal {
  id: 'whatsapp' | 'eposta'
  ad: SozlukAnahtari | { metin: string }
  /**
   * Kartın alt satırı: e-postada adresin, WhatsApp'ta numaranın kendisi (OPS 26 Aralık). Prototipin "çoğu zaman birkaç dakikada
   * yanıtlanır" cümlesi yanıt süresi beyanıdır ve kaynağı yoktur; kaynak belgelenirse sözlük metni (`ds.ulas-whatsapp`) geri konur.
   */
  not: SozlukAnahtari | { metin: string } | null
  href: string
}

/** Rakam dışını atar (`wa.me` biçimi). */
const rakam = (x: string): string => x.replace(/\D/g, '')

/**
 * Doğrudan kanallar, prototipin sırasıyla (WhatsApp, e-posta). "Beni arayın" prototipte sayfa içi geri arama panelini açar;
 * o panel yeni sitede yok, bu yüzden telefon kartı çizilmez (ölü düğme olmaz).
 */
export function dogrudanKanallar(k: KiraciIletisimi): DogrudanKanal[] {
  const kanallar: DogrudanKanal[] = []
  const wa = rakam(k.whatsapp ?? '')
  if (wa !== '') kanallar.push({ id: 'whatsapp', ad: { metin: 'WhatsApp' }, not: { metin: `+${wa}` }, href: `https://wa.me/${wa}` })
  const eposta = (k.eposta ?? '').trim()
  if (eposta !== '') kanallar.push({ id: 'eposta', ad: 'ds.ulas-eposta', not: { metin: eposta }, href: `mailto:${eposta}` })
  return kanallar
}

/** Firma kartı satırları (etiket anahtarı, değer); değeri olmayan satır yazılmaz. Kart yalnız ünvan ya da adres varsa çizilir (prototip). */
export function firmaSatirlari(k: KiraciIletisimi): { etiket: SozlukAnahtari; deger: string }[] {
  if ((k.unvan ?? '').trim() === '' && (k.adres ?? '').trim() === '') return []
  const tum: [SozlukAnahtari, string | undefined][] = [
    ['ds.il-unvan', k.unvan],
    ['ds.il-adres', k.adres],
    ['ds.il-telefon', k.telefon],
    ['ds.il-saat', k.saat],
  ]
  return tum.flatMap(([etiket, deger]) => (deger === undefined || deger.trim() === '' ? [] : [{ etiket, deger: deger.trim() }]))
}
