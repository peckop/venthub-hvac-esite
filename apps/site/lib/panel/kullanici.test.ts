import { describe, expect, it } from 'vitest'
import { sahteVeritabani } from '@/lib/hesap/test-destek'
import { panelKullanicisi } from './kullanici'

/** Oturum kullanıcısı SAHTEDİR (uydurma kişi); getUser bu kullanıcıyla döner. */
function panelde(kullanici: { id: string; email?: string; user_metadata?: Record<string, unknown> } | null) {
  return panelKullanicisi(sahteVeritabani({ kullanici }).istemci)
}

describe('panel kullanıcısı (avatar ve hesap menüsü)', () => {
  it('ad varsa harf adın tek kuralından (ilk + son kelime), görünen ad adın kendisi', async () => {
    expect(await panelde({ id: 'u1', email: 'ornek.kisi@venthub.test', user_metadata: { full_name: 'Ayşe Yılmaz' } })).toEqual({ harf: 'AY', ad: 'Ayşe Yılmaz' })
    expect(await panelde({ id: 'u1', email: 'ornek.kisi@venthub.test', user_metadata: { full_name: 'Ayşe Nur Kaya' } })).toEqual({ harf: 'AK', ad: 'Ayşe Nur Kaya' })
    expect(await panelde({ id: 'u1', email: 'ornek.kisi@venthub.test', user_metadata: { full_name: 'Mert' } })).toEqual({ harf: 'ME', ad: 'Mert' })
  })

  it('full_name yoksa name okunur; ad yoksa e-postanın KENDİSİ ad olur ve harf tek harftir', async () => {
    expect(await panelde({ id: 'u1', email: 'x@venthub.test', user_metadata: { name: 'ilker şahin' } })).toEqual({ harf: 'İŞ', ad: 'ilker şahin' })
    expect(await panelde({ id: 'u1', email: 'ornek.kisi@venthub.test' })).toEqual({ harf: 'O', ad: 'ornek.kisi@venthub.test' })
    expect(await panelde({ id: 'u1', email: 'ışık@venthub.test', user_metadata: { full_name: '  ' } })).toEqual({ harf: 'I', ad: 'ışık@venthub.test' })
  })

  it('ad düz metin basılır: denetim, yön ve görünmez karakterler atılır, uzunluk sınırlanır', async () => {
    expect(await panelde({ id: 'u1', email: 'x@venthub.test', user_metadata: { full_name: '\u202eAli\u0007  \u2060Veli\n' } })).toEqual({ harf: 'AV', ad: 'Ali Veli' })
    const uzun = await panelde({ id: 'u1', email: 'x@venthub.test', user_metadata: { full_name: `Ali ${'v'.repeat(500)}` } })
    expect(Array.from(uzun?.ad ?? '').length).toBe(120)
    expect(uzun?.harf).toBe('AV')
    const html = await panelde({ id: 'u1', email: 'x@venthub.test', user_metadata: { full_name: '<img src=x onerror=1> Veli' } })
    expect(html?.ad).toBe('<img src=x onerror=1> Veli')
  })

  it('ad yalnız gösterimdir: user_metadata içindeki rol/kiracı iddiası sonuca girmez', async () => {
    const sonuc = await panelde({ id: 'u1', email: 'x@venthub.test', user_metadata: { full_name: 'Ali Veli', role: 'super_admin', tenant_id: 't-1' } })
    expect(Object.keys(sonuc ?? {}).sort()).toEqual(['ad', 'harf'])
  })

  it('oturum yoksa, ne ad ne e-posta varsa ya da ağ hatasında undefined; yalnız ad varsa yine çizilir', async () => {
    expect(await panelde(null)).toBeUndefined()
    expect(await panelde({ id: 'u1' })).toBeUndefined()
    expect(await panelde({ id: 'u1', user_metadata: { full_name: 'Ali Veli' } })).toEqual({ harf: 'AV', ad: 'Ali Veli' })
    const ag = sahteVeritabani({ oturumHatasi: { name: 'AuthRetryableFetchError', message: 'ağ' } })
    expect(await panelKullanicisi(ag.istemci)).toBeUndefined()
  })
})
