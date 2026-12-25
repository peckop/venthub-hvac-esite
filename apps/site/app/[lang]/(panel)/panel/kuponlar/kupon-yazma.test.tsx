import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { KuponSonucu } from '@/lib/panel/kuponlar/yazma'
import type { IslemSonucu } from '@/lib/panel/yazma-ortak/yazma-tipleri'

import { KuponDurdur, KuponDuzenle, type DuzenlenecekKupon, type KuponFormMetni, KuponYeni } from './kupon-yazma'

const yenileme = vi.hoisted(() => vi.fn())
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: yenileme }) }))

const YAZMA: Record<string, string> = {
  'henuz-acik': 'Henüz açık değil',
  onayla: 'Onayla',
  vazgec: 'Vazgeç',
  yenile: 'Kaydı yenile',
  neden: 'Neden',
  'neden-yardim': 'Not işlem geçmişine yazılır.',
  'neden-sayac': '{n} / {m}',
  'neden-zorunlu': 'Neden yazmanız gerekiyor.',
  'neden-gecersiz': 'Neden geçersiz.',
  'hata-eski': 'Kayıt siz bakarken değişti.',
  'hata-yok': 'Kayıt yok.',
  'hata-yetkisiz': 'Yetkiniz yok.',
  'hata-gecis': 'Geçiş yapılamıyor.',
  'hata-ag': 'Bağlantı yok.',
  'hata-kayit': 'Kayıt yapılamadı.',
  'hata-dogrulama': 'Geçersiz.',
}
const METIN: KuponFormMetni = {
  yazma: YAZMA,
  kod: 'Kupon kodu',
  tur: 'Tür',
  deger: 'Değer',
  baslangic: 'Başlangıç',
  bitis: 'Bitiş',
  sinir: 'Kullanım sınırı',
  enaz: 'En az tutar',
  turYuzde: 'Yüzde',
  turSabit: 'Sabit tutar',
  kodNotu: 'Kod sonradan değişmez.',
  duzenNotu: 'Tür ve değer değişmez.',
  kodVar: 'Bu kod kullanımda.',
  zorunlu: 'Bu alan zorunlu.',
  gecersiz: 'Değer geçersiz.',
  kaydet: 'Kaydet',
  yeniDugme: '+ Yeni kupon',
  yeniBaslik: 'Yeni kupon',
  durdur: 'Durdur',
  etkinlestir: 'Etkinleştir',
  kuponKaydedildi: 'Kupon oluşturuldu.',
  islemKaydedildi: 'Değişiklik kaydedildi.',
  henuzAcik: 'Henüz açık değil',
}
const DAMGA = '2026-12-25T10:00:00.5+00:00'
const GUNCELLENDI: IslemSonucu = { ok: true, guncelleme: '2026-12-25T10:05:00.1+00:00' }

beforeEach(() => yenileme.mockReset())
afterEach(() => cleanup())

const dugme = (ad: string) => screen.getByRole('button', { name: ad }) as HTMLButtonElement
const alan = (ad: string | RegExp) => screen.getByLabelText(ad) as HTMLInputElement

async function yeniAc(eylem: Parameters<typeof KuponYeni>[0]['eylem']) {
  render(<KuponYeni eylem={eylem} metin={METIN} />)
  fireEvent.click(dugme('+ Yeni kupon'))
  await screen.findByRole('dialog')
}
function yeniDoldur(kod: string, neden = 'Deneme') {
  fireEvent.change(alan(/^Kupon kodu/), { target: { value: kod } })
  fireEvent.change(alan(/^Değer/), { target: { value: '10' } })
  fireEvent.change(alan(/^Neden/), { target: { value: neden } })
}

