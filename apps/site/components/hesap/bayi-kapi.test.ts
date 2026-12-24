import { describe, expect, it } from 'vitest'
import { bayiSekmeleri, izinVarMi, type FirmaKapisi, type FirmaRolu } from './bayi-kapi'

/**
 * Bayi kapısı (TSR-199, HB-2). Beklenen değerler şartnameden elle yazılmıştır: Hızlı sipariş = bayi ve siparis; Hesap durumu = bayi ve
 * hesap; Belgelerim = bayi ve belge; Kişiler = firma ve kisi. Roller: yetkili, onaylayıcı, satınalmacı, muhasebe. OPS kararı 3:
 * Satınalmacı'ya izin açılmaz, yani Hızlı siparişi görmez (şartnamedeki tutarsızlık bilinçli korunur).
 */

const kapi = (rol: FirmaRolu, bayi = true, firma = true): FirmaKapisi => ({ firma, bayi, rol })

describe('bayiSekmeleri · bayi hesabı', () => {
  it.each([
    ['yetkili', ['hizli-siparis', 'hesap-durumu', 'belgelerim', 'kisiler']],
    ['onaylayici', ['hizli-siparis', 'belgelerim']],
    ['satinalma', ['belgelerim']],
    ['muhasebe', ['hesap-durumu', 'belgelerim']],
  ] as const)('%s', (rol, beklenen) => {
    expect(bayiSekmeleri(kapi(rol))).toEqual(beklenen)
  })

  it('Satınalmacı Hızlı siparişi görmez (OPS kararı 3: izin açılmaz)', () => {
    expect(izinVarMi(kapi('satinalma'), 'siparis')).toBe(false)
    expect(bayiSekmeleri(kapi('satinalma'))).not.toContain('hizli-siparis')
  })
})

describe('bayiSekmeleri · firma ama bayi değil', () => {
  it('yalnız yönetici Kişiler sekmesini görür; Hızlı sipariş, Hesap durumu ve Belgelerim yalnız bayide', () => {
    expect(bayiSekmeleri(kapi('yetkili', false))).toEqual(['kisiler'])
    for (const rol of ['onaylayici', 'satinalma', 'muhasebe'] as const) expect(bayiSekmeleri(kapi(rol, false))).toEqual([])
  })
})

describe('bayiSekmeleri · bireysel hesap', () => {
  it('kapı yok ya da cari bağlı değil: hiçbir ek sekme', () => {
    expect(bayiSekmeleri(null)).toEqual([])
    expect(bayiSekmeleri(kapi('yetkili', true, false))).toEqual([])
    expect(izinVarMi(null, 'belge')).toBe(false)
  })
})
