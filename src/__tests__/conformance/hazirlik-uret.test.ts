// @vitest-environment node
/**
 * INV-HAZIRLIK-URET-1 · `hazirlik-uret.yml` (ALT-451) ÜRETİR, TESLİM ETMEZ; ve `hazirlik-al.cjs` bozuk artefaktı yerine koymaz.
 *
 * NİÇİN: bu iş akışı prod'a bağlanan iki sır taşır (SUPABASE_DB_URL, SUPABASE_ACCESS_TOKEN) ve depo PUBLIC. Sessizce yazma izni
 * kazanırsa (dal itme, PR açma), PR kodunu çalıştırır hale gelirse ya da boş dökümü kabul ederse sorun yeşil görünür. Kural her
 * bağı metinden ölçer; sabotaj kolu her bağ koparıldığında kuralın KIRMIZI verdiğini gösterir.
 */
import fs from 'node:fs'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

const KOK = path.resolve(__dirname, '../../..')
const YOL = path.join(KOK, '.github/workflows/hazirlik-uret.yml')
const kaynak = (): string => fs.readFileSync(YOL, 'utf8').replace(/\r\n/g, '\n')
const calisan = (m: string): string =>
  m
    .split('\n')
    .filter((s) => !/^\s*#/.test(s))
    .join('\n')

function ihlaller(metin: string): string[] {
  const m = calisan(metin)
  const out: string[] = []
  if (!/^permissions:\s*\n\s+contents: read\s*\n/m.test(m)) out.push('izin: yalnız contents: read olmalı')
  if (/(contents|pull-requests|issues|actions|checks|statuses|deployments|packages|id-token): write/.test(m)) out.push('izin: yazma izni var')
  if (/pull_request|pull_request_target|issue_comment/.test(m)) out.push('tetik: PR tetiği olmamalı (sırlı iş, depo PUBLIC)')
  if (!/workflow_run:\s*\n\s+workflows: \['Supabase Migrate'\]/.test(m)) out.push('tetik: Supabase Migrate workflow_run yok')
  if (!/github\.event\.workflow_run\.head_branch == 'master'/.test(m) || !/github\.event\.workflow_run\.conclusion == 'success'/.test(m) || !/github\.event\.workflow_run\.event == 'push'/.test(m)) {
    out.push('tetik: workflow_run yalnız başarılı master itmesinde koşmalı')
  }
  if (/git push|gh pr create|gh issue|git commit/.test(m)) out.push('teslim: iş akışı dal itmez, PR/issue açmaz')
  if (/self-hosted/.test(m)) out.push('self-hosted yasak (depo PUBLIC)')
  if (/continue-on-error:\s*true/.test(m)) out.push('continue-on-error: true — kırmızı sessizleşir')
  for (const k of m.matchAll(/uses:\s*(\S+)/g)) if (!/@[0-9a-f]{40}$/.test(k[1])) out.push(`aksiyon sabit commit değil: ${k[1]}`)
  if (!/node scripts\/security\/dokum-sir-taramasi\.cjs cikti\/public_schema\.sql/.test(m)) out.push('sır taraması yok')
  // tip-taban işi: İLK artefakt yüklemesi sır taramasından SONRA gelmeli (harita işinin yüklemesi sayılmaz) ve tarama tip dosyasını da kapsamalı.
  const tipTaban = m.slice(m.indexOf('\n  tip-taban:'), m.indexOf('\n  harita:'))
  const taramaSira = tipTaban.indexOf('dokum-sir-taramasi.cjs')
  const ilkYukleme = tipTaban.indexOf('upload-artifact')
  if (taramaSira < 0 || ilkYukleme < 0 || ilkYukleme < taramaSira) out.push('artefakt yükleme sır taramasından SONRA gelmeli')
  if (!/dokum-sir-taramasi\.cjs cikti\/public_schema\.sql cikti\/database\.types\.ts/.test(tipTaban)) out.push('sır taraması tip dosyasını da kapsamalı')
  if (/^\s{4}env:/m.test(tipTaban)) out.push('sırlar iş düzeyinde env ile verilmemeli (yalnız kullanan adımlarda)')
  // harita işi: sır ve iş düzeyi izin yok (ayrı kapı açmaz).
  const harita = m.slice(m.indexOf('\n  harita:'))
  if (/secrets\./.test(harita)) out.push('harita işi sır içermemeli')
  if (/^\s{4}permissions:/m.test(harita)) out.push('harita işi iş düzeyi permissions içermemeli')
  if (/^\s+schedule:|^\s+- cron:/m.test(m)) out.push('zamanlayıcı yok (karar 53: yeni zamanlı iş Recep onayı ister)')
  if (!/if: github\.event_name == 'workflow_dispatch' && inputs\.ne != 'tip-taban'/.test(harita)) out.push('harita işi yalnız elle tetiklenmeli')
  for (const [ad, esik] of [['T', 50], ['P', 40], ['I', 100], ['R', 80], ['L', 100]] as const) {
    const re = new RegExp(`\\[ "\\$${ad}" -ge (\\d+)\\s*\\]`)
    const bul = re.exec(m)
    if (!bul || Number(bul[1]) < esik) out.push(`döküm doluluk eşiği ${ad} < ${esik} (kapı gevşemez)`)
  }
  if (!/\$\{#DB_URL\}/.test(m) || /echo[^\n]*\$DB_URL|echo[^\n]*\$SUPABASE_ACCESS_TOKEN/.test(m)) out.push('sır değeri basılıyor ya da varlık uzunlukla ölçülmüyor')
  // Artefakt içeriği: yalnız depoda zaten duran türden dosyalar (bağlantı bilgisi, sayı dosyası, veri satırı girmez).
  const IZINLI_YUKLEME = new Set(['cikti/database.types.ts', 'cikti/public_schema.sql', 'scripts/ci/test-haritasi.json'])
  for (const blok of m.matchAll(/upload-artifact@[0-9a-f]{40}[^\n]*\n\s+with:\n([\s\S]*?)if-no-files-found/g)) {
    const yol = /path: \|?\s*\n?([\s\S]*?)retention-days|path: (\S+)/.exec(blok[1])
    const satirlar = (yol?.[1] ?? yol?.[2] ?? '')
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean)
    if (satirlar.length === 0) out.push('artefakt: yükleme yolu okunamadı')
    for (const y of satirlar) if (!IZINLI_YUKLEME.has(y)) out.push(`artefakt: izinsiz içerik yükleniyor: ${y}`)
  }
  if (/canli-sayilar|master-sha|DB_URL[^\n]*>>|\.env/.test(m.split('upload-artifact').slice(1).join('upload-artifact'))) out.push('artefakt: bağlantı/sayı dosyası yükleme bölümünde geçmemeli')
  if (!/github\.event_name == 'workflow_dispatch' && github\.ref == 'refs\/heads\/master' && inputs\.ne != 'harita'/.test(m)) out.push('tetik: tip-taban elle tetiği yalnız master dalında')
  if (!/UYARI_ESIGI: '100'/.test(m)) out.push('harita uyarı eşiği 100 olmalı')
  if (!/test-haritasi-uret\.cjs --kontrol --esik 190/.test(m)) out.push('harita: tazelemeden sonra kapı kontrolü (190) yok')
  return out
}

describe('INV-HAZIRLIK-URET-1 · hazirlik-uret.yml', () => {
  it('gerçek iş akışı tüm kuralları sağlar', () => {
    expect(ihlaller(kaynak())).toEqual([])
  })

  const SABOTAJ: ReadonlyArray<{ ad: string; eski: string | RegExp; yeni: string; beklenen: RegExp }> = [
    { ad: 'izin genişler', eski: 'permissions:\n  contents: read\n', yeni: 'permissions:\n  contents: write\n', beklenen: /izin/ },
    { ad: 'PR tetiği eklenir', eski: '  workflow_dispatch:\n', yeni: '  pull_request:\n  workflow_dispatch:\n', beklenen: /tetik: PR/ },
    { ad: 'zamanlayıcı eklenir', eski: '  workflow_dispatch:\n', yeni: "  schedule:\n    - cron: '50 6 * * 1'\n  workflow_dispatch:\n", beklenen: /zamanlayıcı yok/ },
    { ad: 'yükleme taramadan önce gelir', eski: '      - name: SIR TARAMASI', yeni: '      - uses: actions/upload-artifact@cf430e030ddbb5b0abf93d22962f4752f3646cd9\n        with:\n          path: cikti/public_schema.sql\n          if-no-files-found: error\n      - name: SIR TARAMASI', beklenen: /SONRA gelmeli/ },
    { ad: 'tarama tip dosyasını bırakır', eski: 'cikti/public_schema.sql cikti/database.types.ts canli-sayilar.txt', yeni: 'cikti/public_schema.sql canli-sayilar.txt', beklenen: /tip dosyasını da/ },
    { ad: 'harita işine sır girer', eski: "      UYARI_ESIGI: '100'\n    steps:", yeni: "      UYARI_ESIGI: '100'\n      X: ${{ secrets.SUPABASE_DB_URL }}\n    steps:", beklenen: /harita işi sır/ },
    { ad: 'harita işine izin girer', eski: '    timeout-minutes: 40\n', yeni: '    timeout-minutes: 40\n    permissions:\n      contents: read\n', beklenen: /harita işi iş düzeyi/ },
    { ad: 'sırlar iş düzeyine taşınır', eski: '    # Sırlar iş düzeyinde DEĞİL', yeni: '    env:\n      A: b\n    # Sırlar iş düzeyinde DEĞİL', beklenen: /iş düzeyinde env/ },
    { ad: 'workflow_run koşulu dalı bırakır', eski: "github.event.workflow_run.head_branch == 'master'", yeni: "github.event.workflow_run.head_branch != ''", beklenen: /yalnız başarılı master/ },
    { ad: 'dal itme eklenir', eski: 'supabase db dump', yeni: 'git push origin HEAD\n          supabase db dump', beklenen: /teslim/ },
    { ad: 'sır taraması silinir', eski: 'node scripts/security/dokum-sir-taramasi.cjs cikti/public_schema.sql', yeni: 'echo yok', beklenen: /sır taraması/ },
    { ad: 'döküm eşiği gevşer', eski: '[ "$T" -ge 50  ]', yeni: '[ "$T" -ge 5  ]', beklenen: /eşiği T/ },
    { ad: 'aksiyon sabitlenmez', eski: /actions\/checkout@[0-9a-f]{40}/, yeni: 'actions/checkout@v4', beklenen: /sabit commit/ },
    { ad: 'harita uyarı eşiği değişir', eski: "UYARI_ESIGI: '100'", yeni: "UYARI_ESIGI: '300'", beklenen: /harita uyarı/ },
    { ad: 'artefakta sayı dosyası girer', eski: '            cikti/public_schema.sql\n          retention-days: 7', yeni: '            cikti/public_schema.sql\n            canli-sayilar.txt\n          retention-days: 7', beklenen: /izinsiz içerik/ },
    { ad: 'artefakta bağlantı dosyası girer', eski: '            cikti/public_schema.sql\n          retention-days: 7', yeni: '            cikti/public_schema.sql\n            .env\n          retention-days: 7', beklenen: /izinsiz içerik/ },
    { ad: 'elle tetik her daldan', eski: " && github.ref == 'refs/heads/master'", yeni: '', beklenen: /elle tetiği yalnız master/ },
    { ad: 'hata sessizleşir', eski: 'timeout-minutes: 15\n', yeni: 'timeout-minutes: 15\n    continue-on-error: true\n', beklenen: /continue-on-error/ },
  ]
  for (const s of SABOTAJ) {
    it(`sabotaj: ${s.ad} → kural düşer`, () => {
      const g = kaynak()
      const bozuk = g.replace(s.eski, s.yeni)
      expect(bozuk).not.toBe(g)
      expect(ihlaller(bozuk).join('\n')).toMatch(s.beklenen)
    })
  }
})

const req = createRequire(import.meta.url)
const al = req(path.join(KOK, 'scripts/ci/hazirlik-al.cjs')) as {
  dogrula: (k: string, harita: boolean) => string[]
  yerlestir: (k: string, kok: string, o: { harita: boolean; tarih: string }) => string[]
  argumanlar: (a: string[]) => { harita: boolean; kuru: boolean; calisma: string | null }
  guvenilirKosu: (r: object | null) => string[]
}

function gecici(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'hazirlik-test-'))
}

