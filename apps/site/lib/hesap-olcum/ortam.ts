import type { SupabaseClient } from '@supabase/supabase-js'
import { headers } from 'next/headers'
import type { Database } from '@db/database.types'
import { OLCUM_HESAPLARI, olcumGarantiSatirlari, type OlcumGaranti, type OlcumHesabi } from './ornek-veri'
import { sahteOlcumIstemcisi } from './sahte-istemci'

/**
 * Hesabım ÖLÇÜM ORTAMI kapısı (ALT-392). Amaç: Tasarım oturumlu Hesabım'ı yerelde (localhost) örnek kullanıcı ve örnek veriyle açıp ölçsün; gerçek giriş,
 * gerçek veritabanı ya da canlı yazım gerekmesin. Üç kilit (hepsi birlikte):
 *   1. `NODE_ENV !== 'production'`: üretim derlemesinde bu dosyaya giden içe alma (`hesap/page.tsx`, aynı koşulla) derleyicide ölür; kapı yine de ilk işi budur.
 *   2. `VENTHUB_OLCUM_HESAP=dolu|bos|cari-yok` açıkça verilmiş olmalı (varsayılan KAPALI; `NEXT_PUBLIC_` DEĞİL, tarayıcıya gitmez).
 *   3. İstek `Host` başlığı yalnız `localhost`, `127.0.0.1` ya da `[::1]` (portlu olabilir): yerelde yanlışlıkla açık kalan bir ortam değişkeni, ağdan gelen
 *      bir isteğe sahte oturum vermez.
 * Sahte istemci SALT OKUNURDUR (`sahte-istemci.ts`): ağ yok, yazma yok. Eylemler (adres/fatura kaydet) bu istemciyi KULLANMAZ ve ölçüm açıkken gerçek istemciyi de KURMAZ:
 * `olcumAcikMi()` doğruysa eylem genel hatayla reddedilir (ölçüm ortamından canlı veritabanına yazım yolu yok).
 * Kilitler `src/__tests__` yerine `lib/hesap-olcum/ortam.test.ts` ile sınanır (üretimde kapalı, ortam değişkeni yok/yanlış, dış host, import bekçisi).
 */

const YEREL_HOSTLAR: ReadonlySet<string> = new Set(['localhost', '127.0.0.1', '[::1]'])

export interface OlcumOrtami {
  readonly NODE_ENV?: string
  readonly VENTHUB_OLCUM_HESAP?: string
}

/** Host başlığından portu atar ve yerel mi bakar (`localhost:3000`, `[::1]:3000`). */
export function yerelHostMu(host: string | null | undefined): boolean {
  if (typeof host !== 'string' || host === '') return false
  const ad = host.startsWith('[') ? host.slice(0, host.indexOf(']') + 1) : (host.split(':')[0] ?? '')
  return YEREL_HOSTLAR.has(ad.toLowerCase())
}

/** Üç kilidin birleşimi (saf): açık hesap türü ya da `null`. */
export function olcumHesabiniCoz(ortam: OlcumOrtami, host: string | null | undefined): OlcumHesabi | null {
  if (ortam.NODE_ENV === 'production') return null
  const istek = ortam.VENTHUB_OLCUM_HESAP
  if (istek !== 'dolu' && istek !== 'bos' && istek !== 'cari-yok') return null
  return yerelHostMu(host) ? istek : null
}

/**
 * Kapı açık mı (üç kilit birlikte)? Sunucu eylemleri (adres, fatura yazımı) bunu sorar: ölçüm açıkken gerçek istemci KURULMAZ, eylem reddedilir.
 * Ortam değişkeni kapalıysa `headers()` hiç çağrılmaz (istek kapsamı dışında da güvenle döner).
 */
export async function olcumAcikMi(): Promise<boolean> {
  const ortam = { NODE_ENV: process.env.NODE_ENV, VENTHUB_OLCUM_HESAP: process.env.VENTHUB_OLCUM_HESAP }
  if (olcumHesabiniCoz(ortam, 'localhost') === null) return false
  return olcumHesabiniCoz(ortam, (await headers()).get('host')) !== null
}

/** Garanti sekmesinin boş durumu: `cari-yok` kipinde müşteri kaydıyla eşleşmeyen hesap, kapı açık başka kipte `bos`, kapı kapalıysa `null` (çağıran varsayılana düşer). */
export async function olcumGarantiBosDurumu(): Promise<'cari-yok' | 'bos' | null> {
  const hesap = olcumHesabiniCoz(
    { NODE_ENV: process.env.NODE_ENV, VENTHUB_OLCUM_HESAP: process.env.VENTHUB_OLCUM_HESAP },
    (await headers()).get('host'),
  )
  return hesap === null ? null : hesap === 'cari-yok' ? 'cari-yok' : 'bos'
}

/** Garanti sekmesinin örnek cihaz satırları: üç kilit açıkken YALNIZ `dolu` kipinde dolu, öteki her durumda (kapı kapalı dahil) boş. Üretimde cihaz kaynağı yok: uydurma satır çıkmaz. */
export async function olcumGarantileri(): Promise<readonly OlcumGaranti[]> {
  const hesap = olcumHesabiniCoz(
    { NODE_ENV: process.env.NODE_ENV, VENTHUB_OLCUM_HESAP: process.env.VENTHUB_OLCUM_HESAP },
    (await headers()).get('host'),
  )
  return hesap === null ? [] : olcumGarantiSatirlari(hesap)
}

/** Kapı açıksa örnek veriyle sahte istemci, değilse `null` (çağıran gerçek istemciye düşer). */
export async function olcumIstemcisi(): Promise<SupabaseClient<Database> | null> {
  const hesap = olcumHesabiniCoz(
    { NODE_ENV: process.env.NODE_ENV, VENTHUB_OLCUM_HESAP: process.env.VENTHUB_OLCUM_HESAP },
    (await headers()).get('host'),
  )
  return hesap === null ? null : sahteOlcumIstemcisi(OLCUM_HESAPLARI[hesap])
}
