import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { Children, Suspense, cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { EPOSTA_RPC } from '@/lib/panel/kullanicilar/okuma'
import { type KayitliIstek, sahteIstemci } from '@/lib/panel/kullanicilar/test-istemcisi'
import { DavetlerBolumu, SubelerBolumu } from './bolumler'
import KullanicilarSayfasi from './page'
import { YazanPaneller } from './yazan-paneller'
import { kullaniciMetniDilden, tabloMetniDilden } from './metin-dilden'

/** Panel › Kullanıcılar sayfası ve istemci davranışı. Ağ yok: Supabase, kapı, eylemler ve indirme sahte. Oturumlu canlı ölçüm yapılmadı. */
const kapi = vi.hoisted(() => vi.fn<() => Promise<void>>())
const istemciFabrikasi = vi.hoisted(() => vi.fn())
const cagiran = vi.hoisted(() => vi.fn())
const yenile = vi.hoisted(() => vi.fn())
const itme = vi.hoisted(() => vi.fn())
const rolEylem = vi.hoisted(() => vi.fn())
const topluEylem = vi.hoisted(() => vi.fn())
const csvEylem = vi.hoisted(() => vi.fn())
const excelEylem = vi.hoisted(() => vi.fn())
const indir = vi.hoisted(() => vi.fn())
vi.mock('@/lib/yetki', () => ({ panelKapisi: kapi }))
vi.mock('@/lib/supabase/sunucu', () => ({ supabaseSunucuIstemcisi: istemciFabrikasi }))
vi.mock('@/lib/panel/kullanicilar/kimlik', () => ({ cagiranBilgisi: cagiran }))
vi.mock('./eylemler', () => ({ kaydetKullaniciRol: rolEylem, topluKullaniciRol: topluEylem, kullaniciCsvIndir: csvEylem, kullaniciExcelIndir: excelEylem }))
vi.mock('@/components/panel/liste/indir', () => ({ dosyaIndir: indir }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  useRouter: () => ({ push: itme, refresh: yenile }),
}))

const KIRACI = '0c7f3a52-8d1e-4b6a-9e47-2f5b1c9d8a30'
const BEN = '11111111-1111-4111-8111-111111111111'
const ORTAK = '22222222-2222-4222-8222-222222222222'
const ALI = '33333333-3333-4333-8333-333333333333'
const BORA = '44444444-4444-4444-8444-444444444444'
const MUSTERI = '66666666-6666-4666-8666-666666666666'
const PROFIL = (id: string, role: string, full_name: string | null): Record<string, unknown> => ({ id, role, full_name, created_at: '2026-12-05T10:00:00Z' })
const PROFILLER = [PROFIL(BEN, 'super_admin', 'Firma Sahibi'), PROFIL(ORTAK, 'super_admin', 'Ortak Sahip'), PROFIL(ALI, 'sales', 'Ali'), PROFIL(BORA, 'viewer', 'Bora'), PROFIL(MUSTERI, 'user', 'Müşteri Kişi')]
const EPOSTALAR = PROFILLER.map((p) => ({ id: p.id, email: `${String(p.full_name).split(' ')[0]?.toLowerCase()}@example.com`, phone: '+905550000000', full_name: p.full_name, role: p.role, created_at: p.created_at, updated_at: p.created_at }))
const SAHIP = { oturumRolu: 'super_admin', kiraciId: KIRACI, benimId: BEN }

type Dugum = ReactNode
async function coz(dugum: Dugum): Promise<Dugum> {
  if (!isValidElement(dugum)) return dugum
  const el = dugum as ReactElement<{ children?: ReactNode }>
  if (typeof el.type === 'function' && el.type.constructor.name === 'AsyncFunction') return coz(await (el.type as (p: unknown) => Promise<ReactNode>)(el.props))
  const cocuklar = await Promise.all(Children.toArray(el.props.children).map(coz))
  return cloneElement(el, undefined, ...cocuklar)
}

function suspenseBul(dugum: Dugum): ReactElement<{ fallback?: ReactNode }> | null {
  if (!isValidElement(dugum)) return null
  const el = dugum as ReactElement<{ children?: ReactNode; fallback?: ReactNode }>
  if (el.type === Suspense) return el
  for (const c of Children.toArray(el.props.children)) {
    const r = suspenseBul(c)
    if (r !== null) return r
  }
  return null
}

let istekler: KayitliIstek[] = []
/** Canlı roller (baseline 2026-12-27 + 20261214083243 tohumu): sekiz sistem rolü, firma rolü yok. */
const SISTEM_ROLLERI = ['super_admin', 'admin', 'moderator', 'warehouse', 'sales', 'viewer', 'user', 'muhasebe'].map((kod, i) => ({ id: `rol-${kod}`, kod, ad: kod, sistem: true, moduller: i < 2 ? ['satis'] : [], eylemler: kod === 'super_admin' || kod === 'admin' ? ['gor', 'maliyet'] : ['gor'] }))

async function ac(opts: { lang?: string; s?: string; profiller?: unknown[]; epostalar?: unknown; roller?: unknown; atamalar?: unknown; izinler?: unknown; gunluk?: unknown } = {}) {
  istekler = []
  istemciFabrikasi.mockResolvedValue(
    sahteIstemci(
      {
        user_profiles: opts.profiller ?? PROFILLER,
        [EPOSTA_RPC]: (opts.epostalar ?? EPOSTALAR) as never,
        tenant_roles: (opts.roller ?? SISTEM_ROLLERI) as never,
        kullanici_rol: (opts.atamalar ?? []) as never,
        role_permissions: (opts.izinler ?? []) as never,
        admin_audit_log: (opts.gunluk ?? []) as never,
      },
      istekler,
    ),
  )
  const searchParams = Promise.resolve(opts.s === undefined ? {} : { s: opts.s })
  render(await coz(await KullanicilarSayfasi({ params: Promise.resolve({ lang: opts.lang ?? 'tr' }), searchParams })))
}

beforeEach(() => {
  for (const f of [kapi, istemciFabrikasi, cagiran, yenile, itme, rolEylem, topluEylem, csvEylem, excelEylem, indir]) f.mockReset()
  kapi.mockResolvedValue(undefined)
  cagiran.mockResolvedValue(SAHIP)
  // Liste tek yoldan çizilir (ortak liste kalıbı); masaüstü genişliğinde tablo, hızlı bakış ayrıntıları `masaustu-tablo.test.tsx`'tedir.
  window.innerWidth = 1366
})
afterEach(() => {
  cleanup()
  window.innerWidth = 1024
})

const T = kullaniciMetniDilden('tr')
const tablo = () => document.querySelector('table[aria-label="' + T['ku.kullanicilar'] + '"]') as HTMLElement | null
const satirlar = () => [...(tablo()?.querySelectorAll('tbody tr') ?? [])] as HTMLElement[]
const satir = (ad: string) => satirlar().find((tr) => tr.textContent?.includes(ad)) as HTMLElement
/** Satıra tıklayınca hızlı bakış çekmecesi açılır (rol formu taşımaz; prototip). */
const bak = (ad: string) => fireEvent.click(satir(ad))
/** Ad bağlantısı "Rolü değiştir" çekmecesini açar (prototip `onSatir` = `rolAc_`); seçici ve Kaydet o çekmecededir. */
const rolAc = (ad: string) => fireEvent.click(within(satir(ad)).getByRole('button', { name: new RegExp(ad) }))
const rolKaydet = async () => within(await screen.findByRole('dialog')).getByRole('button', { name: T['ku.rol-kaydet2'] })

