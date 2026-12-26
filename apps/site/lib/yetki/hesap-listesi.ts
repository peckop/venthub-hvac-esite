import { panelAdresi } from '@/lib/panel/adres'
import { rotaAdresi } from '@/lib/rota'

import { guvenliHedef } from './istek-kapisi'
import type { ErisimKarari } from './roller'

/**
 * Giriş sonrası hesap listesi (ALT-471 dilim 1; şartname docs/plans/yeni-site-hesap-secimi-sartname-2026-12-26.md §2, §2a, §3).
 * SAF karar: ağ, çerez ve Next yok; panel kararı ve kayıt okuması çağıranın verdiği değerlerdir (DI, kural 2). Listeyi bu dosya kurar,
 * kimin listeyi isteyebileceğini (şifre doğrulaması) çağıran sağlar: yalnız `signInWithPassword` başarısından sonra ve doğrulanmış
 * kimlikten çağrılır, böylece hesap türü şifre doğrulanmadan söylenmez (§2 madde 1).
 *
 * Kurallar:
 *  - Panel yetkisi varsa (`panelKarari` = 'gec') "panel" satırı. Panel yetkisini BU DOSYA okumaz: karar dışarıdan gelir (§2 madde 4).
 *  - Kişisel hesap: panel yetkisi olmayanda HER ZAMAN; panel yetkisi olanda YALNIZ kişisel kayıt (sipariş, iade, adres) varsa.
 *  - Kurumsal ve bayi türleri SÖZLEŞMEDE durur (`HesapTuru`, `cari`) ama satır ÜRETİLMEZ: canlıda cari bağı yoktur (şartname §6 madde 1,
 *    ölçüldü 26 Aralık 2026). Firma bağı gelen dilimde bu işlev firma satırlarını da kurar.
 *  - Okuma hatası, boş sonuç ya da beklenmeyen değer `hata` döner; çağıran girişi tamamlamaz ve Hesabım'a düşmez (§2 madde 6).
 */

export const HESAP_TURLERI = ['panel', 'kisisel', 'kurumsal', 'bayi'] as const
export type HesapTuru = (typeof HESAP_TURLERI)[number]

export interface HesapSatiri {
  readonly tur: HesapTuru
  /** Firma (cari) kimliği; yalnız kurumsal ve bayi satırında, aksi hâlde `null`. */
  readonly cari: string | null
  /** Formda gönderilen ve listede aranan kararlı anahtar: `panel`, `kisisel`, `kurumsal:<cari>`, `bayi:<cari>`. */
  readonly anahtar: string
}

export type HesapListesiSonucu = { readonly tur: 'tamam'; readonly hesaplar: readonly HesapSatiri[] } | { readonly tur: 'hata' }

export interface HesapListesiGirdisi {
  /** Doğrulanmış kimliğin kimliği (`dogrulanmisKimlik`); boşsa liste kurulmaz. */
  readonly kimlikId: string
  /** `panelKarari` sonucu (kapi.ts). Başka bir panel yetkisi okuması yoktur. */
  readonly panel: ErisimKarari
  /** Aynı kimlikte sipariş, iade ya da adres kaydı var mı. Okunamazsa FIRLATIR ya da `boolean` dışı döner (liste `hata` olur; dönüş doğrulanır). */
  readonly kisiselKayitVarMi: (kimlikId: string) => Promise<unknown>
}

export function hesapAnahtari(tur: HesapTuru, cari: string | null): string {
  return tur === 'kurumsal' || tur === 'bayi' ? `${tur}:${cari ?? ''}` : tur
}

function satir(tur: HesapTuru, cari: string | null = null): HesapSatiri {
  return { tur, cari, anahtar: hesapAnahtari(tur, cari) }
}

