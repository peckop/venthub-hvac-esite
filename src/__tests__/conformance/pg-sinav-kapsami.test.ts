// @vitest-environment node
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * INV-PG-SINAV-KAPSAMI-1 (ALT-485) · gerçek-Postgres sınavı yazan HER test dosyası `siparis-tetik-pg.yml` içinde koşar.
 *
 * NİÇİN: iş akışı her sınavı tek tek sayıyordu; hesap-talepler-pg, kullanici-riza-pg ve sts86-misafir-sepet-pg sayılmadığı için
 * CI'da HİÇ koşmadı (yalnız adres yokken "atlandı" görünür; atlanmış kol yeşil değildir). Artık iş akışının son adımı veritabanı
 * adresini okuyan her test dosyasını İÇERİKLE keşfeder ve koşar; yeni sınav için iş akışına satır eklemek gerekmez.
 * Bu kontrol iki şeyi sabitler: (1) keşif adımı yerinde ve çıkış kodunu yutmuyor, (2) keşfedilen her sınav dosyası pull_request ve
 * push yol süzgecinde (ad deseni ya da açık yol) VAR; süzgeçte olmayan sınav, yalnız o dosya değişince koşmaz.
 * Kontrolün kendisi ve iş akışı bekçisi keşfin dışındadır (kendi iğnesini içerirler).
 */

const KOK = path.resolve(__dirname, '../../..')
const YOL = path.join(KOK, '.github/workflows/siparis-tetik-pg.yml')
const KENDISI = 'src/__tests__/conformance/pg-sinav-kapsami.test.ts'
const IS_AKISI_BEKCISI = 'src/__tests__/conformance/siparis-tetik-pg-is-akisi.test.ts'
/** Keşif iğnesi parçalı yazılır: bu dosya kendi kendini keşfetmesin. */
const IGNE = 'process.env' + '.VENTHUB_TEST_PG_URL'

function gez(dizin: string, cikti: string[] = []): string[] {
  for (const e of fs.readdirSync(dizin, { withFileTypes: true })) {
    const tam = path.join(dizin, e.name)
    if (e.isDirectory()) { if (e.name !== 'node_modules') gez(tam, cikti) }
    else if (e.name.endsWith('.test.ts')) cikti.push(tam)
  }
  return cikti
}

/** Veritabanı adresini okuyan test dosyaları (kök göreli, / ayraçlı). */
function kesfedilen(): string[] {
  return gez(path.join(KOK, 'src/__tests__'))
    .map((f) => path.relative(KOK, f).split(path.sep).join('/'))
    .filter((f) => f !== KENDISI && f !== IS_AKISI_BEKCISI)
    .filter((f) => fs.readFileSync(path.join(KOK, f), 'utf8').includes(IGNE))
    .sort()
}

/** GitHub yol deseni → düzenli ifade (`*` bir dizin içinde, `**` her şey). */
function desenIfadesi(desen: string): RegExp {
  const kacis = desen.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*\*/g, '\u0000').replace(/\*/g, '[^/]*').replace(/\u0000/g, '.*')
  return new RegExp(`^${kacis}$`)
}

function yolListesi(yml: string, olay: 'pull_request' | 'push'): string[] {
  const baslik = olay === 'push' ? 'push:\\s*\\n\\s+branches:\\s*\\[[^\\]]*\\]\\s*\\n\\s+paths:' : 'pull_request:\\s*\\n\\s+paths:'
  const blok = new RegExp(`${baslik}\\s*\\n((?:\\s+(?:- .*|#.*)\\n)+)`).exec(yml)?.[1] ?? ''
  return [...blok.matchAll(/^\s+- '([^']+)'\s*$/gm)].map((m) => m[1] as string)
}

