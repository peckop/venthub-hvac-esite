import { act, cleanup, render, screen } from '@testing-library/react'
import { StrictMode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import type { Dil } from '@/lib/dil'
import { vazgecMetniDilden } from './dilden-metin'
import { VazgecSayfasi, type RizaGeriCek, type VazgecAdresleri } from './vazgec-sayfasi'

/**
 * URN-353 (şartname SV-1..SV-11): sepet hatırlatmasından vazgeç sayfası. Gerçek DS bileşenleri ve gerçek sözlük; yalnız `next/navigation` (adres sorgusu)
 * ve rıza geri çekme ucu sahtedir. Ucu BAĞLI olmayan sayfa "çıkarıldınız" DEMEZ (güvenli düşüş: bağlantı geçersiz + elle kaldırma yolu).
 */
const sorgu = vi.hoisted(() => ({ deger: '' }))
vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(sorgu.deger),
}))

const ADRES: Record<Dil, VazgecAdresleri> = {
  tr: { anasayfa: '/tr', hesap: '/tr/hesap' },
  en: { anasayfa: '/en', hesap: '/en/account' },
}

async function ciz(dil: Dil, geriCek?: RizaGeriCek, strict = false) {
  const sayfa = <VazgecSayfasi dil={dil} metin={vazgecMetniDilden(dil)} adresler={ADRES[dil]} {...(geriCek === undefined ? {} : { geriCek })} />
  const sonuc = render(strict ? <StrictMode>{sayfa}</StrictMode> : sayfa)
  await act(async () => {})
  return sonuc
}

const durum = () => document.querySelector('[data-vazgec-durum]')?.getAttribute('data-vazgec-durum')

beforeEach(() => {
  sorgu.deger = ''
})
afterEach(() => cleanup())

