// @vitest-environment node
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

/** URN-447: stil dosyası bileşenlerle eşleşir ve hem sayfada hem kıyas panelinde yüklüdür (istemci dosyaları CSS içe almaz, düzen yükler). */
const KLASOR = path.join(process.cwd(), 'app/[lang]/(vitrin)/[bolum]/_bilesen')
const css = readFileSync(path.join(KLASOR, 'karsilastir.css'), 'utf8')
const kaynak = readdirSync(KLASOR)
  .filter((f) => /^karsilastir.*\.tsx$/.test(f) && !f.includes('.test.'))
  .map((f) => readFileSync(path.join(KLASOR, f), 'utf8'))
  .join('\n')

describe('karsilastir.css', () => {
  it('vitrin düzeninden yüklenir: panel her sayfada açılır', () => {
    expect(readFileSync(path.join(KLASOR, '../../layout.tsx'), 'utf8')).toContain("import './[bolum]/_bilesen/karsilastir.css'")
  })

  it('kıyas sağlayıcısını (TeklifKabugu) kuran her düzen stili de yükler', () => {
    const kok = path.join(process.cwd(), 'app/[lang]')
    const duzenler = readdirSync(kok, { withFileTypes: true })
      .filter((d) => d.isDirectory() && d.name.startsWith('('))
      .map((d) => path.join(kok, d.name, 'layout.tsx'))
      .filter((f) => existsSync(f) && readFileSync(f, 'utf8').includes('<TeklifKabugu'))
    expect(duzenler.length).toBeGreaterThanOrEqual(2)
    for (const f of duzenler) expect(readFileSync(f, 'utf8'), f).toMatch(/import '[^']*_bilesen\/karsilastir\.css'/)
  })

  it('bileşenlerdeki her kars- sınıfının kuralı vardır, kullanılmayan kural yoktur', () => {
    const kullanilan = new Set([...kaynak.matchAll(/className="([^"]*)"/g)].flatMap((m) => (m[1] ?? '').split(' ')).filter((c) => c.startsWith('kars-')))
    const kurali = new Set([...css.matchAll(/\.(kars-[a-z-]+)/g)].map((m) => m[1] ?? ''))
    expect([...kullanilan].filter((c) => !kurali.has(c))).toEqual([])
    expect([...kurali].filter((c) => !kullanilan.has(c))).toEqual([])
  })

  it('renkler jetondan gelir: hex ya da ham hsl sayısı yok', () => {
    expect(css.match(/#[0-9a-f]{3,8}\b|hsl\(\s*\d/gi)).toBeNull()
  })

  it('çizim kutusu taşan harfi kesmez', () => {
    expect(/\.kars-ciz \{[^}]*overflow: visible/.test(css)).toBe(true)
  })
})
