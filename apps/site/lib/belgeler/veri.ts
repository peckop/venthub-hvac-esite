import type { Dil } from '@/lib/dil'
import { rotaAdresi } from '@/lib/rota'
import KATALOG_DIZINI from './katalog-dizini.json'
import { istegeBelgeEkle, type BelgeKarti } from './suzgec'

/**
 * İndirme Merkezi verisi (TSR-156, şartname BL-22, BL-26, BL-43). Prototip `templates/_kart/katalog.js` `kataloglar()`. Gerçek veri
 * KATALOG'dan gelir (KTL-170, `scripts/icerik-hatti/veri/belge-katalog-dizini.json`; burada `katalog-dizini.json` kopyası, 42 nesne:
 * aile, ad, marka, kapak, pdf, mb, durum…); bu modül biçimi, okuma kurallarını ve adres kurallarını taşır. Adres UYDURULMAZ: PDF ve kapak kökü
 * yapılandırma değeridir; yoksa kart "Belge iste" olur. SUNUCU modülüdür (rota tablosunu içe alır; istemci `suzgec.ts`'i kullanır).
 */

export interface BelgeAyari {
  /** PDF deposu kökü (`NEXT_PUBLIC_BELGE_PDF_KOKU`, `https://katalog.venthub.com.tr`); yoksa `null`: 42 kartın hepsi "Belge iste". */
  pdfKok: string | null
  /** Kapak görselleri kökü (`NEXT_PUBLIC_BELGE_KAPAK_KOKU`); yoksa `null`. */
  kapakKok: string | null
}

/** Kök yalnız `https://` ya da `/` ile başlayan adres olabilir; başka şema (javascript:, data:, //host) yok sayılır. Sondaki `/` atılır. */
export function kokuTemizle(ham: string | undefined | null): string | null {
  const k = (ham ?? '').trim()
  if (k === '' || k.startsWith('//')) return null
  if (!(k.startsWith('https://') || k.startsWith('/'))) return null
  const kesik = k.replace(/\/+$/, '')
  return kesik === '' ? null : kesik
}

/** Ortam değişkenlerinden ayar. `NEXT_PUBLIC_*` değerleri yapıda satır içine yazılır; bu yüzden doğrudan okunur. */
export function belgeAyari(): BelgeAyari {
  return {
    pdfKok: kokuTemizle(process.env.NEXT_PUBLIC_BELGE_PDF_KOKU),
    kapakKok: kokuTemizle(process.env.NEXT_PUBLIC_BELGE_KAPAK_KOKU),
  }
}

function metinMi(d: unknown): d is string {
  return typeof d === 'string' && d.trim() !== ''
}

/** Dizin nesnesi (KTL-170): `aile` kimlik, `kapak` ve `pdf` R2 anahtarı (PDF'i olmayan belgede `null`), `mb` boy. Geçersiz nesne `null`. */
function satirOku(r: unknown): { kimlik: string; ad: string; marka: string; kapak: string | null; pdf: string | null; boy: number | null } | null {
  if (r === null || typeof r !== 'object' || Array.isArray(r)) return null
  const { aile, ad, marka, kapak, pdf, mb } = r as Record<string, unknown>
  if (!metinMi(aile) || !metinMi(ad) || !metinMi(marka)) return null
  return {
    kimlik: aile,
    ad,
    marka,
    kapak: metinMi(kapak) ? kapak : null,
    pdf: metinMi(pdf) ? pdf : null,
    boy: typeof mb === 'number' && Number.isFinite(mb) && mb > 0 ? mb : null,
  }
}

/** Anahtarın yol parçalarını kodlar (`katalog/vortice/Doc x.pdf`), `..` ve boş parçaları atar. `onekAt`: baştaki bu parça atılır. */
function kokluAdres(kok: string, anahtar: string, onekAt?: string): string | null {
  const temiz = anahtar.split('/').filter((p) => p !== '' && p !== '.' && p !== '..')
  const parcalar = onekAt !== undefined && temiz[0] === onekAt ? temiz.slice(1) : temiz
  return parcalar.length === 0 ? null : `${kok}/${parcalar.map(encodeURIComponent).join('/')}`
}

/**
 * PDF adresi (URN-289): dizindeki anahtar `katalog/<marka>/<dosya>` medya deposundaki yoldur (kapaklar orada, 200); PDF'ler ise AYRI depoda
 * (`katalog.venthub.com.tr/<marka>/<dosya>`) ve `katalog/` öneki yoktur: önek atılır (22 Aralık ölçümü: 40 PDF'in 40'ı kök `https://katalog.venthub.com.tr`
 * altında 200, `medya.venthub.com.tr/katalog/...` altında 404). `NEXT_PUBLIC_BELGE_PDF_KOKU` bu yüzden `https://katalog.venthub.com.tr` olmalıdır.
 */
export function pdfAdresi(kok: string, anahtar: string): string | null {
  return kokluAdres(kok, anahtar, 'katalog')
}

/**
 * "Belge iste" adresi (BL-28, BL-33): destek sayfası, `?konu=belge` ve (istenen belgesiz türler varsa) `&belge=foy,cad`. Parametrelerin
 * destek sayfasında okunması Destek şartnamesinin işidir; burada yalnız adres üretilir. Rota tablosunda destek yoksa `null`.
 */
