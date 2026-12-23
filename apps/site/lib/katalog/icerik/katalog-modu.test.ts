import { describe, expect, it } from 'vitest'
import { katalogModuCoz, katalogModuHazirMi, katalogModuSayfalari } from './katalog-modu'

describe('katalog modu verisi (KTL-213, lineo)', () => {
  it.each(['tr', 'en'] as const)('%s: sayfa numaraları artan ve tekil, her sayfada katman var, kaynak ve sürüm yazılı', async (dil) => {
    const v = await katalogModuSayfalari('lineo', dil)
    expect(v).not.toBeNull()
    expect(v?.dil).toBe(dil)
    expect(v?.sayfalar.length).toBe(17)
    const no = (v?.sayfalar ?? []).map((s) => s.no)
    expect(no).toEqual([...new Set(no)].sort((a, b) => a - b))
    expect((v?.sayfalar ?? []).every((s) => s.katman.length > 0)).toBe(true)
    expect(v?.surum).not.toBe('')
    expect(v?.kaynak).not.toBe('')
  })

  it('TR ve EN katmanı aynı sayfaları taşır ama yazıları ayrıdır (TR dosyası EN yazıyla dolmaz)', async () => {
    const tr = await katalogModuSayfalari('lineo', 'tr')
    const en = await katalogModuSayfalari('lineo', 'en')
    expect(tr?.sayfalar.map((s) => s.no)).toEqual(en?.sayfalar.map((s) => s.no))
    const yazilar = (v: typeof tr) => (v?.sayfalar ?? []).flatMap((s) => s.katman.map((o) => o[3])).join('|')
    expect(yazilar(tr)).not.toBe(yazilar(en))
  })

  it('zemin görseli yokken kip hazır değildir (düğme kapalı kalır); tüm sayfalarda https zemin varsa hazırdır', async () => {
    // KTL-245: 17 sayfanın hepsinde https zemin adresi var (z12 yayında, z13-z37 R2'ye yüklenince açılır); bu PR yükleme tamamlanmadan birleşmez.
    expect(katalogModuHazirMi(await katalogModuSayfalari('lineo', 'tr'))).toBe(true)
    expect(katalogModuHazirMi(await katalogModuSayfalari('lineo', 'en'))).toBe(true)
    expect(katalogModuHazirMi(null)).toBe(false)
    const tam = katalogModuCoz({ dil: 'tr', sayfalar: [{ no: 1, zemin: 'https://medya.venthub.com.tr/k/1.webp', katman: [] }, { no: 2, zemin: 'https://medya.venthub.com.tr/k/2.webp', katman: [] }] }, 'tr')
    expect(katalogModuHazirMi(tam)).toBe(true)
    const eksik = katalogModuCoz({ dil: 'tr', sayfalar: [{ no: 1, zemin: 'https://medya.venthub.com.tr/k/1.webp', katman: [] }, { no: 2, katman: [] }] }, 'tr')
    expect(katalogModuHazirMi(eksik)).toBe(false)
  })

  it('bozuk veri yarım çizilmez: yinelenen ya da azalan sayfa no, katmansız sayfa, başka dilin dosyası null; http zemin yok sayılır', () => {
    const k = (no: number) => ({ no, katman: [] })
    expect(katalogModuCoz({ dil: 'tr', sayfalar: [k(2), k(2)] }, 'tr')).toBeNull()
    expect(katalogModuCoz({ dil: 'tr', sayfalar: [k(3), k(2)] }, 'tr')).toBeNull()
    expect(katalogModuCoz({ dil: 'tr', sayfalar: [{ no: 1 }] }, 'tr')).toBeNull()
    expect(katalogModuCoz({ dil: 'en', sayfalar: [k(1)] }, 'tr')).toBeNull()
    expect(katalogModuCoz({ dil: 'tr', sayfalar: [] }, 'tr')).toBeNull()
    expect(katalogModuCoz(null, 'tr')).toBeNull()
    expect(katalogModuCoz({ dil: 'tr', sayfalar: [{ no: 1, zemin: 'http://x/1.webp', katman: [[1, 2, 3, 'a', 0, '#000', 0], ['bozuk']] }] }, 'tr')?.sayfalar[0]).toEqual({ no: 1, katman: [[1, 2, 3, 'a', 0, '#000', 0]] })
  })
})
