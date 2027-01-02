// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { aileIcerigiCoz } from './aile-icerik'

const sahte = vi.hoisted(() => ({ ustAileIcerikYukle: vi.fn() }))
vi.mock('@/lib/services/katalog/yukleyici', () => sahte)

import { AILE_YUKLEYICILERI } from './aile-sayfasi-yukleyiciler'
import { SERI_YUKLEYICILERI } from './seri-sayfasi-yukleyiciler'

/**
 * URN-333 (KTL-224): aile sayfası (`icerik`) ve seri sayfası (`ustAileIcerik`) `katalog_ust_aile.icerik` için AYNI önbellekli yükleyiciye bağlıdır
 * (`ustAileIcerikYukle`, kimlikle). Çözümleme (`aileIcerigiCoz`) yükleyicinin içindedir; burada bağlama ve "kolon boş" davranışı ölçülür.
 */
const ICERIK = aileIcerigiCoz({ iddia: { tr: 'İddia', en: 'Claim' } })

describe('üst aile içeriği bağlamaları', () => {
  beforeEach(() => sahte.ustAileIcerikYukle.mockReset())

  it('aile sayfası ve seri sayfası aynı yükleyiciyi ve aynı kimliği kullanır; sonuç değişmeden döner', async () => {
    sahte.ustAileIcerikYukle.mockResolvedValue(ICERIK)
    expect(ICERIK).not.toBeNull()
    expect(await AILE_YUKLEYICILERI.icerik('ua-1')).toBe(ICERIK)
    expect(await SERI_YUKLEYICILERI.ustAileIcerik?.('ua-1')).toBe(ICERIK)
    expect(sahte.ustAileIcerikYukle.mock.calls).toEqual([['ua-1'], ['ua-1']])
  })

  it('kolon boşken (null) iki sayfa da null alır: içeriğe bağlı bölümler ve katalog düğmesi bugünkü gibi çizilmez', async () => {
    sahte.ustAileIcerikYukle.mockResolvedValue(null)
    expect(await AILE_YUKLEYICILERI.icerik('ua-1')).toBeNull()
    expect(await SERI_YUKLEYICILERI.ustAileIcerik?.('ua-1')).toBeNull()
  })
})
