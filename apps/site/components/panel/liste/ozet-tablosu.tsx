'use client'

import { DataTable, type DataTableSatir, type DataTableSutun } from '@/components/ds/data/DataTable'
import type { OzetSonucu } from '@/lib/panel/liste/grup-ozet'
import { birimliYaz, type ListeDili } from '@/lib/panel/liste/sayi'
import type { MotorSutunu } from '@/lib/panel/liste/tipler'
import type { ListeMetni } from './metin'

/**
 * Özet tablo çizimi (LK-8, LB-8): satır × sütun değeri → ölçü; satır, sütun ve genel toplam; karşılığı olmayan hücre "tanımlı değil" ("–").
 * Boş değer "Boş" etiketiyle ve sonda. Veri `ozetle()`'den gelir (saf).
 */
export function ozetEtiketi(deger: string, metin: ListeMetni): string {
  return deger === '' ? (metin['liste.bos-deger'] ?? '') : deger
}

export function ozetSutunKimligi(i: number): string {
  return `c${i}`
}

export function OzetTablosu({ ozet, satirAd, metin, dil, etiket }: { ozet: OzetSonucu; satirAd: string; metin: ListeMetni; dil: ListeDili; etiket: string }) {
  const sayi = (v: number): string => birimliYaz(v, ozet.birim, ozet.birimOnde, dil)
  const sutunAdlari = [...ozet.sutunlar.map((s) => ozetEtiketi(s, metin)), ...(ozet.digerVar ? [metin['t.diger-2'] ?? ''] : [])]
  const sutunVar = ozet.sutunlar.length > 0 || ozet.digerVar
  const sutunlar: DataTableSutun[] = [
    { id: 'satir', ad: satirAd, esnek: true },
    ...(sutunVar ? sutunAdlari.map((ad, i) => ({ id: ozetSutunKimligi(i), ad, hiza: 'sag' as const })) : [{ id: ozetSutunKimligi(0), ad: metin['liste.ozet-n'] ?? '', hiza: 'sag' as const }]),
    ...(sutunVar ? [{ id: 'toplam', ad: metin['dt.toplam'] ?? '', hiza: 'sag' as const }] : []),
  ]
  const satirlar: DataTableSatir[] = ozet.satirlar.map((s, r) => {
    const hucreler: DataTableSatir['hucreler'] = { satir: ozetEtiketi(s, metin) }
    ;(ozet.hucre[r] ?? []).forEach((v, c) => {
      hucreler[ozetSutunKimligi(c)] = v === null ? { tanimsiz: true } : sayi(v)
    })
    if (sutunVar) hucreler.toplam = sayi(ozet.satirToplam[r] ?? 0)
    return { id: `r${r}`, hucreler }
  })
  const toplam: Record<string, string | number | null> = { satir: metin['dt.toplam'] ?? '' }
  ozet.sutunToplam.forEach((v, c) => {
    toplam[ozetSutunKimligi(c)] = sayi(v)
  })
  if (sutunVar) toplam.toplam = sayi(ozet.genel)
  return <DataTable etiket={etiket} sutunlar={sutunlar} satirlar={satirlar} toplam={toplam} metin={metin} dil={dil === 'en' ? 'EN' : 'TR'} sayfaBoyutu={Math.max(50, satirlar.length)} />
}

/** Özet tablonun indirilebilir biçimi: aynı değerler, sağa yaslı sayı sütunları (Excel'de sayı hücresi). */
export function ozetIndirimi(ozet: OzetSonucu, satirAd: string, metin: ListeMetni, dil: ListeDili): { sutunlar: MotorSutunu<number>[]; kayitlar: number[] } {
  const sutunVar = ozet.sutunlar.length > 0 || ozet.digerVar
  const adlar = sutunVar ? [...ozet.sutunlar.map((s) => ozetEtiketi(s, metin)), ...(ozet.digerVar ? [metin['t.diger-2'] ?? ''] : [])] : [metin['liste.ozet-n'] ?? '']
  const yaz = (v: number | null): string => (v === null ? '' : birimliYaz(v, ozet.birim, ozet.birimOnde, dil))
  const sutunlar: MotorSutunu<number>[] = [
    { id: 'satir', ad: satirAd, metin: (r) => (r === ozet.satirlar.length ? (metin['dt.toplam'] ?? '') : ozetEtiketi(ozet.satirlar[r] ?? '', metin)) },
    ...adlar.map((ad, c) => ({
      id: ozetSutunKimligi(c),
      ad,
      hiza: 'sag' as const,
      metin: (r: number) => yaz(r === ozet.satirlar.length ? (ozet.sutunToplam[c] ?? 0) : (ozet.hucre[r]?.[c] ?? null)),
    })),
    ...(sutunVar
      ? [{ id: 'toplam', ad: metin['dt.toplam'] ?? '', hiza: 'sag' as const, metin: (r: number) => yaz(r === ozet.satirlar.length ? ozet.genel : (ozet.satirToplam[r] ?? 0)) }]
      : []),
  ]
  return { sutunlar, kayitlar: Array.from({ length: ozet.satirlar.length + 1 }, (_, i) => i) }
}
