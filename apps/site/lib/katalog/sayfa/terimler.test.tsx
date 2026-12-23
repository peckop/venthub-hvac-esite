import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { TermText } from '@/components/ds/content/TermText'
import { DILLER, type Dil } from '@/lib/dil'
import { rotaAdresi } from '@/lib/rota'
import sozluk from './terimler.json'
import { terimListesi } from './terimler'

afterEach(cleanup)

/** Her terim için TermText'e verilecek bir cümle (terim ya da eş yazımı geçer). */
const ORNEK: Record<Dil, Record<string, string>> = {
  tr: {
    'karma akışlı': 'Bu karma akışlı fan sessizdir.',
    EC: 'EC motorlu fan.',
    '0–10 V': '0–10 V ile hız ayarı.',
    'dB(A)': 'Ses seviyesi 28 dB(A).',
  },
  en: {
    'mixed flow': 'A mixed flow impeller.',
    EC: 'An EC motor fan.',
    '0–10 V': 'Speed set with 0–10 V.',
    'dB(A)': 'Sound level 28 dB(A).',
  },
}

describe('terimListesi (TSR-217): terimler.json her terimi TermText terim kutusuna çevirir', () => {
  for (const dil of DILLER) {
    it(`${dil}: json'daki her terim listede, aynı sırada; tanım ve eş yazımlar korunur`, () => {
      const liste = terimListesi(dil, 'Rehberde oku →')
      const ham = sozluk[dil]
      expect(liste.map((t) => t.terim)).toEqual(ham.map((t) => t.terim))
      expect(liste.map((t) => t.tanim)).toEqual(ham.map((t) => t.tanim))
      expect(liste.length).toBe(4)
    })

    for (const t of terimListesi(dil, 'Rehberde oku →')) {
      it(`${dil}: "${t.terim}" metinde kutu üretir ve tanımı DOM'dadır`, () => {
        const cumle = ORNEK[dil][t.terim]
        expect(cumle, 'her terimin örnek cümlesi olmalı').toBeDefined()
        render(<TermText metin={cumle ?? ''} dil={dil === 'tr' ? 'TR' : 'EN'} terimler={terimListesi(dil, 'Rehberde oku →')} />)
        expect(screen.getByRole('button', { name: t.terim })).toBeTruthy()
        expect(document.body.textContent).toContain(t.tanim)
      })
    }
  }

  it('terimler.json kapsamı: örnek cümle tablosu json ile birebir aynı terim kümesinde (yeni terim eklenince test eksik kalmaz)', () => {
    for (const dil of DILLER) {
      expect(Object.keys(ORNEK[dil]).sort()).toEqual(sozluk[dil].map((t) => t.terim).sort())
    }
  })

  it('TR eş yazım: "karışık akışlı" karma akışlı kutusunu açar (11-24 kararı)', () => {
    render(<TermText metin="Karışık akışlı kanal fanı." dil="TR" terimler={terimListesi('tr', 'Rehberde oku →')} />)
    expect(screen.getByRole('button', { name: 'Karışık akışlı' })).toBeTruthy()
  })

  it('TR: rehberi olan terimlerin href değeri adres üreticisindendir ("Rehberde oku →"); rehberi olmayanda href yok', () => {
    const liste = terimListesi('tr', 'Rehberde oku →')
    const karma = liste.find((t) => t.terim === 'karma akışlı')
    const db = liste.find((t) => t.terim === 'dB(A)')
    const ec = liste.find((t) => t.terim === 'EC')
    expect(karma?.href).toBe(rotaAdresi('rehber', 'radyal-aksiyel-fan-secimi', 'tr'))
    expect(karma?.href).toBe('/tr/bilgi-merkezi/radyal-fan-mi-aksiyel-fan-mi')
    expect(db?.href).toBe('/tr/bilgi-merkezi/sessiz-fan-nasil-secilir')
    expect(karma?.hrefMetin).toBe('Rehberde oku →')
    expect(ec?.href).toBeUndefined()
    expect(ec?.hrefMetin).toBeUndefined()
  })

  it('EN: rehber yazısının EN adresi yok; href ve hrefMetin hiç verilmez (ölü bağlantı yok)', () => {
    for (const t of terimListesi('en', 'Read the guide →')) {
      expect(t.href).toBeUndefined()
      expect(t.hrefMetin).toBeUndefined()
    }
  })

  it('TR: terim metinde varken tanım kutusunda "Rehberde oku →" bağlantısı render edilir', () => {
    const { container } = render(<TermText metin="Ses seviyesi 28 dB(A)." dil="TR" terimler={terimListesi('tr', 'Rehberde oku →')} />)
    const bag = container.querySelector('a')
    expect(bag?.getAttribute('href')).toBe('/tr/bilgi-merkezi/sessiz-fan-nasil-secilir')
    expect(bag?.textContent).toContain('Rehberde oku →')
  })

  it('terimi geçmeyen metinde kutu çıkmaz', () => {
    render(<TermText metin="Sade bir cümle." dil="TR" terimler={terimListesi('tr', 'Rehberde oku →')} />)
    expect(screen.queryByRole('button')).toBeNull()
  })
})
