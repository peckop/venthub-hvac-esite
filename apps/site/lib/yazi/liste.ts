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

/** Sıra anahtarı: güncelleme tarihi azalan, tarihsiz sonda, eşitte kod artan. */
export function yaziSirala(yazilar: readonly KatalogYaziOzeti[]): KatalogYaziOzeti[] {
  return [...yazilar].sort((a, b) => {
    const ta = a.guncelleme_tarihi ?? ''
    const tb = b.guncelleme_tarihi ?? ''
    if (ta !== tb) return ta < tb ? 1 : -1
    return a.kod < b.kod ? -1 : a.kod > b.kod ? 1 : 0
  })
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
