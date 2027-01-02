import fs from 'node:fs'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

/** INV-KART-KAPAT-OTOMATIK-1 (ARC-443): birleşen PR'ın kartı ritüelce kapanır; şüphede kapanmaz, hata birleşmeyi bozmaz. */
const MODUL = path.resolve(__dirname, '../../../scripts/board/kart-kapat-otomatik.cjs')
const { kapat: kapatGercek, kapatTekrarli, kapiReddi, suruyorMu, isaretKapisi, mcpIstemci } = createRequire(import.meta.url)(MODUL) as {
  kapatTekrarli: (g: { pr: string; govde: string; depo: string; uret: () => Istemci & { kapat?: () => void }; bekleyen?: string; deneme?: number; bekle?: (ms: number) => Promise<void>; kapi?: (y: unknown) => string | null }) => Promise<string[]>
  kapat: (g: { pr: string; govde: string; depo: string; istemci: Istemci; bekleyen?: string; kapi?: (y: unknown) => string | null }) => Promise<string[]>
  kapiReddi: (y: unknown, o: { kok: string }) => string | null
  suruyorMu: (g: string, no: string) => boolean
  isaretKapisi: unknown
  mcpIstemci: (o: { cfg: { command: string; args: string[] }; zamanAsimi?: number }) => Istemci & { kapat: () => void }
}
type Istemci = { cagir: (arac: string, girdi: Record<string, unknown>) => Promise<Record<string, unknown>> }

// Varsayılan sahte kapı geçirir: gerçek kancalar gerçek Kanban veritabanını okur, testte koşmaz (kapiReddi ayrı sınanır).
const kapat = (g: Parameters<typeof kapatGercek>[0]) => kapatGercek({ kapi: () => null, ...g })
const DEPO = 'peckop/venthub-hvac-esite'
const KART = { id: 'k1', title: 'ARC-9 · deneme', columnId: 'backlog', status: 'pending', successCriteria: [] as Array<Record<string, unknown>> }

function sahte(kart: Record<string, unknown> | null, verdict = 'passed') {
  const cagrilar: string[] = []
  const istemci: Istemci = {
    async cagir(arac, girdi) {
      cagrilar.push(`${arac}:${String(girdi.action)}`)
      if (girdi.action === 'search_tasks') return { tasks: kart ? [{ board: { id: 'p1' }, task: kart }] : [] }
      if (girdi.action === 'verify_completion') return { verdict }
      return { ok: true }
    },
  }
  return { istemci, cagrilar }
}
const bekleyenDosya = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'kk-')), 'b.jsonl')

