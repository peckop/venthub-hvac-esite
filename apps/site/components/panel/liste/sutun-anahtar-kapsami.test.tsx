import { cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { DepoKapsamiSaglayici } from '@/components/ds/listing/DepoKapsamiSaglayici'
import { sozluk } from '@/i18n'

import { IstemciListe } from './istemci-liste'
import type { ListeSutunu } from './tipler'

/**
 * Sütun düzeni depo anahtarı kapsam eki YALNIZ BİR yerde eklenir (ALT-478 çift kapsam): `ListeCekirdegi` ham anahtarı verir, `DataTable` `@kapsam` ekini kendisi yazar
 * ve kapsamsız eski kaydı kendisi siler. Çekirdek de sarsaydı anahtar `…@k@k` olur, temizlik yanlış tabana bakar ve kapsamsız eski kayıt kalırdı.
 */
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => '/tr/panel/deneme',
}))

const metin = sozluk('tr') as Record<string, string>

interface Satir {
  id: string
  ad: string
  tur: string
}
const sutunlar: ListeSutunu<Satir>[] = [
  { id: 'ad', ad: 'Ad', metin: (k) => k.ad, hucre: (k) => k.ad, esnek: true },
  { id: 'tur', ad: 'Tür', metin: (k) => k.tur, hucre: (k) => k.tur },
]
const kayitlar: Satir[] = [{ id: 'a', ad: 'Birinci', tur: 'Fan' }]
const liste = (
  <IstemciListe secimKurali="kal" ad="kapsam-deneme" etiket="Deneme" sutunAnahtar="vh-deneme" sutunlar={sutunlar} kayitlar={kayitlar} kimlik={(k) => k.id} metin={metin} dil="tr" bos="Kayıt yok" />
)
const EKLER = ['', ':sira', ':acik', ':bilinen']

beforeEach(() => localStorage.clear())
afterEach(() => cleanup())

describe('ListeCekirdegi sütun anahtarı kapsamı', () => {
  it('kapsam varken depo anahtarında kapsam eki bir kez geçer', () => {
    render(<DepoKapsamiSaglayici kapsam="k1.u1">{liste}</DepoKapsamiSaglayici>)
    const sutunAnahtarlari = Object.keys(localStorage).filter((a) => a.startsWith('vh-sutun:vh-deneme'))
    expect(sutunAnahtarlari.length).toBeGreaterThan(0)
    for (const a of sutunAnahtarlari) expect(a.split('@').length - 1, a).toBe(1)
    expect(localStorage.getItem('vh-sutun:vh-deneme@k1.u1:bilinen')).not.toBeNull()
  })

  it('kapsam gelince kapsamsız eski kayıt silinir', () => {
    for (const e of EKLER) localStorage.setItem(`vh-sutun:vh-deneme${e}`, '["tur"]')
    render(<DepoKapsamiSaglayici kapsam="k1.u1">{liste}</DepoKapsamiSaglayici>)
    for (const e of EKLER) expect(localStorage.getItem(`vh-sutun:vh-deneme${e}`), e).toBeNull()
  })

  it('kapsam yoksa anahtar kapsamsız kalır', () => {
    render(liste)
    expect(localStorage.getItem('vh-sutun:vh-deneme:bilinen')).not.toBeNull()
    expect(Object.keys(localStorage).some((a) => a.includes('@'))).toBe(false)
  })
})
