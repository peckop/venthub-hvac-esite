import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { Children, cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { EPOSTA_RPC } from '@/lib/panel/kullanicilar/okuma'
import { sahteIstemci } from '@/lib/panel/kullanicilar/test-istemcisi'
import KullanicilarSayfasi from './page'
import { kullaniciMetniDilden } from './metin-dilden'

/**
 * Panel › Kullanıcılar MASAÜSTÜ tablosu (STS-135): ortak liste kalıbının tablosu, satıra tıkla hızlı bakış, seçim ve toplu rol. Genişlik 1366: tablo çizilir (dar ekranın
 * kart davranışı `page.test.tsx`'tedir). Ağ yok: Supabase, kapı ve eylemler sahte.
 */
const kapi = vi.hoisted(() => vi.fn<() => Promise<void>>())
const istemciFabrikasi = vi.hoisted(() => vi.fn())
const cagiran = vi.hoisted(() => vi.fn())
const yenile = vi.hoisted(() => vi.fn())
const rolEylem = vi.hoisted(() => vi.fn())
const topluEylem = vi.hoisted(() => vi.fn())
const csvEylem = vi.hoisted(() => vi.fn())
const excelEylem = vi.hoisted(() => vi.fn())
const indir = vi.hoisted(() => vi.fn())
vi.mock('@/lib/yetki', () => ({ panelKapisi: kapi }))
vi.mock('@/lib/supabase/sunucu', () => ({ supabaseSunucuIstemcisi: istemciFabrikasi }))
vi.mock('@/lib/panel/kullanicilar/kimlik', () => ({ cagiranBilgisi: cagiran }))
vi.mock('./eylemler', () => ({ kaydetKullaniciRol: rolEylem, topluKullaniciRol: topluEylem, kullaniciCsvIndir: csvEylem, kullaniciExcelIndir: excelEylem }))
vi.mock('@/components/panel/liste/indir', () => ({ dosyaIndir: indir, listeyiIndir: indir }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  useRouter: () => ({ push: vi.fn(), refresh: yenile }),
}))

const KIRACI = '0c7f3a52-8d1e-4b6a-9e47-2f5b1c9d8a30'
const BEN = '11111111-1111-4111-8111-111111111111'
const ORTAK = '22222222-2222-4222-8222-222222222222'
const ALI = '33333333-3333-4333-8333-333333333333'
const BORA = '44444444-4444-4444-8444-444444444444'
const PROFIL = (id: string, role: string, full_name: string): Record<string, unknown> => ({ id, role, full_name, created_at: '2026-12-05T10:00:00Z' })
const PROFILLER = [PROFIL(BEN, 'super_admin', 'Firma Sahibi'), PROFIL(ORTAK, 'super_admin', 'Ortak Sahip'), PROFIL(ALI, 'sales', 'Ali'), PROFIL(BORA, 'viewer', 'Bora')]
const EPOSTALAR = PROFILLER.map((p) => ({ id: p.id, email: `${String(p.full_name).split(' ')[0]?.toLowerCase()}@example.com`, phone: null, full_name: p.full_name, role: p.role, created_at: p.created_at, updated_at: p.created_at }))
const SAHIP = { oturumRolu: 'super_admin', kiraciId: KIRACI, benimId: BEN }
// Gerçek tohum (migration 20261214083243_erp1a_yetki_ayar.sql:663-): sistem rollerinin modül ve eylemleri.
const TUM = ['satis', 'cari', 'stok', 'satinalma', 'servis', 'uretim', 'muhasebe', 'magaza', 'katalog']
const ROLLER = [
  { id: 'r1', kod: 'super_admin', ad: 'super_admin', sistem: true, moduller: TUM, eylemler: ['gor', 'ekle', 'degistir', 'onayla', 'sil', 'maliyet', 'ayar', 'kullanici', 'firma_ayar'] },
  { id: 'r2', kod: 'sales', ad: 'sales', sistem: true, moduller: ['satis', 'cari', 'servis'], eylemler: ['gor', 'ekle', 'degistir'] },
  { id: 'r3', kod: 'viewer', ad: 'viewer', sistem: true, moduller: [], eylemler: ['gor'] },
]

type Dugum = ReactNode
async function coz(dugum: Dugum): Promise<Dugum> {
  if (!isValidElement(dugum)) return dugum
  const el = dugum as ReactElement<{ children?: ReactNode }>
  if (typeof el.type === 'function' && el.type.constructor.name === 'AsyncFunction') return coz(await (el.type as (p: unknown) => Promise<ReactNode>)(el.props))
  const cocuklar = await Promise.all(Children.toArray(el.props.children).map(coz))
  return cloneElement(el, undefined, ...cocuklar)
}