describe('kapı ve yetki', () => {
  it('kapı geçmezse sayfa çizilmez, istemci kurulmaz, dil okunmaz', async () => {
    kapi.mockRejectedValue(new Error('NEXT_NOT_FOUND'))
    const params = Promise.resolve({ lang: 'tr' })
    const izle = vi.spyOn(params, 'then')
    await expect(KullanicilarSayfasi({ params })).rejects.toThrow('NEXT_NOT_FOUND')
    expect(izle).not.toHaveBeenCalled()
    expect(istemciFabrikasi).not.toHaveBeenCalled()
  })

  it('geçersiz dil 404', async () => {
    await expect(ac({ lang: 'de' })).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it.each([['admin'], ['moderator'], ['warehouse'], ['sales'], ['viewer'], ['user'], [null]] as const)('oturum rolü %s: yalnız-firma-sahibi iletisi, HİÇBİR veri sorgusu atılmaz', async (rol) => {
    cagiran.mockResolvedValue({ ...SAHIP, oturumRolu: rol })
    await ac()
    expect(screen.getByRole('alert').textContent).toBe(T['sy.ku-yalniz-sahip'])
    expect(istekler).toHaveLength(0)
    expect(satirlar()).toHaveLength(0)
  })

  it('firma sahibi ama kiracı belirteçte yok: yetkisiz der, sorgu atılmaz', async () => {
    cagiran.mockResolvedValue({ ...SAHIP, kiraciId: null })
    await ac()
    expect(screen.getByRole('alert').textContent).toBe(T['sy.goruntuleme-yok'])
    expect(istekler).toHaveLength(0)
  })

  it('profil okunamazsa "okunamadı"; boş liste gibi görünmez', async () => {
    istemciFabrikasi.mockResolvedValue(sahteIstemci({ user_profiles: { kod: 'XX000' } }))
    render(await coz(await KullanicilarSayfasi({ params: Promise.resolve({ lang: 'tr' }) })))
    expect(screen.getByRole('alert').textContent).toBe(T['liste.okunamadi'])
  })

  it('yükleniyor: veri bölümü Suspense içinde; başlık hemen gelir', async () => {
    istemciFabrikasi.mockResolvedValue(sahteIstemci({}))
    const el = await KullanicilarSayfasi({ params: Promise.resolve({ lang: 'tr' }) })
    expect(suspenseBul(el)?.props.fallback).toBeTruthy()
    render(el)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(T['pn.kullanicilar-roller'])
  })
})

describe('liste', () => {
  it('personel görünür; müşteri (user) satırı görünmez; e-posta ve telefon: yalnız e-posta', async () => {
    await ac()
    expect(satirlar()).toHaveLength(4)
    expect(satir('Ali').textContent).toContain('ali@example.com')
    expect(document.body.textContent).not.toContain('5550000000')
    expect(document.body.textContent).not.toContain('Müşteri Kişi')
  })

  it('sol süzgeç rayı: Durum bloğu (Hepsi · Etkin, sayılarıyla), Rol bloğu YOK (prototip); yatay hap süzgeci (sekme) YOK; müşteri sayılmaz', async () => {
    await ac()
    expect(screen.queryAllByRole('tab')).toHaveLength(0)
    const ray = document.querySelector('aside.vh-rail') as HTMLElement
    expect(ray).toBeTruthy()
    const durum = within(ray).getByRole('region', { name: T['ku.s-durum'] })
    expect(durum.textContent).toContain(T['ku.d-etkin'])
    // Hepsi 4 ve Etkin 4: müşteri (user) satırı personel değildir, sayılmaz.
    expect(durum.textContent).toMatch(/Hepsi.*4.*Etkin.*4/s)
    expect(durum.textContent).not.toMatch(/Müşteri|Site müşterisi/)
    expect(within(ray).queryByRole('region', { name: T['ca.rol'] })).toBeNull()
  })

  it('?s=sales yalnız satış rolündekileri gösterir; tanınmayan değer Hepsi', async () => {
    await ac({ s: 'sales' })
    expect(satirlar()).toHaveLength(1)
    expect(satir('Ali')).toBeTruthy()
    cleanup()
    await ac({ s: 'user' })
    expect(satirlar()).toHaveLength(4)
  })

  it('kendi satırı "· siz"; kendi ve firma sahibi satırının hızlı bakışında rol formu YOK', async () => {
    await ac()
    expect(satir('Firma Sahibi').textContent).toContain(` · ${T['ku.ben']}`)
    for (const ad of ['Firma Sahibi', 'Ortak Sahip']) {
      bak(ad)
      await waitFor(() => expect(document.body.textContent).toContain(T['sy.ku-sec-kapali']))
      expect(screen.queryByRole('combobox')).toBeNull()
      expect(screen.queryByRole('button', { name: T['sy.rol-kaydet'] })).toBeNull()
      cleanup()
      await ac()
    }
  })

  it('ad bağlantısı rol çekmecesini açar (satıra tek tık hızlı bakışta rol formu YOK); seçenekler yalnız atanabilir roller (firma sahibi ve müşteri yok), seçili rolün kapsam açıklaması yazılır', async () => {
    await ac()
    bak('Ali')
    await screen.findByRole('dialog')
    expect(screen.queryByRole('combobox')).toBeNull()
    cleanup()
    await ac()
    rolAc('Ali')
    const secici = (await screen.findByRole('combobox')) as HTMLSelectElement
    expect([...secici.options].map((o) => o.value).filter((d) => d !== '')).toEqual(['admin', 'moderator', 'warehouse', 'sales', 'viewer'])
    expect(secici.value).toBe('sales')
    const kutu = within(await screen.findByRole('dialog'))
    expect(kutu.getByText(T['ku.kapsam-sales'])).toBeTruthy()
    fireEvent.change(secici, { target: { value: 'viewer' } })
    // Genişleyebilen rol (prototip DEGISKEN): açıklama " {ku.degisebilir-ac}" ile biter.
    expect(kutu.getByText(`${T['ku.kapsam-viewer']} ${T['ku.degisebilir-ac']}`)).toBeTruthy()
  })

  it('rolü değiştirilemeyen satırda (kendisi, firma sahibi) ad bağlantısı rol çekmecesini AÇMAZ; hızlı bakış açılır ve nedeni yazar', async () => {
    await ac()
    fireEvent.click(within(satir('Firma Sahibi')).getByRole('button', { name: /Firma Sahibi/ }))
    await waitFor(() => expect(document.body.textContent).toContain(T['sy.ku-sec-kapali']))
    expect(screen.queryByRole('combobox')).toBeNull()
  })

  it('e-postalar okunamazsa liste gelir ve uyarı çıkar', async () => {
    await ac({ epostalar: { kod: 'P0001' } })
    expect(screen.getByText(T['sy.ku-eposta-yok'])).toBeTruthy()
    expect(satirlar()).toHaveLength(4)
  })

  it('200 sınırı aşılırsa kesildi notu çıkar', async () => {
    const cok = Array.from({ length: 201 }, (_, i) => PROFIL(`00000000-0000-4000-8000-${String(i).padStart(12, '0')}`, 'sales', `K${i}`))
    await ac({ profiller: cok, epostalar: [] })
    expect(screen.getByText(T['sy.ku-kesildi'].replace('{n}', '200'))).toBeTruthy()
  })

  it('İngilizce sözlükle çizilir', async () => {
    await ac({ lang: 'en' })
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(kullaniciMetniDilden('en')['pn.kullanicilar-roller'])
  })
})

describe('tek rol değiştirme ("Rolü değiştir" çekmecesi)', () => {
  it('seçilen rol sunucu eylemine (kimlik, rol) gider; başarıda liste tazelenir ve çekmece kapanır', async () => {
    rolEylem.mockResolvedValue({ ok: true })
    await ac()
    rolAc('Ali')
    fireEvent.change(await screen.findByRole('combobox'), { target: { value: 'admin' } })
    fireEvent.click(await rolKaydet())
    await waitFor(() => expect(rolEylem).toHaveBeenCalledWith(ALI, 'admin'))
    await waitFor(() => expect(yenile).toHaveBeenCalled())
    await waitFor(() => expect(screen.queryByRole('combobox')).toBeNull())
  })

  it('çekmecenin ilk satırı prototipteki kişi satırıdır ("Ad · e-posta"); Kaydet açılışta etkindir', async () => {
    await ac()
    rolAc('Ali')
    const kutu = await screen.findByRole('dialog')
    expect(kutu.querySelector('[data-rol-kisi]')?.textContent).toBe('Ali · ali@example.com')
    expect((await rolKaydet()).hasAttribute('disabled')).toBe(false)
  })

  it('rol değişmediyse Kaydet hiçbir yazma çağrısı yapmaz ve çekmeceyi kapatır; Vazgeç de yazmaz', async () => {
    await ac()
    rolAc('Ali')
    await screen.findByRole('combobox')
    fireEvent.click(await rolKaydet())
    await waitFor(() => expect(screen.queryByRole('combobox')).toBeNull())
    rolAc('Ali')
    fireEvent.change(await screen.findByRole('combobox'), { target: { value: 'admin' } })
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: T['t.vazgec'] }))
    await waitFor(() => expect(screen.queryByRole('combobox')).toBeNull())
    expect(rolEylem).not.toHaveBeenCalled()
  })

  it('çift tıklama TEK çağrıdır (bekleme sırasında ikinci çağrı kesilir)', async () => {
    let coz: (s: { ok: true }) => void = () => undefined
    rolEylem.mockReturnValue(new Promise((r) => { coz = r }))
    await ac()
    rolAc('Ali')
    fireEvent.change(await screen.findByRole('combobox'), { target: { value: 'admin' } })
    const kaydet = await rolKaydet()
    fireEvent.click(kaydet)
    fireEvent.click(kaydet)
    expect(rolEylem).toHaveBeenCalledTimes(1)
    coz({ ok: true })
    await waitFor(() => expect(screen.queryByRole('combobox')).toBeNull())
  })

  it('hata kodu metne çevrilir; çekmece açık kalır; seçim korunur; ham ileti yok', async () => {
    rolEylem.mockResolvedValue({ ok: false, hata: { kod: 'son-sahip' } })
    await ac()
    rolAc('Ali')
    fireEvent.change(await screen.findByRole('combobox'), { target: { value: 'viewer' } })
    fireEvent.click(await rolKaydet())
    await waitFor(() => expect(screen.getByText(T['sy.uye-hata-son-sahip'])).toBeTruthy())
    expect((screen.getByRole('combobox') as HTMLSelectElement).value).toBe('viewer')
    expect(yenile).not.toHaveBeenCalled()
  })

  it('eylem fırlatırsa bağlantı hatası gösterilir', async () => {
    rolEylem.mockRejectedValue(new Error('x'))
    await ac()
    rolAc('Ali')
    fireEvent.change(await screen.findByRole('combobox'), { target: { value: 'viewer' } })
    fireEvent.click(await rolKaydet())
    await waitFor(() => expect(screen.getByText(T['sy.hata-ag'])).toBeTruthy())
    // Ağ hatasında RPC yazılmış olabilir: liste tazelenir (sahte "geri alındı" kapanışını önler).
    expect(yenile).toHaveBeenCalled()
  })

  it('ağ hatası sonucu da listeyi tazeler; yeniden Kaydet farklı rolde çağrı yapar', async () => {
    rolEylem.mockResolvedValue({ ok: false, hata: { kod: 'ag' } })
    await ac()
    rolAc('Ali')
    fireEvent.change(await screen.findByRole('combobox'), { target: { value: 'viewer' } })
    fireEvent.click(await rolKaydet())
    await waitFor(() => expect(screen.getByText(T['sy.hata-ag'])).toBeTruthy())
    expect(yenile).toHaveBeenCalled()
  })
})

