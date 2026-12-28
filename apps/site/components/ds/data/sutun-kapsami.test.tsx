import { cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { DepoKapsamiBaglam } from '../listing/DepoKapsami'
import { DataTable, type DataTableSatir, type DataTableSutun } from './DataTable'

/**
 * Sütun düzeni depo anahtarları kullanıcı+kiracı kapsamına bağlıdır (ALT-478, TSR-299): ortak tarayıcıda bir kullanıcının sütun düzeni ya da
 * bildiği sütun listesi bir sonrakine açılmaz; kapsam gelince kapsamsız eski kayıt silinir.
 */
beforeEach(() => localStorage.clear())
afterEach(() => cleanup())

const SUTUNLAR: DataTableSutun[] = [
  { id: 'ad', ad: 'Ad' },
  { id: 'tur', ad: 'Tür' },
]
const SATIRLAR: DataTableSatir[] = [{ id: 'a', hucreler: { ad: 'Birinci', tur: 'Fan' } }]
const tablo = () => <DataTable etiket="Liste" sutunAnahtar="liste" sutunlar={SUTUNLAR} satirlar={SATIRLAR} />

describe('DataTable sütun düzeni kapsamı', () => {
  it('kapsam varken anahtar @kapsam ekini taşır ve kapsamsız anahtar yazılmaz', () => {
    render(<DepoKapsamiBaglam.Provider value="k1.u1">{tablo()}</DepoKapsamiBaglam.Provider>)
    const anahtarlar = Object.keys(localStorage)
    expect(anahtarlar.length).toBeGreaterThan(0)
    for (const a of anahtarlar) expect(a.startsWith('vh-sutun:liste')).toBe(true)
    for (const a of anahtarlar) expect(a).toContain('@k1.u1')
    expect(localStorage.getItem('vh-sutun:liste:bilinen')).toBeNull()
  })

  it('kapsam gelince kapsamsız eski düzen silinir (başka kullanıcıya açılmaz)', () => {
    for (const e of ['', ':sira', ':acik', ':bilinen']) localStorage.setItem('vh-sutun:liste' + e, '["tur"]')
    render(<DepoKapsamiBaglam.Provider value="k1.u1">{tablo()}</DepoKapsamiBaglam.Provider>)
    for (const e of ['', ':sira', ':acik', ':bilinen']) expect(localStorage.getItem('vh-sutun:liste' + e)).toBeNull()
  })

  it('iki kullanıcının düzeni birbirinden ayrıdır', () => {
    localStorage.setItem('vh-sutun:liste@k1.u1', '["tur"]')
    render(<DepoKapsamiBaglam.Provider value="k1.u2">{tablo()}</DepoKapsamiBaglam.Provider>)
    expect(localStorage.getItem('vh-sutun:liste@k1.u1')).toBe('["tur"]')
    expect(localStorage.getItem('vh-sutun:liste@k1.u2')).not.toBe('["tur"]')
  })

  it('kapsam yoksa eski kapsamsız anahtar korunur (kimlik bilinmiyorsa davranış değişmez)', () => {
    render(tablo())
    expect(localStorage.getItem('vh-sutun:liste:bilinen')).not.toBeNull()
  })
})
