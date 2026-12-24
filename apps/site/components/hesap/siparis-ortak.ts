/**
 * Siparişlerim ve "Son siparişiniz" için saf yardımcılar (ALT-392 PR3, K1): durum etiketi, tarih ve tutar biçimi. Bileşenler ve testler
 * aynı kaynağı kullanır; metin burada yazılmaz (sözlük anahtarı döner).
 */
import type { Dil } from '@/lib/dil'
import type { TopluOge } from '@/lib/teklif/liste-deposu'

/** Prototipin sipariş durumu etiketleri (üretilmiş sözlükte `ck.d-*`). Bunların DIŞINDA etiket uydurulmaz. */
export type SiparisDurumAnahtari =
  | 'ck.d-odeme'
  | 'ck.d-hazir'
  | 'js.Kargoda'
  | 'sk.a-teslim'
  | 'bl.d-iptal'
  | 'hesap.durum.para_iade'
  | 'hesap.durum.odeme_alinamadi'
  | 'hesap.durum.iade_edildi'
  | 'hesap.durum.kismen_iade'

/**
 * Veritabanı durumunu prototipin durum adına eşler. DB sözlüğü (kısıtlar `venthub_orders_status_check`, `venthub_orders_payment_status_check`):
 * status pending · confirmed · processing · shipped · delivered · cancelled; payment_status pending · paid · failed · refunded · partial_refunded.
 * Prototipte yalnız iki sipariş durumu var ("Ödeme bekleniyor", "Hazırlanıyor"; `ck.d-odeme`, `ck.d-hazir`):
 *  - bekleyen sipariş ve bekleyen ödeme → "Ödeme bekleniyor";
 *  - onaylanmış ya da hazırlanan sipariş ve alınmış ödeme → "Hazırlanıyor".
 * Kalan her birleşim (kargoda, teslim edildi, iptal, ödeme başarısız, iade) için prototipte etiket YOKTUR: `null` döner ve ekran durum
 * parçasını çizmez (başlık satırı prototipteki gibi boş parçayı atar). Ham veritabanı değeri ASLA ekrana gitmez. Bu etiketler TASARIM'dan
 * gelince buraya eklenir (rapor: eşlenmeyen durumlar).
 */
export function siparisDurumAnahtari(status: string, odemeDurumu: string | null): SiparisDurumAnahtari | null {
  // Sipariş durumu belirleyicidir (OPS, 24 Aralık: etiketler prototip satış sözlüğünden; `sy.d-*`, `sy.o-*`).
  if (status === 'shipped') return 'js.Kargoda'
  if (status === 'delivered') return 'sk.a-teslim'
  if (status === 'cancelled') return 'bl.d-iptal'
  if (status === 'refunded') return 'hesap.durum.para_iade'
  // Ödeme sorunu (başarısız, iade) aksi hâlde sipariş durumunun önüne geçer.
  if (odemeDurumu === 'failed') return 'hesap.durum.odeme_alinamadi'
  if (odemeDurumu === 'refunded') return 'hesap.durum.iade_edildi'
  if (odemeDurumu === 'partial_refunded') return 'hesap.durum.kismen_iade'
  if (status === 'pending' && odemeDurumu === 'pending') return 'ck.d-odeme'
  if ((status === 'confirmed' || status === 'processing') && odemeDurumu === 'paid') return 'ck.d-hazir'
  return null
}

const YEREL: Record<Dil, string> = { tr: 'tr-TR', en: 'en-GB' }

/** Prototipteki gibi kısa tarih (`20.12.2026`); saat dilimi sabit (sunucu saatinden bağımsız çıktı). Geçersiz değer boş dize (parça atılır). */
export function siparisTarihi(iso: string, dil: Dil): string {
  const an = new Date(iso)
  if (Number.isNaN(an.getTime())) return ''
  return new Intl.DateTimeFormat(YEREL[dil], { timeZone: 'Europe/Istanbul', day: '2-digit', month: '2-digit', year: 'numeric' }).format(an)
}

