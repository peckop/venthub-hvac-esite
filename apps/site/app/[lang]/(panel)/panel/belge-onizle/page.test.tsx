import type { ReactElement } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { BelgeOnizle, type BelgeOnizleProps } from '@/components/ds/belge/BelgeOnizle'
import { BELGE_ANAHTARLARI } from '@/components/ds/belge/metin'
import BelgeOnizleSayfasi from './page'

/** TSR-113: belge önizleme rotası. */
const kapi = vi.hoisted(() => vi.fn<() => Promise<void>>())
vi.mock('@/lib/yetki', () => ({ panelKapisi: kapi }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))
vi.mock('@/styles/belge-cikti.css', () => ({}))
vi.mock('@/styles/belge-teklif-v4.css', () => ({}))
vi.mock('./belge-onizle.css', () => ({}))

type Sorgu = Record<string, string | string[] | undefined>

async function ac(lang: string, sorgu: Sorgu = {}) {
  const el = (await BelgeOnizleSayfasi({ params: Promise.resolve({ lang }), searchParams: Promise.resolve(sorgu) })) as ReactElement<{ children: ReactElement }>
  const cocuk = el.props.children as ReactElement<BelgeOnizleProps>
  expect(cocuk.type).toBe(BelgeOnizle)
  return { ana: el, p: cocuk.props }
}

beforeEach(() => {
  kapi.mockReset()
  kapi.mockResolvedValue(undefined)
})

describe('belge önizleme sayfası', () => {
  it('kapı geçmezse sayfa çizilmez, sorgu ve dil okunmaz', async () => {
    kapi.mockRejectedValue(new Error('NEXT_NOT_FOUND'))
    const params = vi.fn()
    const sozde = { then: params } as unknown as Promise<{ lang: string }>
    await expect(BelgeOnizleSayfasi({ params: sozde, searchParams: Promise.resolve({}) })).rejects.toThrow('NEXT_NOT_FOUND')
    expect(params).not.toHaveBeenCalled()
  })

  it('geçersiz dil 404', async () => {
    await expect(ac('de')).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('tek <main id="icerik"> içinde BelgeOnizle; sorgusuz varsayılanlar', async () => {
    const { ana, p } = await ac('tr')
    expect(ana.type).toBe('main')
    expect((ana.props as unknown as { id: string }).id).toBe('icerik')
    expect(p.dil).toBe('tr')
    expect(p.gom).toBe(false)
    expect(p.yazdir).toBe(false)
    expect(p.surum).toBeUndefined()
    expect(p.tur).toBeUndefined()
    expect(p.veri).toBeUndefined()
  })

  it('gom, yazdir, surum=4 ve tur sorgudan gelir', async () => {
    const { p } = await ac('en', { gom: '1', yazdir: '1', surum: '4', tur: 'teklif' })
    expect(p).toMatchObject({ dil: 'en', gom: true, yazdir: true, surum: 4, tur: 'teklif' })
  })

  it('kaynaktaki v=4 adresi de yeni görünümü açar', async () => {
    const { p } = await ac('tr', { v: '4' })
    expect(p.surum).toBe(4)
  })

  it('tanınmayan sorgu değerleri kapalı sayılır; yinelenen anahtarda ilk değer', async () => {
    const { p } = await ac('tr', { gom: '0', yazdir: '', surum: '5', tur: ['fatura', 'teklif'] })
    expect(p).toMatchObject({ gom: false, yazdir: false, tur: 'fatura' })
    expect(p.surum).toBeUndefined()
  })

  it('istemciye yalnız belge anahtarları gider, hepsi dolu (tam sözlük değil)', async () => {
    for (const dil of ['tr', 'en']) {
      const { p } = await ac(dil)
      expect(Object.keys(p.metin).sort()).toEqual([...BELGE_ANAHTARLARI].sort())
      expect(Object.values(p.metin).every((v) => typeof v === 'string' && v !== '')).toBe(true)
    }
    expect((await ac('en')).p.metin['bg.tk-baslik']).toBe('Quote')
  })
})
