/**
 * Ürün kartı yan kipi (URN-404; UK-19): kart başka bir sayfanın içinde iş penceresi olarak açıldığında (`?yan=1`, teklifin hızlı ekleme kutusu, İlişkiler
 * ve Ürün ağacı ekleme) kayıt bitince açan sayfaya "ürün kaydedildi" iletisi gider. Aynı kaynağa (origin) yazılır: başka kaynağa ileti gönderilmez.
 * Bu ekrandaki açan taraf (teklif hızlı ekleme, ilişki ve ağaç ekleme) henüz kurulu değildir (EV-8, yazma yolu yok); ileti sözleşmesi hazır durur.
 */

/** Adresteki `yan` değeri yan kipi mi (`yan=1`; başka her değer ya da yokluk = tam sayfa). */
export function yanKipiMi(ham: string | string[] | undefined): boolean {
  return (Array.isArray(ham) ? ham[0] : ham) === '1'
}

/** Açanın alacağı ileti. */
export interface UrunKaydedildiIletisi {
  tur: 'vh-kayit-oldu'
  alan: 'urun'
  kod: string
}

/** Ürün adı adresten (`?ad=`) gelirse tek satır ve en çok 200 karakter; boşluklar kırpılır, boşsa `null`. */
export function adresAdiniOku(ham: string | string[] | undefined): string | null {
  const ilk = Array.isArray(ham) ? ham[0] : ham
  if (typeof ilk !== 'string') return null
  const ad = ilk.replace(/\s+/g, ' ').trim().slice(0, 200)
  return ad === '' ? null : ad
}

/**
 * Açan pencereye (çerçevenin üst penceresi ya da `opener`) iletiyi gönderir; çerçevede/açılmışta değilse (tam sayfa) hiçbir şey yapmaz.
 * `hedef` yalnız test içindir.
 */
export function kayitBildir(kod: string, hedef: Pick<Window, 'postMessage'> | null | undefined = acanPencere(), kaynak: string = typeof window === 'undefined' ? '' : window.location.origin): boolean {
  if (hedef === null || hedef === undefined || kaynak === '') return false
  const ileti: UrunKaydedildiIletisi = { tur: 'vh-kayit-oldu', alan: 'urun', kod }
  hedef.postMessage(ileti, kaynak)
  return true
}

function acanPencere(): Window | null {
  if (typeof window === 'undefined') return null
  if (window.parent !== window) return window.parent
  return window.opener instanceof Window ? window.opener : null
}
