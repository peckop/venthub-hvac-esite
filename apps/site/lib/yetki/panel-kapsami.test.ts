import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

/**
 * INV-YENI-SITE-PANEL-KAPI-1 (ALT-261 parça G, güvenlik incelemesi MED bulgusu): panel kapısı yalnız layout'ta
 * koşarsa, istemci gezinmesinde Next ortak düzeni yeniden çizmez (Next-Router-State-Tree başlıklı RSC isteği) ve
 * sayfa kapısız çizilebilir. Bu yüzden `app/[lang]/(panel)` altındaki her `page.tsx`, `route.ts` ve `'use server'`
 * dosyası kapıyı KENDİSİ çağırır: dışa açık her işlevin ilk ifadesi `await panelKapisi()`'dır ve ad `@/lib/yetki`'ten
 * gelir (aynı adlı yerel işlev kapı sayılmaz). Eşleşen dosya yoksa test kırmızıdır (sahte yeşil yok).
 *
 * Kapsam sınırı: yalnız `(panel)` ağacı taranır. `'use server'` dosyası `(panel)` dışına (ör. `lib/`) konursa bu tarama
 * onu görmez; panel eylemi o dosyada yazılacaksa tarama kapsamı genişletilmelidir.
 */
const kok = path.dirname(fileURLToPath(import.meta.url))
const PANEL_KOKU = path.resolve(kok, '../../app/[lang]/(panel)')

function yorumsuz(metin: string): string {
  return metin.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
}

function dosyalariTopla(klasor: string): string[] {
  return readdirSync(klasor, { withFileTypes: true }).flatMap((girdi) => {
    const yol = path.join(klasor, girdi.name)
    return girdi.isDirectory() ? dosyalariTopla(yol) : [yol]
  })
}

/** Kapı zorunlu mu: `page.tsx`, `route.ts(x)` ya da ilk ifadesi `'use server'` olan dosya. */
function kapiZorunluMu(dosyaAdi: string, temizMetin: string): boolean {
  if (/\.test\.tsx?$/.test(dosyaAdi)) return false
  if (/^(page\.tsx?|route\.tsx?)$/.test(path.basename(dosyaAdi))) return true
  return /^\s*['"]use server['"]/.test(temizMetin)
}

/** Dosyanın kapı ihlallerini döndürür; boş dizi = temiz. */
function kapiIhlalleri(temizMetin: string): string[] {
  const ihlal: string[] = []
  if (!/import\s*\{[^}]*\bpanelKapisi\b[^}]*\}\s*from\s*'@\/lib\/yetki'/.test(temizMetin)) {
    ihlal.push("panelKapisi '@/lib/yetki'ten içe aktarılmıyor")
  }
  const islevler = [...temizMetin.matchAll(/export\s+(?:default\s+)?(async\s+)?function\s*(\w*)\s*\([^)]*\)[^{]*\{\s*/g)]
  if (islevler.length === 0) ihlal.push('dışa açık işlev bildirimi bulunamadı (ok işlevi ya da yeniden dışa aktarma kapıyı gizler)')
  for (const m of islevler) {
    const ad = m[2] || '(adsız)'
    if (m[1] === undefined) ihlal.push(`${ad}: async değil, kapıyı bekleyemez`)
    else if (!temizMetin.slice((m.index ?? 0) + m[0].length).startsWith('await panelKapisi()')) {
      ihlal.push(`${ad}: ilk ifade await panelKapisi() değil`)
    }
  }
  return ihlal
}