function gecerliTipTaban(k: string): void {
  fs.writeFileSync(path.join(k, 'database.types.ts'), `export type Database = {}\n${'// x\n'.repeat(1100)}`)
  const dokum = `${'create table t;\n'.repeat(60)}${'create policy p;\n'.repeat(110)}${'x references y\n'.repeat(90)}`
  fs.writeFileSync(path.join(k, 'public_schema.sql'), dokum)
}

const SHA = 'a'.repeat(40)
const iyiKosu = () => ({
  path: '.github/workflows/hazirlik-uret.yml',
  event: 'workflow_run',
  head_branch: 'master',
  conclusion: 'success',
  head_sha: SHA,
  head_repository: { full_name: 'peckop/venthub-hvac-esite' },
  repository: { full_name: 'peckop/venthub-hvac-esite' },
})

describe('INV-HAZIRLIK-URET-1 · artefakt kaynak doğrulaması (fail-closed)', () => {
  it('beklenen koşu güvenilir', () => {
    expect(al.guvenilirKosu(iyiKosu())).toEqual([])
  })
  const BOZUK: ReadonlyArray<[string, (r: ReturnType<typeof iyiKosu>) => object, RegExp]> = [
    ['başka iş akışı', (r) => ({ ...r, path: '.github/workflows/ci.yml' }), /iş akışı/],
    ['zamanlı olay (zamanlayıcı yok)', (r) => ({ ...r, event: 'schedule' }), /olay/],
    ['pull_request olayı', (r) => ({ ...r, event: 'pull_request' }), /olay/],
    ['master dışı dal', (r) => ({ ...r, head_branch: 'evil' }), /dal master/],
    ['kırmızı koşu', (r) => ({ ...r, conclusion: 'failure' }), /sonuç/],
    ['fork deposu', (r) => ({ ...r, head_repository: { full_name: 'x/venthub-hvac-esite' } }), /fork/],
    ['bozuk SHA', (r) => ({ ...r, head_sha: 'abc' }), /SHA/],
  ]
  for (const [ad, bozucu, beklenen] of BOZUK) {
    it(`reddeder: ${ad}`, () => {
      expect(al.guvenilirKosu(bozucu(iyiKosu())).join('\n')).toMatch(beklenen)
    })
  }
  it('okunamayan kayıt reddedilir', () => {
    expect(al.guvenilirKosu(null).length).toBeGreaterThan(0)
  })
})

