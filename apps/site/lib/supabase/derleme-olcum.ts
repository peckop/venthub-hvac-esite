/**
 * DERLEME OKUMA ÖLÇÜMÜ (ALT-426, ALT-460 bölüm 10). `next build` içinde her başarılı PostgREST okumasının yanıt boyutunu tablo başına
 * sayar ve süreç biterken TEK satır yazar (`derleme-okuma-olcum`). Amaç: derlemenin canlı veritabanından kaç bayt okuduğunu Supabase kullanım
 * sayfasından tahmin etmek yerine yanıt gövdesinden saymak (edge günlüğünde content-length boş).
 *
 * Yalnız SAYAR: gövdeyi değiştirmez, yanıtı geri vermeden önce KOPYASINI okur; hata yutulur (ölçüm derlemeyi düşüremez). Yalnız derlemede açılır
 * (çağıran `derlemede()` ile koşullar); çalışma anında hiçbir şey yapmaz. Yazılan alanlar: süreç no, istek sayısı, ham (açılmış) bayt toplamı,
 * tablo adı başına istek ve bayt, ve EN BÜYÜK on (tablo, select kolon listesi) grubu (`buyukler`: tablo, select, istek, bayt). Gövde, süzgeç değeri, adres
 * sorgusunun select dışındaki parçaları, anahtar ve kişisel veri YAZILMAZ: yalnız `/rest/v1/<tablo>` adı ve `select=` parametresi, o da yalnız kolon adı
 * karakterlerinden oluşuyorsa (aksi hâlde `?`). Amaç: hangi sorgunun ağır kolonları çektiğini görmek (ALT-490); sayaçla birlikte en geç 15 Ocak'ta kalkar.
 * Süreç başına bir satır: derleme birden çok işçi süreci açtığından toplam, günlükteki satırların toplamıdır.
 * ⚠ Eski sitenin kopyası (`src/lib/supabase/derleme-olcum.ts`) BİREBİR aynı olmalıdır (yeniden-dene.test.ts); ikisi birlikte değişir.
 */
interface Sayac {
  istek: number
  bayt: number
}

const tablolar = new Map<string, Sayac>()
/** (tablo, select) grubu başına toplam; anahtar `tablo\tselect`. Sınırlı: en çok `SELECT_GRUBU_AZAMI` farklı grup tutulur (fazlası yoksayılır). */
const gruplar = new Map<string, Sayac & { tablo: string; select: string }>()
const SELECT_GRUBU_AZAMI = 200
const BUYUK_SAYISI = 10
const SELECT_AZAMI_UZUNLUK = 600
let bagli = false

/** Yalnız kolon adı karakterleri (`a-z 0-9 _ , ( ) * : ! - >` ve boşluk); süzgeç değeri taşıyabilecek her şey (`=`, `&`, `%`, tırnak) reddedilir. Select yoksa `*`. */
export function selectAdi(adres: string): string {
  const m = /[?&]select=([^&#]*)/.exec(adres)
  if (m === null) return '*'
  let ham: string
  try {
    ham = decodeURIComponent(m[1] ?? '')
  } catch {
    return '?'
  }
  return ham.length <= SELECT_AZAMI_UZUNLUK && /^[a-z0-9_,()*:!\->. ]*$/i.test(ham) ? ham : '?'
}

/** `https://…/rest/v1/katalog_model?select=…` → `katalog_model`; tanınmayan adres `diger`. */
export function tabloAdi(adres: string): string {
  const m = /\/rest\/v1\/((?:rpc\/)?[a-z0-9_]+)/i.exec(adres)
  return m?.[1] ?? 'diger'
}

/** En büyük on (tablo, select) grubu, bayta göre azalan. */
export function buyukGruplar(): Array<{ tablo: string; select: string; istek: number; bayt: number }> {
  return [...gruplar.values()]
    .sort((a, b) => b.bayt - a.bayt)
    .slice(0, BUYUK_SAYISI)
    .map((g) => ({ tablo: g.tablo, select: g.select, istek: g.istek, bayt: g.bayt }))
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
  const buyukler = buyukGruplar()
  // Tek satır JSON, stderr (site ESLint'i console'u yasaklar). Bağımsız dosya: eski sitedeki kopya (src/lib/supabase/derleme-olcum.ts) birebir aynıdır.
  process.stderr.write(`${JSON.stringify({ seviye: 'bilgi', olay: 'derleme-okuma-olcum', pid: process.pid, istek, bayt, tablolar: ayrinti, buyukler, zaman: new Date().toISOString() })}\n`)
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
  const select = selectAdi(adres)
  const anahtar = `${ad}\t${select}`
  const g = gruplar.get(anahtar)
  if (g !== undefined) {
    g.istek += 1
    g.bayt += bayt
  } else if (gruplar.size < SELECT_GRUBU_AZAMI) {
    gruplar.set(anahtar, { tablo: ad, select, istek: 1, bayt })
  }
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
  gruplar.clear()
}