export function belgeIstekAdresi(dil: Dil, belgeTurleri: readonly string[] = [], model?: string): string | null {
  const sayfa = rotaAdresi('sabit', 'destek', dil)
  if (sayfa === null) return null
  const adres = istegeBelgeEkle(`${sayfa}?konu=belge`, belgeTurleri)
  // Model sayfasından gelen istek modeli taşır (prototip Urun.dc.html: `git('destek', null, { konu: 'Belge talebi', model: sku })`); destek sayfası
  // `?model=` ile "Soruya eklenecek" kutusunu doldurur (URN-352 A14).
  const kod = model?.trim() ?? ''
  return kod === '' ? adres : `${adres}&model=${encodeURIComponent(kod)}`
}

/**
 * Ham diziden kartlar. Biçimi geçerli nesneler alınır (hatalı satır sessizce atlanır, tüm sayfa düşmez);
 * ham veri dizi değilse boş liste döner. Sıra: marka + ad, Türkçe yerel sıralı (BL-22).
 */
export function belgeKartlari(ham: unknown, dil: Dil, ayar: BelgeAyari = belgeAyari()): BelgeKarti[] {
  if (!Array.isArray(ham)) return []
  const istek = belgeIstekAdresi(dil)
  const kartlar: BelgeKarti[] = []
  for (const r of ham) {
    const s = satirOku(r)
    if (s === null) continue
    kartlar.push({
      kimlik: s.kimlik,
      tur: 'katalog',
      ad: s.ad,
      marka: s.marka,
      pdf: ayar.pdfKok !== null && s.pdf !== null ? pdfAdresi(ayar.pdfKok, s.pdf) : null,
      boy: s.boy,
      kapak: ayar.kapakKok !== null && s.kapak !== null ? kokluAdres(ayar.kapakKok, s.kapak) : null,
      istek,
    })
  }
  return kartlar.sort((a, b) => `${a.marka}${a.ad}`.localeCompare(`${b.marka}${b.ad}`, 'tr'))
}

/** Model sayfasının "Belgeler" bölümündeki katalog satırı (URN-352; prototip `katalog.js` `belgeler()` katalog dalı, `Urun.dc.html:73-77`). */
export interface SeriKatalogu {
  /** Dizin kimliği (aile). */
  kimlik: string
  ad: string
  /** İndirilecek PDF adresi (`pdfAdresi` kurucusu; ikinci kurucu yoktur). */
  pdf: string
  /** PDF boyu, MB. */
  boy: number | null
  /** PDF'in sayfa sayısı (dizin `sayfaSayisi`; prototipte `pdfSayfa`, katmanlı sayfa sayısı değil). */
  sayfa: number | null
  /** PDF'in dili. */
  pdfDil: 'tr' | 'en'
}

/**
 * PDF dili dizin satırında `pdfDil` olarak gelir; yoksa İngilizce sayılır. Dayanak: prototip dizini (`assets/veri/katalog-dizini.json`)
 * 40 PDF'in 40'ında `pdfDil = 'en'` der (Lineo'nun katmanı tr+en olsa da PDF'i İngilizce). KATALOG dizine alanı yazınca bu varsayılan düşer.
 */
const PDF_DILI_VARSAYILAN = 'en' as const

/**
 * Serinin kataloğu (prototip `katalogAile(seri)` + `kataloglar().find(aile)`): `seriKodu` satırın `aile` kimliği ya da `seriler` listesinden biri
 * olan ilk satır. PDF'i olmayan satır, PDF kökü yapılandırılmamış ortam ve eşleşme yok: `null` (çağıran "Kataloglar" türünü eksik sayar, adres uydurulmaz).
 */
export function seriKatalogu(ham: unknown, seriKodu: string | undefined, ayar: BelgeAyari = belgeAyari()): SeriKatalogu | null {
  const kod = seriKodu?.trim() ?? ''
  if (kod === '' || !Array.isArray(ham) || ayar.pdfKok === null) return null
  for (const r of ham) {
    const s = satirOku(r)
    if (s === null) continue
    const { aile, seriler, sayfaSayisi, pdfDil } = r as Record<string, unknown>
    const eslesir = aile === kod || (Array.isArray(seriler) && seriler.includes(kod))
    if (!eslesir) continue
    const pdf = s.pdf === null ? null : pdfAdresi(ayar.pdfKok, s.pdf)
    if (pdf === null) return null
    return {
      kimlik: s.kimlik,
      ad: s.ad,
      pdf,
      boy: s.boy,
      sayfa: typeof sayfaSayisi === 'number' && Number.isInteger(sayfaSayisi) && sayfaSayisi > 0 ? sayfaSayisi : null,
      pdfDil: pdfDil === 'tr' || pdfDil === 'en' ? pdfDil : PDF_DILI_VARSAYILAN,
    }
  }
  return null
}

/** Katalog belge dizini (ham, doğrulanmamış; `belgeKartlari` süzer). */
export function belgeDizini(): unknown {
  return KATALOG_DIZINI
}
