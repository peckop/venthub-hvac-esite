import { createClient } from '@supabase/supabase-js'
import type { Database } from '@db/database.types'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { Children, Suspense, cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import UyelerSayfasi from './page'
import { UYE_ANAHTARLARI, uyeMetniDilden } from './metin-dilden'

/** Panel › Site › Site kullanıcıları (okuma). Ağ yok: Supabase ve kapı sahte. Oturumlu canlı ölçüm yapılmadı. */
const kapi = vi.hoisted(() => vi.fn<() => Promise<void>>())
const istemciFabrikasi = vi.hoisted(() => vi.fn())
const yonlendir = vi.hoisted(() => vi.fn())
const oturumRol = vi.hoisted(() => vi.fn<() => Promise<string | null>>())
vi.mock('@/lib/yetki', () => ({ panelKapisi: kapi }))
vi.mock('@/lib/panel/uyeler/oturum-rolu', () => ({ oturumRolu: oturumRol }))
vi.mock('@/lib/supabase/sunucu', () => ({ supabaseSunucuIstemcisi: istemciFabrikasi }))
/** STS-124: kiracı doğrulanmış belirteçten gelir; testte oturum sahte. Varsayılan: kiracı var; `null` yapılınca okuma sorgu atmaz ve ekran yetkisiz der. */
const KIRACI = '0c7f3a52-8d1e-4b6a-9e47-2f5b1c9d8a30'
const kiraci = vi.hoisted(() => vi.fn<() => Promise<string | null>>())
vi.mock('@/lib/panel/urunler/kiraci', () => ({ kiraciKimligiOku: kiraci }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  useRouter: () => ({ push: yonlendir }),
}))

type Yanit = unknown[] | { kod: string }

function sahteIstemci(yanit: Yanit) {
  const sahteFetch = async (): Promise<Response> => {
    if (!Array.isArray(yanit)) return new Response(JSON.stringify({ code: yanit.kod, message: 'x', details: null, hint: null }), { status: 403, headers: { 'content-type': 'application/json' } })
    return new Response(JSON.stringify(yanit), { status: 200, headers: { 'content-type': 'application/json' } })
  }
  return createClient<Database>('http://127.0.0.1:1', 'anahtar', { global: { fetch: sahteFetch }, auth: { persistSession: false, autoRefreshToken: false } })
}

/** Sunucu (async) bileşenleri ağaçta çözer: Suspense içindeki veri bileşeni de bekletilir. */
async function coz(dugum: ReactNode): Promise<ReactNode> {
  if (!isValidElement(dugum)) return dugum
  const el = dugum as ReactElement<{ children?: ReactNode }>
  if (typeof el.type === 'function' && el.type.constructor.name === 'AsyncFunction') return coz(await (el.type as (p: unknown) => Promise<ReactNode>)(el.props))
  const cocuklar = await Promise.all(Children.toArray(el.props.children).map(coz))
  return cloneElement(el, undefined, ...cocuklar)
}

function suspenseBul(dugum: ReactNode): ReactElement<{ fallback?: ReactNode }> | null {
  if (!isValidElement(dugum)) return null
  const el = dugum as ReactElement<{ children?: ReactNode; fallback?: ReactNode }>
  if (el.type === Suspense) return el
  for (const c of Children.toArray(el.props.children)) {
    const r = suspenseBul(c)
    if (r !== null) return r
  }
  return null
}

const UYE = (id: string, ek: Record<string, unknown> = {}): Record<string, unknown> => ({
  id,
  role: 'user',
  full_name: `Ad ${id}`,
  created_at: `2026-12-${id.padStart(2, '0')}T10:00:00Z`,
  ...ek,
})
const UYELER = [UYE('1', { full_name: 'Zeynep' }), UYE('2', { role: 'admin', full_name: 'Mert' }), UYE('3', { full_name: 'Ali' }), UYE('4', { role: 'super_admin', full_name: null })]

async function ac(yanit: Yanit, lang = 'tr', s?: string) {
  istemciFabrikasi.mockResolvedValue(sahteIstemci(yanit))
  const searchParams = Promise.resolve(s === undefined ? {} : { s })
  render(await coz(await UyelerSayfasi({ params: Promise.resolve({ lang }), searchParams })))
}

