import type { ArticleBlok } from '../../components/ds/content/ArticleBody'
import { yaziGovdesiCoz, type YaziGovdesi, type YaziSoru } from './govde'

/**
 * Bilgi Merkezi yazı sayfasının veri kurucusu (URN-204; şartname BM-80…BM-84, BM-97, BM-98, BM-173, BM-174; OPS hükmü 2, 15, 16). SAF SUNUCU modülü:
 * `icerik_yazi` satırından `YaziGovdesi` iskeletinin proplarını kurar; sözlüğe, adrese ve veritabanına ulaşmaz.
 *
 *  - Başlık `baslik_tr` kolonudur (markdown `#` başlığı değil, BM-174).
 *  - Künye: "tamamı" tek kaynaktan `okuma_dk` (hükmü 2; burada hesaplanmaz), kaynak sayısı kaynaklar listesinden, "kısa" süre giriş + Kısaca kelimelerinden (BM-82).
 *  - SSS, kaynaklar ve not gövdedeki Markdown bölümleridir (hükmü 16: kolonlar 0/18, tek kaynak Markdown).
 *  - BOŞ gövde (null, boş dizi, yalnız boşluk, hiç parça yok) `bos` döner: sayfa yayınlanmaz (çağıran 404 verir). BOZUK gövde (biçim tutmuyor) FIRLATIR:
 *    sessiz boş sayfa yok, ISR yenilemesi düşer ve son iyi sayfa korunur (hükmü 15).
 *  - Giriş paragraflarının dışındaki giriş blokları (liste, tablo) `girisEk` olarak döner; metin kaybolmaz.
 */

export interface YaziSayfaGirdisi {
  kod: string
  baslik_tr: string
  okuma_dk: number | null
  govde: unknown
}

export interface YaziBolumVerisi {
  id: string
  ad: string
  bloklar: ArticleBlok[]
}

export type YaziSayfaSonucu =
  | { durum: 'bos' }
  | {
      durum: 'var'
      ad: string
      /** Giriş paragrafları (işaretlemeli). */
      giris: string[]
      /** Girişte paragraf dışı bloklar (liste, tablo); sırayla. */
      girisEk: ArticleBlok[]
      kisaca?: Array<{ x: string }>
      bolumler: YaziBolumVerisi[]
      sss?: YaziSoru[]
      kaynaklar?: ArticleBlok[]
      not?: ArticleBlok[]
      sssVar: boolean
      kaynakVar: boolean
      kisaSn?: number
      tamamiDk?: number
      kaynakSayisi?: number
      /** Bağlantı çözücülerinin tarayacağı TÜM bloklar (giriş, bölümler, SSS, kaynaklar, not). */
      tumBloklar: ArticleBlok[]
    }

const ATIF = /\s*\[\d+(?:[,\s\u2013-]+\d+)*\]/g
const KELIME_HIZI = 200

function kelimeSayisi(metin: string): number {
  const duz = metin
    .replace(/\[([^\]]*)\]\((?:vh:|https?:)[^)\s]*\)/g, '$1')
    .replace(/\*\*/g, '')
    .replace(ATIF, '')
  return duz.split(/\s+/).filter((k) => /[\p{L}\p{N}]/u.test(k)).length
}

/** "Kısa" süre (BM-82): `max(10, round(kelime ÷ 200 × 60 / 10) × 10)`; kelime = giriş + Kısaca maddeleri, atıflar hariç. */
function kisaSure(giris: readonly string[], kisaca: ReadonlyArray<{ x: string }>): number {
  const kelime = [...giris, ...kisaca.map((m) => m.x)].reduce((t, x) => t + kelimeSayisi(x), 0)
  return Math.max(10, Math.round(((kelime / KELIME_HIZI) * 60) / 10) * 10)
}

/** Gövde `jsonb` değeri gerçekten boş mu (hiç yazı yok): null, boş dizi ya da yalnız boşluk içeren `md` blokları. */
function bosGovdeMi(govde: unknown): boolean {
  if (govde === null || govde === undefined) return true
  if (!Array.isArray(govde)) return false
  return govde.every((g: unknown) => typeof g === 'object' && g !== null && 't' in g && g.t === 'md' && 'x' in g && typeof g.x === 'string' && g.x.trim() === '')
}