describe('yuvalar (satır seçimi, toplu menü, Tablo/Kart anahtarı, alt durum şeridi, İndir bloğu)', () => {
  it('rayda İndir (yalnız Excel) ve seçim kutuları var; CSV öğesi, toplu çubuk (seçim yokken), Tablo/Kart anahtarı ve "N kayıt" yok; alt şerit "4 etkin · 0 davet bekliyor"; eylemler tıklanana dek çağrılmaz', async () => {
    await ac()
    expect(screen.queryByRole('button', { name: T['kh.csv'] })).toBeNull()
    expect(screen.getByRole('button', { name: T['liste.excel'] })).toBeTruthy()
    expect(screen.getByRole('region', { name: 'İndir' })).toBeTruthy()
    expect(screen.queryAllByRole('checkbox')).toHaveLength(5)
    expect(document.querySelector('[data-toplu]')).toBeNull()
    expect(screen.queryByRole('button', { name: T['sy.ku-toplu-uygula'] })).toBeNull()
    expect(screen.queryByRole('tab')).toBeNull()
    expect(document.body.textContent).not.toMatch(/\d+ kayıt/)
    expect((document.querySelector('[data-liste-durum]') as HTMLElement).textContent).toBe('4 etkin · 0 davet bekliyor')
expect(csvEylem).not.toHaveBeenCalled()
    expect(excelEylem).not.toHaveBeenCalled()
    expect(topluEylem).not.toHaveBeenCalled()
  })

})

describe('özet kartı (STS-135)', () => {
  // Prototip `ekOz`: Card içinde öğe başına küçük ad (span) + kalın değer (b).
  const ozetDegerleri = (): Record<string, string> => {
    const kap = document.querySelector('[data-kullanici-ozet]') as HTMLElement
    return Object.fromEntries([...kap.querySelectorAll('[data-ek="ekOz"] > div')].map((o) => [o.querySelector('span')?.textContent ?? '', o.querySelector('b')?.textContent ?? '']))
  }

  it('Etkin kullanıcı ve Rol gerçek sayıdır (okunan personel, süzgeçten bağımsız; okunan rol kaydı); davet ve (yetki satırı yokken) maliyet "Henüz açık değil", uydurma sayı yok', async () => {
    await ac({ s: 'sales' })
    expect(ozetDegerleri()).toEqual({
      [T['ku.oz-etkin']]: '4',
      [T['ku.oz-rol']]: '8',
      [T['ku.oz-davet']]: T['pu.henuz-acik-degil'],
      [T['ku.oz-maliyet']]: T['pu.henuz-acik-degil'],
    })
  })

  it('Rol kartı rol listesi okunamazsa "Okunamadı" der, "Henüz açık değil" ya da 0 demez', async () => {
    await ac({ roller: { kod: 'XX000', durum: 500 } })
    expect(ozetDegerleri()[T['ku.oz-rol']]).toBe(T['sy.ku-okunamadi'])
  })

  it('Maliyet gören YALNIZ yetki satırı varken hesaplanır (OPS kararı): maliyet eylemi olan rollerdeki personel', async () => {
    await ac({ izinler: [{ rol_id: 'rol-sales', alan: 'siparis', g: true, e: false, d: false, s: false }] })
    // PROFILLER: iki super_admin (maliyet eylemi var), bir sales, bir viewer → 2.
    expect(ozetDegerleri()[T['ku.oz-maliyet']]).toBe('2')
  })

  it('200 sınırı aşılırsa etkin sayısı "200+" (kesik sayı tam sayı gibi sunulmaz)', async () => {
    const cok = Array.from({ length: 201 }, (_, i) => PROFIL(`00000000-0000-4000-8000-${String(i).padStart(12, '0')}`, 'sales', `K${i}`))
    await ac({ profiller: cok, epostalar: [] })
    expect(ozetDegerleri()[T['ku.oz-etkin']]).toBe('200+')
    expect((document.querySelector('[data-liste-durum]') as HTMLElement).textContent).toBe('200+ etkin · 0 davet bekliyor')
  })

  it('İngilizce etiketlerle çizilir', async () => {
    await ac({ lang: 'en' })
    const E = kullaniciMetniDilden('en')
    expect(Object.keys(ozetDegerleri())).toEqual([E['ku.oz-etkin'], E['ku.oz-rol'], E['ku.oz-davet'], E['ku.oz-maliyet']])
    expect(E['ku.oz-etkin']).not.toBe(T['ku.oz-etkin'])
  })

  it('yetkisiz oturumda özet de yok (veri sorgusu atılmaz)', async () => {
    cagiran.mockResolvedValue({ ...SAHIP, oturumRolu: 'sales' })
    await ac()
    expect(document.querySelector('[data-kullanici-ozet]')).toBeNull()
  })
})

describe('süzgeç sonucu yok (STS-135)', () => {
  it('kayıt var ama süzgeç hepsini eledi: ayrı "süzgece uyan yok" metni ve Süzgeci temizle; genel boş metin YOK', async () => {
    await ac({ s: 'warehouse' })
    expect(satirlar()).toHaveLength(0)
    const beklenen = T['bl.bos-suzgec'].replace('{b}', T['ku.kullanicilar'].toLocaleLowerCase('tr'))
    expect(screen.getByText(beklenen)).toBeTruthy()
    expect(screen.queryByText(T['sy.ku-bos'])).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: T['bl.suzgec-temizle'] }))
    expect(itme).toHaveBeenCalledWith('/tr/panel/kullanicilar?s=hepsi')
  })

  it('İngilizce metin', async () => {
    await ac({ lang: 'en', s: 'warehouse' })
    const E = kullaniciMetniDilden('en')
    expect(screen.getByText(E['bl.bos-suzgec'].replace('{b}', E['ku.kullanicilar'].toLocaleLowerCase('en')))).toBeTruthy()
  })

  it('kayıt hiç yoksa süzgeç metni değil genel boş hâl çizilir (süzgeçle karışmaz)', async () => {
    await ac({ profiller: [], epostalar: [] })
    expect(screen.getByText(T['sy.ku-bos'])).toBeTruthy()
    expect(screen.queryByText(/Süzgece uyan/)).toBeNull()
    expect(screen.queryByRole('button', { name: T['bl.suzgec-temizle'] })).toBeNull()
  })
})

