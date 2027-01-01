import type { KesisimNokta } from '@/components/ds/data/fanEgrisi'

/**
 * Bulunan nokta gerçekten fan eğrisi ile hattın KESİŞİMİ mi (TSR-311). `kesisim`, eğri hattı kesmeden biterse eğrinin son noktasını döndürür; o nokta çalışma noktası
 * değildir: hüküm verilmez. Hesapla'nın fan seçimi (`fan-secim.ts`) ve karşılaştırma penceresi (URN-447) aynı denetimi kullanır, ikinci kopya yoktur.
 */
export function hattiKeser(x: KesisimNokta, Q: number, P: number): boolean {
  const hat = P * (x.q / Q) * (x.q / Q)
  const p = x.p ?? 0
  return !(p > hat * 1.02 + 1 || p < hat * 0.98 - 1)
}
