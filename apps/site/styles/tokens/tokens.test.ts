// @vitest-environment node
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { describe, expect, it } from 'vitest'
import tailwindYapilandirmasi from '../../tailwind.config'

/**
 * Token kapısı (ALT-261 Dalga 0, parça A). Kaynak DS arşivi depo dışıdır (CI'da yok), bu yüzden test DEPODAKİ ÇIKTIYI
 * denetler: HEX yok, sayılar, adlar, bütünlük özeti, globals.css sırası, Tailwind bağlantısı. Üretici betik:
 * scripts/token-kopyala.mjs. Plan: docs/plans/yeni-site-ortak-temel-2026-12-10.md §2.6.
 */
const KLASOR = fileURLToPath(new URL('.', import.meta.url))
const SITE = path.resolve(KLASOR, '..', '..')

/** `styles.css` (DS arşivi) sırası; globals.css bunu izler. ds-tokens, fontlar (boş), kalip ve iki tema dosyası bilerek dışarıda (globals.css başlığı). */
const YUKLENEN = [
  'renk', 'durum-renk', 'yuzey', 'kenar', 'metin', 'bicim', 'hareket', 'tipografi', 'olcu', 'taban', 'sahne',
  'panel-gorunum', 'panel', 'pano', 'tablo', 'belge',
].map((ad) => `${ad}.css`)
const YUKLENMEYEN = ['ds-tokens.css', 'fontlar.css', 'kalip.css', 'tema-ornek.css', 'tema-galerisi.css']

/** Köprünün tanıdığı yazı ailesi adları (token dosyalarında düz ad olarak geçer) ve her birinin `next/font` değişkeni. */
const YAZI_AILELERI = ['Onest', 'Schibsted Grotesk', 'Archivo', 'Roboto Condensed']
/** Köprünün yedek listesinde de aynen duran sistem yazısı adları. */
const SISTEM_YAZILARI = ['Helvetica Neue']

/** Ölçülen sayılar (DS arşivi 2026-12-10). Üretici yeniden koşulup sayılar değişirse bu test bilinçle güncellenir. */
const BEKLENEN = {
  dsAdSayisi: 113,
  tumAdSayisi: 479,
  yuklenenAdSayisi: 477,
  dosyaSayisi: 21,
  hexDonusenYuklenen: 8,
  hexDonusenToplam: 16,
}

/** Satır sonu LF'ye çevrilir: Windows çalışma kopyası `text=auto` ile CRLF olur, üretici özeti LF üzerinden alır. */
function oku(ad: string): string {
  return fs.readFileSync(path.join(KLASOR, ad), 'utf8').replace(/\r\n/g, '\n')
}

/** Yorum, url(...) ve tırnaklı metin boşluğa çevrilir: yorumdaki HEX belgedir, değer değildir. */
function maskele(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\/|url\([^)]*\)|"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'/g, (p) => ' '.repeat(p.length))
}

