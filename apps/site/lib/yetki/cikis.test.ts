import { describe, expect, it, vi } from 'vitest'

import { cikisYap, type CikisIstemcisi } from './cikis'

const KOK = 'https://yeni.venthub.com.tr'
const ADRES = `${KOK}/auth/signout`
const ic = (o: Record<string, string> = {}): Headers => new Headers({ origin: KOK, 'sec-fetch-site': 'same-origin', ...o })
const ADLAR = ['sb-abc-auth-token.0', 'sb-abc-auth-token.1']

function istemci(sonuc: () => Promise<{ error: unknown }>): CikisIstemcisi & { signOut: ReturnType<typeof vi.fn> } {
  const signOut = vi.fn(sonuc)
  return { auth: { admin: { signOut } }, signOut }
}

const girdi = (e: Partial<Parameters<typeof cikisYap>[0]> & Pick<Parameters<typeof cikisYap>[0], 'istemci'>) =>
  cikisYap({ basliklar: ic(), istekAdresi: ADRES, kapsam: null, dil: null, oturumCerezAdlari: ADLAR, erisimBelirteci: 'jwt-1', siteKoku: KOK, ...e })

describe('cikisYap', () => {
  it('aynı kaynaktan istek: local kapsamla çıkar, çerez adlarını silinecek olarak verir', async () => {
    const i = istemci(async () => ({ error: null }))
    const s = await girdi({ istemci: i })
    expect(s).toEqual({ tur: 'cikildi', kapsam: 'local', dil: 'tr', silinecek: ADLAR, sunucuIptali: true })
    expect(i.signOut).toHaveBeenCalledWith('jwt-1', 'local')
  })

  it('Origin yok, null ya da yabancı ise REDDEDİLİR ve oturuma hiç dokunulmaz', async () => {
    for (const basliklar of [new Headers(), new Headers({ origin: 'null' }), new Headers({ origin: 'https://kotu.example' }), ic({ 'sec-fetch-site': 'cross-site' })]) {
      const i = istemci(async () => ({ error: null }))
      expect(await girdi({ istemci: i, basliklar })).toEqual({ tur: 'reddedildi' })
      expect(i.signOut).not.toHaveBeenCalled()
    }
  })

  it('yalnız tam "global" değeri tüm cihazlar demektir; diğer her değer local', async () => {
    for (const [ham, beklenen] of [['global', 'global'], ['GLOBAL', 'local'], ['others', 'local'], ['', 'local'], [null, 'local']] as const) {
      const i = istemci(async () => ({ error: null }))
      const s = await girdi({ istemci: i, kapsam: ham })
      expect(s).toMatchObject({ kapsam: beklenen })
      expect(i.signOut).toHaveBeenCalledWith('jwt-1', beklenen)
    }
  })

  it('dil yalnız en ya da tr olur', async () => {
    const i = istemci(async () => ({ error: null }))
    expect(await girdi({ istemci: i, dil: 'en' })).toMatchObject({ dil: 'en' })
    expect(await girdi({ istemci: i, dil: 'https://kotu.example' })).toMatchObject({ dil: 'tr' })
  })

  it('global istenip sunucu iptali olmazsa çerezler SİLİNMEZ ve ayrı sonuç döner', async () => {
    for (const sonuc of [async () => ({ error: new Error('429') }), () => Promise.reject(new Error('ag'))]) {
      expect(await girdi({ istemci: istemci(sonuc), kapsam: 'global' })).toEqual({ tur: 'iptal-edilemedi', dil: 'tr' })
    }
  })

  it('local: oturum sunucuda zaten yoksa (session_not_found) çıkış başarılı sayılır', async () => {
    const i = istemci(async () => ({ error: { code: 'session_not_found', status: 403 } }))
    expect(await girdi({ istemci: i })).toMatchObject({ tur: 'cikildi', kapsam: 'local', sunucuIptali: true })
  })

  it('global + session_not_found: ölü çerezler silinir ama diğer cihazlar çıkarılmadı, yeniden giriş gerekir', async () => {
    const i = istemci(async () => ({ error: { code: 'session_not_found', status: 403 } }))
    expect(await girdi({ istemci: i, kapsam: 'global' })).toEqual({ tur: 'yeniden-giris-gerekli', dil: 'tr', silinecek: ADLAR })
  })

  it('global: oturum (belirteç) yoksa iptal edilemedi; local: belirteçsiz de çerezler silinir ve sunucuya gidilmez', async () => {
    const g = istemci(async () => ({ error: null }))
    expect(await girdi({ istemci: g, kapsam: 'global', erisimBelirteci: null })).toEqual({ tur: 'iptal-edilemedi', dil: 'tr' })
    expect(await girdi({ istemci: g, erisimBelirteci: null })).toMatchObject({ tur: 'cikildi', silinecek: ADLAR, sunucuIptali: false })
    expect(g.signOut).not.toHaveBeenCalled()
  })

  it('global: 401/403/404 gibi gerçek Auth hataları YUTULMAZ, iptal edilemedi sayılır', async () => {
    for (const durum of [401, 403, 404]) {
      const i = istemci(async () => ({ error: { status: durum } }))
      expect(await girdi({ istemci: i, kapsam: 'global' })).toEqual({ tur: 'iptal-edilemedi', dil: 'tr' })
    }
  })

  it('sunucu iptali hata verirse çıkış YİNE de tamamlanır (çerezler silinir), sunucuIptali false', async () => {
    const i = istemci(async () => ({ error: new Error('429') }))
    expect(await girdi({ istemci: i })).toMatchObject({ tur: 'cikildi', silinecek: ADLAR, sunucuIptali: false })
  })

  it('sunucu iptali fırlatırsa çıkış yine tamamlanır', async () => {
    const i = istemci(async () => {
      throw new Error('ag')
    })
    expect(await girdi({ istemci: i })).toMatchObject({ tur: 'cikildi', silinecek: ADLAR, sunucuIptali: false })
  })

  it('sunucu iptali zaman aşımına uğrarsa beklemez, çıkış tamamlanır', async () => {
    const i = istemci(() => new Promise(() => undefined))
    const t0 = Date.now()
    const s = await girdi({ istemci: i, zamanAsimiMs: 30 })
    expect(s).toMatchObject({ tur: 'cikildi', silinecek: ADLAR, sunucuIptali: false })
    expect(Date.now() - t0).toBeLessThan(1_000)
  })
})
