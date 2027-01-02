import type { Dil } from '@/lib/dil'
import { mesafeYaz } from './ses-mesafe'
import { seriMetniDoldur } from './seri-sayfasi-metin'

/**
 * Ölçüm ortamı ("serbest alan") bir ÖLÇÜM iddiasıdır: kaynağı doğrulanmamış seride yazılmaz. Katalog kaynağı: Vortice LINEO kataloğu (Mayıs 2026, belge 193047),
 * `lineo.en.json` sayfaları: s.12 (LINEO QUIET ES), s.18 (LINEO QUIET), s.28 (LINEO) ve s.34 (LINEO ES); dördünde de ses basıncı Lp tablosunun dipnotu
 * "Calculated in free field conditions at 3 m distance" (s.12 ve s.18: "..., spherical distribution."). Seri kodları `katalog_aile.kod`dur.
 * Başka marka ya da seri bu listeye kaynağı sayfa düzeyinde okunmadan eklenmez (örn. vortice-ca-in-line: katalog doğrulanmadı).
 */
export const SERBEST_ALAN_3M_SERILERI: ReadonlySet<string> = new Set(['vortice-lineo', 'vortice-lineo-es', 'vortice-lineo-quiet', 'vortice-lineo-quiet-es'])

/**
 * "Aynı çap" ses kartı altyazısı. Kaynağı doğrulanmış serilerden oluşan kartta ve ölçüm mesafesi 3 m iken prototipin altyazısı (`ds.ses-fark-alt` = "{cap} · 3 m,
 * serbest alan"); diğer her durumda "{cap} · {m} m" (`ses.fark-alt-mesafe`); mesafe bilinmiyorsa yalnız çap.
 */
export function sesKartAltyazisi(s: Readonly<Record<string, string | undefined>>, dil: Dil, cap: string, mesafe: number | null, seriKodlari: readonly string[]): string {
  if (mesafe === null) return cap
  const kaynakli = mesafe === 3 && seriKodlari.length > 0 && seriKodlari.every((k) => SERBEST_ALAN_3M_SERILERI.has(k))
  const serbest = s['ds.ses-fark-alt']
  if (kaynakli && serbest !== undefined) return seriMetniDoldur(serbest, { cap })
  return seriMetniDoldur(s['ses.fark-alt-mesafe'] ?? '{cap} · {m} m', { cap, m: mesafeYaz(mesafe, dil) })
}
