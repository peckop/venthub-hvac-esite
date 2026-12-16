// @vitest-environment node
import { spawn, spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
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
  if (!/^concurrency:\n\s+group: yeni-site-canli\n\s+cancel-in-progress: false\n/m.test(yaml)) ihlal.push('eşzamanlılık: group yeni-site-canli ve cancel-in-progress false değil')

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
    ['eşzamanlılık grubu değişti', 'group: yeni-site-canli\n', 'group: baska\n'],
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
    ['run: gövdesine olay değeri gömüldü', '          set -uo pipefail\n', '          set -uo pipefail\n          echo "${{ github.event.workflow_run.head_branch }}"\n', 'enjeksiyon:'],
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
}

const sunucular: Server[] = []
afterEach(() => {
  for (const s of sunucular.splice(0)) s.close()
})

/** `govdeler` sırayla verilir, sonuncusu tekrarlanır; `null` dizi = sunucu yok (kapalı kapı). */
async function kos(opts: { olay: string; hedef: string; govdeler: string[] | null; tavan?: number; aralik?: number }): Promise<Kosu> {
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

  const alt = spawn('bash', ['--noprofile', '--norc', '-eo', 'pipefail', '-c', BEKLEME_BETIGI], {
    env: {
      ...process.env,
      GITHUB_EVENT_NAME: opts.olay,
      HEDEF_SHA: opts.hedef,
      CANLI_TABAN: `http://127.0.0.1:${port}`,
      TAVAN_SN: String(opts.tavan ?? 0),
      ARALIK_SN: String(opts.aralik ?? 0),
    },
  })
  let cikti = ''
  alt.stdout.on('data', (p: Buffer) => (cikti += p.toString('utf8')))
  alt.stderr.on('data', (p: Buffer) => (cikti += p.toString('utf8')))
  const kod = await new Promise<number | null>((coz) => alt.on('close', coz))
  return { kod, cikti, istek }
}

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

  it('elle tetiklemede beklenmez ve sunucuya hiç istek atılmaz', async () => {
    const r = await kos({ olay: 'workflow_dispatch', hedef: '', govdeler: [saglik(ESKI)] })
    expect(r.kod, r.cikti).toBe(0)
    expect(r.istek).toBe(0)
    expect(r.cikti).toContain('elle tetikleme')
  })

  it('workflow_run olayında head_sha boşsa KIRMIZI (beklenecek sürüm bilinmeden geçilmez)', async () => {
    const r = await kos({ olay: 'workflow_run', hedef: '', govdeler: [saglik(HEDEF)] })
    expect(r.kod).toBe(1)
    expect(r.istek).toBe(0)
  })
})
