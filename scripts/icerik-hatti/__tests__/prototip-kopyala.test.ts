/** KTL-321 adım 3 · prototip kalıcı kopya aracı: seçim kuralı, yasak dökümler, KAYNAK.json, kilit ayrı adım. Geçici klasörde çalışır; ağ yok. */
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { kaynakKaydi, kopyalanirMi, planla, surumKiyasi } from '../prototip-kopyala.mjs'

const BETIK = join(process.cwd(), 'scripts', 'icerik-hatti', 'prototip-kopyala.mjs')

describe('kopyalanirMi', () => {
  it('seri tabloları, föy, kart-dili ve icerik/ json dosyaları kopyalanır', () => {
    for (const r of ['veri/icerik/_dizin.json', 'veri/icerik/seri-a.json', 'veri/teknik-degerler-2026-11-03.json', 'veri/kart-dili-modeller-2026-10-23.json', 'icerik/aile/x.en.json', 'icerik/seri-kaydi-y.json']) expect(kopyalanirMi(r)).toBe(true)
  })
  it('katalog-2026-10-04.json ve eski dökümler HİÇBİR koşulda kopyalanmaz', () => {
    for (const r of ['veri/katalog-2026-10-04.json', 'veri/katalog-dizini.json', 'veri/katalog-grup-2026-11-17b.json', 'veri/ozellik-sozlugu-2026-10-04.json', 'icerik/katalog-2026-10-04.json']) expect(kopyalanirMi(r)).toBe(false)
  })
  it('json olmayan dosya (js, html, md) ve listede olmayan yol kopyalanmaz', () => {
    for (const r of ['icerik/aile/_render.js', 'icerik/aile/BENIOKU.md', 'veri/adres.json', 'veri/aileler.json', 'brand/x.json']) expect(kopyalanirMi(r)).toBe(false)
  })
})

describe('surumKiyasi', () => {
  it('tutan sürümlü sayılır; özeti tutmayan ve sürümde olmayan dosya "tutmayan" listesine girer', () => {
    const d = mkdtempSync(join(tmpdir(), 'ktl321-kiyas-'))
    mkdirSync(join(d, 'veri', 'icerik'), { recursive: true })
    writeFileSync(join(d, 'veri', 'icerik', 'a.json'), '{"a":1}')
    writeFileSync(join(d, 'veri', 'icerik', 'b.json'), '{"b":22}')
    writeFileSync(join(d, 'veri', 'icerik', 'c.json'), '{"c":3}')
    const sha = (s: string) => createHash('sha256').update(s).digest('hex')
    const r = surumKiyasi({
      uzakDosyalar: [{ path: 'project/assets/veri/icerik/a.json', size: 7, sha256: sha('{"a":1}') }, { path: 'project/assets/veri/icerik/b.json', size: 7, sha256: sha('{"b":2}') }],
      onek: 'project/assets/', kopya: ['veri/icerik/a.json', 'veri/icerik/b.json', 'veri/icerik/c.json'], kaynakDizin: d,
    })
    expect(r.tutan).toBe(1)
    expect(r.tutmayan).toEqual([{ dosya: 'veri/icerik/b.json', sebep: 'özet tutmuyor', yerel_bayt: 8, surum_bayt: 7 }, { dosya: 'veri/icerik/c.json', sebep: 'sürümde yok' }])
    const k = kaynakKaydi({ kaynak: 'x', surum: 's', kopya: ['veri/icerik/a.json', 'veri/icerik/b.json', 'veri/icerik/c.json'], kaynakDizin: d, kiyas: r })
    expect(k.kaynak_isareti['yerel birleşim (24 Aralık)']).toEqual(['veri/icerik/b.json', 'veri/icerik/c.json'])
  })
  it('kıyas yapılmadıysa hiçbir dosya sürümlü sayılmaz', () => {
    const d = mkdtempSync(join(tmpdir(), 'ktl321-kiyas2-'))
    mkdirSync(join(d, 'veri'), { recursive: true })
    writeFileSync(join(d, 'veri', 'a.json'), '{}')
    const k = kaynakKaydi({ kaynak: 'x', surum: 's', kopya: ['veri/a.json'], kaynakDizin: d })
    expect(k.kaynak_isareti.surumlu).toBe(0)
  })
})

