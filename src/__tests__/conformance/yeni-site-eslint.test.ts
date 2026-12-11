import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

import { ESLint } from 'eslint'
import { describe, expect, it } from 'vitest'

/**
 * INV-YENI-SITE-ESLINT-1 · yeni sitenin (apps/site) kendi ESLint'i kural 3'ü zorlar (ALT-261 Dalga 0).
 *
 * Kök eslint.config.cjs apps/**'i yok sayar; apps/site'ın lint kapısı yalnız `apps/site/eslint.config.mjs`
 * ve onu koşan `.github/workflows/yeni-site.yml` adımıdır. Bu test yapılandırmanın DAVRANIŞINI ölçer
 * (metin eşleşmesi değil): yasak kalıp kırmızı, temiz kod yeşil. Yalnız "kırmızı" kolu olsaydı her şeyi
 * reddeden bozuk bir yapılandırma da geçerdi.
 *
 * Yasak kalıplar parçalardan kurulur: protect-config kancası bu dosyanın yazımını yoksa reddeder
 * (kanca-protect-config.test.ts ile aynı yöntem).
 */

const KOK = path.resolve(__dirname, '../../..')
const require = createRequire(import.meta.url)
const YAPILANDIRMA = 'apps/site/eslint.config.mjs'
const HEDEF = 'apps/site/lib/inv-yeni-site-eslint.ts'

const kalip = {
  anyTip: `export const a: ${'an' + 'y'} = 1\n`,
  anyDokum: `export const b = (1 as ${'an' + 'y'}) as number\n`,
  tsSustur: `// @${'ts-'}${'ignore'}\nexport const c: number = 1\n`,
  tsBekle: `// @${'ts-'}${'expect-error'}\nexport const d: number = 1\n`,
  konsol: `export const e = () => { ${'con' + 'sole'}.log('x') }\n`,
  satirIciKapatma: `/* ${'eslint-'}${'disable'} */\nexport const f: ${'an' + 'y'} = 1\n`,
}

async function kurallar(metin: string, uzanti = 'ts'): Promise<string[]> {
  const eslint = new ESLint({ cwd: KOK, overrideConfigFile: YAPILANDIRMA })
  const [sonuc] = await eslint.lintText(metin, { filePath: path.join(KOK, HEDEF.replace(/\.ts$/, `.${uzanti}`)) })
  return (sonuc?.messages ?? []).filter((m) => m.severity === 2).map((m) => m.ruleId ?? '(kural yok)')
}

describe('INV-YENI-SITE-ESLINT-1 · apps/site ESLint kural 3', () => {
  it('yasak kalıplar HATA verir ve doğru kuraldan', async () => {
    expect(await kurallar(kalip.anyTip)).toContain('@typescript-eslint/no-explicit-any')
    expect(await kurallar(kalip.anyDokum)).toContain('@typescript-eslint/no-explicit-any')
    expect(await kurallar(kalip.tsSustur)).toContain('@typescript-eslint/ban-ts-comment')
    expect(await kurallar(kalip.tsBekle)).toContain('@typescript-eslint/ban-ts-comment')
    expect(await kurallar(kalip.konsol)).toContain('no-console')
  }, 60_000)

  it('satır içi yorumla kural KAPATILAMAZ (noInlineConfig)', async () => {
    expect(await kurallar(kalip.satirIciKapatma)).toContain('@typescript-eslint/no-explicit-any')
  }, 60_000)

  it('YANLIŞ-POZİTİF KOLU: temiz kod hatasız', async () => {
    expect(await kurallar('export const g: number = 1\n')).toEqual([])
  }, 60_000)

  it('react-hooks ve React Compiler kuralları .tsx ve .jsx dosyasında HATA verir', async () => {
    const kosullu = `import { useState } from 'react'\nexport function A({ x }) { if (x) { useState(0) } return null }\n`
    const renderdaSet = `import { useState } from 'react'\nexport function B() { const [a, s] = useState(0); s(1); return a }\n`
    for (const uzanti of ['tsx', 'jsx']) {
      expect(await kurallar(kosullu, uzanti)).toContain('react-hooks/rules-of-hooks')
      expect(await kurallar(renderdaSet, uzanti)).toContain('react-hooks/set-state-in-render')
    }
    expect(await kurallar(kalip.konsol, 'jsx')).toContain('no-console')
  }, 60_000)

  it('apps/site altındaki HER .tsx/.jsx dosyası için eklentinin önerilen kurallarının hepsi error', async () => {
    const reactHooks = (await import(pathToFileURL(require.resolve('eslint-plugin-react-hooks', { paths: [path.join(KOK, 'apps/site')] })).href)).default
    const beklenen = Object.keys(reactHooks.configs['recommended-latest'].rules)
    expect(beklenen.length).toBeGreaterThan(10)
    const dosyalar = execFileSync('git', ['ls-files', 'apps/site'], { cwd: KOK, encoding: 'utf8' })
      .split('\n')
      .filter((d) => /\.(tsx|jsx)$/.test(d))
    expect(dosyalar.length, 'apps/site altında .tsx/.jsx yok: test boşa koşar').toBeGreaterThan(0)
    const eslint = new ESLint({ cwd: KOK, overrideConfigFile: YAPILANDIRMA })
    for (const d of dosyalar) {
      const ayar = await eslint.calculateConfigForFile(path.join(KOK, d))
      const eksik = beklenen.filter((k) => ayar?.rules?.[k]?.[0] !== 2)
      expect(eksik, `${d}: error olmayan react-hooks kuralı`).toEqual([])
    }
  }, 60_000)

  it('derleme çıktısı (.next) taranmaz; desen kökten koşulunca da apps/site/.next ile eşleşir', async () => {
    const eslint = new ESLint({ cwd: KOK, overrideConfigFile: YAPILANDIRMA })
    expect(await eslint.isPathIgnored(path.join(KOK, 'apps/site/.next/server/x.js'))).toBe(true)
    expect(await eslint.isPathIgnored(path.join(KOK, 'apps/site/lib/x.jsx'))).toBe(false)
  })

  it('yeni-site iş akışı ESLint adımını bu yapılandırmayla ve uyarı sınırı 0 ile koşar', () => {
    const is = fs.readFileSync(path.join(KOK, '.github/workflows/yeni-site.yml'), 'utf8')
    expect(is).toMatch(/pnpm exec eslint --config apps\/site\/eslint\.config\.mjs --max-warnings 0 apps\/site/)
  })
})
