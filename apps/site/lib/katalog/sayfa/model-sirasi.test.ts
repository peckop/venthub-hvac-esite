import { describe, expect, it } from 'vitest'
import { serileriSirala, turModelleriniSirala } from './model-sirasi'

/** Prototip mekân sırası (`prototip-sira.json`): vortice-punto-evo (62) < vortice-vario (68) < vortice-vort-press (69). Listede olmayan kod sonda. */
const PUNTO = 'vortice-punto-evo'
const VARIO = 'vortice-vario'
const PRESS = 'vortice-vort-press'

describe('serileriSirala (URN-417)', () => {
  it('model sayısı azalan; eşit üç seri okuma sırasında değil prototipin sırasında (Punto Evo, Vario, Press)', () => {
    // Okuma sırası prototipin tersi (Press, Vario, Punto Evo): site eşitlikte tersini veriyordu.
    const girdi = [
      { kod: PRESS, modelSayisi: 10 },
      { kod: VARIO, modelSayisi: 10 },
      { kod: PUNTO, modelSayisi: 10 },
      { kod: 'vortice-vario-i', modelSayisi: 11 },
    ]
    expect(serileriSirala(girdi, (s) => s).map((s) => s.kod)).toEqual(['vortice-vario-i', PUNTO, VARIO, PRESS])
  })

  it('listede olmayan seri eşit sayıda sona düşer ve kendi aralarında okuma sırasını korur; girdiyi değiştirmez', () => {
    const girdi = [
      { kod: 'yok-b', modelSayisi: 4 },
      { kod: PRESS, modelSayisi: 4 },
      { kod: 'yok-a', modelSayisi: 4 },
    ]
    const once = JSON.stringify(girdi)
    expect(serileriSirala(girdi, (s) => s).map((s) => s.kod)).toEqual([PRESS, 'yok-b', 'yok-a'])
    expect(JSON.stringify(girdi)).toBe(once)
  })
})

describe('turModelleriniSirala (URN-417)', () => {
  const m = (sku: string, seri: string, kod: string | undefined, dolu: number) => ({ sku, seri, kod, dolu })

  it('değeri çok olan önce; eşitlikte seri prototip sırasıyla; seri içinde girdi sırası (SKU değil)', () => {
    // Girdi: seri içi sıra SKU'ya göre DEĞİL (Z-1 önce); Press girdide önce gelse de Punto Evo öne geçer.
    const girdi = [m('Z-1', 'press', PRESS, 3), m('A-1', 'press', PRESS, 3), m('Z-2', 'punto', PUNTO, 3), m('A-2', 'punto', PUNTO, 3), m('E-1', 'punto', PUNTO, 1)]
    expect(turModelleriniSirala(girdi, (x) => x).map((x) => x.sku)).toEqual(['Z-2', 'A-2', 'Z-1', 'A-1', 'E-1'])
  })

  it('üç eşit seri: Punto Evo, Vario, Press; kodu bilinmeyen seri sonda ve ilk görüldüğü sırada, SKU eşitlik bozmaz', () => {
    const girdi = [m('P-9', 'press', PRESS, 2), m('X-9', 'x', undefined, 2), m('V-9', 'vario', VARIO, 2), m('Y-9', 'y', 'yok', 2), m('U-9', 'punto', PUNTO, 2), m('A-0', 'punto', PUNTO, 2)]
    expect(turModelleriniSirala(girdi, (x) => x).map((x) => x.sku)).toEqual(['U-9', 'A-0', 'V-9', 'P-9', 'X-9', 'Y-9'])
  })

  it('girdiyi değiştirmez', () => {
    const girdi = [m('B', 'b', PRESS, 1), m('A', 'a', PUNTO, 2)]
    const once = JSON.stringify(girdi)
    turModelleriniSirala(girdi, (x) => x)
    expect(JSON.stringify(girdi)).toBe(once)
  })
})
