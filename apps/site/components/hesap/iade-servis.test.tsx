import { cleanup, configure, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'

import type { HesapAdresi } from '@/lib/hesap/adres'

import { hesapMetniDilden } from './dilden-metin'
import { IadeServis, type IadeServisProps } from './iade-servis'
import { IADE_NEDENLERI, SERVIS_ZAMANLARI } from './iade-servis-ortak'

/**
 * Hesabım "İade ve servis" (TSR-199, HT-18..21, HT-25, HT-26; onaylı karar 6; prototip düzeni ALT-392, Hesap.dc A4, F3..F6): sipariş ve kayıt servisi yokken
 * ekran UÇSUZ boş durumla çizilir (gizlenmez); h1 karşılamadır, "İade ve Servis" kart başlığıdır; dört özet kutusu, dört süzgeç, "Kayıt Listesi (Gruplu)" ve
 * sağda "N kayıt" her zaman; iki form sipariş, ürün, miktar, neden, fotoğraf alanlarıyla çizilir; boş gönderimde formun altında TEK satır hata (alan başına yok),
 * zorunlu alanlar doluysa gönderim kapalıdır ("Gönderim henüz açık değil") ve ağ çağrısı yapılmaz. Bedel onayı, aşama çizelgesi ve yazışma bu dilimde YOK.
 * Beklenen DAVRANIŞ şartnameden ve prototip dökümünden elle yazılmıştır.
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
  return { metin, karsilama: 'Merhaba, Ayşe', adresler: [ADRES], ozet: { acikServis: 0, bekleyenIade: 0, iade: 0, toplam: 0 }, yenileHref: '/tr/hesap?sekme=iade-servis', ...ek }
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('IadeServis · ekran (HT-18..21)', () => {
  it('h1 karşılamadır; "İade ve Servis" kart başlığıdır (h2) ve iki başlatma düğmesi onunla aynı satırdadır', () => {
    render(<IadeServis {...props()} />)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Merhaba, Ayşe')
    const baslik = screen.getByRole('heading', { level: 2, name: T('isv.baslik') })
    const kart = screen.getByRole('region', { name: T('isv.baslik') })
    expect(kart.contains(baslik)).toBe(true)
    expect(baslik.parentElement?.contains(screen.getByRole('button', { name: T('isv.iade-baslat') }))).toBe(true)
    expect(baslik.parentElement?.contains(screen.getByRole('button', { name: T('isv.servis-ac') }))).toBe(true)
  })

  it('dört özet kutusu sırayla: Açık Servis, Bekleyen İade, Garantide Ürün, Toplam Talep; hepsi 0', () => {
    render(<IadeServis {...props()} />)
    const ozet = screen.getByRole('group', { name: T('isv.ozet-aria') })
    const adlar = ['isv.o-acik-servis', 'isv.o-bekleyen-iade', 'isv.o-garantide', 'isv.o-toplam']
    expect(within(ozet).getAllByText(/./, { selector: 'span' }).map((e) => e.textContent)).toEqual(adlar.map(T))
    for (const ad of adlar) {
      const hucre = within(ozet).getByText(T(ad)).parentElement as HTMLElement
      expect(hucre.textContent).toContain('0')
    }
  })

  it('süzgeç: Hepsi seçili, Servis, İade ve Garantili ürünlerim; seçim değişir', () => {
    render(<IadeServis {...props()} />)
    const cubuk = screen.getByRole('group', { name: T('isv.liste-aria') })
    const dugmeler = within(cubuk).getAllByRole('button')
    expect(dugmeler.map((d) => d.textContent)).toEqual([T('isv.s-hepsi'), T('isv.s-servis'), T('isv.s-iade'), T('isv.s-garanti')])
    expect(dugmeler.map((d) => d.getAttribute('aria-pressed'))).toEqual(['true', 'false', 'false', 'false'])
    fireEvent.click(dugmeler[2] as HTMLElement)
    expect(within(cubuk).getAllByRole('button').map((d) => d.getAttribute('aria-pressed'))).toEqual(['false', 'false', 'true', 'false'])
  })

  it('F6: Garantili ürünlerim süzgeci kart başlığını "Garantili ürünlerim" + "0 cihaz" yapar ve cihaz boş metnini gösterir; Hepsi geri döner', () => {
    render(<IadeServis {...props({ ozet: { acikServis: 0, bekleyenIade: 1, iade: 3, toplam: 3 } })} />)
    const cubuk = screen.getByRole('group', { name: T('isv.liste-aria') })
    expect(screen.getByText(T('isv.liste'))).toBeTruthy()
    fireEvent.click(within(cubuk).getByRole('button', { name: T('isv.s-garanti') }))
    // Düğme adı da "Garantili ürünlerim": kart başlığı süzgeç çubuğunun dışındaki öğedir.
    const baslik = screen.getAllByText(T('isv.gr-liste')).find((e) => !cubuk.contains(e)) as HTMLElement
    expect(baslik).toBeTruthy()
    expect(screen.getByText(T('isv.gr-n').replace('{n}', '0'))).toBeTruthy()
    expect(screen.getByText(T('isv.gr-bos'))).toBeTruthy()
    expect(screen.queryByText(T('isv.liste'))).toBeNull()
    expect(screen.queryByText(T('isv.bos'))).toBeNull()
    fireEvent.click(within(cubuk).getByRole('button', { name: T('isv.s-hepsi') }))
    expect(screen.getByText(T('isv.liste'))).toBeTruthy()
    expect(screen.getByText(T('isv.kayit-n').replace('{n}', '3'))).toBeTruthy()
    expect(screen.queryByText(T('isv.gr-bos'))).toBeNull()
  })

  it('kayıt listesi: "Kayıt Listesi (Gruplu)" başlığı ve sağda "0 kayıt" HER ZAMAN görünür, boş metin altındadır; tablo, aşama çizelgesi, yazışma, bedel onayı YOK', () => {
    render(<IadeServis {...props()} />)
    const baslik = screen.getByText(T('isv.liste'))
    const sayac = screen.getByText(T('isv.kayit-n').replace('{n}', '0'))
    expect(baslik.parentElement).toBe(sayac.parentElement)
    const bos = screen.getByText(T('isv.bos'))
    expect(baslik.parentElement?.contains(bos)).toBe(false)
    expect(baslik.parentElement?.nextElementSibling).toBe(bos)
    expect(screen.queryByRole('table')).toBeNull()
    for (const ad of ['isv.cizelge', 'isv.yazisma', 'isv.bo-soru']) expect(screen.queryByText(T(ad))).toBeNull()
  })

  it('dolu sayıda da "N kayıt" görünür ve boş metin çıkmaz', () => {
    render(<IadeServis {...props({ ozet: { acikServis: 0, bekleyenIade: 1, iade: 2, toplam: 2 } })} />)
    expect(screen.getByText(T('isv.liste'))).toBeTruthy()
    expect(screen.getByText(T('isv.kayit-n').replace('{n}', '2'))).toBeTruthy()
    expect(screen.queryByText(T('isv.bos'))).toBeNull()
  })

  it('axe: kapalı ekranda ihlal yok', async () => {
    const { container } = render(<IadeServis {...props()} />)
    expect((await axe(container)).violations).toEqual([])
  })

  const deger = (ad: string) => (within(screen.getByRole('group', { name: T('isv.ozet-aria') })).getByText(T(ad)).parentElement as HTMLElement).querySelector('strong')?.textContent

  it('HT-19: özet kutuları okunan iade kayıtlarından gelir (4 kutu; garantide ürün kaynağı yok, 0)', () => {
    render(<IadeServis {...props({ ozet: { acikServis: 0, bekleyenIade: 2, iade: 3, toplam: 3 } })} />)
    expect(deger('isv.o-acik-servis')).toBe('0')
    expect(deger('isv.o-bekleyen-iade')).toBe('2')
    expect(deger('isv.o-garantide')).toBe('0')
    expect(deger('isv.o-toplam')).toBe('3')
    expect(within(screen.getByRole('group', { name: T('isv.ozet-aria') })).getAllByText(/./, { selector: 'strong' })).toHaveLength(4)
  })

  it('HT-19: iade okunamadıysa kutular "0" değil "–" gösterir ve liste "okunamadı" der, "kayıt yok" demez', () => {
    render(<IadeServis {...props({ ozet: null })} />)
    for (const ad of ['isv.o-acik-servis', 'isv.o-bekleyen-iade', 'isv.o-garantide', 'isv.o-toplam']) expect(deger(ad)).toBe('–')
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

  it('boş Gönder: formun altında TEK satır hata (15/600 kırmızı, Panel hata satırı), alan başına hata YOK, ağ çağrısı yok, panel açık', () => {
    const fetchSahte = vi.fn()
    vi.stubGlobal('fetch', fetchSahte)
    const panel = ac()
    expect(within(panel).queryByRole('alert')).toBeNull()
    fireEvent.click(within(panel).getByRole('button', { name: T('isv.gonder') }))
    const hatalar = within(panel).getAllByRole('alert')
    expect(hatalar).toHaveLength(1)
    expect(hatalar[0]?.textContent).toBe('Sipariş, ürün, miktar ve neden gerekli.')
    expect(hatalar[0]?.textContent).toBe(T('isv.h-iade'))
    expect(panel.querySelector('[aria-invalid="true"]')).toBeNull()
    expect(within(panel).queryByRole('status')).toBeNull()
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

  it('boş Gönder: formun altında TEK satır servis hatası; alan başına hata yok', () => {
    const fetchSahte = vi.fn()
    vi.stubGlobal('fetch', fetchSahte)
    const panel = ac()
    fireEvent.click(within(panel).getByRole('button', { name: T('isv.gonder') }))
    const hatalar = within(panel).getAllByRole('alert')
    expect(hatalar).toHaveLength(1)
    expect(hatalar[0]?.textContent).toBe('Cihaz, sorun, adres ve uygun zaman gerekli.')
    expect(hatalar[0]?.textContent).toBe(T('isv.h-servis'))
    expect(panel.querySelector('[aria-invalid="true"]')).toBeNull()
    expect(fetchSahte).not.toHaveBeenCalled()
  })

  it('zorunlu alanlar (cihaz, sorun, adres, uygun zaman) doluysa hata kalkar ve "Gönderim henüz açık değil" der; ağ çağrısı yok', () => {
    const fetchSahte = vi.fn()
    vi.stubGlobal('fetch', fetchSahte)
    const panel = ac()
    fireEvent.click(within(panel).getByRole('button', { name: T('isv.gonder') }))
    expect(within(panel).getAllByRole('alert')).toHaveLength(1)
    // Cihaz elle yazılacaksa adı da gerekir: seçim tek başına yetmez.
    fireEvent.change(within(panel).getByRole('combobox', { name: T('isv.f-cihaz') }), { target: { value: 'elle' } })
    fireEvent.click(within(panel).getByRole('button', { name: T('isv.gonder') }))
    expect(within(panel).getAllByRole('alert')[0]?.textContent).toBe(T('isv.h-servis'))
    fireEvent.change(within(panel).getByRole('textbox', { name: T('isv.f-cihaz-ad') }), { target: { value: 'Fan X' } })
    fireEvent.change(within(panel).getByRole('textbox', { name: new RegExp(T('isv.f-sorun')) }), { target: { value: 'Çalışmıyor' } })
    fireEvent.change(within(panel).getByRole('combobox', { name: T('isv.f-adres') }), { target: { value: 'a-1' } })
    fireEvent.change(within(panel).getByRole('combobox', { name: T('isv.f-zaman') }), { target: { value: 'farketmez' } })
    fireEvent.click(within(panel).getByRole('button', { name: T('isv.gonder') }))
    expect(within(panel).queryByRole('alert')).toBeNull()
    expect(within(panel).getByRole('status').textContent).toBe(T('geriarama.kapali'))
    expect(fetchSahte).not.toHaveBeenCalled()
  })

  it('panel her açılışta boş form ve temiz ileti ile açılır (önceki hata kalmaz)', () => {
    render(<IadeServis {...props()} />)
    fireEvent.click(screen.getByRole('button', { name: T('isv.servis-ac') }))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: T('isv.gonder') }))
    expect(within(screen.getByRole('dialog')).getAllByRole('alert')).toHaveLength(1)
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: T('t.vazgec') }))
    fireEvent.click(screen.getByRole('button', { name: T('isv.iade-baslat') }))
    expect(within(screen.getByRole('dialog')).queryByRole('alert')).toBeNull()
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
