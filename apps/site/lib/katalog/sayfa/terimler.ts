import type { TermTextTerim } from '@/components/ds/content/TermText'
import type { Dil } from '@/lib/dil'
import { rotaAdresi } from '@/lib/rota'
import sozluk from './terimler.json'

/**
 * Terim kutuları (URN-339 madde 10, TSR-217). Prototip: `Aile.dc.html:193` (`terimler`: her terim için `href` rehber adresi,
 * `hrefMetin` "Rehberde oku →"), sözlük `assets/veri/terimler.json` (GEÇİCİ tanımlar; kesin metni İçerik yazar, `_damga`).
 *
 * Rehber adresi yeni sitenin adres üreticisinden gelir (`rotaAdresi('rehber', slug, dil)`, elle dil öneki yok). Rehber kaydı yoksa ya da
 * yazı o dilde çizilmiyorsa (bugün EN rehber yazısı yok) `href` ve `hrefMetin` hiç verilmez: ölü bağlantı üretilmez.
 * `rehberdeOku` sözlükten gelen etikettir (`ds.rehberde-oku`); istemci uçları sözlüğü içe alamadığı için çağıran (sunucu) geçirir.
 */
interface HamTerim {
  terim: string
  esler?: string[]
  tanim: string
  rehber?: string
}

const HAM: Record<Dil, readonly HamTerim[]> = { tr: sozluk.tr, en: sozluk.en }

export function terimListesi(dil: Dil, rehberdeOku: string): TermTextTerim[] {
  return HAM[dil].map((t) => {
    const href = t.rehber === undefined ? null : rotaAdresi('rehber', t.rehber, dil)
    return {
      terim: t.terim,
      ...(t.esler === undefined ? {} : { esler: [...t.esler] }),
      tanim: t.tanim,
      ...(href === null ? {} : { href, hrefMetin: rehberdeOku }),
    }
  })
}
