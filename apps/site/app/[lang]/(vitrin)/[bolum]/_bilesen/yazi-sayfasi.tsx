import { cache, type ReactElement } from 'react'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { ArticleBody } from '@/components/ds/content/ArticleBody'
import { sozluk } from '@/i18n'
import type { Dil } from '@/lib/dil'
import type { KatalogRehberAile, KatalogYazi, KatalogYaziOzeti, KatalogAile } from '@/lib/services/katalog/tipler'
import { rotaAdresi } from '@/lib/rota'
import { bilgiMerkeziKoku, yaziAdresi } from '@/lib/yazi/adres'
import { satirBaglariCoz, vhAdresleriCoz, vhHedefleri } from '@/lib/yazi/baglanti'
import { jsonLdMetni, yaziJsonLd } from '@/lib/yazi/jsonld'
import { yaziSayfaVerisi } from '@/lib/yazi/sayfa-verisi'
import { yaziSerileri } from '@/lib/yazi/seriler'
import { yaziBolumuMu } from '@/lib/yazi/statik'
import { YAZI_YUKLEYICILERI } from '@/lib/yazi/yukleyiciler'
import { konuAdi, sozluktenSuz } from './bilgi-merkezi'
import { YaziGovdesi } from './yazi-govdesi'
import { YAZI_ISKELET_ANAHTARLARI, YAZI_SERIT_ANAHTARLARI, YAZI_SIRADA_ANAHTARLARI } from './yazi-ortak'

/**
 * Bilgi Merkezi yazı sayfası (URN-204, TSR-169; şartname BM-2, BM-12, BM-13, BM-183, BM-187, BM-204, BM-205; OPS hükmü 1, 5, 12, 13, 15, 16). Rota `[lang]/(vitrin)/[bolum]/[slug]`
 * içinde `bilgi-merkezi` bölümüdür; bölüm TR'dir (`yaziBolumuMu`), EN yazı rotası üretilmez ve EN adres sayfa çözümünde 404 verir. Statik/ISR: çerez, başlık ve `searchParams` okunmaz.
 *
 * Bilinmeyen slug: yazı KODU yalnız toplu yazı listesinden (`yaziOzetleri`, tek önbellek girdisi) çözülür; listede yoksa gövde sorgusu AÇILMADAN 404 (yazı başına önbellek
 * girdisi oluşmaz; URN-248 gerekçesi). YENİ yazı listede göründüğü anda sayfası ilk istekte üretilir, derleme beklemez (`dynamicParams` etkin değeri açıktır).
 * Gövde: boş gövde yayınlanmaz (404), bozuk gövde FIRLATIR (ISR yenilemesi düşer, son iyi sayfa korunur; sessiz boş sayfa yok). Metin sunucuda sözlükten süzülür.
 */

interface YaziYuku {
  ozet: KatalogYaziOzeti
  yazi: KatalogYazi
  veri: Extract<ReturnType<typeof yaziSayfaVerisi>, { durum: 'var' }>
  baglar: readonly KatalogRehberAile[]
  seriler: readonly KatalogAile[]
  ozetler: readonly KatalogYaziOzeti[]
}

/** Slug → yazı (React.cache: metadata ve sayfa aynı render'da bir kez okur). Yazı yok, yayında değil ya da boşsa `null`. */
const yukle = cache(async (slug: string): Promise<YaziYuku | null> => {
  const ozetler = await YAZI_YUKLEYICILERI.yaziOzetleri()
  const ozet = ozetler.find((o) => o.slug_tr === slug)
  if (ozet === undefined) return null
  const yazi = await YAZI_YUKLEYICILERI.yazi(ozet.kod)
  if (yazi === null) return null
  const veri = yaziSayfaVerisi({ kod: yazi.kod, baslik_tr: yazi.baslik_tr, okuma_dk: yazi.okuma_dk, govde: yazi.govde })
  if (veri.durum === 'bos') return null
  const [baglar, seriler] = await Promise.all([YAZI_YUKLEYICILERI.rehberAileBaglari(), YAZI_YUKLEYICILERI.yayindakiSeriler()])
  return { ozet, yazi, veri, baglar, seriler, ozetler }
})

export interface YaziGirdisi {
  dil: Dil
  bolum: string
  slug: string
}

/** Bu adres yazı bölümüne mi ait? (Değilse çağıran normal katalog akışına düşer.) */
export function yaziAdresiMi(dil: Dil, bolum: string): boolean {
  return yaziBolumuMu(dil, bolum)
}

