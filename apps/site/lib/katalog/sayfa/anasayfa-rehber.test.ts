// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { KatalogAile, KatalogModelGorsel, KatalogModelOzet, KatalogRehber, KatalogRehberAile } from '@/lib/services/katalog/tipler'
import { rehberVerisi } from './anasayfa-rehber'
import type { AnaSayfaYukleyicileri } from './anasayfa-yukle'

/** URN-212 D4: ana sayfa Bilgi Merkezi verisi. Sahte olan yalnız yükleyiciler; seçim, dil ve fotoğraf kuralları gerçektir. */
const yazi = (kod: string, o: Partial<KatalogRehber> = {}): KatalogRehber =>
  ({
    id: `id-${kod}`, kod, slug_tr: kod, slug_en: null, baslik_tr: `Başlık ${kod}`, baslik_en: null, kart_ozeti_tr: `Özet ${kod}`,
    kart_ozeti_en: null, raf: 'verimlilik', ...o,
  }) as KatalogRehber
const ISI = 'isi-geri-kazanim-cihazi-nedir'
const SESSIZ = 'sessiz-fan-secimi'
const RADYAL = 'radyal-aksiyel-fan-secimi'

const seri = (id: string, kapak: string | null = null): KatalogAile => ({ id, kapak_gorsel_yol: kapak }) as KatalogAile
const bag = (kod: string, aileId: string, sira: number): KatalogRehberAile => ({ id: `${kod}-${aileId}`, yazi_id: `id-${kod}`, aile_id: aileId, sira })

function yukleyiciler(o: Partial<AnaSayfaYukleyicileri> = {}): AnaSayfaYukleyicileri {
  return {
    rehberListesi: async () => [yazi(RADYAL), yazi('baska'), yazi(ISI), yazi(SESSIZ)],
    rehberAileBaglari: async () => [],
    yayindakiSeriler: async () => [],
    seriGorselYollari: async () => [],
    aileModelleri: async (id: string) => [{ id: `${id}-m1` }] as KatalogModelOzet[],
    modelGorselleri: async (id: string) => [{ yol: `https://medya.venthub.com.tr/${id}.webp` }] as KatalogModelGorsel[],
    ...o,
  } as AnaSayfaYukleyicileri
}

describe('rehberVerisi', () => {
  it('yalnız öne çıkan üç yazı, sabit sırayla; konu kodu taşınır', async () => {
    const kartlar = await rehberVerisi('tr', yukleyiciler(), new Set())
    expect(kartlar.map((k) => k.id)).toEqual([ISI, SESSIZ, RADYAL])
    expect(kartlar[0]).toMatchObject({ ad: `Başlık ${ISI}`, ozet: `Özet ${ISI}`, raf: 'verimlilik' })
    expect(kartlar[0]).not.toHaveProperty('gorsel')
  })

  it('yayında olmayan yazı atlanır; hiç yazı yoksa boş liste', async () => {
    expect((await rehberVerisi('tr', yukleyiciler({ rehberListesi: async () => [yazi(SESSIZ)] }), new Set())).map((k) => k.id)).toEqual([SESSIZ])
    expect(await rehberVerisi('tr', yukleyiciler({ rehberListesi: async () => [] }), new Set())).toEqual([])
  })

  it('İngilizce başlığı ya da özeti eksik yazı İngilizce sayfada çizilmez (ödünç metin yok)', async () => {
    const y = yukleyiciler({
      rehberListesi: async () => [yazi(ISI), yazi(SESSIZ, { baslik_en: 'Quiet', kart_ozeti_en: null }), yazi(RADYAL, { baslik_en: 'Axial', kart_ozeti_en: 'Which' })],
    })
    expect((await rehberVerisi('en', y, new Set())).map((k) => k.ad)).toEqual(['Axial'])
  })

  it('fotoğraf yazının kendi serisinden: kapak, yoksa fotoğraflı modelin fotoğrafı; aynı fotoğraf iki kartta kullanılmaz', async () => {
    const y = yukleyiciler({
      yayindakiSeriler: async () => [seri('a', 'https://medya.venthub.com.tr/ortak.webp'), seri('b')],
      rehberAileBaglari: async () => [bag(ISI, 'a', 10), bag(SESSIZ, 'b', 20), bag(SESSIZ, 'a', 10), bag(RADYAL, 'yok', 10)],
    })
    const [isi, sessiz, radyal] = await rehberVerisi('tr', y, new Set(['b-m1']))
    expect(isi?.gorsel).toBe('https://medya.venthub.com.tr/ortak.webp')
    expect(sessiz?.gorsel).toBe('https://medya.venthub.com.tr/b-m1.webp')
    expect(radyal).not.toHaveProperty('gorsel')
  })

  it('kart bağlantısız çizilmez (URN-262 AN-67/74): rota tablosundaki sayfa; o dilde slug yoksa öbür dilin adresi', async () => {
    const tr = await rehberVerisi('tr', yukleyiciler(), new Set())
    expect(tr.map((k) => k.href)).toEqual(['/tr/bilgi-merkezi/isi-geri-kazanim-cihazi-nedir-nasil-secilir', '/tr/bilgi-merkezi/sessiz-fan-nasil-secilir', '/tr/bilgi-merkezi/radyal-fan-mi-aksiyel-fan-mi'])
    const en = await rehberVerisi(
      'en',
      yukleyiciler({ rehberListesi: async () => [yazi(SESSIZ, { baslik_en: 'Quiet fans', kart_ozeti_en: 'Which' })] }),
      new Set(),
    )
    expect(en.map((k) => k.href)).toEqual(['/tr/bilgi-merkezi/sessiz-fan-nasil-secilir'])
  })

  it('okuma hatası yutulmaz', async () => {
    const y = yukleyiciler({ rehberListesi: async () => Promise.reject(new Error('rehber koptu')) })
    await expect(rehberVerisi('tr', y, new Set())).rejects.toThrow('rehber koptu')
  })
})
