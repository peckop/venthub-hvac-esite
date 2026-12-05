// @vitest-environment node
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * INV-BELLEK-YOKLAMA-1 · "3 GB üstü tek süreç / boş bellek az" satırı (Ops emri 2026-09-25).
 *
 * Ölçülen vaka: 31,8 GB'ın 0,7 GB'ı boştu, iki tsserver 7,3 GB tutuyordu ve hiçbir yüzey
 * göstermiyordu. Satır EŞİKLİDİR: sağlıklı hâlde susar. Ayırt edici çiftler: eşiğin altı SESSİZ,
 * üstü KONUŞUR; taze önbellek ölçümü söyler, bayat önbellek "ölçülemedi" der.
 */

interface Surec {
  pid: number
  ad: string
  mb: number
  ipucu: string
}
interface Onbellek {
  ts: number
  bosMb: number
  commitMb?: number
  commitToplamMb?: number
  surecler: Surec[]
}
interface Yoklama {
  satir: (ob: Onbellek | null, simdi: number, yasiyor?: (pid: number) => boolean) => string | null
  ipucu: (komut: string) => string
  pidYasiyor: (pid: number) => boolean
  dar: (ob: Onbellek | null, simdi: number, yasiyor?: (pid: number) => boolean) => boolean
}

/** Fikstür süreçleri gerçek değil; canlılığı test açıkça söyler. */
const HEPSI_YASIYOR = (): boolean => true

const KANCA = path.resolve(process.cwd(), '.claude', 'hooks', 'bellek-yoklama.cjs')
const by = createRequire(import.meta.url)(KANCA) as Yoklama
const SIMDI = Date.parse('2026-09-25T11:30:00Z')
const surec = (mb: number, ipucu = ''): Surec => ({ pid: 1234, ad: 'node', mb, ipucu })

