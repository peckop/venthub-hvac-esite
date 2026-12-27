'use client'

import React from 'react'
import { useRouter } from 'next/navigation'
import { SectionHeading } from '@/components/ds/content/SectionHeading'
import { CompareTable, type CompareTableSatir } from '@/components/ds/data/CompareTable'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import { SeriSerit, type SeriSeritProps } from './seri-ust'

/**
 * Seri ailesi sayfasının seri seçimi ve iki seri tablosu (URN-312, AL-34, AL-42, AL-43, AL-44). Seçili seri "Ölçüler" ve "Aksesuarlar" bölümlerinin
 * hangi seriyi gösterdiğini belirler (prototipte varsayılan en sessiz seri); fark tablosunun sütun başlığı seriyi seçer (adres değişmez, seçili sütun
 * işaretlenir); "Serileri kıyasla" tablosunun sütun başlığı da aynı seçimi yapar (URN-410, prototip Aile.dc.html:175 `onAc: sec(id)`; seri sayfasına geçiş seri kartındaki "incele" bağlantısındadır). Sunucu her serinin bölümünü hazır düğüm olarak verir, burada yalnız seçilen
 * çizilir. Seçili serinin verisi yoksa bölümün başlığı da şerit sekmesi de çıkmaz (boş başlık yok; prototip `Aile.dc.html:176` seçili seriye göre gizler).
 */

interface SecimBaglami {
  secili: number
  sec: (i: number) => void
}

const SecimBaglam = React.createContext<SecimBaglami | null>(null)

export function AileSecimSaglayici({ varsayilan, children }: { varsayilan: number; children: React.ReactNode }) {
  const [secili, sec] = React.useState(varsayilan)
  const deger = React.useMemo(() => ({ secili, sec }), [secili])
  return <SecimBaglam.Provider value={deger}>{children}</SecimBaglam.Provider>
}

/** Seçili serinin dizini (aile sayfasında); sağlayıcının dışındaysa `null`. Katalog modu açılış sayfasını seçili seriden alır (prototip Aile.dc.html:127). */
export function useAileSecili(): number | null {
  return React.useContext(SecimBaglam)?.secili ?? null
}

/** Seçili serinin düğümünü çizer; seçili seride düğüm yoksa (`null`) hiçbir şey çizmez. */
export function AileSecimGoster({ dugumler }: { dugumler: ReadonlyArray<React.ReactNode> }) {
  const baglam = React.useContext(SecimBaglam)
  const i = baglam?.secili ?? 0
  return <>{dugumler[i] ?? null}</>
}

/** Seçili seriye bağlı bölüm: seçili seride düğüm yoksa başlık da çizilmez (boş bölüm başlığı yok). */
/** `alt`: seri başına başlık altı kaynak satırı (AL-42; seri sırasıyla, kaynağı olmayan seri `undefined`). */
export function AileSecimBolumu({ id, baslik, dugumler, alt }: { id: string; baslik: string; dugumler: ReadonlyArray<React.ReactNode>; alt?: ReadonlyArray<string | undefined> }) {
  const baglam = React.useContext(SecimBaglam)
  const dugum = dugumler[baglam?.secili ?? 0] ?? null
  if (dugum === null) return null
  const kaynak = alt?.[baglam?.secili ?? 0]
  return (
    <section id={id} data-bolum="" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bolum-ic)', scrollMarginTop: 'var(--capa-pay)' }}>
      <SectionHeading baslik={baslik} {...(kaynak === undefined ? {} : { alt: kaynak })} />
      {dugum}
    </section>
  )
}

export interface AileSeritProps extends SeriSeritProps {
  /** Seçili seri bu dizinlerdeyse ilgili bölümün sekmesi çıkmaz: `{ bölüm kimliği: verisi olmayan seri dizinleri }`. */
  yoksa: Record<string, readonly number[]>
}

/** Bölüm şeridi: seçili serinin verisi olmayan bölümün sekmesi çizilmez (`AileSecimBolumu` ile aynı kural). */
export function AileSerit({ yoksa, bolumler, ...oteki }: AileSeritProps) {
  const secili = React.useContext(SecimBaglam)?.secili ?? 0
  return <SeriSerit {...oteki} bolumler={bolumler.filter((b) => !(yoksa[b.id]?.includes(secili) ?? false))} />
}

export interface AileTabloKolonu {
  marka?: string
  kisa: string
  tam: string
  href: string
}

export interface AileTablosuProps {
  /** `sec`: sütun başlığı seriyi seçer (adres değişmez); `ac`: seri sayfasını açar. */
  davranis: 'sec' | 'ac'
  kolonlar: AileTabloKolonu[]
  satirlar: Array<{ ad: string; birim?: string; degerler: Array<string | null> }>
  not?: string
  /** Seçili sütunun altındaki etiket ("seçili"); yalnız `sec` davranışında. */
  seciliEtiket?: string
  /** Kart içi biçim (prototip `serikiyas`: kartIci): telefonda satır adı değerlerin ÜSTÜNDE, sütunlar yığılı (URN-410, 375'te ölçüldü). */
  kartIci?: boolean
  /** Verilirse tablo açılır satırın içinde durur (prototip `fark`: baslik + altBaslik, açık gelir); CompareTable 64 px satır + açık gövde çizer. */
  baslik?: string
  altBaslik?: string
  dil: 'tr' | 'en'
}

export function AileTablosu({ davranis, kolonlar, satirlar, not, seciliEtiket, kartIci = false, baslik, altBaslik, dil }: AileTablosuProps) {
  const router = useRouter()
  const mobil = React.useContext(OlcuBaglam)
  const baglam = React.useContext(SecimBaglam)
  const [acik, setAcik] = React.useState(true)
  const tablo: CompareTableSatir[] = satirlar.map((s) => ({ ad: s.ad, ...(s.birim === undefined ? {} : { birim: s.birim }), degerler: s.degerler }))
  const seciliSutun = davranis === 'sec' && baglam !== null
  return (
    <CompareTable
      kolonlar={kolonlar.map((k, i) => ({
        ...(k.marka === undefined ? {} : { marka: k.marka }),
        kisa: k.kisa,
        tam: k.tam,
        onAc: (e: React.MouseEvent) => {
          if (davranis === 'sec' && baglam !== null) {
            e.preventDefault()
            baglam.sec(i)
            return
          }
          router.push(k.href)
        },
      }))}
      satirlar={tablo}
      {...(seciliSutun ? { secili: baglam.secili, ...(seciliEtiket === undefined ? {} : { seciliEtiket }) } : {})}
      {...(not === undefined ? {} : { not })}
      mobil={mobil}
      {...(kartIci ? { kartIci: true } : {})}
      {...(baslik === undefined ? {} : { baslik, acik, onAcik: setAcik, ...(altBaslik === undefined ? {} : { altBaslik }) })}
      dil={dil === 'tr' ? 'TR' : 'EN'}
    />
  )
}
