import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * INV-ALAN-1 · ALAN KAPISI (ARC-256): PR'ın dosyaları, PR'ı açan rolün kartındaki Dosyalar satırının dışında mı. UYARIDIR, engel değil.
 *
 * Sınav: saf işlev (kart metni verilir, ağ yok) + gerçek ARAÇ kartı + ritüelin çıktısında satırın BULUNMASI (kablolama sabotajı).
 */
const require_ = createRequire(import.meta.url)
const KOK = path.resolve(__dirname, '..', '..', '..')
const a = require_(path.join(KOK, 'scripts', 'hijyen', 'alan-kapisi.cjs')) as {
  DENETLENEN_ROLLER: string[]
  rolOnekiniAl: (d: string) => string
  dosyalarSatiri: (k: string) => string | null
  desenleriCikar: (s: string) => string[]
  eslesir: (d: string, y: string) => boolean
  alanKontrol: (dal: string, dosyalar: string[], kartOku: (r: string) => string | null) => { durum: string; rol: string; disarida: string[]; sebep?: string }
  kartOkuyucu: (kok: string) => (r: string) => string | null
}

const KART = '# ARAC\n\n## Dosyalar\n.claude/hooks/**, scripts/board/**, tools/** ve testleri (kanca-*, arac-envanteri*), docs/audits/arac-envanteri-*.\n\n## Yetki\nbaska\n'
const oku = (r: string) => (r === 'ARAC' ? KART : null)

describe('INV-ALAN-1 · ayrıştırma', () => {
  it('dal önekinden rol; öneksiz dal boş', () => {
    expect(a.rolOnekiniAl('arac/x-y')).toBe('arac')
    expect(a.rolOnekiniAl('master')).toBe('')
    expect(a.rolOnekiniAl('')).toBe('')
  })
  it('Dosyalar bölümü bir sonraki başlığa kadar; yoksa null', () => {
    expect(a.dosyalarSatiri(KART)).toContain('.claude/hooks/**')
    expect(a.dosyalarSatiri(KART)).not.toContain('baska')
    expect(a.dosyalarSatiri('# x\n## Yetki\ny')).toBeNull()
  })
  it('yol desenleri: parantez içi ad desenleri sayılmaz, uzantılı ve ** desenler gelir', () => {
    const d = a.desenleriCikar(a.dosyalarSatiri(KART) as string)
    expect(d).toEqual(expect.arrayContaining(['.claude/hooks/**', 'scripts/board/**', 'tools/**', 'docs/audits/arac-envanteri-*']))
    expect(d).not.toContain('kanca-*')
    // parantez içindeki yol (başka rolün alanını anan açıklama) alan SAYILMAZ
    expect(a.desenleriCikar('tools/** (yalniz kapi: apps/site/e2e/**)')).toEqual(['tools/**'])
  })
  it('desen eşleşmesi: ** alt dizinleri, * yalnız tek düzeyi kapsar', () => {
    expect(a.eslesir('scripts/board/**', 'scripts/board/a/b.cjs')).toBe(true)
    expect(a.eslesir('scripts/board/*', 'scripts/board/a/b.cjs')).toBe(false)
    expect(a.eslesir('docs/audits/arac-envanteri-*', 'docs/audits/arac-envanteri-2026-09-07.md')).toBe(true)
    expect(a.eslesir('tools/**', 'toolsx/a')).toBe(false)
  })
})

