import type { Dil } from '@/lib/dil'

/**
 * Model adının ekranda harf düzeni (prototip `katalog.js` `adBicim`, aynen; URN-245). Veri değişmez: büyük harfle yazılmış
 * sözcükler başlık biçimine çevrilir. Dokunulmayanlar: üç harften kısa ya da rakamlı sözcük, noktalama taşıyan sözcük,
 * kısaltmalar, seri ve marka adlarında büyük yazılan sözcükler. İlk sözcük için ayrı kural yoktur (prototipte de yok).
 */

/** Prototipin `KIS` listesi ve marka adları. */
const KISALTMALAR = ['ATEX', 'HVLS', 'EC', 'AC', 'DC', 'IP', 'PVC', 'PP', 'VMC', 'LED', 'CE', 'TSE', 'EPP', 'HEPA', 'UV', 'WC', 'SEAT', 'AVENS', 'DANFOSS', 'CASALS', 'VORTICE', 'NICOTRA', 'GEBHARDT', 'FLEXIVA']

/** Prototipte seri ve marka adlarında büyük yazılan sözcükler (20 Aralık, `katalog-2026-10-04.json` ile ölçüldü). */
const SERI_SOZCUKLERI = ['ADH', 'BVU', 'CMS', 'CRC', 'EHP', 'ELP', 'ENKELFAN', 'HRI', 'HVAC', 'JET', 'KENTALFAN', 'LINE', 'MHP', 'MPC', 'NIMAX', 'NIMUS', 'PTC', 'QBK', 'RDH', 'SAL', 'STORM', 'TIRACAMINO', 'VLT', 'VORT', 'VORTICENT']

const KORUNAN: ReadonlySet<string> = new Set([...KISALTMALAR, ...SERI_SOZCUKLERI])

/** Türkçe harfi olmayan Türkçe sözcükler (ISI → Isı). */
const TURKCE_SOZCUKLER: ReadonlySet<string> = new Set(['ISI', 'KAZANIM', 'HIZ', 'ANAHTARI', 'ANAHTARLARI', 'ISITICI', 'ISITICILI', 'ISITICISIZ', 'ISITICILARI'])

export function adBicim(ad: string, dil: Dil): string {
  const yerel = dil === 'en' ? 'en-GB' : 'tr-TR'
  return ad
    .split(/(\s+)/)
    .map((w) => {
      if (w.length < 3 || /[0-9]/.test(w) || w !== w.toLocaleUpperCase(yerel) || !/^[A-Za-zÇĞİÖŞÜçğıöşü]+$/.test(w) || KORUNAN.has(w)) return w
      // Latin model sözcüğü Türkçe kuralla küçültülmez (noktasız ı olmasın).
      const turkce = /[ÇĞİÖŞÜ]/.test(w) || (yerel === 'tr-TR' && TURKCE_SOZCUKLER.has(w))
      const kucuk = turkce ? w.toLocaleLowerCase(yerel) : w.toLocaleLowerCase('en-US')
      return kucuk.charAt(0).toLocaleUpperCase(turkce ? yerel : 'en-US') + kucuk.slice(1)
    })
    .join('')
}
