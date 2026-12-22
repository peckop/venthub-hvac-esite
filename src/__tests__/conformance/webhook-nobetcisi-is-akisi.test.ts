/**
 * INV-WEBHOOK-NOBETCI-SIK-1 (ALT-353 / ALT-349) — webhook yanıt nöbetçisinin zamanlı iş akışı pg_net saklama süresinden
 * (6 saat) SIK koşar ve hafiftir.
 *
 * Neden bekçi: ALT-344 (#3163) sonrası db-advisor.yml günde bir koşuyor; net._http_response yalnız ~6 saat saklar. Bu iş akışı o
 * körlüğü kapatır. Biri cron'u seyreltirse (ör. günde bire düşürürse), PR tetiği eklerse, izin ya da sır yüzeyini genişletirse
 * ya da işi ağırlaştırırsa (pnpm install, ek canlı kontrol) bu test kırmızı olur. Sabotaj kolları aşağıda: her kol kırmızıya çevirmeli.
 * Cetvel: docs/standards/ci-runner-install-standard.md §2.10.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

const KOK = process.cwd()
const YOL = '.github/workflows/webhook-nobetcisi.yml'
const TTL_SAAT = 6
const MAKS_GUNLUK_KOSU = 12
const MAKS_STATEMENT_TIMEOUT_MS = 15000

/** Saf denetim: iş akışı metninden ihlal listesi çıkarır (boş = temiz). */
export function ihlaller(ham: string): string[] {
  const out: string[] = []
  // Yorum satırları (gerekçe metni) denetime girmez: yalnız çalışan YAML sayılır.
  const yaml = ham
    .split('\n')
    .filter((l) => !/^\s*#/.test(l))
    .join('\n')
  const on = /^on:\n((?:[ \t]+.*\n?|\n)+)/m.exec(yaml)?.[1] ?? ''
  if (!/^\s+workflow_dispatch:/m.test(on)) out.push('workflow_dispatch yok')
  // Girinti ve tırnak biçiminden bağımsız: `on:` bloğunun EN SIĞ girintisindeki anahtarlar tetiktir ("pull_request": ya da 4 boşluk dahil).
  const anahtarlar = [...on.matchAll(/^([ \t]+)["']?([a-z_]+)["']?:/gm)].map((m) => ({ girinti: m[1].length, ad: m[2] }))
  const enSig = Math.min(...anahtarlar.map((a) => a.girinti))
  const tetikler = anahtarlar.filter((a) => a.girinti === enSig).map((a) => a.ad)
  const izinli = new Set(['schedule', 'workflow_dispatch'])
  const fazla = tetikler.filter((t) => !izinli.has(t))
  if (fazla.length) out.push(`izin listesi dışı tetik: ${fazla.join(',')} (yalnız schedule ve workflow_dispatch)`)
  const cronlar = [...on.matchAll(/-\s*cron:\s*'([^']+)'/g)].map((m) => m[1])
  if (cronlar.length !== 1) out.push(`tam bir cron satırı beklenir (bulunan ${cronlar.length})`)
  else {
    const [dk, saatler, gun, ay, haftaGunu] = cronlar[0].trim().split(/\s+/)
    const liste = saatler.split(',').map(Number)
    if (!/^\d+$/.test(dk) || gun !== '*' || ay !== '*' || haftaGunu !== '*' || liste.some((s) => !Number.isInteger(s) || s < 0 || s > 23)) {
      out.push(`cron biçimi tanınmadı: ${cronlar[0]}`)
    } else {
      const sirali = [...new Set(liste)].sort((a, b) => a - b)
      let enUzun = 0
      sirali.forEach((s, i) => {
        const sonraki = i === sirali.length - 1 ? sirali[0] + 24 : sirali[i + 1]
        enUzun = Math.max(enUzun, sonraki - s)
      })
      if (sirali.length > MAKS_GUNLUK_KOSU) out.push(`günde ${sirali.length} koşu: yük kararı en çok ${MAKS_GUNLUK_KOSU} (proje sahibi kararı, 22 Aralık, ALT-353)`)
      if (sirali.length < 2 || enUzun >= TTL_SAAT) out.push(`en uzun boşluk ${enUzun} saat: pg_net.ttl (${TTL_SAAT} saat) altında olmalı`)
      if (dk === '0') out.push('dakika 0 yasak (saat başı kuyruğu)')
    }
  }
  if (!/^permissions:\n\s+contents: read\n(?![ \t]+\S)/m.test(yaml)) out.push('permissions yalnız `contents: read` olmalı')
  if (/:\s*write\b/.test(yaml)) out.push('yazma izni var')
  if (/self-hosted/.test(yaml)) out.push('self-hosted runner')
  if (/secrets\s*\[|toJSON\s*\(\s*secrets|secrets\s*\}\}|inherit/.test(yaml)) out.push('secrets[..] / toJSON(secrets) / inherit yasak (yalnız secrets.SUPABASE_DB_URL)')
  // Fail-open yolları (olcememek gecmek degildir): `|| true`/`|| :`/`|| exit 0`, `; true`/`; exit 0`, `set +e`, continue-on-error,
  // `if:` (adımın ilk anahtarı `- if:` dahil). Denetçi ölçümü (#3187 O2): önceki desen bunların dokuzuna kördü.
  if (/\|\|\s*(true\b|:|exit\s+0\b)|;\s*(true\b|exit\s+0\b)|set\s+\+e|continue-on-error|^\s*(?:-\s+)?if:/m.test(yaml)) {
    out.push('fail-open: `|| true`/`|| :`/`|| exit 0`, `; true`, `set +e`, continue-on-error ya da `if:` (olcememek gecmek degildir)')
  }
  // Olumlu doğrulama: koruyucu satırlar BULUNMALI (silinmesi de kırmızıdır).
  if (!/^\s+runs-on: ubuntu-latest\s*$/m.test(yaml)) out.push('runs-on sabit `ubuntu-latest` olmalı')
  const adimlar = yaml.split(/^\s+- name:/m)
  const nobetciAdimi = adimlar.find((a) => a.includes('node scripts/db/checks/webhook-yanit-nobetcisi.mjs')) ?? ''
  if (!/^\s+timeout-minutes:\s*\d+\s*$/m.test(nobetciAdimi)) out.push('nöbetçi adımında timeout-minutes yok')
  if (!/^\s+set -Eeuo pipefail\s*$/m.test(nobetciAdimi)) out.push('nöbetçi adımında `set -Eeuo pipefail` yok')
  const sonSatir = yaml.split('\n').map((l) => l.trim()).filter(Boolean).at(-1)
  if (sonSatir !== 'node scripts/db/checks/webhook-yanit-nobetcisi.mjs') out.push('run bloğu nöbetçi betik komutuyla bitmiyor')
  if (/\bnpm\s+(i|install|add)\b|\byarn\b/.test(yaml)) out.push('kilitsiz kurulum (npm install/yarn) yasak; yalnız kur.sh pg-surucu')
  const secrets = [...yaml.matchAll(/secrets\.([A-Z0-9_]+)/g)].map((m) => m[1])
  if (secrets.some((s) => s !== 'SUPABASE_DB_URL') || secrets.length !== 1) out.push(`yalnız SUPABASE_DB_URL sırrı (bulunan: ${secrets.join(',') || 'yok'})`)
  const uses = yaml.split('\n').filter((s) => /^\s*-?\s*uses:/.test(s))
  if (uses.length < 2 || uses.some((s) => !/@[0-9a-f]{40}\s+#\s*v\d+(\.\d+){0,2}\s*$/.test(s))) out.push('aksiyonlar 40 haneli commit SHA ile sabit değil')
  if (/\bpnpm\s+(install|i)\b|pnpm\/action-setup/.test(yaml)) out.push('pnpm install yok olmalı (hafif iş)')
  if (!/bash \.github\/ci-bagimliliklari\/kur\.sh pg-surucu/.test(yaml)) out.push('kilitli pg sürücü kurulumu yok')
  const saat = Number(/timeout-minutes:\s*(\d+)\s*\n\s+steps:/.exec(yaml)?.[1])
  if (!Number.isFinite(saat) || saat > 10) out.push(`iş zaman sınırı ≤ 10 dk olmalı (bulunan ${saat})`)
  const st = Number(/PGOPTIONS: -c statement_timeout=(\d+)\b/.exec(yaml)?.[1])
  if (!Number.isFinite(st) || st > MAKS_STATEMENT_TIMEOUT_MS) out.push(`PGOPTIONS statement_timeout yok ya da > ${MAKS_STATEMENT_TIMEOUT_MS} ms (bulunan ${st})`)
  if (!/node scripts\/db\/checks\/webhook-yanit-nobetcisi\.mjs/.test(yaml)) out.push('nöbetçi betiği çağrılmıyor')
  const canliKontrol = ['advisor.mjs', 'catalog-integrity', 'rls-role-coverage', 'anon-yazma', 'storage-yazma', 'maliyet-kolon', 'playwright']
  for (const k of canliKontrol) if (yaml.includes(k) && new RegExp(`node .*${k}`).test(yaml)) out.push(`ek canlı DB kontrolü (${k}): bu iş tek sorgudur`)
  if (!/group: webhook-nobetcisi\n\s+cancel-in-progress: false/.test(yaml)) out.push('concurrency grubu/iptalsiz değil')
  return out
}

const gercek = readFileSync(join(KOK, YOL), 'utf8').replace(/\r\n/g, '\n')

describe('INV-WEBHOOK-NOBETCI-SIK-1 · webhook nöbetçisi zamanlı iş akışı', () => {
  it('gerçek dosya temiz', () => {
    expect(ihlaller(gercek)).toEqual([])
  })

  const SABOTAJLAR: Array<[string, (s: string) => string, string]> = [
    ['cron günde bire seyrelir', (s) => s.replace("'17 1,3,5,7,9,11,13,15,17,19,21,23 * * *'", "'17 4 * * *'"), 'en uzun boşluk'],
    ['cron boşluğu 6 saate çıkar', (s) => s.replace("'17 1,3,5,7,9,11,13,15,17,19,21,23 * * *'", "'17 0,6,12,18 * * *'"), 'en uzun boşluk 6'],
    ['cron dakika 0 olur', (s) => s.replace("'17 1,3,5,7,9,11,13,15,17,19,21,23 * * *'", "'0 1,3,5,7,9,11,13,15,17,19,21,23 * * *'"), 'dakika 0'],
    ['schedule kalkar', (s) => s.replace(/  schedule:\n(?: {4}#.*\n)*    - cron: '[^']+'\n/, ''), 'tam bir cron'],
    ['pull_request tetiği eklenir', (s) => s.replace('  workflow_dispatch:\n', '  workflow_dispatch:\n  pull_request:\n'), 'pull_request'],
    ['workflow_dispatch kalkar', (s) => s.replace('  workflow_dispatch:\n', ''), 'workflow_dispatch yok'],
    ['yazma izni eklenir', (s) => s.replace('  contents: read\n', '  contents: read\n  issues: write\n'), 'yazma izni'],
    ['ikinci sır eklenir', (s) => s.replace('PGOPTIONS:', 'BASKA: ${{ secrets.BASKA_SIR }}\n          PGOPTIONS:'), 'yalnız SUPABASE_DB_URL'],
    ['aksiyon etikete düşer', (s) => s.replace(/actions\/checkout@[0-9a-f]{40} # v7\.0\.1/, 'actions/checkout@v4'), 'SHA ile sabit'],
    ['pnpm install eklenir', (s) => s.replace('      - name: Webhook yanit', '      - run: pnpm install\n      - name: Webhook yanit'), 'pnpm install'],
    ['zaman sınırı 30 dk olur', (s) => s.replace('timeout-minutes: 8', 'timeout-minutes: 30'), 'zaman sınırı'],
    ['statement_timeout kalkar', (s) => s.replace(/ {10}PGOPTIONS:.*\n/, ''), 'statement_timeout'],
    ['nöbetçi yerine başka betik', (s) => s.replace('webhook-yanit-nobetcisi.mjs', 'baska.mjs'), 'nöbetçi betiği'],
    ['ek canlı kontrol eklenir', (s) => `${s}          node scripts/db/checks/catalog-integrity.mjs\n`, 'ek canlı DB'],
    ['issue_comment tetiği eklenir', (s) => s.replace('  workflow_dispatch:\n', '  workflow_dispatch:\n  issue_comment:\n'), 'izin listesi'],
    ['workflow_run tetiği eklenir', (s) => s.replace('  workflow_dispatch:\n', '  workflow_dispatch:\n  workflow_run:\n'), 'izin listesi'],
    ['secrets[] biçimi', (s) => s.replace('${{ secrets.SUPABASE_DB_URL }}', "${{ secrets['SUPABASE_DB_URL'] }}"), 'secrets['],
    ['fail-open: || true', (s) => s.replace('node scripts/db/checks/webhook-yanit-nobetcisi.mjs', 'node scripts/db/checks/webhook-yanit-nobetcisi.mjs || true'), 'fail-open'],
    ['fail-open: continue-on-error', (s) => s.replace('        timeout-minutes: 3\n', '        timeout-minutes: 3\n        continue-on-error: true\n'), 'fail-open'],
    ['fail-open: if false', (s) => s.replace('        timeout-minutes: 3\n', '        timeout-minutes: 3\n        if: false\n'), 'fail-open'],
    ['fail-open: adımın ilk anahtarı `- if: false`', (s) => s.replace('      - name: Webhook yanit', '      - if: false\n        name: Webhook yanit'), 'fail-open'],
    ['fail-open: || exit 0', (s) => s.replace('mjs\n', 'mjs || exit 0\n'), 'fail-open'],
    ['fail-open: || :', (s) => s.replace('mjs\n', 'mjs || :\n'), 'fail-open'],
    ['fail-open: ; true', (s) => s.replace('mjs\n', 'mjs; true\n'), 'fail-open'],
    ['fail-open: set +e', (s) => s.replace('set -Eeuo pipefail\n', 'set +e\n'), 'fail-open'],
    ['set -Eeuo pipefail silinir', (s) => s.replace(/ {10}set -Eeuo pipefail\n/, ''), 'pipefail'],
    ['nöbetçi adımının timeout-minutes silinir', (s) => s.replace('        timeout-minutes: 3\n', ''), 'timeout-minutes'],
    ['tırnaklı "pull_request": tetiği', (s) => s.replace('  workflow_dispatch:\n', '  workflow_dispatch:\n  "pull_request":\n'), 'pull_request'],
    ['4 boşluk girintili on: bloğuna pull_request', (s) => s.replace(/^on:\n([\s\S]*?)\n\n(?=# Depo PUBLIC)/m, (_m, b: string) => `on:\n${b.split('\n').map((l) => (l ? `  ${l}` : l)).join('\n')}\n    pull_request:\n\n`), 'pull_request'],
    ['runs-on sabit değil', (s) => s.replace('runs-on: ubuntu-latest', 'runs-on: ${{ inputs.runner }}'), 'runs-on'],
    ['her saat koşar', (s) => s.replace("'17 1,3,5,7,9,11,13,15,17,19,21,23 * * *'", "'17 0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23 * * *'"), 'günde'],
    ['statement_timeout 99999', (s) => s.replace('statement_timeout=8000', 'statement_timeout=99999'), 'statement_timeout'],
    ['kilitsiz npm kurulum', (s) => s.replace('bash .github/ci-bagimliliklari/kur.sh pg-surucu', 'npm install pg'), 'kilitsiz'],
    ['concurrency iptalli olur', (s) => s.replace('cancel-in-progress: false', 'cancel-in-progress: true'), 'concurrency'],
  ]
  it.each(SABOTAJLAR)('sabotaj: %s → kırmızı', (_ad, boz, beklenen) => {
    const bozuk = boz(gercek)
    expect(bozuk, 'sabotaj metni değiştirmedi (desen eskidi)').not.toBe(gercek)
    const ih = ihlaller(bozuk)
    expect(ih.length, 'sabotaj hiçbir ihlal üretmedi').toBeGreaterThan(0)
    expect(ih.join(' | ')).toContain(beklenen)
  })
})