describe('INV-HAZIRLIK-URET-1 · hazirlik-al.cjs', () => {
  it('geçerli tip + taban artefaktı doğrulanır ve doğru yollara yazılır', () => {
    const k = gecici()
    const kok = gecici()
    gecerliTipTaban(k)
    expect(al.dogrula(k, false)).toEqual([])
    const yazilan = al.yerlestir(k, kok, { harita: false, tarih: '2026-12-26' })
    expect(yazilan).toEqual(['src/types/database.types.ts', 'supabase/baselines/2026-12-26_public_schema.sql'])
    for (const y of yazilan) expect(fs.existsSync(path.join(kok, y))).toBe(true)
  })

  it('aynı tarihli şema tabanının üzerine yazmaz ve tip dosyasına da dokunmaz', () => {
    const k = gecici()
    const kok = gecici()
    gecerliTipTaban(k)
    fs.mkdirSync(path.join(kok, 'supabase/baselines'), { recursive: true })
    fs.writeFileSync(path.join(kok, 'supabase/baselines/2026-12-26_public_schema.sql'), 'eski')
    expect(() => al.yerlestir(k, kok, { harita: false, tarih: '2026-12-26' })).toThrow(/üzerine yazılmaz/)
    expect(fs.readFileSync(path.join(kok, 'supabase/baselines/2026-12-26_public_schema.sql'), 'utf8')).toBe('eski')
    expect(fs.existsSync(path.join(kok, 'src/types/database.types.ts'))).toBe(false)
  })

  it('boş ya da bozuk artefakt reddedilir (fail-closed)', () => {
    const k = gecici()
    fs.writeFileSync(path.join(k, 'database.types.ts'), '')
    fs.writeFileSync(path.join(k, 'public_schema.sql'), '')
    const sorun = al.dogrula(k, false).join('\n')
    expect(sorun).toMatch(/Database tipi/)
    expect(sorun).toMatch(/CREATE TABLE/)
  })

  it('eksik dosya reddedilir', () => {
    expect(al.dogrula(gecici(), false).join('\n')).toMatch(/database\.types\.ts yok/)
    expect(al.dogrula(gecici(), true).join('\n')).toMatch(/test-haritasi\.json yok/)
  })

  it('harita artefaktı JSON olmalı ve harita yoluna yazılır', () => {
    const k = gecici()
    const kok = gecici()
    fs.writeFileSync(path.join(k, 'test-haritasi.json'), 'bozuk{')
    expect(al.dogrula(k, true).join('\n')).toMatch(/JSON/)
    fs.writeFileSync(path.join(k, 'test-haritasi.json'), '{"surum":1}')
    expect(al.dogrula(k, true)).toEqual([])
    expect(al.yerlestir(k, kok, { harita: true, tarih: '2026-12-26' })).toEqual(['scripts/ci/test-haritasi.json'])
  })

  it('bilinmeyen seçenek ve sayısal olmayan koşu kimliği reddedilir', () => {
    expect(() => al.argumanlar(['--sil'])).toThrow(/bilinmeyen/)
    expect(() => al.argumanlar(['--calisma', 'abc'])).toThrow(/sayısal/)
    expect(al.argumanlar(['--harita', '--kuru', '--calisma', '42'])).toEqual({ harita: true, kuru: true, calisma: '42' })
  })
})
