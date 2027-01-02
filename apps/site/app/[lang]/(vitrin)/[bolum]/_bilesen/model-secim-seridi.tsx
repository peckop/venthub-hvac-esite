'use client'

import { Suspense, useContext, useState, type MouseEvent } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { ProductFinder, type ProductFinderKosul } from '@/components/ds/navigation/ProductFinder'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import { BULUCU_SORULARI, bAdresiniOku, bAdresiniYaz, kosulKaldir, type BAdresi, type BulucuSorusu } from '@/lib/katalog/sayfa/tur-bulucu'

/**
 * Model sayfasının "Seçiminiz" özet şeridi (MD-26; prototip `Urun.dc` `bulucu`, DS `ProductFinder` kip 'ozet'). Şerit YALNIZ adreste bulucu
 * seçimi (`?b=~motor.AC~cap.100`) varsa çizilir; yoksa hiçbir şey çizilmez (boş şerit yok). Sayfa önbellekli kalır: `useSearchParams` yalnız
 * bu uçta, kendi `Suspense` sınırında okunur (kural 5); sunucu yedeği şeridi çizmez. Seçili çip "✕ etiket" olur, tıklayınca kalkar ve adres
 * güncellenir (geçmişe kayıt eklenmez). "← Seçiminize dön": aynı siteden gelindiyse bir geri, değilse Ürünler köküne seçimle (`?b=`).
 */

export interface ModelSecimSeridiProps {
  /** `turBulucuMetni`: "Seçiminiz", "← Seçiminize dön", "Seçimi kaldır" ve `ds.bul-<soru>-<değer>` etiketleri. */
  metin: Record<string, string>
  /** Ürünler kökü adresi ("← Seçiminize dön" hedefi); rota tablosunda yoksa `null` (geri gidilemezse seçim kaldırılır). */
  donAdresi: string | null
}

/** Çip etiketi: çap sayıdan ("Ø100 mm"), öteki sorular sözlükten; sözlükte yoksa ham değer. */
function etiket(soru: BulucuSorusu, deger: string, metin: Record<string, string>): string {
  if (soru === 'cap') return `\u00D8${deger} mm`
  return metin[`ds.bul-${soru}-${deger}`] ?? deger
}

function adreseYaz(kod: string): void {
  try {
    const url = new URL(window.location.href)
    if (kod === '') url.searchParams.delete('b')
    else url.searchParams.set('b', kod)
    window.history.replaceState(window.history.state, '', url)
  } catch {
    // Adres yazılamazsa şerit yine çalışır; yalnız paylaşılabilir adres güncellenmez.
  }
}

export function ModelSecimSeridi(props: ModelSecimSeridiProps) {
  return (
    <Suspense fallback={null}>
      <SecimAdresOkuyucu {...props} />
    </Suspense>
  )
}

function SecimAdresOkuyucu(props: ModelSecimSeridiProps) {
  const sp = useSearchParams()
  return <SecimSeridi {...props} ilkB={sp.get('b')} />
}

function SecimSeridi({ metin, donAdresi, ilkB }: ModelSecimSeridiProps & { ilkB: string | null }) {
  const router = useRouter()
  const mobil = useContext(OlcuBaglam)
  const [b, setB] = useState<BAdresi>(() => bAdresiniOku(ilkB))
  const kosullar = BULUCU_SORULARI.filter((q) => b.kosul[q] !== undefined)
  // Telefonda çizilmez (tür sayfasındaki "Seçiminiz" paneliyle aynı kural, TR-32).
  if (mobil || (b.on === '' && kosullar.length === 0)) return null

  const temizle = (): void => {
    setB({ on: '', kosul: {}, ek: [] })
    adreseYaz('')
  }
  const kaldir = (soru: BulucuSorusu): void => {
    const kosul = kosulKaldir(b.kosul, soru)
    setB({ ...b, kosul })
    adreseYaz(bAdresiniYaz(b.on, kosul, b.ek))
  }
  const don = (e: MouseEvent): void => {
    e.preventDefault()
    let ic = false
    try {
      ic = document.referrer !== '' && new URL(document.referrer).origin === window.location.origin && window.history.length > 1
    } catch {
      ic = false
    }
    if (ic) {
      router.back()
      return
    }
    if (donAdresi === null) {
      temizle()
      return
    }
    const kod = bAdresiniYaz(b.on, b.kosul, b.ek)
    router.push(kod === '' ? donAdresi : `${donAdresi}?b=${encodeURIComponent(kod)}`)
  }
  const cipler: ProductFinderKosul[] = [
    { id: 'sil', ad: `\u2715 ${metin['ds.bul-kaldir'] ?? ''}`, secili: false, onClick: temizle },
    ...kosullar.flatMap((q): ProductFinderKosul[] => {
      const deger = b.kosul[q]
      return deger === undefined ? [] : [{ id: `s-${q}`, ad: `\u2715 ${etiket(q, deger, metin)}`, secili: true, onClick: () => kaldir(q) }]
    }),
  ]
  return <ProductFinder kip="ozet" kosullar={cipler} onDon={don} metin={metin} mobil={false} />
}
