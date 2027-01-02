import { spawn } from 'node:child_process'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * INV-ARAC-KOD-DIZINI-1 · kod dizini tek seferlik yenileme betiği (ARC-196/ARC-208).
 *
 * Gerçek codebase-index-mcp AÇILMAZ (dizine yazmasın): ayrı bir sahte MCP süreci (stdio JSON-RPC) kullanılır.
 * Sabotaj kolları: araç hatası, süreç beklenmedik kapanışı, zaman aşımı → hiçbiri sessiz yeşil vermez.
 */
const req = createRequire(import.meta.url)
const BETIK = path.resolve(__dirname, '../../../tools/wrongstack-mcp/kod-dizini-yenile.cjs')
const M = req(BETIK) as {
  yenile: (p: {
    cli: string
    kok: string
    sureMs?: number
    calistir?: (kok: string, cli: string) => ReturnType<typeof spawn>
  }) => Promise<{
    onceki: { totalSymbols?: number } | null
    sonraki: { totalSymbols?: number } | null
    indeks: { filesIndexed?: number; errors?: unknown[] } | null
    sureMs: number
  }>
  ozet: (s: unknown) => string
  govde: (r: unknown) => unknown
  DIL_GRUPLARI: string[][]
}

/** Sahte MCP: `mod` ortam değişkeniyle davranışı seçilir. */
const SAHTE = `
let sayac = 0
let indeksCagri = 0
const mod = process.env.SAHTE_MOD || 'iyi'
let tampon = ''
process.stdin.on('data', (d) => {
  tampon += d
  let i
  while ((i = tampon.indexOf('\\n')) >= 0) {
    const m = JSON.parse(tampon.slice(0, i)); tampon = tampon.slice(i + 1)
    if (m.id == null) continue
    const yanit = (result) => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: m.id, result }) + '\\n')
    if (m.method === 'initialize') return yanit({ capabilities: {} })
    if (m.method === 'tools/call') {
      if (mod === 'sus') return
      if (mod === 'kapan') process.exit(3)
      const ad = m.params.name
      if (ad === 'codebase_stats') { sayac++; return yanit({ content: [{ type: 'text', text: JSON.stringify({ totalSymbols: sayac === 1 ? 100 : 900, totalFiles: 10, sizeBytes: 1048576, lastIndexed: 1789642878314, byLang: { ts: 100, md: 800 } }) }] }) }
      if (ad === 'codebase_index') {
        const BEKCI = { isError: true, content: [{ type: 'text', text: 'Index index exceeded its 240000ms watchdog timeout' }] }
        if (mod === 'index-sus') return
        if (mod === 'bekci-hep') return yanit(BEKCI)
        if (mod === 'bekci-bir-kez' && (++indeksCagri % 2) === 1) return yanit(BEKCI)
        if (mod === 'arac-hatasi') return yanit({ isError: true, content: [{ type: 'text', text: 'ENOSPC' }] })
        if (mod === 'json-degil') return yanit({ content: [{ type: 'text', text: 'dizin kilitli, sonra tekrar deneyin' }] })
        return yanit({ content: [{ type: 'text', text: JSON.stringify({ filesIndexed: 7, errors: [] }) }] })
      }
    }
  }
})
`

function sahteCalistir(mod: string) {
  const dizin = fs.mkdtempSync(path.join(os.tmpdir(), 'vh-kod-dizini-'))
  const dosya = path.join(dizin, 'sahte-mcp.cjs')
  fs.writeFileSync(dosya, SAHTE)
  return {
    dizin,
    calistir: () => spawn(process.execPath, [dosya], { stdio: ['pipe', 'pipe', 'pipe'], env: { ...process.env, SAHTE_MOD: mod } }),
  }
}