function ihlaller(yml: string, dosyalar: string[]): string[] {
  const out: string[] = []
  const adim = /- name: Kalan gercek-PG sinavlari[\s\S]*$/.exec(yml)?.[0] ?? ''
  if (!adim) out.push('kesif adimi yok (Kalan gercek-PG sinavlari)')
  else {
    if (!adim.includes('grep -rlE') || !adim.includes(IGNE.replace(/\./g, '\\.'))) out.push('kesif adimi veritabani adresini iceriklerde aramiyor')
    if (!adim.includes('pnpm exec vitest run "$f"')) out.push('kesif adimi dosyalari vitest ile kosturmuyor')
    if (/\|\|\s*(true|:|exit\s+0)\b/.test(adim)) out.push('kesif adimi cikis kodunu yutuyor (|| true)')
    if (!/exit \$sonuc/.test(adim)) out.push('kesif adimi birikmis cikis kodunu dondurmuyor')
    if (/continue-on-error:\s*true/.test(adim)) out.push('kesif adimi continue-on-error')
    if (!adim.includes("grep -vE '^#' | grep -qxF \"run: pnpm exec vitest run $f\"")) out.push('kesif adimi "adiyla kosuyor" kararini TAM kosu satirindan vermiyor (yorum/ek satir sayilir)')
  }
  // Canlı ana sürüm (Supabase get_project 29 Aralık 2026: postgres_engine 17, 17.6.1.003). 17 isteyen sınavlar (MAINTAIN) 16'da zorunlu kipte kırmızıdır.
  if (!/^\s+image:\s*postgres:17\b/m.test(yml)) out.push('postgres servisi canli ana surumden (17) farkli')
  if (/^\s+if:\s*(false|\$\{\{\s*false\s*\}\})\s*$/m.test(yml)) out.push('kapali adim (if: false): sinavi sessizce atlar')
  if (!/VENTHUB_TEST_PG_ZORUNLU:\s*'1'/.test(yml)) out.push("zorunlu kip (VENTHUB_TEST_PG_ZORUNLU: '1') yok")
  for (const olay of ['pull_request', 'push'] as const) {
    const desenler = yolListesi(yml, olay).map(desenIfadesi)
    for (const f of dosyalar) {
      if (!desenler.some((d) => d.test(f))) out.push(`${olay} yol suzgecinde sinav dosyasi yok: ${f}`)
    }
  }
  return out
}

const YML = fs.readFileSync(YOL, 'utf8').replace(/\r/g, '')

