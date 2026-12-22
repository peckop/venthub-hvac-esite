'use client'

import React from 'react'
import { useRouter } from 'next/navigation'
import { NextSteps } from '@/components/ds/navigation/NextSteps'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import { KabukListeBaglam, ListePaneliBaglam } from '@/components/kabuk/liste-saglayici'
import { listeUrunSayisi } from './liste-sayisi'

/**
 * Yazı sayfasının "Sırada ne var?" bandı (TSR-169 parça 3, BM-158…BM-160). Kalıp `seri-sirada.tsx` ile aynı: kartlar düğmedir (DS `NextSteps`),
 * bağlantılı olanlar `router.push` ile açılır. Düz veri alır; sözlük metni (`ss.*`) sunucudan gelir.
 *
 * Kartlar: (1) teklif listesinde ürün varsa "Teklif listesine git (n ürün)" ya da satış kipinde "Sepete git (n ürün)" (kip adını çağıran seçer; kabuktaki
 * liste panelini açar); liste boşken ya da henüz okunmamışken (sunucu çıktısı, ilk istemci çizimi) BU KART YOK. (2) her zaman "Öteki rehberler" (Bilgi Merkezi).
 * Seri satırları FOTOĞRAFSIZ yazılı satırdır (en çok 6, BM-158); durum satırı ("Baktığınız…") yok. Kiremit dolu düğme yok (K5).
 * BİLİNÇLİ FARK / DS notu: satırlar ve kartlar `<button>`dır, bağlantı değildir (BM-160, DS `NextSteps` bugün `href` çizmez); seri bağlantılarının SEO
 * payı yazı gövdesindeki `vh:` bağlantıları ve ilgili ürün çipleridir.
 */

export const YAZI_SIRADA_SATIR_SINIRI = 6

export interface YaziSiradaProps {
  /** "Sırada ne var?" */
  baslik: string
  /** "Başa dön" */
  basaDon: string
  /** "Yazıda geçen seriler"; satır yoksa çizilmez. */
  satirBaslik: string
  /** Yazının serileri (adres rota tablosundan); en çok 6 gösterilir. */
  satirlar: ReadonlyArray<{ ad: string; alt?: string; href: string }>
  /** "Öteki rehberler" kartı: ad ("Öteki rehberler", sondaki → silinir), alt satır ve Bilgi Merkezi adresi. */
  rehberler: { ad: string; alt?: string; href: string }
  /** Teklif listesi kartı ("Teklif listesine git ({n} ürün)" / "Sepete git ({n} ürün)" ve alt satırı); yalnız listede ürün varsa çizilir. */
  liste?: { ad: string; alt?: string }
}

export function YaziSirada({ baslik, basaDon, satirBaslik, satirlar, rehberler, liste }: YaziSiradaProps) {
  const router = useRouter()
  const mobil = React.useContext(OlcuBaglam)
  const kabukListesi = React.useContext(KabukListeBaglam)
  const panel = React.useContext(ListePaneliBaglam)
  const n = listeUrunSayisi(kabukListesi)
  const gorunen = satirlar.slice(0, YAZI_SIRADA_SATIR_SINIRI)
  const kartlar: Array<{ ad: string; alt?: string; onClick: () => void }> = []
  if (liste !== undefined && n > 0) kartlar.push({ ad: liste.ad.split('{n}').join(String(n)), ...(liste.alt === undefined ? {} : { alt: liste.alt }), onClick: () => panel.ayarla(true) })
  kartlar.push({ ad: rehberler.ad.replace(/\s*→\s*$/, ''), ...(rehberler.alt === undefined ? {} : { alt: rehberler.alt }), onClick: () => router.push(rehberler.href) })
  return (
    <NextSteps
      baslik={baslik}
      basaDon={basaDon}
      {...(gorunen.length === 0 ? {} : { satirBaslik })}
      satirlar={gorunen.map((s) => ({ ad: s.ad, ...(s.alt === undefined ? {} : { alt: s.alt }), onClick: () => router.push(s.href) }))}
      eylemler={kartlar}
      mobil={mobil}
    />
  )
}