describe('INV-ARAC-KOD-DIZINI-1 · yenileme akışı (sahte MCP)', () => {
  it('önce stats → index (force YOK) → sonra stats; önce/sonra farkı ve süre döner', async () => {
    const s = sahteCalistir('iyi')
    const r = await M.yenile({ cli: 'x', kok: s.dizin, calistir: s.calistir })
    fs.rmSync(s.dizin, { recursive: true, force: true })
    expect(r.onceki?.totalSymbols).toBe(100)
    expect(r.sonraki?.totalSymbols).toBe(900)
    expect(r.indeks).toEqual({ filesIndexed: 7 * M.DIL_GRUPLARI.length, errors: [] })
    expect(r.sureMs).toBeGreaterThanOrEqual(0)
  })

  it('dil grupları: kodun asıl dillerini kapsar, tekrar yok, birden çok çağrı (240 sn bekçisi, ARC-310)', () => {
    const hepsi = M.DIL_GRUPLARI.flat()
    for (const d of ['ts', 'tsx', 'js', 'md', 'json', 'yaml', 'sql', 'py', 'css']) expect(hepsi).toContain(d)
    expect(new Set(hepsi).size).toBe(hepsi.length)
    expect(M.DIL_GRUPLARI.length).toBeGreaterThan(1)
  })

  it('SABOTAJ: araç hatası (isError) reddedilir — sessiz yeşil yok', async () => {
    const s = sahteCalistir('arac-hatasi')
    await expect(M.yenile({ cli: 'x', kok: s.dizin, calistir: s.calistir })).rejects.toThrow(/codebase_index.*ENOSPC/)
    fs.rmSync(s.dizin, { recursive: true, force: true })
  })

  it('ARC-457: sunucu bekçisi (240 sn) bir grubu keserse artımlı yeniden denenir ve yenileme tamamlanır', async () => {
    const s = sahteCalistir('bekci-bir-kez')
    const r = await M.yenile({ cli: 'x', kok: s.dizin, calistir: s.calistir })
    fs.rmSync(s.dizin, { recursive: true, force: true })
    expect(r.indeks).toEqual({ filesIndexed: 7 * M.DIL_GRUPLARI.length, errors: [] })
  })

  it('ARC-457: bekçi hep keserse 2 denemeden sonra reddedilir ve hata GRUBU ve denemeyi adıyla taşır', async () => {
    const s = sahteCalistir('bekci-hep')
    await expect(M.yenile({ cli: 'x', kok: s.dizin, calistir: s.calistir })).rejects.toThrow(
      /codebase_index \(ts,tsx,js,jsx\), deneme 2\/2: .*watchdog timeout/,
    )
    fs.rmSync(s.dizin, { recursive: true, force: true })
  })

  it('ARC-457: genel zaman aşımı sebebi sürmekte olan grubu ve denemeyi taşır; hata gerçek lastIndexed\'i taşır', async () => {
    const s = sahteCalistir('index-sus')
    const e = await M.yenile({ cli: 'x', kok: s.dizin, sureMs: 1500, calistir: s.calistir }).then(
      () => null,
      (x: Error & { sonDizinleme?: number }) => x,
    )
    fs.rmSync(s.dizin, { recursive: true, force: true })
    expect(e?.message).toMatch(/zaman aşımı.*son: ts,tsx,js,jsx deneme 1\/2/)
    expect(e?.sonDizinleme).toBe(1789642878314)
  })

  it('ARC-457: bekçi dışı hata yeniden DENENMEZ (ilk denemede reddedilir)', async () => {
    const s = sahteCalistir('arac-hatasi')
    await expect(M.yenile({ cli: 'x', kok: s.dizin, calistir: s.calistir })).rejects.toThrow(/deneme 1\/2: .*ENOSPC/)
    fs.rmSync(s.dizin, { recursive: true, force: true })
  })

  it('SABOTAJ: JSON olmayan index gövdesi başarı sayılmaz (yaş yanlışlıkla sıfırlanmasın)', async () => {
    const s = sahteCalistir('json-degil')
    await expect(M.yenile({ cli: 'x', kok: s.dizin, calistir: s.calistir })).rejects.toThrow(/sonuç okunamadı/)
    fs.rmSync(s.dizin, { recursive: true, force: true })
  })

  it('SABOTAJ: süreç yarıda kapanırsa reddedilir', async () => {
    const s = sahteCalistir('kapan')
    await expect(M.yenile({ cli: 'x', kok: s.dizin, calistir: s.calistir })).rejects.toThrow(/beklenmedik kapandı/)
    fs.rmSync(s.dizin, { recursive: true, force: true })
  })

  it('SABOTAJ: cevap vermeyen süreç zaman aşımıyla reddedilir ve ÖLDÜRÜLÜR', async () => {
    const s = sahteCalistir('sus')
    let surec: ReturnType<typeof spawn> | null = null
    const calistir = () => (surec = s.calistir())
    await expect(M.yenile({ cli: 'x', kok: s.dizin, sureMs: 400, calistir })).rejects.toThrow(/zaman aşımı/)
    await new Promise((r) => setTimeout(r, 300))
    expect(surec!.killed || surec!.exitCode !== null || surec!.signalCode !== null).toBe(true)
    fs.rmSync(s.dizin, { recursive: true, force: true })
  })
})