describe('INV-YENI-SITE-PANEL-KAPI-1: her panel sayfası ve eylemi kapıyı kendisi çağırır', () => {
  const tumu = dosyalariTopla(PANEL_KOKU)
  const zorunlular = tumu
    .map((yol) => ({ yol, goreli: path.relative(PANEL_KOKU, yol).replaceAll('\\', '/'), temiz: yorumsuz(readFileSync(yol, 'utf8')) }))
    .filter((d) => kapiZorunluMu(d.yol, d.temiz))

  it('tarama boş değil: panel ana sayfası eşleşir (0 dosya = kırmızı)', () => {
    expect(zorunlular.length).toBeGreaterThan(0)
    expect(zorunlular.map((d) => d.goreli)).toContain('panel/page.tsx')
  })

  it('eşleşen her dosyada kapı ilk ifadedir', () => {
    const ihlaller = zorunlular.flatMap((d) => kapiIhlalleri(d.temiz).map((i) => `${d.goreli}: ${i}`))
    expect(ihlaller).toEqual([])
  })

  it('layout kapıyı çağırmaya devam eder (ikinci savunma hattı) ve kapı layout işlevinin İLK ifadesidir', () => {
    const layout = tumu.find((y) => y.endsWith(path.join('panel', 'layout.tsx')))
    expect(layout).toBeDefined()
    const temiz = yorumsuz(readFileSync(layout ?? '', 'utf8'))
    expect(temiz).toMatch(/await panelKapisi\(\)/)
    // Sayfalarla aynı denetleyici: içe aktarma, async işlev ve ilk ifade (düzen dile ya da başka işe kapıdan önce dokunamaz).
    expect(kapiIhlalleri(temiz)).toEqual([])
  })

  describe('denetleyicinin kendisi (sabotaj kolları)', () => {
    const giris = "import { panelKapisi } from '@/lib/yetki'\n"

    it('temiz sayfa geçer', () => {
      expect(kapiIhlalleri(`${giris}export default async function S() {\n  await panelKapisi()\n  return null\n}\n`)).toEqual([])
    })

    it('çağrı silinmişse kırmızı', () => {
      expect(kapiIhlalleri(`${giris}export default async function S() {\n  return null\n}\n`)).not.toEqual([])
    })

    it('çağrı ilk ifade değilse kırmızı (önce iş, sonra kapı)', () => {
      expect(kapiIhlalleri(`${giris}export default async function S() {\n  const x = 1\n  await panelKapisi()\n  return x\n}\n`)).not.toEqual([])
    })

    it('await yoksa kırmızı (söz bekletilmeden bırakılan kapı geçmez)', () => {
      expect(kapiIhlalleri(`${giris}export default async function S() {\n  panelKapisi()\n  return null\n}\n`)).not.toEqual([])
    })

    it('async olmayan işlev kırmızı', () => {
      expect(kapiIhlalleri(`${giris}export default function S() {\n  return null\n}\n`)).not.toEqual([])
    })

    it('içe aktarma yok / yerel aynı adlı işlev kırmızı', () => {
      const yerel = 'async function panelKapisi() {}\nexport default async function S() {\n  await panelKapisi()\n  return null\n}\n'
      expect(kapiIhlalleri(yerel)).not.toEqual([])
    })

    it('ok işlevi dışa aktarımı kapıyı gizler: kırmızı', () => {
      expect(kapiIhlalleri(`${giris}export const GET = async () => {\n  await panelKapisi()\n}\n`)).not.toEqual([])
    })

    it('iki işlevli route dosyasında biri kapısızsa kırmızı', () => {
      const metin = `${giris}export async function GET() {\n  await panelKapisi()\n  return null\n}\nexport async function POST() {\n  return null\n}\n`
      expect(kapiIhlalleri(metin).join('\n')).toContain('POST')
    })

    it('zorunluluk kapsamı: page.tsx, route.ts ve use server dosyası; layout ve test dosyası değil', () => {
      expect(kapiZorunluMu('x/page.tsx', '')).toBe(true)
      expect(kapiZorunluMu('x/route.ts', '')).toBe(true)
      expect(kapiZorunluMu('x/eylemler.ts', "'use server'\nexport async function a() {}")).toBe(true)
      expect(kapiZorunluMu('x/layout.tsx', 'export default function L() {}')).toBe(false)
      expect(kapiZorunluMu('x/page.test.tsx', '')).toBe(false)
    })
  })
})
