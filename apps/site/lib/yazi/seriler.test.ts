// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { KatalogAile, KatalogRehberAile } from '../services/katalog/tipler'
import { yaziSerileri } from './seriler'

const seri = (id: string, ozellik: Partial<KatalogAile>): KatalogAile => ({ id, ad_tr: `Ad ${id}`, ad_en: null, kisa_ad_tr: null, kisa_ad_en: null, slug_tr: null, slug_en: null, ...ozellik } as KatalogAile)
const bag = (yazi_id: string, aile_id: string, sira: number): KatalogRehberAile => ({ id: `${yazi_id}-${aile_id}`, yazi_id, aile_id, sira })

// Rota tablosunda gerçekten kayıtlı iki seri adresi (TR slug): lib/rota/tohum/adres.json `aile`.
const LINEO = seri('s-lineo', { ad_tr: 'Vortice Lineo Kanal Fanları', kisa_ad_tr: 'Lineo', slug_tr: 'vortice-lineo-kanal-fanlari' })
const QUIET = seri('s-quiet', { ad_tr: 'Vortice Lineo Quiet', slug_tr: 'vortice-lineo-quiet-sessiz-kanal-fanlari' })
const YOK = seri('s-yok', { ad_tr: 'Tabloda olmayan', slug_tr: 'tabloda-olmayan-seri' })

describe('yaziSerileri', () => {
  it('yazının serilerini bağ sırasıyla verir: kısa ad (yoksa ad) ve rota tablosundan adres', () => {
    const s = yaziSerileri('y1', [bag('y1', 's-quiet', 1), bag('y1', 's-lineo', 0), bag('y2', 's-yok', 0)], [LINEO, QUIET, YOK], 'tr')
    expect(s).toEqual([
      { ad: 'Lineo', href: '/tr/urunler/vortice-lineo-kanal-fanlari' },
      { ad: 'Vortice Lineo Quiet', href: '/tr/urunler/vortice-lineo-quiet-sessiz-kanal-fanlari' },
    ])
  })

  it('ALT-460: kısa ad kolonları boşsa liste satırının kisa_ad_kayit yedeği (seri_kaydi.kisaAd) okunur; kolon kısa adı yedekten önce gelir', () => {
    const yedekli = seri('s-quiet', { ad_tr: 'Vortice Lineo Quiet', slug_tr: 'vortice-lineo-quiet-sessiz-kanal-fanlari', kisa_ad_kayit: { tr: ' Quiet ', en: 'Quiet EN' } })
    expect(yaziSerileri('y1', [bag('y1', 's-quiet', 0)], [yedekli], 'tr')[0]?.ad).toBe('Quiet')
    const kolonlu = seri('s-quiet', { ad_tr: 'Vortice Lineo Quiet', kisa_ad_tr: 'Kolon', slug_tr: 'vortice-lineo-quiet-sessiz-kanal-fanlari', kisa_ad_kayit: { tr: 'Yedek', en: 'Yedek' } })
    expect(yaziSerileri('y1', [bag('y1', 's-quiet', 0)], [kolonlu], 'tr')[0]?.ad).toBe('Kolon')
  })

  it('adresi çözülemeyen seri (kırık bağlantı) ve okunamayan seri verilmez; bağı olmayan yazı için boş', () => {
    expect(yaziSerileri('y1', [bag('y1', 's-yok', 0), bag('y1', 's-baska', 1)], [YOK, LINEO], 'tr')).toEqual([])
    expect(yaziSerileri('yok', [], [LINEO], 'tr')).toEqual([])
  })

  it('aynı seri iki kez bağlıysa bir kez', () => {
    expect(yaziSerileri('y1', [bag('y1', 's-lineo', 0), bag('y1', 's-lineo', 1)], [LINEO], 'tr')).toHaveLength(1)
  })
})
