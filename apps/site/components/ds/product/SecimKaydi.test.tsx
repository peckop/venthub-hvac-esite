// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react'
import React from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { axe } from 'vitest-axe'

import { SecimKaydi, SECIM_KAYDI_ANAHTARLARI, type SecimKaydiVerisi } from './SecimKaydi'

/** TSR-119 (STS-3): müşterinin teklif ekranında kalem altındaki seçim kaydı özeti. */
afterEach(cleanup)

const metin = Object.fromEntries(SECIM_KAYDI_ANAHTARLARI.map((k) => [k, `«${k}»`]))

const tam: SecimKaydiVerisi = {
  yontem: 'egri',
  debiM3h: 4200,
  basincPa: 180,
  kademe: '2',
  calismaNoktasi: { q: 4350, p: 172 },
  hukum: 'yeter',
}

const degerler = (kap: HTMLElement) =>
  Array.from(kap.querySelectorAll('dt')).map((dt) => [dt.textContent, dt.nextElementSibling?.textContent])

describe('SecimKaydi', () => {
  it('tam kayıtta altı alanı yazar; sayılar TR binlik ayraçlı', () => {
    const { container } = render(<SecimKaydi kayit={tam} metin={metin} />)
    expect(degerler(container)).toEqual([
      ['«go.c-yontem»', '«t.fan-egrisi»'],
      ['«ds.kesif-debi»', '4.200 m³/h'],
      ['«ds.basinc»', '180 Pa'],
      ['«t.kademe»', '2'],
      ['«ds.bk-sonuc-nokta»', '4.350 m³/h · 172 Pa'],
    ])
    expect(container.querySelector('[data-rozet]')?.textContent).toBe('«t.yeter-2»')
  })

  it('EN yazımında binlik ayraç virgüldür', () => {
    const { container } = render(<SecimKaydi kayit={tam} metin={metin} dil="EN" />)
    expect(container.textContent).toContain('4,200 m³/h')
  })

  it('girilmedi ve kayıtsız kalem hiçbir şey çizmez', () => {
    const girilmedi: SecimKaydiVerisi = { yontem: 'girilmedi', debiM3h: null, basincPa: null, kademe: null, calismaNoktasi: null, hukum: null }
    for (const kayit of [girilmedi, null, undefined]) {
      const { container } = render(<SecimKaydi kayit={kayit} metin={metin} />)
      expect(container.innerHTML).toBe('')
      cleanup()
    }
  })

  it('boş alanlar satır açmaz', () => {
    const { container } = render(
      <SecimKaydi kayit={{ yontem: 'debi', debiM3h: 2500, basincPa: null, kademe: null, calismaNoktasi: null, hukum: null }} metin={metin} />,
    )
    expect(degerler(container).map(([ad]) => ad)).toEqual(['«go.c-yontem»', '«ds.kesif-debi»'])
    expect(container.querySelector('[data-rozet]')).toBeNull()
  })

  it('beş hükmün her biri kendi sözcüğünü ve sınıfını alır', () => {
    const beklenen = [
      ['buyuk', '«secim.hukum-buyuk»', 'hukum'],
      ['yeter', '«t.yeter-2»', 'hukum'],
      ['sinirda', '«t.sinirda-2»', 'nesnel'],
      ['yetmez', '«t.yetmez-2»', 'tehlike'],
      ['yok', '«secim.hukum-yok»', 'soluk'],
    ] as const
    for (const [hukum, yazi, sinif] of beklenen) {
      const { container } = render(<SecimKaydi kayit={{ ...tam, hukum }} metin={metin} />)
      const rozet = container.querySelector('[data-rozet]')
      expect([rozet?.textContent, rozet?.getAttribute('data-rozet')], hukum).toEqual([yazi, sinif])
      cleanup()
    }
  })

  it('eksik sözlük anahtarı ⟦anahtar⟧ çizilir', () => {
    const { container } = render(<SecimKaydi kayit={tam} metin={{ 'ds.basinc': 'Basınç' }} />)
    expect(container.textContent).toContain('⟦t.kademe⟧')
  })

  it('axe ihlali yok', async () => {
    const { container } = render(<SecimKaydi kayit={tam} metin={metin} />)
    expect((await axe(container)).violations).toEqual([])
  })
})

it('rozet yazısı küçük yazı token\'ını kullanır (TSR-120: --rozet-boy daire ölçüsüdür)', () => {
  const { container } = render(<SecimKaydi kayit={tam} metin={metin} />)
  expect(container.querySelector('[data-rozet]')?.getAttribute('style')).toContain('font-size: var(--size-overline)')
})
