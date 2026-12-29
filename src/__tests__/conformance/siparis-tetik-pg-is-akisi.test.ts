// @vitest-environment node
import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * INV-SIPARIS-MONOTON-PG-2 · `siparis-tetik-pg.yml` gerçek-Postgres testlerini GERÇEKTEN zorunlu kipte koşturuyor mu
 * (OPS-221; ALT-155 ile ikinci test dosyası `yetki-davranis-pg.test.ts`, ALT-276 ile üçüncüsü `erp1a-yetki-pg.test.ts`, ALT-301 ile dördüncüsü
 * `k19-stok-adedi-pg.test.ts`, ALT-307 ile beşincisi `erp1b-cari-proje-pg.test.ts`, ALT-313 P3 ile altıncısı `katalog-tazeleme-kuyrugu-pg.test.ts` de kapsama girdi).
 *
 * NİÇİN VAR: `siparis-monoton-tetik-pg.test.ts`, `yetki-davranis-pg.test.ts` ve `erp1a-yetki-pg.test.ts` adres yokken kendilerini ATLAR. İş akışı
 * sessizce bozulursa (zorunlu bayrak düşer, servis silinir, yol süzgecinden migration dizini çıkar, adımlardan biri
 * silinir ya da `continue-on-error` ile sessizleşir) normal paket yeşil kalır ve karne P1 kilit (c) ile Y4/Y5-b/K5
 * hiçbir yerde koşmaz. Bu kapı iş akışının bağlarını metinden ölçer; sabotaj kolu her bağ koparıldığında kapının
 * KIRMIZI verdiğini gösterir. Her test dosyası İÇİN ayrı ayrı: koşturulan komut ve pull_request/push yol süzgeci.
 */

const KOK = path.resolve(__dirname, '../../..')
const YOL = path.join(KOK, '.github/workflows/siparis-tetik-pg.yml')
const SIPARIS_TEST = 'src/__tests__/conformance/siparis-monoton-tetik-pg.test.ts'
const YETKI_TEST = 'src/__tests__/conformance/yetki-davranis-pg.test.ts'
const ERP1A_TEST = 'src/__tests__/conformance/erp1a-yetki-pg.test.ts'
const K19_TEST = 'src/__tests__/conformance/k19-stok-adedi-pg.test.ts'
const ERP1B_TEST = 'src/__tests__/conformance/erp1b-cari-proje-pg.test.ts'
const KATALOG_TEST = 'src/__tests__/conformance/katalog-tazeleme-kuyrugu-pg.test.ts'
const ROL_YAZMA_TEST = 'src/__tests__/conformance/rol-yazma-pg.test.ts'
const TESTLER = [SIPARIS_TEST, YETKI_TEST, ERP1A_TEST, K19_TEST, ERP1B_TEST, KATALOG_TEST, ROL_YAZMA_TEST]
/** Rol yazma testi (ALT-445) okuduğu dosyalar: gölge sınama betiği, geri alma dosyası, 2026-12-25 tabanı (migration `supabase/migrations/**` süzgecindedir). */
const ROL_YAZMA_BAGIMLILIKLARI = [
  'scripts/db/alt445-golge-sinama.sql',
  'scripts/db/geri-alma/20261225170000_rol_yazma_sertlestirme.geri-al.sql',
  'supabase/baselines/2026-12-25_public_schema.sql',
]
/** ERP-1a testinin okuduğu betik ve önsöz: değişince test yeniden koşmalı (yol süzgecinde olmak zorunda). */
const ERP1A_BAGIMLILIKLARI = ['scripts/db/checks/erp1a_yetki.sql', 'supabase/baselines/00_golge_onsoz.sql', 'supabase/baselines/2026-12-09_public_schema.sql']
/**
 * K19 (ALT-301) testinin okuduğu betik: önsöz ve taban ERP-1a ile ortak (yukarıdaki listede zaten denetlenir); M1 ve M2 migration dizinindedir
 * (`supabase/migrations/**` süzgeci, yukarıda denetlenir).
 */
