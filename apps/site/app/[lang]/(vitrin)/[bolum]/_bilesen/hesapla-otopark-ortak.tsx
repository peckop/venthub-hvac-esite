'use client'

import React from 'react'
import { TextField } from '@/components/ds/form/TextField'
import type { AnaFanKarti } from '@/lib/hesaplayici/otopark-ana-fan'
import { girdiYaz, type JetAralik, type OtoparkCekirdek } from '@/lib/hesaplayici/hesap'
import type { AnaFanSecimi, KanalSonucu, Kapsama, Kip, OtoparkAday } from '@/lib/hesaplayici/otopark'
import type { GirdiHatasi, Hatalar, OtoparkAlani, OtoparkDurumu, OtoparkEylemi } from '@/lib/hesaplayici/otopark-durum'
import type { Fan } from '@/lib/hesaplayici/otopark-geometri'
import type { HesaplaMetinFn, HesaplaUrun } from './hesapla-ortak'

/** Otopark ekranının alt bileşenlerine giden bağ (TSR-332): durum, hatalar, iki kipin hesabı ve seçilenler. Hesap yapmaz. */
export interface OtoparkBagi {
  A: HesaplaMetinFn
  dil: 'TR' | 'EN'
  f: (x: number, ondalik?: number) => string
  d: OtoparkDurumu
  H: Hatalar
  yap: (e: OtoparkEylemi) => void
  /** Plan ekranda 90° dönük mü (HS3-153) */
  dik: boolean
  /** Ölçü ya da trafik hatalı: sonuç yazılmaz (HS3-120) */
  durur: boolean
  hesap: Readonly<Record<Kip, OtoparkCekirdek>>
  aday: readonly OtoparkAday[]
  sec: OtoparkAday | null
  ar: JetAralik | null
  fanlar: readonly Fan[]
  kap: Kapsama
  /** Yangın itkisi için en az fan */
  ni: number
  ana: AnaFanSecimi<AnaFanKarti> | null
  /** Ana egzoz fanı seçim debisi: yangın + pay, iki kipte aynı (HS3-175) */
  pay: number
  kanal: KanalSonucu | null
  yakin: number | null
  sigmaz: boolean
  /** Yönetmelik cümlesinin kıyas alanı; kutu hatalıysa null */
  toplam: number | null
  urunler: Readonly<Record<string, HesaplaUrun>>
}

/** Kip değişince yer oynamasın diye iki yazı üst üste durur; gizli olan yer tutar, okunmaz ve odak almaz (HS3-149). */
export function Ikili({ kip, gunluk, yangin, className }: { kip: Kip; gunluk: React.ReactNode; yangin: React.ReactNode; className?: string }) {
  return (
    <span className={'ha-ot-ikili' + (className === undefined ? '' : ' ' + className)}>
      <span aria-hidden={kip !== 'gunluk' || undefined} data-gizli={kip === 'gunluk' ? undefined : ''}>{gunluk}</span>
      <span aria-hidden={kip !== 'yangin' || undefined} data-gizli={kip === 'yangin' ? undefined : ''}>{yangin}</span>
    </span>
  )
}

/** Hata yazısı: üst sınır "En çok", alt sınır (boş, eksi, harf dahil) "En az" (HS3-121). */
export const hataYazisi = (b: Pick<OtoparkBagi, 'A' | 'f'>, h: GirdiHatasi | undefined, birim: string): string | undefined =>
  h === undefined ? undefined : b.A(h.tur === 'ust' ? 'ha.sinir' : 'ha.ot-sinir-alt', { sinir: b.f(h.sinir, h.sinir % 1 ? 1 : 0), birim })

export function Kutu({ b, alan, ad, birim, not }: { b: OtoparkBagi; alan: OtoparkAlani; ad: string; birim: string; not?: string }) {
  const hata = hataYazisi(b, b.H[alan], birim)
  return (
    <TextField
      sayisal etiket={ad} birim={birim} deger={girdiYaz(b.d.yazi[alan], b.dil)} onDeger={(deger) => b.yap({ t: 'yaz', alan, deger })}
      {...(hata === undefined ? {} : { hata })} {...(not === undefined ? {} : { aciklama: not })}
    />
  )
}