describe('INV-PG-SINAV-KAPSAMI-1 · gerçek-PG sınavlarının hepsi iş akışında', () => {
  it('keşif bir şey buluyor (iğne ve dizin gezgini çalışıyor) ve bilinen sınavları kapsıyor', () => {
    const k = kesfedilen()
    expect(k.length).toBeGreaterThan(10)
    for (const bilinen of ['hesap-talepler-pg', 'kullanici-riza-pg', 'sts86-misafir-sepet-pg']) {
      expect(k.some((f) => f.includes(bilinen)), bilinen).toBe(true)
    }
  })

  it('temiz iş akışında ihlal yok', () => {
    expect(ihlaller(YML, kesfedilen())).toEqual([])
  })

  const SABOTAJLAR: [string, (s: string) => string, string][] = [
    ['keşif adımı silinir', (s) => s.replace(/\n      # ALT-485:[\s\S]*$/, '\n'), 'kesif adimi yok'],
    ['keşif adımı adresi aramaz', (s) => s.replace(/VENTHUB_TEST_PG_URL/g, 'BASKA_DEGISKEN'), 'veritabani adresini iceriklerde aramiyor'],
    ['keşif adımı dosyaları koşturmaz', (s) => s.replace('pnpm exec vitest run "$f"', 'echo "$f"'), 'vitest ile kosturmuyor'],
    ['keşif adımı || true ile sessizleşir', (s) => s.replace('pnpm exec vitest run "$f" || sonuc=1', 'pnpm exec vitest run "$f" || true'), 'cikis kodunu yutuyor'],
    ['keşif adımı birikmiş kodu döndürmez', (s) => s.replace('exit $sonuc', 'exit 0'), 'birikmis cikis kodunu dondurmuyor'],
    ['keşif adımı continue-on-error ile sessizleşir', (s) => s.replace('- name: Kalan gercek-PG sinavlari (icerikle kesfedilir, zorunlu kip)\n        if: ${{ !cancelled() }}', '- name: Kalan gercek-PG sinavlari (icerikle kesfedilir, zorunlu kip)\n        continue-on-error: true'), 'continue-on-error'],
    ['"adıyla koşuyor" kararı gevşek eşleşmeye döner (yorum satırı da sayılır)', (s) => s.replace("grep -vE '^#' | grep -qxF", 'grep -qF').replace('"run: pnpm exec vitest run $f"', '"vitest run $f"'), 'TAM kosu satirindan vermiyor'],
    ['kapalı adım (if: false)', (s) => s.replace('name: Satinalma kiraci denetimi (M2) davranisi testi (zorunlu kip)\n        if: ${{ !cancelled() }}', 'name: Satinalma kiraci denetimi (M2) davranisi testi (zorunlu kip)\n        if: false'), 'kapali adim'],
    ['servis 16\'ya döner (canlı ana sürüm 17)', (s) => s.replace('image: postgres:17', 'image: postgres:16'), 'canli ana surumden (17) farkli'],
    ['zorunlu bayrak düşer', (s) => s.replace("VENTHUB_TEST_PG_ZORUNLU: '1'", "VENTHUB_TEST_PG_ZORUNLU: '0'"), 'zorunlu kip'],
    ['ad deseni pull_request süzgecinden çıkar', (s) => s.replace("      - 'src/__tests__/conformance/*-pg.test.ts'\n", ''), 'pull_request yol suzgecinde sinav dosyasi yok: src/__tests__/conformance/hesap-talepler-pg.test.ts'],
    ['ad deseni push süzgecinden çıkar', (s) => s.replace(/(push:[\s\S]*?)      - 'src\/__tests__\/conformance\/\*-pg\.test\.ts'\n/, '$1'), 'push yol suzgecinde sinav dosyasi yok: src/__tests__/conformance/hesap-talepler-pg.test.ts'],
    ['açık yollu karma sınav süzgeçten çıkar', (s) => s.replace("      - 'src/__tests__/conformance/sts56-tablo-yetki-daraltma.test.ts'\n", ''), 'pull_request yol suzgecinde sinav dosyasi yok: src/__tests__/conformance/sts56-tablo-yetki-daraltma.test.ts'],
  ]
  for (const [ad, boz, beklenen] of SABOTAJLAR) {
    it(`SABOTAJ: ${ad} → kırmızı`, () => {
      const bozuk = boz(YML)
      expect(bozuk).not.toBe(YML) // sabotaj deseni gerçekten bir şeyi değiştirdi
      expect(ihlaller(bozuk, kesfedilen()).join('\n')).toContain(beklenen)
    })
  }

  it('YENİ sınav senaryosu: ad desenine UYMAYAN, süzgeçte OLMAYAN yeni bir PG sınavı kırmızı verir; desene uyan kendiliğinden kapsanır', () => {
    const sahte = 'src/__tests__/conformance/sts154-teklif-sorumlusu-migration.test.ts'
    expect(ihlaller(YML, [...kesfedilen(), sahte]).join('\n')).toContain(`pull_request yol suzgecinde sinav dosyasi yok: ${sahte}`)
    expect(ihlaller(YML, [...kesfedilen(), 'src/__tests__/conformance/sts154-teklif-sorumlusu-pg.test.ts'])).toEqual([])
  })
})

/** "Adıyla koşuyor" kararı GERÇEK bash ile ölçülür: iş akışındaki satır, geçici bir iş akışı dosyasına uygulanır. */
describe('INV-PG-SINAV-KAPSAMI-1 · adıyla koşuyor kararı yalnız gerçek koşu satırını sayar', () => {
  const SATIR = /^\s+(if sed .*; then continue; fi)\s*$/m.exec(YML)?.[1] ?? ''
  const bashVar = spawnSync('bash', ['-c', 'true']).status === 0
  const HEDEF = 'src/__tests__/conformance/ornek-pg.test.ts'
  function atlar(yamlGovde: string): boolean {
    const dizin = fs.mkdtempSync(path.join(os.tmpdir(), 'pg-kapsam-'))
    try {
      const dosya = path.join(dizin, 'is-akisi.yml')
      fs.writeFileSync(dosya, yamlGovde)
      const komut = SATIR.replace('.github/workflows/siparis-tetik-pg.yml', dosya.split(path.sep).join('/'))
      const r = spawnSync('bash', ['-c', `f='${HEDEF}'; if true; then ${komut.replace(/; then continue; fi$/, '; then echo ATLA; fi')}; fi`], { encoding: 'utf8' })
      return r.stdout.includes('ATLA')
    } finally { fs.rmSync(dizin, { recursive: true, force: true }) }
  }
  it('iş akışında karar satırı bulundu', () => { expect(SATIR).not.toBe('') })
  it.skipIf(!bashVar)('gerçek koşu satırı → atlanır (zaten adıyla koşuyor)', () => { expect(atlar(`    steps:\n      - name: x\n        run: pnpm exec vitest run ${HEDEF}\n`)).toBe(true) })
  it.skipIf(!bashVar)('YORUM satırı → atlanMAZ (keşif adımı sınavı koşar)', () => { expect(atlar(`      # run: pnpm exec vitest run ${HEDEF}\n`)).toBe(false) })
  it.skipIf(!bashVar)('çıkış kodunu yutan ek (|| true) → atlanMAZ', () => { expect(atlar(`        run: pnpm exec vitest run ${HEDEF} || true\n`)).toBe(false) })
  it.skipIf(!bashVar)('başka dosyanın satırı ya da önek eşleşmesi → atlanMAZ', () => { expect(atlar(`        run: pnpm exec vitest run ${HEDEF}.bak\n        run: pnpm exec vitest run src/__tests__/conformance/baska-pg.test.ts\n`)).toBe(false) })
})
