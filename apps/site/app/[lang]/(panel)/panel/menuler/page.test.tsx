import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ALT_SUTUNLAR, type BantBaglantisi, IKINCI_SIRA } from '@/components/kabuk/bant-menu'
import { bantAdresleriDilden } from '@/components/kabuk/dilden-metin'
import MenulerSayfasi from './page'

/** URN-385: panel › Menüler (salt okunur). Ağ yok, veri tabanı yok: kapı sahte; sayfa Supabase'e hiç istek atmaz. */
const kapi = vi.hoisted(() => vi.fn<() => Promise<void>>())
const istemciFabrikasi = vi.hoisted(() => vi.fn())
vi.mock('@/lib/yetki', () => ({ panelKapisi: kapi }))
vi.mock('@/lib/supabase/sunucu', () => ({ supabaseSunucuIstemcisi: istemciFabrikasi }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))

const HENUZ = 'Henüz açık değil'

async function ac(lang = 'tr', yer?: string | string[]) {
  const sayfa = await MenulerSayfasi({ params: Promise.resolve({ lang }), searchParams: Promise.resolve(yer === undefined ? {} : { yer }) })
  render(sayfa)
}

/** Kabukla aynı kural: adresi çözülmeyen bağlantı listelenmez (bugün `nasil-teklif`); beklenen sayılar sitenin adres çözümünden türetilir. */
const cozulenler = (baglantilar: readonly BantBaglantisi[]) => {
  const adresler = bantAdresleriDilden('tr')
  return baglantilar.filter((b) => adresler[b.kimlik] !== undefined)
}

const ustKartlar = () => [...document.querySelectorAll('li[data-seviye="ust"]')]
const altKartlar = () => [...document.querySelectorAll('li[data-seviye="alt"]')]

beforeEach(() => {
  kapi.mockReset()
  kapi.mockResolvedValue(undefined)
  istemciFabrikasi.mockReset()
})
afterEach(cleanup)

