// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@db/database.types'

import { HIZ_SINIRI_RPC, hizSiniriKontrol } from './hiz-siniri'
import { SIZINTI_METNI } from './test-destek'

/**
 * Hesabım yazma hız sınırı yardımcısı (STS-28). Sayaç DB'de (`hesap_hiz_siniri_kontrol`, paylaşımlı `rate_limits` deposu); bu
 * yardımcı onu çağıran ince kapıdır. ASIL İLKE: FAIL-CLOSED. Yalnız DB'nin açık `true` cevabı izin sayılır; sayaç düşerse, ağ
 * koparsa, cevap beklenmedik biçimde gelirse sonuç RET'tir (yazma yapılmaz). Beklenen DEĞERLER elle yazılmıştır.
 *
 * Sahte istemci yalnız `rpc` yüzeyini taşır ve `from` çağrılırsa FIRLATIR: yardımcı tabloya dokunmaz (kimlik ve anahtar DB'de
 * `auth.uid()`'den gelir, istemciden değil).
 */

interface RpcYaniti {
  data: unknown
  error: { message?: string; code?: string } | null
  status?: number
}

function sahteIstemci(yanit: () => Promise<RpcYaniti> | RpcYaniti) {
  const cagrilar: unknown[][] = []
  const istemci = {
    rpc: (...argumanlar: unknown[]) => {
      cagrilar.push(argumanlar)
      return Promise.resolve().then(yanit)
    },
    from: () => {
      throw new Error('hız sınırı yardımcısı tabloya dokunmaz')
    },
  } as unknown as SupabaseClient<Database>
  return { istemci, cagrilar }
}

const RET = (kod: string, anahtar: string) => ({ tur: 'hata', kod, sozlukAnahtari: anahtar })
const SINIR_ASILDI = RET('sinir_asildi', 'hesap.hata.sinir_asildi')

describe('hizSiniriKontrol · izin yolu', () => {
  it('DB açıkça true derse izin verir; RPC adı sabit ve ARGÜMANSIZ (anahtar ve limit istemciden gelemez)', async () => {
    const { istemci, cagrilar } = sahteIstemci(() => ({ data: true, error: null, status: 200 }))
    expect(await hizSiniriKontrol(istemci)).toEqual({ tur: 'tamam' })
    expect(HIZ_SINIRI_RPC).toBe('hesap_hiz_siniri_kontrol')
    expect(cagrilar).toEqual([['hesap_hiz_siniri_kontrol']])
  })

  it('her çağrı sayaca tam bir kez gider (yeniden deneme yok: sayaç iki kez artmaz)', async () => {
    const { istemci, cagrilar } = sahteIstemci(() => ({ data: false, error: null, status: 200 }))
    await hizSiniriKontrol(istemci)
    expect(cagrilar).toHaveLength(1)
  })
})

describe('hizSiniriKontrol · ret yolları (fail-closed)', () => {
  it('DB false derse sinir_asildi; sonuç yalnız tur, kod ve sözlük anahtarı taşır', async () => {
    const { istemci } = sahteIstemci(() => ({ data: false, error: null, status: 200 }))
    const sonuc = await hizSiniriKontrol(istemci)
    expect(sonuc).toEqual(SINIR_ASILDI)
    expect(Object.keys(sonuc).sort()).toEqual(['kod', 'sozlukAnahtari', 'tur'])
  })

  it.each([
    ['ağ: istek yanıt almadı (durum 0)', { data: null, error: { message: `TypeError: ${SIZINTI_METNI}`, code: '' }, status: 0 }, RET('ag_hatasi', 'hesap.hata.ag')],
    ['RPC reddi: EXECUTE yok (42501)', { data: null, error: { message: SIZINTI_METNI, code: '42501' }, status: 403 }, RET('yetki_yok', 'hesap.hata.yetki_yok')],
    ['geçersiz JWT (PGRST301)', { data: null, error: { message: SIZINTI_METNI, code: 'PGRST301' }, status: 401 }, RET('yetki_yok', 'hesap.hata.yetki_yok')],
    ['RPC yok (migration henüz uygulanmadı, PGRST202)', { data: null, error: { message: SIZINTI_METNI, code: 'PGRST202' }, status: 404 }, RET('veri_hatasi', 'hesap.hata.genel')],
    ['sayaç hatası (500)', { data: null, error: { message: SIZINTI_METNI, code: 'XX000' }, status: 500 }, RET('veri_hatasi', 'hesap.hata.genel')],
    ['hata VAR ve veri true: hata kazanır, izin yok', { data: true, error: { message: SIZINTI_METNI, code: 'XX000' }, status: 500 }, RET('veri_hatasi', 'hesap.hata.genel')],
    ['veri null', { data: null, error: null, status: 200 }, RET('veri_hatasi', 'hesap.hata.genel')],
    ['veri undefined', { data: undefined, error: null, status: 200 }, RET('veri_hatasi', 'hesap.hata.genel')],
    ['veri "true" dizgesi (tür kayması)', { data: 'true', error: null, status: 200 }, RET('veri_hatasi', 'hesap.hata.genel')],
    ['veri 1 (doğruyu andıran sayı)', { data: 1, error: null, status: 200 }, RET('veri_hatasi', 'hesap.hata.genel')],
    ['veri [true] (dizi)', { data: [true], error: null, status: 200 }, RET('veri_hatasi', 'hesap.hata.genel')],
    ['veri { allowed: true } (eski sayaç biçimi)', { data: { allowed: true }, error: null, status: 200 }, RET('veri_hatasi', 'hesap.hata.genel')],
  ] as Array<[string, RpcYaniti, ReturnType<typeof RET>]>)('%s → ret', async (_ad, yanit, beklenen) => {
    const { istemci } = sahteIstemci(() => yanit)
    const sonuc = await hizSiniriKontrol(istemci)
    expect(sonuc).toEqual(beklenen)
    expect(sonuc.tur).toBe('hata')
    expect(JSON.stringify(sonuc)).not.toContain('ayse')
    expect(JSON.stringify(sonuc)).not.toContain('ECONNREFUSED')
  })

  it('RPC FIRLATIRSA (ağ istisnası) ret: ag_hatasi; istisna mesajı sonuca girmez, konsola yazılmaz', async () => {
    const yuzeyler = (['log', 'info', 'warn', 'error', 'debug'] as const).map((ad) => vi.spyOn(console, ad).mockImplementation(() => undefined))
    try {
      const { istemci } = sahteIstemci(() => Promise.reject(new Error(SIZINTI_METNI)))
      const sonuc = await hizSiniriKontrol(istemci)
      expect(sonuc).toEqual(RET('ag_hatasi', 'hesap.hata.ag'))
      expect(JSON.stringify(sonuc)).not.toContain('ayse')
      for (const y of yuzeyler) expect(y).not.toHaveBeenCalled()
    } finally {
      for (const y of yuzeyler) y.mockRestore()
    }
  })

  it('yardımcı tabloya hiç dokunmaz (from çağrılsaydı sahte FIRLATIRDI)', async () => {
    for (const yanit of [{ data: true }, { data: false }, { data: null }] as const) {
      const { istemci } = sahteIstemci(() => ({ ...yanit, error: null, status: 200 }))
      await expect(hizSiniriKontrol(istemci)).resolves.toBeDefined()
    }
  })
})