function hexBul(css: string): string[] {
  return [...maskele(css).matchAll(/#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?![0-9A-Za-z_-])/g)].map((m) => m[0])
}

function adlar(css: string): Set<string> {
  return new Set([...maskele(css).matchAll(/(--[A-Za-z0-9_-]+)\s*:/g)].map((m) => m[1] ?? ''))
}

interface Blok {
  kapsam: string
  govde: string
}

/** Çok basit CSS blok ayrıştırıcı: `seçici { gövde }`, `@media` içini açar (kapsam önekiyle). */
function bloklar(css: string, onEk = ''): Blok[] {
  const sonuc: Blok[] = []
  let i = 0
  while (i < css.length) {
    const ac = css.indexOf('{', i)
    if (ac < 0) break
    const secici = css.slice(i, ac).trim().replace(/\s+/g, ' ')
    let derinlik = 1
    let j = ac + 1
    while (j < css.length && derinlik > 0) {
      if (css[j] === '{') derinlik += 1
      else if (css[j] === '}') derinlik -= 1
      j += 1
    }
    const govde = css.slice(ac + 1, j - 1)
    if (secici.startsWith('@media') || secici.startsWith('@supports')) sonuc.push(...bloklar(govde, `${onEk}${secici} > `))
    else sonuc.push({ kapsam: `${onEk}${secici}`, govde })
    i = j
  }
  return sonuc
}

const CSS_DOSYALARI = fs.readdirSync(KLASOR).filter((f) => f.endsWith('.css')).sort()
const MANIFEST = JSON.parse(oku('KAYNAK.json')) as {
  tumAdSayisi: number
  hexDonusen: number
  kaldirilanImport: number
  dosyalar: Array<{
    dosya: string
    kaynak: string
    kaynakTuru: string
    prototip?: string
    adSayisi: number
    hexDonusen: number
    kaldirilanImport: number
    ciktiSha256: string
  }>
}

describe('token CSS çıktısı', () => {
  it('beklenen dosya kümesi var; adlar benzersiz ve manifestle bire bir', () => {
    expect(CSS_DOSYALARI).toHaveLength(BEKLENEN.dosyaSayisi)
    expect(new Set(CSS_DOSYALARI).size).toBe(CSS_DOSYALARI.length)
    expect(MANIFEST.dosyalar.map((d) => d.dosya).sort()).toEqual(CSS_DOSYALARI)
    expect(new Set(MANIFEST.dosyalar.map((d) => d.kaynak)).size).toBe(MANIFEST.dosyalar.length)
  })

  it('HEX renk yok (yorumlar hariç): her renk HSL ya da oklch', () => {
    const hexli = CSS_DOSYALARI.map((ad) => ({ ad, hex: hexBul(oku(ad)) })).filter((d) => d.hex.length > 0)
    expect(hexli).toEqual([])
  })

  it('bütünlük: her dosyanın özeti manifestteki üretici çıktısıyla aynı (elle düzenleme yasak)', () => {
    for (const d of MANIFEST.dosyalar) {
      const ozet = createHash('sha256').update(oku(d.dosya), 'utf8').digest('hex')
      expect({ dosya: d.dosya, ozet }).toEqual({ dosya: d.dosya, ozet: d.ciktiSha256 })
    }
  })

  it('DS tokens.css 113 ad; tokens/ klasöründe 479, globals.css\'in yüklediği 16 dosyada 477 benzersiz ad; DS adlarının hepsi yüklenende', () => {
    const ds = adlar(oku('ds-tokens.css'))
    const tum = new Set<string>()
    for (const ad of CSS_DOSYALARI.filter((f) => f !== 'ds-tokens.css')) adlar(oku(ad)).forEach((a) => tum.add(a))
    const yuklenen = new Set<string>()
    for (const ad of YUKLENEN) adlar(oku(ad)).forEach((a) => yuklenen.add(a))
    expect(ds.size).toBe(BEKLENEN.dsAdSayisi)
    expect(tum.size).toBe(BEKLENEN.tumAdSayisi)
    expect(MANIFEST.tumAdSayisi).toBe(BEKLENEN.tumAdSayisi)
    expect(yuklenen.size).toBe(BEKLENEN.yuklenenAdSayisi)
    expect([...ds].filter((a) => !yuklenen.has(a))).toEqual([])
    for (const d of MANIFEST.dosyalar) expect(adlar(oku(d.dosya)).size).toBe(d.adSayisi)
  })

  it('çevrilen HEX sayısı: 8 renk (hepsi beyaz yazı rengi), iki dosyada', () => {
    const cevrilen = MANIFEST.dosyalar.filter((d) => d.hexDonusen > 0).map((d) => d.dosya)
    expect(cevrilen).toEqual(['ds-tokens.css', 'durum-renk.css'])
    expect(MANIFEST.dosyalar.filter((d) => d.dosya !== 'ds-tokens.css').reduce((t, d) => t + d.hexDonusen, 0)).toBe(
      BEKLENEN.hexDonusenYuklenen,
    )
    expect(MANIFEST.hexDonusen).toBe(BEKLENEN.hexDonusenToplam)
    expect(oku('durum-renk.css').match(/-yazi:\s*hsl\(0 0% 100%\)/g)).toHaveLength(BEKLENEN.hexDonusenYuklenen)
  })

  it('uzak @import yok: hiçbir token CSS\'i çalışma zamanında dışarıdan dosya istemez (Google Fonts dahil)', () => {
    const importlu = CSS_DOSYALARI.filter((ad) => /@import\b/.test(maskele(oku(ad))))
    expect(importlu).toEqual([])
    const uzak = CSS_DOSYALARI.filter((ad) => /fonts\.googleapis|fonts\.gstatic|https?:\/\//.test(oku(ad).replace(/\/\*[\s\S]*?\*\//g, '')))
    expect(uzak).toEqual([])
    expect(MANIFEST.kaldirilanImport).toBe(4)
    expect(MANIFEST.dosyalar.filter((d) => d.kaldirilanImport > 0).map((d) => d.dosya)).toEqual([
      'fontlar.css',
      'panel-gorunum.css',
      'tema-galerisi.css',
      'tema-ornek.css',
    ])
  })

  it('kaynak türü KAYNAK.json\'da yazılı: panel.css ve tablo.css prototipten (yalnız ekleme), gerisi arşivden', () => {
    const turu = Object.fromEntries(MANIFEST.dosyalar.map((d) => [d.dosya, d.kaynakTuru]))
    expect(MANIFEST.dosyalar.filter((d) => d.kaynakTuru === 'prototip').map((d) => d.dosya)).toEqual(['panel.css', 'tablo.css'])
    expect(turu['durum-renk.css']).toBe('arsiv')
    const durum = MANIFEST.dosyalar.find((d) => d.dosya === 'durum-renk.css')
    expect(durum?.prototip).toContain('ekleme değil')
    // 12-08 telefon kuralları (prototipte var, arşivde yok) çıktıda duruyor; arşivdeki is_emrine_dondu da.
    expect(oku('panel.css')).toContain('[data-panel-sayfa-ust]')
    expect(oku('tablo.css')).toContain('.vh-liste-yan')
    expect(oku('durum-renk.css')).toContain('[data-durum="is_emrine_dondu"]')
  })

  it('aynı kapsamda aynı ad FARKLI değerle ikinci kez bildirilmez (yükleme sırası değer belirlemesin)', () => {
    const degerler = new Map<string, Set<string>>()
    for (const ad of YUKLENEN) {
      for (const blok of bloklar(oku(ad).replace(/\/\*[\s\S]*?\*\//g, ''))) {
        for (const m of blok.govde.matchAll(/(--[A-Za-z0-9_-]+)\s*:\s*([^;]+);/g)) {
          const anahtar = `${blok.kapsam} | ${m[1] ?? ''}`
          const kume = degerler.get(anahtar) ?? new Set<string>()
          kume.add((m[2] ?? '').trim())
          degerler.set(anahtar, kume)
        }
      }
    }
    expect([...degerler].filter(([, v]) => v.size > 1).map(([k]) => k)).toEqual([])
  })
})

describe('globals.css', () => {
  const globals = fs.readFileSync(path.join(SITE, 'app', 'globals.css'), 'utf8')
  const ice = [...globals.matchAll(/@import\s+'\.\.\/styles\/tokens\/([^']+)';/g)].map((m) => m[1] ?? '')

  it('token dosyalarını DS arşivi sırasıyla içe alır; Tailwind katmanları sonda', () => {
    expect(ice).toEqual(YUKLENEN)
    const sonKatman = globals.indexOf('@tailwind base')
    expect(sonKatman).toBeGreaterThan(globals.lastIndexOf('@import'))
    expect(globals).toContain('@tailwind components')
    expect(globals).toContain('@tailwind utilities')
  })

  it('bilerek alınmayan dosyaları içe almaz ve içe aldıkları var', () => {
    for (const ad of YUKLENMEYEN) expect(ice).not.toContain(ad)
    for (const ad of ice) expect(CSS_DOSYALARI).toContain(ad)
  })

  it('globals.css dışarıdan dosya istemez', () => {
    expect(globals.replace(/\/\*[\s\S]*?\*\//g, '')).not.toMatch(/https?:\/\/|googleapis|gstatic/)
  })
})

describe('yazı tipi köprüsü (next/font)', () => {
  const globals = fs.readFileSync(path.join(SITE, 'app', 'globals.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
  const duzen = fs.readFileSync(path.join(SITE, 'app', '[lang]', 'layout.tsx'), 'utf8')

  /** Yüklenen token dosyalarında düz aile adı taşıyan `--font-*` bildirimleri: ad → aile adları. */
  function tokenFontlari(): Map<string, Set<string>> {
    const sonuc = new Map<string, Set<string>>()
    for (const ad of YUKLENEN) {
      for (const m of oku(ad).replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/(--font-[a-z-]+)\s*:\s*([^;]+);/g)) {
        const ailer = [...(m[2] ?? '').matchAll(/'([^']+)'/g)].map((a) => a[1] ?? '')
        if (ailer.length === 0) continue
        const kume = sonuc.get(m[1] ?? '') ?? new Set<string>()
        ailer.forEach((a) => kume.add(a))
        sonuc.set(m[1] ?? '', kume)
      }
    }
    return sonuc
  }

  it('token dosyalarının düz adla yazdığı her aile köprüde karşılığı olan bilinen bir ailedir', () => {
    const fontlar = tokenFontlari()
    expect([...fontlar.keys()].sort()).toEqual(['--font-baslik', '--font-dar', '--font-sans', '--font-wordmark'])
    const aileler = new Set([...fontlar.values()].flatMap((k) => [...k]))
    expect([...aileler].filter((a) => !YAZI_AILELERI.includes(a) && !SISTEM_YAZILARI.includes(a))).toEqual([])
  })

  it('köprü her `--font-*` adını bildirir ve her ailenin değişkenini okur', () => {
    for (const ad of tokenFontlari().keys()) expect(globals).toMatch(new RegExp(`${ad}\\s*:`))
    for (const degisken of ['--yazi-onest', '--yazi-onest-sembol', '--yazi-schibsted', '--yazi-archivo', '--yazi-roboto-condensed']) {
      expect(globals).toContain(`var(${degisken},`)
    }
    expect(globals).toMatch(/\[data-gorsel='2'\]\s*\{[^}]*--font-sans[^}]*--font-baslik/)
  })

  it('TSR-348: Roboto Condensed ile başlayan her yığında Onest sembol yüzü (ok, ✓, ▸) hemen ardından gelir; yedek yüz oku Onest yüzünden önce çizmesin', () => {
    const yiginlar = [...globals.matchAll(/(--font-(?:sans|baslik|dar))\s*:\s*([^;]+);/g)].filter((y) => y[2]?.trim().startsWith("var(--yazi-roboto-condensed"))
    expect(yiginlar.length).toBe(3)
    for (const y of yiginlar) expect(y[2]).toMatch(/^var\(--yazi-roboto-condensed, 'Roboto Condensed'\), var\(--yazi-onest-sembol, 'Onest'\), var\(--yazi-onest, 'Onest'\)/)
    expect(duzen).toMatch(/const robotoCondensed = Roboto_Condensed\(\{[^}]*adjustFontFallback: false/)
  })

  // --yazi-katalog köprüde değil: CatalogMode doğrudan okur (yoksa --font-wordmark).
  it('layout köprünün beş değişkenini ve katalog yüzünü next/font/google ile (kendi barındırma) tanımlar ve html sınıfına verir', () => {
    expect(duzen).toContain("from 'next/font/google'")
    const degiskenler = [...duzen.matchAll(/variable:\s*'(--yazi-[a-z-]+)'/g)].map((m) => m[1]).sort()
    expect(degiskenler).toEqual(['--yazi-archivo', '--yazi-katalog', '--yazi-onest', '--yazi-onest-sembol', '--yazi-roboto-condensed', '--yazi-schibsted'])
    expect(duzen).toMatch(/<html[^>]*className=\{YAZI_SINIFLARI\}/)
    expect(duzen).not.toMatch(/googleapis|gstatic|<link[^>]*fonts/)
  })

  // Derleme çıktısı yalnız `next build` sonrası vardır (CI'da vitest build'den önce koşar): varsa uzak yazı adresi geçmemeli.
  const derleme = path.join(SITE, '.next', 'static', 'chunks')
  it.skipIf(!fs.existsSync(derleme))('derleme çıktısındaki CSS\'te fonts.googleapis / fonts.gstatic geçmez', () => {
    const cssler = fs.readdirSync(derleme).filter((f) => f.endsWith('.css'))
    expect(cssler.length).toBeGreaterThan(0)
    const sizan = cssler.filter((f) => /fonts\.googleapis|fonts\.gstatic/.test(fs.readFileSync(path.join(derleme, f), 'utf8')))
    expect(sizan).toEqual([])
  })
})

describe('Tailwind teması token\'lara bağlı', () => {
  const tema = tailwindYapilandirmasi.theme
  const renkTablosu: Record<string, string> = tema.colors
  const jsonMetni = JSON.stringify(tema)
  const yuklenenAdlar = new Set<string>()
  for (const ad of YUKLENEN) adlar(oku(ad)).forEach((a) => yuklenenAdlar.add(a))

  it('temadaki her var(--x) başvurusu token CSS\'inde tanımlı', () => {
    const basvurular = [...new Set([...jsonMetni.matchAll(/var\((--[A-Za-z0-9_-]+)\)/g)].map((m) => m[1] ?? ''))]
    expect(basvurular.length).toBeGreaterThan(100)
    expect(basvurular.filter((b) => !yuklenenAdlar.has(b))).toEqual([])
  })

  it('temada sabit renk yok: HEX, rgb(), hsl(sayı) ve Tailwind palet adı bulunmaz', () => {
    expect(jsonMetni).not.toMatch(/#[0-9a-fA-F]{3,8}\b/)
    expect(jsonMetni).not.toMatch(/\brgba?\(/)
    expect(jsonMetni).not.toMatch(/hsla?\(\s*\d/)
    expect(Object.keys(tema.colors)).not.toContain('red')
  })

  it('renk, boşluk ve durum token\'ları eksiksiz eşlenmiş', () => {
    const renkler = Object.keys(tema.colors)
    const kanalToken = ['renk', 'yuzey', 'kenar', 'metin'].flatMap((d) => [...adlar(oku(`${d}.css`))])
    expect(kanalToken.map((t) => t.replace(/^--/, '')).filter((t) => !renkler.includes(t))).toEqual([])
    const durumToken = [...adlar(oku('durum-renk.css'))].filter((t) => t.startsWith('--durum-'))
    expect(durumToken.map((t) => t.replace(/^--/, '')).filter((t) => !renkler.includes(t))).toEqual([])
    const bosluklar = [...adlar(oku('olcu.css'))].filter((t) => t.startsWith('--bosluk-'))
    expect(bosluklar.map((t) => t.replace(/^--/, '')).filter((t) => !(t in tema.spacing))).toEqual([])
  })

  it('kanal renkleri opaklık değiştiricisini destekler, durum renkleri tam renktir', () => {
    expect(renkTablosu['primary-navy']).toBe('hsl(var(--primary-navy) / <alpha-value>)')
    expect(renkTablosu['durum-kabul']).toBe('var(--durum-kabul)')
  })
})

interface BetikModulu {
  hexToHsl(hex: string): string
  hexleriCevir(css: string): { css: string; cevrilen: number }
  kalanHexler(css: string): string[]
  uzakImportlariCikar(css: string): { css: string; kaldirilan: number }
  yalnizEkleme(arsiv: string, prototip: string): { ekleme: boolean; eklenen: number[] }
}

const betikYolu = pathToFileURL(path.join(SITE, 'scripts', 'token-kopyala.mjs')).href
const betik = (await import(/* @vite-ignore */ betikYolu)) as BetikModulu

/** Markanın kanal değerleri tam sayıya yuvarlanmış yazılmış; HEX'ten türeyen değer en çok 0,5 / 1 / 1 sapar. */
function yaklasik(hsl: string, beklenen: [number, number, number]) {
  const sayilar = [...hsl.matchAll(/-?\d+(?:\.\d+)?/g)].map((m) => Number(m[0]))
  expect(sayilar).toHaveLength(3)
  expect(Math.abs((sayilar[0] ?? 999) - beklenen[0])).toBeLessThanOrEqual(0.5)
  expect(Math.abs((sayilar[1] ?? 999) - beklenen[1])).toBeLessThanOrEqual(1)
  expect(Math.abs((sayilar[2] ?? 999) - beklenen[2])).toBeLessThanOrEqual(1)
}

describe('üretici betik (token-kopyala.mjs)', () => {
  it('HEX → HSL: markanın kendi kanal değerleriyle aynı sonucu verir', () => {
    expect(betik.hexToHsl('#fff')).toBe('hsl(0 0% 100%)')
    expect(betik.hexToHsl('#0B4F6C')).toBe('hsl(197.9 81.5% 23.3%)')
    yaklasik(betik.hexToHsl('#D95D0E'), [23, 88, 45])
    yaklasik(betik.hexToHsl('#BF2222'), [0, 70, 44])
    expect(betik.hexToHsl('#000000')).toBe('hsl(0 0% 0%)')
    expect(betik.hexToHsl('#0B4F6C80')).toMatch(/^hsl\(197\.9 81\.5% 23\.3% \/ 0\.502\)$/)
  })

  it('yalnız bildirim değerindeki HEX çevrilir; yorum, seçici, url ve metin korunur; ikinci geçiş değiştirmez', () => {
    const girdi = [
      '/* #0B4F6C yorumdaki HEX kalır */',
      'a:hover #fade{color:#fff;}',
      ':root{--x:#0B4F6C; --y: url(#parca); --z:"#abc"; --w:1px #fff}',
    ].join('\n')
    const bir = betik.hexleriCevir(girdi)
    expect(bir.cevrilen).toBe(3)
    expect(bir.css).toContain('/* #0B4F6C yorumdaki HEX kalır */')
    expect(bir.css).toContain('a:hover #fade{color:hsl(0 0% 100%);}')
    expect(bir.css).toContain('--x:hsl(197.9 81.5% 23.3%);')
    expect(bir.css).toContain('url(#parca)')
    expect(bir.css).toContain('"#abc"')
    expect(bir.css).toContain('--w:1px hsl(0 0% 100%)}')
    expect(betik.kalanHexler(bir.css)).not.toContain('#0B4F6C')
    expect(betik.kalanHexler(':root{--a:#fff}')).toEqual(['#fff'])
    expect(betik.kalanHexler('/* #fff */ :root{--a:url(#fff)}')).toEqual([])
    expect(betik.hexleriCevir(bir.css).cevrilen).toBe(0)
  })

  it('uzak @import çıkarılır (url içindeki ; dahil); yorumdaki ve yerel içe alma korunur', () => {
    const girdi = [
      "@import url('https://fonts.googleapis.com/css2?family=Onest:wght@400;500&display=swap'); /* not */",
      "/* @import url('https://yorum.example/a.css'); */",
      "@import 'yerel.css';",
      ':root{--a:1}',
    ].join('\n')
    const sonuc = betik.uzakImportlariCikar(girdi)
    expect(sonuc.kaldirilan).toBe(1)
    expect(sonuc.css).not.toContain('googleapis')
    expect(sonuc.css).toContain('/* not */')
    expect(sonuc.css).toContain("/* @import url('https://yorum.example/a.css'); */")
    expect(sonuc.css).toContain("@import 'yerel.css';")
    expect(sonuc.css).toContain(':root{--a:1}')
    expect(betik.uzakImportlariCikar(sonuc.css).kaldirilan).toBe(0)
  })

  it('prototip yalnız satır EKLİYORSA ekleme sayılır; silme ya da değiştirme varsa sayılmaz', () => {
    const arsiv = 'a\nb\nc'
    expect(betik.yalnizEkleme(arsiv, 'a\nb\nx\nc')).toEqual({ ekleme: true, eklenen: [3] })
    expect(betik.yalnizEkleme(arsiv, arsiv).ekleme).toBe(false)
    expect(betik.yalnizEkleme(arsiv, 'a\nc').ekleme).toBe(false)
    expect(betik.yalnizEkleme(arsiv, 'a\nB\nc\nd').ekleme).toBe(false)
  })
})