describe('KuponYeni', () => {
  it('eylem verilmezse düğme devre dışı + "Henüz açık değil"; tıklamak hiçbir şey açmaz', () => {
    render(<KuponYeni metin={METIN} />)
    const d = dugme('+ Yeni kupon')
    expect(d.disabled).toBe(true)
    expect(d.getAttribute('title')).toBe('Henüz açık değil')
    fireEvent.click(d)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('boş form: alan hataları ve neden hatası gösterilir, eylem ÇAĞRILMAZ', async () => {
    const eylem = vi.fn(async (): Promise<KuponSonucu> => ({ ok: true, guncelleme: DAMGA }))
    await yeniAc(eylem)
    fireEvent.click(dugme('Kaydet'))
    expect(eylem).not.toHaveBeenCalled()
    expect(screen.getAllByText('Bu alan zorunlu.').length).toBeGreaterThanOrEqual(2)
    expect(screen.getByText('Neden yazmanız gerekiyor.')).toBeTruthy()
  })

  it('geçerli giriş: eylem TEK kez, ham form ve kırpılmış nedenle çağrılır; başarıda sayfa tazelenir ve pencere kapanır', async () => {
    const eylem = vi.fn(async (): Promise<KuponSonucu> => ({ ok: true, guncelleme: DAMGA }))
    await yeniAc(eylem)
    yeniDoldur('yaz10', ' Yaz kampanyası ')
    fireEvent.click(dugme('Kaydet'))
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Kupon oluşturuldu.'))
    expect(eylem).toHaveBeenCalledTimes(1)
    expect(eylem).toHaveBeenCalledWith(expect.objectContaining({ kod: 'yaz10', tur: 'percentage', deger: '10' }), 'Yaz kampanyası')
    expect(yenileme).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('çift tıklama tek çağrıdır', async () => {
    let bitir: (s: KuponSonucu) => void = () => {}
    const eylem = vi.fn(() => new Promise<KuponSonucu>((coz) => (bitir = coz)))
    await yeniAc(eylem)
    yeniDoldur('CIFT10')
    fireEvent.click(dugme('Kaydet'))
    fireEvent.click(dugme('Kaydet'))
    expect(eylem).toHaveBeenCalledTimes(1)
    bitir({ ok: true, guncelleme: DAMGA })
    await waitFor(() => expect(yenileme).toHaveBeenCalledTimes(1))
  })

  it('kod kullanımdaysa kod alanında hata, girdi KORUNUR, pencere açık kalır', async () => {
    const eylem = vi.fn(async (): Promise<KuponSonucu> => ({ ok: false, hata: { kod: 'kod-var' } }))
    await yeniAc(eylem)
    yeniDoldur('VAR10')
    fireEvent.click(dugme('Kaydet'))
    await waitFor(() => expect(screen.getByText('Bu kod kullanımda.')).toBeTruthy())
    expect(alan(/^Kupon kodu/).value).toBe('VAR10')
    expect(screen.getByRole('dialog')).toBeTruthy()
    expect(yenileme).not.toHaveBeenCalled()
  })

  it('ağ hatası: genel hata gösterilir, ham ayrıntı sızmaz, girdi korunur, yeniden denenebilir; eylem fırlatırsa da aynı', async () => {
    const eylem = vi.fn<() => Promise<KuponSonucu>>().mockRejectedValueOnce(new Error('gizli ayrıntı'))
    eylem.mockResolvedValueOnce({ ok: false, hata: { kod: 'ag' } })
    await yeniAc(eylem)
    yeniDoldur('AG10')
    fireEvent.click(dugme('Kaydet'))
    await waitFor(() => expect(screen.getByText('Bağlantı yok.')).toBeTruthy())
    expect(screen.queryByText(/gizli ayrıntı/)).toBeNull()
    expect(alan(/^Kupon kodu/).value).toBe('AG10')
    await waitFor(() => expect(dugme('Kaydet').disabled).toBe(false))
    fireEvent.click(dugme('Kaydet'))
    await waitFor(() => expect(eylem).toHaveBeenCalledTimes(2))
    expect(yenileme).not.toHaveBeenCalled()
  })

  it('yetki yok (sunucu reddetti): hata iletisi gösterilir, pencere açık kalır', async () => {
    const eylem = vi.fn(async (): Promise<KuponSonucu> => ({ ok: false, hata: { kod: 'yetkisiz' } }))
    await yeniAc(eylem)
    yeniDoldur('YET10')
    fireEvent.click(dugme('Kaydet'))
    await waitFor(() => expect(screen.getByText('Yetkiniz yok.')).toBeTruthy())
    expect(screen.getByRole('dialog')).toBeTruthy()
  })
})

const KUPON: DuzenlenecekKupon = {
  id: 'kupon-1',
  turAdi: 'Yüzde',
  degerMetni: '10',
  ilk: { baslangic: '2026-12-01', bitis: '2027-01-31', sinir: '50', enaz: '' },
  kullanilan: 7,
  guncelleme: DAMGA,
}

describe('KuponDuzenle', () => {
  it('eylem ya da updated_at yoksa Kaydet devre dışı + "Henüz açık değil"; tür ve değer her durumda salt okunur', () => {
    render(<KuponDuzenle kupon={KUPON} metin={METIN} />)
    expect(dugme('Kaydet').disabled).toBe(true)
    expect(dugme('Kaydet').getAttribute('title')).toBe('Henüz açık değil')
    expect(alan(/^Tür/).disabled).toBe(true)
    expect(alan(/^Değer/).disabled).toBe(true)
    expect(alan(/^Bitiş/).disabled).toBe(true)
    cleanup()
    render(<KuponDuzenle kupon={{ ...KUPON, guncelleme: null }} eylem={vi.fn()} metin={METIN} />)
    expect(dugme('Kaydet').disabled).toBe(true)
  })

  it('değişiklik yokken Kaydet devre dışıdır; değişince açılır', () => {
    render(<KuponDuzenle kupon={KUPON} eylem={vi.fn()} metin={METIN} />)
    expect(dugme('Kaydet').disabled).toBe(true)
    fireEvent.change(alan(/^Bitiş/), { target: { value: '2027-02-28' } })
    expect(dugme('Kaydet').disabled).toBe(false)
  })

  it('yalnız DEĞİŞEN alanlar, neden ve ekranın okuduğu damga aynen gider; boş neden çağrı yapmaz', async () => {
    const eylem = vi.fn(async (): Promise<IslemSonucu> => GUNCELLENDI)
    render(<KuponDuzenle kupon={KUPON} eylem={eylem} metin={METIN} />)
    fireEvent.change(alan(/^Bitiş/), { target: { value: '2027-02-28' } })
    fireEvent.click(dugme('Kaydet'))
    await screen.findByRole('dialog')
    fireEvent.click(dugme('Onayla'))
    expect(eylem).not.toHaveBeenCalled()
    expect(screen.getByText('Neden yazmanız gerekiyor.')).toBeTruthy()
    fireEvent.change(alan(/^Neden/), { target: { value: ' Kampanya uzadı ' } })
    fireEvent.click(dugme('Onayla'))
    await waitFor(() => expect(eylem).toHaveBeenCalledTimes(1))
    expect(eylem).toHaveBeenCalledWith('kupon-1', { bitis: '2027-02-28' }, 'Kampanya uzadı', DAMGA)
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Değişiklik kaydedildi.'))
    expect(yenileme).toHaveBeenCalledTimes(1)
  })

  it('geçersiz giriş (sınır kullanılandan küçük): eylem çağrılmaz, alan hatası gösterilir', () => {
    const eylem = vi.fn(async (): Promise<IslemSonucu> => GUNCELLENDI)
    render(<KuponDuzenle kupon={KUPON} eylem={eylem} metin={METIN} />)
    fireEvent.change(alan(/^Kullanım sınırı/), { target: { value: '3' } })
    fireEvent.click(dugme('Kaydet'))
    expect(eylem).not.toHaveBeenCalled()
    expect(screen.getByText('Değer geçersiz.')).toBeTruthy()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('bayat kayıt (eski): ana düğme "Kaydı yenile" olur, tıklayınca sayfa tazelenir; girdi korunur', async () => {
    const eylem = vi.fn(async (): Promise<IslemSonucu> => ({ ok: false, hata: { kod: 'eski' } }))
    render(<KuponDuzenle kupon={KUPON} eylem={eylem} metin={METIN} />)
    fireEvent.change(alan(/^Bitiş/), { target: { value: '2027-02-28' } })
    fireEvent.click(dugme('Kaydet'))
    await screen.findByRole('dialog')
    fireEvent.change(alan(/^Neden/), { target: { value: 'Kampanya' } })
    fireEvent.click(dugme('Onayla'))
    await waitFor(() => expect(screen.getByText('Kayıt siz bakarken değişti.')).toBeTruthy())
    expect(alan(/^Neden/).value).toBe('Kampanya')
    fireEvent.click(dugme('Kaydı yenile'))
    expect(yenileme).toHaveBeenCalledTimes(1)
    expect(eylem).toHaveBeenCalledTimes(1)
  })
})

describe('KuponDurdur', () => {
  it('eylem yoksa düğme devre dışı; varsa neden ile durdurur (etkin=false) ve damga aynen gider', async () => {
    render(<KuponDurdur kuponId="kupon-1" aktif guncelleme={DAMGA} metin={METIN} />)
    expect(dugme('Durdur').disabled).toBe(true)
    cleanup()
    const eylem = vi.fn(async (): Promise<IslemSonucu> => GUNCELLENDI)
    render(<KuponDurdur kuponId="kupon-1" aktif guncelleme={DAMGA} eylem={eylem} metin={METIN} />)
    fireEvent.click(dugme('Durdur'))
    await screen.findByRole('dialog')
    fireEvent.change(alan(/^Neden/), { target: { value: 'Kampanya bitti' } })
    fireEvent.click(dugme('Onayla'))
    await waitFor(() => expect(eylem).toHaveBeenCalledTimes(1))
    expect(eylem).toHaveBeenCalledWith('kupon-1', false, 'Kampanya bitti', DAMGA)
  })

  it('durdurulmuş kuponda "Etkinleştir" etkin=true gönderir', async () => {
    const eylem = vi.fn(async (): Promise<IslemSonucu> => GUNCELLENDI)
    render(<KuponDurdur kuponId="kupon-2" aktif={false} guncelleme={DAMGA} eylem={eylem} metin={METIN} />)
    fireEvent.click(dugme('Etkinleştir'))
    await screen.findByRole('dialog')
    fireEvent.change(alan(/^Neden/), { target: { value: 'Yeniden açıldı' } })
    fireEvent.click(dugme('Onayla'))
    await waitFor(() => expect(eylem).toHaveBeenCalledWith('kupon-2', true, 'Yeniden açıldı', DAMGA))
  })

  it('updated_at yoksa eylem verilse de düğme devre dışıdır (çağrı yapılamaz)', () => {
    const eylem = vi.fn(async (): Promise<IslemSonucu> => GUNCELLENDI)
    render(<KuponDurdur kuponId="kupon-1" aktif guncelleme={null} eylem={eylem} metin={METIN} />)
    expect(dugme('Durdur').disabled).toBe(true)
    fireEvent.click(dugme('Durdur'))
    expect(eylem).not.toHaveBeenCalled()
  })
})
