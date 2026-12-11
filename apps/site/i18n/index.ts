import { dilMi, type Dil } from '@/lib/dil'
import { DUZELTMELER, enDuzeltme, trDuzeltme } from './sozluk/duzeltme'
import { en } from './sozluk/en'
import { enEk, trEk } from './sozluk/site-ek'
import { tr } from './sozluk/tr'

/**
 * Yeni sitenin sözlüğü (ALT-261 Dalga 0, parça B; plan §2.7). İki kaynaktan tek sözlük döner:
 *  - üretilmiş birleşik sözlük `sozluk/{tr,en}.ts` (`scripts/sozluk-birlestir.mjs` ile üretilir, elle düzenlenmez);
 *  - yeni sitenin kendi elle yazılan metinleri `sozluk/site-ek.ts` (prototipte olmayan anahtarlar; neden ayrı olduğu
 *    o dosyanın başında). İki küme KESİŞMEZ: kesişme derleme zamanında (`SITE_EK_CAKISMASI`) ve testte kırmızıdır.
 * Üstüne düzeltme katmanı `sozluk/duzeltme.ts` yazılır (ALT-275): prototip metni bir kurala aykırıysa doğrusu orada durur
 * ve üretilmiş değeri EZER (bilerek; her satır ezdiği kaynak değeri taşır, kaynak değişince test kırmızıdır).
 * Plan §2.3 `.json` diyordu; modül `.ts`'dir çünkü depo döküm kapısı (R1) düz JSON sözlüğündeki etiket anahtarlarını
 * (eposta, tckn, vkn) kişisel alan sayar.
 *
 * Yapı kaynaktaki gibi DÜZDÜR: anahtarlar noktalı dizgi (`'tx.incele'`), değerler dizgi. Çözüm doğrudan özellik okumadır;
 * nokta ile yola bölünmez (kaynakta cümle biçiminde anahtarlar var). `{n}` gibi yer tutucular çağıranda doldurulur.
 *
 * SUNUCU tarafı için: iki dilin tamamı yaklaşık 1 MB'tır. İstemci bileşeni bu modülü içe almaz; sunucu bileşeni
 * `sozluk(dil)`'den gereken değerleri prop olarak geçirir (kural 4, RSC öncelikli). Kabuk için bu geçişi
 * `components/kabuk/dilden-metin.ts` yapar (yalnız kabuk anahtarları).
 */

/** Sözlükteki her anahtar (üretilmiş + site-ek); tür modüllerden türetilir, elle yazılmaz. */
export type SozlukAnahtari = keyof typeof tr | keyof typeof trEk | keyof typeof DUZELTMELER

export type Sozluk = Readonly<Record<SozlukAnahtari, string>>

type KumeEsit<A extends string, B extends string> = [A] extends [B] ? ([B] extends [A] ? true : false) : false

/**
 * Derleme zamanı mührü: TR ve EN anahtar kümeleri eşit değilse bu satır tip hatasıdır (eski sitedeki `en: typeof tr`
 * mührünün karşılığı; iki yönlü, çünkü fazladan anahtar da kırar). Çalışma zamanı karşılığı: sozluk.test.ts.
 */
export const ANAHTAR_PARITESI: KumeEsit<keyof typeof tr, keyof typeof en> = true

/** Aynı mühür site-ek için: `trEk` ile `enEk` anahtar kümeleri eşit değilse tip hatası. Test karşılığı: site-ek.test.ts. */
export const SITE_EK_PARITESI: KumeEsit<keyof typeof trEk, keyof typeof enEk> = true

/**
 * Site-ek anahtarı üretilmiş sözlükte de varsa (kesişim boş değilse) bu satır tip hatasıdır: ek, üretilmiş değeri
 * sessizce ezemez. Birleşimde üretilmiş değer sonra yazılır, yani kesişim olsa bile ek kazanmaz; ama kesişimin kendisi
 * hatadır ve burada derlemeyi durdurur.
 */
export const SITE_EK_CAKISMASI: [Extract<keyof typeof trEk | keyof typeof enEk, keyof typeof tr | keyof typeof en>] extends [never]
  ? true
  : false = true

/** Düzeltme anahtarı site-ek'te de varsa tip hatası: site-ek yeni sitenin kendi metnidir, düzeltilecek kaynak değildir. */
export const DUZELTME_SITE_EK_CAKISMASI: [Extract<keyof typeof DUZELTMELER, keyof typeof trEk>] extends [never] ? true : false = true

const SOZLUKLER: Readonly<Record<Dil, Sozluk>> = {
  tr: { ...trEk, ...tr, ...trDuzeltme },
  en: { ...enEk, ...en, ...enDuzeltme },
}

/** Dile göre sözlük. `dil` dışarıdan (URL) geliyorsa önce `dilMi` ile doğrulanmalı; geçersiz değer burada hata verir. */
export function sozluk(dil: Dil): Sozluk {
  if (!dilMi(dil)) throw new RangeError(`Bilinmeyen dil: ${String(dil)}`)
  return SOZLUKLER[dil]
}
