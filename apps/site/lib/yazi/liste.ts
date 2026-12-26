import type { Dil } from '../dil'
import type { AnaSayfaYukleyicileri } from '../katalog/sayfa/anasayfa-yukle'
import { yaziFotograflari } from '../katalog/sayfa/anasayfa-rehber'
import type { KatalogYaziOzeti } from '../services/katalog/tipler'
import { yaziAdresi } from './adres'

/**
 * Bilgi Merkezi liste sayfasının veri kurucusu (URN-204; şartname BM-27, BM-30, BM-36, BM-48…BM-55, BM-211, BM-216; OPS hükmü 1, 2, 6, 19).
 * Yükleyiciler DI ile gelir (testte sahte; gerçek bağlama `yukleyiciler.ts`). Hepsi toplu okumadır: yazı başına sorgu yok.
 *
 *  - EN: yazı rotası üretilmez, liste BOŞ döner (sayfa boş durumla açılır, noindex; hükmü 1) ve hiçbir okuma yapılmaz.
 *  - Sıra: güncelleme tarihi yeniden eskiye; eşitte `kod`; tarihsiz yazı sonda (hükmü 6). Tarih kartta ve sayfada görünmez.
 *  - Okuma süresi tek kaynaktan `icerik_yazi.okuma_dk` (hükmü 2); özet `kart_ozeti_tr` (boşsa kartta özet çizilmez); adres rota kuralıyla.
 *  - Fotoğraf yazının KENDİ serisindendir (ana sayfa şeridiyle ortak kural, `yaziFotograflari`): veri yoksa kart fotoğrafsız çizilir, fotoğraf uydurulmaz.
 *  - Okuma hatası yutulmaz (yarım liste dönmez; ISR yenilemesi düşerse son iyi sayfa korunur).
 */

export type YaziListeYukleyicileri = Pick<
  AnaSayfaYukleyicileri,
  'rehberAileBaglari' | 'yayindakiSeriler' | 'fotografliModeller' | 'aileModelleri' | 'modelGorselleri'
> & {
  yaziOzetleri(): Promise<readonly KatalogYaziOzeti[]>
}

export interface YaziListeKarti {
  /** Yazı kodu. */
  kimlik: string
  ad: string
  ozet?: string
  /** Konu kodu (`icerik_yazi.raf`); yoksa boş dizge (çağıran konu adını sözlükten çözer). */
  konu: string
  okumaDk?: number
  gorsel?: string
  href: string
}

/**
 * Sıra anahtarı (prototip BilgiMerkezi.dc.html:46-47 `tz` + `tarih` ikinci anahtarı): ilk anahtar `guncelleme_tarihi`, yoksa `yayin_tarihi`, azalan;
 * eşitte `yayin_tarihi` azalan; hâlâ eşitse kod artan (kararlı). Tarihsiz yazı sonda. (URN-406 madde 10: aynı güncelleme gününe düşen yazılar yayın tarihine göre dizilir.)
 */
export function yaziSirala(yazilar: readonly KatalogYaziOzeti[]): KatalogYaziOzeti[] {
  const ilk = (y: KatalogYaziOzeti): string => y.guncelleme_tarihi ?? y.yayin_tarihi ?? ''
  const azalan = (a: string, b: string): number => (a === b ? 0 : a < b ? 1 : -1)
  return [...yazilar].sort((a, b) => azalan(ilk(a), ilk(b)) || azalan(a.yayin_tarihi ?? '', b.yayin_tarihi ?? '') || (a.kod < b.kod ? -1 : a.kod > b.kod ? 1 : 0))
}

export async function yaziListesi(dil: Dil, y: YaziListeYukleyicileri): Promise<YaziListeKarti[]> {
  if (dil !== 'tr') return []
  const ozetler = yaziSirala(await y.yaziOzetleri())
  if (ozetler.length === 0) return []
  const [baglar, seriler, fotografliKimlikler] = await Promise.all([y.rehberAileBaglari(), y.yayindakiSeriler(), y.fotografliModeller()])
  const adresli = ozetler.flatMap((o) => {
    const href = yaziAdresi(o.kod, o.slug_tr, dil)
    return href === null ? [] : [{ o, href }]
  })
  const fotograflar = await yaziFotograflari(adresli.map((a) => a.o.id), baglar, seriler, y, new Set(fotografliKimlikler))
  return adresli.map(({ o, href }) => {
    const kart: YaziListeKarti = { kimlik: o.kod, ad: o.baslik_tr, konu: o.raf ?? '', href }
    const ozet = o.kart_ozeti_tr?.trim() ?? ''
    if (ozet !== '') kart.ozet = ozet
    if (o.okuma_dk !== null) kart.okumaDk = o.okuma_dk
    const gorsel = fotograflar.get(o.id)
    if (gorsel !== undefined) kart.gorsel = gorsel
    return kart
  })
}