describe('INV-BELLEK-YOKLAMA-1: bellek satırı eşikli ve ayırt edici', () => {
  it('sağlıklı hâlde SESSİZ; 3 GB üstü tek süreçte KONUŞUR ve süreci adıyla söyler', () => {
    const saglikli = { ts: SIMDI - 60_000, bosMb: 8000, surecler: [surec(2900)] }
    expect(by.satir(saglikli, SIMDI, HEPSI_YASIYOR)).toBeNull()

    const sisik = { ts: SIMDI - 60_000, bosMb: 8000, surecler: [surec(3551, 'agent-a896 tsserver.js')] }
    const s = by.satir(sisik, SIMDI, HEPSI_YASIYOR)
    expect(s).toMatch(/^⚠BELLEK: /)
    expect(s).toMatch(/3,0 GB ustu \(ozel bellek\): node 1234 3,5 GB \(agent-a896 tsserver\.js\)/)
  })

  it('boş bellek 2 GB altındaysa büyük süreç olmasa da KONUŞUR; 2 GB üstünde susar', () => {
    expect(by.satir({ ts: SIMDI, bosMb: 700, surecler: [surec(900)] }, SIMDI, HEPSI_YASIYOR)).toMatch(/bos 0,7 GB/)
    expect(by.satir({ ts: SIMDI, bosMb: 2100, surecler: [surec(900)] }, SIMDI, HEPSI_YASIYOR)).toBeNull()
  })

  /**
   * ⭐İLK GÜN VAKASI (2026-09-25): 58400 kapatıldıktan sonra önbellek 10 dk boyunca onu
   * göstermeye devam etti ve üç pencere aynı bayat uyarıyı Ops'a ayrı ayrı bildirdi.
   * Ayırt edici çift: aynı önbellek, süreç yaşıyorsa KONUŞUR, ölmüşse SUSAR.
   */
  it('gösterilen büyük süreç ölmüşse satır SUSAR (bayat alarm yok); yaşıyorsa konuşur', () => {
    const ob = { ts: SIMDI - 60_000, bosMb: 1500, surecler: [surec(3100, 'agent-a435 tsserver.js')] }
    expect(by.satir(ob, SIMDI, HEPSI_YASIYOR)).toMatch(/node 1234 3,0 GB/)
    expect(by.satir(ob, SIMDI, () => false), 'ölü süreç için uyarı verildi').toBeNull()
  })

  /**
   * ⭐2026-09-27 VAKASI: tsserver 32060 working set 4,4 GB, ÖZEL bellek 15,7 GB idi (dakikada
   * ~120 MB büyüyordu); sanal bellek 49,3/63,7 GB. Working set'e bakan satır sızıntıyı küçük
   * gösterdi, makine riskini hiç söylemedi. Ayırt edici çift: commit %85 altı SESSİZ, üstü KONUŞUR.
   */
  it('sanal bellek (commit) %85 üstünde büyük süreç olmasa da KONUŞUR; altında susar', () => {
    const ob = (commitMb: number) => ({ ts: SIMDI, bosMb: 8000, commitMb, commitToplamMb: 65_000, surecler: [surec(900)] })
    expect(by.satir(ob(50_000), SIMDI, HEPSI_YASIYOR)).toBeNull()
    expect(by.satir(ob(58_000), SIMDI, HEPSI_YASIYOR)).toMatch(/SANAL BELLEK 56,6\/63,5 GB \(%89\)/)
  })

  it('ölçüm süreçleri ÖZEL belleğe göre sıralar ve okur (working set sızıntıyı gizler)', () => {
    const kaynak = fs.readFileSync(KANCA, 'utf8')
    expect(kaynak).toMatch(/Sort-Object PrivatePageCount -Descending/)
    expect(kaynak).toMatch(/Number\(s\.PrivatePageCount\)/)
    expect(kaynak, 'working set ölçüte geri döndü').not.toMatch(/WorkingSetSize/)
  })

  it('gerçek canlılık kontrolü: kendi süreci YAŞIYOR, kullanılmayan numara ÖLÜ', () => {
    expect(by.pidYasiyor(process.pid)).toBe(true)
    expect(by.pidYasiyor(2_147_483_000)).toBe(false)
  })

  it('bayat önbellek (60 dk üstü) sessiz kalmaz: OLCULEMEDI der; önbellek yoksa satır yok', () => {
    expect(by.satir({ ts: SIMDI - 61 * 60_000, bosMb: 8000, surecler: [] }, SIMDI, HEPSI_YASIYOR)).toMatch(/OLCULEMEDI/)
    expect(by.satir(null, SIMDI)).toBeNull()
  })

  it('ipucu kimlik taşımaz: yalnız ağaç adı ve betik adı', () => {
    const k = String.raw`"C:\Program Files\nodejs\node.exe" c:\tmp\vh-altyapi-yan\node_modules\typescript\lib\tsserver.js --x`
    expect(by.ipucu(k)).toBe('vh-altyapi-yan tsserver.js')
    const w = String.raw`node D:\ev\birisi\repo\.claude\worktrees\agent-a89\node_modules\typescript\lib\tsserver.js`
    expect(by.ipucu(w)).toBe('agent-a89 tsserver.js')
    expect(by.ipucu(w)).not.toMatch(/birisi/)
  })

  it('arka plan ölçümü pencere açmaz (windowsHide) ve kaynakta kullanıcı yolu yok', () => {
    const kaynak = fs.readFileSync(KANCA, 'utf8')
    // REC-415: kopuk başlatma ortak başlatıcıdan geçer (windowsHide + gizli konsol ön yüklemesi orada);
    // powershell'i çağıran execFileSync kendi windowsHide'ını da taşır
    expect(kaynak, 'kopuk başlatma kopukBaslat ile').toMatch(/kopukBaslat\(/)
    expect(kaynak.match(/windowsHide:\s*true/g)?.length ?? 0, 'execFileSync gizli olmalı').toBeGreaterThanOrEqual(1)
    expect(/[A-Za-z]:[\\/]Users[\\/]/.test(kaynak)).toBe(false)
  })

  it.skipIf(process.platform !== 'win32')(
    'arka plan ölçümü yalnız gerçek oturum kimliğiyle başlar (test girdisi makineyi yormaz)',
    () => {
      const dizin = fs.mkdtempSync(path.join(os.tmpdir(), 'bellek-yoklama-'))
      const onbellek = path.join(dizin, 'bellek.json')
      const kos = (sid: string) =>
        spawnSync(process.execPath, [path.resolve(process.cwd(), '.claude', 'hooks', 'defter-tazelik-satiri.cjs')], {
          input: JSON.stringify({ session_id: sid }),
          encoding: 'utf8',
          env: { ...process.env, VENTHUB_BELLEK_ONBELLEK: onbellek },
        })
      kos('test1234')
      expect(fs.existsSync(onbellek + '.kilit'), 'test kimliği arka plan ölçümü başlattı').toBe(false)
      kos('dddddddd-7777-4777-8777-777777777777')
      expect(
        fs.existsSync(onbellek + '.kilit') || fs.existsSync(onbellek),
        'gerçek oturum kimliğinde ölçüm başlamadı — satır hiç tazelenmez',
      ).toBe(true)
    },
    30_000,
  )

  it('defter-tazelik-satiri kancası bloğu çağırıyor (bağlanmamış kanca yoktur)', () => {
    const k = fs.readFileSync(path.resolve(process.cwd(), '.claude', 'hooks', 'defter-tazelik-satiri.cjs'), 'utf8')
    expect(k).toMatch(/require\(path\.join\(__dirname, 'bellek-yoklama\.cjs'\)\)/)
    expect(k).toMatch(/gerekirseTazele\(/)
  })
})

describe('ARC-343 takibi: dar() süreç ve ölü pid kolları', () => {
  const ob = { ts: SIMDI, bosMb: 8000, surecler: [surec(3100)] }

  it('3 GB üstü YAŞAYAN süreç darlıktır; süreç ölmüşse ölçüm geçersizdir', () => {
    expect(by.dar(ob, SIMDI, HEPSI_YASIYOR)).toBe(true)
    expect(by.dar(ob, SIMDI, () => false)).toBe(false)
    expect(by.dar({ ...ob, surecler: [surec(2900)] }, SIMDI, HEPSI_YASIYOR)).toBe(false)
  })
})
