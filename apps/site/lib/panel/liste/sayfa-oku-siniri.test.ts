// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'

import { pahaliEylemSiniriKur } from './pahali-eylem-siniri'
import { sayfaOkumaSiniri } from './sayfa-oku-siniri'

/** URN-438: sayfa okuma sınırı sarmalayıcısı. Saf: kimlik okuyucu ve sınır enjekte, ağ yok. */
const KIRACI = '11111111-1111-4111-8111-111111111111'
const AYAR = { kimlik: { pencereMs: 1000, azami: 1 }, 'disa-aktar': { pencereMs: 1000, azami: 1 }, 'sayfa-oku': { pencereMs: 1000, azami: 2, kilitli: false } } as const

describe('sayfaOkumaSiniri', () => {
  it('kabulde işe kiracı kimliği (sınırın doğruladığı) verilir ve sonuç tamam döner', async () => {
    const sinir = sayfaOkumaSiniri(async () => ({ kiraciId: KIRACI, aktorId: 'u1' }), pahaliEylemSiniriKur({ sinifAyarlari: AYAR }))
    const is = vi.fn(async (kiraci: string) => `okundu:${kiraci}`)
    expect(await sinir(is)).toEqual({ durum: 'tamam', deger: `okundu:${KIRACI}` })
  })

  it('azami dolunca cok-istek döner ve iş çağrılmaz', async () => {
    const sinir = sayfaOkumaSiniri(async () => ({ kiraciId: KIRACI, aktorId: 'u1' }), pahaliEylemSiniriKur({ sinifAyarlari: AYAR }))
    const is = vi.fn(async () => 1)
    await sinir(is)
    await sinir(is)
    expect(await sinir(is)).toEqual({ durum: 'cok-istek' })
    expect(is).toHaveBeenCalledTimes(2)
  })

  it('kimlik çözülemezse kimlik-yok döner, iş çağrılmaz ve sayaç yenmez', async () => {
    const kimlik = vi.fn(async () => ({ kiraciId: null, aktorId: null }))
    const sinir = sayfaOkumaSiniri(kimlik, pahaliEylemSiniriKur({ sinifAyarlari: AYAR }))
    const is = vi.fn(async () => 1)
    for (let i = 0; i < 5; i++) expect(await sinir(is)).toEqual({ durum: 'kimlik-yok' })
    expect(is).not.toHaveBeenCalled()
  })

  it('eş zamanlı iki okuma ikisi de geçer (kilitsiz)', async () => {
    const sinir = sayfaOkumaSiniri(async () => ({ kiraciId: KIRACI, aktorId: 'u1' }), pahaliEylemSiniriKur({ sinifAyarlari: AYAR }))
    const sonuclar = await Promise.all([sinir(async () => 'a'), sinir(async () => 'b')])
    expect(sonuclar.map((s) => s.durum)).toEqual(['tamam', 'tamam'])
  })
})