const K19_BAGIMLILIKLARI = ['scripts/db/checks/k19_stok_adedi.sql']
/**
 * ERP-1b (ALT-307) testinin okuduğu dosyalar: gölge betiği ve iki geri alma dosyası (migration'lar `supabase/migrations/**` süzgecindedir; önsöz ve taban
 * ERP-1a listesinde denetlenir). Geri alma dosyası değişince test yeniden koşmalı: geri alma ölçülmeden kalırsa sessizce bozulur.
 */
const ERP1B_BAGIMLILIKLARI = [
  'scripts/db/checks/erp1b_cari_proje.sql',
  'scripts/db/geri-alma/20261215130000_erp1b_cari_proje_yer.geri-al.sql',
  'scripts/db/geri-alma/20261215130100_erp1b_anonimlestirme_govde.geri-al.sql',
  // ALT-311: üçüncü migration'ın geri alma dosyası (geri3) aynı testte ölçülür; değişince test yeniden koşmalı.
  'scripts/db/geri-alma/20261215150000_alt311_finans_denetim_gizle.geri-al.sql',
]

/**
 * Katalog tazeleme kuyruğu (ALT-313 P3) testinin okuduğu dosya: geri alma dosyası (migration `supabase/migrations/**` süzgecindedir; önsöz ve taban
 * ERP-1a listesinde denetlenir). Geri alma dosyası değişince test yeniden koşmalı: geri alma ölçülmeden kalırsa sessizce bozulur.
 */
const KATALOG_BAGIMLILIKLARI = ['scripts/db/geri-alma/20261216110000_katalog_tazeleme_kuyrugu.geri-al.sql']

const kacis = (s: string) => s.replace(/[.]/g, '\\.')

/** `on:` altındaki bir olayın (pull_request / push) `paths:` listesi. */
function yolListesi(yml: string, olay: 'pull_request' | 'push'): string {
  const baslik = olay === 'push' ? 'push:\\s*\\n\\s+branches:\\s*\\[[^\\]]*\\]\\s*\\n\\s+paths:' : 'pull_request:\\s*\\n\\s+paths:'
  return new RegExp(`${baslik}\\s*\\n((?:\\s+- .*\\n)+)`).exec(yml)?.[1] ?? ''
}

