'use client'

import { useSearchParams } from 'next/navigation'
import React from 'react'
import type { PerformanceIhtiyac } from '@/components/ds/product/Performance'
import { ihtiyacOku } from '@/lib/katalog/sayfa/grup-istemci'
import { ModelEgri, type ModelEgriProps } from './model-egri'

/**
 * Model sayfası fan eğrisi, Hesapla'dan gelen çalışma noktasıyla (URN-433, TSR-311 / HS2-114 satır 183): "Modeli aç" bağlantısı
 * `?ihtD=<m³/h>&ihtP=<Pa>` taşır; DS `Performance` ihtiyaç alanı (debi ve basınç girişi) bu değerlerle dolu açılır. Yeni görünen öğe yoktur.
 *
 * Statik sayfa kuralı (kural 5): `useSearchParams` YALNIZ bu uçta okunur ve uç kendi `Suspense` sınırındadır; yedek çıktı bugünkü
 * (adressiz) `ModelEgri`dir, yani sunucu HTML'i ve canonical değişmez. Geçersiz, sıfır, negatif ya da aşırı değer `ihtiyacOku` ile yok sayılır
 * (grup listesi HS-143 ile aynı saf kural); adreste geçerli debi yoksa sayfa bugünkü gibi, DS'nin kendi tuttuğu boş ihtiyaçla açılır.
 * Adresten gelen değer yalnız BAŞLANGIÇTIR: kullanıcı alanları değiştirince durum DS'ye ait olur (adres yazılmaz).
 */
function AdresIhtiyaciOku(props: ModelEgriProps) {
  const arama = useSearchParams()
  const istek = ihtiyacOku(arama?.get('ihtD') ?? null, arama?.get('ihtP') ?? null)
  if (istek === null) return <ModelEgri {...props} />
  return <AdresliEgri {...props} baslangic={{ debi: istek.debi, basinc: istek.basinc }} />
}

function AdresliEgri({ baslangic, ...props }: ModelEgriProps & { baslangic: PerformanceIhtiyac }) {
  const [ihtiyac, koy] = React.useState<PerformanceIhtiyac>(baslangic)
  return <ModelEgri {...props} ihtiyac={ihtiyac} onIhtiyac={koy} />
}

export function ModelEgriAdres(props: ModelEgriProps) {
  return (
    <React.Suspense fallback={<ModelEgri {...props} />}>
      <AdresIhtiyaciOku {...props} />
    </React.Suspense>
  )
}
