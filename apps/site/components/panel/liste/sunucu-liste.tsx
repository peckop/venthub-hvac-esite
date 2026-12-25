'use client'

import { usePathname, useRouter } from 'next/navigation'
import { startTransition, useEffect, useState } from 'react'

import type { FilterRailBlok } from '@/components/ds/listing/FilterRail'
import type { ListToolbarSuzgec } from '@/components/ds/listing/ListToolbar'
import { adresiOku, adresiYaz } from '@/lib/panel/liste/adres'
import type { ListeDurumu, SunucuSayfasi } from '@/lib/panel/liste/tipler'

import { ListeCekirdegi } from './cekirdek'
import type { ListeOrtak } from './tipler'

/**
 * SUNUCU kipi (şartname D-2): durum (arama, süzgeçler, sıralama, sayfa) ADRESTEDİR; veri sunucu bileşeninden sayfa başına gelir.
 * Bu bileşen veriyi ÇEKMEZ: çağıran sayfa `sayfaVerisi` (sayfa satırları + toplam) ve `sorgu` (sayfanın searchParams'ından üretilmiş
 * `lk-` sorgusu) verir; durum her çizimde `sorgu`'dan türetilir. Değişiklikte `router.replace` sunucuyu yeni parametrelerle yeniden çizdirir.
 * Gruplama ve özet bu kipte YOKTUR (bütün kayıtlar bellekte değil). Süzgeç seçenekleri ve sayıları sunucudan gelir (`suzgecSecenekleri`).
 * Sorgu parametreleri: `lib/panel/liste/sunucu.ts` (`sunucuSorgusu`) ve RPC `katalog_panel_model_liste` imzası. useSearchParams KULLANILMAZ.
 */
export interface SunucuListeProps<T> extends ListeOrtak<T> {
  sayfaVerisi: SunucuSayfasi<T>
  sorgu: string
  /** Sütun kimliği → seçenekler (kod, görünen ad, isteğe bağlı sayı). */
  suzgecSecenekleri?: Readonly<Record<string, ReadonlyArray<{ deger: string; ad?: string; n?: number }>>>
  /** Süzgeç bloğu başlıkları (varsayılan sütun adı). */
  suzgecBasliklari?: Readonly<Record<string, string>>
  /** Araç çubuğu süzgecinde "Hepsi" seçeneğinin yeri (sütun kimliği → `bas` ya da `son`); verilmeyen sütunda `bas` (bugünkü). Yalnız `suzgecYeri = 'arac'`. */
  suzgecHepsiYeri?: Readonly<Record<string, 'bas' | 'son'>>
  /** Sol sütunda süzgeç bloklarından sonra çizilen ek bloklar (ör. arka ucu olmayan "Henüz açık değil" blokları). */
  ekBloklar?: FilterRailBlok[]
  /** Süzgeç seçeneklerinde seçilemeyen (bilgi satırı) değerler: seçilince hiçbir şey değişmez (ör. okunamayan seri listesi için "Henüz açık değil"). */
  secilemezDegerler?: readonly string[]
  /**
   * Araç çubuğu süzgeçlerinin son düzeni (yalnız `suzgecYeri = 'arac'`): `suzgecSecenekleri`nden üretilen süzgeçler kimliğiyle verilir; ekran
   * kendi süzgeçlerini (ör. ağaçtan Grup, Tür, Marka; verisi olmayan "Henüz açık değil" düğmeleri) ekleyip SIRAYI belirler. Verilmezse üretilenler olduğu gibi.
   */
  aracSuzgecDuzeni?: (uretilen: ReadonlyMap<string, ListToolbarSuzgec>) => ListToolbarSuzgec[]
}

/** Sunucudan yanıt gelmezse bekleyen sorgu bu süre sonra bırakılır (başarısız istek durumda takılı kalmaz). */
const BEKLEYEN_SURE_MS = 8000