async function ac(opts: { lang?: string; roller?: unknown } = {}) {
  istemciFabrikasi.mockResolvedValue(
    sahteIstemci({
      user_profiles: PROFILLER,
      [EPOSTA_RPC]: EPOSTALAR as never,
      tenant_roles: (opts.roller ?? ROLLER) as never,
      kullanici_rol: [],
      role_permissions: [],
      admin_audit_log: [],
    }),
  )
  render(await coz(await KullanicilarSayfasi({ params: Promise.resolve({ lang: opts.lang ?? 'tr' }), searchParams: Promise.resolve({}) })))
}

beforeEach(() => {
  for (const f of [kapi, istemciFabrikasi, cagiran, yenile, rolEylem, topluEylem, csvEylem, excelEylem, indir]) f.mockReset()
  kapi.mockResolvedValue(undefined)
  cagiran.mockResolvedValue(SAHIP)
  window.innerWidth = 1366
})
afterEach(() => {
  cleanup()
  window.innerWidth = 1024
})

const T = kullaniciMetniDilden('tr')
const tablo = () => document.querySelector('table[aria-label="' + T['ku.kullanicilar'] + '"]') as HTMLElement
const satirlar = () => [...tablo().querySelectorAll('tbody tr')] as HTMLElement[]
const satir = (ad: string) => satirlar().find((tr) => tr.textContent?.includes(ad)) as HTMLElement

describe('masaüstü tablosu', () => {
  it('Kim · Rol · Kayıt sütunları; kart listesi çizilmez; satır başına kişi (müşteri yok)', async () => {
    await ac()
    const basliklar = tablo().querySelector('thead')?.textContent ?? ''
    for (const b of [T['ku.s-kim'], T['ca.rol'], T['ku.s-durum'], T['ku.s-son']]) expect(basliklar).toContain(b)
    expect(basliklar).not.toContain(T['kh.c-kayit'])
    expect(satirlar()).toHaveLength(4)
    // Durum ve son giriş verisi yok: okunamayan hücre "—" (uydurma durum rozeti ya da tarih yok).
    const hucreler = [...satir('Ali').querySelectorAll('td')].map((x) => x.textContent ?? '')
    expect(hucreler.filter((x) => x.includes('—'))).toHaveLength(2)
    expect(satir('Ali').textContent).not.toContain(T['ku.d-etkin'])
    expect(document.querySelectorAll('[data-kullanici]')).toHaveLength(0)
    expect(satir('Ali').textContent).toContain('ali@example.com')
    expect(satir('Ali').textContent).toContain(T['pn.rol-sales'])
    // Prototip (mantik:21): `ad · siz`.
    expect(satir('Firma Sahibi').textContent).toContain(` · ${T['ku.ben']}`)
  })

  it('arama kişi adı ve e-postaya bakar ve adrese YAZILMAZ (KVKK: URL\'e kişisel veri sızmaz)', async () => {
    await ac()
    const once = window.location.search
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'bora@example' } })
    await waitFor(() => expect(satirlar()).toHaveLength(1))
    expect(window.location.search).toBe(once)
    expect(window.location.href).not.toContain('bora')
  })

  it('dışa aktarma: rayda "İndir" bloğu (CSV, Excel) AYNI yerde, kalıbın tarayıcı menüsü ve satır seçim kutusu yok; tıklanana dek sunucu eylemi çağrılmaz', async () => {
    await ac()
    const ray = document.querySelector('[data-filter-rail], aside') as HTMLElement
    expect(within(ray).getByRole('heading', { name: 'İndir' })).toBeTruthy()
    expect((within(ray).getByRole('button', { name: T['kh.csv'] }) as HTMLButtonElement).disabled).toBe(false)
    expect((within(ray).getByRole('button', { name: T['liste.excel'] }) as HTMLButtonElement).disabled).toBe(false)
    // Kalıbın kendi İndir bloğu kapalı (tarayıcıda dosya üretir, iz atlatır): blok tek, sunucu eylemine bağlı olandır.
    expect(screen.getAllByRole('button', { name: T['kh.csv'] })).toHaveLength(1)
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0)
    expect(csvEylem).not.toHaveBeenCalled()
    expect(excelEylem).not.toHaveBeenCalled()
  })

  it('Tablo/Kart anahtarı ve alt "N kayıt" şeridi yok (prototipte bu listede ikisi de yok)', async () => {
    await ac()
    expect(screen.queryByRole('radio', { name: /Tablo|Kart/ })).toBeNull()
    expect(document.body.textContent).not.toMatch(/\b4 kayıt/)
    expect(document.querySelector('[data-liste-durum]')).toBeNull()
  })

  it('sol süzgeç rayı (ortak FilterRail): Rol bloğu Hepsi + personel rolleri, sayılarıyla; durum bloğu yok (veri yok); üstte yatay sekme yok', async () => {
    await ac()
    expect(screen.queryAllByRole('tab')).toHaveLength(0)
    const ray = document.querySelector('[data-filter-rail], aside') as HTMLElement
    expect(ray).toBeTruthy()
    expect(ray.textContent).toContain(T['ca.rol'])
    expect(ray.textContent).toContain(T['pn.rol-sales'])
    expect(ray.textContent).not.toContain(T['ku.s-durum'])
  })

  it('satır menüsü (⋯): Rolü değiştir açık; Şube ata, Kişisel limit, Pasifleştir, Kaldır kapalı ve "Henüz açık değil" yazar; Daveti yeniden gönder yok (davet verisi yok)', async () => {
    await ac()
    fireEvent.click(within(satir('Ali')).getByRole('button', { name: /Eylemler|Actions/ }))
    const ogeler = (await screen.findAllByRole('menuitem')) as HTMLButtonElement[]
    const HAD = T['pu.henuz-acik-degil']
    expect(ogeler.map((o) => o.textContent)).toEqual([T['ku.e-rol'], `${T['sb.e-ata']} (${HAD})`, `${T['ku.e-kesik']} (${HAD})`, `${T['ku.e-pasif']} (${HAD})`, `${T['ku.e-kaldir']} (${HAD})`])
    expect(ogeler.map((o) => o.disabled)).toEqual([false, true, true, true, true])
    for (const o of ogeler.slice(1)) fireEvent.click(o)
    expect(rolEylem).not.toHaveBeenCalled()
  })
})

