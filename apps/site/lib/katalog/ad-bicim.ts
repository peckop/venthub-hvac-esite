import type { Dil } from '@/lib/dil'

/**
 * Model adının ekranda harf düzeni (prototip `katalog.js` `adBicim`; URN-245). Veri değişmez: YALNIZ aşağıdaki listede
 * olan, büyük harfle yazılmış sözcükler başlık biçimine çevrilir. Listede olmayan büyük harfli parça (model kodu, kısaltma,
 * marka ve seri adı) kaynakta nasılsa öyle kalır. Prototip kendi kuralıyla bazı kod parçalarını da küçültür
 * (`KOD_PARCALARI`); bu fark bilinçli düzeltmedir.
 */

/** Ürün ve seri adlarında başlık biçimine çevrilen sözcükler (20 Aralık, 1297 model adı üzerinde ölçüldü). */
const URUN_SOZCUKLERI: ReadonlySet<string> = new Set([
  'ARIETT', 'AXIAL', 'BATARYA', 'CİHAZI', 'COMFORT', 'DEUMIDO', 'EVO', 'FILO', 'FLAT', 'FOUR', 'GERİ', 'GHOST', 'GOLD',
  'HABITAT', 'HEATMASTER', 'HYPERBLADE', 'KANAL', 'LINEO', 'MEDIO', 'MICRO', 'MONO', 'NORDIK', 'NOTUS', 'PENTA', 'PHANTOM',
  'PLATT', 'PRESS', 'PUNTO', 'QUADRO', 'QUIET', 'RANGE', 'SLIMROOF', 'SULU', 'SUPER', 'TORRETTE', 'VARIO', 'VORTICEL',
])

/** Türkçe harfi olmayan Türkçe sözcükler (ISI → Isı): Türkçe kuralla küçültülür. */
const TURKCE_SOZCUKLER: ReadonlySet<string> = new Set(['ISI', 'KAZANIM', 'HIZ', 'ANAHTARI', 'ANAHTARLARI', 'ISITICI', 'ISITICILI', 'ISITICISIZ', 'ISITICILARI'])

/** Kod sayılan, prototipin küçülttüğü ama bizim olduğu gibi bıraktığımız parçalar (listede olmadıkları için korunur). */
export const KOD_PARCALARI: readonly string[] = ['ANGOL', 'ARI', 'AVEL', 'EEC', 'HCS', 'HRW', 'MEX', 'MFO', 'MGK', 'PIR', 'RECT', 'SVT', 'THCS', 'TRM', 'TRT']

export function adBicim(ad: string, dil: Dil): string {
  const yerel = dil === 'en' ? 'en-GB' : 'tr-TR'
  return ad
    .split(/(\s+)/)
    .map((w) => {
      if (!URUN_SOZCUKLERI.has(w) && !TURKCE_SOZCUKLER.has(w)) return w
      // Latin model sözcüğü Türkçe kuralla küçültülmez (noktasız ı olmasın).
      const turkce = /[ÇĞİÖŞÜ]/.test(w) || (yerel === 'tr-TR' && TURKCE_SOZCUKLER.has(w))
      const kucuk = turkce ? w.toLocaleLowerCase(yerel) : w.toLocaleLowerCase('en-US')
      return kucuk.charAt(0).toLocaleUpperCase(turkce ? yerel : 'en-US') + kucuk.slice(1)
    })
    .join('')
}