/** STS-135 PR-B: roller, yetki matrisi ve işlem günlüğü (salt okuma bölümleri). */
describe('roller bölümü', () => {
  const bolum = () => document.querySelector('[data-roller]') as HTMLElement
  // DataTable satırları kimlik taşımaz: satır, ilk hücresindeki görünen rol adıyla bulunur.
  const AD: Readonly<Record<string, string>> = { super_admin: T['pn.rol-super_admin'], admin: T['pn.rol-admin'], moderator: `${T['pn.rol-moderator']} *`, warehouse: T['pn.rol-warehouse'], sales: T['pn.rol-sales'], viewer: `${T['pn.rol-viewer']} *`, user: T['pn.rol-user'], muhasebe: T['ku.oneri-muhasebe'], teknisyen: 'Teknisyen' }
  const satir = (kod: string) => [...bolum().querySelectorAll('tbody tr')].find((tr) => tr.querySelector('td')?.textContent === AD[kod]) as HTMLElement
  const HAD = T['pu.henuz-acik-degil']
  const FIRMA_ROL = { id: 'rol-teknisyen', kod: 'teknisyen', ad: 'Teknisyen', sistem: false, moduller: [], eylemler: ['gor'] }

  it('canlı durum: sekiz sistem rolü, kullanici_rol boş → kişi sayıları profil rolünden (0 değil); müşteri rolü sayılmaz', async () => {
    await ac()
    expect(bolum().querySelectorAll('tbody tr')).toHaveLength(8)
    const say = (kod: string) => (satir(kod).querySelectorAll('td')[3] as HTMLElement).textContent
    expect(say('super_admin')).toBe('2')
    expect(say('sales')).toBe('1')
    expect(say('viewer')).toBe('1')
    expect(say('admin')).toBe('0')
    // Müşteri rolü sayılmaz: prototipteki "–" (DataTable düz tireyi boş çizer).
    expect(say('user')).toBe('')
    expect(satir('super_admin')).toBeTruthy()
    expect(satir('user')).toBeTruthy()
    expect(satir('muhasebe')).toBeTruthy()
    // Alt yazı: metindeki "7" yerine verideki gerçek sistem rolü sayısı (8).
    expect(bolum().textContent).toContain(T['ku.roller-alt'].replace('7', '8'))
    expect(satir('muhasebe').textContent).toContain(T['sy.ku-kapsam-muhasebe'])
    expect(satir('sales').textContent).toContain(T['ku.kapsam-sales'])
    expect(satir('sales').textContent).toContain(T['ku.tur-sistem'])
  })

  it('rol adı düğmedir (prototip); basınca "Henüz açık değil" der, hiçbir şey yazmaz', async () => {
    await ac({ roller: [...SISTEM_ROLLERI, FIRMA_ROL] })
    const dugme = within(satir('sales')).getAllByRole('button')[0]
    expect(dugme?.textContent).toContain(T['pn.rol-sales'])
    fireEvent.click(dugme as HTMLElement)
    expect(within(bolum()).getByRole('status').textContent).toBe(HAD)
  })

  it('rol oluşturma, düzenleme ve silme düğmeleri ÇİZİLİR ama devre dışıdır ve "Henüz açık değil" der (sahte başarı yok)', async () => {
    await ac({ roller: [...SISTEM_ROLLERI, FIRMA_ROL] })
    const ekle = within(bolum()).getByRole('button', { name: new RegExp(T['ku.rol-ekle']) }) as HTMLButtonElement
    // OPS kararı 12-27: Rol ekle prototipteki gibi etkin görünür ve basılınca "Henüz açık değil" der (hiçbir yere yazmaz).
    expect(ekle.disabled).toBe(false)
    fireEvent.click(ekle)
    expect(within(bolum()).getByRole('status').textContent).toBe(HAD)
    // Satır eylemleri DataTable eylem menüsündedir (⋯); prototip kuralı: firma rolü düzenle · sil · eşik, sistem rolü kopya · eşik (firma sahibi eşiksiz, müşteri rolü eylemsiz). Hepsi KAPALI.
    const menu = async (kod: string): Promise<string[]> => {
      const dugme = within(satir(kod)).queryByRole('button', { name: /Eylemler|Actions/ })
      if (dugme === null) return []
      fireEvent.click(dugme)
      const ogeler = screen.queryAllByRole('menuitem')
      for (const o of ogeler) {
        expect((o as HTMLButtonElement).disabled).toBe(true)
        fireEvent.click(o)
      }
      const adlar = ogeler.map((o) => o.textContent ?? '')
      fireEvent.keyDown(document.body, { key: 'Escape' })
      cleanup()
      await ac({ roller: [...SISTEM_ROLLERI, FIRMA_ROL] })
      return adlar
    }
    expect(await menu('teknisyen')).toEqual([T['ku.r-duzenle'], T['ku.e-esik'], T['ku.r-sil']])
    expect(await menu('sales')).toEqual([T['ku.r-kopya'], T['ku.e-esik']])
    expect(await menu('super_admin')).toEqual([T['ku.r-kopya']])
    expect(await menu('user')).toEqual([])
    expect(rolEylem).not.toHaveBeenCalled()
  })

  it('firma rolü: kapsam role_permissions satırlarından, kişi sayısı atamadan', async () => {
    await ac({
      roller: [...SISTEM_ROLLERI, FIRMA_ROL],
      atamalar: [{ kullanici_id: ALI, rol_id: 'rol-teknisyen' }],
      izinler: [
        { rol_id: 'rol-teknisyen', alan: 'siparis', g: true, e: true, d: true, s: true },
        { rol_id: 'rol-teknisyen', alan: 'stok', g: true, e: false, d: false, s: false },
      ],
    })
    const r = satir('teknisyen')
    expect(r.querySelector('td')?.textContent).toBe('Teknisyen')
    expect(r.textContent).toContain(T['ku.tur-firma'])
    expect(r.textContent).toContain(T['ku.oz-yazar'].replace('{l}', T['ku.m-siparis']))
    expect(r.textContent).toContain(T['ku.oz-okur'].replace('{l}', T['ku.m-stok']))
    expect(r.querySelectorAll('td')[3]?.textContent).toBe('1')
    // ALI atanmış rolle sayılır, profil rolü (sales) tarafında düşer.
    expect((satir('sales').querySelectorAll('td')[3] as HTMLElement).textContent).toBe('0')
  })

  it('rol listesi BOŞ dönerse (RLS sessiz reddi) "veri yok" DEĞİL yetkisiz iletisi çizilir; kullanıcı listesi yine gelir', async () => {
    await ac({ roller: [] })
    expect(bolum().textContent).toContain(T['sy.ku-roller-yetkisiz'])
    expect(bolum().querySelector('table')).toBeNull()
    expect(satirlar()).toHaveLength(4)
  })

  it('Rol ekle ve iki hazır rol önerisi (Teknisyen, Muhasebeci) alt yazının altında, üçü de kapalı; değişebilir roller (içerik, izleyici) adında " *" ve kapsam alt satırında açıklama', async () => {
    await ac()
    const ek = bolum().querySelector('[data-rol-eylemleri]') as HTMLElement
    const dugmeler = within(ek).getAllByRole('button') as HTMLButtonElement[]
    expect(dugmeler.map((d) => d.textContent)).toEqual([T['ku.rol-ekle'], T['ku.oneri'].replace('{ad}', T['ku.oneri-teknisyen']), T['ku.oneri'].replace('{ad}', T['ku.oneri-muhasebe'])])
    expect(dugmeler[2]?.textContent).toBe('Hazır rol: Muhasebeci (müşavir)')
    for (const d of dugmeler) {
      expect(d.disabled).toBe(false)
      fireEvent.click(d)
      expect(within(ek).getByRole('status').textContent).toBe(T['pu.henuz-acik-degil'])
    }
    const adHucresi = (kod: string) => (satir(kod).querySelector('td') as HTMLElement).textContent
    expect(adHucresi('moderator')).toBe(`${T['pn.rol-moderator']} *`)
    expect(adHucresi('viewer')).toBe(`${T['pn.rol-viewer']} *`)
    expect(adHucresi('sales')).toBe(T['pn.rol-sales'])
    expect(satir('moderator').textContent).toContain(T['ku.degisebilir-ac'])
    expect(satir('sales').textContent).not.toContain(T['ku.degisebilir-ac'])
  })

  it('rol okuması düşerse ayrı "okunamadı" iletisi; atama okuması düşerse roller gelir, sayı yerine "Okunamadı"', async () => {
    await ac({ roller: { kod: 'XX000', durum: 500 } })
    expect(bolum().textContent).toContain(T['sy.ku-roller-olculemedi'])
    cleanup()
    await ac({ atamalar: { kod: 'XX000', durum: 500 } })
    expect(bolum().textContent).toContain(T['sy.ku-atama-okunamadi'])
    expect(satir('sales').querySelectorAll('td')[3]?.textContent).toBe(T['sy.ku-okunamadi'])
  })

  it('rol ve atama sorguları AÇIK kiracı süzgeci taşır', async () => {
    await ac()
    for (const t of ['tenant_roles', 'kullanici_rol', 'role_permissions', 'admin_audit_log']) {
      const q = istekler.find((i) => i.yol === t)
      expect(q, t).toBeDefined()
      expect(q?.sorgu.searchParams.get('tenant_id')).toBe(`eq.${KIRACI}`)
      expect(q?.yontem).toBe('GET')
    }
  })

  it('İngilizce başlık ve tür etiketleri', async () => {
    await ac({ lang: 'en' })
    const E = kullaniciMetniDilden('en')
    expect(bolum().textContent).toContain(E['ku.roller'])
    expect(bolum().querySelectorAll('tbody tr')[4]?.textContent).toContain(E['ku.tur-sistem'])
    expect(E['ku.roller']).not.toBe(T['ku.roller'])
  })
})

