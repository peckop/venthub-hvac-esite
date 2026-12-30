import { cleanup, render, screen } from '@testing-library/react'
import { useContext, useEffect } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { DurumCubuguBaglam, type DurumCubuguDeger } from '@/components/ds/shell/KiyasBaglam'
import { sozluk } from '@/i18n'

import { IstemciListe } from './istemci-liste'
import type { ListeSutunu } from './tipler'

/**
 * TSR-315 (STS-159 F1): "Sığmayan sütun gizlendi" notu tablonun altında değil durum çubuğunda (özetin devamı) görünür.
 * Prototip PanelShell: `ozet · ek`. Gizleme ölçümü tarayıcıdadır (jsdom'da yerleşim yok); burada DataTable yerine,
 * DurumCubuguBaglam'ı okuyup notu `ek` ile yazan kök konur ve çekirdeğin bağlantısı sınanır.
 */
const NOT = 'Sığmayan sütun gizlendi: Kâr · Sorumlu. Pencere genişleyince geri gelir.'
const alinan = vi.hoisted(() => ({ deger: undefined as unknown, not: '' }))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => '/tr/panel/deneme',
}))
vi.mock('@/components/ds/data/DataTable', () => {
  const Sahte = ({ gizlenenNotu }: { gizlenenNotu?: boolean }) => {
    const dc = useContext(DurumCubuguBaglam)
    alinan.deger = dc
    const yaz = dc?.ek
    useEffect(() => {
      if (yaz === undefined || alinan.not === '') return undefined
      yaz(alinan.not)
      return () => yaz('')
    }, [yaz])
    // Gerçek DataTable: ek yoksa ve gizlenenNotu açıksa not tablonun altında çizilir.
    return <div data-sahte-tablo="">{yaz === undefined && alinan.not !== '' && gizlenenNotu !== false ? <div data-dt-gizlenen="">{alinan.not}</div> : null}</div>
  }
  return { DataTable: Sahte, YanKap: ({ children }: { children?: React.ReactNode }) => <>{children}</> }
})

const metin = sozluk('tr') as Record<string, string>
interface Satir {
  id: string
  ad: string
}
const sutunlar: ListeSutunu<Satir>[] = [{ id: 'ad', ad: 'Ad', metin: (k) => k.ad, hucre: (k) => k.ad, esnek: true }]
const kayitlar: Satir[] = [0, 1, 2, 3].map((i) => ({ id: `id${i}`, ad: `Kayıt ${i}` }))
const ortak = { ad: 'deneme', etiket: 'Deneme listesi', sutunlar, kimlik: (k: Satir) => k.id, secimKurali: 'kal' as const, metin, dil: 'tr' as const, bos: 'Kayıt yok', kayitlar }

const kabuk = (ic: React.ReactNode, dc: DurumCubuguDeger) => render(<DurumCubuguBaglam.Provider value={dc}>{ic}</DurumCubuguBaglam.Provider>)

beforeEach(() => {
  localStorage.clear()
  alinan.deger = undefined
  alinan.not = NOT
  Object.defineProperty(window, 'innerWidth', { value: 1366, configurable: true, writable: true })
})
afterEach(() => {
  cleanup()
  Object.defineProperty(window, 'innerWidth', { value: 1024, configurable: true, writable: true })
})

describe('gizlenen sütun notu durum çubuğunda (TSR-315)', () => {
  it('liste kendi şeridini çiziyorsa not şeritte özetin devamıdır; tablo altında not yok, kabuğa ikinci çubuk yazılmaz', () => {
    const ek = vi.fn()
    const r = kabuk(<IstemciListe {...ortak} />, { yaz: vi.fn(), ek })
    const serit = r.container.querySelector('[data-liste-durum]') as HTMLElement
    expect(serit.textContent).toBe(`4 kayıt · ${NOT}`)
    expect(r.container.querySelector('[data-dt-gizlenen]')).toBeNull()
    expect(ek).not.toHaveBeenCalled()
  })

  it('şerit flex olduğundan özet, ayraç ve not TEK blok metin akışındadır (ayraç boşlukları düşmez: "1 · Sığmayan"); kesme yalnız notta', () => {
    const r = kabuk(<IstemciListe {...ortak} />, { yaz: vi.fn(), ek: vi.fn() })
    const serit = r.container.querySelector('[data-liste-durum]') as HTMLElement
    expect(serit.children).toHaveLength(1)
    const akis = serit.children[0] as HTMLElement
    expect(akis.textContent).toBe(`4 kayıt · ${NOT}`)
    expect(akis.style.textOverflow).toBe('ellipsis')
    expect(akis.querySelector('[data-liste-durum-ek]')?.textContent).toBe(NOT)
  })

  it('not kalkınca (pencere genişledi) şerit yalnız özete döner', () => {
    const r = kabuk(<IstemciListe {...ortak} />, { yaz: vi.fn(), ek: vi.fn() })
    expect(r.container.querySelector('[data-liste-durum]')?.textContent).toContain('Sığmayan')
    r.unmount()
    alinan.not = ''
    const b = kabuk(<IstemciListe {...ortak} />, { yaz: vi.fn(), ek: vi.fn() })
    expect(b.container.querySelector('[data-liste-durum]')?.textContent).toBe('4 kayıt')
  })

  it('durumKabukta: not kabuğun ek yuvasına gider (kabuk çubuğu özet · not yazar); listede şerit ve alt not yok', () => {
    const ek = vi.fn()
    const r = kabuk(<IstemciListe {...ortak} durumKabukta />, { yaz: vi.fn(), ek })
    expect(ek).toHaveBeenCalledWith(NOT)
    expect(r.container.querySelector('[data-liste-durum]')).toBeNull()
    expect(r.container.querySelector('[data-dt-gizlenen]')).toBeNull()
  })

  it('kabuk bağlamı SAĞLANMASA da liste şeridi çizildiği sürece not şeritte özetin devamıdır; tablo altında not yok', () => {
    const r = render(<IstemciListe {...ortak} />)
    expect(alinan.deger).not.toBeNull()
    expect(r.container.querySelector('[data-dt-gizlenen]')).toBeNull()
    expect(r.container.querySelector('[data-liste-durum]')?.textContent).toBe(`4 kayıt · ${NOT}`)
    expect(r.container.querySelector('[data-liste-durum-ek]')?.textContent).toBe(NOT)
  })

  it('şerit yoksa (altDurum=false) ve kabuk da yoksa bağlam verilmez; not eskisi gibi tablonun altında kalır', () => {
    const r = render(<IstemciListe {...ortak} altDurum={false} />)
    expect(alinan.deger).toBeNull()
    expect(r.container.querySelector('[data-dt-gizlenen]')?.textContent).toBe(NOT)
    expect(r.container.querySelector('[data-liste-durum]')).toBeNull()
  })

  it('gizlenenNotu=false yalnız tablo altındaki notu kapatır; çubuktaki not kapanmaz (not tek yerde)', () => {
    const r = kabuk(<IstemciListe {...ortak} gizlenenNotu={false} />, { yaz: vi.fn(), ek: vi.fn() })
    expect(r.container.querySelector('[data-liste-durum]')?.textContent).toBe(`4 kayıt · ${NOT}`)
    expect(screen.queryByText(NOT, { selector: '[data-dt-gizlenen]' })).toBeNull()
  })

  it('altDurum=false: liste şeridi yok, not kabuğa gider (kabuk çubuğu yazar)', () => {
    const ek = vi.fn()
    kabuk(<IstemciListe {...ortak} altDurum={false} />, { yaz: vi.fn(), ek })
    expect(ek).toHaveBeenCalledWith(NOT)
  })
})
