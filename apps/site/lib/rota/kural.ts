import { dilMi, type Dil } from '@/lib/dil'
import type { AdresKaydi, Parametreler, RotaTuru } from './tipler'

/**
 * Adres kuralı: tek modül (plan §2.8 madde 1; cetvel: docs/standards/adres-semasi-standard.md §1A ve A1-A4, A12-A15;
 * esas kaynak Vitrin-ERP prototipi `adres.json` `kural` alanı, K3 kararı). Sayfa ve bağlantı adresi yalnız buradan
 * üretilir; elle `/tr/` yazmak yasak (CLAUDE.md kural 7).
 *
 * Adres biçimi: `/<dil>/<bölüm>/<ad>`. Bölüm adları dile göre ayrıdır; öneksiz sabitlerin ve kök sayfaların bölümü
 * boştur. Bölüm adlarının `adres.json` `kural` metniyle aynı kaldığını `cakisma.test.ts` ölçer.
 */
export const BOLUMLER = {
  urunler: { tr: 'urunler', en: 'products' },
  'uygulama-alanlari': { tr: 'uygulama-alanlari', en: 'applications' },
  markalar: { tr: 'markalar', en: 'brands' },
  // Prototip 11-20 kararı: rehber adresi `bilgi-merkezi` ↔ `knowledge-hub`; `rehber` ↔ `guides` rezerve, yayınlanmadı.
  'bilgi-merkezi': { tr: 'bilgi-merkezi', en: 'knowledge-hub' },
} as const satisfies Record<string, Readonly<Record<Dil, string>>>

export type BolumKimligi = keyof typeof BOLUMLER

/** Sabit bölümü olan türler. `sabit` (alt bölümü slug içinde) ve `kok` (kimlik bölümün kendisi) ayrıca ele alınır. */
export const TUR_BOLUMU = {
  kategori: 'urunler',
  aileSayfa: 'urunler',
  aile: 'urunler',
  urun: 'urunler',
  uygulama: 'uygulama-alanlari',
  marka: 'markalar',
  rehber: 'bilgi-merkezi',
} as const satisfies Partial<Record<RotaTuru, BolumKimligi>>

/** Küçük harf, rakam ve tek tire; ASCII (A3). Yol ayırıcı, sorgu, `#`, boşluk ve büyük harf geçmez. */
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const SABIT_PARCA = '(?:[a-z0-9]+(?:-[a-z0-9]+)*|\\{[a-z]+\\})'
const SABIT_SLUG = new RegExp(`^${SABIT_PARCA}(?:/${SABIT_PARCA})*$`)

function bolumKimligiMi(deger: string): deger is BolumKimligi {
  return Object.hasOwn(BOLUMLER, deger)
}

function hata(kayit: AdresKaydi, dil: Dil, neden: string): Error {
  return new Error(`rota: ${kayit.tur}:${kayit.kimlik} (${dil}) ${neden}`)
}

/**
 * Kayıt + dil -> adres. O dilde sayfa yoksa (`slug` null) `null`. Kural dışı slug fail-closed: fırlatır, adres üretmez.
 * - model (`urun`): slug `-p-<sku küçük harf>` ile biter (A1, A2); SKU `-p-` içeremez, `p-` ile başlayamaz.
 * - sabit: slug alt bölümü de taşır (`yasal/kvkk`); `{param}` şablonu `parametreler` ile doldurulur.
 * - kök: kimlik bölüm adıdır (`urunler`), slug boştur.
 */
export function adresUret(kayit: AdresKaydi, dil: Dil, parametreler?: Parametreler): string | null {
  const slug = kayit.slug[dil]
  if (slug === null) return null
  const { tur } = kayit
  if (tur === 'kok') {
    if (!bolumKimligiMi(kayit.kimlik)) throw hata(kayit, dil, 'kök kimliği bilinen bir bölüm adı değil')
    if (slug !== '') throw hata(kayit, dil, 'kök kaydının slug alanı boş olmalı')
    return `/${dil}/${BOLUMLER[kayit.kimlik][dil]}`
  }
  if (tur === 'sabit') {
    if (!SABIT_SLUG.test(slug)) throw hata(kayit, dil, `sabit slug kuralına uymuyor: ${JSON.stringify(slug)}`)
    return adresDoldur(`/${dil}/${slug}`, parametreler)
  }
  if (!SLUG.test(slug)) throw hata(kayit, dil, `slug kuralına uymuyor: ${JSON.stringify(slug)}`)
  if (tur === 'urun') {
    const sku = kayit.kimlik.toLowerCase()
    if (sku.includes('-p-') || sku.startsWith('p-')) throw hata(kayit, dil, 'SKU adres ayırıcısı (-p-) içeriyor')
    const sonek = `-p-${sku}`
    if (!slug.endsWith(sonek) || slug.length === sonek.length) {
      throw hata(kayit, dil, `model slug'ı "-p-${sku}" ile bitmeli ve önünde metin olmalı: ${slug}`)
    }
  }
  return `/${dil}/${BOLUMLER[TUR_BOLUMU[tur]][dil]}/${slug}`
}

/** `{param}` yer tutucularını doldurur; verilmeyen yer tutucu olduğu gibi kalır. Değer kodlanır, boş değer reddedilir. */
export function adresDoldur(sablon: string, parametreler?: Parametreler): string {
  if (parametreler === undefined) return sablon
  return sablon.replace(/\{([a-z]+)\}/g, (yerTutucu: string, ad: string) => {
    const deger = parametreler[ad]
    if (deger === undefined) return yerTutucu
    if (deger === '') throw new Error(`rota: "${ad}" parametresi boş olamaz`)
    return encodeURIComponent(deger)
  })
}

/** A14: marka sayfası ürün adresi üretmez; "Tüm <marka> ürünleri" ürün listesinin `#marka=` parçasıdır (`?marka=` yok). */
export function markaTumUrunleriAdresi(marka: string, dil: Dil): string {
  if (!SLUG.test(marka)) throw new Error(`rota: marka kimliği slug kuralına uymuyor: ${JSON.stringify(marka)}`)
  return `/${dil}/${BOLUMLER.urunler[dil]}#marka=${encodeURIComponent(marka)}`
}

export interface AdresParcalari {
  dil: Dil
  /** Dil önekiyle son parça arasındaki yol; öneksiz sabit ve kök sayfada boştur. */
  bolum: string
  /** Adresin son parçası (slug ya da `{param}` şablonu). */
  ad: string
}

/**
 * K3 bölüm tanımı: `/<dil>/<bölüm>/<ad>`. Sorgu, `#`, boş parça, sondaki `/` ya da bilinmeyen dil taşıyan girdi adres
 * değildir (`null`). Çakışma kapısı bu ayrıştırmanın (dil, bölüm, ad) üçlüsüne bakar.
 */
export function adresParcala(adres: string): AdresParcalari | null {
  if (adres.includes('?') || adres.includes('#')) return null
  const parcalar = adres.split('/')
  const [bos, dil, ...yol] = parcalar
  if (bos !== '' || dil === undefined || !dilMi(dil) || yol.length === 0 || yol.some((p) => p === '')) return null
  const ad = yol[yol.length - 1]
  if (ad === undefined) return null
  return { dil, bolum: yol.slice(0, -1).join('/'), ad }
}
