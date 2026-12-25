import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { GrupTurleri } from '@/app/[lang]/(vitrin)/[bolum]/_bilesen/grup-turler'
import type { GrupTuru } from './grup'

/** URN-372/G3: kademe başlığı yalnız kademenin ilk türünden önce, kart ve liste görünümünde de bir kez çizilir (prototip UrunGrubu.dc.html `kdmBas`). */
afterEach(cleanup)

const tur = (id: string, kod: string, kademe?: { ad: string; modelSayisi: number }): GrupTuru => ({
  id, kod, slug: kod, ad: `Tür ${kod}`, modelSayisi: 2, markalar: '', seriler: [], ...(kademe === undefined ? {} : { kademe }),
})
const TURLER = [
  tur('a', 'a', { ad: 'Elektrik Aksesuarları', modelSayisi: 37 }),
  tur('b', 'b', { ad: 'Elektrik Aksesuarları', modelSayisi: 37 }),
  tur('c', 'c', { ad: 'Mekanik Aksesuarlar', modelSayisi: 4 }),
  tur('d', 'd'),
]

describe('GrupTurleri kademe başlıkları', () => {
  it('kademenin ilk türünden önce bir başlık; kademesiz tür başlık almaz', () => {
    const { container } = render(<GrupTurleri dil="tr" baslik="Ürün türleri" turler={TURLER} metin={{ 'ds.n-model': '{n} model', 'ds.n-model-1': '{n} model' }} />)
    const basliklar = [...container.querySelectorAll('[data-kademe]')].map((e) => e.textContent ?? '')
    expect(basliklar).toHaveLength(2)
    expect(basliklar[0]).toContain('Elektrik Aksesuarları')
    expect(basliklar[0]).toContain('37 model')
    expect(basliklar[1]).toContain('Mekanik Aksesuarlar')
  })
})
