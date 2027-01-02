// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * URN-360 kapısı: DS `ModelList` / `ModelRow` satır tıklamasını `onAc`e bırakır. `onAc` vermeyen çağıranın satırı bağlantı gibi görünür ama
 * tıklayınca hiçbir yere gitmez. `app/` ve `lib/` altında `<ModelList` çizen her `.tsx` (test hariç) `onAc` geçirmelidir; `<ModelRow` için
 * form içi seçim (`secim`) muaftır (satır bağlantı değildir, tek eylem "+ Ekle").
 */

/** Saf kural: kaynak metninden bu dosyada eksik `onAc` varsa açıklamayı, yoksa null verir. */
function onAcSorunu(kaynak: string): string | null {
  // Yorum satırındaki örnek kuralı atlatmasın: satır ve blok yorumları çıkarılır.
  const kod = kaynak.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
  for (const [ad, muaf] of [['ModelList', null], ['ModelRow', 'secim']] as const) {
    for (const parca of kod.split(new RegExp(`<${ad}\\b`)).slice(1)) {
      const etiket = etiketGovdesi(parca)
      // Dosyanın başka yerindeki `onAc` (örn. başka bileşenin prop'u) sayılmaz: yalnız bu etiketin kendi prop'ları.
      if (muaf !== null && new RegExp(`\\b${muaf}\\b`).test(etiket)) continue
      if (!/\bonAc\b/.test(etiket)) return `<${ad} onAc vermiyor`
    }
  }
  return null
}

/** Açılış etiketinin prop kısmı: süslü parantez derinliği 0 iken ilk `>` (ok işareti `=>` hariç) etiketi bitirir. */
function etiketGovdesi(parca: string): string {
  let derinlik = 0
  for (let i = 0; i < parca.length; i++) {
    const c = parca.charAt(i)
    if (c === '{') derinlik++
    else if (c === '}') derinlik--
    else if (c === '>' && derinlik === 0 && parca.charAt(i - 1) !== '=') return parca.slice(0, i)
  }
  return parca
}

function tsxDosyalari(kok: string): string[] {
  const sonuc: string[] = []
  for (const g of readdirSync(kok, { withFileTypes: true })) {
    if (g.name === 'node_modules' || g.name === '.next') continue
    const yol = join(kok, g.name)
    if (g.isDirectory()) sonuc.push(...tsxDosyalari(yol))
    else if (g.name.endsWith('.tsx') && !g.name.endsWith('.test.tsx')) sonuc.push(yol)
  }
  return sonuc
}

describe('URN-360 · ModelList çağıran her yer onAc verir', () => {
  it('app/ ve lib/ altındaki hiçbir <ModelList> onAc\'siz değildir', () => {
    const kok = process.cwd()
    const sorunlar = ['app', 'lib']
      .flatMap((k) => tsxDosyalari(join(kok, k)))
      .flatMap((d) => {
        const s = onAcSorunu(readFileSync(d, 'utf8').replace(/\r\n/g, '\n'))
        return s === null ? [] : [`${d.slice(kok.length + 1)}: ${s}`]
      })
    expect(sorunlar).toEqual([])
  })

  it('kural iyi ve kötü sentetik girdiyi ayırır', () => {
    expect(onAcSorunu('<ModelList modeller={m} />')).not.toBeNull()
    expect(onAcSorunu('<ModelList modeller={m} onAc={git} />')).toBeNull()
    expect(onAcSorunu('// <ModelList onAc ornek\n<ModelList modeller={m} />')).not.toBeNull()
    expect(onAcSorunu('<ModelRow urun={u} kip="teklif" />')).not.toBeNull()
    expect(onAcSorunu('<ModelRow urun={u} onAc={git} />')).toBeNull()
    expect(onAcSorunu('<ModelRow secim urun={u} />')).toBeNull()
    expect(onAcSorunu('<ModelRow secim urun={u} /><ModelRow urun={v} />')).not.toBeNull()
    expect(onAcSorunu('<ProductCard urun={u} />')).toBeNull()
    // Başka bir yerdeki onAc, ModelList etiketini kurtarmaz (tur-istemci.tsx'in eski hâli).
    expect(onAcSorunu('const k = { onAc: (e) => e }\n<ModelList modeller={m} onSayfa={(n) => n > 1} />')).not.toBeNull()
    expect(onAcSorunu('<ModelList\n  modeller={m}\n  onSayfa={(n) => n > 1}\n  onAc={(s) => git(s)}\n/>')).toBeNull()
  })
})
