// @vitest-environment node
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { afterAll, describe, expect, it } from 'vitest'

/**
 * INV-MIGRATION-DAMGA-ACIK-PR-1 (ALT-436): açık PR'lar arası migration damga çakışması kapısı.
 *
 * Kapı `.github/workflows/migration-linter.yml` içindeki "Acik PR lar arasi damga cakismasi" adımıdır (yeni betik yok). Bu test adımın `run:` gövdesini
 * AYIKLAR ve bash ile, sahte bir `gh` komutuyla koşar: çakışma KIRMIZI, çakışmasız ve kendi PR'ı YEŞİL, API okunamazsa "OLCULEMEDI" ilanı + geçiş.
 * Sabotaj kolları: kendi PR'ını dışlayan süzgeç (grep -vx) kaldırılırsa kendi damgası çakışma sayılır; karşılaştırma bozulursa çakışma kaçar.
 */

const KOK = path.resolve(__dirname, '../../..')
const YAML = fs.readFileSync(path.join(KOK, '.github/workflows/migration-linter.yml'), 'utf8').replace(/\r\n/g, '\n')
const ADIM_BASI = YAML.indexOf('      - name: Acik PR lar arasi damga cakismasi')

function adimGovdesi(yaml: string): string {
  const bas = yaml.indexOf('        run: |\n', yaml.indexOf('      - name: Acik PR lar arasi damga cakismasi'))
  const son = yaml.indexOf('\n      - name:', bas)
  return yaml
    .slice(bas + '        run: |\n'.length, son < 0 ? undefined : son)
    .split('\n')
    .map((s) => s.replace(/^ {10}/, ''))
    .join('\n')
}

const gecici: string[] = []
afterAll(() => {
  for (const d of gecici) fs.rmSync(d, { recursive: true, force: true })
})

interface Senaryo {
  benimDosya: string
  /** PR numarası → dosya listesi (status removed olmayanlar) */
  acik: Record<string, string[]>
  prNo: string
  listeHata?: boolean
  govde?: string
}

function kos(s: Senaryo): { kod: number | null; cikti: string; ozet: string } {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'damga-'))
  gecici.push(dir)
  fs.mkdirSync(path.join(dir, 'bin'))
  const veri = path.join(dir, 'veri.json')
  fs.writeFileSync(veri, JSON.stringify({ acik: s.acik, listeHata: !!s.listeHata }))
  // Sahte gh: yalnız iki uç (liste, dosyalar). Tüm gövde --jq ile gelen süzgeci TAKLİT eder (düz metin çıktı).
  fs.writeFileSync(
    path.join(dir, 'bin', 'gh'),
    `#!/usr/bin/env node
const fs = require('fs')
const v = JSON.parse(fs.readFileSync(${JSON.stringify(veri)}, 'utf8'))
const yol = process.argv[3] || ''
if (yol.includes('/pulls?state=open')) {
  if (v.listeHata) { console.error('boom'); process.exit(1) }
  console.log(Object.keys(v.acik).join('\\n'))
} else {
  const m = yol.match(/pulls\\/(\\d+)\\/files/)
  console.log((v.acik[m[1]] || []).join('\\n'))
}
`,
    { mode: 0o755 },
  )
  fs.writeFileSync(path.join(dir, 'degisen.txt'), s.benimDosya + '\n')
  const ozet = path.join(dir, 'ozet.md')
  fs.writeFileSync(ozet, '')
  fs.writeFileSync(path.join(dir, 'adim.sh'), s.govde ?? adimGovdesi(YAML))
  const r = spawnSync('bash', ['adim.sh'], {
    cwd: dir,
    encoding: 'utf8',
    env: { ...process.env, PATH: `${path.join(dir, 'bin')}${path.delimiter}${process.env.PATH}`, GH_TOKEN: 'x', DEPO: 'o/r', PR_NO: s.prNo, GITHUB_STEP_SUMMARY: ozet },
  })
  return { kod: r.status, cikti: `${r.stdout}${r.stderr}`, ozet: fs.readFileSync(ozet, 'utf8') }
}

