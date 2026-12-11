import { createRequire } from 'node:module'
import { describe, expect, it } from 'vitest'

const { csvAyir, planCikar } = createRequire(import.meta.url)('../unopim-seri-adres.cjs')

const satirlar = csvAyir(
  '﻿seri;yeni_tr;yeni_en\r\n'
  + 'vortice-lineo;/tr/urunler/a;/en/products/a\r\n'
  + 'vortice-dolu;/tr/urunler/b;/en/products/b\r\n'
  + 'vortice-yok;/tr/urunler/c;/en/products/c\r\n'
  + 'vortice-tekrar;/tr/urunler/a;/en/products/d\r\n'
  + 'vortice-kalip;/tr/products/e;/en/products/e\r\n',
)
const kat = (code: string, common?: Record<string, string>) => ({ code, additional_data: common ? { common } : {} })

describe('UnoPIM seri adresi planı (KTL-146)', () => {
  const p = planCikar(satirlar, [
    kat('s_vortice_lineo'), kat('s_vortice_dolu', { adres_tr: '/tr/urunler/eski' }),
    kat('s_vortice_tekrar'), kat('s_vortice_kalip'), kat('s_vortice_adressiz'), kat('m_duct_fans'),
  ], ['name'])

  it('yalnız boş, kalıba uyan, tekrarsız ve kategorisi olan seri yazılır', () => {
    expect(p.yazilacak).toEqual([{ code: 's_vortice_lineo', deger: { adres_tr: '/tr/urunler/a', adres_en: '/en/products/a' } }])
    expect(p.atlanan.map((a: { code: string }) => a.code)).toEqual(
      ['s_vortice_dolu', 's_vortice_yok', 's_vortice_tekrar', 's_vortice_kalip'],
    )
  })

  it('tabloda adresi olmayan seri ve açılacak alanlar bildirilir', () => {
    expect(p.tablodaYok).toEqual(['s_vortice_adressiz'])
    expect(p.acilacakAlan).toEqual(['adres_tr', 'adres_en'])
  })
})