export function SunucuListe<T>(p: SunucuListeProps<T>) {
  const router = useRouter()
  const yol = usePathname()
  const M = (k: string): string => p.metin[k] ?? ''
  // Bekleyen sorgu: `router.replace` sunucudan yanıt gelene dek `p.sorgu` eski kalır. Yanıt gelmeden ikinci bir değişiklik eski
  // sorgudan kurulursa ilkini silerdi; bu yüzden gönderilmiş ama henüz yanıtlanmamış sorgu durumda tutulur ve sonraki değişiklik
  // onun ÜSTÜNE uygulanır (son durum kazanır, ilk değişiklik kaybolmaz). Bekleyen KESİN düşer: `p.sorgu` değiştiğinde (yanıt geldi;
  // sonradan aynı eski sorguya dönülse bile eski bekleyen dirilmez: S0 → A → S0) ve yanıt hiç gelmezse (istek başarısız) süre dolunca.
  const [bekleyen, setBekleyen] = useState<{ from: string; sorgu: string } | null>(null)
  const [gorulenSorgu, setGorulenSorgu] = useState(p.sorgu)
  if (gorulenSorgu !== p.sorgu) {
    setGorulenSorgu(p.sorgu)
    setBekleyen(null)
  }
  useEffect(() => {
    if (bekleyen === null) return undefined
    const t = window.setTimeout(() => setBekleyen(null), BEKLEYEN_SURE_MS)
    return () => window.clearTimeout(t)
  }, [bekleyen])
  const etkinSorgu = bekleyen !== null && bekleyen.from === p.sorgu ? bekleyen.sorgu : p.sorgu
  const durum: ListeDurumu = { ...adresiOku(etkinSorgu), grup: null, ozet: null }

  const onDurum = (yeni: ListeDurumu): void => {
    const qs = adresiYaz(etkinSorgu, { ...yeni, grup: null, ozet: null })
    setBekleyen({ from: p.sorgu, sorgu: qs })
    startTransition(() => router.replace(qs === '' ? yol : `${yol}?${qs}`, { scroll: false }))
  }

  const suzgecBloklari: FilterRailBlok[] = Object.entries(p.suzgecSecenekleri ?? {}).flatMap(([id, secenekler]) => {
    if (secenekler.length === 0) return []
    const secili = durum.suzgec[id]
    const degistir = (deger: string | null): void => {
      if (deger !== null && p.secilemezDegerler?.includes(deger) === true) return
      const yeni: Record<string, string> = { ...durum.suzgec }
      if (deger === null) delete yeni[id]
      else yeni[id] = deger
      onDurum({ ...durum, suzgec: yeni, sayfa: 1 })
    }
    return [
      {
        id,
        baslik: p.suzgecBasliklari?.[id] ?? p.sutunlar.find((s) => s.id === id)?.ad ?? id,
        ogeler: [
          { ad: M('isv.s-hepsi'), secili: secili === undefined, onClick: () => degistir(null) },
          ...secenekler.map((o) => ({ ad: o.ad ?? o.deger, n: o.n, secili: secili === o.deger, onClick: () => degistir(secili === o.deger ? null : o.deger) })),
        ],
      },
    ]
  })

  // Araç çubuğu kipi (AS-8): aynı seçenekler araç çubuğunda süzgeç düğmesi olur; sol blok çizilmez.
  const uretilenAracSuzgecleri = new Map<string, ListToolbarSuzgec>(
    p.suzgecYeri !== 'arac'
      ? []
      : Object.entries(p.suzgecSecenekleri ?? {}).flatMap(([id, secenekler]): Array<[string, ListToolbarSuzgec]> => {
          if (secenekler.length === 0) return []
          const secili = durum.suzgec[id]
          const hepsi = { deger: '', ad: M('isv.s-hepsi') }
          const ogeler = secenekler.map((o) => ({ deger: o.deger, ad: o.ad ?? o.deger }))
          return [
            [
              id,
              {
                baslik: p.suzgecBasliklari?.[id] ?? p.sutunlar.find((s) => s.id === id)?.ad ?? id,
                secenekler: p.suzgecHepsiYeri?.[id] === 'son' ? [...ogeler, hepsi] : [hepsi, ...ogeler],
                secili: secili ?? '',
                onSec: (v: string) => {
                  if (p.secilemezDegerler?.includes(v) === true) return
                  const yeni: Record<string, string> = { ...durum.suzgec }
                  if (v === '') delete yeni[id]
                  else yeni[id] = v
                  onDurum({ ...durum, suzgec: yeni, sayfa: 1 })
                },
              },
            ],
          ]
        }),
  )
  const aracSuzgecleri: ListToolbarSuzgec[] | undefined =
    p.suzgecYeri !== 'arac' ? undefined : p.aracSuzgecDuzeni === undefined ? [...uretilenAracSuzgecleri.values()] : p.aracSuzgecDuzeni(uretilenAracSuzgecleri)

  return (
    <ListeCekirdegi
      {...p}
      kapat={{ gruplama: 'Sunucu kipinde bütün kayıtlar bellekte değil (D-2)', ozet: 'Sunucu kipinde bütün kayıtlar bellekte değil (D-2)', ...p.kapat }}
      durum={durum}
      onDurum={onDurum}
      satirlar={p.sayfaVerisi.satirlar}
      toplam={p.sayfaVerisi.toplam}
      sayfa={p.sayfaVerisi.sayfa}
      suzgecBloklari={p.suzgecYeri === 'arac' ? [] : suzgecBloklari}
      aracSuzgecleri={aracSuzgecleri}
      ekBloklar={p.ekBloklar}
    />
  )
}
