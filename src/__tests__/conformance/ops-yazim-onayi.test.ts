/**
 * INV-OPS-YAZIM-ONAYI-1 — product-data betiklerinin canlı yazımı (--apply / --rollback) betiğin KENDİSİNDE de OPS onayı ister
 * (ARC-181; canli-yazim-kapisi.cjs kancasının ARKASINDAKİ ikinci katman, derinlemesine savunma).
 *
 * 1. Mantık: onayDurumu işlevi doğrudan çağrılır (anahtar dosyası yolu yalnız parametreyle verilir; üretim yolunda ortam
 *    değişkeniyle değiştirilemez, güvenlik taraması 19 Ekim).
 * 2. Uçtan uca: modül gerçek sabit yolla çalıştırılır; bayraksız geçer, bayrakla birlikte değişken yok / yanlış değer durur.
 * 3. Kapsam: has('apply') ya da arg('rollback') okuyan HER product-data betiği ilk içe aktarma olarak _ops-onay.mjs'i alır.
 */
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const KOK = path.resolve(__dirname, '../../..')
const KLASOR = path.join(KOK, 'scripts', 'db', 'product-data')
const YARDIMCI = path.join(KLASOR, '_ops-onay.mjs')
const APPLY = '--' + 'apply'
const ROLLBACK = '--' + 'rollback'

interface Durum { izin: boolean; sebep: string }
type OnayDurumu = (argv: string[], ortam: Record<string, string | undefined>, dosya?: string) => Durum
let onayDurumu: OnayDurumu
let gecici = ''
let anahtarDosyasi = ''

beforeAll(async () => {
  const modul = (await import(/* @vite-ignore */ pathToFileURL(YARDIMCI).href)) as { onayDurumu: OnayDurumu }
  onayDurumu = modul.onayDurumu
  gecici = fs.mkdtempSync(path.join(os.tmpdir(), 'ops-onay-'))
  anahtarDosyasi = path.join(gecici, 'anahtar.txt')
  fs.writeFileSync(anahtarDosyasi, 'dogru-anahtar\n')
})

afterAll(() => {
  fs.rmSync(gecici, { recursive: true, force: true })
})

describe('INV-OPS-YAZIM-ONAYI-1 · mantık', () => {
  it('bayraksız (kuru koşum) onay istemeden geçer', () => {
    expect(onayDurumu(['--url', 'x'], {}, anahtarDosyasi).izin).toBe(true)
  })

  it.each([APPLY, ROLLBACK, `${ROLLBACK}=x.json`])('%s: değişken yoksa durur', (bayrak) => {
    const s = onayDurumu([bayrak], {}, anahtarDosyasi)
    expect(s.izin).toBe(false)
    expect(s.sebep).toContain('tanımlı değil')
  })

  it('değişken var ama anahtar dosyası yok: durur', () => {
    const s = onayDurumu([APPLY], { VENTHUB_OPS_YAZIM_ONAYI: 'dogru-anahtar' }, path.join(gecici, 'yok.txt'))
    expect(s.izin).toBe(false)
    expect(s.sebep).toContain('okunamadı')
  })

  it('anahtar dosyası boş: durur', () => {
    const bos = path.join(gecici, 'bos.txt')
    fs.writeFileSync(bos, '\n')
    expect(onayDurumu([APPLY], { VENTHUB_OPS_YAZIM_ONAYI: 'x' }, bos).izin).toBe(false)
  })

  it('yanlış değer: durur', () => {
    const s = onayDurumu([APPLY], { VENTHUB_OPS_YAZIM_ONAYI: 'tahmin' }, anahtarDosyasi)
    expect(s.izin).toBe(false)
    expect(s.sebep).toContain('eşleşmiyor')
  })

  it('doğru değer: geçer', () => {
    expect(onayDurumu([APPLY], { VENTHUB_OPS_YAZIM_ONAYI: 'dogru-anahtar' }, anahtarDosyasi).izin).toBe(true)
  })

  it('üretim yolu ortam değişkeniyle başka dosyaya yönlendirilemez', () => {
    expect(fs.readFileSync(YARDIMCI, 'utf8')).not.toMatch(/ortam\.[A-Z_]*DOSYA/)
    expect(fs.readFileSync(YARDIMCI, 'utf8')).toContain('os.userInfo().homedir')
  })
})

describe('INV-OPS-YAZIM-ONAYI-1 · uçtan uca (gerçek sabit yol)', () => {
  const kos = (args: string[], ortam: Record<string, string | undefined> = {}) =>
    spawnSync(process.execPath, [YARDIMCI, ...args], { env: { ...process.env, VENTHUB_OPS_YAZIM_ONAYI: undefined, ...ortam }, encoding: 'utf8' })

  it('bayraksız çıkış 0', () => {
    expect(kos(['--url', 'x']).status).toBe(0)
  })

  it('bayrak + değişken yok: çıkış 1', () => {
    expect(kos([APPLY]).status).toBe(1)
  })

  it('bayrak + tahmin edilen değer: çıkış 1 (gerçek anahtar dosyası yok ya da eşleşmez)', () => {
    expect(kos([ROLLBACK, 'x.json'], { VENTHUB_OPS_YAZIM_ONAYI: 'tahmin' }).status).toBe(1)
  })
})

