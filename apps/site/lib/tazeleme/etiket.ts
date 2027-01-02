import { dilMi, type Dil } from '@/lib/dil'
import type { RotaTuru } from '@/lib/rota/tipler'

/**
 * Önbellek etiketi sözlüğü (plan §2.11, CLAUDE.md kural 12). Etiket YAZAN taraf (tazeleme ucu, `esleme.ts`) ve ÖNBELLEKLİ
 * OKUMA yapan taraf (Dalga 1 servisleri) aynı kurucuları kullanır; etiket metni başka yerde elle birleştirilmez.
 *
 * Dil bilgisi: `vh:<kiraciId>:<dil>:<alan>[:<kimlik>]`. Kiracı ve dil HER etiketin içindedir (kural 12): bir kiracının ya da
 * dilin değişimi başkasının önbelleğini ne silebilir ne de atlayabilir.
 *
 * Okuma sözleşmesi (Dalga 1 yazarı için):
 *  - `sayfa`: satırın KENDİ sayfasının adresiyle (`rotaAdresi()` çıktısı) etiketlenir; satırın kendi okuması bunu taşır.
 *  - `liste`: o türün satırlarını listeleyen ya da birleştiren her okuma (`liste(…, 'urun')` seri sayfasındaki model listesi,
 *    ana sayfa, keşif) taşır.
 *  - `fiyat/stok/gorsel/kademe/sss`: çocuk okuma, EBEVEYN satırın `id`'siyle etiketlenir (olay yalnız FK taşır, adres değil);
 *    aynı okuma kimliksiz GENİŞ etiketi de (`fiyat(kiraci, dil)`) taşır, çünkü fiyat listesi gibi toplu değişimler onu çeker.
 *  - Etiketi hiçbir okumanın taşımadığı yerde `revalidateTag` sessiz bir no-op'tur (rendering-cache-standard.md satır ~141):
 *    tüketici bulunana kadar etiket `bekleme.ts` listesinde durur ve eşlik testi onu ayrıca gösterir.
 */

export const ETIKET_ALANLARI = [
  'sayfa',
  'liste',
  'fiyat',
  'stok',
  'gorsel',
  'kademe',
  'sss',
  'ozellik',
  'yasal',
  'vitrin-ayari',
  'satis-kipi',
  'sitemap',
] as const

export type EtiketAlani = (typeof ETIKET_ALANLARI)[number]

/**
 * `liste` etiketinin kimliği: rota türü (adres kaydı türleriyle aynı küme) ya da `menu`.
 *
 * `menu` (URN-213) bir rota türü DEĞİLDİR, sayfa listesi de değildir: kabuğun Ürünler mega menüsünün verisinin etiketidir. Kabuk her sayfada
 * çizildiği için menü verisi `urun`, `aile` ya da `kategori` listesinin etiketini taşırsa tek bir model yazımı bütün siteyi bayatlatırdı;
 * bu yüzden menünün okumaları yalnız bu etiketi taşır. Hangi tablo olayının `liste(menu)`yu çekeceği `esleme.ts`'te kurulur (ALT-313 P3).
 */
export const LISTE_TURLERI = [
  'urun',
  'aile',
  'aileSayfa',
  'kategori',
  'marka',
  'uygulama',
  'rehber',
  'menu',
] as const satisfies ReadonlyArray<RotaTuru | 'menu'>

export type ListeTuru = (typeof LISTE_TURLERI)[number]

/**
 * Tazeleme profili (plan §2.11, karar 412). `anlik`: `revalidateTag(t, { expire: 0 })`, ilk ziyaretçi eski HTML'i görmez
 * (fiyat, satış kipi, yayın durumu). `max`: `revalidateTag(t, 'max')`, bayat sunup arkada tazeler (içerik).
 */
export type TazelemeProfili = 'anlik' | 'max'

export function nextProfili(profil: TazelemeProfili): string | { expire: number } {
  return profil === 'anlik' ? { expire: 0 } : 'max'
}

export const UUID_BICIMI = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Kimlik: ':' içeremez (ayrıştırma belirsizleşmesin); '/' adres içindir. */
const KIMLIK_BICIMI = /^[A-Za-z0-9/][A-Za-z0-9/._-]{0,199}$/

/** Next etiket üst sınırı (NEXT_CACHE_TAG_MAX_LENGTH): aşan etiket sessizce YOK SAYILIR, bu yüzden burada fırlatılır. */
export const ETIKET_AZAMI_UZUNLUK = 256

const ONEK = 'vh'

export interface EtiketBilesenleri {
  kiraciId: string
  dil: Dil
  alan: EtiketAlani
  kimlik?: string
}

export function alanMi(deger: string): deger is EtiketAlani {
  return (ETIKET_ALANLARI as readonly string[]).includes(deger)
}

