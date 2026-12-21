// @vitest-environment node
import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * INV-CANLI-DB-YOL-SUZGECI-1 (OPS-780 / ALT-332): PR yalnız `apps/site/` ve `docs/` değiştiriyorsa canlı veritabanı kapıları atlanabilir;
 * ÖTEKİ HER ŞEYDE (migration, src/lib, şema tipi, db-gate betikleri, admin kodu, iş akışları, belirsizlik) kapılar KOŞAR.
 * Geri dönüş şartı: kopya veritabanı / Türkiye sunucusu kurulunca daraltma kaldırılır (ci-runner-install-standard §2.10).
 */
const KOK = process.cwd()
const { ATLA_ONEKLERI, ASLA_ATLANMAZ_YOLLAR, GIT_ARGUMANLARI, karar, yolAtlanabilir } = createRequire(import.meta.url)(path.join(KOK, 'scripts', 'ci', 'canli-db-gerekli-mi.cjs'))
const oku = (p: string) => fs.readFileSync(path.join(KOK, p), 'utf8').replace(/\r\n/g, '\n')
const pr = (dosyalar: string[] | null) => karar({ olay: 'pull_request', dosyalar }).atla

/** Atlama listesine ASLA girmemesi gereken yollar (bekçinin asıl işi). */
const ASLA_ATLANMAZ = [
  'supabase/migrations/20261221100000_x.sql',
  'supabase/functions/x/index.ts',
  'src/lib/services/product.service.ts',
  'src/types/database.types.ts',
  'scripts/db/checks/catalog-integrity.mjs',
  'src/views/admin/ErrorsTableBody.tsx',
  'src/app/[lang]/admin/page.tsx',
  '.github/workflows/db-advisor.yml',
  'scripts/ci/canli-db-gerekli-mi.cjs',
  'apps/docs/readme.md',
  'apps/site-eski/a.ts',
  'docs-ekstra/a.md',
  'package.json',
  'pnpm-lock.yaml',
  'README.md',
]

