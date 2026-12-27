import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { FilterRail } from '../listing/FilterRail'
import { DataTable, type DataTableSatir, type DataTableSutun } from './DataTable'

/**
 * Süzgeç sütunu (`solPanel`) yerleşimi (ALT-476). Düzen ölçümü tarayıcıdadır (öncesi/sonrası tablosu PR gövdesinde); burada yapı sözleşmesi sınanır:
 * boş ray ızgarada yer tutmaz, dolu ray `display: contents` sarmalayıcıda durur (tablo yüksekliğine kırpan seçici eşleşmez), telefonda ray listenin üstünde çizilir.
 */
afterEach(() => cleanup())

const SUTUNLAR: DataTableSutun[] = [
  { id: 'ad', ad: 'Ad' },
  { id: 'tur', ad: 'Tür' },
]
const SATIRLAR: DataTableSatir[] = [
  { id: 'a', hucreler: { ad: 'Birinci', tur: 'Fan' } },
  { id: 'b', hucreler: { ad: 'İkinci', tur: 'Klima' } },
]
const DOLU = [{ baslik: 'Tür', ogeler: [{ ad: 'Hepsi', secili: true }, { ad: 'Fan', n: 1 }] }]

describe('DataTable süzgeç sütunu (ALT-476)', () => {
  it('çizecek bloğu olmayan süzgeç sütunu ızgara sarmalayıcısını kurmaz (tablo 172 px sütuna sıkışmaz)', () => {
    const { container } = render(<DataTable etiket="Liste" sutunlar={SUTUNLAR} satirlar={SATIRLAR} solPanel={<FilterRail bloklar={[]} etiket="Süzgeç" />} />)
    expect(container.querySelector('.vh-liste-yan')).toBeNull()
    expect(container.querySelector('table')).not.toBeNull()
  })

  it('yalnız öğesiz bloklar olan süzgeç sütunu da boş sayılır', () => {
    const { container } = render(<DataTable etiket="Liste" sutunlar={SUTUNLAR} satirlar={SATIRLAR} solPanel={<FilterRail bloklar={[{ baslik: 'Boş', ogeler: [] }]} etiket="Süzgeç" />} />)
    expect(container.querySelector('.vh-liste-yan')).toBeNull()
  })

  it('dolu süzgeç sütunu ızgarada solda, display:contents sarmalayıcıda durur (`.vh-liste-yan>.vh-rail` kırpma seçicisi eşleşmez, ray içeriği kadar uzar; prototip sc-host), tablo sağ sütunda', () => {
    const { container } = render(<DataTable etiket="Liste" sutunlar={SUTUNLAR} satirlar={SATIRLAR} solPanel={<FilterRail bloklar={DOLU} etiket="Süzgeç" />} />)
    const yan = container.querySelector('.vh-liste-yan')
    expect(yan).not.toBeNull()
    const sarmal = yan?.querySelector(':scope > [data-yan-ray]') as HTMLElement
    expect(sarmal.style.display).toBe('contents')
    expect(sarmal.querySelector(':scope > aside.vh-rail')).not.toBeNull()
    expect(yan?.querySelector(':scope > aside.vh-rail')).toBeNull()
    expect(yan?.querySelector('[data-ray-kap]')).toBeNull()
    expect(yan?.querySelector(':scope > .vh-liste-yan-ic table')).not.toBeNull()
  })

  it('ust yuvası tablo sütununda tablodan hemen önce çizilir (rayla aynı ızgara satırı); ray yoksa tablonun üstünde sarmalayıcısız', () => {
    const yuva = <div data-yuva="">araç</div>
    const var1 = render(<DataTable etiket="Liste" sutunlar={SUTUNLAR} satirlar={SATIRLAR} ust={yuva} solPanel={<FilterRail bloklar={DOLU} etiket="Süzgeç" />} />)
    const ic = var1.container.querySelector('.vh-liste-yan > .vh-liste-yan-ic') as HTMLElement
    expect(ic.firstElementChild?.hasAttribute('data-yuva')).toBe(true)
    expect(ic.querySelector('table')).not.toBeNull()
    cleanup()
    const yok = render(<DataTable etiket="Liste" sutunlar={SUTUNLAR} satirlar={SATIRLAR} ust={yuva} />)
    expect(yok.container.querySelector('.vh-liste-yan')).toBeNull()
    expect(yok.container.querySelector('[data-yuva]')).not.toBeNull()
    cleanup()
    const verilmedi = render(<DataTable etiket="Liste" sutunlar={SUTUNLAR} satirlar={SATIRLAR} solPanel={<FilterRail bloklar={DOLU} etiket="Süzgeç" />} />)
    expect(verilmedi.container.querySelector('[data-yuva]')).toBeNull()
  })

  it('telefonda (mobil kart listesi) süzgeç sütunu listenin yanında/üstünde çizilir; boşsa çizilmez', () => {
    const dolu = render(<DataTable etiket="Liste" mobil sutunlar={SUTUNLAR} satirlar={SATIRLAR} solPanel={<FilterRail bloklar={DOLU} etiket="Süzgeç" />} />)
    expect(dolu.container.querySelector('.vh-liste-yan aside.vh-rail')).not.toBeNull()
    expect(dolu.container.querySelector('.vh-liste-yan [role="list"]')).not.toBeNull()
    cleanup()
    const bos = render(<DataTable etiket="Liste" mobil sutunlar={SUTUNLAR} satirlar={SATIRLAR} solPanel={<FilterRail bloklar={[]} etiket="Süzgeç" />} />)
    expect(bos.container.querySelector('.vh-liste-yan')).toBeNull()
    expect(bos.container.querySelector('[role="list"]')).not.toBeNull()
  })

  it('süzgeç sütunu verilmeyen tablo eskisi gibi sarmalayıcısız çizilir', () => {
    const { container } = render(<DataTable etiket="Liste" sutunlar={SUTUNLAR} satirlar={SATIRLAR} />)
    expect(container.querySelector('.vh-liste-yan')).toBeNull()
  })
})
