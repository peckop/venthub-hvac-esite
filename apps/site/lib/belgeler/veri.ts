import type { Dil } from '@/lib/dil'
import { rotaAdresi } from '@/lib/rota'
import ORNEK_DIZIN from './ornek-katalog-dizini.json'
import { istegeBelgeEkle, type BelgeKarti } from './suzgec'

/**
 * İndirme Merkezi verisi (TSR-156, şartname BL-22, BL-26, BL-43). Prototip `templates/_kart/katalog.js` `kataloglar()`. Gerçek veri
 * KATALOG'dan gelecek ve yükleyici ÜRÜN'ündür; bu modül yalnız biçimi, okuma kurallarını ve adres kurallarını taşır. Örnek veri
 * (`ornek-katalog-dizini.json`, prototipin 42 satırı) yükleyici bağlanana kadar gövdeyi besler. Adres UYDURULMAZ: PDF ve kapak kökü
 * yapılandırma değeridir; yoksa kart "Belge iste" olur. SUNUCU modülüdür (rota tablosunu içe alır; istemci `suzgec.ts`'i kullanır).
 */

export interface BelgeAyari {
  /** PDF deposu kökü (`NEXT_PUBLIC_BELGE_PDF_KOKU`); yoksa `null`: 42 kartın hepsi "Belge iste". */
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

/** Prototip satırı: [aile, ad, marka, sayfa, diller, seriler, kapak, yayında, pdfAnahtarı, MB, pdfSayfa, pdfDil, baskı, durum, dosya]. */
function satirOku(r: unknown): { kimlik: string; ad: string; marka: string; kapak: string | null; pdf: string | null; boy: number | null } | null {
  if (!Array.isArray(r)) return null
  const [kimlik, ad, marka, , , , kapak, yayinda, pdf, boy] = r as unknown[]
  if (!metinMi(kimlik) || !metinMi(ad) || !metinMi(marka) || yayinda !== true) return null
  return {
    kimlik,
    ad,
    marka,
    kapak: metinMi(kapak) ? kapak : null,
    pdf: metinMi(pdf) ? pdf : null,
    boy: typeof boy === 'number' && Number.isFinite(boy) && boy > 0 ? boy : null,
  }
}

/** Anahtarın yol parçalarını kodlar (`katalog/vortice/Doc x.pdf`), `..` ve boş parçaları atar. */
function kokluAdres(kok: string, anahtar: string): string | null {
  const parcalar = anahtar.split('/').filter((p) => p !== '' && p !== '.' && p !== '..')
  return parcalar.length === 0 ? null : `${kok}/${parcalar.map(encodeURIComponent).join('/')}`
}

/**
 * "Belge iste" adresi (BL-28, BL-33): destek sayfası, `?konu=belge` ve (istenen belgesiz türler varsa) `&belge=foy,cad`. Parametrelerin
 * destek sayfasında okunması Destek şartnamesinin işidir; burada yalnız adres üretilir. Rota tablosunda destek yoksa `null`.
 */
export function belgeIstekAdresi(dil: Dil, belgeTurleri: readonly string[] = []): string | null {
  const sayfa = rotaAdresi('sabit', 'destek', dil)
  return sayfa === null ? null : istegeBelgeEkle(`${sayfa}?konu=belge`, belgeTurleri)
}

/**
 * Ham diziden kartlar. Yalnız yayında olan ve biçimi geçerli satırlar alınır (hatalı satır sessizce atlanır, tüm sayfa düşmez);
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
      pdf: ayar.pdfKok !== null && s.pdf !== null ? kokluAdres(ayar.pdfKok, s.pdf) : null,
      boy: s.boy,
      kapak: ayar.kapakKok !== null && s.kapak !== null ? kokluAdres(ayar.kapakKok, s.kapak) : null,
      istek,
    })
  }
  return kartlar.sort((a, b) => `${a.marka}${a.ad}`.localeCompare(`${b.marka}${b.ad}`, 'tr'))
}

/** Örnek dizin (yükleyici bağlanana kadar). */
export function ornekBelgeDizini(): unknown {
  return ORNEK_DIZIN
}
