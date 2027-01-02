// @vitest-environment node
import { spawn, spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { afterEach, describe, expect, it } from 'vitest'

/**
 * INV-YENI-SITE-CANLI-1 · YENİ SİTE CANLI TARAYICI İŞ AKIŞI (.github/workflows/yeni-site-canli.yml, ALT-317, OPS-755).
 *
 * İş akışı yeni sitenin tarayıcı testlerini her yayından sonra YAYINDAKİ adrese karşı koşturur. Bozulursa iki yönde sessizce yanlış olur:
 * tetik adı kayarsa ya da koşul düşerse iş akışı hiç koşmaz ya da eski/yanlış sürümü ölçer (sessiz yeşil ve sahte kırmızı), bekleme adımı
 * bozulursa dağıtım gelmeden testler eski sitede koşar. Bu yüzden (1) her kural gerçek dosyada aranır ve dosyaya tek tek hata sokulur
 * (her hatalı kopya en az bir ihlal vermelidir), (2) bekleme adımının KENDİ betiği iş akışından çıkarılıp gerçek bash ile yerel bir sunucuya
 * karşı koşturulur (sürüm eşleşmesi, zaman aşımı, eski imaj, ulaşılamayan site).
 *
 * `Done` kanıtı bu iş akışının adıdır (`name: yeni-site-canli`, değişmez): Araç'ın kancası onu bu adla okur.
 */

const KOK = path.resolve(__dirname, '../../..')
const oku = (g: string) => readFileSync(path.join(KOK, g), 'utf8').replace(/\r\n/g, '\n')
const CANLI = oku('.github/workflows/yeni-site-canli.yml')
const IMAJ = oku('.github/workflows/yeni-site-imaj.yml')
const DOCKERFILE = oku('apps/site/Dockerfile')
const SAGLIK = oku('apps/site/app/api/health/route.ts')

const BEKLEME_ADIMI = 'Dağıtımın yayına çıkmasını bekle'
const SONRA_ADIMI = 'Ölçüm sırasında yayın değişti mi'
const imajAdi = /^name:\s*(.+)$/m.exec(IMAJ)?.[1]?.trim() ?? ''

const yorumsuz = (metin: string) =>
  metin
    .split('\n')
    .filter((s) => !/^\s*#/.test(s))
    .join('\n')

/** İki boşluklu üst düzey blok (`on:`, `permissions:` ...): sonraki üst düzey anahtara kadar. */
function blok(yaml: string, anahtar: string): string {
  return new RegExp(`^${anahtar}:\\n((?:[ \\t]+.*\\n?|\\n)+)`, 'm').exec(yaml)?.[1] ?? ''
}

/** Adımın `run: |` gövdesi (girinti atılmış). Adım adı verilen metinle başlar. */
const BEKLENEN_KOSUL =
  "github.event_name != 'workflow_run' || (github.event.workflow_run.conclusion == 'success' && " +
  "github.event.workflow_run.head_branch == 'master' && github.event.workflow_run.event != 'pull_request' && " +
  'github.event.workflow_run.head_repository.full_name == github.repository)'

/** Her `run:` değerinin metni: tek satırlık `run: komut` ve `run: |` bloğunun girintili gövdesi. */
function runGovdeleri(yaml: string): string[] {
  const satirlar = yaml.split('\n')
  const govdeler: string[] = []
  satirlar.forEach((s, i) => {
    const m = /^(\s*)(?:- )?run:\s*(.*)$/.exec(s)
    if (!m) return
    if (m[2] !== '|' && m[2] !== '>' && m[2] !== '|-' && m[2] !== '>-') {
      govdeler.push(m[2])
      return
    }
    const girinti = m[1].length
    const blok: string[] = []
    for (const t of satirlar.slice(i + 1)) {
      if (t.trim() !== '' && (/^(\s*)/.exec(t)?.[1].length ?? 0) <= girinti) break
      blok.push(t)
    }
    govdeler.push(blok.join('\n'))
  })
  return govdeler
}

function adimBetigi(metin: string, adimAdi: string): string {
  const satirlar = metin.split('\n')
  const bas = satirlar.findIndex((s) => s.includes(`- name: ${adimAdi}`))
  if (bas < 0) return ''
  const runSatiri = satirlar.findIndex((s, i) => i > bas && /^\s+run: \|\s*$/.test(s))
  if (runSatiri < 0) return ''
  const girinti = (/^(\s+)/.exec(satirlar[runSatiri] ?? '')?.[1].length ?? 0) + 2
  const govde: string[] = []
  for (const s of satirlar.slice(runSatiri + 1)) {
    if (s.trim() !== '' && !s.startsWith(' '.repeat(girinti))) break
    govde.push(s.slice(girinti))
  }
  return govde.join('\n').trimEnd() + '\n'
}

/** Yorumsuz iş akışı metnini denetler; ihlal listesi döner ([] = tamam). */
function incele(metin: string, imajIsAkisiAdi: string): string[] {
  const yaml = yorumsuz(metin)
  const ihlal: string[] = []
  if (!/^name: yeni-site-canli\n/.test(yaml)) ihlal.push('ad: üst düzey `name: yeni-site-canli` yok (Done kancası bu adla okur)')

  const on = blok(yaml, 'on')
  if (!imajIsAkisiAdi) ihlal.push('tetik: imaj iş akışının adı okunamadı')
  if (!new RegExp(`workflow_run:\\s*\\n\\s+workflows:\\s*\\['${imajIsAkisiAdi.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}'\\]\\s*\\n\\s+types:\\s*\\[completed\\]`).test(on))
    ihlal.push(`tetik: workflow_run "${imajIsAkisiAdi}" completed değil (ad iş akışının name: değeriyle birebir olmalı)`)
  if (!/^\s+workflow_dispatch:/m.test(on)) ihlal.push('tetik: elle tetik yok')
  if (/\bschedule\b/.test(on)) ihlal.push('tetik: schedule var (zamanlayıcı kararı 53, Recep onayı ister)')
  if (/\bpull_request\b/.test(on)) ihlal.push('tetik: pull_request var (birleşmeyi bloklar)')
  if (/\bpush\b/.test(on)) ihlal.push('tetik: push var (yalnız imaj iş akışı bitince koşar)')

  if (!/^permissions:\n\s+contents: read\n/m.test(yaml)) ihlal.push('izin: contents: read yok (depo public)')
  if (/:\s*write\b/.test(yaml)) ihlal.push('izin: write izni var')
  // ALT-384: grup İŞ düzeyinde olmalı (iş akışı düzeyinde atlanan PR koşuları bekleyen master koşusunu düşürür).
  if (/^concurrency:/m.test(yaml)) ihlal.push('eşzamanlılık: iş akışı düzeyinde grup var (atlanan koşular bekleyen master koşusunu düşürür; iş düzeyine koy)')
  // Elle koşum (dal) kendi grubuna girer: master'ın bekleyen koşusu dal koşusunu düşürmesin (23 Aralık, 51410068568 ve 51412560792). Master (`workflow_run`) tek grupta kalır.
  if (!/^ {4}concurrency:\n {6}group: yeni-site-canli\$\{\{ github\.event_name == 'workflow_dispatch' && format\('-\{0\}', github\.ref_name\) \|\| '' \}\}\n {6}cancel-in-progress: false\n/m.test(yaml)) ihlal.push('eşzamanlılık: iş düzeyinde group yeni-site-canli (elle koşuma dal eki) ve cancel-in-progress false değil')
  // Adım düzeyinde `if:` YALNIZ ölçüm sonrası adımda olabilir; testi atlayan bir koşul koşuyu testsiz yeşil bitirirdi (kanıt boşluğu).
  if ((yaml.match(/^ {8}if:/gm) ?? []).length !== 1) ihlal.push('koşul: ölçüm sonrası adım dışında bir adımda if: var (testler atlanıp koşu yeşil bitebilir)')

  // OPS denetçi bulgusu (ALT-384): yeşil koşunun "testler koştu" demesi bu iki kapıya dayanır. `continue-on-error` testi kırmızıyken de adımı
  // yeşil sayar; `- if:` biçimi (adım koşulu liste işaretiyle başlar) yukarıdaki `^ {8}if:` sayımına takılmaz. Yorum satırları sayılmaz.
  if (/^\s*(?:-\s+)?continue-on-error:/m.test(yaml)) ihlal.push('koşul: continue-on-error var (kırmızı test adımı yeşil sayılır)')
  if (/^\s*-\s+if:/m.test(yaml)) ihlal.push('koşul: adım `- if:` biçiminde koşullu (testler atlanıp koşu yeşil bitebilir)')

  const kosul = /^ {4}if: >-\n((?: {6}.*\n)+)/m.exec(yaml)?.[1] ?? ''
  for (const [ad, parca] of [
    ['olay workflow_run değilse geç', "github.event_name != 'workflow_run'"],
    ['yalnız başarılı imaj', "github.event.workflow_run.conclusion == 'success'"],
    ['yalnız master', "github.event.workflow_run.head_branch == 'master'"],
    ['çekme isteği değil', "github.event.workflow_run.event != 'pull_request'"],
    ['aynı depo (çatal değil)', 'github.event.workflow_run.head_repository.full_name == github.repository'],
  ] as const)
    if (!kosul.includes(parca)) ihlal.push(`koşul: ${ad} süzgeci yok`)
  // Parçaların varlığı yetmez: bir `&&` `||` olursa her parça yerinde kalır ama çatalın başarılı imaj koşusu da işi başlatır
  // (head_sha çekilir, pnpm install koşar). Bağlaçlar ve parantez dahil ifadenin TAMAMI birebir aranır (denetçi bulgusu O1).
  if (kosul.replace(/\s+/g, ' ').trim() !== BEKLENEN_KOSUL) ihlal.push('koşul: ifade beklenen biçimde değil (bağlaç ya da parantez değişti)')
  if (!/^ {10}HEDEF_SHA: \$\{\{ github\.event\.workflow_run\.head_sha \}\}\n/m.test(yaml))
    ihlal.push('bekleme: HEDEF_SHA birleşen commit (workflow_run.head_sha) değil')
  // `${{ github.event.* }}` bir `run:` gövdesine gömülürse ifade kabuk komutu olarak yorumlanır (script injection). Olay
  // değerleri yalnız `if:`, `env:` ve `with:` içinde durur; betik onları ortam değişkeninden okur (denetçi bulgusu D2).
  for (const govde of runGovdeleri(yaml))
    if (/\$\{\{\s*github\.event\b/.test(govde)) ihlal.push('enjeksiyon: run: gövdesinde ${{ github.event.* }} var (env: ile ver)')

  if (/self-hosted/.test(yaml)) ihlal.push('self-hosted runner var')
  if (/\bsecrets\./.test(yaml)) ihlal.push('sır kullanımı var (bu iş akışında sır yok)')
  if (/uses:\s*\S*(upload|release|cache)\S*@/i.test(yaml)) ihlal.push('çıktı yükleme/önbellek eylemi var (INV-E2E-CIKTI-1)')
  if (/\b(PWDEBUG|DEBUG)\s*[:=]/.test(yaml)) ihlal.push('hata ayıklama günlüğü açık')
  if (/--(trace|video)[ =]/.test(yaml)) ihlal.push('komut satırından trace/video açılıyor')

  const ilkAdim = /^ {4}steps:\n {6}- name: (.+)$/m.exec(yaml)?.[1] ?? ''
  if (!ilkAdim.startsWith(BEKLEME_ADIMI)) ihlal.push(`sıra: ilk adım "${BEKLEME_ADIMI}" değil ("${ilkAdim}")`)
  const betik = adimBetigi(metin, BEKLEME_ADIMI)
  if (!/\$\{TAVAN_SN:-900\}/.test(betik)) ihlal.push('bekleme: tavan 900 sn (15 dk) değil')
  if (!/sleep "\$\{ARALIK_SN:-20\}"/.test(betik)) ihlal.push('bekleme: yoklama aralığı 20 sn değil')
  if (!/CANLI_TABAN\}\/api\/health/.test(betik)) ihlal.push('bekleme: /api/health yoklanmıyor')
  if (!/::error::dağıtım yayına çıkmadı/.test(betik)) ihlal.push('bekleme: süre dolunca "dağıtım yayına çıkmadı" hatası yok')
  if (!/"\$\{GITHUB_EVENT_NAME\}" != "workflow_run"/.test(betik)) ihlal.push('bekleme: elle tetikte beklemeden geçme dalı yok')
  if (!/timeout-minutes: 17\b/.test(yaml)) ihlal.push('bekleme: adım zaman sınırı 17 dk yok')
  if (!/^ {4}timeout-minutes: 45\n/m.test(yaml)) ihlal.push('süre: iş sınırı 45 dk yok')

  // Ölçüm sonrası denetim (ALT-326 Y1): ilk adım ölçüm başındaki sürümü OLCUM_SURUM olarak not eder, SON adım yeniden okuyup karşılaştırır.
  if (!/echo "OLCUM_SURUM=\$\{gorulen\}" >> "\$\{GITHUB_ENV:-\/dev\/null\}"/.test(betik)) ihlal.push('bekleme: elle tetikte ölçüm başındaki sürüm not edilmiyor (OLCUM_SURUM)')
  if (!/echo "OLCUM_SURUM=\$\{HEDEF_SHA\}" >> "\$\{GITHUB_ENV:-\/dev\/null\}"/.test(betik)) ihlal.push('bekleme: workflow_run yolunda yayına çıkan sürüm not edilmiyor (OLCUM_SURUM)')
  const adimAdlari = [...yaml.matchAll(/^ {6}- name: (.+)$/gm)].map((e) => e[1] ?? '')
  const sonAdim = adimAdlari[adimAdlari.length - 1] ?? ''
  if (!sonAdim.startsWith(SONRA_ADIMI)) ihlal.push(`ölçüm sonrası: son adım "${SONRA_ADIMI}" değil ("${sonAdim}")`)
  const sonraBetik = adimBetigi(metin, SONRA_ADIMI)
  if (!/^ {8}if: \$\{\{ !cancelled\(\) \}\}$/m.test(yaml)) ihlal.push('ölçüm sonrası: adım `if: ${{ !cancelled() }}` ile koşmuyor (testler kırmızı olsa da yayın değişimi söylenmeli)')
  if (!/CANLI_TABAN\}\/api\/health/.test(sonraBetik)) ihlal.push('ölçüm sonrası: /api/health yeniden okunmuyor')
  if (!/"\$\{sonraki\}" != "\$\{OLCUM_SURUM\}"/.test(sonraBetik)) ihlal.push('ölçüm sonrası: sürüm ölçüm başındakiyle karşılaştırılmıyor')
  if (!/::error::ölçüm sırasında yayın değişti, yeniden koş/.test(sonraBetik)) ihlal.push('ölçüm sonrası: değişimde "ölçüm sırasında yayın değişti, yeniden koş" hatası yok')
  if (!/::warning::ölçüm sonrası sürüm okunamadı/.test(sonraBetik)) ihlal.push('ölçüm sonrası: okunamayan sürüm uyarı olarak yazılmıyor')

  if (!/^env:\n\s+CANLI_TABAN: https:\/\/yeni\.venthub\.com\.tr\n/m.test(yaml)) ihlal.push('adres: CANLI_TABAN https://yeni.venthub.com.tr değil')
  if (!/E2E_BASE_URL: \$\{\{ env\.CANLI_TABAN \}\}/.test(yaml)) ihlal.push('komut: E2E_BASE_URL canlı adres değil')
  if (!/E2E_CANLI: '1'/.test(yaml)) ihlal.push("komut: E2E_CANLI '1' yok (menü hedef testi canlıda koşmaz)")
  if (!/run: pnpm exec playwright test --config apps\/site\/playwright\.config\.ts\n/.test(yaml)) ihlal.push('komut: apps/site/playwright.config.ts ile koşmuyor')
  if (!/ref: \$\{\{ github\.event\.workflow_run\.head_sha \|\| github\.sha \}\}/.test(yaml)) ihlal.push('checkout: birleşen commit (head_sha) çekilmiyor')

  const kullanim = yaml.split('\n').filter((s) => /^\s*-?\s*uses:/.test(s))
  if (kullanim.length < 3) ihlal.push('eylem: checkout + pnpm + setup-node bekleniyordu')
  for (const s of kullanim) if (!/@[0-9a-f]{40}\s+#\s*v\d+(\.\d+){0,2}\s*$/.test(s)) ihlal.push(`eylem: SHA ile sabit değil (${s.trim()})`)
  return ihlal
}

describe('INV-YENI-SITE-CANLI-1 · gerçek iş akışı dosyası', () => {
  it('tetik adı imaj iş akışının name: değeriyle BİREBİR aynı (kayarsa canlı testler hiç koşmaz)', () => {
    expect(imajAdi).toBe('Yeni site imajı (GHCR)')
    expect(CANLI).toContain(`workflows: ['${imajAdi}']`)
  })

  it('tüm kurallar tamam (ihlal yok)', () => {
    expect(incele(CANLI, imajAdi)).toEqual([])
  })

  it('yapılandırma Playwright çıktısı üretmez ve yüklemez: trace ve video kapalı (INV-E2E-CIKTI-1 ilkesi)', () => {
    const ayar = yorumsuz(oku('apps/site/playwright.config.ts'))
    expect(ayar).toMatch(/trace:\s*'off'/)
    expect(ayar).toMatch(/video:\s*'off'/)
    expect(ayar).toMatch(/screenshot:\s*'off'/)
  })

  it('tarayıcı testleri tek işçiye düşmez: adım süre sınırı için işçi sayısı en az 2 varsayılır (ALT-457)', () => {
    const ayar = yorumsuz(oku('apps/site/playwright.config.ts'))
    expect(ayar).toMatch(/workers:\s*Number\.parseInt\(process\.env\.E2E_ISCI \?\? '(\d+)', 10\)/)
    const varsayilan = Number(/E2E_ISCI \?\? '(\d+)'/.exec(ayar)?.[1] ?? '0')
    expect(varsayilan).toBeGreaterThanOrEqual(2)
    expect(ayar).not.toMatch(/workers:\s*1\s*,/)
  })
})

describe('INV-YENI-SITE-CANLI-1 · sürüm işareti (GIT_SHA) imajdan sağlık ucuna kadar bağlı', () => {
  it('imaj iş akışı GIT_SHA derleme argümanını github.sha ile geçirir', () => {
    expect(yorumsuz(IMAJ)).toContain('GIT_SHA=${{ github.sha }}')
  })

  it('Dockerfile: ARG ve ENV GIT_SHA yalnız ÇALIŞMA katmanında (derleme önbelleği bozulmaz)', () => {
    const calisma = DOCKERFILE.indexOf('AS calisma')
    expect(calisma, 'calisma aşaması bulunamadı').toBeGreaterThan(0)
    const derlemeAsamasi = yorumsuz(DOCKERFILE.slice(0, calisma))
    const calismaAsamasi = yorumsuz(DOCKERFILE.slice(calisma))
    expect(derlemeAsamasi).not.toMatch(/GIT_SHA/)
    expect(calismaAsamasi).toMatch(/^ARG GIT_SHA(="")?$/m)
    expect(calismaAsamasi).toMatch(/^ENV GIT_SHA=\$\{GIT_SHA\}$/m)
  })

  it('belge PDF kökü: derleme argümanı iş akışında sabit adresle, Dockerfile derleme aşamasında ARG+ENV', () => {
    expect(yorumsuz(IMAJ)).toContain('NEXT_PUBLIC_BELGE_PDF_KOKU=https://katalog.venthub.com.tr')
    const calisma = DOCKERFILE.indexOf('AS calisma')
    const derleme = yorumsuz(DOCKERFILE.slice(0, calisma))
    expect(derleme).toMatch(/^ARG NEXT_PUBLIC_BELGE_PDF_KOKU$/m)
    expect(derleme).toContain('NEXT_PUBLIC_BELGE_PDF_KOKU=$NEXT_PUBLIC_BELGE_PDF_KOKU')
  })

  it('belge kapak kökü (BL-24): iş akışında sabit medya adresi, Dockerfile derleme aşamasında ARG+ENV; Supabase PR kalıbı bozulmaz', () => {
    const imaj = yorumsuz(IMAJ)
    expect(imaj).toMatch(/^\s*NEXT_PUBLIC_BELGE_KAPAK_KOKU=https:\/\/medya\.venthub\.com\.tr\s*$/m)
    expect(imaj).toContain("github.event_name == 'pull_request' && 'http://127.0.0.1:54321' || vars.IMAJ_SUPABASE_URL")
    const calisma = DOCKERFILE.indexOf('AS calisma')
    const derleme = yorumsuz(DOCKERFILE.slice(0, calisma))
    expect(derleme).toMatch(/^ARG NEXT_PUBLIC_BELGE_KAPAK_KOKU$/m)
    expect(derleme).toContain('NEXT_PUBLIC_BELGE_KAPAK_KOKU=$NEXT_PUBLIC_BELGE_KAPAK_KOKU')
  })

  it('site kökü (ALT-372, ARC-439): iş akışı değişkenle ya da önizleme adresiyle derleme argümanı verir, Dockerfile derleme aşamasında ARG+ENV; ad yazım hatası sessizce varsayılana düşmesin', () => {
    expect(yorumsuz(IMAJ)).toContain("NEXT_PUBLIC_SITE_KOKU=${{ vars.IMAJ_SITE_KOKU || 'https://yeni.venthub.com.tr' }}")
    const calisma = DOCKERFILE.indexOf('AS calisma')
    const derleme = yorumsuz(DOCKERFILE.slice(0, calisma))
    expect(derleme).toMatch(/^ARG NEXT_PUBLIC_SITE_KOKU$/m)
    expect(derleme).toContain('NEXT_PUBLIC_SITE_KOKU=$NEXT_PUBLIC_SITE_KOKU')
  })

  it('sağlık ucu GIT_SHA değerini `surum` olarak döner ve her istekte okur (force-dynamic)', () => {
    const kod = yorumsuz(SAGLIK)
    expect(kod).toMatch(/process\.env\.GIT_SHA/)
    expect(kod).toMatch(/Response\.json\(\{ durum: 'ok', surum \}/)
    expect(kod).toMatch(/export const dynamic = 'force-dynamic'/)
  })
})

describe('INV-YENI-SITE-CANLI-1 · SABOTAJ: dosyaya konan her tek hata en az bir ihlal verir', () => {
  const ESKI_KOSUL_BASARI = "github.event.workflow_run.conclusion == 'success' &&\n      "
  const SABOTAJLAR: Array<[string, string, string]> = [
    ['tetik adı kayması (parantez düştü)', "workflows: ['Yeni site imajı (GHCR)']", "workflows: ['Yeni site imajı']"],
    ['tetik türü completed değil', 'types: [completed]', 'types: [requested]'],
    ['elle tetik silindi', '  workflow_dispatch:\n', ''],
    ['schedule eklendi', 'on:\n  workflow_run:', "on:\n  schedule:\n    - cron: '7 6 * * *'\n  workflow_run:"],
    ['pull_request eklendi', 'on:\n  workflow_run:', 'on:\n  pull_request:\n  workflow_run:'],
    ['push eklendi', 'on:\n  workflow_run:', 'on:\n  push:\n  workflow_run:'],
    ['iş akışı adı değişti', 'name: yeni-site-canli\n\n#', 'name: yeni-site-canli-2\n\n#'],
    ['contents: read silindi', 'permissions:\n  contents: read\n', 'permissions: {}\n'],
    ['write izni eklendi', 'permissions:\n  contents: read\n', 'permissions:\n  contents: read\n  actions: write\n'],
    ['çalışan koşu iptal edilebilir', 'cancel-in-progress: false', 'cancel-in-progress: true'],
    ['eşzamanlılık grubu değişti', 'group: yeni-site-canli${{', 'group: baska${{'],
    ['elle koşum dal ekini yitirdi (master koşusu dal koşusunu düşürür)', "group: yeni-site-canli${{ github.event_name == 'workflow_dispatch' && format('-{0}', github.ref_name) || '' }}\n", 'group: yeni-site-canli\n'],
    ['iş akışı düzeyinde eşzamanlılık geri geldi', '\nenv:\n  CANLI_TABAN', '\nconcurrency:\n  group: yeni-site-canli\n  cancel-in-progress: false\n\nenv:\n  CANLI_TABAN'],
    ['teste adım koşulu eklendi', '        timeout-minutes: 10\n        env:\n          E2E_BASE_URL', "        timeout-minutes: 10\n        if: ${{ env.X == '1' }}\n        env:\n          E2E_BASE_URL"],
    ['teste continue-on-error eklendi', '        timeout-minutes: 10\n        env:\n          E2E_BASE_URL', '        timeout-minutes: 10\n        continue-on-error: true\n        env:\n          E2E_BASE_URL'],
    ['teste `- if:` biçiminde koşul eklendi', '      - name: Yayındaki sitede tarayıcı testleri (apps/site/e2e, 1440 ve 390)\n', "      - if: ${{ env.X == '1' }}\n        name: Yayındaki sitede tarayıcı testleri (apps/site/e2e, 1440 ve 390)\n"],
    ['başarı süzgeci silindi', ESKI_KOSUL_BASARI, ''],
    ['master süzgeci silindi', "github.event.workflow_run.head_branch == 'master' &&\n      ", ''],
    ['çekme isteği süzgeci silindi', "github.event.workflow_run.event != 'pull_request' &&\n      ", ''],
    ['çatal süzgeci silindi', " &&\n      github.event.workflow_run.head_repository.full_name == github.repository", ''],
    ['elle tetik geçişi silindi', "github.event_name != 'workflow_run' ||\n      ", ''],
    ['bekleme tavanı 15 dk üstüne çıktı', '${TAVAN_SN:-900}', '${TAVAN_SN:-9000}'],
    ['yoklama aralığı değişti', '${ARALIK_SN:-20}', '${ARALIK_SN:-2}'],
    ['zaman aşımı hatası silindi', '::error::dağıtım yayına çıkmadı', '::error::tamam'],
    ['elle tetikte bekleme dalı silindi', '"${GITHUB_EVENT_NAME}" != "workflow_run"', '"${GITHUB_EVENT_NAME}" != "x"'],
    ['bekleme adımı zaman sınırı silindi', 'timeout-minutes: 17\n', ''],
    ['bekleme adımı adı değişti', `- name: ${BEKLEME_ADIMI}`, '- name: Başka adım'],
    ['canlı adres değişti', 'CANLI_TABAN: https://yeni.venthub.com.tr', 'CANLI_TABAN: https://venthub.com.tr'],
    ['E2E_CANLI silindi', "          E2E_CANLI: '1'\n", ''],
    ['yapılandırma yolu değişti', '--config apps/site/playwright.config.ts', '--config playwright.config.ts'],
    ['commit çekilmiyor', '          ref: ${{ github.event.workflow_run.head_sha || github.sha }}\n', ''],
    ['self-hosted runner', 'runs-on: ubuntu-latest', 'runs-on: self-hosted'],
    ['eylem etikete sabitlendi', 'actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1', 'actions/checkout@v7'],
    ['çıktı yükleniyor', 'run: pnpm exec playwright test --config apps/site/playwright.config.ts\n', 'run: pnpm exec playwright test --config apps/site/playwright.config.ts\n\n      - uses: actions/upload-artifact@abc\n'],
    ['sır kullanıldı', "E2E_CANLI: '1'\n", "E2E_CANLI: '1'\n          TOKEN: ${{ secrets.X }}\n"],
    ['hata ayıklama günlüğü', "E2E_CANLI: '1'\n", "E2E_CANLI: '1'\n          DEBUG: pw:api\n"],
    ['trace komut satırından', 'run: pnpm exec playwright test --config', 'run: pnpm exec playwright test --trace on --config'],
    ['iş sınırı değişti', 'timeout-minutes: 45\n', 'timeout-minutes: 360\n'],
    // ALT-326 Y1: ölçüm sonrası sürüm denetimi
    ['ölçüm sonrası adım koşulu silindi', '        if: ${{ !cancelled() }}\n', ''],
    ['ölçüm sonrası adım adı değişti', `- name: ${SONRA_ADIMI}`, '- name: Başka son adım'],
    ['ölçüm sonrası karşılaştırma silindi', '"${sonraki}" != "${OLCUM_SURUM}"', '"${sonraki}" != "x"'],
    ['ölçüm sonrası hata iletisi silindi', '::error::ölçüm sırasında yayın değişti, yeniden koş', '::error::tamam'],
    ['ölçüm sonrası okunamayan sürüm uyarısı silindi', '::warning::ölçüm sonrası sürüm okunamadı', '::notice::ölçüm sonrası sürüm okunamadı'],
    ['elle tetikte ölçüm başı sürümü not edilmiyor', 'echo "OLCUM_SURUM=${gorulen}" >> "${GITHUB_ENV:-/dev/null}"', 'echo x'],
    ['yayında yolunda ölçüm başı sürümü not edilmiyor', 'echo "OLCUM_SURUM=${HEDEF_SHA}" >> "${GITHUB_ENV:-/dev/null}"', 'echo x'],
    [
      'ölçüm sonrası adımdan sonra başka adım eklendi',
      'echo "ölçüm boyunca yayın değişmedi: surum=${sonraki}"\n',
      'echo "ölçüm boyunca yayın değişmedi: surum=${sonraki}"\n\n      - name: Ek adım\n        run: echo x\n',
    ],
  ]

  it.each(SABOTAJLAR)('%s', (ad, eski, yeni) => {
    expect(CANLI.split(eski).length, `sabotaj noktası dosyada TAM BİR KEZ olmalı: ${eski}`).toBe(2)
    const ihlaller = incele(CANLI.replace(eski, yeni), imajAdi)
    expect(ihlaller.length, `sabotaj HİÇBİR ihlali tetiklemedi: "${ad}" — bu kural testle korunmuyor`).toBeGreaterThan(0)
  })

  // Denetçi bulguları O1, D1, D2: bu sabotajlar YALNIZ kendi kuralıyla yakalanmalı (başka bir kural tesadüfen yakalarsa
  // asıl kural kör kalır). Üçüncü öğe beklenen ihlalin önekidir.
  const HEDEFLI: Array<[string, string, string, string]> = [
    ['bağlaç && → || (çatal koşusu açılır)', "conclusion == 'success' &&", "conclusion == 'success' ||", 'koşul: ifade beklenen'],
    ['parantez kalktı', "      (github.event.workflow_run.conclusion", '      github.event.workflow_run.conclusion', 'koşul: ifade beklenen'],
    ['HEDEF_SHA dal ucuna kaydı', 'HEDEF_SHA: ${{ github.event.workflow_run.head_sha }}', 'HEDEF_SHA: ${{ github.sha }}', 'bekleme: HEDEF_SHA'],
    // Sabotaj noktası `set -uo pipefail` iki adımda da geçer; bekleme adımının kendi ardıl satırıyla tekilleştirildi (ALT-326 Y1).
    ['run: gövdesine olay değeri gömüldü', '          set -uo pipefail\n          # Yanıt', '          set -uo pipefail\n          echo "${{ github.event.workflow_run.head_branch }}"\n          # Yanıt', 'enjeksiyon:'],
    // ALT-384 (denetçi bulguları 2 ve 4): her biri YALNIZ kendi kuralıyla yakalanmalı
    ['iş akışı düzeyinde eşzamanlılık geri geldi (kendi kuralıyla)', '\nenv:\n  CANLI_TABAN', '\nconcurrency:\n  group: yeni-site-canli\n  cancel-in-progress: false\n\nenv:\n  CANLI_TABAN', 'eşzamanlılık: iş akışı düzeyinde'],
    ['teste adım koşulu eklendi (kendi kuralıyla)', '        timeout-minutes: 10\n        env:\n          E2E_BASE_URL', "        timeout-minutes: 10\n        if: ${{ env.X == '1' }}\n        env:\n          E2E_BASE_URL", 'koşul: ölçüm sonrası adım dışında'],
    ['teste continue-on-error eklendi (kendi kuralıyla)', '        timeout-minutes: 10\n        env:\n          E2E_BASE_URL', '        timeout-minutes: 10\n        continue-on-error: true\n        env:\n          E2E_BASE_URL', 'koşul: continue-on-error'],
    ['teste `- if:` biçiminde koşul eklendi (kendi kuralıyla)', '      - name: Yayındaki sitede tarayıcı testleri (apps/site/e2e, 1440 ve 390)\n', "      - if: ${{ env.X == '1' }}\n        name: Yayındaki sitede tarayıcı testleri (apps/site/e2e, 1440 ve 390)\n", 'koşul: adım `- if:`'],
    // ALT-326 Y1: ölçüm sonrası denetimin her kuralı YALNIZ kendi iletisiyle yakalanmalı
    ['ölçüm sonrası adım koşulu silindi', '        if: ${{ !cancelled() }}\n', '', 'ölçüm sonrası: adım `if:'],
    ['ölçüm sonrası hata iletisi silindi', '::error::ölçüm sırasında yayın değişti, yeniden koş', '::error::tamam', 'ölçüm sonrası: değişimde'],
    ['ölçüm sonrası karşılaştırma silindi', '"${sonraki}" != "${OLCUM_SURUM}"', '"${sonraki}" != "x"', 'ölçüm sonrası: sürüm ölçüm başındakiyle'],
    ['elle tetikte ölçüm başı sürümü not edilmiyor', 'echo "OLCUM_SURUM=${gorulen}" >> "${GITHUB_ENV:-/dev/null}"', 'echo x', 'bekleme: elle tetikte'],
    ['yayında yolunda ölçüm başı sürümü not edilmiyor', 'echo "OLCUM_SURUM=${HEDEF_SHA}" >> "${GITHUB_ENV:-/dev/null}"', 'echo x', 'bekleme: workflow_run yolunda'],
  ]

  it.each(HEDEFLI)('%s (kendi kuralıyla)', (ad, eski, yeni, beklenen) => {
    expect(CANLI.split(eski).length, `sabotaj noktası dosyada TAM BİR KEZ olmalı: ${eski}`).toBe(2)
    const ihlaller = incele(CANLI.replace(eski, yeni), imajAdi)
    expect(ihlaller.some((i) => i.startsWith(beklenen)), `"${ad}" beklenen kuralla yakalanmadı: ${ihlaller.join(' | ')}`).toBe(true)
  })
})

/* ------------------------------------------------------------------------------------------------------------------------------
 * Bekleme adımının DAVRANIŞI: iş akışındaki betiğin kendisi çıkarılır ve gerçek bash ile yerel bir sunucuya karşı koşturulur.
 * Betik yalnız sh araçlarını (curl, sed, head, sleep) kullanır; bash ya da curl yoksa test atlanır (neden başlıkta yazılı),
 * GitHub runner'ında ikisi de vardır.
 * ------------------------------------------------------------------------------------------------------------------------------ */

const HEDEF = '3d3c42e5aac5ba805825da76410c181273ba90b1'
const ESKI = '0000000000000000000000000000000000000001'
const aracVar = (ad: string) => spawnSync(ad, ['--version'], { stdio: 'ignore' }).status === 0
const BASH_VE_CURL_VAR = aracVar('bash') && aracVar('curl')
const BEKLEME_BETIGI = adimBetigi(CANLI, BEKLEME_ADIMI)

interface Kosu {
  kod: number | null
  cikti: string
  istek: number
  /** GITHUB_ENV dosyasının içeriği (`githubEnv: true` ile koşulduysa; yoksa boş). */
  envDosyasi: string
}

const sunucular: Server[] = []
afterEach(() => {
  for (const s of sunucular.splice(0)) s.close()
})

/**
 * `govdeler` sırayla verilir, sonuncusu tekrarlanır; `null` dizi = sunucu yok (kapalı kapı). `betik` verilmezse bekleme adımı koşulur;
 * `ortam` betiğe ek ortam değişkenleri (ör. OLCUM_SURUM) verir; `githubEnv` geçici bir GITHUB_ENV dosyası kurar ve içeriğini döner.
 * GITHUB_ENV ve OLCUM_SURUM işletim ortamından ASLA devralınmaz (CI'da gerçek runner dosyasına yazılmasın).
 */
async function kos(opts: {
  olay: string
  hedef: string
  govdeler: string[] | null
  tavan?: number
  aralik?: number
  betik?: string
  ortam?: Record<string, string>
  githubEnv?: boolean
}): Promise<Kosu> {
  let istek = 0
  const sunucu = createServer((_, yanit) => {
    const govde = opts.govdeler?.[Math.min(istek, opts.govdeler.length - 1)] ?? ''
    istek += 1
    yanit.writeHead(govde.startsWith('<') ? 502 : 200, { 'content-type': govde.startsWith('<') ? 'text/html' : 'application/json' })
    yanit.end(govde)
  })
  await new Promise<void>((coz) => sunucu.listen(0, '127.0.0.1', coz))
  const port = (sunucu.address() as AddressInfo).port
  if (opts.govdeler === null) await new Promise<void>((coz) => sunucu.close(() => coz()))
  else sunucular.push(sunucu)

  const envDizini = opts.githubEnv ? mkdtempSync(path.join(tmpdir(), 'yeni-site-canli-env-')) : ''
  const envYolu = envDizini ? path.join(envDizini, 'github_env') : ''
  if (envYolu) writeFileSync(envYolu, '')
  const alt = spawn('bash', ['--noprofile', '--norc', '-eo', 'pipefail', '-c', opts.betik ?? BEKLEME_BETIGI], {
    env: {
      ...process.env,
      GITHUB_EVENT_NAME: opts.olay,
      HEDEF_SHA: opts.hedef,
      CANLI_TABAN: `http://127.0.0.1:${port}`,
      TAVAN_SN: String(opts.tavan ?? 0),
      ARALIK_SN: String(opts.aralik ?? 0),
      GITHUB_ENV: envYolu, // boş = betikte `${GITHUB_ENV:-/dev/null}` çöpe gider
      OLCUM_SURUM: '',
      GH_KOMUT: 'false', // varsayılan: karşılaştırma başarısız (gerçek gh çağrılmaz); yerine geçildi testleri taklit verir
      ...opts.ortam,
    },
  })
  let cikti = ''
  alt.stdout.on('data', (p: Buffer) => (cikti += p.toString('utf8')))
  alt.stderr.on('data', (p: Buffer) => (cikti += p.toString('utf8')))
  const kod = await new Promise<number | null>((coz) => alt.on('close', coz))
  const envDosyasi = envYolu ? readFileSync(envYolu, 'utf8') : ''
  if (envDizini) rmSync(envDizini, { recursive: true, force: true })
  return { kod, cikti, istek, envDosyasi }
}

/**
 * `gh api repos/<repo>/compare/<hedef>...<görülen> --jq .status` taklidi: çağrı TAM bu argümanlarla gelirse durumu basar, aksi halde (yön ters, yol yanlış,
 * --jq yok) hata verir. Böylece compare yönü ters çevrilirse "yerine geçildi" testi kırmızı olur (ALT-384 denetçi bulgusu 3).
 */
function ghTaklidi(durum: string, beklenenYol: string): string {
  const dizin = mkdtempSync(path.join(tmpdir(), 'gh-taklit-'))
  const yol = path.join(dizin, 'gh')
  const cikti = durum === '' ? 'exit 1' : `echo ${durum}`
  writeFileSync(yol, `#!/usr/bin/env bash\nif [ "$1" = api ] && [ "$2" = "${beklenenYol}" ] && [ "$3" = --jq ] && [ "$4" = .status ] && [ "$#" -eq 4 ]; then ${cikti}; else exit 1; fi\n`, { mode: 0o755 })
  return yol
}
const kiyasYolu = (hedef: string, gorulen: string) => `repos/o/r/compare/${hedef}...${gorulen}`

const saglik = (surum: string | null) => JSON.stringify({ durum: 'ok', surum })

describe.skipIf(!BASH_VE_CURL_VAR)('INV-YENI-SITE-CANLI-1 · bekleme adımının davranışı (gerçek bash, yerel sunucu)', () => {
  it('betik iş akışından çıkarıldı (kör yeşil değil)', () => {
    expect(BEKLEME_BETIGI.length).toBeGreaterThan(200)
  })

  it('surum birleşen commit ile eşitse ilk yoklamada geçer', async () => {
    const r = await kos({ olay: 'workflow_run', hedef: HEDEF, govdeler: [saglik(HEDEF)] })
    expect(r.kod, r.cikti).toBe(0)
    expect(r.istek).toBe(1)
    expect(r.cikti).toContain('yayında')
  })

  it('eski sürüm görünüp sonra yenisi gelince bekler ve geçer (dağıtım gecikmesi)', async () => {
    const r = await kos({ olay: 'workflow_run', hedef: HEDEF, govdeler: [saglik(ESKI), saglik(ESKI), saglik(HEDEF)], tavan: 10 })
    expect(r.kod, r.cikti).toBe(0)
    expect(r.istek).toBe(3)
    expect(r.cikti).toContain(`canlıdaki sürüm=${ESKI}`)
  })

  it('YERİNE GEÇİLDİ: canlıdaki sürüm bu commit\'ten DAHA YENİ (compare ahead) ise beklenmeden KIRMIZI (kanıt değil), neden açık yazılır', async () => {
    const ozetDizini = mkdtempSync(path.join(tmpdir(), 'ozet-'))
    const ozetYolu = path.join(ozetDizini, 'ozet.md')
    writeFileSync(ozetYolu, '')
    const gh = ghTaklidi('ahead', kiyasYolu(HEDEF, ESKI))
    const r = await kos({ olay: 'workflow_run', hedef: HEDEF, govdeler: [saglik(ESKI)], tavan: 10, githubEnv: true, ortam: { GH_KOMUT: gh, GITHUB_REPOSITORY: 'o/r', GITHUB_STEP_SUMMARY: ozetYolu } })
    expect(readFileSync(ozetYolu, 'utf8'), 'adım özeti').toContain('ÖLÇÜLMEDİ, yerine geçildi')
    rmSync(ozetDizini, { recursive: true, force: true })
    expect(r.kod, r.cikti).toBe(1)
    expect(r.cikti).toContain('yerine geçildi, ölçülmedi')
    expect(r.cikti).not.toContain('dağıtım yayına çıkmadı')
    expect(r.istek).toBe(1)
  })

  it('compare YÖNÜ: taklit ters yönü (görülen...hedef) bekliyorsa gerçek çağrı eşleşmez, "yerine geçildi" OLMAZ, eski kırmızı (yön ters çevrilirse ahead testi de kırılır)', async () => {
    const r = await kos({ olay: 'workflow_run', hedef: HEDEF, govdeler: [saglik(ESKI)], ortam: { GH_KOMUT: ghTaklidi('ahead', kiyasYolu(ESKI, HEDEF)), GITHUB_REPOSITORY: 'o/r' } })
    expect(r.kod, r.cikti).toBe(1)
    expect(r.cikti).toContain('dağıtım yayına çıkmadı')
    expect(r.cikti).not.toContain('yerine geçildi')
  })

  it('compare ahead değilse (behind, diverged, hata) eski kural: süre dolunca "dağıtım yayına çıkmadı" KIRMIZISI', async () => {
    for (const durum of ['behind', 'diverged', 'identical', '']) {
      const r = await kos({ olay: 'workflow_run', hedef: HEDEF, govdeler: [saglik(ESKI)], githubEnv: true, ortam: { GH_KOMUT: ghTaklidi(durum, kiyasYolu(HEDEF, ESKI)), GITHUB_REPOSITORY: 'o/r' } })
      expect(r.kod, `${durum}: ${r.cikti}`).toBe(1)
      expect(r.cikti).toContain('dağıtım yayına çıkmadı')
      expect(r.cikti).not.toContain('yerine geçildi')
    }
  })

  it('süre dolunca eski sürümle KIRMIZI: "dağıtım yayına çıkmadı" ve son görülen sürüm yazılır', async () => {
    const r = await kos({ olay: 'workflow_run', hedef: HEDEF, govdeler: [saglik(ESKI)] })
    expect(r.kod).toBe(1)
    expect(r.cikti).toContain('dağıtım yayına çıkmadı')
    expect(r.cikti).toContain(`son görülen sürüm: ${ESKI}`)
  })

  it('eski imaj (surum alanı yok) ve surum null: süre dolunca KIRMIZI, "yok" yazılır', async () => {
    for (const govde of [JSON.stringify({ durum: 'ok' }), saglik(null)]) {
      const r = await kos({ olay: 'workflow_run', hedef: HEDEF, govdeler: [govde] })
      expect(r.kod, govde).toBe(1)
      expect(r.cikti).toContain('son görülen sürüm: yok')
    }
  })

  it('site ulaşılamıyor ya da hata sayfası dönüyor: çökmez, süre dolunca KIRMIZI', async () => {
    const ulasilamaz = await kos({ olay: 'workflow_run', hedef: HEDEF, govdeler: null })
    expect(ulasilamaz.kod).toBe(1)
    expect(ulasilamaz.cikti).toContain('dağıtım yayına çıkmadı')
    const hataSayfasi = await kos({ olay: 'workflow_run', hedef: HEDEF, govdeler: ['<html>502</html>'] })
    expect(hataSayfasi.kod).toBe(1)
    expect(hataSayfasi.cikti).toContain('dağıtım yayına çıkmadı')
  })

  it('kısmi eşleşme sayılmaz: beklenen commit başka bir commit içinde geçse de eşit değilse geçmez', async () => {
    const r = await kos({ olay: 'workflow_run', hedef: HEDEF.slice(0, 20), govdeler: [saglik(HEDEF)] })
    expect(r.kod).toBe(1)
  })

  it('elle tetiklemede beklenmez: sürüm eski olsa da geçer, TEK okuma yapılır (bekleme döngüsü yok)', async () => {
    const r = await kos({ olay: 'workflow_dispatch', hedef: '', govdeler: [saglik(ESKI)] })
    expect(r.kod, r.cikti).toBe(0)
    expect(r.istek).toBe(1)
    expect(r.cikti).toContain('elle tetikleme')
  })

  it('Y1: ölçüm başındaki sürüm GITHUB_ENV dosyasına OLCUM_SURUM olarak yazılır: workflow_run\'da yayına çıkan commit, elle tetikte o anki sürüm', async () => {
    const a = await kos({ olay: 'workflow_run', hedef: HEDEF, govdeler: [saglik(ESKI), saglik(HEDEF)], tavan: 10, githubEnv: true })
    expect(a.kod, a.cikti).toBe(0)
    expect(a.envDosyasi).toBe(`OLCUM_SURUM=${HEDEF}\n`)
    const b = await kos({ olay: 'workflow_dispatch', hedef: '', govdeler: [saglik(ESKI)], githubEnv: true })
    expect(b.kod, b.cikti).toBe(0)
    expect(b.envDosyasi).toBe(`OLCUM_SURUM=${ESKI}\n`)
    expect(b.cikti).toContain(`ölçüm başındaki sürüm: ${ESKI}`)
  })

  it('Y1: kırmızı yolda (dağıtım gelmedi) ve elle tetikte sürüm okunamadığında OLCUM_SURUM YAZILMAZ; elle tetik kırmızı olmaz, uyarı yazar', async () => {
    const gelmedi = await kos({ olay: 'workflow_run', hedef: HEDEF, govdeler: [saglik(ESKI)], githubEnv: true })
    expect(gelmedi.kod).toBe(1)
    expect(gelmedi.envDosyasi).toBe('')
    for (const govdeler of [null, [JSON.stringify({ durum: 'ok' })], ['<html>502</html>']]) {
      const r = await kos({ olay: 'workflow_dispatch', hedef: '', govdeler, githubEnv: true })
      expect(r.kod, r.cikti).toBe(0)
      expect(r.envDosyasi).toBe('')
      expect(r.cikti).toContain('::warning::ölçüm başındaki sürüm okunamadı')
    }
  })

  it('workflow_run olayında head_sha boşsa KIRMIZI (beklenecek sürüm bilinmeden geçilmez)', async () => {
    const r = await kos({ olay: 'workflow_run', hedef: '', govdeler: [saglik(HEDEF)] })
    expect(r.kod).toBe(1)
    expect(r.istek).toBe(0)
  })
})

/* Y1: ölçüm SONRASI denetim. Son adımın betiği çıkarılıp gerçek bash ile yerel sunucuya karşı koşturulur; OLCUM_SURUM ilk adımın bıraktığı değerdir. */
const SONRA_BETIGI = adimBetigi(CANLI, SONRA_ADIMI)

describe.skipIf(!BASH_VE_CURL_VAR)('INV-YENI-SITE-CANLI-1 · ölçüm sonrası sürüm denetiminin davranışı (ALT-326 Y1, gerçek bash, yerel sunucu)', () => {
  const sonra = (olcum: string, govdeler: string[] | null) => kos({ olay: 'workflow_run', hedef: HEDEF, govdeler, betik: SONRA_BETIGI, ortam: { OLCUM_SURUM: olcum } })

  it('betik iş akışından çıkarıldı (kör yeşil değil)', () => {
    expect(SONRA_BETIGI.length).toBeGreaterThan(150)
  })

  it('yayın değişmediyse geçer ve sürümü yazar', async () => {
    const r = await sonra(HEDEF, [saglik(HEDEF)])
    expect(r.kod, r.cikti).toBe(0)
    expect(r.istek).toBe(1)
    expect(r.cikti).toContain(`ölçüm boyunca yayın değişmedi: surum=${HEDEF}`)
  })

  it('yayın DEĞİŞTİYSE ayrı iletiyle KIRMIZI: "ölçüm sırasında yayın değişti, yeniden koş", başta ve sonda görülen sürümlerle', async () => {
    const r = await sonra(ESKI, [saglik(HEDEF)])
    expect(r.kod).toBe(1)
    expect(r.cikti).toContain('::error::ölçüm sırasında yayın değişti, yeniden koş')
    expect(r.cikti).toContain(`başta surum=${ESKI}`)
    expect(r.cikti).toContain(`sonda surum=${HEDEF}`)
    // "dağıtım yayına çıkmadı" iletisinden AYRIDIR (iki farklı arıza karışmasın)
    expect(r.cikti).not.toContain('dağıtım yayına çıkmadı')
  })

  it('kısmi eşleşme değişim sayılır: başta kısaltılmış commit, sonda tam commit', async () => {
    const r = await sonra(HEDEF.slice(0, 20), [saglik(HEDEF)])
    expect(r.kod).toBe(1)
    expect(r.cikti).toContain('yayın değişti')
  })

  it('ölçüm başındaki sürüm not edilmemişse (OLCUM_SURUM boş) denetim atlanır: kırmızı değil, sunucuya istek atılmaz', async () => {
    const r = await sonra('', [saglik(HEDEF)])
    expect(r.kod, r.cikti).toBe(0)
    expect(r.istek).toBe(0)
    expect(r.cikti).toContain('denetlenmedi')
  })

  it('ölçüm sonrası sürüm okunamıyorsa (ulaşılamıyor, surum alanı yok, hata sayfası) KIRMIZI DEĞİL: uyarı yazılır (ölçülemeyen sürüm değişim kanıtı değildir)', async () => {
    for (const govdeler of [null, [JSON.stringify({ durum: 'ok' })], ['<html>502</html>']]) {
      const r = await sonra(HEDEF, govdeler)
      expect(r.kod, r.cikti).toBe(0)
      expect(r.cikti).toContain('::warning::ölçüm sonrası sürüm okunamadı')
    }
  })
})
