import { afterEach, describe, expect, it, vi } from 'vitest'

/**
 * URN-313: boş bölüm gizleme şalteri (`VENTHUB_YAYIN`) derlemede pakete gömülmelidir. ISR yeniden üretimi çalışma anında
 * koşar; yalnız derlemede verilen değişken orada tanımsızdır. next.config `env` değeri taşımazsa gizleme canlıda sessizce kapanır.
 */
const yapilandirmaYukle = async (deger: string) => {
  vi.resetModules()
  vi.stubEnv('VENTHUB_YAYIN', deger)
  const modul = await import('../../../next.config')
  return modul.default
}

describe('URN-313: VENTHUB_YAYIN derlemede gömülür', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.resetModules()
  })

  it('derlemede canli verilirse env aynı adla canli taşır (çalışma anında değişken olmasa da paket sabit okur)', async () => {
    const yapilandirma = await yapilandirmaYukle('canli')
    expect(yapilandirma.env).toEqual({ VENTHUB_YAYIN: 'canli' })
  })

  it('derlemede verilmezse env boş taşır: önizleme davranışı korunur', async () => {
    const yapilandirma = await yapilandirmaYukle('')
    expect(yapilandirma.env).toEqual({ VENTHUB_YAYIN: '' })
  })

  it('canli dışındaki değer şalteri açmaz', async () => {
    const yapilandirma = await yapilandirmaYukle('evet')
    expect(yapilandirma.env).toEqual({ VENTHUB_YAYIN: '' })
  })
})