describe('INV-CANLI-DB-YOL-SUZGECI-1', () => {
  it('atlama listesi tam olarak iki önektir', () => {
    expect([...ATLA_ONEKLERI]).toEqual(['apps/site/', 'docs/'])
  })

  it('yalnız apps/site ve docs: atlanır', () => {
    expect(pr(['apps/site/app/page.tsx', 'docs/README.md'])).toBe(true)
    expect(pr(['docs/a.md'])).toBe(true)
  })

  it.each(ASLA_ATLANMAZ)('atlama listesine girmez: %s', (yol) => {
    expect(yolAtlanabilir(yol)).toBe(false)
    // tek başına ve apps/site ile karışık: her ikisinde de kapılar koşar
    expect(pr([yol])).toBe(false)
    expect(pr(['apps/site/app/page.tsx', yol])).toBe(false)
  })

  it('şüpheli yol, boş liste, sınır ve push/elle olay: kapılar koşar', () => {
    for (const yol of ['apps/site/../src/lib/a.ts', 'apps/site/./a.ts', '/apps/site/a.ts', 'apps\\site\\a.ts', 'apps/site/', 'docs/', 'apps/site//a.ts', 'apps/site/a\u0000.ts', 'C:/apps/site/a.ts', 'Docs/a.md', `docs/${'a'.repeat(1100)}`]) {
      expect(yolAtlanabilir(yol), yol).toBe(false)
    }
    expect(pr([])).toBe(false)
    expect(pr(null)).toBe(false)
    expect(pr(Array.from({ length: 2000 }, (_, i) => `docs/${i}.md`))).toBe(false)
    expect(karar({ olay: 'push', dosyalar: ['docs/a.md'] }).atla).toBe(false)
    expect(karar({ olay: 'workflow_dispatch', dosyalar: ['docs/a.md'] }).atla).toBe(false)
  })

  it('docs altındaki kapı girdisi (anon-yazma ilanı) asla atlanmaz ve nöbetçi onu hâlâ okur', () => {
    expect([...ASLA_ATLANMAZ_YOLLAR]).toEqual(['docs/anon-yazma-politika-ilani.json'])
    expect(pr(['docs/anon-yazma-politika-ilani.json'])).toBe(false)
    expect(pr(['docs/a.md', 'docs/anon-yazma-politika-ilani.json'])).toBe(false)
    expect(oku('scripts/db/checks/anon-yazma-nobetcisi.mjs')).toContain('docs/anon-yazma-politika-ilani.json')
  })

  it('git farkı --no-renames ile okunur (taşıma, eski yolu gizleyemez)', () => {
    expect([...GIT_ARGUMANLARI]).toEqual(['diff', '--name-only', '-z', '--no-renames', 'HEAD^1', 'HEAD'])
  })

  it('sabotaj: atlama listesine supabase/ src/lib/ scripts/db/ src/types/ girerse beklentiler GERÇEKTEN kırılır', () => {
    const kaynak = oku('scripts/ci/canli-db-gerekli-mi.cjs')
    expect(kaynak).toContain("Object.freeze(['apps/site/', 'docs/'])")
    for (const kotu of ['supabase/', 'src/lib/', 'scripts/db/', 'src/types/']) {
      const bozuk = kaynak.replace("['apps/site/', 'docs/']", `['apps/site/', 'docs/', '${kotu}']`)
      expect(bozuk).not.toBe(kaynak)
      const mod = { exports: {} as { karar: (a: { olay: string; dosyalar: string[] }) => { atla: boolean } } }
       
      new Function('module', 'exports', 'require', bozuk.replace(/^#!.*\n/, ''))(mod, mod.exports, createRequire(import.meta.url))
      const bozukPr = (yol: string) => mod.exports.karar({ olay: 'pull_request', dosyalar: [yol] }).atla
      const ornek = ASLA_ATLANMAZ.find((y) => y.startsWith(kotu))
      expect(ornek, kotu).toBeDefined()
      // bozuk betik kuşkulu yolu atlar (=bekçi bunu yakalar): gerçek betik atlamaz
      expect(bozukPr(ornek as string), kotu).toBe(true)
      expect(pr([ornek as string]), kotu).toBe(false)
    }
  })

  describe('iş akışı bağlaması', () => {
    const adv = oku('.github/workflows/db-advisor.yml')
    const e2e = oku('.github/workflows/e2e-smoke.yml')
    const KOSUL = /!cancelled\(\) && needs\.db-gate-precheck\.result == 'success' && needs\.db-gate-precheck\.outputs\.ready == 'true' && needs\.kapi\.outputs\.atla != 'true'/

    it('db-advisor: yalnız catalog-integrity ve rls-role-coverage daraltılır; kapi çökse bile koşar', () => {
      for (const is of ['catalog-integrity', 'rls-role-coverage']) {
        const m = new RegExp(`\\n  ${is}:\\n    needs: \\[db-gate-precheck, kapi\\]\\n(?:    #.*\\n)*    if: \\$\\{\\{ (.*) \\}\\}\\n`).exec(adv)
        expect(m, is).not.toBeNull()
        expect(m![1]).toMatch(KOSUL)
      }
      expect(adv).not.toMatch(/\n  advisor:\n    needs:/)
      expect(adv).not.toMatch(/\n  tip-drift:\n    needs: \[/)
    })

    it('db-advisor: kapi tabandan çıkarır, yalnız pull_request', () => {
      expect(adv).toContain('git show HEAD^1:scripts/ci/canli-db-gerekli-mi.cjs')
      expect(adv).toMatch(/id: karar\n {8}if: github\.event_name == 'pull_request'/)
    })

    it('e2e-smoke: canlidb adımı tabandan; iş adı admin-smoke ve iş düzeyi if YOK', () => {
      expect(e2e).toContain('id: canlidb')
      expect(e2e).toContain('git show HEAD^1:scripts/ci/canli-db-gerekli-mi.cjs')
      expect(e2e).toMatch(/\n {2}admin-smoke:\n {4}runs-on: ubuntu-latest\n {4}timeout-minutes: 25\n/)
      expect(e2e).not.toMatch(/\n {2}admin-smoke:\n(?: {4}.*\n)*? {4}if:/)
    })

    it('sabotaj: koşul `atla == true` biçimine (pozitif) çevrilirse bekçi kırmızı', () => {
      const bozuk = adv.replace(/needs\.kapi\.outputs\.atla != 'true'/g, "needs.kapi.outputs.atla == 'false'")
      expect(bozuk).not.toMatch(KOSUL)
    })
  })
})
