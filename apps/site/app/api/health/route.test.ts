// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { hazirIsaretle, hazirlikiSifirla } from '@/lib/baslangic/hazirlik'
import { kapanisiKur, kapanisiSifirla } from '@/lib/baslangic/kapanis'
import { GET, dynamic } from './route'

/**
 * Sağlık ucu (ALT-317): `surum` yayındaki commit'tir; canlı tarayıcı testleri (yeni-site-canli.yml) bunu birleşen commit ile
 * karşılaştırır. Sınanan sözler: değer her istekte ortamdan okunur (derlemede sabitlenmez), yoksa ya da biçimsizse `null`
 * (hata değil), `durum: 'ok'` ve önbelleksizlik her durumda aynı.
 */

const SHA = '3d3c42e5aac5ba805825da76410c181273ba90b1'

afterEach(() => {
  vi.unstubAllEnvs()
})

async function oku() {
  const yanit = GET()
  return { yanit, govde: (await yanit.json()) as { durum: string; surum: string | null } }
}

describe('GET /api/health', () => {
  it('GIT_SHA verilmişse surum o commit olur', async () => {
    vi.stubEnv('GIT_SHA', SHA)
    const { yanit, govde } = await oku()
    expect(yanit.status).toBe(200)
    expect(govde).toEqual({ durum: 'ok', surum: SHA })
  })

  it('değer her istekte okunur: ortam değişince sonuç değişir (derlemede sabitlenmez)', async () => {
    vi.stubEnv('GIT_SHA', SHA)
    expect((await oku()).govde.surum).toBe(SHA)
    vi.stubEnv('GIT_SHA', 'abcdef1')
    expect((await oku()).govde.surum).toBe('abcdef1')
  })

  it('boşluk kırpılır ve büyük harf küçültülür', async () => {
    vi.stubEnv('GIT_SHA', `  ${SHA.toUpperCase()}\n`)
    expect((await oku()).govde.surum).toBe(SHA)
  })

  it('GIT_SHA tanımsızken surum null, durum ok ve yanıt 200 (hata değil)', async () => {
    vi.stubEnv('GIT_SHA', undefined)
    const { yanit, govde } = await oku()
    expect(yanit.status).toBe(200)
    expect(govde).toEqual({ durum: 'ok', surum: null })
  })

  it.each([
    ['boş dize', ''],
    ['yalnız boşluk', '   '],
    ['commit biçiminde olmayan metin', 'gelistirme'],
    ['onaltılık olmayan karakter', `${SHA.slice(0, 39)}g`],
    ['çok kısa', 'abc12'],
    ['çok uzun', 'a'.repeat(41)],
    ['64 haneli onaltılık (ör. anahtar) basılmaz', 'a'.repeat(64)],
  ])('%s: surum null (biçimsiz değer yanıta sızmaz)', async (_ad, deger) => {
    vi.stubEnv('GIT_SHA', deger)
    const { yanit, govde } = await oku()
    expect(yanit.status).toBe(200)
    expect(govde).toEqual({ durum: 'ok', surum: null })
  })

  describe('açılış hazırlığı (ALT-494)', () => {
    beforeEach(() => {
      hazirlikiSifirla()
      vi.stubEnv('NODE_ENV', 'production')
      vi.stubEnv('NEXT_PHASE', '')
      vi.stubEnv('VENTHUB_ISITMA', '')
      vi.stubEnv('GIT_SHA', SHA)
      vi.spyOn(process.stderr, 'write').mockImplementation(() => true)
    })
    afterEach(() => {
      hazirlikiSifirla()
      kapanisiSifirla()
      vi.restoreAllMocks()
    })

    it('ısıtma koşuyor ve bitmediyse 503 isiniyor döner (sürüm yine görünür, önbelleksiz)', async () => {
      vi.spyOn(process, 'uptime').mockReturnValue(5)
      const { yanit, govde } = await oku()
      expect(yanit.status).toBe(503)
      expect(govde).toEqual({ durum: 'isiniyor', surum: SHA })
      expect(yanit.headers.get('Cache-Control')).toBe('no-store')
    })

    it('ısıtma bitince 200 ok döner ve sonradan bir daha 503 dönmez', async () => {
      vi.spyOn(process, 'uptime').mockReturnValue(5)
      expect((await oku()).yanit.status).toBe(503)
      hazirIsaretle('isitma-bitti')
      expect((await oku()).yanit.status).toBe(200)
      expect((await oku()).yanit.status).toBe(200)
    })

    it('tavan (40 sn) dolunca ısıtma bitmese de 200 döner', async () => {
      vi.spyOn(process, 'uptime').mockReturnValue(41)
      const { yanit, govde } = await oku()
      expect(yanit.status).toBe(200)
      expect(govde.durum).toBe('ok')
    })

    it('kapanış (SIGTERM alındı) başlayınca 503 kapaniyor döner, hazır olsa bile (ALT-497)', async () => {
      hazirIsaretle('isitma-bitti')
      expect((await oku()).yanit.status).toBe(200)
      const k = {
        listeners: () => [],
        removeAllListeners: () => undefined,
        on: (is: (s: NodeJS.Signals) => void) => {
          isleyici = is
        },
        exit: () => undefined,
        uptime: () => 1,
      }
      let isleyici: ((s: NodeJS.Signals) => void) | undefined
      kapanisiKur({ surec: k, zamanla: () => undefined })
      isleyici?.('SIGTERM')
      const { yanit, govde } = await oku()
      expect(yanit.status).toBe(503)
      expect(govde.durum).toBe('kapaniyor')
      expect(yanit.headers.get('Cache-Control')).toBe('no-store')
    })

    it('ısıtma kapalıyken (VENTHUB_ISITMA=0) açılışta bile hemen 200', async () => {
      vi.stubEnv('VENTHUB_ISITMA', '0')
      vi.spyOn(process, 'uptime').mockReturnValue(1)
      expect((await oku()).yanit.status).toBe(200)
    })
  })

  it('her durumda önbelleğe alınmaz ve rota dinamik işaretlidir', () => {
    vi.stubEnv('GIT_SHA', SHA)
    expect(GET().headers.get('Cache-Control')).toBe('no-store')
    expect(dynamic).toBe('force-dynamic')
  })
})