describe('yetki matrisi bölümü', () => {
  const bolum = () => document.querySelector('[data-matris]') as HTMLElement
  const HAD = T['pu.henuz-acik-degil']

  // Gerçek tohum (supabase/migrations/20261214083243_erp1a_yetki_ayar.sql:663-): sistem rollerinin `moduller` ve `eylemler` değerleri; BAĞIMSIZ kaynaktır (testin beklentisi koddan değil buradan elle türetildi).
  const TOHUM = (kod: string, moduller: string[], eylemler: string[]) => ({ id: `rol-${kod}`, kod, ad: kod, sistem: true, moduller, eylemler })
  const TUM = ['satis', 'cari', 'stok', 'satinalma', 'servis', 'uretim', 'muhasebe', 'magaza', 'katalog']
  const GERCEK_ROLLER = [
    TOHUM('super_admin', TUM, ['gor', 'ekle', 'degistir', 'onayla', 'sil', 'maliyet', 'ayar', 'kullanici', 'firma_ayar']),
    TOHUM('admin', TUM, ['gor', 'ekle', 'degistir', 'onayla', 'sil', 'maliyet', 'ayar', 'firma_ayar']),
    TOHUM('moderator', ['katalog', 'magaza'], ['gor', 'ekle', 'degistir']),
    TOHUM('warehouse', ['stok'], ['gor', 'ekle', 'degistir', 'ayar']),
    TOHUM('sales', ['satis', 'cari', 'servis'], ['gor', 'ekle', 'degistir']),
    TOHUM('viewer', [], ['gor']),
    TOHUM('user', [], []),
    TOHUM('muhasebe', ['muhasebe'], ['gor', 'ekle', 'degistir']),
  ]
  const ALANLAR = [T['ku.m-siparis'], T['ku.m-lojistik'], T['ku.m-iade'], T['ku.m-servis'], T['ku.m-teklif'], T['ku.m-kupon'], T['ku.m-urun'], T['ku.m-kategori'], T['ku.m-stok'], T['ku.m-stok-ayar'], T['ku.m-fiyat'], T['ku.m-satinalma'], T['ku.m-fatura'], T['ku.m-site-ayar'], T['ku.m-icerik'], T['ku.m-kullanici'], T['ku.m-denetim']]
  const satirBul = (alan: string) => [...bolum().querySelectorAll('tbody tr')].find((tr) => tr.querySelector('td')?.textContent === alan) as HTMLElement
  const hucre = (alan: string, sutun: number) => satirBul(alan).querySelectorAll('td')[sutun]?.textContent
  const KISMI = `${T['ku.okur']}${[T['ku.iz-e'], T['ku.iz-d']].map((x) => x.toLocaleLowerCase('tr')).join(', ')}`

  it('sütunlar bütün panel rolleridir (sistem rolleri veritabanından türer; müşteri rolü yok); 17 satır; üç kapalı satır "Henüz açık değil"', async () => {
    await ac({ roller: GERCEK_ROLLER })
    expect([...bolum().querySelectorAll('thead th')].map((h) => h.textContent)).toEqual([T['ku.s-modul'], T['pn.rol-super_admin'], T['pn.rol-admin'], `${T['pn.rol-moderator']} *`, T['pn.rol-warehouse'], T['pn.rol-sales'], `${T['pn.rol-viewer']} *`, T['ku.oneri-muhasebe']])
    expect([...bolum().querySelectorAll('tbody tr')].map((tr) => tr.querySelector('td')?.textContent)).toEqual(ALANLAR)
    expect(bolum().textContent).toContain(T['ku.matris-alt'])
    for (const kapali of [T['ku.m-icerik'], T['ku.m-kullanici'], T['ku.m-denetim']]) expect([...satirBul(kapali).querySelectorAll('td')].slice(1).map((x) => x.textContent)).toEqual(Array(7).fill(HAD))
  })

  it('sistem rolü hücreleri `tenant_roles.moduller × eylemler`den türer: Yazar, Okur + "ekler, değiştirir", boş; viewer hiçbir modülde değil', async () => {
    await ac({ roller: GERCEK_ROLLER })
    // Sütunlar: 1 firma sahibi, 2 yönetici, 3 içerik, 4 depo, 5 satış, 6 izleyici, 7 muhasebe.
    expect([1, 2].map((s) => hucre(T['ku.m-siparis'], s))).toEqual([T['ku.yazar'], T['ku.yazar']])
    expect(hucre(T['ku.m-fiyat'], 1)).toBe(T['ku.yazar'])
    // Satış: satis/cari/servis modülleri; sil yok → kısmi.
    expect(hucre(T['ku.m-siparis'], 5)).toBe(KISMI)
    expect(hucre(T['ku.m-servis'], 5)).toBe(KISMI)
    expect(hucre(T['ku.m-stok'], 5)).toBe('')
    // Depo: stok modülü; lojistik (satis ya da stok) stok modülünden açılır.
    expect(hucre(T['ku.m-stok'], 4)).toBe(KISMI)
    expect(hucre(T['ku.m-lojistik'], 4)).toBe(KISMI)
    expect(hucre(T['ku.m-satinalma'], 4)).toBe('')
    // İçerik: katalog + magaza; kupon, ürün, kategori, fiyat, site ayarı. Stok ayarı YOK (stok modülü yok).
    expect([T['ku.m-kupon'], T['ku.m-urun'], T['ku.m-kategori'], T['ku.m-fiyat'], T['ku.m-site-ayar']].map((a) => hucre(a, 3))).toEqual(Array(5).fill(KISMI))
    expect(hucre(T['ku.m-stok-ayar'], 3)).toBe('')
    // Muhasebe: yalnız fatura.
    expect(hucre(T['ku.m-fatura'], 7)).toBe(KISMI)
    expect(hucre(T['ku.m-siparis'], 7)).toBe('')
    // İzleyici: modülü yok → hiçbir yerde yetkisi yok.
    expect(ALANLAR.slice(0, 14).map((a) => hucre(a, 6))).toEqual(Array(14).fill(''))
  })

  it('yalnız okuma soluk "Okur" rozeti çizer (tek bayrak gor)', async () => {
    await ac({ roller: [...GERCEK_ROLLER, TOHUM('salt', ['stok'], ['gor'])] })
    expect(hucre(T['ku.m-stok'], 8)).toBe(T['ku.okur'])
  })

  it('firma rolü sütunu: Yazar, Okur, özel bayraklar ve yok; kapalı satırlar yine "Henüz açık değil"', async () => {
    const izin = (alan: string, g: boolean, e: boolean, d: boolean, s: boolean) => ({ rol_id: 'rol-teknisyen', alan, g, e, d, s })
    await ac({
      roller: [...GERCEK_ROLLER, { id: 'rol-teknisyen', kod: 'teknisyen', ad: 'Teknisyen', sistem: false, moduller: [], eylemler: ['gor'] }],
      izinler: [izin('siparis', true, true, true, true), izin('stok', true, false, false, false), izin('iade', true, true, false, true)],
    })
    const basliklar = [...bolum().querySelectorAll('thead th')].map((h) => h.textContent)
    expect(basliklar.at(-1)).toBe('Teknisyen')
    expect(basliklar).toHaveLength(1 + 7 + 1)
    // Firma rolü sütunu 8: Yazar, Okur, "Okur + ekler, siler" (kısmi), boş; kapalı satır "Henüz açık değil".
    expect(hucre(T['ku.m-siparis'], 8)).toBe(T['ku.yazar'])
    expect(hucre(T['ku.m-stok'], 8)).toBe(T['ku.okur'])
    expect(hucre(T['ku.m-iade'], 8)).toBe(`${T['ku.okur']}${[T['ku.iz-e'], T['ku.iz-s']].map((x) => x.toLocaleLowerCase('tr')).join(', ')}`)
    expect(hucre(T['ku.m-lojistik'], 8)).toBe('')
    expect(hucre(T['ku.m-icerik'], 8)).toBe(HAD)
  })

  it('hücre düzenleme yok: bölümde onay kutusu yok; hücreye basmak hiçbir yazma çağırmaz', async () => {
    await ac({ roller: GERCEK_ROLLER })
    expect(within(bolum()).queryAllByRole('checkbox')).toHaveLength(0)
    for (const td of bolum().querySelectorAll('tbody td')) fireEvent.click(td)
    expect(rolEylem).not.toHaveBeenCalled()
    expect(topluEylem).not.toHaveBeenCalled()
  })

  it('CSV düğmesi veri okunduysa ÇALIŞIR: ekrandaki tablo `;` ayırıcılı, BOM\'lu dosya olarak iner (başlık, 17 satır, kısmi hücre "Okur (ekler, değiştirir)")', async () => {
    await ac({ roller: GERCEK_ROLLER })
    // Prototip: başlığın sağında `tumu` bağlantısı ("Yetki tablosunu indir (CSV)").
    const dugme = within(bolum()).getByRole('link', { name: T['ku.matris-indir'] })
    fireEvent.click(dugme)
    expect(indir).toHaveBeenCalledTimes(1)
    const [ad, icerik, tur] = indir.mock.calls[0] as [string, string, string]
    expect(ad).toMatch(/^yetki-tablosu-\d{4}-\d{2}-\d{2}\.csv$/)
    expect(tur).toBe('text/csv;charset=utf-8')
    expect(icerik.startsWith('\ufeff')).toBe(true)
    const satirlar = icerik.slice(1).split('\r\n')
    expect(satirlar).toHaveLength(1 + 17)
    expect(satirlar[0]).toBe(['"' + T['ku.s-modul'] + '"', `"${T['pn.rol-super_admin']}"`, `"${T['pn.rol-admin']}"`, `"${T['pn.rol-moderator']} *"`, `"${T['pn.rol-warehouse']}"`, `"${T['pn.rol-sales']}"`, `"${T['pn.rol-viewer']} *"`, `"${T['ku.oneri-muhasebe']}"`].join(';'))
    const siparis = satirlar.find((s) => s.startsWith(`"${T['ku.m-siparis']}"`)) ?? ''
    expect(siparis.split(';')[1]).toBe(`"${T['ku.yazar']}"`)
    expect(siparis.split(';')[5]).toBe(`"${T['ku.okur']} (${[T['ku.iz-e'], T['ku.iz-d']].map((x) => x.toLocaleLowerCase('tr')).join(', ')})"`)
  })

  it.each(['=1+1', ' =1+1', '＝1+1'])('CSV: firma rolünün adı formül ile başlıyorsa nötrlenir (başına kesme işareti): %j', async (ad) => {
    await ac({ roller: [...GERCEK_ROLLER, { id: 'rol-x', kod: 'x', ad, sistem: false, moduller: [], eylemler: ['gor'] }] })
    fireEvent.click(within(bolum()).getByRole('link', { name: T['ku.matris-indir'] }))
    const [, icerik] = indir.mock.calls[0] as [string, string, string]
    expect(icerik).toContain(`"'${ad}"`)
    expect(icerik).not.toContain(`;"${ad}"`)
  })

  it('rol listesi okunamadıysa indirme düğmesi KAPALIDIR ("Henüz açık değil")', async () => {
    await ac({ roller: { kod: 'XX000', durum: 500 } })
    const dugme = within(bolum()).getByRole('button', { name: new RegExp(T['ku.matris-indir'].slice(0, 12)) }) as HTMLButtonElement
    expect(dugme.disabled).toBe(true)
    expect(dugme.getAttribute('title')).toBe(HAD)
  })

  it('firma rollerinin yetki satırı okuması düşerse yalnız sistem sütunları çizilir ve "okunamadı" yazılır (boş yetki gibi sunulmaz)', async () => {
    await ac({ roller: [...GERCEK_ROLLER, { id: 'rol-teknisyen', kod: 'teknisyen', ad: 'Teknisyen', sistem: false, moduller: [], eylemler: ['gor'] }], izinler: { kod: 'XX000', durum: 500 } })
    expect(bolum().textContent).toContain(T['sy.ku-izin-okunamadi'])
    expect([...bolum().querySelectorAll('thead th')].map((h) => h.textContent)).not.toContain('Teknisyen')
    expect(hucre(T['ku.m-siparis'], 1)).toBe(T['ku.yazar'])
  })

  it('rol listesi yetkisizse matris de aynı yetkisiz iletisini gösterir', async () => {
    await ac({ roller: { kod: '42501' } })
    expect(bolum().textContent).toContain(T['sy.ku-roller-yetkisiz'])
    expect(bolum().querySelector('table')).toBeNull()
  })
})

