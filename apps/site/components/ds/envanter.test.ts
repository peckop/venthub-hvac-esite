import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

/**
 * Dalga 1 envanter kapısı (TSR-105, T1 + T5). Plan: docs/plans/yeni-site-ortak-temel-2026-12-10.md §2.5, §4.
 * `envanter.json` Yol A arşivinin manifestinden gelir (79 dışa aktarım, altı grup). Bir grup klasörü
 * `components/ds/<grup>/index.ts(x)` ile yerleştiğinde o grubun dışa aktarımları envanterle BİREBİR aynı olmalı
 * (eksik 0, fazla 0). Yerleşmemiş grup `todo` görünür; Dalga 1 bitiminde altısı da yerleşmiş olur.
 */
const kok = path.dirname(fileURLToPath(import.meta.url))
const GRUPLAR = ['shell', 'button', 'form', 'surface', 'navigation', 'data'] as const
/** data 17: plan 18 saydı, YAZILAR bilgi merkezi verisi (Ürün'ün) olduğu için çıktı (OPS 12 Aralık). */
const BEKLENEN_SAYI = { shell: 21, button: 5, form: 15, surface: 11, navigation: 9, data: 17 } as const

type Kayit = { ad: string; grup: (typeof GRUPLAR)[number]; kaynak: string }
type Bagimli = { grup: string; kaynak: string }
const dosya = JSON.parse(readFileSync(path.join(kok, 'envanter.json'), 'utf8')) as { bilesenler: Kayit[]; bagimlilar: Bagimli[] }
const envanter = dosya.bilesenler
const bagimlilar = dosya.bagimlilar

function indeksDosyasi(grup: string): string | null {
  for (const uzanti of ['index.ts', 'index.tsx']) {
    const yol = path.join(kok, grup, uzanti)
    if (existsSync(yol)) return yol
  }
  return null
}

/** Manifest bileşen olmayan, sonradan dışa açılan yardımcılar (envanter.json arşivden üretilir, elle değişmez). */
const EK_YARDIMCILAR: Partial<Record<(typeof GRUPLAR)[number], string[]>> = { form: ['ilkHata'] }

describe('envanter (T1)', () => {
  it('78 dışa aktarım, grup sayıları plana eşit, ad tekrarı yok', () => {
    expect(envanter).toHaveLength(78)
    for (const g of GRUPLAR) {
      expect(envanter.filter((k) => k.grup === g), g).toHaveLength(BEKLENEN_SAYI[g])
    }
    const adlar = envanter.map((k) => k.ad)
    expect(new Set(adlar).size).toBe(adlar.length)
  })

  for (const g of GRUPLAR) {
    const dizin = indeksDosyasi(g)
    if (!dizin) {
      it.todo(`${g}: grup yerleşmedi, index.ts(x) bekleniyor`)
      continue
    }
    it(`${g}: dışa aktarımlar envanterle birebir (eksik 0, fazla 0)`, async () => {
      const modul = (await import(/* @vite-ignore */ dizin)) as Record<string, unknown>
      const olan = Object.keys(modul).filter((a) => a !== 'default').sort()
      const beklenen = [...envanter.filter((k) => k.grup === g).map((k) => k.ad), ...(EK_YARDIMCILAR[g] ?? [])].sort()
      expect(olan).toEqual(beklenen)
      // Grup dizini ağır bir içe aktarma zinciri taşır (shell, 19 dosya); paralel koşuda 5 sn varsayılanını aşabilir.
    }, 60_000)
  }
})

describe('bağlı Dalga-2 dosyaları (T1b)', () => {
  it('25 dosya, her biri kendi grup klasöründe; yerleşenin adı kaynakla aynı', () => {
    expect(bagimlilar).toHaveLength(25)
    const yerlesen = bagimlilar.filter((b) => existsSync(path.join(kok, b.kaynak.replace(/\.jsx$/, '.tsx'))))
    for (const b of yerlesen) {
      expect(b.kaynak.startsWith(`${b.grup}/`), b.kaynak).toBe(true)
    }
  })
  // Hepsi yerleşmeden Dalga 1 bitmez: altı grup bu dosyalara import ile bağlı.
  it('25 bağlı dosyanın hepsi yerleşti', () => {
    const eksik = bagimlilar.filter((b) => !existsSync(path.join(kok, b.kaynak.replace(/\.jsx$/, '.tsx')))).map((b) => b.kaynak)
    expect(eksik).toEqual([])
  })
})

describe("'use client' sınırı (T5)", () => {
  /** İstemci dosyaları durum, olay ya da tarayıcı API'si kullanır; saf sunum dosyalarında yazılmaz. */
  const ISTEMCI_IZI =
    /\buse(State|Effect|LayoutEffect|Reducer|Ref|Id|Context|Transition|DeferredValue|SyncExternalStore|Callback|Memo)\b|\bon[A-Z][A-Za-z]+=|\bwindow\b|\bdocument\b|\blocalStorage\b/

  function dosyalar(dizin: string): string[] {
    if (!existsSync(dizin)) return []
    return readdirSync(dizin).flatMap((a) => {
      const yol = path.join(dizin, a)
      if (statSync(yol).isDirectory()) return dosyalar(yol)
      return /\.tsx?$/.test(a) && !/\.test\.tsx?$/.test(a) ? [yol] : []
    })
  }

  const tum = GRUPLAR.flatMap((g) => dosyalar(path.join(kok, g)))

  it('her dosya: istemci işareti yalnız istemci izi taşıyan dosyada', () => {
    const sapan = tum
      .map((yol) => {
        const kaynak = readFileSync(yol, 'utf8')
        const istemci = /^\s*(\/\*[\s\S]*?\*\/\s*)?['"]use client['"]/.test(kaynak)
        return { dosya: path.relative(kok, yol), istemci, gerek: ISTEMCI_IZI.test(kaynak) }
      })
      .filter((d) => d.istemci !== d.gerek)
    expect(sapan).toEqual([])
  })
})
