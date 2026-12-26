// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { basari, dbHatasi, sahteVeritabani, type CagriKaydi, type SahteSecenek, type SahteYanit } from '@/lib/hesap/test-destek'

import { girisHesapListesi, kisiselKayitVarMi } from './hesap-okuma'

/**
 * Giriş sonrası hesap listesinin gerçek okuması (ALT-471; şartname §2a). Sahte istemci çağrı izleyicidir (`lib/hesap/test-destek.ts`): hangi tabloya
 * hangi süzgeçle, kaç satır sınırıyla sorulduğu ölçülür. Kimlikler, e-posta ve roller SAHTEDİR.
 */
const KIMLIK = 'u-ornek-1'
const EPOSTA = 'kisi@example.test'

function istemciKur(rol: string | null, ek: SahteSecenek = {}) {
  const v = sahteVeritabani({ kullanici: { id: KIMLIK, email: EPOSTA }, ...ek })
  const claims = { sub: KIMLIK, app_metadata: rol === null ? {} : { user_role: rol } }
  Object.assign(v.ham.auth, { getClaims: async () => ({ data: { claims }, error: null }) })
  return v
}

const kayitliSiparis = (k: CagriKaydi): SahteYanit => (k.tablo === 'venthub_orders' ? basari([{ id: 's-1' }]) : basari([]))

describe('girisHesapListesi', () => {
  it('panel yetkisi YOK: tek kişisel satır, kayıt tablolarına HİÇ sorulmaz', async () => {
    const v = istemciKur('user')
    const s = await girisHesapListesi(v.istemci)
    expect(s).toEqual({ tur: 'tamam', kimlikId: KIMLIK, eposta: EPOSTA, hesaplar: [{ tur: 'kisisel', cari: null, anahtar: 'kisisel' }] })
    expect(v.cagrilar).toEqual([])
  })

  it('rolsüz kullanıcı da kişisel hesaptır (rol yoksa panel yok)', async () => {
    const s = await girisHesapListesi(istemciKur(null).istemci)
    expect(s.tur === 'tamam' && s.hesaplar.map((h) => h.tur)).toEqual(['kisisel'])
  })

  it('panel yetkisi VAR, kayıt YOK: yalnız panel satırı', async () => {
    const s = await girisHesapListesi(istemciKur('admin').istemci)
    expect(s.tur === 'tamam' && s.hesaplar.map((h) => h.tur)).toEqual(['panel'])
  })

  it('panel yetkisi VAR, sipariş kaydı VAR: panel ve kişisel (çok hesap)', async () => {
    const s = await girisHesapListesi(istemciKur('super_admin', { yanit: kayitliSiparis }).istemci)
    expect(s.tur === 'tamam' && s.hesaplar.map((h) => h.tur)).toEqual(['panel', 'kisisel'])
  })

  it('iade ya da adres kaydı da kişisel hesabı açar', async () => {
    for (const tablo of ['venthub_returns', 'user_addresses']) {
      const s = await girisHesapListesi(istemciKur('admin', { yanit: (k) => (k.tablo === tablo ? basari([{ id: 'x' }]) : basari([])) }).istemci)
      expect(s.tur === 'tamam' && s.hesaplar.map((h) => h.tur)).toEqual(['panel', 'kisisel'])
    }
  })

  it('kayıt okuması: üç tablo, YALNIZ id kolonu, doğrulanmış kimliğin kimliğiyle ve en çok 1 satır (salt okuma)', async () => {
    const v = istemciKur('admin')
    await girisHesapListesi(v.istemci)
    expect(v.cagrilar.map((c) => c.tablo).sort()).toEqual(['user_addresses', 'venthub_orders', 'venthub_returns'])
    for (const c of v.cagrilar) {
      expect(c).toMatchObject({ islem: 'select', secim: 'id', limit: 1, suzgecler: [{ tur: 'eq', kolon: 'user_id', deger: KIMLIK }] })
    }
  })

  it('kayıt okuması HATA verirse: liste hata (varsayılan Hesabım\'a düşülmez); üç tablodan biri yeter', async () => {
    for (const tablo of ['venthub_orders', 'venthub_returns', 'user_addresses']) {
      const v = istemciKur('admin', { yanit: (k) => (k.tablo === tablo ? dbHatasi('PGRST301', 401) : basari([])) })
      expect(await girisHesapListesi(v.istemci)).toEqual({ tur: 'hata' })
    }
  })

  it('kayıt okuması FIRLATIRSA (ağ): liste hata', async () => {
    const v = istemciKur('admin', {
      yanit: () => {
        throw new Error('Failed to fetch')
      },
    })
    expect(await girisHesapListesi(v.istemci)).toEqual({ tur: 'hata' })
  })

  it('oturum yok (AuthSessionMissingError): oturumsuz', async () => {
    const v = istemciKur('admin', { oturumHatasi: { name: 'AuthSessionMissingError', message: 'yok' } })
    expect(await girisHesapListesi(v.istemci)).toEqual({ tur: 'oturumsuz' })
  })

  it('kullanıcı yok (hata da yok): oturumsuz', async () => {
    expect(await girisHesapListesi(istemciKur('admin', { kullanici: null }).istemci)).toEqual({ tur: 'oturumsuz' })
  })

  it('Auth ağ hatası: oturumsuz DEĞİL, hata (girişe atılmaz, ortak hata)', async () => {
    const v = istemciKur('admin', { oturumHatasi: { name: 'AuthRetryableFetchError', message: 'ag' } })
    expect(await girisHesapListesi(v.istemci)).toEqual({ tur: 'hata' })
  })

  it('Auth çağrısı fırlatırsa: hata', async () => {
    const v = istemciKur('admin', { oturumFirlat: true })
    expect(await girisHesapListesi(v.istemci)).toEqual({ tur: 'hata' })
  })

  it('e-posta yoksa null (satır adı tür metnine düşer)', async () => {
    const v = sahteVeritabani({ kullanici: { id: KIMLIK } })
    Object.assign(v.ham.auth, { getClaims: async () => ({ data: { claims: { sub: KIMLIK, app_metadata: {} } }, error: null }) })
    const s = await girisHesapListesi(v.istemci)
    expect(s.tur === 'tamam' && s.eposta).toBeNull()
  })
})

describe('kisiselKayitVarMi', () => {
  it('hiçbir tabloda satır yok: false; yanıt dizi değilse (beklenmeyen) fırlatır', async () => {
    expect(await kisiselKayitVarMi(istemciKur('admin').istemci, KIMLIK)).toBe(false)
    const v = istemciKur('admin', { yanit: () => basari(null) })
    await expect(kisiselKayitVarMi(v.istemci, KIMLIK)).rejects.toThrow('kayit-okunamadi')
  })
})
