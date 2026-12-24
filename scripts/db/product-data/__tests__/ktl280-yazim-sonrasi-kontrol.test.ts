// KTL-280: yazım sonrası kontrol sınıflandırması (ağ yok, dosya yok).
import { describe, expect, it } from 'vitest'
import { kontrolHesapla, ozetSatirlari } from '../ktl280-yazim-sonrasi-kontrol.mjs'

const girdi = (over: Record<string, unknown> = {}) => ({
  protoUrun: {
    'VRT-1': { t: { weight_kg: 5, max_static_pressure_pa: 300, noise_level_db_a: 50, max_delivery_ls: 500, frequency_hz: 50, rpm_max: 1450 }, b: { tr: 'tr metin', en: 'en text' } },
    'VRT-2': { t: {}, c: [[1, 2]] },
  },
  protoAile: { 'vortice-a': { sAd: 'A', sAdEn: 'A', ac: 'açıklama', ace: 'desc' } },
  egriVarSku: new Set(['VRT-1', 'VRT-2']),
  canli: {
    modeller: [
      { id: 'm1', sku: 'VRT-1', durum: 'yayinda', teknik: { max_pressure_pa: 300, max_delivery_m3h: 1000, rpm_max: 1500 }, kisa_aciklama_tr: null, kisa_aciklama_en: 'en text' },
      { id: 'm2', sku: 'VRT-2', durum: 'yayinda', teknik: {}, kisa_aciklama_tr: null, kisa_aciklama_en: null },
    ],
    aileler: [{ kod: 'vortice-a', durum: 'yayinda', kisa_ad_tr: null, kisa_ad_en: 'A', aciklama_tr: null, aciklama_en: null }],
    kademeli: new Set<string>(),
  },
  paketler: { teknik: new Set<string>(), egriSku: new Set<string>(), aile: new Set<string>() },
  egriGerekce: new Set<string>(),
  ...over,
})

describe('KTL-280 sınıflandırma', () => {
  it('gerekçesiz, alias, ses, çelişen, dolu-farklı ayrı sayılır', () => {
    const r = kontrolHesapla(girdi())
    expect(r.teknik.alias.map((x: { alan: string }) => x.alan)).toEqual(['max_static_pressure_pa'])
    expect(r.teknik.ses.map((x: { alan: string }) => x.alan)).toEqual(['noise_level_db_a'])
    expect(r.teknik.celisen).toHaveLength(1) // 500 l/s = 1800 m³/h ≠ canlı 1000
    expect(r.teknik.dolu_farkli).toBe(1) // rpm_max 1450 ↔ 1500
    expect(r.teknik.gerekcesiz.map((x: { alan: string }) => x.alan).sort()).toEqual(['frequency_hz', 'weight_kg'])
  })
  it('paketli ama canlıda yok: alarm; eğri paketli/gerekçeli/gerekçesiz ayrımı', () => {
    const r = kontrolHesapla(girdi({ paketler: { teknik: new Set(['VRT-1.weight_kg']), egriSku: new Set(['VRT-2']), aile: new Set(['vortice-a.kisa_ad_tr']) } }))
    expect(r.teknik.alarm.map((x: { alan: string }) => x.alan)).toContain('weight_kg')
    expect(r.teknik.gerekcesiz.map((x: { alan: string }) => x.alan)).not.toContain('weight_kg')
    expect(r.egri.alarm.map((x: { sku: string }) => x.sku)).toEqual(['VRT-2'])
    expect(r.egri.gerekcesiz.map((x: { sku: string }) => x.sku)).toEqual(['VRT-1'])
    expect(r.seri_adi.alarm).toHaveLength(1)
    const g = kontrolHesapla(girdi({ egriGerekce: new Set(['VRT-1', 'VRT-2']) }))
    expect(g.egri.gerekceli).toHaveLength(2)
    expect(g.egri.gerekcesiz).toHaveLength(0)
  })
  it('yalnız urun.c olan model gerekçeli şematik sayılır, gerekçesiz eğriye girmez', () => {
    const r = kontrolHesapla(girdi({ egriVarSku: new Set(['VRT-1']), egriC: new Map([['VRT-2', 'pq3']]) }))
    expect(r.egri.sematik_c.pq3).toEqual(['VRT-2'])
    expect(r.egri.gerekcesiz.map((x: { sku: string }) => x.sku)).toEqual(['VRT-1'])
    expect(ozetSatirlari(r).join('\n')).toMatch(/3 noktalı şematik etiketsiz 1/)
  })
  it('açıklama ve seri adı: dolu hücre sayılmaz, boş ve prototipte dolu olan gerekçesiz sayılır', () => {
    const r = kontrolHesapla(girdi())
    expect(r.aciklama.model.gerekcesiz).toEqual([{ sku: 'VRT-1', alan: 'kisa_aciklama_tr' }])
    expect(r.aciklama.aile.gerekcesiz).toHaveLength(2)
    expect(r.seri_adi.gerekcesiz).toEqual([{ kod: 'vortice-a', alan: 'kisa_ad_tr', proto: 'A' }])
  })
  it('özet alarm yoksa temiz der, alarm varsa uyarır', () => {
    expect(ozetSatirlari(kontrolHesapla(girdi())).join('\n')).toMatch(/ALARM yok/)
    const a = kontrolHesapla(girdi({ paketler: { teknik: new Set(['VRT-1.weight_kg']), egriSku: new Set<string>(), aile: new Set<string>() } }))
    expect(ozetSatirlari(a).join('\n')).toMatch(/⛔ ALARM 1/)
  })
})
