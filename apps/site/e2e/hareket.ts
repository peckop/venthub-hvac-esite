/**
 * Sayfa gövdesindeki hareketlerin sayımı (TSR-336, HS3-160; otopark.e2e.ts kullanır, hareket.test.ts tarayıcısız sınar).
 *
 * NİÇİN AYRI: `document.getAnimations()` sürekli hareketin (`.ha-akis`, `.ha-don`; sonsuz tekrar) yanında CSS GEÇİŞLERİNİ de verir ve
 * her özellik ayrı sayılır (tek `border-color` geçişi dört kenar = dört kayıt). Sayfa canlanırken ve kaydırılırken 120-240 ms süren geçişler oynar;
 * o anda yapılan tek sayım çizimin 7 öğesini 16 gösterdi (CI koşusu 52950900548). Sınır gevşetilmez: geçici olanlar BİTENE dek beklenir,
 * sonra kalan her hareket sayılır. Bitmeyen hareket (sürekli ya da durmadan yenilenen) sınırı aşarsa test kırmızıdır.
 */
export interface HareketOlcumu {
  /** Hiç bitmeyen (sonsuz tekrarlı) oynayan hareketler. */
  surekli: number
  /** Sonu olan (geçiş ya da sayılı tekrar) oynayan hareketler. */
  gecici: number
  /** Her hareketin öğesi ve adı/özelliği, sıralı: kırmızı olursa neyin sayıldığı günlükte görünür. */
  dokum: string[]
}

/** Tarayıcıda koşar (`page.evaluate`): dışarıdan hiçbir şeye bağlı olamaz. Duraklatılmış ve bitmiş hareketler sayılmaz. */
export function hareketleriOku(): HareketOlcumu {
  let surekli = 0, gecici = 0
  const dokum: string[] = []
  for (const a of document.getAnimations()) {
    if (a.playState !== 'running' || !(a.effect instanceof KeyframeEffect)) continue
    const oge = a.effect.target
    if (!oge?.closest('#icerik')) continue
    const sonsuz = a.effect.getComputedTiming().endTime === Infinity
    if (sonsuz) surekli++
    else gecici++
    const ad = 'animationName' in a ? a.animationName : 'transitionProperty' in a ? a.transitionProperty : a.id
    dokum.push(`${sonsuz ? 'sürekli' : 'geçici'} ${oge.tagName.toLowerCase()}.${oge.getAttribute('class') ?? ''} ${String(ad)}`)
  }
  return { surekli, gecici, dokum: dokum.sort() }
}

/** Kararlı hâl: geçici hareket kalmadı, sürekli hareket başladı ve arka arkaya iki ölçüm aynı öğeleri gösteriyor. */
export const kararli = (once: HareketOlcumu | null, simdi: HareketOlcumu): boolean =>
  once !== null && simdi.gecici === 0 && simdi.surekli > 0 && once.dokum.join('\n') === simdi.dokum.join('\n')
