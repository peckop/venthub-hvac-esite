import { dilMi } from '@/lib/dil'
import { rotaAdresi } from '@/lib/rota/cozucu'
import { ACIK_ARACLAR, aracKaydi, type FormAraci, type HesaplaAraci } from './araclar'

/**
 * Eski Hesapla bağlantısının hedef aracı (TSR-331, şartname HS3-5, HS3-6). Saf; ağ, çerez, veritabanı yok (kural 12: proxy'den çağrılır).
 * Eskiden her araç `/tr/hesapla?arac=jet` gibi aynı adreste durdu; artık her aracın kendi adresi var, sorgulu eski adres sunucuda araca 308 ile gider.
 *
 * Sıra: 1) `arac=fan|perde|jet` → o araç; 2) `arac` yok ya da tanınmıyor ama fan hesabının eski parametrelerinden biri var → fan; 3) hiçbiri → `null` (giriş).
 * `utm_*`, `fbclid` gibi tanınmayan sorgu girişi bozmaz. Otopark kat planının eski sorgulu adresi hiç olmadı; `arac=otopark` tanınmaz.
 */
const ARAC_DEGERLERI: readonly string[] = ['fan', 'perde', 'jet']

/** Eski fan hesabının adres parametreleri (HS2-12 + `ihtD`/`ihtP`): bunlardan biri varsa istek fan aracını kasteder (HS3-5, HS3-8). */
const FAN_PARAMETRELERI: ReadonlySet<string> = new Set(['mekan', 'cikis', 'alan', 'yuk', 'deg', 'cap', 'adim', 'formul', 'detay', 'gor', 'ihtD', 'ihtP'])

function anahtarOku(parca: string): string {
  const ad = parca.split('=')[0] ?? ''
  try {
    return decodeURIComponent(ad.replace(/\+/g, ' '))
  } catch {
    return ad
  }
}

export function hesaplaHedefi(sorgu: string | URLSearchParams): FormAraci | null {
  const q = typeof sorgu === 'string' ? new URLSearchParams(sorgu) : sorgu
  const arac = q.get('arac')
  if (arac !== null && ARAC_DEGERLERI.includes(arac)) return arac as FormAraci
  for (const anahtar of q.keys()) if (FAN_PARAMETRELERI.has(anahtar)) return 'fan'
  return null
}

/**
 * `/tr/hesapla?…` ve `/en/calculate?…` isteğinin 308 hedefi (yol + sorgu); yönlendirme yoksa `null`.
 * `arac` düşer, KALAN bütün sorgu aynen taşınır (sıra ve kodlama korunur, `utm_*` dahil). Hedef yol rota kaydından okunur (elle adres yok).
 */
export function hesaplaYonlendirmeHedefi(yol: string, sorgu: string): string | null {
  const bas = sorgu.startsWith('?') ? sorgu.slice(1) : sorgu
  if (bas === '') return null
  const temiz = yol.length > 1 && yol.endsWith('/') ? yol.slice(0, -1) : yol
  const dil = temiz.split('/')[1] ?? ''
  if (!dilMi(dil)) return null
  if (rotaAdresi('sabit', 'hesapla', dil) !== temiz) return null
  const arac = hesaplaHedefi(bas)
  if (arac === null) return null
  const hedefYol = rotaAdresi('sabit', aracKaydi(arac).adresKimligi, dil)
  if (hedefYol === null) return null
  const kalan = bas.split('&').filter((p) => p !== '' && anahtarOku(p) !== 'arac').join('&')
  return kalan === '' ? hedefYol : `${hedefYol}?${kalan}`
}

/**
 * `hesapla/[arac]` klasörünün yol parçasını (TR adı; EN dış adres içeride aynı klasöre yazılır) araca çevirir (HS3-4); tanınmayan parça `null` (sayfa 404).
 * Dizgi kıyası YOK: parça, açık her aracın TR rota adresinin son parçasıyla eşleşir (`rotaAdresi`).
 */
export function aracYolParcasindan(parca: string): HesaplaAraci | null {
  for (const a of ACIK_ARACLAR) if (rotaAdresi('sabit', a.adresKimligi, 'tr')?.split('/').pop() === parca) return a.kimlik
  return null
}

/** `generateStaticParams` listesi: açık araçların TR yol parçaları. */
export function aracYolParcalari(): string[] {
  return ACIK_ARACLAR.flatMap((a) => {
    const parca = rotaAdresi('sabit', a.adresKimligi, 'tr')?.split('/').pop()
    return parca === undefined ? [] : [parca]
  })
}