describe('hızlı bakış (satıra tıkla)', () => {
  it('ad, e-posta, rol, onay ve maliyet ROLDEN türer (satış: ikisi de Hayır); modül yetkisi aynı kaynaktan', async () => {
    await ac()
    fireEvent.click(satir('Ali'))
    await waitFor(() => expect(document.body.textContent).toContain(T['ku.bk-onay']))
    const govde = document.body.textContent ?? ''
    expect(govde).toContain('ali@example.com')
    expect(govde).toContain(T['ku.bk-maliyet'])
    // Satış rolü (`tenant_roles.eylemler`: gor, ekle, degistir): onay ve maliyet yok.
    // Prototip değerleri "Açık" / "Kapalı" (HTML script `ac(b)`), Evet/Hayır değil.
    expect(govde).toContain(`${T['ku.bk-onay']}${T['ku.bk-kapali']}`)
    expect(govde).toContain(`${T['ku.bk-maliyet']}${T['ku.bk-kapali']}`)
    // Modül yetkileri bölümü (prototip): satış rolünde sipariş "Görür · Ekler · Değiştirir" (sil yok), stok "Yetki yok".
    const modul = document.querySelector('[data-modul-yetkileri]') as HTMLElement
    expect(modul.textContent).toContain(T['ku.bk-yetki'])
    // İşaret DS RecordPeek `bolumler`ınınkiyle aynı (vh-onz-*): bölüm kutusu, başlık, satırlar.
    expect(modul.classList.contains('vh-onz-bolum')).toBe(true)
    expect(modul.querySelector('h3.vh-onz-baslik')?.textContent).toBe(T['ku.bk-yetki'])
    const deger = (alan: string): string => (([...modul.querySelectorAll('.vh-onz-satir > span')].find((d) => d.textContent === alan) as HTMLElement).nextElementSibling as HTMLElement).textContent ?? ''
    expect(deger(T['ku.m-siparis'])).toBe([T['ku.iz-g'], T['ku.iz-e'], T['ku.iz-d']].join(' · '))
    expect(deger(T['ku.m-stok'])).toBe(T['ku.bk-yok'])
    // Alt satır yalnız rol (durum verisi yok); rol rozeti ve Kayıt satırı yok.
    expect(govde).not.toContain(`${T['kh.c-kayit']}`)
  })

  it('çekmece eylemleri: Rolü değiştir (ana, açık), Şube ata ve Kişisel limit (kapalı, "Henüz açık değil"); Rolü değiştir rol formuna odaklanır', async () => {
    await ac()
    fireEvent.click(satir('Ali'))
    const rolDugme = (await screen.findByRole('button', { name: T['ku.e-rol'] })) as HTMLButtonElement
    expect(rolDugme.disabled).toBe(false)
    const sube = screen.getByRole('button', { name: `${T['sb.e-ata']} (${T['pu.henuz-acik-degil']})` }) as HTMLButtonElement
    expect(sube.disabled).toBe(true)
    // Prototip: ilk üç tehlikesiz satır eylemi (Rolü değiştir, Şubeye ata, Kişisel limit).
    expect((screen.getByRole('button', { name: `${T['ku.e-kesik']} (${T['pu.henuz-acik-degil']})` }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(rolDugme)
    expect(document.activeElement?.closest('[data-rol-formu]')).toBeTruthy()
  })

  it('tam yetkili rolde (firma sahibi) modül yetkileri "Tam yetki"; rol okunamadıysa bölüm "Henüz açık değil" der', async () => {
    await ac()
    fireEvent.click(satir('Ortak Sahip'))
    const bolum = (): HTMLElement => {
      const el = document.querySelector<HTMLElement>('[data-modul-yetkileri]')
      if (el === null) throw new Error('bölüm yok')
      return el
    }
    const modul = await waitFor(bolum)
    expect(modul.textContent).toContain(T['ku.bk-tam'])
    cleanup()
    await ac({ roller: { kod: 'XX000', durum: 500 } })
    fireEvent.click(satir('Ali'))
    const yok = await waitFor(bolum)
    expect(yok.textContent).toContain(T['pu.henuz-acik-degil'])
    expect(yok.querySelector('.vh-onz-satir')).toBeNull()
  })

  it('firma sahibi satırı: onay ve maliyet Evet', async () => {
    await ac()
    fireEvent.click(satir('Ortak Sahip'))
    await waitFor(() => expect(document.body.textContent).toContain(T['ku.bk-onay']))
    expect(document.body.textContent).toContain(`${T['ku.bk-onay']}${T['ku.bk-acik']}`)
    expect(document.body.textContent).toContain(`${T['ku.bk-maliyet']}${T['ku.bk-acik']}`)
  })

  it('rol listesi okunamazsa onay ve maliyet "Henüz açık değil" der (Evet/Hayır uydurulmaz)', async () => {
    await ac({ roller: { kod: 'XX000', durum: 500 } })
    fireEvent.click(satir('Ali'))
    await waitFor(() => expect(document.body.textContent).toContain(T['ku.bk-onay']))
    expect(document.body.textContent).toContain(`${T['ku.bk-onay']}${T['pu.henuz-acik-degil']}`)
    expect(document.body.textContent).toContain(`${T['ku.bk-maliyet']}${T['pu.henuz-acik-degil']}`)
  })

  it('"Rolü değiştir" MEVCUT RolDegistir formu ve sunucu eylemidir: (kimlik, rol) gider, başarıda liste tazelenir', async () => {
    rolEylem.mockResolvedValue({ ok: true })
    await ac()
    fireEvent.click(satir('Ali'))
    const secici = (await screen.findByRole('combobox')) as HTMLSelectElement
    fireEvent.change(secici, { target: { value: 'admin' } })
    fireEvent.click(screen.getByRole('button', { name: T['sy.rol-kaydet'] }))
    await waitFor(() => expect(rolEylem).toHaveBeenCalledWith(ALI, 'admin'))
    await waitFor(() => expect(yenile).toHaveBeenCalled())
  })

  it('kendi satırında ve firma sahibi satırında rol formu YOK, açıklama var; satır menüsündeki "Rolü değiştir" kapalıdır', async () => {
    await ac()
    for (const ad of ['Firma Sahibi', 'Ortak Sahip']) {
      fireEvent.click(satir(ad))
      await waitFor(() => expect(document.body.textContent).toContain(T['sy.ku-sec-kapali']))
      expect(screen.queryByRole('combobox')).toBeNull()
      expect(screen.queryByRole('button', { name: T['sy.rol-kaydet'] })).toBeNull()
      cleanup()
      await ac()
    }
    fireEvent.click(within(satir('Firma Sahibi')).getByRole('button', { name: /Eylemler|Actions/ }))
    const oge = (await screen.findByRole('menuitem', { name: T['ku.e-rol'] })) as HTMLButtonElement
    expect(oge.disabled).toBe(true)
    fireEvent.click(oge)
    expect(rolEylem).not.toHaveBeenCalled()
  })
})

describe('toplu rol (prototipte yok: seçim kapalı)', () => {
  it('satırda seçim kutusu ve "Rolü uygula" çubuğu çizilmez; toplu sunucu eylemi (kod yerinde) hiçbir yoldan çağrılmaz', async () => {
    await ac()
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0)
    expect(screen.queryByRole('button', { name: T['sy.ku-toplu-uygula'] })).toBeNull()
    fireEvent.click(satir('Ali'))
    await screen.findByRole('combobox')
    expect(topluEylem).not.toHaveBeenCalled()
  })
})

describe('erişilebilirlik', () => {
  it('tablo, seçim ve hızlı bakış: axe 0', async () => {
    await ac()
    fireEvent.click(satir('Ali'))
    await screen.findByRole('combobox')
    expect((await axe(document.body)).violations).toEqual([])
  })
})
