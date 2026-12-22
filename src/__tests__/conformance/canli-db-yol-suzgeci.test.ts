// @vitest-environment node
import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * INV-CANLI-DB-YOL-SUZGECI-1 (OPS-780 / ALT-332 / ALT-344, Recep onayı OPS-791): canlı veritabanını okuyan kapılar (DB Advisor: advisor,
 * catalog-integrity, rls-role-coverage; E2E Smoke: admin-smoke) PR ve master itmesinde YALNIZ değişiklik canlıyı ilgilendiriyorsa koşar
 * (migration, edge fonksiyonu, kapı betikleri, kapının kendi iş akışı); günlük zamanlı koşu ve elle tetikleme HER ZAMAN tam koşar.
 * Geri dönüş şartı: kopya veritabanı / Türkiye sunucusu kurulunca daraltma kaldırılır (ci-runner-install-standard §2.10).
 */
const KOK = process.cwd()
const { CANLI_ILGILI_YOLLAR, SURZULEN_OLAYLAR, GIT_ARGUMANLARI, karar, yolCanliyiIlgilendirir } = createRequire(import.meta.url)(path.join(KOK, 'scripts', 'ci', 'canli-db-gerekli-mi.cjs'))
const oku = (p: string) => fs.readFileSync(path.join(KOK, p), 'utf8').replace(/\r\n/g, '\n')
const pr = (dosyalar: string[] | null) => karar({ olay: 'pull_request', dosyalar }).atla
const itme = (dosyalar: string[] | null) => karar({ olay: 'push', dosyalar, itmeTekCommit: true }).atla

/** Kapıların KOŞMASI gereken yollar (bekçinin asıl işi): migration, edge fonksiyonu, kapı betikleri, kapının iş akışları. */
const KOSAR = [
  'supabase/migrations/20261221100000_x.sql',
  'supabase/functions/x/index.ts',
  'supabase/config.toml',
  'scripts/db/checks/catalog-integrity.mjs',
  'scripts/db/checks/arama-davranisi.mjs',
  'scripts/katalog/katalog-sayim.mjs',
  '.github/ci-bagimliliklari/kur.sh',
  'src/lib/rbac.ts',
  'src/middleware.ts',
  'src/app/[lang]/checkout/page.tsx',
  'src/app/[lang]/auth/login/page.tsx',
  'src/views/checkout/ReviewSummary.tsx',
  'src/contexts/CartProvider.tsx',
  'src/lib/supabase/server.ts',
  'src/app/api/webhook/supabase/route.ts',
  'playwright.config.ts',
  'src/views/category/CategoryLandingView.tsx',
  'src/views/admin/ErrorsTableBody.tsx',
  'src/lib/admin/x.ts',
  'src/components/admin/x.tsx',
  'src/app/[lang]/admin/page.tsx',
  'src/app/admin/page.tsx',
  'src/types/database.types.ts',
  'docs/anon-yazma-politika-ilani.json',
  'e2e/admin-smoke.e2e.ts',
  '.github/workflows/db-advisor.yml',
  '.github/workflows/e2e-smoke.yml',
  'scripts/ci/canli-db-gerekli-mi.cjs',
]

/** Atlanan sıradan değişiklikler: canlıyı değiştiremez. */
const ATLANIR = ['apps/site/app/page.tsx', 'docs/README.md', 'src/lib/services/product.service.ts', 'package.json', 'pnpm-lock.yaml', 'README.md', 'scripts/ci/imaj-gerekli-mi.cjs']

