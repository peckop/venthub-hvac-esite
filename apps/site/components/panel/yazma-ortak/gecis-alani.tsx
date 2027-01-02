'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'

import type { GecisSecenegi } from '@/lib/panel/yazma-ortak/gecis'
import type { IslemSonucu } from '@/lib/panel/yazma-ortak/yazma-tipleri'

import { GecisDugmesi } from './gecis-dugmesi'

/**
 * Bir kartın durum geçişi alanı (sipariş ve iade; STS-115): `GecisDugmesi` + sunucu eylemi bağı + sayfa tazeleme + başarı iletisi.
 *
 * - `eylem` (sunucu eylemi) verilmemişse (ölçüm yolu, ya da okunamayan `updated_at`) bütün düğmeler çizilir ama devre dışıdır ("Henüz açık değil"); hiçbir çağrı yapılmaz.
 * - `beklenen`: kartın okuduğu `updated_at` HAM metni; eyleme aynen gider (iyimser kilit). `null` ise yazma kapalıdır.
 * - Başarıda `router.refresh()` listeyi tazeler ve `role="status"` iletisi gösterilir; `eski` hatasında pencerenin ana düğmesi "Yenile" olur (neden korunur).
 * Metinler çağıranın çözdüğü sözlükten gelir (`yazma-ortak/metin.ts` kısa adları); bu dosya `i18n` içe almaz.
 */
export interface GecisAlaniProps<T extends string> {
  secenekler: readonly GecisSecenegi<T>[]
  /** Hedef -> düğme adı. İşlev DEĞİL veri: sunucu bileşeni bu bileşeni çağırır ve işlev RSC sınırını geçemez. */
  etiketler: Readonly<Record<T, string>>
  kayitId: string
  beklenen: string | null
  eylem?: (kayitId: string, hedef: T, neden: string, beklenen: string) => Promise<IslemSonucu>
  metin: Record<string, string>
  basariMetni: string
  mobil?: boolean
}

export function GecisAlani<T extends string>({ secenekler, etiketler, kayitId, beklenen, eylem, metin, basariMetni, mobil = false }: GecisAlaniProps<T>) {
  const router = useRouter()
  const [basari, setBasari] = useState(false)
  const yazilabilir = eylem !== undefined && beklenen !== null
  const gorunen = yazilabilir ? secenekler : secenekler.map((s) => ({ ...s, acik: false }))

  const onay = async (hedef: T, neden: string | null): Promise<IslemSonucu> => {
    if (eylem === undefined || beklenen === null) return { ok: false, hata: { kod: 'yetkisiz' } }
    setBasari(false)
    const sonuc = await eylem(kayitId, hedef, neden ?? '', beklenen)
    if (sonuc.ok) {
      setBasari(true)
      router.refresh()
    }
    return sonuc
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)' }}>
      <GecisDugmesi secenekler={gorunen} etiket={(h) => etiketler[h] ?? h} nedenZorunlu onay={onay} metin={metin} mobil={mobil} yenile={() => router.refresh()} />
      {basari ? (
        <p role="status" style={{ margin: 0 }}>
          {basariMetni}
        </p>
      ) : null}
    </div>
  )
}
