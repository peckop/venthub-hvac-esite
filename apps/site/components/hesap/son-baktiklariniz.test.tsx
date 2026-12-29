import { act, cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { secimYaz } from '@/components/kabuk/cerez-kayit'
import { urunKartiMetniDilden } from '@/lib/katalog/sayfa/anasayfa-metin'
import { SON_GEZ_ANAHTARI, SON_GEZILENLER } from '@/lib/katalog/sayfa/son-gezilen'
import { hesapMetniDilden } from './dilden-metin'
import { SON_BAKTIKLARINIZ_EN_COK, SonBaktiklariniz } from './son-baktiklariniz'

/**
 * Hesabım "Son baktıklarınız" (HB-13): tarayıcıdaki `vh-son-gez` kaydından en çok dört ürün kartı; kayıt yoksa bölüm çizilmez; tek tür ürün.
 * Beklenen davranış prototipten (`Hesap.dc.html` satır 44, 173) elle yazılmıştır.
 */

vi.setConfig({ testTimeout: 30_000 })

const metin = hesapMetniDilden('tr')
const T = (anahtar: string): string => metin[anahtar] ?? `⟦${anahtar}⟧`

const kayit = (n: number) => ({
  sku: `SKU-${n}`,
  adlar: { tr: `Fan ${n}`, en: `Fan EN ${n}` },
  adresler: { tr: `/tr/urunler/fan-${n}`, en: `/en/products/fan-${n}` },
})

const yaz = (sayi: number) => localStorage.setItem(SON_GEZ_ANAHTARI, JSON.stringify(Array.from({ length: sayi }, (_v, i) => kayit(i + 1))))

// ALT-488: kayıt İşlevsel çerez grubundandır; bu dosyadaki testler İşlevsel açıkken koşar (kapalı hâl en altta).
beforeEach(() => {
  localStorage.clear()
  secimYaz({ islevsel: true })
})
afterEach(cleanup)

describe('SonBaktiklariniz', () => {
  it('İşlevsel KAPALIYKEN kayıt tarayıcıda dursa da bölüm çizilmez; kapatılınca açık bölüm boşalır', () => {
    yaz(2)
    const { container } = render(<SonBaktiklariniz metin={metin} kartMetni={urunKartiMetniDilden('tr')} dil="tr" />)
    expect(screen.getByText('Fan 1')).toBeTruthy()
    act(() => secimYaz({ islevsel: false })) // kapatmak üç kaydı siler ve bölüm kendiliğinden kalkar
    expect(localStorage.getItem(SON_GEZ_ANAHTARI)).toBeNull()
    expect(container.firstChild).toBeNull()
    localStorage.setItem(SON_GEZ_ANAHTARI, JSON.stringify([kayit(1)])) // izinsiz kalmış kayıt okunmaz
    cleanup()
    const yeniden = render(<SonBaktiklariniz metin={metin} kartMetni={urunKartiMetniDilden('tr')} dil="tr" />)
    expect(yeniden.container.firstChild).toBeNull()
  })

  it('kayıt yoksa bölüm HİÇ çizilmez (başlık da yok)', () => {
    const { container } = render(<SonBaktiklariniz metin={metin} kartMetni={urunKartiMetniDilden('tr')} dil="tr" />)
    expect(container.firstChild).toBeNull()
    expect(screen.queryByText(T('hs.son'))).toBeNull()
  })

  it('bozuk kayıt (geçersiz JSON) bölümü gizler, hata fırlatmaz', () => {
    localStorage.setItem(SON_GEZ_ANAHTARI, '{bozuk')
    const { container } = render(<SonBaktiklariniz metin={metin} kartMetni={urunKartiMetniDilden('tr')} dil="tr" />)
    expect(container.firstChild).toBeNull()
  })

  it('kayıt varsa başlık ve ürün kartları: ad o dildedir, kart ürün sayfasına bağlanır', () => {
    yaz(2)
    render(<SonBaktiklariniz metin={metin} kartMetni={urunKartiMetniDilden('tr')} dil="tr" />)
    const bolum = screen.getByRole('region', { name: T('hs.son') })
    expect(within(bolum).getByRole('heading', { name: T('hs.son') })).toBeTruthy()
    expect(within(bolum).getByText('Fan 1')).toBeTruthy()
    expect(within(bolum).getByText('Fan 2')).toBeTruthy()
    expect(bolum.querySelector('a[href="/tr/urunler/fan-1"]')).not.toBeNull()
    // STS-151: kart sözcük kümesi ProductCard'ınkidir; eksik anahtar ham "⟦ds.…⟧" olarak ekrana çıkmaz.
    expect(bolum.textContent).not.toContain('⟦')
  })

  it('EN: ad ve adres İngilizce kayıttan gelir', () => {
    yaz(1)
    render(<SonBaktiklariniz metin={hesapMetniDilden('en')} kartMetni={urunKartiMetniDilden('en')} dil="en" />)
    expect(screen.getByText('Fan EN 1')).toBeTruthy()
    expect(document.querySelector('a[href="/en/products/fan-1"]')).not.toBeNull()
  })

  it('en çok dört kart (prototip SG.slice(0, 4))', () => {
    yaz(7)
    render(<SonBaktiklariniz metin={metin} kartMetni={urunKartiMetniDilden('tr')} dil="tr" />)
    expect(SON_BAKTIKLARINIZ_EN_COK).toBe(4)
    expect(document.querySelectorAll('[data-hesap-son] > *')).toHaveLength(4)
    expect(screen.queryByText('Fan 5')).toBeNull()
  })

  it('kayıt sonradan yazılınca bölüm belirir (tarayıcı kaydı abonelikle okunur)', () => {
    render(<SonBaktiklariniz metin={metin} kartMetni={urunKartiMetniDilden('tr')} dil="tr" />)
    expect(screen.queryByText(T('hs.son'))).toBeNull()
    act(() => SON_GEZILENLER.ekle(kayit(1)))
    expect(screen.getByText('Fan 1')).toBeTruthy()
  })

  it('axe: ihlal yok', async () => {
    yaz(2)
    const { container } = render(<SonBaktiklariniz metin={metin} kartMetni={urunKartiMetniDilden('tr')} dil="tr" />)
    expect((await axe(container)).violations).toEqual([])
  })
})
