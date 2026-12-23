import { cleanup, configure, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import type { HesapAdresi } from '@/lib/hesap/adres'
import { hesapMetniDilden } from './dilden-metin'
import { IADE_NEDENLERI, SERVIS_ZAMANLARI } from './iade-servis-ortak'
import { IadeServis, type IadeServisProps } from './iade-servis'

/**
 * Hesabım "İade ve servis" (TSR-199, HT-18..21, HT-25, HT-26; onaylı karar 6): sipariş ve kayıt servisi yokken ekran UÇSUZ boş durumla çizilir
 * (gizlenmez); iki form sipariş, ürün, miktar, neden, fotoğraf alanlarıyla çizilir, gönderim kapalıdır ("Gönderim henüz açık değil") ve ağ
 * çağrısı yapılmaz. Garanti sekmesi, bedel onayı, aşama çizelgesi ve yazışma bu dilimde YOK. Beklenen DAVRANIŞ şartnameden elle yazılmıştır.
 */

vi.setConfig({ testTimeout: 30_000 })
configure({ asyncUtilTimeout: 30_000 })

const metin = hesapMetniDilden('tr')
const T = (anahtar: string): string => metin[anahtar] ?? `⟦${anahtar}⟧`

const ADRES: HesapAdresi = {
  id: 'a-1',
  label: 'Ev',
  full_name: 'Ayşe Kaya',
  phone: null,
  address_line: 'Gül Sk. 1',
  city: 'İstanbul',
  district: 'Kadıköy',
  postal_code: null,
  country: 'TR',
  is_default_shipping: true,
  is_default_billing: false,
}

function props(ek: Partial<IadeServisProps> = {}): IadeServisProps {
  return { metin, adresler: [ADRES], ozet: { acikServis: 0, bekleyenIade: 0, iade: 0, toplam: 0 }, yenileHref: '/tr/hesap?sekme=iade-servis', ...ek }
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('IadeServis · ekran (HT-18..21)', () => {
  it('h1 "İade ve Servis" ve iki başlatma düğmesi aynı satırda', () => {
    render(<IadeServis {...props()} />)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(T('isv.baslik'))
    expect(screen.getByRole('button', { name: T('isv.iade-baslat') })).toBeTruthy()
    expect(screen.getByRole('button', { name: T('isv.servis-ac') })).toBeTruthy()
  })

  it('özet kutuları sıfırdır; Garantide ürün kutusu çizilmez (garanti kapsam dışı)', () => {
    render(<IadeServis {...props()} />)
    const ozet = screen.getByRole('group', { name: T('isv.ozet-aria') })
    for (const ad of ['isv.o-acik-servis', 'isv.o-bekleyen-iade', 'isv.o-toplam']) {
      const hucre = within(ozet).getByText(T(ad)).parentElement as HTMLElement
      expect(hucre.textContent).toContain('0')
    }
    expect(within(ozet).queryByText(T('isv.o-garantide'))).toBeNull()
  })

  it('süzgeç: Hepsi seçili, Servis ve İade; "Garantili ürünlerim" sekmesi YOK; seçim değişir', () => {
    render(<IadeServis {...props()} />)
    const cubuk = screen.getByRole('group', { name: T('isv.liste-aria') })
    const dugmeler = within(cubuk).getAllByRole('button')
    expect(dugmeler.map((d) => d.textContent)).toEqual([T('isv.s-hepsi'), T('isv.s-servis'), T('isv.s-iade')])
    expect(dugmeler.map((d) => d.getAttribute('aria-pressed'))).toEqual(['true', 'false', 'false'])
    expect(screen.queryByText(T('isv.gr-liste'))).toBeNull()
    fireEvent.click(dugmeler[2] as HTMLElement)
    expect(within(cubuk).getAllByRole('button').map((d) => d.getAttribute('aria-pressed'))).toEqual(['false', 'false', 'true'])
  })

  it('kayıt listesi boş durumdur: tablo, aşama çizelgesi, yazışma, bedel onayı YOK', () => {
    render(<IadeServis {...props()} />)
    expect(screen.getByText(T('isv.bos'))).toBeTruthy()
    expect(screen.queryByRole('table')).toBeNull()
    for (const ad of ['isv.cizelge', 'isv.yazisma', 'isv.bo-soru']) expect(screen.queryByText(T(ad))).toBeNull()
  })

  it('axe: kapalı ekranda ihlal yok', async () => {
    const { container } = render(<IadeServis {...props()} />)
    expect((await axe(container)).violations).toEqual([])
  })

  const deger = (ad: string) => (within(screen.getByRole('group', { name: T('isv.ozet-aria') })).getByText(T(ad)).parentElement as HTMLElement).querySelector('strong')?.textContent

  it('HT-19: özet kutuları okunan iade kayıtlarından gelir (3 kutu, garanti yok)', () => {
    render(<IadeServis {...props({ ozet: { acikServis: 0, bekleyenIade: 2, iade: 3, toplam: 3 } })} />)
    expect(deger('isv.o-acik-servis')).toBe('0')
    expect(deger('isv.o-bekleyen-iade')).toBe('2')
    expect(deger('isv.o-toplam')).toBe('3')
    expect(within(screen.getByRole('group', { name: T('isv.ozet-aria') })).getAllByText(/./, { selector: 'strong' })).toHaveLength(3)
  })

  it('HT-19: iade okunamadıysa kutular "0" değil "–" gösterir ve liste "okunamadı" der, "kayıt yok" demez', () => {
    render(<IadeServis {...props({ ozet: null })} />)
    for (const ad of ['isv.o-acik-servis', 'isv.o-bekleyen-iade', 'isv.o-toplam']) expect(deger(ad)).toBe('–')
    expect(screen.getByRole('alert').textContent).toBe(T('hesap.liste.okunamadi'))
    expect(screen.queryByText(T('isv.bos'))).toBeNull()
    expect(screen.getByRole('link', { name: T('ck.r-tekrar') }).getAttribute('href')).toBe('/tr/hesap?sekme=iade-servis')
  })

  it('HT-19: kayıt yok (okuma başarılı) ile okunamadı ayrı iletidir', () => {
    render(<IadeServis {...props()} />)
    expect(screen.getByText(T('isv.bos'))).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(T('isv.bos')).not.toBe(T('hesap.liste.okunamadi'))
  })

  it('HT-20: süzgeç gösterilen kaydı gerçekten süzer (Hepsi 3, Servis 0, İade 3)', () => {
    render(<IadeServis {...props({ ozet: { acikServis: 0, bekleyenIade: 1, iade: 3, toplam: 3 } })} />)
    const cubuk = screen.getByRole('group', { name: T('isv.liste-aria') })
    expect(screen.getByText(T('isv.kayit-n').replace('{n}', '3'))).toBeTruthy()
    fireEvent.click(within(cubuk).getByRole('button', { name: T('isv.s-servis') }))
    expect(screen.getByText(T('isv.bos'))).toBeTruthy()
    expect(screen.queryByText(T('isv.kayit-n').replace('{n}', '3'))).toBeNull()
    fireEvent.click(within(cubuk).getByRole('button', { name: T('isv.s-iade') }))
    expect(screen.getByText(T('isv.kayit-n').replace('{n}', '3'))).toBeTruthy()
  })
})

describe('IadeServis · iade formu (HT-25)', () => {
  const ac = () => {
    render(<IadeServis {...props()} />)
    fireEvent.click(screen.getByRole('button', { name: T('isv.iade-baslat') }))
    return screen.getByRole('dialog')
  }

  it('sipariş, ürün, miktar, neden, açıklama ve fotoğraf alanları çizilir', () => {
    const panel = ac()
    for (const ad of ['isv.f-siparis', 'isv.f-urun', 'isv.f-miktar', 'isv.f-neden', 'isv.f-aciklama']) expect(within(panel).getAllByText(T(ad)).length).toBeGreaterThan(0)
    expect(within(panel).getByText(T('isv.f-foto').replace('{n}', '6'))).toBeTruthy()
    expect(within(panel).getByText(T('pk.gorsel-dugme'))).toBeTruthy()
  })

  it('Gönder: "Gönderim henüz açık değil" der, ağ çağrısı yapmaz, panel açık kalır', () => {
    const fetchSahte = vi.fn()
    vi.stubGlobal('fetch', fetchSahte)
    const panel = ac()
    expect(within(panel).queryByText(T('geriarama.kapali'))).toBeNull()
    fireEvent.click(within(panel).getByRole('button', { name: T('isv.gonder') }))
    expect(within(panel).getByRole('status').textContent).toBe(T('geriarama.kapali'))
    expect(fetchSahte).not.toHaveBeenCalled()
    expect(screen.getByRole('dialog')).toBeTruthy()
  })

  it('Vazgeç paneli kapatır', () => {
    const panel = ac()
    fireEvent.click(within(panel).getByRole('button', { name: T('t.vazgec') }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('axe: açık iade formunda ihlal yok', async () => {
    ac()
    expect((await axe(screen.getByRole('dialog'))).violations).toEqual([])
  })
})

describe('IadeServis · servis formu (HT-26)', () => {
  const ac = () => {
    render(<IadeServis {...props()} />)
    fireEvent.click(screen.getByRole('button', { name: T('isv.servis-ac') }))
    return screen.getByRole('dialog')
  }

  it('cihaz, seri, sorun, servis adresi, uygun zaman, açıklama ve fotoğraf alanları çizilir', () => {
    const panel = ac()
    for (const ad of ['isv.f-cihaz', 'isv.f-seri', 'isv.f-sorun', 'isv.f-adres', 'isv.f-zaman', 'isv.f-aciklama']) expect(within(panel).getAllByText(T(ad)).length).toBeGreaterThan(0)
    expect(within(panel).getByText(T('isv.f-foto').replace('{n}', '6'))).toBeTruthy()
  })

  it('Gönder: "Gönderim henüz açık değil" der ve ağ çağrısı yapmaz', () => {
    const fetchSahte = vi.fn()
    vi.stubGlobal('fetch', fetchSahte)
    const panel = ac()
    fireEvent.click(within(panel).getByRole('button', { name: T('isv.gonder') }))
    expect(within(panel).getByRole('status').textContent).toBe(T('geriarama.kapali'))
    expect(fetchSahte).not.toHaveBeenCalled()
  })

  it('iki panel aynı anda açık olmaz: ikinci düğme öncekini kapatır', () => {
    render(<IadeServis {...props()} />)
    fireEvent.click(screen.getByRole('button', { name: T('isv.iade-baslat') }))
    fireEvent.click(screen.getByRole('button', { name: T('isv.servis-ac') }))
    expect(screen.getAllByRole('dialog')).toHaveLength(1)
  })
})

describe('seçenek listeleri (şartname HT-25, HT-26)', () => {
  it('iade nedenleri: altı seçenek, şartnamedeki sırayla', () => {
    expect(IADE_NEDENLERI.map((n) => T(n.anahtar))).toEqual([
      'Hasarlı geldi',
      'Yanlış ürün geldi',
      'Eksik parça',
      'Arızalı',
      'Siparişten vazgeçtim',
      'Diğer',
    ])
  })

  it('servis zamanları: dört seçenek, şartnamedeki sırayla', () => {
    expect(SERVIS_ZAMANLARI.map((n) => T(n.anahtar))).toEqual(['Hafta içi sabah', 'Hafta içi öğleden sonra', 'Cumartesi', 'Fark etmez'])
  })

  it('kodlar benzersiz', () => {
    expect(new Set(IADE_NEDENLERI.map((n) => n.deger)).size).toBe(6)
    expect(new Set(SERVIS_ZAMANLARI.map((n) => n.deger)).size).toBe(4)
  })
})