/** Kural dışı girdi fail-closed: fırlatır, bozuk etiket üretmez. */
export function etiketUret(b: EtiketBilesenleri): string {
  if (!UUID_BICIMI.test(b.kiraciId)) throw new Error('etiket: kiraciId UUID değil')
  if (!dilMi(b.dil)) throw new Error('etiket: bilinmeyen dil')
  if (!alanMi(b.alan)) throw new Error('etiket: bilinmeyen alan')
  if (b.kimlik !== undefined && !KIMLIK_BICIMI.test(b.kimlik)) throw new Error(`etiket: ${b.alan} kimliği kural dışı`)
  const etiket = [ONEK, b.kiraciId.toLowerCase(), b.dil, b.alan, ...(b.kimlik === undefined ? [] : [b.kimlik])].join(':')
  if (etiket.length > ETIKET_AZAMI_UZUNLUK) throw new Error(`etiket: ${b.alan} etiketi ${ETIKET_AZAMI_UZUNLUK} karakteri aşıyor`)
  return etiket
}

/** `etiketUret`'in tersi; kural dışı metin `null`. Testler ve tanı için. */
export function etiketCoz(etiket: string): EtiketBilesenleri | null {
  const [onek, kiraciId, dil, alan, ...kalan] = etiket.split(':')
  if (onek !== ONEK || kiraciId === undefined || dil === undefined || alan === undefined) return null
  if (!UUID_BICIMI.test(kiraciId) || !dilMi(dil) || !alanMi(alan) || kalan.length > 1) return null
  const kimlik = kalan[0]
  if (kimlik !== undefined && !KIMLIK_BICIMI.test(kimlik)) return null
  return kimlik === undefined ? { kiraciId, dil, alan } : { kiraciId, dil, alan, kimlik }
}

/** Okuma tarafının kullandığı kurucular; alan adı ile özellik adı eşlemesi `ETIKET_KURUCUSU`. */
export const etiket = {
  sayfa: (kiraciId: string, dil: Dil, adres: string): string => {
    if (!adres.startsWith(`/${dil}/`)) throw new Error('etiket: sayfa adresi etiketin diliyle başlamıyor')
    return etiketUret({ kiraciId, dil, alan: 'sayfa', kimlik: adres })
  },
  liste: (kiraciId: string, dil: Dil, tur: ListeTuru): string => etiketUret({ kiraciId, dil, alan: 'liste', kimlik: tur }),
  fiyat: (kiraciId: string, dil: Dil, modelId?: string): string => etiketUret({ kiraciId, dil, alan: 'fiyat', ...(modelId === undefined ? {} : { kimlik: modelId }) }),
  stok: (kiraciId: string, dil: Dil, modelId?: string): string => etiketUret({ kiraciId, dil, alan: 'stok', ...(modelId === undefined ? {} : { kimlik: modelId }) }),
  gorsel: (kiraciId: string, dil: Dil, modelId?: string): string => etiketUret({ kiraciId, dil, alan: 'gorsel', ...(modelId === undefined ? {} : { kimlik: modelId }) }),
  kademe: (kiraciId: string, dil: Dil, modelId?: string): string => etiketUret({ kiraciId, dil, alan: 'kademe', ...(modelId === undefined ? {} : { kimlik: modelId }) }),
  sss: (kiraciId: string, dil: Dil, kategoriId?: string): string => etiketUret({ kiraciId, dil, alan: 'sss', ...(kategoriId === undefined ? {} : { kimlik: kategoriId }) }),
  ozellik: (kiraciId: string, dil: Dil): string => etiketUret({ kiraciId, dil, alan: 'ozellik' }),
  yasal: (kiraciId: string, dil: Dil): string => etiketUret({ kiraciId, dil, alan: 'yasal' }),
  vitrinAyari: (kiraciId: string, dil: Dil): string => etiketUret({ kiraciId, dil, alan: 'vitrin-ayari' }),
  satisKipi: (kiraciId: string, dil: Dil): string => etiketUret({ kiraciId, dil, alan: 'satis-kipi' }),
  sitemap: (kiraciId: string, dil: Dil): string => etiketUret({ kiraciId, dil, alan: 'sitemap' }),
} as const

/** Alan -> `etiket` kurucusunun adı. Tüketici taraması (eşlik testi) çağrıları bu adlardan tanır. */
export const ETIKET_KURUCUSU = {
  sayfa: 'sayfa',
  liste: 'liste',
  fiyat: 'fiyat',
  stok: 'stok',
  gorsel: 'gorsel',
  kademe: 'kademe',
  sss: 'sss',
  ozellik: 'ozellik',
  yasal: 'yasal',
  'vitrin-ayari': 'vitrinAyari',
  'satis-kipi': 'satisKipi',
  sitemap: 'sitemap',
} as const satisfies Record<EtiketAlani, keyof typeof etiket>
