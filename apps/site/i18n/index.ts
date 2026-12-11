import { dilMi, type Dil } from '@/lib/dil'
import { en } from './sozluk/en'
import { tr } from './sozluk/tr'

/**
 * Yeni sitenin sözlüğü (ALT-261 Dalga 0, parça B; plan §2.7). Birleşik sözlük `sozluk/{tr,en}.ts` modüllerindedir ve
 * `scripts/sozluk-birlestir.mjs` ile üretilir (elle düzenlenmez). Plan §2.3 `.json` diyordu; modül `.ts`'dir çünkü depo
 * döküm kapısı (R1) düz JSON sözlüğündeki etiket anahtarlarını (eposta, tckn, vkn) kişisel alan sayar.
 *
 * Yapı kaynaktaki gibi DÜZDÜR: anahtarlar noktalı dizgi (`'tx.incele'`), değerler dizgi. Çözüm doğrudan özellik okumadır;
 * nokta ile yola bölünmez (kaynakta cümle biçiminde anahtarlar var). `{n}` gibi yer tutucular çağıranda doldurulur.
 *
 * SUNUCU tarafı için: iki dilin tamamı yaklaşık 1 MB'tır. İstemci bileşeni bu modülü içe almaz; sunucu bileşeni
 * `sozluk(dil)`'den gereken değerleri prop olarak geçirir (kural 4, RSC öncelikli).
 */

/** Çıktı sözlüğündeki her anahtar; tür JSON'dan türetilir, elle yazılmaz. */
export type SozlukAnahtari = keyof typeof tr

export type Sozluk = Readonly<Record<SozlukAnahtari, string>>

type KumeEsit<A extends string, B extends string> = [A] extends [B] ? ([B] extends [A] ? true : false) : false

/**
 * Derleme zamanı mührü: TR ve EN anahtar kümeleri eşit değilse bu satır tip hatasıdır (eski sitedeki `en: typeof tr`
 * mührünün karşılığı; iki yönlü, çünkü fazladan anahtar da kırar). Çalışma zamanı karşılığı: sozluk.test.ts.
 */
export const ANAHTAR_PARITESI: KumeEsit<keyof typeof tr, keyof typeof en> = true

const SOZLUKLER: Readonly<Record<Dil, Sozluk>> = { tr, en }

/** Dile göre sözlük. `dil` dışarıdan (URL) geliyorsa önce `dilMi` ile doğrulanmalı; geçersiz değer burada hata verir. */
export function sozluk(dil: Dil): Sozluk {
  if (!dilMi(dil)) throw new RangeError(`Bilinmeyen dil: ${String(dil)}`)
  return SOZLUKLER[dil]
}