describe('sepetten vazgeç: başlık ve eylemler (SV-1, SV-2, SV-6, SV-7)', () => {
  it('TR: başlık, alt başlık, "Mağazaya dön" ana sayfaya, "Hesabım" hesap sayfasına', async () => {
    await ciz('tr')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Hatırlatma e-postaları')
    expect(screen.getByText('Sepet hatırlatması tercihiniz')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Mağazaya dön' }).getAttribute('href')).toBe('/tr')
    expect(screen.getByRole('link', { name: 'Hesabım' }).getAttribute('href')).toBe('/tr/hesap')
  })

  it('EN', async () => {
    await ciz('en')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Reminder emails')
    expect(screen.getByRole('link', { name: 'My account' }).getAttribute('href')).toBe('/en/account')
  })
})

describe('sepetten vazgeç: durumlar (SV-3..SV-5, SV-8..SV-11)', () => {
  it('belirteç YOK: "Bağlantı geçersiz" + izni Hesabım › Bilgilerim\'den kaldırma yolu; uç hiç çağrılmaz', async () => {
    const geriCek = vi.fn<RizaGeriCek>(async () => 'tamam')
    await ciz('tr', geriCek)
    expect(durum()).toBe('yok')
    expect(screen.getByText('Bağlantı geçersiz')).toBeTruthy()
    expect(screen.getByText('Bağlantı eksik ya da süresi geçmiş. İzninizi Hesabım › Bilgilerim bölümünden kaldırabilirsiniz.')).toBeTruthy()
    expect(geriCek).not.toHaveBeenCalled()
    expect(document.querySelector('[role="status"]')).not.toBeNull()
  })

  it('belirteç var, uç BAĞLI DEĞİL: "çıkarıldınız" YAZILMAZ ama geçerli bağlantıya "geçersiz" de denmez; "Henüz açık değil" (SV-12, A-9)', async () => {
    sorgu.deger = 't=abc123'
    await ciz('tr')
    expect(durum()).toBe('henuz')
    expect(screen.getByText('Henüz açık değil')).toBeTruthy()
    expect(screen.queryByText('Bağlantı geçersiz')).toBeNull()
    expect(screen.queryByText('Hatırlatma e-postalarından çıkarıldınız')).toBeNull()
    expect(screen.getByRole('link', { name: 'Mağazaya dön' }).getAttribute('href')).toBe('/tr')
  })

  it('belirteç var, uç BAĞLI DEĞİL, EN', async () => {
    sorgu.deger = 't=abc123'
    await ciz('en')
    expect(durum()).toBe('henuz')
    expect(screen.getByText('Not available yet')).toBeTruthy()
  })

  it('geçerli belirteç: uç belirteçle BİR kez çağrılır, "Hatırlatma e-postalarından çıkarıldınız" yazılır', async () => {
    sorgu.deger = 't=abc123'
    const geriCek = vi.fn<RizaGeriCek>(async () => 'tamam')
    await ciz('tr', geriCek)
    expect(geriCek).toHaveBeenCalledTimes(1)
    expect(geriCek).toHaveBeenCalledWith('abc123')
    expect(durum()).toBe('tamam')
    expect(screen.getByText('Hatırlatma e-postalarından çıkarıldınız')).toBeTruthy()
    expect(screen.getByText('Sepet hatırlatması gönderilmeyecek. İsterseniz Hesabım › Bilgilerim bölümünden yeniden izin verebilirsiniz.')).toBeTruthy()
  })

  it('daha önce geri çekilmiş: "İzniniz zaten geri çekilmişti"', async () => {
    sorgu.deger = 't=abc123'
    await ciz('tr', async () => 'zaten')
    expect(durum()).toBe('zaten')
    expect(screen.getByText('İzniniz zaten geri çekilmişti')).toBeTruthy()
    expect(screen.getByText('Size sepet hatırlatması gönderilmiyor.')).toBeTruthy()
  })

  it('uç belirteci tanımadı: "yok"', async () => {
    sorgu.deger = 't=eskimis'
    await ciz('tr', async () => 'yok')
    expect(durum()).toBe('yok')
  })

  it('HATA yolu: uç ağ hatasıyla düşerse sayfa çökmez, "yok" gösterir (yanlış başarı yok)', async () => {
    sorgu.deger = 't=abc123'
    await ciz('tr', async () => {
      throw new Error('ağ yok')
    })
    expect(durum()).toBe('yok')
    expect(screen.queryByText('Hatırlatma e-postalarından çıkarıldınız')).toBeNull()
  })

  it('uç yanıt verene dek "İşleniyor…" (bekliyor); yanıt gelince durum değişir', async () => {
    sorgu.deger = 't=abc123'
    let coz: (d: 'tamam') => void = () => {}
    const bekleyen = new Promise<'tamam'>((r) => {
      coz = r
    })
    await ciz('tr', () => bekleyen)
    expect(durum()).toBe('bekliyor')
    expect(screen.getByText('İşleniyor…')).toBeTruthy()
    expect(screen.getByText('Bağlantı denetleniyor.')).toBeTruthy()
    await act(async () => {
      coz('tamam')
    })
    expect(durum()).toBe('tamam')
  })

  it('Strict Mode çift efektinde uç yine BİR kez çağrılır ve sonuç "tamam" kalır ("zaten"e düşmez)', async () => {
    sorgu.deger = 't=abc123'
    let cagri = 0
    const geriCek: RizaGeriCek = async () => (++cagri === 1 ? 'tamam' : 'zaten')
    await ciz('tr', geriCek, true)
    expect(cagri).toBe(1)
    expect(durum()).toBe('tamam')
  })

  it('EN durumları', async () => {
    sorgu.deger = 't=abc123'
    await ciz('en', async () => 'tamam')
    expect(durum()).toBe('tamam')
    expect(screen.getByText('You are unsubscribed from reminder emails')).toBeTruthy()
  })
})

describe('sepetten vazgeç: erişilebilirlik (axe)', () => {
  it.each([
    ['tr', ''],
    ['tr', 't=abc123'],
    ['en', 't=abc123'],
  ] as const)('%s %s', async (dil, sorguMetni) => {
    sorgu.deger = sorguMetni
    const { container } = await ciz(dil, async () => 'tamam')
    expect((await axe(container)).violations).toEqual([])
  })
})
