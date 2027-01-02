import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * INV-YAYIN-IMAJI-ATLA-1 (ALT-332, ALT-462): eski sitenin imajı yalnız içeriği değişemeyecekken atlanır.
 * Atlama listesi ELLE YAZILMAZ: `.dockerignore` kurallarından ve kök `Dockerfile`'ın bağlam-içi COPY kaynaklarından türetilir.
 * İmaja giren (ya da girdiği şüpheli) her yol derler; elle koşma ve ölçülemeyen her durum derler.
 */
const KOK = process.cwd()
const { DesenHatasi, dockerignoreKurallari, dislaniyorMu, dockerfileGirdileri, etkiliDosyalar, suzgecDosyasi, karar, sonBasariliSha } =
  createRequire(import.meta.url)(path.join(KOK, 'scripts', 'ci', 'imaj-gerekli-mi.cjs'))
const oku = (p: string) => fs.readFileSync(path.join(KOK, p), 'utf8').replace(/\r\n/g, '\n')
const kurallar = dockerignoreKurallari(oku('.dockerignore'))
const girdiler: string[] = dockerfileGirdileri(oku('Dockerfile'))
const derle = (dosyalar: string[] | null, olay = 'push') => karar({ olay, dosyalar, kurallar, girdiler }).derle
const dislanir = (yol: string) => dislaniyorMu(yol, kurallar) as boolean