describe('INV-CANLI-DB-YOL-SUZGECI-1', () => {
  it('canlıyla ilgili liste tam olarak beklenen girdilerdir ve olaylar yalnız pull_request ile push', () => {
    expect([...CANLI_ILGILI_YOLLAR].sort()).toEqual(
      [
        'supabase/',
        'scripts/db/',
        'scripts/katalog/katalog-sayim.mjs',
        '.github/ci-bagimliliklari/',
        'e2e/',
        'src/types/database.types.ts',
        'src/lib/rbac.ts',
        'src/middleware.ts',
        'src/app/[lang]/auth/',
        'src/app/[lang]/cart/',
        'src/app/[lang]/checkout/',
        'src/views/checkout/',
        'src/contexts/AuthContext.tsx',
        'src/contexts/AuthContextDefinition.ts',
        'src/contexts/CartContext.tsx',
        'src/contexts/CartProvider.tsx',
        'src/lib/ensureSessionFresh.ts',
        'src/lib/supabase/',
        'src/lib/order.ts',
        'src/lib/orderStatusService.ts',
        'src/app/api/webhook/',
        'src/app/api/health/',
        'src/views/LoginPage.tsx',
        'src/views/CheckoutPage.tsx',
        'src/views/CartPage.tsx',
        'src/hooks/useAuth.ts',
        'src/hooks/useCartHook.ts',
        'src/utils/router.ts',
        'playwright.config.ts',
        'src/app/_components/kategoriSayfasi.tsx',
        'src/components/category/CategoryShowcase.tsx',
        'src/components/home/ApplicationSolutions.tsx',
        'src/views/category/CategoryLandingView.tsx',
        'src/views/admin/',
        'src/lib/admin/',
        'src/components/admin/',
        'src/app/admin/',
        'docs/anon-yazma-politika-ilani.json',
        '.github/workflows/db-advisor.yml',
        '.github/workflows/e2e-smoke.yml',
        'scripts/ci/canli-db-gerekli-mi.cjs',
      ].sort(),
    )
    expect([...SURZULEN_OLAYLAR]).toEqual(['pull_request', 'push'])
  })

  it('slug taraması: catalog-integrity src/** içinde slug değişmezi okuduğu her dosya canlıyı ilgilendiren listede', () => {
    // Desenler catalog-integrity.mjs'ten OKUNUR (kopya yok): betik desen değiştirirse bu test de onu izler.
    const betik = oku('scripts/db/checks/catalog-integrity.mjs')
    const blok = betik.slice(betik.indexOf('function scanSourceSlugLiterals'))
    const desenler = [...blok.matchAll(/\bre:\s*(\/(?:\\\/|[^/\n])+\/g)/g)].map((m) => {
      const son = m[1].lastIndexOf('/')
      return new RegExp(m[1].slice(1, son), m[1].slice(son + 1))
    })
    expect(desenler.length, 'desen sayısı okunamadı').toBeGreaterThanOrEqual(5)
    const gez = (dizin: string): string[] =>
      fs.readdirSync(path.join(KOK, dizin), { withFileTypes: true }).flatMap((g) => {
        const yol = `${dizin}/${g.name}`
        if (g.isDirectory()) return g.name === '__tests__' || g.name === 'node_modules' ? [] : gez(yol)
        return /\.tsx?$/.test(g.name) && !/\.test\.tsx?$/.test(g.name) ? [yol] : []
      })
    const taşıyanlar = gez('src').filter((d) => desenler.some((re) => ((re.lastIndex = 0), re.test(oku(d)))))
    expect(taşıyanlar.length, 'tarama hiçbir dosya bulamadı: desen okuma bozuk').toBeGreaterThan(0)
    const listede = taşıyanlar.filter((d) => yolCanliyiIlgilendirir(d))
    expect(taşıyanlar.filter((d) => !listede.includes(d)), 'slug değişmezi taşıyan dosya CANLI_ILGILI_YOLLAR listesine eklenmeli (scripts/ci/canli-db-gerekli-mi.cjs)').toEqual([])
  })

  it('listedeki her dar yol depoda VAR (taşıma ya da yeniden adlandırma listeyi sessizce boşaltamaz)', () => {
    for (const girdi of CANLI_ILGILI_YOLLAR as string[]) {
      expect(fs.existsSync(path.join(KOK, girdi.replace(/\/$/, ''))), girdi).toBe(true)
    }
  })

  it('admin-smoke dar uygulama yolları: giriş ve ödeme hunisi dosyaları listede, src/** ve paket dosyaları DEĞİL', () => {
    for (const yol of ['src/middleware.ts', 'src/app/[lang]/checkout/page.tsx', 'src/views/checkout/AddressFormModal.tsx', 'src/lib/supabase/server.ts']) {
      expect(yolCanliyiIlgilendirir(yol), yol).toBe(true)
    }
    for (const yol of ['src/components/ui/Button.tsx', 'src/lib/services/product.service.ts', 'package.json', 'pnpm-lock.yaml']) {
      expect(yolCanliyiIlgilendirir(yol), yol).toBe(false)
    }
  })

  it('master itmesi tek commit değilse ya da önceki doğrulanamazsa süzgeç YOK (kapılar koşar)', () => {
    expect(karar({ olay: 'push', dosyalar: ['docs/a.md'], itmeTekCommit: false }).atla).toBe(false)
    expect(karar({ olay: 'push', dosyalar: ['docs/a.md'] }).atla).toBe(false)
    expect(karar({ olay: 'push', dosyalar: ['docs/a.md'], itmeTekCommit: true }).atla).toBe(true)
  })

  it('iş akışları itmenin önceki commit\'ini karar betiğine verir (ITME_ONCESI)', () => {
    for (const y of ['.github/workflows/db-advisor.yml', '.github/workflows/e2e-smoke.yml']) {
      expect(oku(y), y).toContain('ITME_ONCESI: ${{ github.event.before }}')
    }
    expect(oku('scripts/ci/canli-db-gerekli-mi.cjs')).toContain('ITME_ONCESI')
  })

  it('kapının yerel girdileri listede: karar betiğinin kapsadığı betik ve bağımlılık yolları iş akışındaki kullanımla eşleşir', () => {
    const adv = oku('.github/workflows/db-advisor.yml')
    expect(adv).toContain('.github/ci-bagimliliklari/kur.sh')
    expect(oku('scripts/db/checks/webhook-yanit-nobetcisi.mjs')).toContain('../../katalog/katalog-sayim.mjs')
    expect(oku('scripts/db/checks/rls-role-coverage.mjs')).toContain("'src/views/admin', 'src/lib/admin', 'src/components/admin'")
    for (const yol of ['.github/ci-bagimliliklari/kur.sh', 'scripts/katalog/katalog-sayim.mjs', 'src/lib/admin/a.ts', 'src/views/admin/a.tsx', 'src/components/admin/a.tsx', 'src/app/[lang]/admin/x/page.tsx']) {
      expect(yolCanliyiIlgilendirir(yol), yol).toBe(true)
    }
  })

  it.each(ATLANIR)('canlıyı ilgilendirmeyen değişiklik atlanır (PR ve master itmesi): %s', (yol) => {
    expect(pr([yol])).toBe(true)
    expect(itme([yol])).toBe(true)
  })

  it.each(KOSAR)('canlıyı ilgilendiren değişiklikte kapılar KOŞAR: %s', (yol) => {
    expect(yolCanliyiIlgilendirir(yol)).toBe(true)
    // tek başına ve sıradan bir dosyayla karışık: ikisinde de koşar
    for (const f of [pr, itme]) {
      expect(f([yol]), yol).toBe(false)
      expect(f(['docs/README.md', yol]), yol).toBe(false)
    }
  })

  it('benzer ama farklı yollar ilgili sayılmaz (önek sınırı `/` ile biter)', () => {
    for (const yol of ['supabase-notes/a.md', 'scripts/db-eski/a.mjs', 'e2e-kopya/a.ts', 'docs/anon-yazma-politika-ilani.md']) {
      expect(yolCanliyiIlgilendirir(yol), yol).toBe(false)
    }
  })

  it('şüpheli yol, boş liste, sınır ve zamanlı/elle/bilinmeyen olay: kapılar KOŞAR', () => {
    for (const yol of ['docs/../supabase/a.sql', 'docs/./a.md', '/docs/a.md', 'docs\\a.md', 'docs//a.md', 'docs/a\u0000.md', 'C:/docs/a.md', `docs/${'a'.repeat(1100)}`, '']) {
      expect(yolCanliyiIlgilendirir(yol), yol).toBe(true)
      expect(pr(['docs/a.md', yol]), yol).toBe(false)
    }
    expect(pr([])).toBe(false)
    expect(pr(null)).toBe(false)
    expect(pr(Array.from({ length: 2000 }, (_, i) => `docs/${i}.md`))).toBe(false)
    for (const olay of ['schedule', 'workflow_dispatch', 'merge_group', '', undefined]) {
      expect(karar({ olay, dosyalar: ['docs/a.md'] }).atla, String(olay)).toBe(false)
    }
  })

  it('git farkı --no-renames ile okunur (taşıma, eski yolu gizleyemez)', () => {
    expect([...GIT_ARGUMANLARI]).toEqual(['diff', '--name-only', '-z', '--no-renames', 'HEAD^1', 'HEAD'])
  })

  it('sabotaj: ilgili listeden supabase/, scripts/db/, kapı iş akışı ya da karar betiği düşerse beklentiler GERÇEKTEN kırılır', () => {
    const kaynak = oku('scripts/ci/canli-db-gerekli-mi.cjs')
    for (const girdi of ['supabase/', 'scripts/db/', '.github/workflows/db-advisor.yml', 'scripts/ci/canli-db-gerekli-mi.cjs']) {
      const bozuk = kaynak.replace(`  '${girdi}',\n`, '')
      expect(bozuk, girdi).not.toBe(kaynak)
      const mod = { exports: {} as { karar: (a: { olay: string; dosyalar: string[] }) => { atla: boolean } } }

      new Function('module', 'exports', 'require', bozuk.replace(/^#!.*\n/, ''))(mod, mod.exports, createRequire(import.meta.url))
      const ornek = KOSAR.find((y) => y === girdi || y.startsWith(girdi))
      expect(ornek, girdi).toBeDefined()
      // bozuk betik ilgili yolu atlar (=bekçi bunu yakalar): gerçek betik atlamaz
      expect(mod.exports.karar({ olay: 'pull_request', dosyalar: [ornek as string] }).atla, girdi).toBe(true)
      expect(pr([ornek as string]), girdi).toBe(false)
    }
  })

  it('sabotaj: zamanlı koşu da süzülürse (olay listesine schedule girerse) bekçi kırmızı', () => {
    const kaynak = oku('scripts/ci/canli-db-gerekli-mi.cjs')
    const bozuk = kaynak.replace("Object.freeze(['pull_request', 'push'])", "Object.freeze(['pull_request', 'push', 'schedule'])")
    expect(bozuk).not.toBe(kaynak)
    const mod = { exports: {} as { karar: (a: { olay: string; dosyalar: string[] }) => { atla: boolean } } }

    new Function('module', 'exports', 'require', bozuk.replace(/^#!.*\n/, ''))(mod, mod.exports, createRequire(import.meta.url))
    expect(mod.exports.karar({ olay: 'schedule', dosyalar: ['docs/a.md'] }).atla).toBe(true)
    expect(karar({ olay: 'schedule', dosyalar: ['docs/a.md'] }).atla).toBe(false)
  })

  describe('iş akışı bağlaması', () => {
    const adv = oku('.github/workflows/db-advisor.yml')
    const e2e = oku('.github/workflows/e2e-smoke.yml')
    const SURUM = /!cancelled\(\) && needs\.db-gate-precheck\.result == 'success' && needs\.db-gate-precheck\.outputs\.ready == 'true' && needs\.kapi\.outputs\.atla != 'true'/
    const ADV_KOSUL = /!cancelled\(\) && needs\.kapi\.outputs\.atla != 'true'/

    it('db-advisor: advisor, catalog-integrity ve rls-role-coverage kapiya bağlı; kapi çökse bile koşar', () => {
      for (const is of ['catalog-integrity', 'rls-role-coverage']) {
        const m = new RegExp(`\\n  ${is}:\\n    needs: \\[db-gate-precheck, kapi\\]\\n(?:    #.*\\n)*    if: \\$\\{\\{ (.*) \\}\\}\\n`).exec(adv)
        expect(m, is).not.toBeNull()
        expect(m![1]).toMatch(SURUM)
      }
      const a = /\n {2}advisor:\n {4}needs: kapi\n(?: {4}#.*\n)* {4}if: \$\{\{ (.*) \}\}\n/.exec(adv)
      expect(a, 'advisor').not.toBeNull()
      expect(a![1]).toMatch(ADV_KOSUL)
      // tip-drift canlı SQL değil (Management API): daraltılmaz
      expect(adv).not.toMatch(/\n {2}tip-drift:\n {4}needs: \[/)
    })

    it('db-advisor (yalnız pull_request; master push iptalli tek grupta süzgeçsiz, ALT-361) ve e2e-smoke (pull_request ve push): karar adımı tabandan çıkarır', () => {
      expect(adv).toContain('git show HEAD^1:scripts/ci/canli-db-gerekli-mi.cjs')
      expect(adv).toMatch(/id: karar\n(?: {8}#.*\n)* {8}if: github\.event_name == 'pull_request'\n/)
      expect(adv).not.toMatch(/id: karar\n(?: {8}#.*\n)* {8}if: github\.event_name == 'pull_request' \|\| github\.event_name == 'push'/)
      expect(e2e).toContain('git show HEAD^1:scripts/ci/canli-db-gerekli-mi.cjs')
      expect(e2e).toMatch(/id: canlidb\n {8}if: github\.event_name == 'pull_request' \|\| github\.event_name == 'push'/)
    })

    it('günlük zamanlı koşu ve elle tetikleme iki iş akışında da tanımlı', () => {
      expect(adv).toMatch(/\n {2}schedule:\n {4}- cron: '30 4 \* \* \*'\n {2}workflow_dispatch:\n/)
      expect(e2e).toMatch(/\n {2}workflow_dispatch:\n(?: {2}#.*\n)+ {2}schedule:\n {4}- cron: '0 5 \* \* \*'\n/)
    })

    it('günlük koşu kırmızıysa görünür uyarı: yalnız schedule, bütün canlı işlerine bağlı, kırmızı biter ve ek izin istemez', () => {
      const m = /\n {2}gunluk-uyari:\n {4}needs: \[advisor, catalog-integrity, rls-role-coverage, tip-drift\]\n(?: {4}#.*\n)* {4}if: \$\{\{ (.*) \}\}\n/.exec(adv)
      expect(m).not.toBeNull()
      expect(m![1]).toBe("always() && github.event_name == 'schedule' && (contains(needs.*.result, 'failure') || contains(needs.*.result, 'cancelled') || contains(needs.*.result, 'skipped'))")
      expect(adv).toMatch(/gunluk-uyari:[\s\S]*::error title=Günlük canlı DB denetimi KIRMIZI[\s\S]*exit 1/)
      expect(adv).toMatch(/\npermissions:\n {2}contents: read\n/)
      expect(adv).not.toMatch(/issues: write/)
    })

    it('e2e-smoke: iş adı admin-smoke, iş düzeyi if YOK, atlanınca koşu sayfasında "canlı okunmadı" yazar', () => {
      expect(e2e).toMatch(/\n {2}admin-smoke:\n {4}runs-on: ubuntu-latest\n {4}timeout-minutes: 25\n/)
      expect(e2e).not.toMatch(/\n {2}admin-smoke:\n(?: {4}.*\n)*? {4}if:/)
      expect(e2e).toMatch(/Bildirim — bu koşuda canlı okunmadı\n {8}if: \$\{\{ steps\.canlidb\.outputs\.atla == 'true' \}\}/)
    })

    it('sabotaj: koşul `atla == true` biçimine (pozitif) çevrilirse bekçi kırmızı', () => {
      const bozuk = adv.replace(/needs\.kapi\.outputs\.atla != 'true'/g, "needs.kapi.outputs.atla == 'false'")
      expect(bozuk).not.toMatch(SURUM)
      expect(bozuk).not.toMatch(ADV_KOSUL)
    })
  })
})