/**
 * Varsayılan firma sıralaması (prototip giris.js:27, OPS-581): varsayılan firma en üstte ve seçili gelir. YER TUTUCUDUR: bugün firma satırı
 * üretilmediği için etkisizdir; firma bağı gelen dilimde varsayılan firma kimliği (kullanıcı profili) buraya verilir. Sıra kararlıdır
 * (diğer satırların göreli sırası değişmez); `varsayilanCari` boşsa ya da eşleşen satır yoksa girdi sırası korunur.
 */
export function varsayilanFirmaSirala(hesaplar: readonly HesapSatiri[], varsayilanCari: string | null): readonly HesapSatiri[] {
  if (varsayilanCari === null || varsayilanCari === '') return hesaplar
  return [...hesaplar.filter((h) => h.cari === varsayilanCari), ...hesaplar.filter((h) => h.cari !== varsayilanCari)]
}

export async function hesapListesiKur(girdi: HesapListesiGirdisi): Promise<HesapListesiSonucu> {
  if (typeof girdi.kimlikId !== 'string' || girdi.kimlikId === '') return { tur: 'hata' }
  const hesaplar: HesapSatiri[] = []
  if (girdi.panel === 'gec') {
    let varMi: unknown
    try {
      varMi = await girdi.kisiselKayitVarMi(girdi.kimlikId)
    } catch {
      return { tur: 'hata' }
    }
    if (typeof varMi !== 'boolean') return { tur: 'hata' }
    // Sıra prototipteki gibi (giris.js:25 `unshift`): kişisel hesap İLK ve (ipucu yoksa) seçili gelir, "Yönetim paneli" ondan sonra; kayıt yoksa panel tek satırdır.
    if (varMi) hesaplar.push(satir('kisisel'))
    hesaplar.push(satir('panel'))
  } else {
    // Panel yetkisi yoksa (ya da karar beklenmeyen bir değerse: kapalı karar) kişisel hesap tek satırdır; kayıt okuması gerekmez.
    hesaplar.push(satir('kisisel'))
  }
  // Varsayılan firma bağı henüz yok (`null`): sıralama bugün etkisizdir.
  const sirali = varsayilanFirmaSirala(hesaplar, null)
  return sirali.length === 0 ? { tur: 'hata' } : { tur: 'tamam', hesaplar: sirali }
}

/** Seçim anahtarını listede arar; listede yoksa `null` (istemci verisi yetki vermez: §2 madde 2). */
export function hesapBul(hesaplar: readonly HesapSatiri[], anahtar: string | null): HesapSatiri | null {
  if (typeof anahtar !== 'string' || anahtar === '' || anahtar.length > 96) return null
  return hesaplar.find((h) => h.anahtar === anahtar) ?? null
}

/**
 * Hesabın ilk durağı. Panel satırı panele (`/<dil>/panel`), diğerleri Hesabım'a gider; `next` yalnız `guvenliHedef` süzgecinden geçer
 * (süzgeç yalnız Hesabım'ı izinli sayar, bu yüzden panel hedefi `next` taşımaz).
 */
export function hesapHedefi(hesap: HesapSatiri, dil: 'tr' | 'en', next: string | null | undefined): string {
  return hesap.tur === 'panel' ? panelAdresi(dil) : guvenliHedef(next, dil)
}

/** Hesap seçimi sayfasının yolu: rota tablosundaki `hesap-sec` kaydından (`lib/rota/site-eki.ts`); kayıt okunamazsa sabit yol. */
export function hesapSecYolu(dil: 'tr' | 'en'): string {
  return rotaAdresi('sabit', 'hesap-sec', dil) ?? `/${dil}/auth/hesap-sec`
}

/** Seçim sayfası adresi; `next` yalnız varsayılandan FARKLI ve güvenliyse taşınır (sayfa ve eylem yine de yeniden süzer). */
export function hesapSecAdresi(dil: 'tr' | 'en', next: string | null | undefined): string {
  const yol = hesapSecYolu(dil)
  const guvenli = guvenliHedef(next, dil)
  return guvenli === guvenliHedef(null, dil) ? yol : `${yol}?next=${encodeURIComponent(guvenli)}`
}