/**
 * Tutar: TRY için sitenin tek biçimi (`₺1.500,00`, `components/ds/data/bicim.ts` `formatPrice` ile aynı); başka para biriminde ISO kodlu biçim.
 * Bozuk para birimi kodu sayıyı kod ile birlikte düz yazar (ekran bozulmaz).
 */
export function siparisTutari(tutar: number, paraBirimi: string, dil: Dil): string {
  const yerel = YEREL[dil]
  if (paraBirimi === 'TRY') return '₺' + tutar.toLocaleString(yerel, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  try {
    return new Intl.NumberFormat(yerel, { style: 'currency', currency: paraBirimi }).format(tutar)
  } catch {
    return `${tutar.toLocaleString(yerel, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${paraBirimi}`
  }
}

/** Destek sayfasının bağlam değerlerinin sınırı ve kalıpları (`[bolum]/_bilesen/destek-istek.ts`: `?siparis=` harf, rakam, tire; `?model=` kimlik karakterleri; en çok 40). */
const DESTEK_EN_UZUN = 40
const DESTEK_SIPARIS_KALIBI = /^[A-Za-z0-9][A-Za-z0-9-]*$/
const DESTEK_MODEL_KALIBI = /^[A-Za-z0-9][A-Za-z0-9._\-/#]*$/

/**
 * "Bu sipariş için destek" bağlantısı (prototip `hs.sip-destek`: destek sayfasına `model` = ilk kalemin kodu ve `siparis` = sipariş numarası taşır).
 * Adrese KULLANICIYA GÖRÜNEN sipariş numarası gider (`order_number`), veritabanı kimliği (`id`) değil. Destek sayfası kalıba uymayan değeri sessizce atar;
 * burada da aynı kalıpla elenir (uymayan parametre hiç yazılmaz, bağlantı yine destek sayfasına gider). Adres yoksa `null` (bağlantı çizilmez).
 */
export function siparisDestekAdresi(destekHref: string | null | undefined, siparisNo: string, ilkKalemKodu: string | null): string | null {
  if (destekHref === null || destekHref === undefined || destekHref === '') return null
  const uygun = (deger: string | null, kalip: RegExp): string | null => {
    const d = deger?.trim() ?? ''
    return d !== '' && d.length <= DESTEK_EN_UZUN && kalip.test(d) ? d : null
  }
  const model = uygun(ilkKalemKodu, DESTEK_MODEL_KALIBI)
  const siparis = uygun(siparisNo, DESTEK_SIPARIS_KALIBI)
  const sorgu = [model === null ? null : `model=${encodeURIComponent(model)}`, siparis === null ? null : `siparis=${encodeURIComponent(siparis)}`].filter((p) => p !== null)
  return sorgu.length === 0 ? destekHref : `${destekHref}?${sorgu.join('&')}`
}

/**
 * "Tekrar sepete ekle" öğeleri (ALT-400; prototip Hesap.dc `siparisler[].tekrar`: `(s.satirlar || []).filter((r) => r.sku).map((r) => ({ sku, adet }))`):
 * kodu olmayan kalem DÜŞER, kodu olanlar adetle alınır. Yeni sitede "sepet" teklif listesidir (`vh-liste`). Siparişteki kalem adı o günkü tek dilde bir
 * kayıt olduğundan yalnız sayfanın dilindeki ada yazılır (öteki dil boş: kural 7, başka dilden ad ödünç alınmaz; ad yoksa liste kodu gösterir).
 * Ürün adresi ve fotoğrafı sipariş kaleminde yoktur, uydurulmaz (boş): satır ürüne bağlanmadan, yalnız ad ve adetle durur.
 */
export function tekrarEkleOgeleri(
  kalemler: ReadonlyArray<{ product_sku: string | null; product_name: string; quantity: number }>,
  dil: Dil,
): TopluOge[] {
  return kalemler.flatMap((k): TopluOge[] => {
    const sku = k.product_sku?.trim() ?? ''
    if (sku === '') return []
    const ad = k.product_name.trim()
    const adlar = ad === '' ? { tr: null, en: null } : dil === 'en' ? { tr: null, en: ad } : { tr: ad, en: null }
    return [{ sku, adlar, adet: k.quantity }]
  })
}
