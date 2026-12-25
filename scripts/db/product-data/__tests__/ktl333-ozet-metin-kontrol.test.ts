/** KTL-333: seri_kaydi.ozetMetin karşılaştırması (seri sayfası özeti). Saf hesap, ağ yok. */
import { describe, expect, it } from 'vitest'
import { jsonbOzetSatirlari, ozetMetinHesapla } from '../ktl292-jsonb-kontrol.mjs'

const proto = {
  lineo: { tr: { metin: 'm-tr', sinir: 's-tr' }, en: { metin: 'm-en', sinir: 's-en' } },
  'vort-hr': { tr: { metin: 'hr-tr', sinir: null }, en: { metin: 'hr-en', sinir: null } },
  fc101: { tr: { metin: 'f-tr', sinir: null }, en: { metin: 'f-en', sinir: null } },
  yok: { tr: { metin: 'x', sinir: null }, en: { metin: 'x', sinir: null } },
}

describe('ozetMetinHesapla', () => {
  it('canlıda ozetMetin olmayan aile için metin ve sınır boş sayılır; vortice- öneki ve takma adlar eşleşir', () => {
    const r = ozetMetinHesapla({ protoOzet: proto, canliAile: { 'vortice-lineo': {}, 'vortice-isi-geri-kazanim': null, 'danfoss-fc101': { ozetMetin: { metin: { tr: 'f', en: 'f' } } } } })
    expect(r.seri).toBe(3)
    expect(r.aileYok).toEqual(['yok'])
    expect(r.metinBos).toBe(2)
    expect(r.sinirBos).toBe(1)
    expect(r.bos).toContain('vortice-lineo ozetMetin.sinir.en (prototip ozet.lineo)')
    expect(r.bos.some((x: string) => x.startsWith('danfoss-fc101'))).toBe(false)
  })
  it('canlıda dolu hücre boş sayılmaz', () => {
    const dolu = { ozetMetin: { metin: { tr: 'a', en: 'b' }, sinir: { tr: 'c', en: 'd' } } }
    const r = ozetMetinHesapla({ protoOzet: { lineo: proto.lineo }, canliAile: { 'vortice-lineo': dolu } })
    expect(r.bos).toEqual([])
  })
  it('özet satırı aile bulunamayan seriyi adıyla yazar', () => {
    const om = ozetMetinHesapla({ protoOzet: { yok: proto.yok }, canliAile: {} })
    const s = jsonbOzetSatirlari({ ailede: 0, gerekcesiz: [], gerekceli: [], canlida_baska_adla: [] }, { seride: 0, gerekcesiz: [], gerekceli: [] }, om)
    expect(s.join('\n')).toContain('AİLE YOK yok')
    expect(s.join('\n')).toContain('katalog_aile.seri_kaydi.ozetMetin')
  })
})