describe('INV-KART-KAPAT-OTOMATIK-1 · birleşen PR kartı kapatır', () => {
  it('tek kartlı PR: add_check → verify_completion → move_task, satır OTOMATİK kapatıldı', async () => {
    const { istemci, cagrilar } = sahte(KART)
    const s = await kapat({ pr: '10', govde: 'Kanban: ARC-9 (kapatır)', depo: DEPO, istemci })
    expect(cagrilar).toEqual(['kanban_read:search_tasks', 'kanban_manage:add_check', 'kanban_manage:verify_completion', 'kanban_manage:move_task'])
    expect(s.join('\n')).toContain('ARC-9 OTOMATİK kapatıldı')
  })

  it('kartta PR dışında açık ölçüt varsa TAŞIMAZ ve ölçüt adını yazar', async () => {
    const { istemci, cagrilar } = sahte({ ...KART, successCriteria: [{ description: 'canlı ölçüm yapıldı', status: 'pending', notes: '' }] })
    const s = await kapat({ pr: '10', govde: 'Kanban: ARC-9 (kapatır)', depo: DEPO, istemci })
    expect(cagrilar).toEqual(['kanban_read:search_tasks'])
    expect(s.join('\n')).toContain('canlı ölçüm yapıldı')
  })

  it('ARC-443: kartta bekleyen MAKİNE ölçütü (file_exists) kapatmayı baştan engellemez, verify karar verir; düşerse kart taşınmaz', async () => {
    const kartF = { ...KART, successCriteria: [{ description: 'sayfa var', type: 'file_exists', status: 'pending', notes: 'apps/x.tsx' }] }
    const gec = sahte(kartF)
    const s = await kapat({ pr: '10', govde: 'Kanban: ARC-9 (kapatır)', depo: DEPO, istemci: gec.istemci })
    expect(gec.cagrilar).toContain('kanban_manage:move_task')
    expect(s.join('\n')).toContain('OTOMATİK kapatıldı')
    const dus = sahte(kartF, 'failed')
    const s2 = await kapat({ pr: '10', govde: 'Kanban: ARC-9 (kapatır)', depo: DEPO, istemci: dus.istemci, bekleyen: bekleyenDosya() })
    expect(dus.cagrilar).not.toContain('kanban_manage:move_task')
    expect(s2.join('\n')).toContain('KAPANMADI')
    // manual (ya da tipsiz) açık ölçüt hâlâ engeller
    const man = sahte({ ...KART, successCriteria: [{ description: 'Recep onayı', type: 'manual', status: 'pending', notes: '' }] })
    await kapat({ pr: '10', govde: 'Kanban: ARC-9 (kapatır)', depo: DEPO, istemci: man.istemci })
    expect(man.cagrilar).toEqual(['kanban_read:search_tasks'])
  })

  it('ARC-458: verify_completion domainCall zaman aşımı verirse BİR kez bekleyip yeniden dener; kalıcı hatada kapanmaz, kalıcı olmayan hata yeniden denenmez', async () => {
    let verify = 0
    const beklemeler: number[] = []
    const zaman: Istemci = {
      async cagir(_arac, girdi) {
        if (girdi.action === 'search_tasks') return { tasks: [{ board: { id: 'p1' }, task: KART }] }
        if (girdi.action === 'verify_completion' && ++verify === 1) throw new Error('{"ok":false,"error":{"code":"UNAVAILABLE","message":"[UNAVAILABLE] Request domainCall timed out"}}')
        if (girdi.action === 'verify_completion') return { verdict: 'passed' }
        return { ok: true }
      },
    }
    const s = await kapatGercek({ pr: '10', govde: 'Kanban: ARC-9 (kapatır)', depo: DEPO, istemci: zaman, kapi: () => null, bekle: async (ms: number) => { beklemeler.push(ms) } } as never)
    expect(s.join('\n')).toContain('OTOMATİK kapatıldı')
    expect(verify).toBe(2)
    expect(beklemeler).toEqual([45000])
    // iki kez zaman aşımı → ikinci hata dışarı, kart kapanmaz
    let n = 0
    const hep: Istemci = { async cagir(_arac, girdi) { if (girdi.action === 'search_tasks') return { tasks: [{ board: { id: 'p1' }, task: KART }] }; if (girdi.action === 'verify_completion') { n++; throw new Error('[UNAVAILABLE] Request domainCall timed out') } return { ok: true } } }
    const s2 = await kapatGercek({ pr: '10', govde: 'Kanban: ARC-9 (kapatır)', depo: DEPO, istemci: hep, kapi: () => null, bekleyen: bekleyenDosya(), bekle: async () => {} } as never)
    expect(n).toBe(2)
    expect(s2.join('\n')).toContain('KAPANMADI')
    // başka hata (ör. ENOSPC) bekleme/yeniden deneme üretmez
    let m = 0
    const baska: Istemci = { async cagir(_arac, girdi) { if (girdi.action === 'search_tasks') return { tasks: [{ board: { id: 'p1' }, task: KART }] }; if (girdi.action === 'verify_completion') { m++; throw new Error('ENOSPC') } return { ok: true } } }
    await kapatGercek({ pr: '10', govde: 'Kanban: ARC-9 (kapatır)', depo: DEPO, istemci: baska, kapi: () => null, bekleyen: bekleyenDosya(), bekle: async () => { throw new Error('beklenmemeli') } } as never)
    expect(m).toBe(1)
  })

  it('aynı PR için daha önce eklenmiş ölçüt (pending) engel sayılmaz', async () => {
    const { istemci, cagrilar } = sahte({ ...KART, successCriteria: [{ description: 'PR 10', status: 'pending', notes: `gh api repos/${DEPO}/pulls/10/merge` }] })
    await kapat({ pr: '10', govde: 'Kanban: ARC-9 (kapatır)', depo: DEPO, istemci })
    expect(cagrilar).toContain('kanban_manage:move_task')
  })

  it('(sürüyor) yazılıysa Kanban\'a hiç dokunmaz', async () => {
    const { istemci, cagrilar } = sahte(KART)
    const s = await kapat({ pr: '10', govde: 'Kanban: ARC-9 (sürüyor)', depo: DEPO, istemci })
    expect(cagrilar).toEqual([])
    expect(s.join('\n')).toContain('sürüyor')
    expect(suruyorMu('Kanban: ARC-9 (suruyor)', 'ARC-9')).toBe(true)
    expect(suruyorMu('Kanban: ARC-9', 'ARC-9')).toBe(false)
    expect(suruyorMu('Kanban: ARC-8 (sürüyor)', 'ARC-9')).toBe(false)
  })

  it('birden çok kart / kartsız PR: karar verilmez, eski satır, Kanban\'a dokunulmaz', async () => {
    const { istemci, cagrilar } = sahte(KART)
    expect((await kapat({ pr: '10', govde: 'Kanban: ARC-9, ARC-10', depo: DEPO, istemci })).join('\n')).toContain('BIRDEN COK')
    expect((await kapat({ pr: '10', govde: 'gövde', depo: DEPO, istemci })).join('\n')).toContain('bulunamadi')
    expect(cagrilar).toEqual([])
  })

  it('zaten Done kart: dokunmaz', async () => {
    const { istemci, cagrilar } = sahte({ ...KART, columnId: 'done', status: 'completed' })
    expect((await kapat({ pr: '10', govde: 'Kanban: ARC-9 (kapatır)', depo: DEPO, istemci })).join('\n')).toContain('zaten Done')
    expect(cagrilar).toEqual(['kanban_read:search_tasks'])
  })

  it('denetçi O1/O2/D1: arama 50 sonuç ister; aynı numaralı iki kart taşınmaz; sayısal olmayan PR eski satıra düşer; kapı reddinde bekleyen satırı verify yazıldığını söyler', async () => {
    const istekler: Array<Record<string, unknown>> = []
    const iki: Istemci = {
      async cagir(arac, girdi) {
        istekler.push(girdi)
        if (girdi.action === 'search_tasks') return { tasks: [{ board: { id: 'p1' }, task: KART }, { board: { id: 'p2' }, task: { ...KART, id: 'k2' } }] }
        return { ok: true }
      },
    }
    const f = bekleyenDosya()
    const s = await kapat({ pr: '10', govde: 'Kanban: ARC-9 (kapatır)', depo: DEPO, istemci: iki, bekleyen: f })
    expect(istekler[0].limit).toBe(50)
    expect(s.join('\n')).toContain('birden çok kartla eşleşti')
    expect(istekler.map((i) => i.action)).toEqual(['search_tasks'])
    expect((await kapat({ pr: 'https://x/pull/10', govde: 'Kanban: ARC-9 (kapatır)', depo: DEPO, istemci: iki })).join('\n')).toContain('birlesti. Kartin BITIS maddesi')
    const g = bekleyenDosya()
    const { istemci } = sahte(KART)
    await kapat({ pr: '10', govde: 'Kanban: ARC-9 (kapatır)', depo: DEPO, istemci, bekleyen: g, kapi: () => 'kapı reddetti' })
    expect(fs.readFileSync(g, 'utf8')).toContain('verify raporu yazıldı')
  })

  it('OPS kararı B: işaretsiz ya da çift işaretli PR kartı KAPATMAZ (eski hatırlatma satırı, Kanban\'a dokunulmaz)', async () => {
    for (const govde of ['Kanban: ARC-9', 'Kanban: ARC-9 (kapatır) (sürüyor)']) {
      const { istemci, cagrilar } = sahte(KART)
      const s = await kapat({ pr: '10', govde, depo: DEPO, istemci })
      expect(cagrilar, govde).toEqual([])
      expect(s.join('\n'), govde).toContain('birlesti. Kartin BITIS maddesi')
    }
  })

  it('isaretKapisi: tek kartlı PR işaretsizse DUR (iki seçeneği söyler); (kapatır)/(kapatir)/(sürüyor) geçer; kartsız, çok kartlı, dependabot bugünkü davranışta', () => {
    const k = (g: string, yazar = 'peckop', dal = 'arac/x') => (isaretKapisi as (a: string, b: string, c: string) => { dur: boolean; mesaj?: string })(g, yazar, dal)
    const dur = k('Kanban: ARC-9')
    expect(dur.dur).toBe(true)
    expect(dur.mesaj).toContain('(kapatır)')
    expect(dur.mesaj).toContain('(sürüyor)')
    expect(k('Kanban: ARC-9 (kapatır) (sürüyor)').dur).toBe(true)
    for (const g of ['Kanban: ARC-9 (kapatır)', 'Kanban: ARC-9 (kapatir)', '> Kanban: `ARC-9` (Kapatır)', 'Kanban: ARC-9 (sürüyor)', 'Kanban: ARC-9 (suruyor)']) expect(k(g).dur, g).toBe(false)
    expect(k('gövde, kart yok').dur).toBe(false)
    expect(k('Kanban: ARC-9, ARC-10').dur).toBe(false)
    expect(k('Kanban: ARC-9', 'app/dependabot').dur).toBe(false)
    expect(k('Kanban: ARC-9', 'peckop', 'dependabot/npm_and_yarn/x').dur).toBe(false)
    expect(k('Kanban: ARC-1 (kapatır)\nKanban: ARC-9').dur).toBe(false) // iki kart: bugünkü davranış
    expect(k('Kanban: ARC-9 (kapatır)').dur).toBe(false)
  })

  it('merge-ritueli: işaret kapısı --merge dalında, gh pr merge\'den ÖNCE ve kapalı düşer (gövde okunamazsa dur)', () => {
    const rit = fs.readFileSync(path.resolve(__dirname, '../../../scripts/hijyen/merge-ritueli.cjs'), 'utf8')
    const kapi = rit.indexOf('isaretKapisi(')
    expect(kapi).toBeGreaterThan(0)
    expect(kapi).toBeLessThan(rit.indexOf("['pr', 'merge'"))
    expect(rit.slice(rit.lastIndexOf('if (MERGE) {', kapi), kapi + 1700)).toMatch(/gövdesi okunamadı[\s\S]*process\.exit\(1\)/)
    // Güvenlik taraması: require edilen kardeş modüller birleştirmeden ÖNCE origin/master ile eşlenir (kapı, değiştirilmiş modülle açılamaz).
    const mod = rit.slice(rit.lastIndexOf('if (MERGE) {', kapi), kapi)
    expect(mod).toMatch(/kart-kapat-otomatik\.cjs[\s\S]*kart-kapat\.cjs/)
    expect(mod).toMatch(/git\(\['show', 'origin\/master:' \+ ortak\]\)/)
    expect(mod).toMatch(/KARDES MODUL[\s\S]*process\.exit\(1\)/)
    expect(mod.indexOf('KARDES MODUL')).toBeLessThan(mod.indexOf('pr\', \'view\', pr, \'--json\', \'body'))
  })

  it('KABLOLAMA (denetçi C): merge-ritueli --merge sonrası otomatik kapatmayı ayrı süreçte, zaman aşımıyla çağırır ve patlarsa eski hatırlatma satırına düşer', () => {
    const rit = fs.readFileSync(path.resolve(__dirname, '../../../scripts/hijyen/merge-ritueli.cjs'), 'utf8')
    const merge = rit.indexOf('MERGE YAPILDI (bu betik')
    const bolum = rit.slice(merge, rit.indexOf('ANA AĞAÇ İLERİ SARMA', merge))
    expect(bolum).toMatch(/kart-kapat-otomatik\.cjs/)
    expect(bolum).toMatch(/execFileSync\(process\.execPath[\s\S]*?timeout:\s*150000/)
    expect(bolum).toMatch(/catch \{ otomatik = '' \}/)
    expect(bolum).toMatch(/kartKapatSatirlari\(pr, (?:govde|pv\.body), depo(?:, pv\.title)?\)/)
    expect(bolum.indexOf('kart-kapat-otomatik.cjs')).toBeLessThan(bolum.indexOf('kartKapatSatirlari'))
  })

  it('HATA YOLLARI: kart yok, istemci patlar, verify passed değil → taşımaz, bekleyen listesine yazar, atmaz', async () => {
    for (const [kart, verdict, istemciHata] of [[null, 'passed', false], [KART, 'failed', false], [KART, 'passed', true]] as const) {
      const f = bekleyenDosya()
      const { istemci, cagrilar } = sahte(kart, verdict)
      const kir: Istemci = istemciHata ? { cagir: async () => { throw new Error('Kanban erişilemedi') } } : istemci
      const s = await kapat({ pr: '10', govde: 'Kanban: ARC-9 (kapatır)', depo: DEPO, istemci: kir, bekleyen: f })
      expect(s.join('\n')).toContain('OTOMATİK KAPANMADI')
      expect(cagrilar).not.toContain('kanban_manage:move_task')
      expect(fs.readFileSync(f, 'utf8')).toContain('"kart":"ARC-9"')
    }
  })

  it('KAPI PARİTESİ: Done kapısı reddederse move_task çağrılmaz, bekleyen listesine yazılır', async () => {
    const f = bekleyenDosya()
    const { istemci, cagrilar } = sahte(KART)
    const s = await kapat({ pr: '10', govde: 'Kanban: ARC-9 (kapatır)', depo: DEPO, istemci, bekleyen: f, kapi: () => 'done-kanit-kapisi.cjs reddetti: kanıt yok' })
    expect(cagrilar).not.toContain('kanban_manage:move_task')
    expect(s.join('\n')).toContain('Done kapısı geçirmedi')
    expect(fs.readFileSync(f, 'utf8')).toContain('kanıt yok')
  })

  it('kapiReddi: settings\'teki move_task kancalarını aynı yükle koşar; deny, çıkış 2, çökme ve zaman aşımı reddeder; temiz kanca geçirir', () => {
    const kok = fs.mkdtempSync(path.join(os.tmpdir(), 'kk-kok-'))
    fs.mkdirSync(path.join(kok, '.claude', 'hooks'), { recursive: true })
    const kanca = (ad: string, kod: string) => fs.writeFileSync(path.join(kok, '.claude', 'hooks', ad), `// move_task\n${kod}`)
    const ayar = (adlar: string[], matcher = 'mcp__wrongstack-kanban__kanban_manage') =>
      fs.writeFileSync(path.join(kok, '.claude', 'settings.json'), JSON.stringify({ hooks: { PreToolUse: [{ matcher, hooks: adlar.map((a) => ({ type: 'command', command: `node "\${CLAUDE_PROJECT_DIR:-.}/.claude/hooks/${a}"` })) }] } }))
    const yuk = { action: 'move_task', boardId: 'p', taskId: 't', targetColumnId: 'done' }
    kanca('temiz.cjs', 'process.exit(0)')
    kanca('deny.cjs', "console.log(JSON.stringify({hookSpecificOutput:{permissionDecision:'deny',permissionDecisionReason:'kanıt yok'}}))")
    kanca('iki.cjs', 'process.exit(2)')
    kanca('coker.cjs', 'process.exit(1)')
    kanca('yukle.cjs', "let t='';process.stdin.on('data',d=>t+=d).on('end',()=>{const g=JSON.parse(t);process.exit(g.tool_input.action==='move_task'&&g.tool_name==='mcp__wrongstack-kanban__kanban_manage'?0:1)})")
    ayar(['temiz.cjs', 'yukle.cjs'])
    expect(kapiReddi(yuk, { kok })).toBeNull()
    ayar(['temiz.cjs', 'deny.cjs'])
    expect(kapiReddi(yuk, { kok })).toContain('kanıt yok')
    ayar(['iki.cjs'])
    expect(kapiReddi(yuk, { kok })).toContain('iki.cjs reddetti')
    ayar(['coker.cjs'])
    expect(kapiReddi(yuk, { kok })).toContain('kapalı düşüldü')
    ayar(['deny.cjs'], 'Bash')
    expect(kapiReddi(yuk, { kok })).toBeNull()
    fs.writeFileSync(path.join(kok, '.claude', 'hooks', 'baska.cjs'), "console.log(JSON.stringify({hookSpecificOutput:{permissionDecision:'deny'}}))")
    ayar(['baska.cjs'])
    expect(kapiReddi(yuk, { kok })).toBeNull() // move_task'a bakmayan kanca (ör. add_task kapısı) taşıma kapısı sayılmaz
    fs.writeFileSync(path.join(kok, '.claude', 'hooks', 'vitrin.cjs'), "// doneIstegiMi ortak tanıyıcı\nconsole.log(JSON.stringify({hookSpecificOutput:{permissionDecision:'deny',permissionDecisionReason:'vitrin'}}))")
    ayar(['vitrin.cjs'])
    expect(kapiReddi(yuk, { kok })).toContain('vitrin') // vitrin-teslim-kapisi gibi doneIstegiMi kullanan kapı da koşar
  })

  it('vana VENTHUB_KART_KAPAT_OTOMATIK_KAPAT=1: eski hatırlatma satırı, Kanban\'a dokunulmaz', async () => {
    const { istemci, cagrilar } = sahte(KART)
    process.env.VENTHUB_KART_KAPAT_OTOMATIK_KAPAT = '1'
    try {
      const s = await kapat({ pr: '10', govde: 'Kanban: ARC-9 (kapatır)', depo: DEPO, istemci })
      expect(s.join('\n')).toContain('birlesti. Kartin BITIS maddesi')
      expect(cagrilar).toEqual([])
    } finally {
      delete process.env.VENTHUB_KART_KAPAT_OTOMATIK_KAPAT
    }
  })

  it('stdio istemcisi: initialize + tools/call JSON-RPC, sonuç metni JSON olarak çözülür', async () => {
    const sunucu = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'kk-srv-')), 'srv.cjs')
    fs.writeFileSync(sunucu, `
      let t = ''
      process.stdin.on('data', (d) => { t += d; let i; while ((i = t.indexOf('\\n')) >= 0) { const m = JSON.parse(t.slice(0, i)); t = t.slice(i + 1)
        if (m.id === undefined) continue
        const sonuc = m.method === 'initialize' ? { protocolVersion: '2024-11-05' } : { content: [{ type: 'text', text: JSON.stringify({ ok: true, echo: m.params.arguments }) }] }
        process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: m.id, result: sonuc }) + '\\n') } })
    `)
    const ist = mcpIstemci({ cfg: { command: process.execPath, args: [sunucu] }, zamanAsimi: 10000 })
    try {
      expect(await ist.cagir('kanban_read', { action: 'x' })).toEqual({ ok: true, echo: { action: 'x' } })
    } finally {
      ist.kapat()
    }
  })
})