describe('şubeler (boşken de çizilir) ve bekleyen davetler (veri yoksa çizilmez)', () => {
  const HAD = T['pu.henuz-acik-degil']
  const ortak = { metin: T, tabloMetni: tabloMetniDilden('tr'), dil: 'tr' as const }

  it('sitede şube verisi yok ama bölüm ÇİZİLİR (prototip): "Şube tanımlı değil (tek şube).", kapalı alanlar, Ekle, Departmanlar ve Kaydet; yetki tablosu ile İşlem günlüğü arasında; davet verisi yok: Davetler çizilmez', async () => {
    await ac()
    const bolum = document.querySelector('[data-subeler]') as HTMLElement
    expect(bolum).toBeTruthy()
    expect(within(bolum).getByRole('heading', { level: 2 }).textContent).toBe(T['sb.baslik'])
    expect(bolum.textContent).toContain(T['sb.bos'])
    expect(bolum.querySelectorAll('tbody tr')).toHaveLength(0)
    expect(within(bolum).getAllByRole('textbox').map((a) => a.closest('[data-vh-metin-girisi]')?.querySelector('label')?.textContent?.replace(/:$/, ''))).toEqual([T['sb.c-ad'], T['sb.c-adres'], T['sb.c-depo'], T['sb.dep']])
    for (const alan of within(bolum).getAllByRole('textbox')) expect((alan as HTMLInputElement).disabled).toBe(true)
    for (const ad of [T['sb.ekle'], T['sb.dep-kaydet']]) {
      const d = within(bolum).getByRole('button', { name: new RegExp(ad) }) as HTMLButtonElement
      expect(d.disabled).toBe(true)
      expect(d.getAttribute('title')).toBe(HAD)
    }
    const sira = [...document.querySelectorAll('[data-matris], [data-subeler], [data-islem-gunlugu]')].map((b) => b.getAttribute('data-matris') !== null ? 'matris' : b.getAttribute('data-subeler') !== null ? 'subeler' : 'gunluk')
    expect(sira).toEqual(['matris', 'subeler', 'gunluk'])
    expect(document.querySelector('[data-davetler]')).toBeNull()
    expect(document.body.textContent).not.toContain(T['ku.davetler'])
  })

  it('veri verilince Şubeler: tablo, kapalı Kaldır, kapalı Ekle ve Departmanlar; hiçbiri yazmaz', () => {
    render(<SubelerBolumu {...ortak} subeler={[{ id: 's1', ad: 'Örnek Şube', adres: 'Örnek adres', depo: 'Örnek depo', kisi: '2' }]} />)
    const bolum = document.querySelector('[data-subeler]') as HTMLElement
    expect(bolum.textContent).toContain(T['sb.baslik'])
    expect(bolum.querySelectorAll('tbody tr')).toHaveLength(1)
    fireEvent.click(within(bolum).getByRole('button', { name: /Eylemler|Actions/ }))
    const kaldir = screen.getByRole('menuitem') as HTMLButtonElement
    expect(kaldir.textContent).toBe(`${T['sb.kaldir']} (${HAD})`)
    expect(kaldir.disabled).toBe(true)
    for (const ad of [T['sb.ekle'], T['sb.dep-kaydet']]) {
      const d = within(bolum).getByRole('button', { name: new RegExp(ad) }) as HTMLButtonElement
      expect(d.disabled).toBe(true)
      expect(d.getAttribute('title')).toBe(HAD)
    }
    for (const alan of within(bolum).getAllByRole('textbox')) expect((alan as HTMLInputElement).disabled).toBe(true)
  })

  it('veri verilince Bekleyen davetler: dört sütun ve üç kapalı satır eylemi', () => {
    render(<DavetlerBolumu {...ortak} davetler={[{ id: 'd1', kim: 'Örnek Kişi', eposta: 'ornek@venthub.test', rol: T['pn.rol-sales'], gonderildi: '01.12.2026', durum: T['ku.d-davet'] }]} />)
    const bolum = document.querySelector('[data-davetler]') as HTMLElement
    // Prototip başlığı "Davetler (n)": sözlüğün ku.davetler-n şablonu, n = davet sayısı (1); eski "Bekleyen davetler" tek başına başlık DEĞİL.
    expect(within(bolum).getByRole('heading', { level: 2 }).textContent).toBe(T['ku.davetler-n'].replace('{n}', '1'))
    expect([...bolum.querySelectorAll('thead th')].map((h) => h.textContent)).toEqual([T['ku.s-kim'], T['ku.s-rol'], T['ku.s-gonderildi'], T['ku.s-durum'], expect.any(String)])
    fireEvent.click(within(bolum).getByRole('button', { name: /Eylemler|Actions/ }))
    const ogeler = screen.getAllByRole('menuitem') as HTMLButtonElement[]
    expect(ogeler.map((o) => o.textContent)).toEqual([`${T['ku.e-yeniden']} (${HAD})`, `${T['ku.e-rol']} (${HAD})`, `${T['ku.e-kaldir']} (${HAD})`])
    for (const o of ogeler) expect(o.disabled).toBe(true)
  })

  it('davet kartı (375): ad prototipteki gibi DÜĞMEDİR (en az 44 px hedef, e-posta düğmenin içinde); basınca "Henüz açık değil" der, hiçbir yere yazmaz', () => {
    window.innerWidth = 375
    render(<DavetlerBolumu {...ortak} davetler={[{ id: 'd1', kim: 'Örnek Kişi', eposta: 'ornek@venthub.test', rol: T['pn.rol-sales'], gonderildi: '01.12.2026', durum: T['ku.d-davet'] }]} />)
    const bolum = document.querySelector('[data-davetler]') as HTMLElement
    const ad = within(bolum).getByRole('button', { name: /Örnek Kişi/ }) as HTMLButtonElement
    expect(ad.textContent).toContain('ornek@venthub.test')
    expect(ad.style.minHeight).toContain('44px')
    expect(within(bolum).queryByRole('status')).toBeNull()
    fireEvent.click(ad)
    expect(within(bolum).getByRole('status').textContent).toBe(HAD)
    expect(rolEylem).not.toHaveBeenCalled()
  })

  it('süresi dolmuş davetin rozeti soluktur, bekleyen davetinki nesneldir (prototip mantik:36)', () => {
    const satir = (bitti: boolean) => ({ id: 'd1', kim: 'Örnek Kişi', eposta: null, rol: T['pn.rol-viewer'], gonderildi: '05.11.2026', durum: bitti ? T['ku.d-bitti'] : T['ku.d-davet'], bitti })
    const { unmount } = render(<DavetlerBolumu {...ortak} davetler={[satir(true)]} />)
    const rozet = (ad: string): HTMLElement => [...document.querySelectorAll('[data-davetler] tbody span')].find((x) => x.textContent === ad) as HTMLElement
    expect(rozet(T['ku.d-bitti']).outerHTML).toContain('--border-hairline')
    unmount()
    render(<DavetlerBolumu {...ortak} davetler={[satir(false)]} />)
    expect(rozet(T['ku.d-davet']).outerHTML).toContain('--border-control')
  })

  it('yazan paneller (rol formu, onay eşiği) iskeleti: açıkça açılırsa alanlar ve Kaydet devre dışı, "Henüz açık değil" yazar; varsayılan kapalı', () => {
    const metin = {
      henuzAcik: HAD, rolBaslik: T['ku.rol-ekle'], rolAd: T['ku.rol-ad'], rolAdIpucu: T['ku.rol-ad-ipucu'], rolIzinAc: T['ku.rol-izin-ac'], rolOnay: T['ku.rol-onay'], rolMaliyet: T['ku.rol-maliyet'], rolGeriAl: T['ku.rol-geri-al'],
      rolOzel: T['ku.rol-ozel'], rolKilit: T['ku.rol-kilit'], kaydet: T['ku.rol-kaydet2'], vazgec: T['t.vazgec'], esikBaslik: T['ku.e-esik'], esikAc: T['ku.esik-ac'], esikIskonto: T['ku.esik-isk'], esikTutar: T['ku.esik-tutar'],
    }
    const { rerender } = render(<YazanPaneller metin={metin} />)
    expect(document.querySelector('[data-rol-form]')).toBeNull()
    expect(document.querySelector('[data-esik-form]')).toBeNull()
    rerender(<YazanPaneller metin={metin} acik="rol" />)
    const rol = document.querySelector('[data-rol-form]') as HTMLElement
    expect(rol).toBeTruthy()
    for (const kutu of within(rol).getAllByRole('checkbox')) expect((kutu as HTMLInputElement).disabled).toBe(true)
    expect((within(rol).getByRole('textbox') as HTMLInputElement).disabled).toBe(true)
    expect((screen.getByRole('button', { name: T['ku.rol-kaydet2'] }) as HTMLButtonElement).disabled).toBe(true)
    rerender(<YazanPaneller metin={metin} acik="esik" />)
    const esik = document.querySelector('[data-esik-form]') as HTMLElement
    for (const alan of within(esik).getAllByRole('textbox')) expect((alan as HTMLInputElement).disabled).toBe(true)
  })
})

