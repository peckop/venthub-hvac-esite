import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

import { cleanup, render, screen } from '@testing-library/react'
import { useContext } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { DepoKapsamiBaglam } from '@/components/ds/listing/DepoKapsami'
import { DepoKapsamiSaglayici } from '@/components/ds/listing/DepoKapsamiSaglayici'

import { ListeSayfasi } from './liste-sayfasi'

/** Depo kapsamının panel düzeninden ekranlara bağlanması (ALT-478, TSR-299): sağlayıcı değeri taşır, ListeSayfasi prop verilmeyince devralır, düzen ve ekranlar kaynakta bağlıdır. */
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))
afterEach(cleanup)

function Okur() {
  const kapsam = useContext(DepoKapsamiBaglam)
  return <p data-testid="kapsam">{kapsam === null ? 'NULL' : kapsam}</p>
}
const okunan = (): string | null => screen.getByTestId('kapsam').textContent

describe('DepoKapsamiSaglayici ve ListeSayfasi', () => {
  it('sağlayıcı değeri aynen taşır; sağlayıcısız bağlam null', () => {
    const ilk = render(<Okur />)
    expect(okunan()).toBe('NULL')
    ilk.unmount()
    render(<DepoKapsamiSaglayici kapsam="k1.u1"><Okur /></DepoKapsamiSaglayici>)
    expect(okunan()).toBe('k1.u1')
  })

  it('ListeSayfasi depoKapsami verilmeyince düzenin kapsamını devralır', () => {
    render(<DepoKapsamiSaglayici kapsam="k1.u1"><ListeSayfasi baslik="Liste"><Okur /></ListeSayfasi></DepoKapsamiSaglayici>)
    expect(okunan()).toBe('k1.u1')
  })

  it('düzen kapsamı null ise (kimlik eksik) ekran da null kalır', () => {
    render(<DepoKapsamiSaglayici kapsam={null}><ListeSayfasi baslik="Liste"><Okur /></ListeSayfasi></DepoKapsamiSaglayici>)
    expect(okunan()).toBe('NULL')
  })

  it('açık depoKapsami üst kapsamı ezer; açık null kapsamsızdır', () => {
    const ilk = render(<DepoKapsamiSaglayici kapsam="k1.u1"><ListeSayfasi baslik="Liste" depoKapsami="k2.u2"><Okur /></ListeSayfasi></DepoKapsamiSaglayici>)
    expect(okunan()).toBe('k2.u2')
    ilk.unmount()
    render(<DepoKapsamiSaglayici kapsam="k1.u1"><ListeSayfasi baslik="Liste" depoKapsami={null}><Okur /></ListeSayfasi></DepoKapsamiSaglayici>)
    expect(okunan()).toBe('NULL')
  })
})

describe('panel düzeni ve ekran bağlaması (kaynak)', () => {
  const siteKok = path.resolve(__dirname, '../../..')
  const panelKok = path.join(siteKok, 'app/[lang]/(panel)/panel')
  const yorumsuz = (m: string): string => m.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')

  it('düzen kapsamı doğrulanmış oturumdan kurar ve çocukları sağlayıcıyla sarar', () => {
    const m = yorumsuz(readFileSync(path.join(panelKok, 'layout.tsx'), 'utf8'))
    expect(m).toMatch(/await panelDepoKapsami\(supabase\)/)
    expect(m).toMatch(/<DepoKapsamiSaglayici kapsam=\{depoKapsami\}>\{children\}<\/DepoKapsamiSaglayici>/)
  })

  it('düzen yalnız saf dosya ve istemci sağlayıcıyı içe aktarır; createContext dosyasını almaz (RSC sınırı)', () => {
    const duzen = readFileSync(path.join(panelKok, 'layout.tsx'), 'utf8')
    const sunucu = readFileSync(path.join(siteKok, 'lib/panel/liste/depo-kapsami-sunucu.ts'), 'utf8')
    for (const m of [duzen, sunucu]) expect(m).not.toMatch(/listing\/DepoKapsami['"]/)
    expect(sunucu).toMatch(/depo-kapsami-saf/)
    expect(readFileSync(path.join(siteKok, 'components/ds/listing/DepoKapsamiSaglayici.tsx'), 'utf8').startsWith("'use client'")).toBe(true)
  })

  it('hiçbir panel ekranı depoKapsami={null} geçmez ve govde dosyaları taranır (tarama boş geçmez)', () => {
    const govdeler = readdirSync(panelKok, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => path.join(panelKok, d.name, 'govde.tsx'))
      .filter((p) => {
        try {
          readFileSync(p)
          return true
        } catch {
          return false
        }
      })
    expect(govdeler.length).toBeGreaterThanOrEqual(8)
    for (const p of govdeler) expect(yorumsuz(readFileSync(p, 'utf8')), p).not.toMatch(/depoKapsami=\{null\}/)
  })
})