describe('CLI', () => {
  const kur = () => {
    const d = mkdtempSync(join(tmpdir(), 'ktl321-kopya-'))
    const a = join(d, 'assets')
    for (const [rel, ic] of [['veri/icerik/_dizin.json', { sku: {} }], ['veri/icerik/seri-a.json', { D: {} }], ['veri/katalog-2026-10-04.json', { urun: {} }], ['icerik/aile/x.en.json', {}], ['veri/teknik-degerler-2026-11-03.json', { d: {} }]] as const) {
      mkdirSync(join(a, rel, '..'), { recursive: true })
      writeFileSync(join(a, rel), JSON.stringify(ic))
    }
    const h = join(d, 'icerik-kaynak', 'prototip')
    mkdirSync(join(d, 'icerik-kaynak'), { recursive: true })
    writeFileSync(join(d, 'icerik-kaynak', 'SHA256.json'), JSON.stringify({ dosyalar: { 'a-veri-2026-10-16.json': 'x' } }))
    return { d, a, h }
  }
  const kos = (args: string[]) => {
    try { return { kod: 0, o: execFileSync(process.execPath, [BETIK, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }), hata: '' } } catch (e) { const x = e as { status: number; stderr: string }; return { kod: x.status, o: '', hata: x.stderr } }
  }
  it('plan kipi hiçbir şey yazmaz; yasak döküm atlananlarda görünür', () => {
    const { a, h } = kur()
    const r = kos(['--kaynak', a, '--hedef', h, '--surum', 'test-1'])
    expect(r.kod).toBe(0)
    expect(existsSync(h)).toBe(false)
    expect(r.o).toContain('katalog-2026-10-04.json')
  })
  it('--surum olmadan çıkış 2 (sürüm tahmin edilmez)', () => {
    const { a, h } = kur()
    const r = kos(['--kaynak', a, '--hedef', h, '--yaz'])
    expect(r.kod).toBe(2)
    expect(r.hata).toContain('--surum')
  })
  it('--yaz: dosyaları ve KAYNAK.json yazar, yasak dökümü kopyalamaz; --kilit SHA256.json a prototip/ satırlarını AYRI adımda işler', () => {
    const { a, h, d } = kur()
    expect(kos(['--kaynak', a, '--hedef', h, '--surum', 'test-1', '--yaz']).kod).toBe(0)
    expect(existsSync(join(h, 'veri', 'icerik', 'seri-a.json'))).toBe(true)
    expect(existsSync(join(h, 'veri', 'katalog-2026-10-04.json'))).toBe(false)
    const k = JSON.parse(readFileSync(join(h, 'KAYNAK.json'), 'utf8'))
    expect(k.prototip_surumu).toBe('test-1')
    expect(k.kaynak_yolu).toBeTruthy()
    expect(Object.keys(k.dosyalar)).not.toContain('veri/katalog-2026-10-04.json')
    // kopya adımı kilidi DEĞİŞTİRMEZ
    expect(Object.keys(JSON.parse(readFileSync(join(d, 'icerik-kaynak', 'SHA256.json'), 'utf8')).dosyalar)).toEqual(['a-veri-2026-10-16.json'])
    expect(kos(['--kaynak', a, '--hedef', h, '--kilit']).kod).toBe(0)
    const kilit = JSON.parse(readFileSync(join(d, 'icerik-kaynak', 'SHA256.json'), 'utf8')).dosyalar
    expect(kilit['prototip/veri/icerik/seri-a.json']).toBe(k.dosyalar['veri/icerik/seri-a.json'])
    expect(kilit['prototip/KAYNAK.json']).toMatch(/^[0-9a-f]{64}$/)
    expect(kilit['a-veri-2026-10-16.json']).toBe('x')
  })
  it('--kilit: mevcut SHA256.json CRLF ise CRLF kalır (fark yalnız eklenen satırlar, dosya baştan yazılmış görünmez)', () => {
    const { a, h, d } = kur()
    const kilitYolu = join(d, 'icerik-kaynak', 'SHA256.json')
    writeFileSync(kilitYolu, JSON.stringify({ dosyalar: { 'a-veri-2026-10-16.json': 'x' } }, null, 1).replace(/\n/g, '\r\n'))
    kos(['--kaynak', a, '--hedef', h, '--surum', 'test-1', '--yaz'])
    expect(kos(['--kaynak', a, '--hedef', h, '--kilit']).kod).toBe(0)
    const ham = readFileSync(kilitYolu, 'utf8')
    expect(ham.includes('\r\n')).toBe(true)
    expect(/(^|[^\r])\n/.test(ham)).toBe(false)
    expect(ham.endsWith('\n')).toBe(false)
  })
  it('--kilit: hedefteki dosya KAYNAK.json özetiyle tutmuyorsa kırmızı (çıkış 1)', () => {
    const { a, h } = kur()
    kos(['--kaynak', a, '--hedef', h, '--surum', 'test-1', '--yaz'])
    writeFileSync(join(h, 'veri', 'icerik', 'seri-a.json'), '{"D":{"oynanmis":1}}')
    expect(kos(['--kaynak', a, '--hedef', h, '--kilit']).kod).toBe(1)
  })
  it('KAYNAK.json\'da hedef dışına çıkan yol (..) varsa yenileme ve kilit KIRMIZI (çıkış 1), hiçbir şey silinmez', () => {
    const { a, h, d } = kur()
    kos(['--kaynak', a, '--hedef', h, '--surum', 'test-1', '--yaz'])
    writeFileSync(join(d, 'dokunulmaz.json'), '{}')
    const yol = join(h, 'KAYNAK.json')
    const k = JSON.parse(readFileSync(yol, 'utf8'))
    k.dosyalar['icerik/../../dokunulmaz.json'] = 'x'
    writeFileSync(yol, JSON.stringify(k))
    expect(kos(['--kaynak', a, '--hedef', h, '--surum', 'test-2', '--yaz']).kod).toBe(1)
    expect(kos(['--kaynak', a, '--hedef', h, '--kilit']).kod).toBe(1)
    expect(existsSync(join(d, 'dokunulmaz.json'))).toBe(true)
  })
  it('yenilemede kaynaktan kalkan dosya hedeften de kalkar (yalnız KAYNAK.json da yazılı olanlar)', () => {
    const { a, h } = kur()
    kos(['--kaynak', a, '--hedef', h, '--surum', 'test-1', '--yaz'])
    writeFileSync(join(h, 'baska.txt'), 'dokunulmaz')
    writeFileSync(join(a, 'icerik', 'aile', 'y.en.json'), '{}')
    kos(['--kaynak', a, '--hedef', h, '--surum', 'test-2', '--yaz'])
    expect(existsSync(join(h, 'icerik', 'aile', 'y.en.json'))).toBe(true)
    writeFileSync(join(a, 'icerik', 'aile', 'x.en.json'), '{"degisti":1}')
    expect(planla(a).kopya).toContain('icerik/aile/x.en.json')
  })
})