describe('INV-ALAN-1 · karar', () => {
  it('dışarıdaki dosya UYARI verir; içerdekiler ve test dosyaları sayılmaz', () => {
    const r = a.alanKontrol('arac/is', ['scripts/board/a.cjs', 'scripts/db/product-data/_ops-onay.mjs', 'src/__tests__/conformance/x.test.ts', 'apps/site/e2e/y.spec.ts'], oku)
    expect(r).toMatchObject({ durum: 'uyari', rol: 'ARAC', disarida: ['scripts/db/product-data/_ops-onay.mjs'] })
  })
  it('hepsi içerde → temiz', () => {
    expect(a.alanKontrol('arac/is', ['tools/x.cjs', '.claude/hooks/k.cjs'], oku).durum).toBe('temiz')
  })
  it('SESSİZ: öneksiz dal, kartı olmayan rol, denetlenmeyen rol, Dosyalar satırı ya da deseni yok', () => {
    expect(a.alanKontrol('master', ['x/y'], oku).durum).toBe('sessiz')
    expect(a.alanKontrol('zzz/is', ['x/y'], oku).durum).toBe('sessiz')
    expect(a.alanKontrol('urun/is', ['x/y'], (r) => (r === 'URUN' ? KART : null)).durum).toBe('sessiz') // URUN denetlenen listede değil
    expect(a.alanKontrol('arac/is', ['x/y'], () => '# ARAC\n## Yetki\nx').durum).toBe('sessiz')
    expect(a.alanKontrol('arac/is', ['x/y'], () => '# ARAC\n## Dosyalar\nsadece düz yazı\n').durum).toBe('sessiz')
    expect(a.alanKontrol('arac/is', ['x/y'], () => { throw new Error('okunamadi') }).durum).toBe('sessiz')
  })
  it('denetlenen roller listesi yalnız ölçülmüş rolleri taşır (ARAC)', () => {
    expect(a.DENETLENEN_ROLLER).toEqual(['ARAC'])
  })
})

describe('INV-ALAN-1 · gerçek ARAÇ kartı ve ritüel kablolaması', () => {
  it('gerçek kart: kendi alanındaki dosya temiz, OPS kapı dosyası uyarı', () => {
    const k = a.kartOkuyucu(KOK)
    expect(a.alanKontrol('arac/is', ['scripts/board/board.cjs', '.claude/hooks/x.cjs', 'docs/audits/arac-envanteri-2026-09-07.md'], k).durum).toBe('temiz')
    expect(a.alanKontrol('arac/is', ['src/app/page.tsx'], k).durum).toBe('uyari')
    // OPS emriyle (28 Aralık) kart satırına yazılan onay kapısı dosyası artık alan içi; komşu dosya hâlâ dışarıda
    expect(a.alanKontrol('arac/is', ['scripts/db/product-data/_ops-onay.mjs'], k).durum).toBe('temiz')
    expect(a.alanKontrol('arac/is', ['scripts/db/product-data/baska.mjs'], k).durum).toBe('uyari')
  })
  it('KABLOLAMA: merge-ritueli.cjs alan kapısını çağırır ve satırı kırmızı sayısına KATMAZ (kaynak okuması)', () => {
    const kaynak = fs.readFileSync(path.join(KOK, 'scripts', 'hijyen', 'merge-ritueli.cjs'), 'utf8')
    expect(kaynak).toContain("require('./alan-kapisi.cjs')")
    expect(kaynak).toContain('ALAN (ARC-256)')
    // uyarı bloğu degerlendir()'den SONRA ve kirmizi'ya dokunmadan yazılır
    const blok = kaynak.slice(kaynak.indexOf('// ARC-256: alan kapısı'), kaynak.indexOf("// ARC-428: master'da yeni site imajı"))
    expect(blok).not.toMatch(/kirmizi\s*(\+\+|\+=|=)/)
    expect(blok).toContain('catch')
    // PR ağacındaki kodu operatör yetkisiyle çalıştırmaz: yalnız origin/master ile birebir ise (kardeş modül kuralı)
    expect(blok).toContain("origin/master:scripts/hijyen/alan-kapisi.cjs")
    expect(blok).toMatch(/alanHazir\)\s*\{[\s\S]*require\('\.\/alan-kapisi\.cjs'\)/)
  })
  it('betik sözdizimi geçerli (node --check)', () => {
    execFileSync(process.execPath, ['--check', path.join(KOK, 'scripts', 'hijyen', 'alan-kapisi.cjs')])
  })
})