describe('INV-YAYIN-IMAJI-ATLA-1', () => {
  it('Docker anlamı: son eşleşen kazanır, ! geri alır, üst klasör eşleşmesi sayılır, ** ve * doğru kapsar', () => {
    const k = dockerignoreKurallari('scripts/*\n!scripts/a.mjs\n**/node_modules\n*.log\n# not\n\ndocs\n')
    expect(dislaniyorMu('scripts/b.cjs', k)).toBe(true)
    expect(dislaniyorMu('scripts/alt/dosya.ts', k)).toBe(true)
    expect(dislaniyorMu('scripts/a.mjs', k)).toBe(false)
    expect(dislaniyorMu('x/y/node_modules/p/i.js', k)).toBe(true)
    expect(dislaniyorMu('node_modules/p/i.js', k)).toBe(true)
    expect(dislaniyorMu('a.log', k)).toBe(true)
    expect(dislaniyorMu('src/a.log', k)).toBe(false) // Docker: `*.log` yalnız kökü kapsar
    expect(dislaniyorMu('docs/a/b.md', k)).toBe(true)
    expect(dislaniyorMu('docs.ts', k)).toBe(false)
    expect(dislaniyorMu('scriptsx/a.ts', k)).toBe(false)
  })

  it('gerçek .dockerignore: imaja giremeyen yollar derlemeyi tetiklemez', () => {
    const girmeyen = [
      'apps/site/app/page.tsx',
      'docs/README.md',
      'scripts/ci/imaj-gerekli-mi.cjs',
      'scripts/db/checks/a.sql',
      '.claude/rules/x.md',
      '.github/workflows/ci.yml',
      'src/__tests__/conformance/a.test.ts',
      'src/app/__tests__/b.test.tsx',
      'src/lib/__tests__/fixtures/f.json',
      'src/components/category/SilentFanWizard.test.tsx',
      'src/test/dil-tespiti.test.ts',
      'e2e/a.e2e.ts',
      'tests/x.ts',
    ]
    for (const d of girmeyen) expect(derle([d]), d).toBe(false)
    expect(derle(girmeyen)).toBe(false)
  })

  it('imaja giren, derlemenin okuduğu ve belirsiz yollar derlenir', () => {
    const girenler = [
      'src/app/page.tsx',
      'src/utils/testA11y.tsx',
      'src/config/features.ts',
      'package.json',
      'pnpm-lock.yaml',
      'pnpm-workspace.yaml',
      'next.config.mjs',
      'tsconfig.json',
      'public/logo.svg',
      'supabase/migrations/20260101000000_a.sql',
      'scripts/assert-node-major.mjs',
      'Dockerfile',
      '.dockerignore',
      'README.md',
    ]
    for (const d of girenler) expect(derle(['docs/a.md', d]), d).toBe(true)
    for (const sup of ['../x.ts', '/etc/x', 'a\\b.ts', 'src/a\u0001.ts']) expect(derle([sup]), sup).toBe(true)
  })

  it('türetme gerçekten dosyaları okur: yeni ignore satırı atlatır, kalkınca derletir; COPY kaynağı her zaman derler', () => {
    const yol = ['yeni-klasor/a.ts']
    expect(karar({ olay: 'push', dosyalar: yol, kurallar: dockerignoreKurallari('docs\n') }).derle).toBe(true)
    expect(karar({ olay: 'push', dosyalar: yol, kurallar: dockerignoreKurallari('docs\nyeni-klasor\n') }).derle).toBe(false)
    const ign = dockerignoreKurallari('veri\n')
    expect(etkiliDosyalar({ dosyalar: ['veri/a.bin'], kurallar: ign, girdiler: [] })).toEqual([])
    expect(etkiliDosyalar({ dosyalar: ['veri/a.bin'], kurallar: ign, girdiler: dockerfileGirdileri('COPY veri/a.bin ./\n') })).toEqual(['veri/a.bin'])
    expect(etkiliDosyalar({ dosyalar: ['veri/b.bin'], kurallar: ign, girdiler: dockerfileGirdileri('COPY veri ./v\n') })).toEqual(['veri/b.bin'])
    expect(dockerfileGirdileri('COPY --from=derleme /x/y ./\nCOPY . .\nADD --chown=a:b a.txt b.txt ./\nCOPY \\\n  c.txt ./')).toEqual(['a.txt', 'b.txt', 'c.txt'])
  })

  it('Dockerfile ve .dockerignore: derlemenin okuduğu her depo yolu .dockerignore ile dışlanmamıştır', () => {
    const dockerfile = oku('Dockerfile')
    const yollar = [...dockerfile.matchAll(/(?<![\w/.-])((?:scripts|src|public)\/[\w./-]+)/g)].map((m) => m[1].replace(/[./]+$/, ''))
    expect(yollar).toContain('scripts/assert-node-major.mjs')
    for (const y of yollar) expect(dislanir(y), `Dockerfile'da geçen ${y} dışlanmış`).toBe(false)
    // next.config.mjs'in göreli içe aktardığı/okuduğu dosyalar da imajın derlemesine girer.
    const cfg = oku('next.config.mjs')
    const bagli = [...cfg.matchAll(/(?:from\s+|new URL\()'\.\/([^']+)'/g)].map((m) => m[1])
    expect(bagli.length).toBeGreaterThan(0)
    for (const b of bagli) expect(dislanir(b), `next.config.mjs'in okuduğu ${b} dışlanmış`).toBe(false)
  })

  it('HER_ZAMAN yolları (derleme tanımı, süzgeç, yayın iş akışı) her şey dışlansa da derler; şüpheli yol da derler', () => {
    const hepsi = dockerignoreKurallari('*\n')
    const sabitler = ['Dockerfile', '.dockerignore', 'Dockerfile.dockerignore', '.github/workflows/yayin-imaji.yml']
    expect(etkiliDosyalar({ dosyalar: [...sabitler, 'docs/a.md'], kurallar: hepsi, girdiler: [] })).toEqual(sabitler)
    expect(etkiliDosyalar({ dosyalar: ['/etc/x', 'a\\b', '../x', 'docs/a.md'], kurallar: hepsi, girdiler: [] })).toEqual(['/etc/x', 'a\\b', '../x'])
  })

  it('ayrıştırılamayan desen hata verir (çağıran derler); BuildKit özel süzgecini tercih eder', () => {
    expect(() => dockerignoreKurallari('a[bc]\n')).toThrow(DesenHatasi)
    expect(() => dockerignoreKurallari('a\\b\n')).toThrow(DesenHatasi)
    expect(suzgecDosyasi(() => true)).toBe('Dockerfile.dockerignore')
    expect(suzgecDosyasi(() => false)).toBe('.dockerignore')
  })

  it('elle koşma, PR, boş ya da okunamayan liste ve boş kural kümesi: derlenir', () => {
    expect(derle(['docs/a.md'], 'workflow_dispatch')).toBe(true)
    expect(derle(['docs/a.md'], 'pull_request')).toBe(true)
    expect(derle([])).toBe(true)
    expect(derle(null)).toBe(true)
    expect(karar({ olay: 'push', dosyalar: ['docs/a.md'], kurallar: [] }).derle).toBe(true)
  })

  it('taban son BAŞARILI itme ya da elle koşmadır; okunamazsa hata verir (çağıran derler)', async () => {
    const yanit = (govde: unknown, status = 200) => async () => new Response(JSON.stringify(govde), { status })
    const kosular = { workflow_runs: [{ event: 'pull_request', head_sha: 'a' }, { event: 'push', head_sha: 'b' }] }
    let adres = ''
    const fetchFn = async (u: string) => {
      adres = u
      return yanit(kosular)()
    }
    expect(await sonBasariliSha({ repo: 'o/r', token: 't', fetchFn })).toBe('b')
    expect(adres).toContain('workflows/yayin-imaji.yml/runs?branch=master&status=success')
    await expect(sonBasariliSha({ repo: 'o/r', token: 't', fetchFn: yanit({}, 500) })).rejects.toThrow()
    await expect(sonBasariliSha({ repo: 'o/r', token: 't', fetchFn: yanit({ workflow_runs: [] }) })).rejects.toThrow()
  })

  it('iş akışı: karar adımı bağlı, sonraki her adım ona koşullu, elle koşma duruyor', () => {
    const tam = oku('.github/workflows/yayin-imaji.yml')
    // ALT-492: dosyanın sonunda kuyruğa girmeden koşan ön karar işi (`on-karar`) AYNI betiği çağırır; bu sınav yalnız `imaj` işini kapsar (ön iş: imaj-yeni-kosu-atla.test.ts).
    expect(tam.indexOf('\n  on-karar:')).toBeGreaterThan(tam.indexOf('\n  imaj:'))
    const yml = tam.slice(0, tam.indexOf('\n  on-karar:'))
    expect(yml).toContain('  workflow_dispatch:')
    expect(yml).toContain('  actions: read')
    const parcalar = yml.split('        run: node scripts/ci/imaj-gerekli-mi.cjs')
    expect(parcalar.length).toBe(2)
    const sonraki = parcalar[1].split(/\n {6}(?:# [^\n]*\n {6})*- name: /).slice(1)
    // ALT-425: son adım atlanan koşuyu BAŞARISIZ bitiren kapanış adımıdır (derle kapısına bağlı değil; bekçi: imaj-yeni-kosu-atla.test.ts).
    const kapanis = sonraki.pop()!
    expect(kapanis.startsWith('Atlanan koşu başarılı bitmesin')).toBe(true)
    expect(sonraki.length).toBe(5)
    // ALT-425: derle kapısı AYNEN durur; önüne `atla != 'true'` eklenmiştir (atlanan koşuda `karar` hiç koşmaz, `derle` boş kalır ve `!= 'false'` doğru çıkardı).
    for (const adim of sonraki) expect(adim).toContain("if: ${{ steps.yeni.outputs.atla != 'true' && steps.karar.outputs.derle != 'false'")
    const itme = yml.slice(yml.indexOf('\n  push:'), yml.indexOf('\n  workflow_dispatch:'))
    expect(itme).not.toMatch(/paths/)
  })
})
