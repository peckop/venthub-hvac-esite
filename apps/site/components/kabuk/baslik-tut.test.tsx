import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useBaslikGizli } from './baslik-gizleme'

/* TSR-324b "gizle ve tut": bölüme kaydırma başlığa `vh-baslik-tut` der; başlık yön ne olursa olsun kapanır ve kapalı kalır;
 * yalnız kullanıcının KENDİ kaydırması (tekerlek, dokunma, gezinme tuşu, kaydırma çubuğu) tutmayı bitirir, sonra bugünkü kural işler. */

let y = 500

function Deneme() {
  const { gizli, goster } = useBaslikGizli()
  return (
    <div>
      <p data-testid="durum">{gizli ? 'gizli' : 'acik'}</p>
      <button type="button" data-testid="goster" onClick={goster} />
    </div>
  )
}

const durum = () => screen.getByTestId('durum').textContent
const kaydir = (yeni: number) => {
  y = yeni
  act(() => {
    window.dispatchEvent(new Event('scroll'))
  })
}
const tut = () => act(() => void window.dispatchEvent(new CustomEvent('vh-baslik-tut', { detail: { tut: true } })))

describe('useBaslikGizli: gizle ve tut', () => {
  beforeEach(() => {
    y = 500
    vi.spyOn(window, 'scrollY', 'get').mockImplementation(() => y)
    Object.defineProperty(document.documentElement, 'scrollHeight', { configurable: true, get: () => 6000 })
    Object.defineProperty(document.documentElement, 'clientWidth', { configurable: true, get: () => 1000 })
    render(<Deneme />)
  })
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
    document.body.innerHTML = ''
  })

  it('başlangıçta açık; "tut" olayı başlığı kapatır', () => {
    expect(durum()).toBe('acik')
    tut()
    expect(durum()).toBe('gizli')
  })

  it('tutarken YUKARI kaydırma (bölüme kaydırmanın kendisi) başlığı açmaz; aşağı da kapalı kalır', () => {
    tut()
    kaydir(400)
    kaydir(200)
    expect(durum()).toBe('gizli')
    kaydir(900)
    expect(durum()).toBe('gizli')
  })

  it('tutarken ilk 80 px ya da sayfa dibi bile başlığı açmaz (varış sonu kapalı kalır)', () => {
    tut()
    kaydir(0)
    expect(durum()).toBe('gizli')
    kaydir(6000 - 768)
    expect(durum()).toBe('gizli')
  })

  it.each([
    ['tekerlek', () => fireEvent.wheel(document.body)],
    ['dokunma', () => fireEvent.touchStart(document.body)],
    ['gezinme tuşu', () => fireEvent.keyDown(document.body, { key: 'PageDown' })],
    ['kaydırma çubuğu', () => fireEvent.pointerDown(document.body, { clientX: 1000 })],
  ])('kullanıcı kendisi kaydırırsa (%s) tutma biter; yukarı kayınca bugünkü kural başlığı açar', (_ad, girdi) => {
    tut()
    girdi()
    expect(durum()).toBe('gizli') // olay başlığı kendisi açmaz; kural sonraki kaydırmada işler
    kaydir(300)
    expect(durum()).toBe('acik')
  })

  it('harf tuşu ya da sayfa içi tıklama tutmayı bitirmez', () => {
    tut()
    fireEvent.keyDown(document.body, { key: 'a' })
    fireEvent.pointerDown(document.body, { clientX: 400 })
    kaydir(300)
    expect(durum()).toBe('gizli')
  })

  it('başlıkta açık menü varsa "tut" yok sayılır (bugünkü davranış)', () => {
    const p = document.createElement('header')
    p.setAttribute('data-kabuk-baslik', '')
    const d = document.createElement('button')
    d.setAttribute('aria-expanded', 'true')
    p.appendChild(d)
    document.body.appendChild(p)
    tut()
    expect(durum()).toBe('acik')
  })

  it('odak gizli başlığa girince (goster) tutma da biter', () => {
    tut()
    fireEvent.click(screen.getByTestId('goster'))
    expect(durum()).toBe('acik')
    kaydir(900)
    expect(durum()).toBe('gizli') // bugünkü kural: aşağı kayınca gizli
  })
})
