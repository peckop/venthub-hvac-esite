import type { ReactElement } from 'react'
import type { Metadata } from 'next'
import { sozluk } from '@/i18n'
import type { Dil } from '@/lib/dil'
import { RAF_ANAHTARLARI } from '@/lib/katalog/sayfa/anasayfa-metin'
import { BOLUMLER } from '@/lib/rota'
import { bilgiMerkeziKoku } from '@/lib/yazi/adres'
import { jsonLdMetni, listeJsonLd } from '@/lib/yazi/jsonld'
import { yaziListesi } from '@/lib/yazi/liste'
import { YAZI_YUKLEYICILERI } from '@/lib/yazi/yukleyiciler'
import { BilgiMerkeziGovdesi, type BilgiMerkeziYazi } from './bilgi-merkezi-govdesi'
import { BM_LISTE_ANAHTARLARI, BM_SERIT_ANAHTARLARI } from './bilgi-merkezi-ortak'

/**
 * Bilgi Merkezi liste sayfası (URN-204, TSR-169; şartname BM-1, BM-203, BM-211, BM-216, BM-182, BM-186; OPS hükmü 1, 2, 6, 19). Statik: çerez, başlık ve `searchParams`
 * okunmaz. Veri `lib/yazi/liste.ts`'ten (toplu okuma, yazı başına sorgu yok); sunum Tasarım'ın gövdesidir. Gövde sözlük almaz: metin burada sözlükten
 * süzülüp `metin` nesnesiyle geçilir (INV-YENI-SITE-SOZLUK-3). Okuma hatası fırlatılır, sayfa önbelleğe girmez (son iyi sayfa korunur).
 *
 * TR: liste dizine AÇIK, arama sorgusu adrese yazılmaz (istemci durumu). EN: yazı rotası yok; sayfa boş durumla açılır ve `noindex` taşır (hükmü 1).
 */

/** Sözlükten yalnız gövdenin çizdiği anahtarlar (eksik anahtar gövdede `⟦anahtar⟧` görünür, TR'ye düşülmez). */
export function sozluktenSuz(dil: Dil, anahtarlar: readonly string[]): Record<string, string> {
  const S: Readonly<Record<string, string>> = sozluk(dil)
  const sonuc: Record<string, string> = {}
  for (const anahtar of anahtarlar) {
    const deger = S[anahtar]
    if (deger !== undefined) sonuc[anahtar] = deger
  }
  return sonuc
}

/** Adresin bölüm parçası bu dilde Bilgi Merkezi kökü mü (`/tr/bilgi-merkezi`, `/en/knowledge-hub`)? */
export function bilgiMerkeziKokuMu(dil: Dil, bolum: string): boolean {
  return BOLUMLER['bilgi-merkezi'][dil] === bolum
}

/** Konu kodunun görünen adı (`ds.raf-*`); tanımsız ya da boş konuda boş (çip ve kart etiketi çizilmez). */
export function konuAdi(dil: Dil, konu: string): string {
  const anahtar = Object.entries(RAF_ANAHTARLARI).find(([kod]) => kod === konu)?.[1]
  return anahtar === undefined ? '' : sozluk(dil)[anahtar]
}

export function bilgiMerkeziUstVerisi(dil: Dil): Metadata {
  const s = sozluk(dil)
  const canonical = bilgiMerkeziKoku(dil)
  const ust: Metadata = { title: s['ds.rehberler'], description: s['ds.bm-liste-alt'] }
  const alternates = canonical === null ? undefined : { canonical }
  return {
    ...ust,
    ...(alternates === undefined ? {} : { alternates }),
    // EN: yazı yok, boş liste (OPS hükmü 1); dizine girmez, bağlantılar izlenir.
    ...(dil === 'en' ? { robots: { index: false, follow: true } } : {}),
  }
}

export async function bilgiMerkeziGovdesi(dil: Dil): Promise<ReactElement> {
  const kartlar = await yaziListesi(dil, YAZI_YUKLEYICILERI)
  const yazilar: BilgiMerkeziYazi[] = kartlar.map((k) => ({
    kimlik: k.kimlik,
    ad: k.ad,
    konu: k.konu,
    konuAd: konuAdi(dil, k.konu),
    href: k.href,
    ...(k.ozet === undefined ? {} : { ozet: k.ozet }),
    ...(k.okumaDk === undefined ? {} : { okumaDk: k.okumaDk }),
    ...(k.gorsel === undefined ? {} : { gorsel: k.gorsel }),
  }))
  const s = sozluk(dil)
  const kok = bilgiMerkeziKoku(dil)
  const ld = dil === 'tr' && kok !== null ? listeJsonLd({ kokAdres: kok, kokAd: s['ds.rehberler'] }) : []
  return (
    <>
      {ld.map((veri, i) => (
        <script key={i} type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdMetni(veri) }} />
      ))}
      <BilgiMerkeziGovdesi
        dil={dil === 'en' ? 'EN' : 'TR'}
        anasayfaHref={`/${dil}`}
        metin={sozluktenSuz(dil, BM_LISTE_ANAHTARLARI)}
        serit={sozluktenSuz(dil, BM_SERIT_ANAHTARLARI)}
        yazilar={yazilar}
      />
    </>
  )
}