describe('kabuk (şablon)', () => {
  it('sağ üstte ETKİN turuncu ana düğme "Kullanıcı davet et" (Talepler\'deki gibi); basınca "Henüz açık değil" der ve hiçbir yere yazmaz; durum yalnız alt şeritte ve yalnız ölçülen "{n} etkin"', async () => {
    await ac()
    const davet = screen.getByRole('button', { name: T['ku.davet'] }) as HTMLButtonElement
    expect(davet.disabled).toBe(false)
    expect(davet.closest('[data-baslik-eylem]')).toBeTruthy()
    expect(within(document.querySelector('[data-baslik-eylem]') as HTMLElement).queryByRole('status')).toBeNull()
    const onceki = istekler.length
    fireEvent.click(davet)
    expect((within(document.querySelector('[data-baslik-eylem]') as HTMLElement).getByRole('status')).textContent).toBe(T['pu.henuz-acik-degil'])
    // Basış ağa HİÇ istek eklemez (yazma yolu yok).
    expect(istekler).toHaveLength(onceki)
    expect(rolEylem).not.toHaveBeenCalled()
    expect((document.querySelector('[data-liste-durum]') as HTMLElement).textContent).toBe('4 etkin · 0 davet bekliyor')
    expect(document.querySelector('[data-panel-durum]')).toBeNull()
    expect(document.querySelectorAll('[data-liste-durum]')).toHaveLength(1)
  })

  it('"Kullanıcılar" bölüm başlığı (h2) ve alt yazısı tablonun üstünde', async () => {
    await ac()
    const b = document.querySelector('[data-kullanicilar]') as HTMLElement
    expect(within(b).getByRole('heading', { level: 2 }).textContent).toBe(T['ku.kullanicilar'])
    expect(b.textContent).toContain(T['ku.kullanicilar-alt'])
    expect(b.querySelector('table')).toBeTruthy()
  })
})

