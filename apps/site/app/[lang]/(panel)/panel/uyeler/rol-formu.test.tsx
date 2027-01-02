import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { RolSonucu } from '@/lib/panel/uyeler/rol-yazma'

import { onayGerekirMi, RolFormu, type RolFormuMetni, rolHataMetni } from './rol-formu'

/** "Rolü kaydet" formu. Ağ yok: eylem sahte, yönlendirici sahte. */
const yenile = vi.hoisted(() => vi.fn())
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: yenile }) }))

const METIN: RolFormuMetni = {
  baslik: 'Rol',
  kaydet: 'Rolü kaydet',
  onayla: 'Evet, uygula',
  vazgec: 'Vazgeç',
  onay: 'Bu kişi firma sahibi yetkisini kaybeder. Devam edilsin mi?',
  'onay-ver': 'Bu kişi firma sahibi yetkisi kazanır; kiracının her ayarını değiştirebilir.',
  kaydedildi: 'Rol kaydedildi.',
  'hata-son-sahip': 'Son firma sahibi düşürülemez.',
  'hata-kendi-rol': 'Kendi rolünüzü değiştiremezsiniz.',
  'hata-yetkisiz': 'Rolü yalnız firma sahibi değiştirebilir.',
  'hata-yok': 'Bu kayıt artık yok.',
  'hata-ag': 'Bağlantı kurulamadı.',
  'hata-kayit': 'Kayıt yapılamadı.',
  'hata-dogrulama': 'Girilen bilgiler geçerli değil.',
}
const SECENEKLER = [
  { deger: 'super_admin', ad: 'Firma sahibi' },
  { deger: 'admin', ad: 'Yönetici' },
  { deger: 'user', ad: 'Müşteri' },
]
const UYE = '33333333-3333-4333-8333-333333333333'
const BASARI: RolSonucu = { ok: true }

beforeEach(() => yenile.mockReset())
afterEach(() => cleanup())

function kur(eylem: (id: string, rol: string) => Promise<RolSonucu>, mevcut = 'admin') {
  render(<RolFormu uyeId={UYE} mevcutRol={mevcut} secenekler={SECENEKLER} metin={METIN} eylem={eylem} />)
}
const secici = () => screen.getByRole('combobox') as HTMLSelectElement
const kaydet = () => screen.getByRole('button', { name: METIN.kaydet }) as HTMLButtonElement
const sec = (deger: string) => fireEvent.change(secici(), { target: { value: deger } })