export function yaziSayfaVerisi(yazi: YaziSayfaGirdisi): YaziSayfaSonucu {
  if (bosGovdeMi(yazi.govde)) return { durum: 'bos' }
  const c: YaziGovdesi = yaziGovdesiCoz(yazi.govde)
  if (c.uyarilar.includes('gövde okunamadı')) throw new Error(`yazı gövdesi okunamadı: ${yazi.kod}`)
  if (c.parcalar.length === 0) return { durum: 'bos' }

  const giris: string[] = []
  const girisEk: ArticleBlok[] = []
  let kisaca: Array<{ x: string }> | undefined
  const bolumler: YaziBolumVerisi[] = []
  let sss: YaziSoru[] | undefined
  let kaynaklar: ArticleBlok[] | undefined
  let not: ArticleBlok[] | undefined
  const notEk: ArticleBlok[] = []
  const tumBloklar: ArticleBlok[] = []

  for (const p of c.parcalar) {
    tumBloklar.push(...p.bloklar)
    if (p.tur === 'giris') {
      for (const b of p.bloklar) {
        if (b.t === 'p' && b.x) giris.push(b.x)
        else if (b.t === 'kisaca') kisaca = (b.li ?? []).flatMap((o) => (typeof o === 'object' && !Array.isArray(o) ? [{ x: o.x }] : []))
        else girisEk.push(b)
      }
    } else if (p.tur === 'bolum') {
      bolumler.push({ id: p.id, ad: p.ad, bloklar: p.bloklar })
    } else if (p.tur === 'sss') {
      sss = p.sorular
      for (const s of p.sorular) tumBloklar.push(...s.bloklar)
    } else if (p.tur === 'kaynaklar') {
      // Prototip Yazi.dc.html:40-41: kaynak bölümü yalnız numaralı listedir; listeden önceki düz paragraf ("Üretici belgelerinde verilen sayfa numaraları…")
      // "Not" kutusunda çizilir. Metin aynen kalır (depo md'si değişmez), yalnız çizildiği yer değişir; kutudaki mevcut paragrafların ardına eklenir.
      const ilkListe = p.bloklar.findIndex((b) => b.t === 'ol')
      const onParagraflar = (ilkListe < 0 ? [] : p.bloklar.slice(0, ilkListe)).filter((b) => b.t === 'p' && b.x)
      kaynaklar = ilkListe < 0 ? p.bloklar : p.bloklar.slice(ilkListe)
      notEk.push(...onParagraflar)
    } else {
      not = p.bloklar
    }
  }

  if (notEk.length > 0) not = [...(not ?? []), ...notEk]
  const kaynakSayisi =(kaynaklar ?? []).filter((b) => b.t === 'ol').reduce((t, b) => t + (b.li?.length ?? 0), 0)
  const sonuc: YaziSayfaSonucu = {
    durum: 'var',
    ad: yazi.baslik_tr,
    giris,
    girisEk,
    bolumler,
    sssVar: (sss ?? []).some((s) => s.soru !== '' && s.bloklar.length > 0),
    kaynakVar: (kaynaklar ?? []).length > 0,
    tumBloklar,
  }
  if (kisaca !== undefined && kisaca.length > 0) sonuc.kisaca = kisaca
  if (sss !== undefined) sonuc.sss = sss
  if (kaynaklar !== undefined) sonuc.kaynaklar = kaynaklar
  if (not !== undefined) sonuc.not = not
  if (giris.length > 0 || sonuc.kisaca !== undefined) sonuc.kisaSn = kisaSure(giris, sonuc.kisaca ?? [])
  if (yazi.okuma_dk !== null) sonuc.tamamiDk = yazi.okuma_dk
  if (kaynakSayisi > 0) sonuc.kaynakSayisi = kaynakSayisi
  return sonuc
}
