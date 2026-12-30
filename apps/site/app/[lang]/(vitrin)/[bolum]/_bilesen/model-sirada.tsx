'use client'

import React from 'react'
import { KiyasBaglam } from '@/components/ds/shell/KiyasBaglam'
import { bolumeKaydir } from '@/components/ds/shell/SectionRail'
import { KIYAS_PANELI_AC, KabukKiyasBaglam, type KiyasBilgi, type KiyasPaneliAcDetay } from '@/components/kabuk/kiyas-saglayici'
import { SeriSirada, type SeriSiradaEylem, type SeriSiradaProps } from './seri-sirada'

/**
 * Model sayfasının "Sırada ne var?" bandı (MD-53; prototip `katalog.js` `sonraki('model')`). Seri sayfasının `SeriSirada` bandını kullanır; model
 * sayfasında yalnız iki yol kartı vardır (teklif listesi ve katalog kartı kapakta ve belgelerde zaten var, tekrar etmez, 11-23 denetim):
 * "Kıyasla" ve "<Seri> serisi →". Tek modelli seride ikisi de çizilmez (kıyaslanacak kardeş yok, seri sayfası bu sayfanın aynısı, 11-24).
 *
 * "Kıyasla": bu modeli kıyasa katar; kıyasta 2 model olunca sayfanın ÜSTÜNDE kabuğun kıyas panelini açar, adres değişmez ("Kıyasla (2 model)", URN-434,
 * OPS-969; olay `KIYAS_PANELI_AC`). Kart gerçek bağlantıdır: JavaScript yokken, yeni sekmede ve Ctrl/Shift/orta tıkta karşılaştır sayfasına gider (`panelAdres`);
 * kabuğun tepsisi olayı üstlenmezse düz tıkta da o adrese gidilir. 1 modelken sayfada kalır ve model listesine kaydırır (ikinci model oradan seçilir).
 */

export interface ModelSiradaProps {
  baslik: string
  durum: string
  basaDon: string
  sku: string
  bilgi: KiyasBilgi
  /** Serinin sayfası; yoksa "seri" kartı çizilmez. */
  seriHref?: string
  seriKarti: string
  /** "Kıyasla" ve "Kıyasla ({n} model)" şablonu; `{n}` yerine sayı konur. */
  kiyaslaKarti: string
  kiyaslaNKarti: string
  altKiyas: string
  altKiyasSec: string
  altSeri: string
  /** Seride kıyaslanacak başka model var mı (`false`: tek modelli seri). */
  kardesVar: boolean
  /** "Kıyasla" 1 modelken kaydırılacak bölüm (modeller). */
  modellerHedefi: string
  /** MD-54: "<Tür>: öteki seriler" satırı (seri sayfasındaki ile aynı bant); verilmezse çizilmez. */
  satirBaslik?: string
  satirlar?: SeriSiradaProps['satirlar']
  /** Türün tüm serileri kartı (seri sayfasındaki ile aynı); verilmezse çizilmez. */
  turEylemi?: SeriSiradaEylem
}

export function ModelSirada({ baslik, durum, basaDon, sku, bilgi, seriHref, seriKarti, kiyaslaKarti, kiyaslaNKarti, altKiyas, altKiyasSec, altSeri, kardesVar, modellerHedefi, satirBaslik = '', satirlar = [], turEylemi }: ModelSiradaProps) {
  const kiyas = React.useContext(KiyasBaglam)
  const kabuk = React.useContext(KabukKiyasBaglam)
  const skular = kiyas?.skular ?? []
  const n = skular.includes(sku) ? skular.length : skular.length + 1
  const kiyasEylemi: SeriSiradaEylem[] =
    !kardesVar || kiyas === null
      ? []
      : [
          {
            ad: n >= 2 ? kiyaslaNKarti.split('{n}').join(String(n)) : kiyaslaKarti,
            alt: n >= 2 ? altKiyas : altKiyasSec,
            ...(n >= 2 && kabuk?.panelAdres !== undefined ? { href: kabuk.panelAdres(skular.includes(sku) ? skular : [...skular, sku]), bag: true } : {}),
            onClick: () => {
              if (!skular.includes(sku)) kiyas.cevir(sku, bilgi)
              if (n < 2) {
                bolumeKaydir(modellerHedefi)
                return
              }
              const liste = skular.includes(sku) ? skular : [...skular, sku]
              const detay: KiyasPaneliAcDetay = { skular: liste, ustlenildi: false }
              window.dispatchEvent(new CustomEvent<KiyasPaneliAcDetay>(KIYAS_PANELI_AC, { detail: detay }))
              if (detay.ustlenildi) return
              if (kabuk?.panelAdres) window.location.assign(kabuk.panelAdres(liste))
              else kabuk?.onKiyasla?.(liste)
            },
          },
        ]
  const seriEylemi: SeriSiradaEylem[] = !kardesVar || seriHref === undefined ? [] : [{ ad: seriKarti, alt: altSeri, href: seriHref }]
  return <SeriSirada baslik={baslik} durum={durum} basaDon={basaDon} satirBaslik={satirBaslik} satirlar={satirlar} eylemler={[...kiyasEylemi, ...seriEylemi, ...(turEylemi === undefined ? [] : [turEylemi])]} />
}