describe('RolFormu: kaydetme', () => {
  it('düğme etkin, seçici mevcut rolle başlar; kaydet seçilen rolle eylemi TEK kez çağırır, başarıda mesaj ve liste tazelenir', async () => {
    const eylem = vi.fn(async () => BASARI)
    kur(eylem)
    expect(kaydet().disabled).toBe(true)
    expect(secici().value).toBe('admin')
    sec('user')
    expect(kaydet().disabled).toBe(false)
    sec('admin')
    expect(kaydet().disabled).toBe(true)
    sec('user')
    fireEvent.click(kaydet())
    await screen.findByText(METIN.kaydedildi)
    expect(eylem).toHaveBeenCalledTimes(1)
    expect(eylem).toHaveBeenCalledWith(UYE, 'user')
    expect(yenile).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('bekleme sırasında düğme devre dışı; çift tıklama tek çağrı', async () => {
    let bitir: (s: RolSonucu) => void = () => undefined
    const eylem = vi.fn(() => new Promise<RolSonucu>((coz) => { bitir = coz }))
    kur(eylem)
    sec('user')
    fireEvent.click(kaydet())
    fireEvent.click(kaydet())
    fireEvent.click(kaydet())
    expect(eylem).toHaveBeenCalledTimes(1)
    expect(kaydet().disabled).toBe(true)
    await act(async () => {
      bitir(BASARI)
    })
    await waitFor(() => expect(kaydet().disabled).toBe(false))
  })

  it.each([
    ['yetkisiz', METIN['hata-yetkisiz']],
    ['yok', METIN['hata-yok']],
    ['ag', METIN['hata-ag']],
    ['kayit-yapilamadi', METIN['hata-kayit']],
    ['kendi-rol', METIN['hata-kendi-rol']],
    ['son-sahip', METIN['hata-son-sahip']],
    ['eski', METIN['hata-kayit']],
  ] as const)('hata kodu %s anlaşılır metinle gösterilir ve seçim KORUNUR', async (kod, metin) => {
    const eylem = vi.fn(async (): Promise<RolSonucu> => ({ ok: false, hata: { kod } as Extract<RolSonucu, { ok: false }>['hata'] }))
    kur(eylem)
    sec('user')
    fireEvent.click(kaydet())
    expect((await screen.findByRole('alert')).textContent).toBe(metin)
    expect(secici().value).toBe('user')
    expect(yenile).not.toHaveBeenCalled()
    expect(kaydet().disabled).toBe(false)
  })

  it('doğrulama hatası alanlarla gelse de tek genel metin; seçim korunur ve yeniden denenebilir', async () => {
    const eylem = vi
      .fn<(id: string, rol: string) => Promise<RolSonucu>>()
      .mockResolvedValueOnce({ ok: false, hata: { kod: 'dogrulama', alanlar: { rol: 'gecersiz' } } })
      .mockResolvedValueOnce(BASARI)
    kur(eylem)
    sec('user')
    fireEvent.click(kaydet())
    expect((await screen.findByRole('alert')).textContent).toBe(METIN['hata-dogrulama'])
    fireEvent.click(kaydet())
    await screen.findByText(METIN.kaydedildi)
    expect(screen.queryByRole('alert')).toBeNull()
    expect(eylem).toHaveBeenCalledTimes(2)
  })

  it('eylem fırlatırsa ağ hatası gösterilir (ayrıntı yok), seçim korunur', async () => {
    const eylem = vi.fn(async (): Promise<RolSonucu> => {
      throw new Error('gizli ayrıntı')
    })
    kur(eylem)
    sec('user')
    fireEvent.click(kaydet())
    const uyari = await screen.findByRole('alert')
    expect(uyari.textContent).toBe(METIN['hata-ag'])
    expect(uyari.textContent).not.toContain('gizli')
    expect(secici().value).toBe('user')
  })

  it('seçimi değiştirmek eski mesajları temizler', async () => {
    kur(vi.fn(async (): Promise<RolSonucu> => ({ ok: false, hata: { kod: 'ag' } })))
    sec('user')
    fireEvent.click(kaydet())
    await screen.findByRole('alert')
    sec('admin')
    expect(screen.queryByRole('alert')).toBeNull()
  })
})

describe('RolFormu: firma sahibi yetkisini düşürme onayı', () => {
  it('super_admin → başka rol: onay sorulur, eylem onaydan ÖNCE çağrılmaz; vazgeçince hiç çağrılmaz', async () => {
    const eylem = vi.fn(async () => BASARI)
    kur(eylem, 'super_admin')
    sec('admin')
    fireEvent.click(kaydet())
    await screen.findByRole('dialog')
    expect(screen.getByText(METIN.onay)).toBeTruthy()
    expect(eylem).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: METIN.vazgec }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(eylem).not.toHaveBeenCalled()
    expect(secici().value).toBe('admin')
  })

  it('onaylayınca eylem tek kez çağrılır, pencere kapanır, liste tazelenir', async () => {
    const eylem = vi.fn(async () => BASARI)
    kur(eylem, 'super_admin')
    sec('user')
    fireEvent.click(kaydet())
    await screen.findByRole('dialog')
    fireEvent.click(screen.getByRole('button', { name: METIN.onayla }))
    await screen.findByText(METIN.kaydedildi)
    expect(eylem).toHaveBeenCalledTimes(1)
    expect(eylem).toHaveBeenCalledWith(UYE, 'user')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(yenile).toHaveBeenCalledTimes(1)
  })

  it('son firma sahibi hatası pencerede görünür, pencere kapanmaz, seçim korunur; yinelenen uyarı yok', async () => {
    const eylem = vi.fn(async (): Promise<RolSonucu> => ({ ok: false, hata: { kod: 'son-sahip' } }))
    kur(eylem, 'super_admin')
    sec('admin')
    fireEvent.click(kaydet())
    await screen.findByRole('dialog')
    fireEvent.click(screen.getByRole('button', { name: METIN.onayla }))
    await waitFor(() => expect(screen.getAllByText(METIN['hata-son-sahip'])).toHaveLength(1))
    expect(screen.getByRole('dialog')).toBeTruthy()
    expect(secici().value).toBe('admin')
    expect(yenile).not.toHaveBeenCalled()
  })

  it('onay penceresinde çift tıklama tek çağrı', async () => {
    let bitir: (s: RolSonucu) => void = () => undefined
    const eylem = vi.fn(() => new Promise<RolSonucu>((coz) => { bitir = coz }))
    kur(eylem, 'super_admin')
    sec('admin')
    fireEvent.click(kaydet())
    await screen.findByRole('dialog')
    const onay = screen.getByRole('button', { name: METIN.onayla })
    fireEvent.click(onay)
    fireEvent.click(onay)
    expect(eylem).toHaveBeenCalledTimes(1)
    await act(async () => {
      bitir(BASARI)
    })
  })

  it('firma sahibi yetkisi VERİLİRKEN de onay sorulur (kendi metniyle); onaydan önce eylem yok', async () => {
    const eylem = vi.fn(async () => BASARI)
    kur(eylem, 'admin')
    sec('super_admin')
    fireEvent.click(kaydet())
    await screen.findByRole('dialog')
    expect(screen.getByText(METIN['onay-ver'])).toBeTruthy()
    expect(screen.queryByText(METIN.onay)).toBeNull()
    expect(eylem).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: METIN.onayla }))
    await screen.findByText(METIN.kaydedildi)
    expect(eylem).toHaveBeenCalledWith(UYE, 'super_admin')
  })

  it('düşürme onayında yetki-verme metni görünmez', async () => {
    kur(vi.fn(async () => BASARI), 'super_admin')
    sec('user')
    fireEvent.click(kaydet())
    await screen.findByRole('dialog')
    expect(screen.getByText(METIN.onay)).toBeTruthy()
    expect(screen.queryByText(METIN['onay-ver'])).toBeNull()
  })

  it('onay gerekmeyen geçiş (ikisi de firma sahibi değil) doğrudan kaydeder', async () => {
    const eylem = vi.fn(async () => BASARI)
    kur(eylem, 'admin')
    sec('user')
    fireEvent.click(kaydet())
    await screen.findByText(METIN.kaydedildi)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(eylem).toHaveBeenCalledTimes(1)
  })

  it('onayGerekirMi tablosu: super_admin\'e geçiş ve super_admin\'den geçiş onay ister; değişmeyen ya da diğer geçişler istemez', () => {
    expect(onayGerekirMi('super_admin', 'admin')).toBe(true)
    expect(onayGerekirMi('admin', 'super_admin')).toBe(true)
    expect(onayGerekirMi('user', 'super_admin')).toBe(true)
    expect(onayGerekirMi('super_admin', 'super_admin')).toBe(false)
    expect(onayGerekirMi('admin', 'user')).toBe(false)
    expect(onayGerekirMi('admin', 'admin')).toBe(false)
  })
})

describe('rolHataMetni', () => {
  it('her kod bir metne eşlenir; bilinmeyen kodlar genel "kayıt yapılamadı"ya düşer', () => {
    expect(rolHataMetni({ kod: 'gecis' }, METIN)).toBe(METIN['hata-kayit'])
    expect(rolHataMetni({ kod: 'dogrulama', alanlar: {} }, METIN)).toBe(METIN['hata-dogrulama'])
    expect(rolHataMetni({ kod: 'son-sahip' }, METIN)).toBe(METIN['hata-son-sahip'])
  })
})