beforeEach(() => {
  kapi.mockReset()
  kapi.mockResolvedValue(undefined)
  istemciFabrikasi.mockReset()
  kiraci.mockReset()
  kiraci.mockResolvedValue(KIRACI)
  yonlendir.mockReset()
  oturumRol.mockReset()
  oturumRol.mockResolvedValue(null)
})
afterEach(() => cleanup())

const T = uyeMetniDilden('tr')
const kart = (id: string) => document.querySelector(`[data-uye="${id}"]`) as HTMLElement
const rozet = (id: string) => kart(id).querySelector('[data-rozet]') as HTMLElement
const kartlar = () => [...document.querySelectorAll('[data-uye]')].map((e) => e.getAttribute('data-uye'))

describe('üyeler sayfası', () => {
  it('kapı geçmezse sayfa çizilmez, istemci kurulmaz, dil okunmaz', async () => {
    kapi.mockRejectedValue(new Error('NEXT_NOT_FOUND'))
    const params = Promise.resolve({ lang: 'tr' })
    const izle = vi.spyOn(params, 'then')
    await expect(UyelerSayfasi({ params })).rejects.toThrow('NEXT_NOT_FOUND')
    expect(izle).not.toHaveBeenCalled()
    expect(istemciFabrikasi).not.toHaveBeenCalled()
  })

  it('kiracı belirteçten okunamazsa sorgu atılmaz ve ekran yetkisiz der; boş liste gibi görünmez (STS-124)', async () => {
    kiraci.mockResolvedValue(null)
    await ac([])
    expect(screen.getByRole('alert').textContent).toBe(T['sy.goruntuleme-yok'])
  })

  it('geçersiz dil 404', async () => {
    await expect(ac([], 'de')).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('yükleniyor: veri bölümü Suspense içinde; başlık hemen gelir', async () => {
    istemciFabrikasi.mockResolvedValue(sahteIstemci([]))
    const el = await UyelerSayfasi({ params: Promise.resolve({ lang: 'tr' }) })
    expect(suspenseBul(el)?.props.fallback).toBeTruthy()
    render(el)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(T['pn.site-kullanicilar'])
  })

  it('"Personel ve roller" Kullanıcılar ekranına giden bağlantıdır (STS-126, dile göre adres); "Yeni" düğmesi yok', async () => {
    await ac(UYELER)
    const git = screen.getByRole('link', { name: T['sy.personel-git'] })
    expect(git.getAttribute('href')).toBe('/tr/panel/kullanicilar')
    expect(screen.queryByRole('button', { name: T['sy.personel-git'] })).toBeNull()
    expect(screen.queryByRole('button', { name: /^\+|Yeni|New/ })).toBeNull()
  })

  it('"Personel ve roller" bağlantısı İngilizce adreste /en/panel/kullanicilar', async () => {
    await ac(UYELER, 'en')
    const git = screen.getByRole('link', { name: /Staff and roles/ })
    expect(git.getAttribute('href')).toBe('/en/panel/kullanicilar')
  })

  it('üç süzgeç sayaçlıdır; varsayılan Müşteri; ada göre sıra', async () => {
    await ac(UYELER)
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['Müşteri · 2', 'Personel · 2', 'Hepsi · 4'])
    expect(screen.getByRole('tab', { selected: true }).textContent).toBe('Müşteri · 2')
    expect(kartlar()).toEqual(['3', '1'])
  })

  it.each([
    ['personel', ['2', '4']],
    ['hepsi', ['3', '2', '1', '4']],
    ['saçma', ['3', '1']],
  ])('?s=%s süzgeci', async (s, beklenen) => {
    await ac(UYELER, 'tr', s)
    expect(kartlar()).toEqual(beklenen)
  })

  it('süzgeç seçimi adrese gider', async () => {
    await ac(UYELER)
    screen.getByRole('tab', { name: /Personel/ }).click()
    expect(yonlendir).toHaveBeenCalledWith('/tr/panel/uyeler?s=personel')
  })

  it('boş süzgeç ve boş tablo: başlık ve açıklama', async () => {
    await ac([UYE('2', { role: 'admin' })])
    expect(screen.getByText(T['sy.bos-uye'])).toBeTruthy()
    expect(screen.getByText(T['sy.bos-ac-uye'])).toBeTruthy()
    cleanup()
    await ac([])
    expect(screen.getByText(T['sy.bos-uye'])).toBeTruthy()
  })

  it('görüntüleme yetkisi yok, okunamadı ve boş liste üç ayrı durumdur', async () => {
    await ac({ kod: '42501' })
    expect(screen.getByRole('alert').textContent).toBe('Bu ekranı görüntüleme yetkin yok.')
    expect(screen.queryByText(T['sy.bos-uye'])).toBeNull()
    cleanup()
    await ac({ kod: 'XX000' })
    expect(screen.getByRole('alert').textContent).toBe(T['liste.okunamadi'])
    expect(screen.queryByText(T['sy.bos-uye'])).toBeNull()
  })

  it('kart: ad başlık, rol rozeti, "Kayıt <tarih>"; adsızda kimlik görünmez', async () => {
    await ac(UYELER, 'tr', 'hepsi')
    const k = kart('1')
    expect(within(k).getByText('Zeynep')).toBeTruthy()
    expect(rozet('1').textContent).toBe('Müşteri')
    expect(within(k).getByText(/^Kayıt .+/)).toBeTruthy()
    expect(rozet('2').textContent).toBe('Yönetici')
    const adsiz = kart('4')
    expect(rozet('4').textContent).toBe('Süper yönetici')
    // Kart başlığı kalıbın `ListeKartBasligi`'dır (summary > satır > başlık); ilk iç öğe başlıktır.
    expect(adsiz.querySelector('summary > span > span')?.textContent).toBe('—')
    expect(adsiz.textContent).not.toContain('4,')
  })

  it('durum rozeti satırı çizilir (prototip PanelSite.dc.html:137) ama durum verisi yok: nötr "—" rozeti; Etkin/Askıda uydurulmaz', async () => {
    await ac(UYELER, 'tr', 'hepsi')
    for (const id of ['1', '2', '4']) {
      const durum = kart(id).querySelector('summary [data-durum-yok]') as HTMLElement
      expect(durum, id).not.toBeNull()
      expect(durum.textContent).toBe('—')
      expect(durum.getAttribute('data-rozet')).toBe('nesnel')
      // Rol rozeti ile durum rozeti yan yana, aynı satırda (prototip: rozetler dizisi).
      expect(durum.parentElement).toBe(rozet(id).parentElement)
      expect(kart(id).textContent).not.toMatch(/Etkin|Askıda|Active|Suspended/)
    }
  })

  it('açık kart düzeni (prototip PanelSite.dc.html:140-142): Rol seçici ile Neden alanı aynı ızgarada yan yana; Rolü kaydet ve Askıya al tek düğme satırında', async () => {
    await ac(UYELER, 'tr', 'hepsi')
    const k = kart('2')
    const izgara = k.querySelector('[data-uye-izgara]') as HTMLElement
    expect(izgara).not.toBeNull()
    expect(izgara.style.gridTemplateColumns).toBe('var(--izgara-form)')
    expect(within(izgara).getByRole('combobox')).toBeTruthy()
    expect(izgara.querySelectorAll('input, textarea')).toHaveLength(1)
    const satir = k.querySelector('[data-uye-dugmeler]') as HTMLElement
    expect(within(satir).getAllByRole('button').map((b) => b.textContent)).toEqual([T['sy.rol-kaydet'], T['sy.askiya-al']])
    expect(izgara.contains(satir)).toBe(false)
  })

  it('açık kart düzeni firma sahibinde de aynı: seçici + Neden ızgarada, Rolü kaydet + Askıya al tek satırda', async () => {
    oturumRol.mockResolvedValue('super_admin')
    await ac(UYELER, 'tr', 'hepsi')
    const k = kart('2')
    const izgara = k.querySelector('[data-uye-izgara]') as HTMLElement
    expect(within(izgara).getByRole('combobox')).toBeTruthy()
    expect(izgara.querySelectorAll('input, textarea')).toHaveLength(1)
    const satir = k.querySelector('[data-uye-dugmeler]') as HTMLElement
    expect(within(satir).getAllByRole('button').map((b) => b.textContent)).toEqual([T['sy.rol-kaydet'], T['sy.askiya-al']])
  })

  it('rozet sınıfı: müşteri nesnel, personel hüküm; bilinmeyen rol kodu ham ve nötr', async () => {
    await ac([UYE('1'), UYE('2', { role: 'admin' }), UYE('3', { role: 'yeni_rol' })], 'tr', 'hepsi')
    expect(rozet('1').getAttribute('data-rozet')).toBe('nesnel')
    expect(rozet('2').getAttribute('data-rozet')).toBe('hukum')
    expect(rozet('3').textContent).toBe('yeni_rol')
    expect(rozet('3').getAttribute('data-rozet')).toBe('nesnel')
  })

  it('verisi olmayan bölüm çizilmez: e-posta, Etkin/Askıda metni, geçmiş, "Henüz veri yok" yok; kimlik ve telefon sızmaz', async () => {
    await ac([UYE('1', { phone: '0555 000 00 00', organization_id: 'org-gizli', tenant_id: 'ten-gizli' })], 'tr', 'hepsi')
    const m = kart('1').textContent ?? ''
    expect(m.match(/Etkin|Askıda|geçmiş|Henüz veri yok|0555|gizli/i)).toBeNull()
    expect((kart('1').querySelector('summary') as HTMLElement).textContent).not.toContain('@')
    expect(screen.queryByText(T['sy.askiya-al'] + 'x')).toBeNull()
  })

  it('yazma yüzeyi devre dışı + "Henüz açık değil": rol seçici, neden, Rolü kaydet, Askıya al', async () => {
    await ac(UYELER, 'tr', 'hepsi')
    const k = kart('2')
    expect(within(k).getAllByRole('button').map((b) => b.textContent)).toEqual(['Rolü kaydet', 'Askıya al'])
    for (const d of within(k).getAllByRole('button')) {
      expect(d.hasAttribute('disabled')).toBe(true)
      expect(d.getAttribute('aria-disabled')).toBe('true')
      expect(d.getAttribute('title')).toBe(T['pu.henuz-acik-degil'])
    }
    const secici = within(k).getByRole('combobox') as HTMLSelectElement
    expect(secici.matches(':disabled')).toBe(true)
    expect(secici.value).toBe('admin')
    expect(within(secici).getAllByRole('option').filter((o) => o.getAttribute('value') !== '').map((o) => o.textContent)).toEqual(['Süper yönetici', 'Yönetici', 'İçerik düzenleyici', 'Depo', 'Satış', 'Yalnız görüntüleme', 'Müşteri'])
    const alanlar = [...k.querySelectorAll('input, textarea')] as HTMLInputElement[]
    expect(alanlar).toHaveLength(1)
    expect(alanlar[0]?.matches(':disabled')).toBe(true)
    expect(k.textContent).toContain(T['es.f-neden'])
  })

  it.each([['admin'], ['moderator'], ['viewer'], [null]])('oturum rolü %s ise "Rolü kaydet" devre dışı ve "Henüz açık değil" kalır', async (rol) => {
    oturumRol.mockResolvedValue(rol)
    await ac(UYELER, 'tr', 'hepsi')
    const dugme = within(kart('2')).getByRole('button', { name: T['sy.rol-kaydet'] })
    expect(dugme.hasAttribute('disabled')).toBe(true)
    expect(dugme.getAttribute('title')).toBe(T['pu.henuz-acik-degil'])
    expect((within(kart('2')).getByRole('combobox') as HTMLSelectElement).matches(':disabled')).toBe(true)
  })

  it('oturum rolü super_admin: rol seçici etkin, "Rolü kaydet" yalnız rol DEĞİŞİNCE etkin; etkin öğelerde "Henüz açık değil" ipucu YOK, Neden ve Askıya al devre dışı ve ipuçlu', async () => {
    oturumRol.mockResolvedValue('super_admin')
    await ac(UYELER, 'tr', 'hepsi')
    const k = kart('2')
    const HAD = T['pu.henuz-acik-degil']
    const kaydet = within(k).getByRole('button', { name: T['sy.rol-kaydet'] }) as HTMLButtonElement
    const secici = within(k).getByRole('combobox') as HTMLSelectElement
    expect(secici.matches(':disabled')).toBe(false)
    expect(secici.value).toBe('admin')
    expect(kaydet.disabled).toBe(true)
    fireEvent.change(secici, { target: { value: 'user' } })
    expect(kaydet.disabled).toBe(false)
    // Etkin öğe ve ata zincirinde (karta kadar) ipucu yok.
    for (const oge of [kaydet, secici]) expect(oge.closest('[title]')).toBeNull()
    const askiya = within(k).getByRole('button', { name: T['sy.askiya-al'] })
    expect(askiya.hasAttribute('disabled')).toBe(true)
    expect(askiya.getAttribute('title')).toBe(HAD)
    const neden = k.querySelector('input:disabled, textarea:disabled') as HTMLElement
    expect(neden).not.toBeNull()
    expect(k.querySelectorAll('input, textarea')).toHaveLength(1)
    expect(neden.closest('[title]')?.getAttribute('title')).toBe(HAD)
    expect(k.textContent).toContain(T['es.f-neden'])
  })

  it('tanınmayan rol seçicide ham kodla yer alır', async () => {
    await ac([UYE('1', { role: 'yeni_rol' })], 'tr', 'personel')
    const secici = within(kart('1')).getByRole('combobox') as HTMLSelectElement
    expect(secici.value).toBe('yeni_rol')
  })

  it('"yalnız süper yönetici değiştirir" notu çizilmez (oturumdaki rol bu ekranda okunmuyor)', async () => {
    await ac(UYELER, 'tr', 'hepsi')
    expect(screen.queryByText(/yalnız süper yönetici değiştirir/)).toBeNull()
  })

  it('kayıt tarihi panelTarih biçimindedir (gg.aa.yyyy, iki dilde de aynı)', async () => {
    await ac(UYELER, 'tr', 'hepsi')
    expect(within(kart('1')).getByText('Kayıt 01.12.2026')).toBeTruthy()
    cleanup()
    await ac(UYELER, 'en', 'hepsi')
    expect(within(kart('1')).getByText('Joined 01.12.2026')).toBeTruthy()
  })

  it('"Personel ve roller" başlık bloğunda DEĞİL, süzgeç satırındadır (başlık bloğu yalnız başlık ve alt yazı)', async () => {
    await ac(UYELER)
    const git = screen.getByRole('link', { name: T['sy.personel-git'] })
    expect(git.closest('div[style*="space-between"]')?.contains(screen.getByRole('tablist'))).toBe(true)
    expect(screen.getByRole('heading', { level: 1 }).parentElement?.contains(git)).toBe(false)
  })

  it('EN dilinde metin ve adres İngilizce dilli', async () => {
    await ac(UYELER, 'en')
    expect(screen.getByRole('tab', { selected: true }).textContent).toBe('Customers · 2')
    expect(rozet('1').textContent).toBe('Customer')
    expect(within(kart('1')).getByText(/^Joined /)).toBeTruthy()
    screen.getByRole('tab', { name: /Staff/ }).click()
    expect(yonlendir).toHaveBeenCalledWith('/en/panel/uyeler?s=personel')
  })

  it('sınır aşılırsa uyarı satırı', async () => {
    const cok = Array.from({ length: 201 }, (_, i) => UYE(String(i + 1), { created_at: `2026-11-01T00:${String(i % 60).padStart(2, '0')}:00Z` }))
    await ac(cok)
    expect(document.querySelector('[data-kesildi]')?.textContent).toContain('200')
  })
})

describe('sözlük paritesi', () => {
  it('her anahtar iki dilde dolu', () => {
    for (const dil of ['tr', 'en'] as const) {
      const m = uyeMetniDilden(dil)
      for (const a of UYE_ANAHTARLARI) expect(m[a].trim(), `${dil}/${a}`).not.toBe('')
    }
  })
})