/** Yazı üst verisi: başlık `baslik_tr`, açıklama `ozet_tr` (kart özetinden ayrı; boşsa yazılmaz), canonical tek, hreflang YOK. Yazı yoksa boş. */
export async function yaziUstVerisi({ slug }: YaziGirdisi): Promise<Metadata> {
  const yuk = await yukle(slug)
  if (yuk === null) return {}
  const canonical = yaziAdresi(yuk.yazi.kod, yuk.ozet.slug_tr, 'tr')
  const aciklama = yuk.yazi.ozet_tr?.trim() ?? ''
  return {
    title: yuk.yazi.baslik_tr,
    ...(aciklama === '' ? {} : { description: aciklama }),
    ...(canonical === null ? {} : { alternates: { canonical } }),
  }
}

export async function yaziGovdesi({ slug }: YaziGirdisi): Promise<ReactElement> {
  const yuk = await yukle(slug)
  if (yuk === null) notFound()
  const { ozet, yazi, veri, baglar, seriler, ozetler } = yuk
  const dil: Dil = 'tr'
  const s = sozluk(dil)
  const adres = yaziAdresi(yazi.kod, ozet.slug_tr, dil)
  const kok = bilgiMerkeziKoku(dil)
  if (adres === null || kok === null) notFound()

  const vhAdres = vhAdresleriCoz(vhHedefleri(veri.tumBloklar), { yazilar: ozetler }, dil)
  const satirBaglari = satirBaglariCoz(veri.tumBloklar, undefined, dil)
  const seriListesi = yaziSerileri(ozet.id, baglar, seriler, dil)
  const metin = sozluktenSuz(dil, YAZI_ISKELET_ANAHTARLARI)
  const siradaMetni = sozluktenSuz(dil, YAZI_SIRADA_ANAHTARLARI)
  const teklifHref = rotaAdresi('sabit', 'teklif-iste', dil)
  const konu = konuAdi(dil, yazi.raf ?? '')
  const ekBolumler = [
    ...(veri.sssVar ? [{ id: 'y-sss', ad: s['tx.e_sss'] }] : []),
    ...(veri.kaynakVar ? [{ id: 'y-kaynak', ad: s['ds.yazi-kaynaklar'] }] : []),
  ]
  const [makale, yol] = yaziJsonLd({ baslik: yazi.baslik_tr, adres, kokAdres: kok, kokAd: s['ds.rehberler'], marka: s['ds.genel-kapak-ust'] })

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdMetni(makale) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdMetni(yol) }} />
      <YaziGovdesi
        dil="TR"
        anasayfaHref={`/${dil}`}
        kokHref={kok}
        kod={yazi.kod}
        ad={veri.ad}
        metin={metin}
        serit={sozluktenSuz(dil, YAZI_SERIT_ANAHTARLARI)}
        giris={veri.giris}
        bolumler={veri.bolumler}
        vhAdres={vhAdres}
        satirBaglari={satirBaglari}
        ilgili={seriListesi}
        ekBolumler={ekBolumler}
        sirada={{
          baslik: siradaMetni['ss.sirada'] ?? '',
          basaDon: siradaMetni['ss.basa-don'] ?? '',
          satirBaslik: siradaMetni['ss.yazidaki'] ?? '',
          satirlar: seriListesi,
          rehberler: { ad: siradaMetni['ss.rehberler'] ?? '', ...(siradaMetni['ss.alt-bilgi'] === undefined ? {} : { alt: siradaMetni['ss.alt-bilgi'] }), href: kok },
          liste: { ad: siradaMetni['ss.listeye-git'] ?? '', ...(siradaMetni['ss.alt-teklif'] === undefined ? {} : { alt: siradaMetni['ss.alt-teklif'] }) },
        }}
        {...(konu === '' ? {} : { konuAd: konu })}
        {...(veri.kisaSn === undefined ? {} : { kisaSn: veri.kisaSn })}
        {...(veri.tamamiDk === undefined ? {} : { tamamiDk: veri.tamamiDk })}
        {...(veri.kaynakSayisi === undefined ? {} : { kaynakSayisi: veri.kaynakSayisi })}
        {...(teklifHref === null ? {} : { teklifHref })}
        {...(veri.kisaca === undefined ? {} : { kisaca: veri.kisaca })}
        {...(veri.sss === undefined ? {} : { sss: veri.sss })}
        {...(veri.kaynaklar === undefined ? {} : { kaynaklar: veri.kaynaklar })}
        {...(veri.not === undefined ? {} : { not: veri.not })}
        {...(veri.girisEk.length === 0 ? {} : { kisacaYuva: <ArticleBody bloklar={veri.girisEk} metin={metin} vhAdres={vhAdres} satirBaglari={satirBaglari} /> })}
      />
    </>
  )
}
