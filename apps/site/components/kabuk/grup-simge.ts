import type { MegaMenuGrup } from '../ds/shell/MegaMenu'

/**
 * Grup kimliği (kök kategori `kod`u) → marka simge adı. Veride `ikon` boştur; eşleme prototipin `GRUP_IKON` tablosudur
 * (katalog.js "grup simgesi tek kaynak"), eşlenmeyen kimlik orada da 'fan'dır.
 */
const GRUP_SIMGESI: Readonly<Record<string, string>> = {
  konut: 'fan',
  'ticari-fan': 'fan',
  'acid-resistant-fans': 'fan',
  'smoke-exhaust-fans': 'fan',
  'jet-fans': 'fan',
  'atex-fans': 'fan',
  igk: 'isi-geri-kazanim',
  isitici: 'fan',
  dehumidifiers: 'fan',
  perde: 'hava-perdesi',
  siginak: 'siginak-havalandirma',
  kontrol: 'kontrol-suruculer',
}

/**
 * Gruplara simge adresini ekler (DS `SiteShell` ile aynı yol: `ikonKok + venthub-kat-<ad>-24-lacivert.svg`).
 * `ikonKok` yoksa (simge dosyaları depoda değil) gruplar olduğu gibi döner: kırık görsel istenmez, elle çizilmez (Design K23).
 */
export function grupSimgeleriEkle(gruplar: MegaMenuGrup[], ikonKok: string | undefined): MegaMenuGrup[] {
  if (!ikonKok) return gruplar
  return gruplar.map((g) => ({ ...g, ikon: `${ikonKok}venthub-kat-${GRUP_SIMGESI[g.id] ?? 'fan'}-24-lacivert.svg` }))
}