const M = 'supabase/migrations/20261224230000_a.sql'
const M_BASKA_AD = 'supabase/migrations/20261224230000_baska_ad.sql'
const M_FARKLI = 'supabase/migrations/20261224233000_b.sql'

describe('INV-MIGRATION-DAMGA-ACIK-PR-1 · açık PR lar arası damga çakışması', () => {
  it('adım iş akışında var; izin yalnız okuma (contents + pull-requests)', () => {
    expect(ADIM_BASI).toBeGreaterThan(0)
    expect(YAML).toMatch(/permissions:\n {2}contents: read\n {2}pull-requests: read/)
    expect(YAML).not.toMatch(/pull-requests: write/)
  })

  it('güvenlik: yalnız aynı depodan açılmış PR lar kapıyı kırar (fork PR ı kilitleyemez); squawk bu adımın sonucundan bağımsız koşar', () => {
    expect(YAML).toMatch(/select\(\.head\.repo\.full_name == \\"\$DEPO\\"\)/)
    expect(YAML).toMatch(/- name: squawk tara \(degisen dosyalar\)\n {8}if: \$\{\{ !cancelled\(\) && steps\.degisen\.outputs\.sayi != '0' \}\}/)
  })

  it('KIRMIZI: başka açık PR aynı damgayı (farklı dosya adıyla) ekliyor', () => {
    const r = kos({ benimDosya: M, prNo: '10', acik: { '10': [M], '11': [M_BASKA_AD] } })
    expect(r.kod, r.cikti).toBe(1)
    expect(r.cikti).toContain('PR #11 ayni damgayi tasiyor: 20261224230000')
    expect(r.ozet).toContain('KIRMIZI')
  })

  it('YEŞİL: başka açık PR farklı damga taşıyor', () => {
    const r = kos({ benimDosya: M, prNo: '10', acik: { '10': [M], '11': [M_FARKLI] } })
    expect(r.kod, r.cikti).toBe(0)
    expect(r.ozet).toContain('cakisma yok')
  })

  it('YEŞİL: kendi PR i listede olsa da kendi damgası çakışma sayılmaz', () => {
    const r = kos({ benimDosya: M, prNo: '10', acik: { '10': [M] } })
    expect(r.kod, r.cikti).toBe(0)
  })

  it('OLÇÜLEMEDİ: açık PR listesi okunamazsa sessiz yeşil değil, ilan edilir ve geçilir', () => {
    const r = kos({ benimDosya: M, prNo: '10', acik: { '11': [M_BASKA_AD] }, listeHata: true })
    expect(r.kod, r.cikti).toBe(0)
    expect(r.cikti).toContain('OLCULEMEDI')
    expect(r.ozet).toContain('OLCULEMEDI')
  })

  it('SABOTAJ 1: kendi PR ini dışlayan süzgeç kalkarsa kendi damgası çakışma sayılır (test boş geçmiyor)', () => {
    const mutant = adimGovdesi(YAML).replace('grep -vx "$PR_NO" acik-prler.txt', 'cat acik-prler.txt')
    expect(mutant).not.toBe(adimGovdesi(YAML))
    const r = kos({ benimDosya: M, prNo: '10', acik: { '10': [M] }, govde: mutant })
    expect(r.kod, r.cikti).toBe(1)
  })

  it('SABOTAJ 2: karşılaştırma bozulursa (awk eşitliği) gerçek çakışma kaçar ve test bunu yakalar', () => {
    const mutant = adimGovdesi(YAML).replace('$1==d', '$1=="x"')
    expect(mutant).not.toBe(adimGovdesi(YAML))
    const r = kos({ benimDosya: M, prNo: '10', acik: { '10': [M], '11': [M_BASKA_AD] }, govde: mutant })
    expect(r.kod).toBe(0) // mutant çakışmayı kaçırdı; gerçek adım yukarıdaki testte KIRMIZI veriyor
  })

  it('migration dosyası dışı PR: damga taranacak şey yok, API çağrılmadan geçer', () => {
    const r = kos({ benimDosya: 'docs/x.md', prNo: '10', acik: { '11': [M] } })
    expect(r.kod, r.cikti).toBe(0)
  })
})
