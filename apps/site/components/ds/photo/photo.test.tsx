import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { axe } from 'vitest-axe'
import { ImageViewer } from './ImageViewer'
import { MedyaImg } from './MedyaImg'
import { PhotoDots, usePhotoCycle } from './PhotoDots'
import { PhotoStage } from './PhotoStage'

/**
 * Foto grubu duman testi (TSR-105, Dalga 2 bağımlıları): her bileşen örnek proplarla hatasız çizilir, axe 0 ihlal.
 * jsdom görsel yüklemez; zemin okuma (canvas) ve dokunma hareketleri burada ölçülmez.
 */
afterEach(cleanup)

const METIN = {
  'ds.fotograflar': 'Fotoğraflar',
  'ds.n-fotograf': '{n}. fotoğraf',
  't.kapat': 'Kapat',
  't.onceki-fotograf': 'Önceki fotoğraf',
  't.sonraki-fotograf': 'Sonraki fotoğraf',
  'ds.tam-ekran-ac': 'Tam ekran görüntü',
}
const SRC = 'https://ornek.test/urun.png'

describe('MedyaImg', () => {
  it('src varsa tek img çizer, yoksa hiçbir şey çizmez', async () => {
    const { container, rerender } = render(<MedyaImg src={SRC} alt="Ürün" />)
    expect(screen.getByRole('img', { name: 'Ürün' }).getAttribute('crossorigin')).toBe('anonymous')
    expect((await axe(container)).violations).toEqual([])
    rerender(<MedyaImg src={null} alt="Ürün" />)
    expect(container.querySelector('img')).toBeNull()
  })
})

describe('PhotoStage', () => {
  it('fotoğraflı sahne çizilir ve erişilebilir', async () => {
    const { container } = render(<PhotoStage src={SRC} alt="Ürün fotoğrafı" boy="kapak" />)
    expect(screen.getByRole('img', { name: 'Ürün fotoğrafı' })).toBeTruthy()
    expect((await axe(container)).violations).toEqual([])
  })

  it('fotoğraf yoksa null; bos=true ise aynı boyda boş sahne', () => {
    const a = render(<PhotoStage src={null} />)
    expect(a.container.firstChild).toBeNull()
    a.unmount()
    const b = render(<PhotoStage src={null} bos />)
    expect(b.container.firstChild).not.toBeNull()
    expect(b.container.querySelector('img')).toBeNull()
  })
})

describe('PhotoDots', () => {
  it('iki ve daha çok fotoğrafta nokta düğmeleri çizilir, tek fotoğrafta null', async () => {
    const { container, rerender } = render(<PhotoDots adet={3} secili={1} metin={METIN} />)
    expect(screen.getAllByRole('button')).toHaveLength(3)
    expect(screen.getByRole('button', { name: '2. fotoğraf' }).getAttribute('aria-pressed')).toBe('true')
    expect((await axe(container)).violations).toEqual([])
    rerender(<PhotoDots adet={1} metin={METIN} />)
    expect(container.firstChild).toBeNull()
  })

  it('usePhotoCycle dışa aktarımı bir kancadır', () => {
    expect(typeof usePhotoCycle).toBe('function')
  })
})

describe('ImageViewer', () => {
  it('kapalıyken null, açıkken iletişim kutusu ve sayaç çizer', async () => {
    const gorseller = [{ src: SRC, alt: 'Birinci' }, { src: SRC + '?2', alt: 'İkinci' }]
    const kapali = render(<ImageViewer acik={false} gorseller={gorseller} metin={METIN} />)
    expect(kapali.container.firstChild).toBeNull()
    kapali.unmount()
    const { container } = render(<ImageViewer acik gorseller={gorseller} metin={METIN} />)
    expect(screen.getByRole('dialog')).toBeTruthy()
    expect(screen.getByText('1 / 2')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Kapat' })).toBeTruthy()
    expect((await axe(container)).violations).toEqual([])
  })
})

describe('PhotoStage yükleme kipi (ALT-454)', () => {
  it('varsayılan kart görseli eager, tembel kart görseli lazy yüklenir', () => {
    const { container, rerender } = render(<PhotoStage src="https://medya.venthub.com.tr/a.webp" alt="a" boy="kart" />)
    expect(container.querySelector('img')?.getAttribute('loading')).toBe('eager')
    rerender(<PhotoStage src="https://medya.venthub.com.tr/a.webp" alt="a" boy="kart" tembel />)
    expect(container.querySelector('img')?.getAttribute('loading')).toBe('lazy')
  })
})
