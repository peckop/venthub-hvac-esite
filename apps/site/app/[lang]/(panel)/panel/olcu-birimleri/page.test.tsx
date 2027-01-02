import { readFileSync } from 'node:fs'
import path from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { KURULU_SAYFALAR, sayfaAdresi } from '@/lib/panel/adres'

import OlcuBirimleriEskiAdresi from './page'

/**
 * URN-413 B: eski `/panel/olcu-birimleri` adresi Ortak listeler › Ölçü birimleri kartına KALICI yönlenir (dil öneki korunur, menü satırı `k-birim` ile aynı hedef).
 * Kapı ve gezinme sahte; veri yok.
 */
const kapi = vi.hoisted(() => vi.fn<() => Promise<void>>())
vi.mock('@/lib/yetki', () => ({ panelKapisi: kapi }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  permanentRedirect: (adres: string) => {
    throw new Error(`NEXT_PERMANENT_REDIRECT:${adres}`)
  },
  redirect: (adres: string) => {
    throw new Error(`NEXT_REDIRECT:${adres}`)
  },
}))

const ac = (lang: string) => OlcuBirimleriEskiAdresi({ params: Promise.resolve({ lang }) })

beforeEach(() => {
  kapi.mockReset()
  kapi.mockResolvedValue(undefined)
})

describe('eski ölçü birimleri adresi', () => {
  it('TR ve EN: kalıcı yönlenir, dil öneki korunur, hedef Ortak listeler ölçü birimleri kartı', async () => {
    await expect(ac('tr')).rejects.toThrow('NEXT_PERMANENT_REDIRECT:/tr/panel/ayarlar/ortak-listeler?bolum=birim')
    await expect(ac('en')).rejects.toThrow('NEXT_PERMANENT_REDIRECT:/en/panel/ayarlar/ortak-listeler?bolum=birim')
  })

  it('hedef menü satırı k-birim ile aynıdır', async () => {
    expect(KURULU_SAYFALAR['k-birim']).toBe('ayarlar/ortak-listeler?bolum=birim')
    expect(sayfaAdresi('tr', 'k-birim')).toBe('/tr/panel/ayarlar/ortak-listeler?bolum=birim')
    await expect(ac('tr')).rejects.toThrow(`NEXT_PERMANENT_REDIRECT:${sayfaAdresi('tr', 'k-birim')}`)
  })

  it('kapı geçmezse yönlenmez ve params okunmaz', async () => {
    kapi.mockRejectedValue(new Error('NEXT_NOT_FOUND'))
    const params = Promise.resolve({ lang: 'tr' })
    const izle = vi.spyOn(params, 'then')
    await expect(OlcuBirimleriEskiAdresi({ params })).rejects.toThrow('NEXT_NOT_FOUND')
    expect(izle).not.toHaveBeenCalled()
  })

  it('geçersiz dil 404 (yönlenmez)', async () => {
    await expect(ac('de')).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('kaynak: `await panelKapisi()` fonksiyonun ilk ifadesidir (params ve yönlendirmeden önce)', () => {
    const kaynak = readFileSync(path.resolve(process.cwd(), 'app/[lang]/(panel)/panel/olcu-birimleri/page.tsx'), 'utf8')
    const govde = kaynak.slice(kaynak.indexOf('export default async function'))
    expect(govde.indexOf('await panelKapisi()')).toBeGreaterThan(-1)
    expect(govde.indexOf('await panelKapisi()')).toBeLessThan(govde.indexOf('await params'))
    expect(govde.indexOf('await panelKapisi()')).toBeLessThan(govde.indexOf('permanentRedirect('))
  })
})
