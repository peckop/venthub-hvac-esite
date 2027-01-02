import { headers } from 'next/headers'
import { notFound } from 'next/navigation'

/**
 * Panel ÖLÇÜM YOLU kapısı (TSR-257 ek). Amaç: Tasarım panel kabuğunu (modül menüsü, kırıntı, plan iskeleti) oturumsuz, yerelde ve
 * örnek veriyle prototiple ölçebilsin. Üretim yetki kapısına (`lib/yetki`, `panelKapisi`) DOKUNMAZ ve onu ÇAĞIRMAZ: bu yol ayrı bir
 * rota grubudur (`(panel-olcum)/panel-olcum`), yalnız kilitler açıkken çizilir, yoksa `notFound()`. Gerçek `/panel` adresleri ve kapısı değişmez.
 * Üç kilit (hepsi birlikte; Hesabım ölçüm ortamıyla aynı biçim, `lib/hesap-olcum/ortam.ts`):
 *   1. `NODE_ENV !== 'production'`: rota dosyaları aynı koşulu satır içinde ilk iş olarak koyar (derleyici üretimde ölü dalı atar) ve bu kapıyı
 *      yalnız koşulun içinde dinamik içe alır; kapı yine de ilk işi budur.
 *   2. `VENTHUB_OLCUM_PANEL=1` açıkça verilmiş olmalı (varsayılan KAPALI; `NEXT_PUBLIC_` DEĞİL, tarayıcıya gitmez).
 *   3. İstek `Host` başlığı yalnız `localhost`, `127.0.0.1` ya da `[::1]` (portlu olabilir); vekil başlığı `x-forwarded-host` varsa o da yerel olmalı.
 *      Yerelde yanlışlıkla açık kalan bir değişken, ağdan gelen isteğe ölçüm yolunu açmaz.
 * Yazma yok, veritabanı yok, ağ yok: yol yalnız statik menü ve plan verisini çizer (`lib/panel`).
 */

/** `localhost`, `127.0.0.1` ve `[::1]`, isteğe bağlı `:port`; başka hiçbir şey (`localhost.evil.com`, `[::1]x`, `a.localhost` sayılmaz). */
const YEREL_HOST = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/i

export interface PanelOlcumOrtami {
  readonly NODE_ENV?: string
  readonly VENTHUB_OLCUM_PANEL?: string
}

/** Host başlığı yerel mi (tam eşleşme; boş ya da yok `false`). */
export function yerelHostMu(host: string | null | undefined): boolean {
  return typeof host === 'string' && YEREL_HOST.test(host)
}

/**
 * Üç kilidin birleşimi (SAF): ölçüm yolu açık mı. `yonlendirilenHost` (`x-forwarded-host`) yoksa ya da boşsa sayılmaz; doluysa yerel olmalıdır.
 * Dil, oturum ve kullanıcı bu karara girmez.
 */
export function panelOlcumAcikMi(
  ortam: PanelOlcumOrtami,
  host: string | null | undefined,
  yonlendirilenHost?: string | null,
): boolean {
  if (ortam.NODE_ENV === 'production') return false
  if (ortam.VENTHUB_OLCUM_PANEL !== '1') return false
  if (!yerelHostMu(host)) return false
  return yonlendirilenHost === undefined || yonlendirilenHost === null || yonlendirilenHost === '' || yerelHostMu(yonlendirilenHost)
}

/**
 * Rota kapısı: kilitler açık değilse `notFound()` (404). Her ölçüm layout'u ve sayfası ilk iş olarak bunu çağırır. Ortam değişkeni
 * kapalıyken `headers()` hiç çağrılmaz (istek kapsamı dışında da güvenle 404 verir).
 */
export async function panelOlcumKapisi(): Promise<void> {
  const ortam: PanelOlcumOrtami = { NODE_ENV: process.env.NODE_ENV, VENTHUB_OLCUM_PANEL: process.env.VENTHUB_OLCUM_PANEL }
  if (!panelOlcumAcikMi(ortam, 'localhost')) notFound()
  const baslik = await headers()
  if (!panelOlcumAcikMi(ortam, baslik.get('host'), baslik.get('x-forwarded-host'))) notFound()
}
