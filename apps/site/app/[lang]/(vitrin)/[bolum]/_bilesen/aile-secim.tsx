'use client'

import React from 'react'
import { useRouter } from 'next/navigation'
import { CompareTable, type CompareTableSatir } from '@/components/ds/data/CompareTable'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'

/**
 * Seri ailesi sayfasının seri seçimi ve iki seri tablosu (URN-312, AL-34, AL-42, AL-43, AL-44). Seçili seri "Ölçüler" ve "Aksesuarlar" bölümlerinin
 * hangi seriyi gösterdiğini belirler (prototipte varsayılan en sessiz seri); fark tablosunun sütun başlığı seriyi seçer (adres değişmez),
 * "Serileri kıyasla" tablosunun sütun başlığı seriyi açar. Sunucu her serinin bölümünü hazır düğüm olarak verir, burada yalnız seçilen çizilir.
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

/** Seçili serinin düğümünü çizer; seçili seride düğüm yoksa (`null`) hiçbir şey çizmez. */
export function AileSecimGoster({ dugumler }: { dugumler: ReadonlyArray<React.ReactNode> }) {
  const baglam = React.useContext(SecimBaglam)
  const i = baglam?.secili ?? 0
  return <>{dugumler[i] ?? null}</>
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
  dil: 'tr' | 'en'
}

export function AileTablosu({ davranis, kolonlar, satirlar, not, dil }: AileTablosuProps) {
  const router = useRouter()
  const mobil = React.useContext(OlcuBaglam)
  const baglam = React.useContext(SecimBaglam)
  const tablo: CompareTableSatir[] = satirlar.map((s) => ({ ad: s.ad, ...(s.birim === undefined ? {} : { birim: s.birim }), degerler: s.degerler }))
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
      {...(not === undefined ? {} : { not })}
      mobil={mobil}
      dil={dil === 'tr' ? 'TR' : 'EN'}
    />
  )
}
