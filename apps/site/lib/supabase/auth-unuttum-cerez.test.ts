import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { silmesiz, supabaseAuthIstemcisi, type CerezDeposu } from './auth-istemcisi'

/**
 * Şifremi unuttum yanıtı hesap varlığını `Set-Cookie` ile sızdırmamalı: gerçek SDK + sahte `fetch` ile Auth'un verdiği her sonuçta
 * (200 var olmayan hesap, 429 var olan hesapta ikinci istek, 500 arıza) yanıta yazılan çerez kümesi AYNI olmalı. SDK PKCE
 * doğrulayıcı çerezini yazar ve hata hâlinde siler; `silmesiz` silmeyi yok sayar. Depo gerçek `cookies()` gibi davranır:
 * yazılan değer aynı istekte `getAll`'da görünür (silme ancak o zaman SDK'dan gelir).
 */
type Yazim = { name: string; value: string; options: Record<string, unknown> }

function canliDepo(): { depo: CerezDeposu; yanita: Map<string, { value: string; silindi: boolean }> } {
  const yanita = new Map<string, { value: string; silindi: boolean }>()
  return {
    yanita,
    depo: {
      getAll: () => [...yanita].filter(([, c]) => !c.silindi).map(([name, c]) => ({ name, value: c.value })),
      setAll: (liste: Yazim[]) => {
        for (const c of liste) yanita.set(c.name, { value: c.value, silindi: c.value === '' || c.options.maxAge === 0 })
      },
    },
  }
}

/** Rastgele akış/doğrulayıcı kimlikleri `ID` olur; yapı (dizin eleman sayısı dahil) karşılaştırılır. */
function normalDeger(deger: string): string {
  const ham = deger.startsWith('base64-') ? Buffer.from(deger.slice(7), 'base64').toString('utf8') : deger
  return ham.replace(/[0-9a-f]{16,}/g, 'ID')
}

async function calistir(sarmal: (d: CerezDeposu) => CerezDeposu, yanit: () => Response): Promise<{ ad: string; silindi: boolean }[]> {
  vi.stubGlobal('fetch', vi.fn(async () => yanit()))
  const { depo, yanita } = canliDepo()
  const istemci = supabaseAuthIstemcisi(sarmal(depo))
  await istemci.auth.resetPasswordForEmail('kisi@example.com', { redirectTo: 'https://yeni.venthub.com.tr/auth/callback' })
  // Akış kimliği her çağrıda rastgele: karşılaştırma için normalleştirilir. Yanıta giden = silinmemiş girdiler + silme başlıkları.
  return [...yanita].map(([name, c]) => ({ ad: name.replace(/flow-[^-]+/, 'flow-X'), silindi: c.silindi })).sort((a, b) => a.ad.localeCompare(b.ad))
}

describe('şifremi unuttum: çerez yanıtı Auth sonucundan bağımsız', () => {
  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://abc.supabase.co')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon-anahtar')
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })

  const basari = () => Response.json({})
  const sinir = () => Response.json({ code: 429, error_code: 'over_email_send_rate_limit', msg: 'rate limit' }, { status: 429 })
  const ariza = () => new Response('x', { status: 500 })

  it('KONTROL (sarmalsız): Auth hata verince SDK doğrulayıcı çerezini siler; fark sızıntının kaynağıdır', async () => {
    const ok = await calistir((d) => d, basari)
    const red = await calistir((d) => d, sinir)
    expect(ok.every((c) => !c.silindi)).toBe(true)
    expect(red.some((c) => c.silindi)).toBe(true)
    expect(red).not.toEqual(ok)
  })

  it('silmesiz: 200, 429 ve 500 için yanıta yazılan çerez kümesi ÖZDEŞ, doğrulayıcı çerezleri silinmemiş', async () => {
    const ok = await calistir(silmesiz, basari)
    const red = await calistir(silmesiz, sinir)
    const arizali = await calistir(silmesiz, ariza)
    expect(ok.length).toBeGreaterThan(0)
    expect(ok.every((c) => !c.silindi && /code-verifier$/.test(c.ad))).toBe(true)
    expect(red).toEqual(ok)
    expect(arizali).toEqual(ok)
  })

  // İkinci istek: tarayıcı ilk yanıtın çerezlerini geri yollar (bekleyen akış dizini dolu). Auth hata verince SDK dizini KALANLA yeniden
  // YAZAR; yalnız ilk yazım geçerse yanıt değeri (dizin uzunluğu dahil) 200 ve 429 için özdeş kalır.
  async function ikinciIstek(yanit: () => Response): Promise<{ ad: string; deger: string }[]> {
    vi.stubGlobal('fetch', vi.fn(async () => basari()))
    const ilk = canliDepo()
    await supabaseAuthIstemcisi(silmesiz(ilk.depo)).auth.resetPasswordForEmail('kisi@example.com', { redirectTo: 'https://yeni.venthub.com.tr/auth/callback' })
    const kavanoz = [...ilk.yanita].map(([name, c]) => ({ name, value: c.value }))
    vi.stubGlobal('fetch', vi.fn(async () => yanit()))
    const yanita = new Map<string, string>()
    const depo: CerezDeposu = {
      getAll: () => [...kavanoz.filter((c) => !yanita.has(c.name)), ...[...yanita].map(([name, value]) => ({ name, value }))],
      setAll: (liste: Yazim[]) => {
        for (const c of liste) yanita.set(c.name, c.value)
      },
    }
    await supabaseAuthIstemcisi(silmesiz(depo)).auth.resetPasswordForEmail('kisi@example.com', { redirectTo: 'https://yeni.venthub.com.tr/auth/callback' })
    return [...yanita].map(([ad, deger]) => ({ ad: ad.replace(/flow-[^-]+/, 'flow-X'), deger: normalDeger(deger) })).sort((a, b) => a.ad.localeCompare(b.ad))
  }

  it('silmesiz: önceden bekleyen akış içeren kavanozla (ikinci istek) 200, 429 ve 500 yanıt çerezleri DEĞERİYLE özdeş', async () => {
    const ok = await ikinciIstek(basari)
    const red = await ikinciIstek(sinir)
    const arizali = await ikinciIstek(ariza)
    expect(ok.length).toBeGreaterThan(0)
    expect(red).toEqual(ok)
    expect(arizali).toEqual(ok)
  })

  it('silmesiz: yazımlar geçer, silmeler (boş değer ya da maxAge 0) depoya ulaşmaz', () => {
    const { depo, yanita } = canliDepo()
    const s = silmesiz(depo)
    s.setAll([{ name: 'a', value: '1', options: {} }])
    s.setAll([{ name: 'a', value: '', options: { maxAge: 0 } }, { name: 'b', value: 'x', options: { maxAge: 0 } }])
    expect([...yanita]).toEqual([['a', { value: '1', silindi: false }]])
  })
})
