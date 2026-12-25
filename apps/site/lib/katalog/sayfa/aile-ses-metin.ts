import type { Dil } from '@/lib/dil'
import { mesafeYaz } from './ses-mesafe'
import { seriMetniDoldur } from './seri-sayfasi-metin'

/**
 * "Aynı çap" ses kartı altyazısı (URN-377 A3; prototip sözlüğü `ds.ses-fark-alt` = "{cap} · 3 m, serbest alan"). Mesafe kademe satırından, ölçüm ortamı
 * (`ses_lp_olcut`, örn. "serbest alan") varsa yanına gelir: "{cap} · {m} m, {olcut}". Ortam yoksa eski anahtar (`ses.fark-alt-mesafe`) bugünkü gibi yazılır.
 *
 * `ses.fark-alt-mesafe-olcut` sözlükte YOKTUR (sözlük Tasarım/I18N'indir, `site-ek.ts`); eksik anahtar yedek metne düşer, sözlükte dolu değer varsa o kazanır.
 * Sözlüğe girince `EKSIK_ANAHTARLAR` ve `YEDEK_METIN` satırı silinir (test sözlükte olan anahtarı eksik saymaz).
 */
export const OLCUT_ANAHTARI = 'ses.fark-alt-mesafe-olcut'
export const EKSIK_ANAHTARLAR: readonly string[] = [OLCUT_ANAHTARI]
export const YEDEK_METIN: Readonly<Record<Dil, Readonly<Record<string, string>>>> = {
  tr: { [OLCUT_ANAHTARI]: '{cap} · {m} m, {olcut}' },
  en: { [OLCUT_ANAHTARI]: '{cap} · {m} m, {olcut}' },
}

export function sesKartAltyazisi(
  s: Readonly<Record<string, string | undefined>>,
  dil: Dil,
  cap: string,
  mesafe: number | null,
  olcut: string | null,
): string {
  if (mesafe === null) return cap
  const m = mesafeYaz(mesafe, dil)
  const t = olcut?.trim() ?? ''
  if (t === '') return seriMetniDoldur(s['ses.fark-alt-mesafe'] ?? '{cap} · {m} m', { cap, m })
  const sablon = s[OLCUT_ANAHTARI] ?? YEDEK_METIN[dil][OLCUT_ANAHTARI] ?? '{cap} · {m} m, {olcut}'
  return seriMetniDoldur(sablon, { cap, m, olcut: t })
}