/**
 * Kapsam (KTL-306 dalga 1, OPS kararı D): yazım bayrağını OKUYAN ya da adı -yaz / -motor olan HER product-data betiği onay modülüne
 * ulaşmalıdır. Üç yol kabul: (1) ilk içe aktarma `import './_ops-onay.mjs'` (eski kalıp, içe aktarma onayı kendiliğinden koşar),
 * (2) `onayDurumu` / `yazimOnayi` ADLI içe aktarma + dosyada bir ÇAĞRI, (3) o kalıplardan birini taşıyan yerel bir modülü içe aktarma
 * (tek sıçrama: sarmalayıcı → motor). Ulaşamayan betik için istisna listesi YOKTUR; kırmızı kalır.
 * SINIR (ölçüldü): "yazımdan ÖNCE çağrılıyor" sırası metin sırasıyla ölçülemez (işlevler çağrıdan önce tanımlanır; 56 betikte 54'ü yanlış
 * kırmızı verdi). Sıra denetimi insan/denetçi okumasıdır; bu test yalnız erişim ve çağrı varlığını ölçer.
 */
const YAZIM_BAYRAGI = /has\('apply'\)|arg\('rollback'\)|['"]--apply['"]|argv\.includes\(['"]--apply|\bapply\b\s*[:=]|opts\.apply|args\.apply|['"]apply['"]|['"]--rollback['"]/
const ILK_IMPORT = /^import .*$/m
const ONAY_ADLI_IMPORT = /import\s*\{[^}]*\}\s*from\s*['"]\.\/_ops-onay\.mjs['"]/
const ONAY_CAGRISI = /(?<!function\s)\b(?:onayDurumu|yazimOnayi)\(/

function yazanBetikler(klasor: string): string[] {
  return fs
    .readdirSync(klasor)
    .filter((f: string) => f.endsWith('.mjs') && f !== '_ops-onay.mjs')
    .filter((f: string) => /-(yaz|motor)\.mjs$/.test(f) || YAZIM_BAYRAGI.test(fs.readFileSync(path.join(klasor, f), 'utf8')))
}

function onayaDogrudan(metin: string): boolean {
  const ilk = ILK_IMPORT.exec(metin)?.[0].trim()
  if (ilk === "import './_ops-onay.mjs'") return true
  return ONAY_ADLI_IMPORT.test(metin) && ONAY_CAGRISI.test(metin.replace(/^import .*$/gm, ''))
}

function onayaUlasamayanlar(klasor: string): string[] {
  const okunan = new Map<string, string>()
  const oku = (f: string): string => {
    const onceki = okunan.get(f)
    if (onceki !== undefined) return onceki
    const yol = path.join(klasor, f)
    const m = fs.existsSync(yol) ? fs.readFileSync(yol, 'utf8') : ''
    okunan.set(f, m)
    return m
  }
  return yazanBetikler(klasor).filter((f) => {
    const m = oku(f)
    if (onayaDogrudan(m)) return false
    const yerel = [...m.matchAll(/from ['"]\.\/([\w.-]+\.mjs)['"]/g)].map((x) => x[1])
    return !yerel.some((h) => h !== '_ops-onay.mjs' && onayaDogrudan(oku(h)))
  })
}

describe('INV-OPS-YAZIM-ONAYI-1 · kapsam (erişim ve çağrı)', () => {
  const yazanlar = yazanBetikler(KLASOR)

  it('tarama genel yazıcıyı ve dolaylı giden betikleri görür (kör değil, ad ile)', () => {
    for (const ad of ['veri-paketi-yaz.mjs', 'yayin-paketi-yaz.mjs', 'ktl300-egri-yaz.mjs', 'ktl240-yaz.mjs', 'yayin-sanikit-yaz.mjs']) {
      expect(yazanlar, ad).toContain(ad)
    }
  })

  it('her yazıcı betik onay modülüne ulaşır ve onu çağırır (istisna listesi yok)', () => {
    expect(onayaUlasamayanlar(KLASOR)).toEqual([])
  })

  it('onaysız örnek betik KIRMIZI verir (kapı çalışıyor)', () => {
    const kok = fs.mkdtempSync(path.join(os.tmpdir(), 'onaysiz-'))
    try {
      fs.writeFileSync(path.join(kok, 'ornek-yaz.mjs'), `const uygula = process.argv.includes('${APPLY}')\nif (uygula) console.log('yazar')\n`)
      fs.writeFileSync(path.join(kok, 'onayli-yaz.mjs'), `import { onayDurumu } from './_ops-onay.mjs'\nonayDurumu(process.argv)\nconst uygula = process.argv.includes('${APPLY}')\n`)
      fs.writeFileSync(path.join(kok, 'sarmalayici-yaz.mjs'), `import { calis } from './onayli-yaz.mjs'\nconsole.log(calis, '${APPLY}')\n`)
      expect(onayaUlasamayanlar(kok)).toEqual(['ornek-yaz.mjs'])
    } finally {
      fs.rmSync(kok, { recursive: true, force: true })
    }
  })
})
