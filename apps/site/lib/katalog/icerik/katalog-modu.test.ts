import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { KATALOG_ADI, katalogModuCoz, katalogModuHazirMi, katalogModuSayfalari } from './katalog-modu'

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

describe('katalog modu: 42 katalog (URN-354, şablonlu içe aktarma)', () => {
  const adlar = [...new Set(readdirSync(join(__dirname, 'katalog-modu')).map((f) => f.replace(/\.(tr|en)\.json$/, '')))].sort()

  it('her katalogun TR ve EN dosyası var, geçerli ad taşır ve veri okunur', async () => {
    expect(adlar).toHaveLength(42)
    expect(adlar.every((a) => KATALOG_ADI.test(a))).toBe(true)
    for (const ad of adlar) {
      const tr = await katalogModuSayfalari(ad, 'tr')
      const en = await katalogModuSayfalari(ad, 'en')
      expect(tr, ad + ' tr').not.toBeNull()
      expect(en, ad + ' en').not.toBeNull()
      expect(tr?.sayfalar.map((s) => s.no), ad).toEqual(en?.sayfalar.map((s) => s.no))
    }
  })

  it('her sayfanın zemini https://medya.venthub.com.tr/katalog/<ad>/z<no>.jpg ve her katalog hazırdır', async () => {
    let sayfa = 0
    for (const ad of adlar) {
      for (const dil of ['tr', 'en'] as const) {
        const v = await katalogModuSayfalari(ad, dil)
        expect(katalogModuHazirMi(v), ad + dil).toBe(true)
        for (const s of v?.sayfalar ?? []) {
          expect(s.zemin, ad).toBe(`https://medya.venthub.com.tr/katalog/${ad}/z${s.no}.jpg`)
          if (dil === 'tr') sayfa += 1
        }
      }
    }
    expect(sayfa).toBe(470)
  })

  it('geçersiz ya da yolu kaçıran katalog adı yüklenmez (null)', async () => {
    for (const ad of ['', '../x', 'Lineo', 'lineo/../ariett', 'olmayan-katalog']) expect(await katalogModuSayfalari(ad, 'tr')).toBeNull()
  })
})
