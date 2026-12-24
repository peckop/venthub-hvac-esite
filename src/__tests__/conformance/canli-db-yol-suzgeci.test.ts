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

/**
 * ALT-416 (OPS-889): E2E Smoke eski sitenin derlemesini CANLI veritabanına karşı koşturur; PR'da migration, veri paketi, kapı betikleri, apps/site, scripts ve docs
 * değişikliği eski sitenin kodunu değiştirmediği için E2E'yi tetiklememeli. DB Advisor aynı karar betiğini KAPSAM VERMEDEN kullanır ve AYNEN eskisi gibi tam listeyle karar verir.
 * Master itmesi, zamanlı ve elle koşu E2E kapsamında da tamdır. Zorunlu kontrol adı (admin-smoke) değişmez; atlanan iş yeşil biter.
 */
describe('INV-CANLI-DB-YOL-SUZGECI-1 · ALT-416 E2E PR kapsamı', () => {
  const { E2E_PR_DISI_YOLLAR } = createRequire(import.meta.url)(path.join(KOK, 'scripts', 'ci', 'canli-db-gerekli-mi.cjs'))
  const e2ePr = (dosyalar: string[]) => karar({ olay: 'pull_request', dosyalar, kapsam: 'e2e' }).atla

  /** E2E'de PR'da ATLANAN değişiklikler (eski sitenin kodunu değiştirmez). */
  const E2E_ATLANIR = [
    'supabase/migrations/20261224160000_katalog_model_sira.sql',
    'supabase/functions/x/index.ts',
    'supabase/config.toml',
    'scripts/db/geri-alma/20261224160000_x.geri-al.sql',
    'scripts/db/product-data/ktl271-seri-adi-yaz.mjs',
    'scripts/db/checks/catalog-integrity.mjs',
    'scripts/katalog/katalog-sayim.mjs',
    '.github/ci-bagimliliklari/kur.sh',
    'docs/anon-yazma-politika-ilani.json',
    '.github/workflows/db-advisor.yml',
    'apps/site/app/page.tsx',
    'scripts/ci/imaj-gerekli-mi.cjs',
    'docs/README.md',
  ]
  /** E2E'de PR'da KOŞAN değişiklikler (eski sitenin kodu, tipi, e2e'nin kendisi, kapının kendisi). */
  const E2E_KOSAR = [
    'src/types/database.types.ts',
    'src/lib/rbac.ts',
    'src/middleware.ts',
    'src/app/[lang]/checkout/page.tsx',
    'src/views/admin/ErrorsTableBody.tsx',
    'src/app/[lang]/admin/page.tsx',
    'e2e/admin-smoke.e2e.ts',
    'playwright.config.ts',
    '.github/workflows/e2e-smoke.yml',
    'scripts/ci/canli-db-gerekli-mi.cjs',
  ]

  it('E2E dışı bırakılan yollar, tam listenin üyesidir (yeni bir yol uydurulamaz) ve tam liste DEĞİŞMEDİ', () => {
    expect([...E2E_PR_DISI_YOLLAR].sort()).toEqual(
      ['.github/ci-bagimliliklari/', '.github/workflows/db-advisor.yml', 'docs/anon-yazma-politika-ilani.json', 'scripts/db/', 'scripts/katalog/katalog-sayim.mjs', 'supabase/'].sort(),
    )
    for (const g of E2E_PR_DISI_YOLLAR) expect(CANLI_ILGILI_YOLLAR, g).toContain(g)
    // eski sitenin kodunu ya da tipini etkileyen hiçbir yol dışarıda bırakılmaz
    for (const yol of E2E_KOSAR) expect(E2E_PR_DISI_YOLLAR.some((g: string) => (g.endsWith('/') ? yol.startsWith(g) : yol === g)), yol).toBe(false)
  })

  it('pull_request + KAPSAM=e2e: migration, veri paketi, kapı betikleri, apps/site, scripts, docs ATLANIR', () => {
    for (const y of E2E_ATLANIR) expect(e2ePr([y]), y).toBe(true)
    expect(e2ePr(E2E_ATLANIR)).toBe(true)
  })

  it('pull_request + KAPSAM=e2e: eski site kodu, tip dosyası, e2e, kapının kendisi KOŞAR; karma değişiklikte tek ilgili dosya yeter', () => {
    for (const y of E2E_KOSAR) expect(e2ePr([y]), y).toBe(false)
    expect(e2ePr([...E2E_ATLANIR, 'src/types/database.types.ts'])).toBe(false)
  })

  it('aynı dosyalar KAPSAM verilmeden (DB Advisor) HÂLÂ koşar: DB kapıları gevşemedi', () => {
    for (const y of E2E_ATLANIR.filter((d) => E2E_PR_DISI_YOLLAR.some((g: string) => (g.endsWith('/') ? d.startsWith(g) : d === g)))) expect(pr([y]), y).toBe(false)
  })

  it('daralma YALNIZ pull_request: master itmesi, zamanlı, elle ve bilinmeyen olay E2E kapsamında da TAM', () => {
    const migrasyon = ['supabase/migrations/20261224160000_katalog_model_sira.sql']
    expect(karar({ olay: 'push', dosyalar: migrasyon, itmeTekCommit: true, kapsam: 'e2e' }).atla).toBe(false)
    expect(karar({ olay: 'push', dosyalar: ['docs/README.md'], itmeTekCommit: false, kapsam: 'e2e' }).atla).toBe(false)
    for (const olay of ['schedule', 'workflow_dispatch', 'workflow_run', undefined]) expect(karar({ olay, dosyalar: ['docs/a.md'], kapsam: 'e2e' }).atla, String(olay)).toBe(false)
  })

  it('KAPSAM yalnız tam "e2e" eşitliğinde daraltır; başka her değer tam listedir', () => {
    const migrasyon = ['supabase/migrations/20261224160000_katalog_model_sira.sql']
    for (const k of [undefined, null, '', 'E2E', ' e2e', 'e2e ', 'db', 'tam', 1, true]) expect(karar({ olay: 'pull_request', dosyalar: migrasyon, kapsam: k }).atla, String(k)).toBe(false)
    expect(e2ePr(migrasyon)).toBe(true)
  })

  it('kuşkulu yol, boş liste ve 2000 dosya E2E kapsamında da KOŞAR (kapı gevşemez)', () => {
    expect(e2ePr(['supabase/../x.sql'])).toBe(false)
    expect(e2ePr(['/etc/passwd'])).toBe(false)
    expect(e2ePr([])).toBe(false)
    expect(karar({ olay: 'pull_request', dosyalar: null, kapsam: 'e2e' }).atla).toBe(false)
    expect(e2ePr(Array.from({ length: 2000 }, (_, i) => `docs/a${i}.md`))).toBe(false)
  })

  it('iş akışı: yalnız e2e-smoke KAPSAM=e2e verir ve bunu karar adımının env bloğunda yapar; db-advisor KAPSAM vermez', () => {
    const e2e = oku('.github/workflows/e2e-smoke.yml')
    const adv = oku('.github/workflows/db-advisor.yml')
    expect(e2e).toMatch(/id: canlidb\n(?: {8}.*\n)*? {8}env:\n(?: {10}.*\n)*? {10}KAPSAM: e2e\n/)
    expect((e2e.match(/KAPSAM:/g) ?? []).length).toBe(1)
    expect(adv).not.toMatch(/^\s*KAPSAM:/m)
  })

  it('sabotaj: daralma push olayına da yayılırsa ya da migration dışarıdan çıkarılırsa bekçi GERÇEKTEN kırılır', () => {
    const kaynak = oku('scripts/ci/canli-db-gerekli-mi.cjs')
    type Mod = { exports: { karar: (a: { olay: string; dosyalar: string[]; itmeTekCommit?: boolean; kapsam?: string }) => { atla: boolean } } }
    const yukle = (src: string): Mod => {
      const mod = { exports: {} } as Mod
      new Function('module', 'exports', 'require', src.replace(/^#!.*\n/, ''))(mod, mod.exports, createRequire(import.meta.url))
      return mod
    }
    const migrasyon = ['supabase/migrations/20261224160000_x.sql']

    const pushaYayilmis = kaynak.replace("olay === 'pull_request' && kapsam === 'e2e'", "kapsam === 'e2e'")
    expect(pushaYayilmis).not.toBe(kaynak)
    expect(yukle(pushaYayilmis).exports.karar({ olay: 'push', dosyalar: migrasyon, itmeTekCommit: true, kapsam: 'e2e' }).atla).toBe(true) // bozuk: master'da atlar
    expect(karar({ olay: 'push', dosyalar: migrasyon, itmeTekCommit: true, kapsam: 'e2e' }).atla).toBe(false) // gerçek: koşar

    const supabaseDisardaDegil = kaynak.replace("const E2E_PR_DISI_YOLLAR = Object.freeze([\n  'supabase/',\n", 'const E2E_PR_DISI_YOLLAR = Object.freeze([\n')
    expect(supabaseDisardaDegil).not.toBe(kaynak)
    expect(yukle(supabaseDisardaDegil).exports.karar({ olay: 'pull_request', dosyalar: migrasyon, kapsam: 'e2e' }).atla).toBe(false) // bozuk: yük geri gelir
    expect(e2ePr(migrasyon)).toBe(true)

    const tipDisarida = kaynak.replace("const E2E_PR_DISI_YOLLAR = Object.freeze([\n", "const E2E_PR_DISI_YOLLAR = Object.freeze([\n  'src/types/database.types.ts',\n")
    expect(tipDisarida).not.toBe(kaynak)
    expect(yukle(tipDisarida).exports.karar({ olay: 'pull_request', dosyalar: ['src/types/database.types.ts'], kapsam: 'e2e' }).atla).toBe(true) // bozuk: tip değişikliği atlanır
    expect(e2ePr(['src/types/database.types.ts'])).toBe(false)
  })
})