function ihlaller(yml: string): string[] {
  const out: string[] = []
  if (!/^\s+image:\s*postgres:\d+/m.test(yml)) out.push('postgres servisi yok')
  if (!/VENTHUB_TEST_PG_ZORUNLU:\s*'1'/.test(yml)) out.push("VENTHUB_TEST_PG_ZORUNLU: '1' yok")
  if (!/VENTHUB_TEST_PG_URL:\s*postgres:\/\/\S+/.test(yml)) out.push('VENTHUB_TEST_PG_URL yok')
  const pr = yolListesi(yml, 'pull_request')
  const push = yolListesi(yml, 'push')
  if (!pr.includes("'supabase/migrations/**'")) out.push('pull_request yol suzgecinde migration dizini yok')
  if (!push.includes("'supabase/migrations/**'")) out.push('push yol suzgecinde migration dizini yok')
  for (const t of TESTLER) {
    if (!new RegExp(`vitest run ${kacis(t)}(?:\\s|$)`).test(yml)) out.push(`test dosyasi kosturulmuyor: ${t}`)
    if (!pr.includes(`'${t}'`)) out.push(`pull_request yol suzgecinde test dosyasi yok: ${t}`)
    if (!push.includes(`'${t}'`)) out.push(`push yol suzgecinde test dosyasi yok: ${t}`)
  }
  for (const b of ERP1A_BAGIMLILIKLARI) {
    if (!pr.includes(`'${b}'`)) out.push(`pull_request yol suzgecinde ERP-1a bagimliligi yok: ${b}`)
    if (!push.includes(`'${b}'`)) out.push(`push yol suzgecinde ERP-1a bagimliligi yok: ${b}`)
  }
  for (const b of K19_BAGIMLILIKLARI) {
    if (!pr.includes(`'${b}'`)) out.push(`pull_request yol suzgecinde K19 bagimliligi yok: ${b}`)
    if (!push.includes(`'${b}'`)) out.push(`push yol suzgecinde K19 bagimliligi yok: ${b}`)
  }
  for (const b of ERP1B_BAGIMLILIKLARI) {
    if (!pr.includes(`'${b}'`)) out.push(`pull_request yol suzgecinde ERP-1b bagimliligi yok: ${b}`)
    if (!push.includes(`'${b}'`)) out.push(`push yol suzgecinde ERP-1b bagimliligi yok: ${b}`)
  }
  for (const b of KATALOG_BAGIMLILIKLARI) {
    if (!pr.includes(`'${b}'`)) out.push(`pull_request yol suzgecinde katalog tazeleme bagimliligi yok: ${b}`)
    if (!push.includes(`'${b}'`)) out.push(`push yol suzgecinde katalog tazeleme bagimliligi yok: ${b}`)
  }
  for (const b of ROL_YAZMA_BAGIMLILIKLARI) {
    if (!pr.includes(`'${b}'`)) out.push(`pull_request yol suzgecinde rol yazma bagimliligi yok: ${b}`)
    if (!push.includes(`'${b}'`)) out.push(`push yol suzgecinde rol yazma bagimliligi yok: ${b}`)
  }
  if (!/^permissions:\s*\n\s+contents:\s*read/m.test(yml)) out.push('permissions/contents: read yok')
  if (/continue-on-error:\s*true/.test(yml)) out.push('continue-on-error: true — kirmizi sessizlesir')
  // Çıkış kodunu yutan ek (`|| true`, `|| :`, `; true`, `|| exit 0`): adım yeşil görünür, test kırmızısı kaybolur.
  for (const satir of yml.split('\n')) {
    if (/vitest run/.test(satir) && /(\|\|\s*(true|:|exit\s+0)\b|;\s*(true|exit\s+0)\b)/.test(satir)) {
      out.push(`cikis kodu yutuluyor (|| true): ${satir.trim()}`)
    }
  }
  return out
}

const YML = fs.readFileSync(YOL, 'utf8').replace(/\r/g, '')

