import { describe, expect, it } from 'vitest'
import { iadeOzeti } from './iade-servis-ortak'

/** İade özeti (HT-19): bekleyen = kapanmamış durumlar; kapananlar toplamda görünür ama bekleyen sayılmaz. Kodlar `venthub_returns_status_check`'tir. */

const satir = (status: string) => ({ status })

describe('iadeOzeti', () => {
  it('kayıt yoksa hepsi sıfır (okuma başarılıysa "kayıt yok" budur)', () => {
    expect(iadeOzeti([])).toEqual({ acikServis: 0, bekleyenIade: 0, iade: 0, toplam: 0 })
  })

  it.each(['requested', 'approved', 'in_transit', 'received'])('%s bekleyen iadedir', (durum) => {
    expect(iadeOzeti([satir(durum)])).toEqual({ acikServis: 0, bekleyenIade: 1, iade: 1, toplam: 1 })
  })

  it.each(['refunded', 'rejected', 'cancelled'])('%s kapanmıştır: toplamda sayılır, bekleyen değildir', (durum) => {
    expect(iadeOzeti([satir(durum)])).toEqual({ acikServis: 0, bekleyenIade: 0, iade: 1, toplam: 1 })
  })

  it('bilinmeyen durum toplamda görünür, bekleyen sayılmaz', () => {
    expect(iadeOzeti([satir('yeni_durum')])).toMatchObject({ bekleyenIade: 0, toplam: 1 })
  })

  it('karışık liste', () => {
    expect(iadeOzeti([satir('requested'), satir('approved'), satir('refunded'), satir('cancelled')])).toEqual({ acikServis: 0, bekleyenIade: 2, iade: 4, toplam: 4 })
  })
})