describe('INV-ARAC-KOD-DIZINI-1 · yardımcılar ve sözleşme', () => {
  it('ozet: sembol/dosya/MB/tarih; boş girdi "ölçülemedi"', () => {
    expect(M.ozet({ totalSymbols: 9, totalFiles: 2, sizeBytes: 2097152, lastIndexed: Date.UTC(2026, 9, 25, 10, 5) })).toBe(
      '9 sembol · 2 dosya · 2.0 MB · son dizinleme 2026-10-25 10:05',
    )
    expect(M.ozet(null)).toBe('ölçülemedi')
  })

  it('govde: JSON metni ayrıştırılır, bozuk/eksik null', () => {
    expect(M.govde({ content: [{ text: '{"a":1}' }] })).toEqual({ a: 1 })
    expect(M.govde({ content: [{ text: 'json degil' }] })).toBeNull()
    expect(M.govde(undefined)).toBeNull()
  })

  it('--kuru süreç açmadan plan yazar ve 0 çıkar', () => {
    const r = req('node:child_process').spawnSync(process.execPath, [BETIK, '--kuru'], { encoding: 'utf8' })
    expect(r.status).toBe(0)
    expect(r.stdout).toContain('--writable')
    expect(r.stdout).toContain('force yok')
  })

  it('kaynak sözleşmesi: force parametresi geçilmez, .mcp.json/ayar dosyasına yazılmaz', () => {
    const kaynak = fs.readFileSync(BETIK, 'utf8')
    expect(kaynak).not.toMatch(/force\s*:\s*true/)
    expect(kaynak).not.toMatch(/writeFileSync|appendFileSync|\.mcp\.json['"]\s*,\s*['"]w/)
  })
})

/**
 * INV-ARAC-KOD-DIZINI-2 · tam-dizin bekçisi (ARC-457, ölçüldü 2 Ocak 2027).
 * 1.7.0 her çağrıda seçilen dildeki TÜM dosyaları yeniden ayrıştırır: ts 2.760 dosya = 482 sn, md 2.474 = 277 sn; tek dil sabit 240 sn
 * bekçiyi aşar, dil bölmek çare değildir. Çözüm: yama bekçiyi ortam değişkeninden okutur, betik değişkeni verir, kilit ve toplam süre uyar.
 */
describe('INV-ARAC-KOD-DIZINI-2 · bekçi süresi yama + betik + kilit uyumu', () => {
  const KOK = path.resolve(__dirname, '../../..')
  const yamaDizin = path.join(KOK, 'tools', 'wrongstack-mcp', 'yamalar')
  const yamaAdi = fs.readdirSync(yamaDizin).find((d) => /^tools-\d+\.\d+\.\d+-tam-dizin-bekci-env\.patch$/.test(d))
  const T = req(path.join(KOK, 'scripts', 'hijyen', 'kod-dizini-tazelik.cjs')) as { KILIT_OMRU_MS: number }
  const B = M as unknown as { BEKCI_MS: number; SURE_DK: number }

  it('yama var ve bekçiyi ortamdan okutur; ortam yoksa eski 240 sn kalır (davranış, yamalı satır değerlendirilir)', () => {
    expect(yamaAdi).toBeTruthy()
    const yama = fs.readFileSync(path.join(yamaDizin, yamaAdi ?? ''), 'utf8')
    const satir = /^\+var DEFAULT_FULL_INDEX_TIMEOUT_MS = (.+);$/m.exec(yama)?.[1]
    expect(satir).toBeTruthy()
    const degerle = (env: string | undefined) => new Function('process', `return ${satir}`)({ env: env === undefined ? {} : { WRONGSTACK_FULL_INDEX_TIMEOUT_MS: env } })
    expect(degerle(undefined)).toBe(240000) // yamalı paket, değişken yokken eskisiyle aynı
    expect(degerle('')).toBe(240000)
    expect(degerle('abc')).toBe(240000) // bozuk değer sessizce kapanmaz, varsayılana düşer
    expect(degerle('1200000')).toBe(1200000)
  })

  it('betik bekçiyi sunucu sürecine env ile verir; süre sırası: ts(482 sn) < bekçi < toplam koşu < kilit ömrü', () => {
    const kaynak = fs.readFileSync(BETIK, 'utf8')
    expect(kaynak).toMatch(/env:\s*\{\s*\.\.\.process\.env,\s*WRONGSTACK_FULL_INDEX_TIMEOUT_MS:/)
    expect(B.BEKCI_MS).toBeGreaterThanOrEqual(2 * 482_000) // en ağır dilin iki katı
    expect(B.BEKCI_MS).toBeLessThan(B.SURE_DK * 60_000)
    expect(T.KILIT_OMRU_MS).toBeGreaterThan(B.SURE_DK * 60_000) // çalışan yenilemenin kilidi koşu bitmeden düşmesin
  })

  it('sabotaj: bekçi 240 sn kalsaydı ts tek başına kırmızı olurdu (ölçüm sabiti ile kıyas)', () => {
    const TS_OLCUM_MS = 482_000
    expect(240_000).toBeLessThan(TS_OLCUM_MS) // eski sabit yetmiyordu
    expect(B.BEKCI_MS).toBeGreaterThan(TS_OLCUM_MS)
  })
})