describe('INV-KART-KAPAT-OTOMATIK-2 · ARC-449: sunucu geçici kapanırsa bir kez yeniden dener', () => {
  const DUSEN: Istemci = { cagir: () => Promise.reject(new Error('Kanban sunucusu kapandı: EADDRINUSE')) }
  const GOVDE = 'Kanban: ARC-9 (kapatır)'
  const bekle = () => Promise.resolve()
  it('ilk istemci düşer, ikincisi kapatır: satır OTOMATİK kapatıldı, bekleyen listesine ilk düşüş yazılmaz', async () => {
    const b = bekleyenDosya()
    const { istemci } = sahte(KART)
    const kuruldu: string[] = []
    const istemciler = [DUSEN, istemci]
    const s = await kapatTekrarli({ pr: '10', govde: GOVDE, depo: DEPO, bekleyen: b, bekle, kapi: () => null, uret: () => { kuruldu.push('x'); return istemciler.shift() as Istemci } })
    expect(s.join('\n')).toContain('OTOMATİK kapatıldı')
    expect(kuruldu).toHaveLength(2)
    expect(fs.existsSync(b)).toBe(false)
  })
  it('iki deneme de düşerse bekleyen listesine TEK kayıt yazılır ve sebep sunucu mesajını taşır', async () => {
    const b = bekleyenDosya()
    const s = await kapatTekrarli({ pr: '10', govde: GOVDE, depo: DEPO, bekleyen: b, bekle, kapi: () => null, uret: () => DUSEN })
    expect(s.join('\n')).toContain('OTOMATİK KAPANMADI')
    expect(s.join('\n')).toContain('EADDRINUSE')
    expect(fs.readFileSync(b, 'utf8').trim().split('\n')).toHaveLength(1)
  })
  it('düşme dışındaki sonuçta (ör. kart bulunamadı) yeniden denemez', async () => {
    let kurulan = 0
    const { istemci } = sahte(null)
    const b = bekleyenDosya()
    await kapatTekrarli({ pr: '10', govde: GOVDE, depo: DEPO, bekleyen: b, bekle, kapi: () => null, uret: () => { kurulan++; return istemci } })
    expect(kurulan).toBe(1)
    // denetçi E1: ilk denemede biten (düşme dışı) hatanın kaydı bekleyen listesine GEÇER
    const kayitlar = fs.readFileSync(b, 'utf8').trim().split('\n')
    expect(kayitlar).toHaveLength(1)
    expect(JSON.parse(kayitlar[0])).toMatchObject({ pr: '10', kart: 'ARC-9' })
  })
})