describe('işlem günlüğü bölümü', () => {
  const bolum = () => document.querySelector('[data-islem-gunlugu]') as HTMLElement
  // DataTable satırları kimlik taşımaz: sıra, okumanın verdiği sıradır (KAYIT(n) → n. satır).
  const hucreler = (n: number): string[] => [...(bolum().querySelectorAll('tbody tr')[n - 1] as HTMLElement).querySelectorAll('td')].map((x) => x.textContent ?? '')
  const KAYIT = (n: number, ek: Record<string, unknown> = {}): Record<string, unknown> => ({
    id: `g${n}`,
    at: '2026-12-05T10:07:00Z',
    actor: BEN,
    table_name: 'user_profiles',
    row_pk: ALI,
    action: 'UPDATE',
    e_role: 'viewer',
    y_role: 'sales',
    ...ek,
  })

  it('rol değişimi "alan: eski → yeni" olarak, kişi adı ve eylem türü sözlükten; ham kimlik görünmez', async () => {
    await ac({ gunluk: [KAYIT(1)] })
    const h = hucreler(1)
    expect(h[0]).toBe('05.12.2026 13:07')
    expect(h[1]).toBe(`Firma Sahibi (${T['ku.ben']})`)
    expect(h[2]).toBe(`${ALI.slice(0, 8)}…${T['ku.kullanicilar']}`)
    expect(h[3]).toBe(T['ku.g-t-degisti'])
    expect(h[4]).toBe(`role: ${T['pn.rol-viewer']} → ${T['pn.rol-sales']}`)
    expect(bolum().textContent).not.toContain(BEN)
    expect(bolum().textContent).not.toContain(ALI)
  })

  it('KİŞİSEL VERİ: yanıtta sızsa bile e-posta, ad, telefon, IP ekrana çizilmez', async () => {
    await ac({ gunluk: [KAYIT(1, { e_email: 'gizli@example.com', y_full_name: 'Gizli Kisi', y_phone: '+905551112233', y_ip: '198.51.100.9', e_role: 'ali@example.com' })] })
    const metin = bolum().textContent ?? ''
    for (const sir of ['gizli@example.com', 'Gizli Kisi', '905551112233', '198.51.100.9', 'ali@example.com']) expect(metin).not.toContain(sir)
    // Değer kümesine girmeyen eski değer "gizlendi" olur (ham metin yok), yeni değer kalır.
    expect(metin).toContain(`role: ${T['sy.ku-g-gizlendi']} → ${T['pn.rol-sales']}`)
  })

  it('serbest metin değerler (e-posta biçimi, telefon, ad) hiçbir alanda çizilmez, "gizlendi" yazar', async () => {
    await ac({ gunluk: [KAYIT(1, { e_role: 'Mehmet', y_role: '05550000000', y_g: 'ali@example.com', y_alan: 'Mehmet Bey', y_rol_id: '05550000000' })] })
    const metin = bolum().textContent ?? ''
    for (const sir of ['Mehmet', '05550000000', 'ali@example.com']) expect(metin).not.toContain(sir)
    expect(metin).toContain(`role: ${T['sy.ku-g-gizlendi']} → ${T['sy.ku-g-gizlendi']}`)
  })

  it('değişim değeri yalnız yetki tablolarında çizilir; başka tabloda değer YOK, işlem türü yazılır (İşlem sütunuyla aynıysa "—")', async () => {
    await ac({
      gunluk: [
        KAYIT(1, { table_name: 'products', action: 'UPDATE', e_role: 'viewer', y_role: 'sales' }),
        KAYIT(2, { table_name: 'products', action: 'role_insert', y_role: 'sales' }),
        KAYIT(3, { table_name: 'products', action: 'CUSTOM' }),
        KAYIT(4, { table_name: 'tenant_roles', action: 'UPDATE', e_role: 'viewer', y_role: 'sales' }),
      ],
    })
    const h = hucreler
    // 1: tür İşlem sütunuyla aynı metin ("Değiştirdi"), Eski → yeni boş ("–"); rol değerleri hiçbir yerde yok.
    expect(h(1)[3]).toBe(T['ku.g-t-degisti'])
    expect(h(1)[4]).toBe('')
    expect(h(1).join('|')).not.toContain(T['pn.rol-sales'])
    // 2: İşlem "Rol eklendi", tür "Oluşturdu" (farklı) → yazılır.
    expect(h(2)[3]).toBe(T['sy.ku-g-rol-eklendi'])
    expect(h(2)[4]).toBe(T['ku.g-t-olustu'])
    // 3: türü belli olmayan eylem → "—".
    expect(h(3)[4]).toBe('')
    // 4: yetki tablosu → değer yazılır.
    expect(h(4)[4]).toBe(`role: ${T['pn.rol-viewer']} → ${T['pn.rol-sales']}`)
  })

  it('tablo ya da eylem adı teknik desene uymazsa "—"; UUID olmayan satır kimliği kısaltılmaz, "—"; bilinmeyen eylem "Diğer" (ham yazılmaz)', async () => {
    await ac({ gunluk: [KAYIT(1, { table_name: 'a b; drop', action: 'Mehmet Bey', row_pk: 'Mehmet' }), KAYIT(2, { action: 'TRUNCATE' })] })
    const h1 = hucreler(1)
    expect(h1[2]).toBe('——')
    // Düz "—" hücresi DataTable'da boş çizilir (K7); ham eylem metni hiçbir yerde yok.
    expect(h1[3]).toBe('')
    expect(bolum().textContent).not.toContain('Mehmet')
    expect(bolum().textContent).not.toContain('TRUNCATE')
    expect(hucreler(2)[3]).toBe(T['t.diger-2'])
  })

  it('DB\'de yazılan rol eylemleri etiketlenir (role_change, role_insert, role_delete, role_insert_service_role)', async () => {
    await ac({ gunluk: ['role_change', 'role_insert', 'role_delete', 'role_insert_service_role', 'role_change_service_role'].map((a, i) => KAYIT(i + 1, { action: a })) })
    const etiket = [1, 2, 3, 4, 5].map((n) => hucreler(n)[3])
    expect(etiket).toEqual([T['sy.ku-g-rol-degisti'], T['sy.ku-g-rol-eklendi'], T['sy.ku-g-rol-silindi'], T['sy.ku-g-rol-eklendi-servis'], T['sy.ku-g-rol-servis']])
    // "servis anahtarı" doğru ifade; "sistem" denmez.
    expect(T['sy.ku-g-rol-servis']).toContain('servis anahtarı')
    expect(T['sy.ku-g-rol-servis'].toLocaleLowerCase('tr')).not.toContain('sistem')
  })

  it('günlük BOŞ ve rol listesi yetkisizse günlük de yetkisiz iletisi gösterir ("Kayıt yok" değil); günlük doluysa tablo çizilir', async () => {
    await ac({ roller: [], gunluk: [] })
    expect(bolum().textContent).toContain(T['sy.ku-gunluk-yetkisiz'])
    expect(bolum().textContent).not.toContain(T['ku.g-bos'])
    cleanup()
    await ac({ roller: [], gunluk: [KAYIT(1)] })
    expect(bolum().querySelectorAll('tbody tr')).toHaveLength(1)
    expect(bolum().textContent).not.toContain(T['sy.ku-gunluk-yetkisiz'])
  })

  it('yetki alanları (bölüm adı) ve bilinmeyen alan değeri; rol değişimi olmayan satır "—"', async () => {
    await ac({
      gunluk: [
        KAYIT(1, { table_name: 'role_permissions', action: 'INSERT', e_role: null, y_role: null, y_alan: 'siparis', y_g: 'true', y_e: 'false' }),
        KAYIT(2, { table_name: 'urunler', row_pk: null, action: 'DELETE', e_role: null, y_role: null }),
      ],
    })
    const h1 = hucreler(1)
    expect(h1[3]).toBe(T['ku.g-t-olustu'])
    expect(h1[4]).toBe(`alan: — → ${T['ku.m-siparis']} · g: — → true · e: — → false`)
    const h2 = hucreler(2)
    expect(h2[2]).toBe('—urunler')
    expect(h2[3]).toBe(T['sy.ku-g-sildi'])
    expect(h2[4]).toBe('')
  })

  it('actor boş = "Bilinmiyor" (sistem DENMEZ), listede olmayan kimlik kısa biçimde, bilinmeyen eylem "Diğer"', async () => {
    const YABANCI = '99999999-9999-4999-8999-999999999999'
    await ac({ gunluk: [KAYIT(1, { actor: null, action: 'role_change_service_role' }), KAYIT(2, { actor: YABANCI, action: 'TRUNCATE' })] })
    const h1 = hucreler(1)
    expect(h1[1]).toBe(T['sy.ku-g-bilinmiyor'])
    expect(h1[1]).not.toBe(T['ku.tur-sistem'])
    expect(h1[3]).toBe(T['sy.ku-g-rol-servis'])
    const h2 = hucreler(2)
    expect(h2[1]).toBe('99999999…')
    expect(h2[3]).toBe(T['t.diger-2'])
  })

  it('boş günlük "Kayıt yok"; 200 sınırı aşılırsa kesildi metni', async () => {
    await ac({ gunluk: [] })
    expect(bolum().textContent).toContain(T['ku.g-bos'])
    expect(bolum().querySelector('table')).toBeNull()
    cleanup()
    await ac({ gunluk: Array.from({ length: 201 }, (_, i) => KAYIT(i)) })
    // DataTable bir sayfada en çok 50 satır çizer (kendi sayfalaması); 201 kayıttan 200'ü okunur, "kesildi" yazılır.
    expect(bolum().querySelectorAll('tbody tr')).toHaveLength(50)
    expect(bolum().textContent).toContain(T['sy.ku-gunluk-n'].replace('{n}', '200'))
  })

  it('okuma hatası boş sonuçtan AYRIDIR: yetkisiz ve okunamadı iletileri, "Kayıt yok" DEĞİL', async () => {
    await ac({ gunluk: { kod: '42501' } })
    expect(bolum().textContent).toContain(T['sy.ku-gunluk-yetkisiz'])
    expect(bolum().textContent).not.toContain(T['ku.g-bos'])
    cleanup()
    await ac({ gunluk: { kod: 'XX000', durum: 500 } })
    expect(bolum().textContent).toContain(T['sy.ku-gunluk-olculemedi'])
    expect(bolum().textContent).not.toContain(T['ku.g-bos'])
  })

  it('dışa aktarma düğmesi çizilir ama devre dışıdır ("Henüz açık değil"); CSV indirme yolu çağrılmaz', async () => {
    await ac({ gunluk: [KAYIT(1)] })
    const d = within(bolum()).getByRole('button', { name: T['ek.csv'] }) as HTMLButtonElement
    expect(d.disabled).toBe(true)
    expect(d.getAttribute('title')).toBe(T['pu.henuz-acik-degil'])
    fireEvent.click(d)
    expect(indir).not.toHaveBeenCalled()
  })

  it('erişilebilirlik: roller, matris ve günlük bölümlerinde axe 0 (firma rolü ve günlük satırı dolu)', async () => {
    await ac({
      roller: [...SISTEM_ROLLERI, { id: 'rol-teknisyen', kod: 'teknisyen', ad: 'Teknisyen', sistem: false, moduller: [], eylemler: ['gor'] }],
      izinler: [{ rol_id: 'rol-teknisyen', alan: 'siparis', g: true, e: true, d: false, s: false }],
      gunluk: [KAYIT(1)],
    })
    for (const a of ['data-roller', 'data-matris', 'data-islem-gunlugu']) expect((await axe(document.querySelector(`[${a}]`) as HTMLElement)).violations, a).toEqual([])
  })

  it('günlük: alt yazı prototipin ilk cümlesi, "Canlıda veritabanı denetim kaydı" sunum notu YOK; son sütun "Eski → yeni"; Kayıt hücresi ana + alt', async () => {
    await ac({ gunluk: [KAYIT(1)] })
    expect(bolum().textContent).toContain('Son 30 gün')
    expect(bolum().textContent).not.toContain('Canlıda')
    expect([...bolum().querySelectorAll('thead th')].map((h) => h.textContent?.replace(/\u2191|\u2193/g, '').trim())).toContain(T['ku.g-deg'])
    // Ham tablo adı (user_profiles) çizilmez: okunur ad.
    expect(bolum().textContent).not.toContain('user_profiles')
    expect(hucreler(1)[2]).toBe(`${ALI.slice(0, 8)}…${T['ku.kullanicilar']}`)
  })

  it('günlük: "Kim" seçimi satırları süzer (Hepsi dahil); CSV düğmesi KAPALI ("Henüz açık değil") ve indirme yolu çağrılmaz', async () => {
    await ac({ gunluk: [KAYIT(1), KAYIT(2, { actor: ALI })] })
    expect(bolum().querySelectorAll('tbody tr')).toHaveLength(2)
    const secici = within(bolum()).getByRole('combobox', { name: new RegExp(T['ku.g-kim']) }) as HTMLSelectElement
    expect([...secici.options].map((o) => o.textContent)).toEqual([T['pf.g-hepsi'], `Firma Sahibi (${T['ku.ben']})`, 'Ali'])
    // Prototip (T:25): "Kim" seçimi `--alan-metin` genişliğinde sarmalı satırda, yanında CSV; satır aralığı 8 / 12.
    const kap = bolum().querySelector('span[style*="--alan-metin"]') as HTMLElement
    expect(kap.contains(secici)).toBe(true)
    expect(kap.style.flex).toBe('0 1 var(--alan-metin)')
    expect((kap.parentElement as HTMLElement).style.gap).toBe('var(--bosluk-8) var(--bosluk-12)')
    fireEvent.change(secici, { target: { value: 'Ali' } })
    expect(bolum().querySelectorAll('tbody tr')).toHaveLength(1)
    expect(hucreler(1)[1]).toBe('Ali')
    fireEvent.change(secici, { target: { value: '' } })
    expect(bolum().querySelectorAll('tbody tr')).toHaveLength(2)
    const csv = within(bolum()).getByRole('button', { name: T['ek.csv'] }) as HTMLButtonElement
    expect(csv.disabled).toBe(true)
    expect(csv.getAttribute('title')).toBe(T['pu.henuz-acik-degil'])
    fireEvent.click(csv)
    expect(indir).not.toHaveBeenCalled()
  })

  it('günlük sorgusu son 30 günü SORGUDA süzer (at >= …) ve kiracı süzgecini korur', async () => {
    await ac()
    const q = istekler.find((i) => i.yol === 'admin_audit_log')?.sorgu
    expect(q?.searchParams.get('at')).toMatch(/^gte\.\d{4}-\d{2}-\d{2}T/)
    expect(q?.searchParams.get('tenant_id')).toBe(`eq.${KIRACI}`)
    const sinir = Date.parse((q?.searchParams.get('at') ?? '').slice(4))
    expect(Date.now() - sinir).toBeGreaterThan(29.9 * 86_400_000)
    expect(Date.now() - sinir).toBeLessThan(30.1 * 86_400_000)
  })

  it('yetkisiz oturumda üç bölüm de yok ve bu tablolara HİÇ sorgu atılmaz', async () => {
    cagiran.mockResolvedValue({ ...SAHIP, oturumRolu: 'admin' })
    await ac()
    for (const a of ['data-roller', 'data-matris', 'data-islem-gunlugu']) expect(document.querySelector(`[${a}]`)).toBeNull()
    expect(istekler.filter((i) => ['tenant_roles', 'kullanici_rol', 'role_permissions', 'admin_audit_log'].includes(i.yol))).toHaveLength(0)
  })
})

describe('dar ekran (375): Roller, Yetki tablosu ve İşlem günlüğü kart satırı olarak çizilir', () => {
  it('üç bölümde de tablo yerine kart listesi vardır; yetki tablosunda ilk sütun (Bölüm) kartın satır etiketidir', async () => {
    window.innerWidth = 375
    await ac({ gunluk: [{ id: 'g-1', at: new Date().toISOString(), actor: null, table_name: 'depo', row_pk: null, action: 'insert' }] })
    for (const kok of ['[data-roller]', '[data-matris]', '[data-islem-gunlugu]']) {
      const b = document.querySelector(kok) as HTMLElement
      expect(b.querySelector('table'), kok).toBeNull()
      expect(b.querySelectorAll('[data-dt-tablo][role="list"] [role="listitem"]').length, kok).toBeGreaterThan(0)
    }
    const kart = (document.querySelector('[data-matris] [role="listitem"]') as HTMLElement).textContent ?? ''
    expect(kart).toContain(T['ku.m-siparis'])
  })

  it('masaüstü genişliğinde (1366) aynı bölümler tablodur', async () => {
    await ac()
    for (const kok of ['[data-roller]', '[data-matris]']) expect((document.querySelector(kok) as HTMLElement).querySelector('table'), kok).not.toBeNull()
  })
})
