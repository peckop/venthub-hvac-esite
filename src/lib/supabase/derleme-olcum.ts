/**
 * DERLEME OKUMA ÖLÇÜMÜ (ALT-426, ALT-460 bölüm 10). `next build` içinde her başarılı PostgREST okumasının yanıt boyutunu tablo başına
 * sayar ve süreç biterken TEK satır yazar (`derleme-okuma-olcum`). Amaç: derlemenin canlı veritabanından kaç bayt okuduğunu Supabase kullanım
 * sayfasından tahmin etmek yerine yanıt gövdesinden saymak (edge günlüğünde content-length boş).
 *
 * Yalnız SAYAR: gövdeyi değiştirmez, yanıtı geri vermeden önce KOPYASINI okur; hata yutulur (ölçüm derlemeyi düşüremez). Yalnız derlemede açılır
 * (çağıran `derlemede()` ile koşullar); çalışma anında hiçbir şey yapmaz. Yazılan alanlar: süreç no, istek sayısı, ham (açılmış) bayt toplamı,
 * tablo adı başına istek ve bayt. Gövde, sorgu dizesi, anahtar ve kişisel veri YAZILMAZ (yalnız `/rest/v1/<tablo>` adı).
 * Süreç başına bir satır: derleme birden çok işçi süreci açtığından toplam, günlükteki satırların toplamıdır.
 * ⚠ Eski sitenin kopyası (`src/lib/supabase/derleme-olcum.ts`) BİREBİR aynı olmalıdır (yeniden-dene.test.ts); ikisi birlikte değişir.
 */
interface Sayac {
  istek: number
  bayt: number
}

const tablolar = new Map<string, Sayac>()
let bagli = false

/** `https://…/rest/v1/katalog_model?select=…` → `katalog_model`; tanınmayan adres `diger`. */
export function tabloAdi(adres: string): string {
  const m = /\/rest\/v1\/((?:rpc\/)?[a-z0-9_]+)/i.exec(adres)
  return m?.[1] ?? 'diger'
}

function satirYaz(): void {
  if (tablolar.size === 0) return
  let istek = 0
  let bayt = 0
  const ayrinti: Record<string, Sayac> = {}
  for (const [ad, s] of tablolar) {
    istek += s.istek
    bayt += s.bayt
    ayrinti[ad] = { ...s }
  }
  // Tek satır JSON, stderr (site ESLint'i console'u yasaklar). Bağımsız dosya: eski sitedeki kopya (src/lib/supabase/derleme-olcum.ts) birebir aynıdır.
  process.stderr.write(`${JSON.stringify({ seviye: 'bilgi', olay: 'derleme-okuma-olcum', pid: process.pid, istek, bayt, tablolar: ayrinti, zaman: new Date().toISOString() })}\n`)
}

/** Bir okuma yanıtının boyutunu sayar. Süreç çıkışında özet satırı yazılır (ilk çağrıda bir kez bağlanır). */
export function okumaKaydet(adres: string, bayt: number): void {
  if (!bagli) {
    bagli = true
    process.once('exit', satirYaz)
  }
  const ad = tabloAdi(adres)
  const s = tablolar.get(ad) ?? { istek: 0, bayt: 0 }
  s.istek += 1
  s.bayt += bayt
  tablolar.set(ad, s)
}

/** Yanıtın KOPYASINI okuyup boyutunu sayar; yanıt asıl çağırana dokunulmadan döner. Hata (gövde okunamadı) sessizce yutulur: ölçüm tasarruf aracıdır. */
export async function yanitiOlc(adres: string, yanit: Response): Promise<void> {
  try {
    const govde = await yanit.clone().arrayBuffer()
    okumaKaydet(adres, govde.byteLength)
  } catch {
    // ölçüm derlemeyi düşüremez
  }
}

/** Toplam (süreç içi) istek ve bayt; testler ve çağıranlar için. */
export function olcumOzeti(): { readonly istek: number; readonly bayt: number; readonly tablolar: Readonly<Record<string, Sayac>> } {
  let istek = 0
  let bayt = 0
  const ayrinti: Record<string, Sayac> = {}
  for (const [ad, s] of tablolar) {
    istek += s.istek
    bayt += s.bayt
    ayrinti[ad] = { ...s }
  }
  return { istek, bayt, tablolar: ayrinti }
}

/** Yalnız test: sayaçları sıfırlar. */
export function olcumuSifirla(): void {
  tablolar.clear()
}
