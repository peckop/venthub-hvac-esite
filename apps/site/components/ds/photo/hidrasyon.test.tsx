import { act, cleanup } from '@testing-library/react'
import { hydrateRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MedyaImg } from './MedyaImg'
import { PhotoStage } from './PhotoStage'

/**
 * Hidrasyondan ÖNCE biten görsel (canlı ölçüm, URN-212): sunucunun yazdığı `<img>` React bağlanmadan yüklenirse `load`/`error`
 * olayı kaçar; sahne opaklık 0'da kalırdı. Burada sunucu çıktısı kurulur, görsel "tamamlanmış" gösterilir, sonra hidrasyon yapılır.
 */
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  document.body.innerHTML = ''
})

function tamamlanmis(dogalEn: number) {
  vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(true)
  vi.spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get').mockReturnValue(dogalEn)
}

async function hidrat(oge: React.ReactElement) {
  const kap = document.createElement('div')
  kap.innerHTML = renderToString(oge)
  document.body.appendChild(kap)
  await act(async () => {
    hydrateRoot(kap, oge)
  })
  return kap
}

describe('hidrasyondan önce yüklenen görsel', () => {
  it('PhotoStage: tamamlanmış görsel görünür (opaklık 0 kalmaz)', async () => {
    tamamlanmis(400)
    const kap = await hidrat(<PhotoStage src="https://ornek.test/once.png" alt="Ürün" />)
    expect(kap.querySelector('img')?.style.opacity).toBe('1')
  })

  it('MedyaImg: onYuklendi ve onLoad bir kez çağrılır', async () => {
    tamamlanmis(400)
    const onYuklendi = vi.fn()
    const onLoad = vi.fn()
    await hidrat(<MedyaImg src="https://ornek.test/iki.png" alt="Ürün" onYuklendi={onYuklendi} onLoad={onLoad} />)
    expect(onYuklendi).toHaveBeenCalledTimes(1)
    expect(onLoad).toHaveBeenCalledTimes(1)
  })

  it('hidrasyondan önce hata alan görsel (naturalWidth 0): kaynak yeniden verilir, gerçek hata olayı düz yüklemeye döndürür', async () => {
    tamamlanmis(0)
    const yazilan: string[] = []
    vi.spyOn(HTMLImageElement.prototype, 'src', 'set').mockImplementation(function (this: HTMLImageElement, v: string) {
      yazilan.push(v)
      if (this.getAttribute('crossorigin') !== null) queueMicrotask(() => this.dispatchEvent(new Event('error')))
    })
    const onYuklendi = vi.fn()
    const kap = await hidrat(<MedyaImg src="https://ornek.test/bozuk.png" alt="Ürün" onYuklendi={onYuklendi} />)
    expect(yazilan).toContain('https://ornek.test/bozuk.png')
    expect(kap.querySelector('img')?.getAttribute('crossorigin')).toBeNull()
    expect(onYuklendi).not.toHaveBeenCalled()
  })

  it('henüz yüklenmemiş görselde (complete false) hiçbir olay üretilmez', async () => {
    vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(false)
    const onYuklendi = vi.fn()
    const kap = await hidrat(<PhotoStage src="https://ornek.test/bekleyen.png" alt="Ürün" />)
    expect(kap.querySelector('img')?.style.opacity).toBe('0')
    expect(onYuklendi).not.toHaveBeenCalled()
  })
})
