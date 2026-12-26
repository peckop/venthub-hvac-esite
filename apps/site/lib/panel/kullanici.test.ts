import { describe, expect, it } from 'vitest'
import { agYaniti, basari, dbHatasi, sahteVeritabani, type SahteYanit } from '@/lib/hesap/test-destek'
import { panelKullanicisi } from './kullanici'

/** Oturum kullanıcısı SAHTEDİR (uydurma kişi); getUser bu kullanıcıyla döner. */
function panelde(kullanici: { id: string; email?: string; user_metadata?: Record<string, unknown> } | null) {
  return panelKullanicisi(sahteVeritabani({ kullanici }).istemci)
}

/** Profil kaydı (`user_profiles.full_name`) verilen ya da verilmeyen sahte veritabanı; çağrı izleyicisi de döner. */
function profilliPanel(
  profilYaniti: SahteYanit,
  kullanici: { id: string; email?: string; user_metadata?: Record<string, unknown> } | null = {
    id: 'u-9',
    email: 'ornek.kisi@venthub.test',
    user_metadata: { full_name: 'meta ad' },
  },
) {
  const db = sahteVeritabani({ kullanici, yanit: () => profilYaniti })
  return { db, sonuc: panelKullanicisi(db.istemci) }
}

describe('panel kullanıcısı: ad Hesabım ile aynı profil kaydından (STS-146)', () => {
  it('profil adı varsa panel onu kullanır (user_metadata ve e-posta değil); Hesabım biçimi aynen, harf tek kuraldan', async () => {
    const { sonuc } = profilliPanel(basari({ full_name: 'Ayşe Nur Kaya' }))
    expect(await sonuc).toEqual({ harf: 'AK', ad: 'Ayşe Nur Kaya' })
  })

  it('TEK sorgu: yalnız user_profiles, yalnız full_name, id = oturum kullanıcısı; ikinci getUser turu yok', async () => {
    const { db, sonuc } = profilliPanel(basari({ full_name: 'Ayşe Kaya' }))
    await sonuc
    expect(db.cagrilar).toHaveLength(1)
    expect(db.cagrilar[0]?.tablo).toBe('user_profiles')
    expect(db.cagrilar[0]?.secim).toBe('full_name')
    expect(db.cagrilar[0]?.suzgecler).toContainEqual({ tur: 'eq', kolon: 'id', deger: 'u-9' })
    expect(db.oturum.cagri).toBe(1)
  })

  it.each([
    ['satır yok', basari(null)],
    ['ad null', basari({ full_name: null })],
    ['ad boşluk', basari({ full_name: '   ' })],
    ['yalnız denetim karakteri', basari({ full_name: '\u200b\u202e' })],
    ['RLS reddi', dbHatasi('42501', 403)],
    ['ağ yok', agYaniti()],
    ['veri hatası', dbHatasi('XX000', 500)],
  ])('profil okunamazsa eski yol (user_metadata adı): %s', async (_ad, yanit) => {
    const { sonuc } = profilliPanel(yanit)
    expect(await sonuc).toEqual({ harf: 'MA', ad: 'meta ad' })
  })

  it('profil de user_metadata adı da yoksa e-posta; hata sonuca ve istisnaya sızmaz', async () => {
    const { sonuc } = profilliPanel(dbHatasi('42501', 403), { id: 'u-9', email: 'ornek.kisi@venthub.test' })
    expect(await sonuc).toEqual({ harf: 'O', ad: 'ornek.kisi@venthub.test' })
  })

  it('profil adı da adiTemizle\'den geçer: yön ve görünmez karakterler atılır, 120 karakterle sınırlanır, HTML düz metin kalır', async () => {
    expect((await profilliPanel(basari({ full_name: '\u202eAli\u0007  \u2060Veli\n' })).sonuc)?.ad).toBe('Ali Veli')
    const uzun = await profilliPanel(basari({ full_name: `Ali ${'v'.repeat(500)}` })).sonuc
    expect(Array.from(uzun?.ad ?? '').length).toBe(120)
    expect((await profilliPanel(basari({ full_name: '<img src=x onerror=1> Veli' })).sonuc)?.ad).toBe('<img src=x onerror=1> Veli')
  })

  it('oturum yoksa profil sorgusuna hiç çıkılmaz', async () => {
    const { db, sonuc } = profilliPanel(basari({ full_name: 'Ali Veli' }), null)
    expect(await sonuc).toBeUndefined()
    expect(db.cagrilar).toEqual([])
  })
})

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