describe('Panel › Menüler', () => {
  it('kapı ilk ifadedir: kapı fırlatırsa hiçbir şey çizilmez ve veri tabanı kurulmaz', async () => {
    kapi.mockRejectedValueOnce(new Error('404'))
    await expect(MenulerSayfasi({ params: Promise.resolve({ lang: 'tr' }) })).rejects.toThrow('404')
    expect(istemciFabrikasi).not.toHaveBeenCalled()
  })

  it('bilinmeyen dil 404 verir', async () => {
    await expect(MenulerSayfasi({ params: Promise.resolve({ lang: 'xx' }) })).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('üst menü: öğe sayısı IKINCI_SIRA kadar, etiket "Öğe n", alt öğe yok; veri tabanına istek yok', async () => {
    await ac('tr')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Menüler')
    expect(ustKartlar()).toHaveLength(IKINCI_SIRA.length)
    expect(altKartlar()).toHaveLength(0)
    expect(ustKartlar().map((k) => k.getAttribute('data-oge'))).toEqual(IKINCI_SIRA.map((b) => b.kimlik))
    expect(ustKartlar().map((k) => k.querySelector('[data-oge-etiket]')?.textContent)).toEqual(IKINCI_SIRA.map((_, i) => `Öğe ${i + 1}`))
    expect(document.querySelector('li[data-oge="markalar"]')?.textContent).toContain('Markalar')
    expect(document.querySelector('li[data-oge="markalar"] a, li[data-oge="markalar"] input')).not.toBeNull()
    expect(istemciFabrikasi).not.toHaveBeenCalled()
  })

  it('üst menü: hedef türü "Site sayfası", hedef sitenin /tr adresi; ad alanları boş ve gri yer tutucu varsayılan ad', async () => {
    await ac('tr')
    const kart = document.querySelector('li[data-oge="markalar"]')
    const alanlar = [...(kart?.querySelectorAll('input') ?? [])] as HTMLInputElement[]
    expect(alanlar).toHaveLength(4)
    expect(alanlar.every((a) => a.disabled)).toBe(true)
    expect(alanlar[0]?.value).toBe('')
    expect(alanlar[0]?.placeholder).toBe('Markalar')
    expect(alanlar[1]?.value).toBe('')
    expect(alanlar[1]?.placeholder).toBe('Brands')
    expect(alanlar[2]?.value).toBe('Site sayfası')
    expect(alanlar[3]?.value).toMatch(/^\/tr\//)
  })

  it('altbilgi (?yer=alt): sütun sayısı ALT_SUTUNLAR kadar, alt öğe sayısı bağlantı toplamı kadar; "Öğe n › alt öğe k"', async () => {
    await ac('tr', 'alt')
    expect(ustKartlar()).toHaveLength(ALT_SUTUNLAR.length)
    expect(altKartlar()).toHaveLength(ALT_SUTUNLAR.reduce((t, s) => t + cozulenler(s.baglantilar).length, 0))
    expect(ustKartlar().map((k) => k.getAttribute('data-oge'))).toEqual(ALT_SUTUNLAR.map((s) => s.baslik))
    const ilkSutun = ustKartlar()[0]
    expect(ilkSutun?.querySelectorAll('li[data-seviye="alt"]')).toHaveLength(cozulenler(ALT_SUTUNLAR[0]?.baglantilar ?? []).length)
    expect(altKartlar()[0]?.querySelector('[data-oge-etiket]')?.textContent).toBe('Öğe 1 › alt öğe 1')
    expect(screen.getByText('Ürünler')).toBeTruthy()
    expect(screen.getByText('Ürün ağacı')).toBeTruthy()
    expect(document.querySelector('[data-yer="alt"]')?.getAttribute('aria-current')).toBe('page')
    expect(document.querySelector('[data-yer="ust"]')?.getAttribute('aria-current')).toBeNull()
  })

  it('adresi çözülmeyen bağlantı (nasil-teklif) altbilgide listelenmez ve sayılmaz; kabukla aynı kural', async () => {
    expect(bantAdresleriDilden('tr')['nasil-teklif']).toBeUndefined()
    await ac('tr', 'alt')
    expect(document.querySelector('li[data-oge="nasil-teklif"]')).toBeNull()
    const destek = document.querySelector('li[data-oge="f.destek"]')
    expect(destek?.querySelectorAll('li[data-seviye="alt"]')).toHaveLength(ALT_SUTUNLAR.find((s) => s.baslik === 'f.destek')?.baglantilar.filter((b) => b.kimlik !== 'nasil-teklif').length ?? -1)
  })

  it('geçersiz ya da dizi gelen yer üst menüye düşer; dizinin ilk değeri geçerlidir', async () => {
    await ac('tr', 'sağ')
    expect(ustKartlar()).toHaveLength(IKINCI_SIRA.length)
    expect(altKartlar()).toHaveLength(0)
    cleanup()
    await ac('tr', ['alt', 'ust'])
    expect(ustKartlar()).toHaveLength(ALT_SUTUNLAR.length)
  })

  it('yer seçici iki yeri bağlantı olarak verir (/tr/panel/menuler?yer=…) ve seçili yerin notu görünür', async () => {
    await ac('tr')
    expect(document.querySelector('[data-yer="ust"]')?.getAttribute('href')).toBe('/tr/panel/menuler?yer=ust')
    expect(document.querySelector('[data-yer="alt"]')?.getAttribute('href')).toBe('/tr/panel/menuler?yer=alt')
    expect(document.querySelector('[data-yer-notu]')?.textContent).toContain('Ürünler menüsünün yanındaki bağlantılar')
    cleanup()
    await ac('tr', 'alt')
    expect(document.querySelector('[data-yer-notu]')?.textContent).toContain('Her üst öğe bir sütun başlığıdır')
  })

  it('"kayıtlı menü yok" bilgisi her iki yerde de görünür', async () => {
    await ac('tr')
    expect(document.querySelector('[data-menu-kayit-yok]')?.textContent).toContain('Henüz kaydedilmiş menü yok; sitede varsayılan bağlantılar görünüyor.')
    cleanup()
    await ac('tr', 'alt')
    expect(document.querySelector('[data-menu-kayit-yok]')?.textContent).toContain('Henüz kaydedilmiş menü yok; sitede varsayılan bağlantılar görünüyor.')
  })

  it('her düzenleme düğmesi, Kaydet, Vazgeç, Öğe ekle ve Varsayılana dön devre dışıdır ve başlığı "Henüz açık değil"', async () => {
    await ac('tr', 'alt')
    const dugmeler = screen.getAllByRole('button') as HTMLButtonElement[]
    expect(dugmeler.length).toBeGreaterThan(0)
    for (const d of dugmeler) {
      expect(d.disabled, d.textContent ?? '').toBe(true)
      expect(d.getAttribute('title'), d.textContent ?? '').toBe(HENUZ)
    }
    for (const ad of ['Kaydet', 'Değişiklikleri geri al', 'Öğe ekle', 'Varsayılana dön']) expect(screen.getByRole('button', { name: ad })).toBeTruthy()
    const say = (ad: string) => screen.getAllByRole('button', { name: ad }).length
    const ogeSayisi = ustKartlar().length + altKartlar().length
    expect(say('Yukarı')).toBe(ogeSayisi)
    expect(say('Aşağı')).toBe(ogeSayisi)
    expect(say('Kaldır')).toBe(ogeSayisi)
    // "+ Alt öğe" yalnız üst düzey öğede
    expect(say('+ Alt öğe')).toBe(ustKartlar().length)
  })

  it('sayaç: seçili yerdeki üst öğe sayısı / sınır (üst menü 8, altbilgi 6)', async () => {
    await ac('tr')
    expect(document.querySelector('[data-sayac]')?.textContent).toBe(`${IKINCI_SIRA.length} / 8`)
    cleanup()
    await ac('tr', 'alt')
    expect(document.querySelector('[data-sayac]')?.textContent).toBe(`${ALT_SUTUNLAR.length} / 6`)
  })

  it('İngilizce: adlar İngilizce, adresler /en altında, Türkçe başlık sızmaz', async () => {
    await ac('en')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Menus')
    const kart = document.querySelector('li[data-oge="markalar"]')
    expect(kart?.querySelector('[data-oge-ad]')?.textContent).toBe('Brands')
    expect(kart?.querySelector('[data-oge-etiket]')?.textContent).toBe('Item 2')
    expect((kart?.querySelectorAll('input')[3] as HTMLInputElement | undefined)?.value).toMatch(/^\/en\//)
    expect(document.querySelector('[data-menu-kayit-yok]')?.textContent).toContain('No saved menu yet')
    cleanup()
    await ac('en', 'alt')
    expect(screen.getByText('Company')).toBeTruthy()
    expect(screen.queryByText('Şirket')).toBeNull()
  })
})
