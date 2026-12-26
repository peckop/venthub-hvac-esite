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
vi.mock('./eylemler', () => ({ kaydetKullaniciRol: rolEylem, topluKullaniciRol: topluEylem, kullaniciCsvIndir: csvEylem, kullaniciExcelIndir: excelEylem, gunlukCsvIndir: vi.fn() }))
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
    for (const b of [T['ku.s-kim'], T['ca.rol'], T['kh.c-kayit']]) expect(basliklar).toContain(b)
    expect(satirlar()).toHaveLength(4)
    expect(document.querySelectorAll('[data-kullanici]')).toHaveLength(0)
    expect(satir('Ali').textContent).toContain('ali@example.com')
    expect(satir('Ali').textContent).toContain(T['pn.rol-sales'])
    expect(satir('Firma Sahibi').textContent).toContain(`(${T['ku.ben']})`)
  })

  it('arama kişi adı ve e-postaya bakar ve adrese YAZILMAZ (KVKK: URL\'e kişisel veri sızmaz)', async () => {
    await ac()
    const once = window.location.search
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'bora@example' } })
    await waitFor(() => expect(satirlar()).toHaveLength(1))
    expect(window.location.search).toBe(once)
    expect(window.location.href).not.toContain('bora')
  })

  it('EXCEL/CSV: kalıbın tarayıcıda dosya üreten indirme menüsü YOK (izsiz kişisel veri indirmesi olmaz); düğmeler sunucu eylemine bağlı kalır', async () => {
    csvEylem.mockResolvedValue({ ok: true, dosyaAdi: 'k.csv', icerik: 'a', satir: 4, kesildi: false })
    await ac()
    // Kalıp menüsü (rail "İndir" bloğu ve toplu "Dışa aktar") çizilmez.
    expect(document.body.textContent).not.toContain('İndir')
    fireEvent.click(screen.getByRole('button', { name: T['kh.csv'] }))
    await waitFor(() => expect(csvEylem).toHaveBeenCalledTimes(1))
    expect(csvEylem).toHaveBeenCalledWith('tr')
    // Seçili satırlar için de tarayıcı üretimi yok: toplu çubukta dışa aktarma eylemi çıkmaz.
    fireEvent.click(within(satir('Ali')).getByRole('checkbox'))
    expect(screen.queryByRole('button', { name: /Dışa aktar|Export/ })).toBeNull()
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
    expect(govde).toContain(`${T['ku.bk-onay']}${T['t.hayir']}`)
    expect(govde).toContain(`${T['ku.bk-maliyet']}${T['t.hayir']}`)
    expect(govde).toContain(T['ku.oz-yazar'].replace('{l}', ''))
  })

  it('firma sahibi satırı: onay ve maliyet Evet', async () => {
    await ac()
    fireEvent.click(satir('Ortak Sahip'))
    await waitFor(() => expect(document.body.textContent).toContain(T['ku.bk-onay']))
    expect(document.body.textContent).toContain(`${T['ku.bk-onay']}${T['t.evet']}`)
    expect(document.body.textContent).toContain(`${T['ku.bk-maliyet']}${T['t.evet']}`)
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

describe('toplu rol (seçim kutuları, mevcut sunucu eylemi)', () => {
  const sec = (ad: string) => fireEvent.click(within(satir(ad)).getByRole('checkbox'))

  it('değiştirilemeyen satır (kendi) seçilse bile eyleme GİTMEZ: yalnız değiştirilebilirler gönderilir, kendi satırı nedeniyle başarısız listelenir', async () => {
    topluEylem.mockResolvedValue({ ok: true, basarili: 1, basarisiz: 0, hatalar: [] })
    await ac()
    sec('Ali')
    sec('Firma Sahibi')
    fireEvent.click(await screen.findByRole('button', { name: T['sy.ku-toplu-uygula'] }))
    fireEvent.click(await screen.findByRole('button', { name: T['sy.onayla'] }))
    await waitFor(() => expect(topluEylem).toHaveBeenCalledTimes(1))
    expect(topluEylem.mock.calls[0]?.[0]).toEqual([ALI])
    await waitFor(() => expect(screen.getByText(T['sy.ku-toplu-ozet'].replace('{n}', '1').replace('{m}', '1'))).toBeTruthy())
    expect(document.querySelector(`[data-hata-kimlik="${BEN}"]`)?.textContent).toContain(T['sy.uye-hata-kendi-rol'])
    expect(yenile).toHaveBeenCalled()
  })

  it('yalnız firma sahibi seçiliyse sunucu eylemi HİÇ çağrılmaz', async () => {
    await ac()
    sec('Ortak Sahip')
    fireEvent.click(await screen.findByRole('button', { name: T['sy.ku-toplu-uygula'] }))
    fireEvent.click(await screen.findByRole('button', { name: T['sy.onayla'] }))
    await waitFor(() => expect(screen.getByText(T['sy.ku-toplu-ozet'].replace('{n}', '0').replace('{m}', '1'))).toBeTruthy())
    expect(topluEylem).not.toHaveBeenCalled()
    expect(document.querySelector(`[data-hata-kimlik="${ORTAK}"]`)?.textContent).toContain(T['sy.ku-hata-sahip'])
  })

  it('kapı reddi (ok:false) pencerede hata olarak görünür; özet yok; vazgeçmek eylem çağırmaz', async () => {
    topluEylem.mockResolvedValue({ ok: false, hata: { kod: 'yetkisiz' } })
    await ac()
    sec('Ali')
    fireEvent.click(await screen.findByRole('button', { name: T['sy.ku-toplu-uygula'] }))
    fireEvent.click(await screen.findByRole('button', { name: T['sy.onayla'] }))
    await waitFor(() => expect(screen.getByText(T['sy.hata-yetkisiz'])).toBeTruthy())
    expect(document.body.textContent).not.toContain(T['sy.ku-toplu-hatali'])
    fireEvent.click(screen.getByRole('button', { name: T['mo.vazgec'] }))
    expect(topluEylem).toHaveBeenCalledTimes(1)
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