describe('INV-SIPARIS-MONOTON-PG-2 · iş akışı bağları', () => {
  it('temiz iş akışında ihlal yok', () => {
    expect(ihlaller(YML)).toEqual([])
  })

  /** [ad, bozucu, beklenen ihlal parçası]: sabotaj YANLIŞ sebepten kırmızı vermesin diye ihlal iletisi de eşleşir. */
  const SABOTAJLAR: [string, (s: string) => string, string][] = [
    ['zorunlu bayrak düşer', (s) => s.replace("VENTHUB_TEST_PG_ZORUNLU: '1'", "VENTHUB_TEST_PG_ZORUNLU: '0'"), "ZORUNLU: '1' yok"],
    ['servis silinir', (s) => s.replace(/image:\s*postgres:\d+/, 'image: busybox'), 'postgres servisi yok'],
    ['adres silinir', (s) => s.replace(/VENTHUB_TEST_PG_URL:.*\n/, ''), 'VENTHUB_TEST_PG_URL yok'],
    ['sipariş testi yerine başka test koşar', (s) => s.replace(`vitest run ${SIPARIS_TEST}`, 'vitest run src/__tests__/conformance/baska.test.ts'), `test dosyasi kosturulmuyor: ${SIPARIS_TEST}`],
    ['yetki testi yerine başka test koşar', (s) => s.replace(`vitest run ${YETKI_TEST}`, 'vitest run src/__tests__/conformance/baska.test.ts'), `test dosyasi kosturulmuyor: ${YETKI_TEST}`],
    ['yetki testi adımı silinir', (s) => s.replace(/\n      # Ilk adim kirmizi[\s\S]*$/, '\n'), `test dosyasi kosturulmuyor: ${YETKI_TEST}`],
    ['migration yolu pull_request süzgecinden çıkar', (s) => s.replace("pull_request:\n    paths:\n      - 'supabase/migrations/**'\n", 'pull_request:\n    paths:\n'), 'pull_request yol suzgecinde migration dizini yok'],
    ['migration yolu push süzgecinden çıkar', (s) => s.replace("branches: [master]\n    paths:\n      - 'supabase/migrations/**'\n", 'branches: [master]\n    paths:\n'), 'push yol suzgecinde migration dizini yok'],
    ['yetki testi pull_request süzgecinden çıkar', (s) => s.replace(`      - '${YETKI_TEST}'\n`, ''), `pull_request yol suzgecinde test dosyasi yok: ${YETKI_TEST}`],
    ['yetki testi push süzgecinden çıkar', (s) => s.replace(new RegExp(`(push:[\\s\\S]*?)      - '${kacis(YETKI_TEST)}'\\n`), '$1'), `push yol suzgecinde test dosyasi yok: ${YETKI_TEST}`],
    ['ERP-1a testi yerine başka test koşar', (s) => s.replace(`vitest run ${ERP1A_TEST}`, 'vitest run src/__tests__/conformance/baska.test.ts'), `test dosyasi kosturulmuyor: ${ERP1A_TEST}`],
    ['ERP-1a testi adımı silinir', (s) => s.replace(/\n      # ERP-1a \(ALT-276\)[\s\S]*$/, '\n'), `test dosyasi kosturulmuyor: ${ERP1A_TEST}`],
    ['ERP-1a testi pull_request süzgecinden çıkar', (s) => s.replace(`      - '${ERP1A_TEST}'\n`, ''), `pull_request yol suzgecinde test dosyasi yok: ${ERP1A_TEST}`],
    ['ERP-1a testi push süzgecinden çıkar', (s) => s.replace(new RegExp(`(push:[\\s\\S]*?)      - '${kacis(ERP1A_TEST)}'\\n`), '$1'), `push yol suzgecinde test dosyasi yok: ${ERP1A_TEST}`],
    ['ERP-1a gölge betiği pull_request süzgecinden çıkar', (s) => s.replace(`      - '${ERP1A_BAGIMLILIKLARI[0]}'\n`, ''), `pull_request yol suzgecinde ERP-1a bagimliligi yok: ${ERP1A_BAGIMLILIKLARI[0]}`],
    ['ERP-1a önsözü push süzgecinden çıkar', (s) => s.replace(new RegExp(`(push:[\\s\\S]*?)      - '${kacis(ERP1A_BAGIMLILIKLARI[1])}'\\n`), '$1'), `push yol suzgecinde ERP-1a bagimliligi yok: ${ERP1A_BAGIMLILIKLARI[1]}`],
    ['izin bloğu silinir', (s) => s.replace(/^permissions:\s*\n\s+contents:\s*read\n/m, ''), 'permissions/contents: read yok'],
    ['yetki adımı sessizleşir', (s) => s.replace('        if: ${{ !cancelled() }}\n', '        continue-on-error: true\n'), 'continue-on-error: true'],
    ['ERP-1a adımı || true ile sessizleşir', (s) => s.replace(`vitest run ${ERP1A_TEST}`, `vitest run ${ERP1A_TEST} || true`), 'cikis kodu yutuluyor'],
    ['yetki adımı ; true ile sessizleşir', (s) => s.replace(`vitest run ${YETKI_TEST}`, `vitest run ${YETKI_TEST}; true`), 'cikis kodu yutuluyor'],
    ['ERP-1a taban dosyası push süzgecinden çıkar', (s) => s.replace(new RegExp(`(push:[\\s\\S]*?)      - '${kacis(ERP1A_BAGIMLILIKLARI[2] ?? '')}'\\n`), '$1'), `push yol suzgecinde ERP-1a bagimliligi yok: ${ERP1A_BAGIMLILIKLARI[2]}`],
    ['K19 testi yerine başka test koşar', (s) => s.replace(`vitest run ${K19_TEST}`, 'vitest run src/__tests__/conformance/baska.test.ts'), `test dosyasi kosturulmuyor: ${K19_TEST}`],
    ['K19 adımı silinir', (s) => s.replace(/\n      # K19 \(ALT-301\)[\s\S]*$/, '\n'), `test dosyasi kosturulmuyor: ${K19_TEST}`],
    ['K19 testi pull_request süzgecinden çıkar', (s) => s.replace(`      - '${K19_TEST}'\n`, ''), `pull_request yol suzgecinde test dosyasi yok: ${K19_TEST}`],
    ['K19 testi push süzgecinden çıkar', (s) => s.replace(new RegExp(`(push:[\\s\\S]*?)      - '${kacis(K19_TEST)}'\\n`), '$1'), `push yol suzgecinde test dosyasi yok: ${K19_TEST}`],
    ['K19 gölge betiği pull_request süzgecinden çıkar', (s) => s.replace(`      - '${K19_BAGIMLILIKLARI[0]}'\n`, ''), `pull_request yol suzgecinde K19 bagimliligi yok: ${K19_BAGIMLILIKLARI[0]}`],
    ['K19 gölge betiği push süzgecinden çıkar', (s) => s.replace(new RegExp(`(push:[\\s\\S]*?)      - '${kacis(K19_BAGIMLILIKLARI[0] ?? '')}'\\n`), '$1'), `push yol suzgecinde K19 bagimliligi yok: ${K19_BAGIMLILIKLARI[0]}`],
    ['K19 adımı || true ile sessizleşir', (s) => s.replace(`vitest run ${K19_TEST}`, `vitest run ${K19_TEST} || true`), 'cikis kodu yutuluyor'],
    ['ERP-1b testi yerine başka test koşar', (s) => s.replace(`vitest run ${ERP1B_TEST}`, 'vitest run src/__tests__/conformance/baska.test.ts'), `test dosyasi kosturulmuyor: ${ERP1B_TEST}`],
    ['ERP-1b adımı silinir', (s) => s.replace(/\n      # ERP-1b \(ALT-307\)[\s\S]*$/, '\n'), `test dosyasi kosturulmuyor: ${ERP1B_TEST}`],
    ['ERP-1b testi pull_request süzgecinden çıkar', (s) => s.replace(`      - '${ERP1B_TEST}'\n`, ''), `pull_request yol suzgecinde test dosyasi yok: ${ERP1B_TEST}`],
    ['ERP-1b testi push süzgecinden çıkar', (s) => s.replace(new RegExp(`(push:[\\s\\S]*?)      - '${kacis(ERP1B_TEST)}'\\n`), '$1'), `push yol suzgecinde test dosyasi yok: ${ERP1B_TEST}`],
    ['ERP-1b gölge betiği pull_request süzgecinden çıkar', (s) => s.replace(`      - '${ERP1B_BAGIMLILIKLARI[0]}'\n`, ''), `pull_request yol suzgecinde ERP-1b bagimliligi yok: ${ERP1B_BAGIMLILIKLARI[0]}`],
    ['ERP-1b gölge betiği push süzgecinden çıkar', (s) => s.replace(new RegExp(`(push:[\\s\\S]*?)      - '${kacis(ERP1B_BAGIMLILIKLARI[0] ?? '')}'\\n`), '$1'), `push yol suzgecinde ERP-1b bagimliligi yok: ${ERP1B_BAGIMLILIKLARI[0]}`],
    ['ERP-1b 1b-1 geri alma dosyası pull_request süzgecinden çıkar', (s) => s.replace(`      - '${ERP1B_BAGIMLILIKLARI[1]}'\n`, ''), `pull_request yol suzgecinde ERP-1b bagimliligi yok: ${ERP1B_BAGIMLILIKLARI[1]}`],
    ['ERP-1b 1b-2 geri alma dosyası push süzgecinden çıkar', (s) => s.replace(new RegExp(`(push:[\\s\\S]*?)      - '${kacis(ERP1B_BAGIMLILIKLARI[2] ?? '')}'\\n`), '$1'), `push yol suzgecinde ERP-1b bagimliligi yok: ${ERP1B_BAGIMLILIKLARI[2]}`],
    ['ALT-311 geri alma dosyası (geri3) pull_request süzgecinden çıkar', (s) => s.replace(`      - '${ERP1B_BAGIMLILIKLARI[3]}'\n`, ''), `pull_request yol suzgecinde ERP-1b bagimliligi yok: ${ERP1B_BAGIMLILIKLARI[3]}`],
    ['ALT-311 geri alma dosyası (geri3) push süzgecinden çıkar', (s) => s.replace(new RegExp(`(push:[\\s\\S]*?)      - '${kacis(ERP1B_BAGIMLILIKLARI[3] ?? '')}'\\n`), '$1'), `push yol suzgecinde ERP-1b bagimliligi yok: ${ERP1B_BAGIMLILIKLARI[3]}`],
    ['ERP-1b adımı || true ile sessizleşir',(s) => s.replace(`vitest run ${ERP1B_TEST}`, `vitest run ${ERP1B_TEST} || true`), 'cikis kodu yutuluyor'],
    ['katalog tazeleme testi yerine başka test koşar', (s) => s.replace(`vitest run ${KATALOG_TEST}`, 'vitest run src/__tests__/conformance/baska.test.ts'), `test dosyasi kosturulmuyor: ${KATALOG_TEST}`],
    ['katalog tazeleme adımı silinir', (s) => s.replace(/\n      # Katalog tazeleme kuyrugu \(ALT-313 P3\)[\s\S]*$/, '\n'), `test dosyasi kosturulmuyor: ${KATALOG_TEST}`],
    ['katalog tazeleme testi pull_request süzgecinden çıkar', (s) => s.replace(`      - '${KATALOG_TEST}'\n`, ''), `pull_request yol suzgecinde test dosyasi yok: ${KATALOG_TEST}`],
    ['katalog tazeleme testi push süzgecinden çıkar', (s) => s.replace(new RegExp(`(push:[\\s\\S]*?)      - '${kacis(KATALOG_TEST)}'\\n`), '$1'), `push yol suzgecinde test dosyasi yok: ${KATALOG_TEST}`],
    ['katalog tazeleme geri alma dosyası pull_request süzgecinden çıkar', (s) => s.replace(`      - '${KATALOG_BAGIMLILIKLARI[0]}'\n`, ''), `pull_request yol suzgecinde katalog tazeleme bagimliligi yok: ${KATALOG_BAGIMLILIKLARI[0]}`],
    ['katalog tazeleme geri alma dosyası push süzgecinden çıkar', (s) => s.replace(new RegExp(`(push:[\\s\\S]*?)      - '${kacis(KATALOG_BAGIMLILIKLARI[0] ?? '')}'\\n`), '$1'), `push yol suzgecinde katalog tazeleme bagimliligi yok: ${KATALOG_BAGIMLILIKLARI[0]}`],
    ['katalog tazeleme adımı || true ile sessizleşir', (s) => s.replace(`vitest run ${KATALOG_TEST}`, `vitest run ${KATALOG_TEST} || true`), 'cikis kodu yutuluyor'],
  ]
  for (const [ad, boz, beklenen] of SABOTAJLAR) {
    it(`SABOTAJ: ${ad} → kırmızı`, () => {
      const bozuk = boz(YML)
      expect(bozuk, 'sabotaj metni degistirmedi (desen eskidi)').not.toBe(YML)
      const bulunan = ihlaller(bozuk)
      expect(bulunan.length).toBeGreaterThan(0)
      expect(bulunan.join(' | '), 'sabotaj kirmizi verdi ama BEKLENEN sebepten degil').toContain(beklenen)
    })
  }
})
