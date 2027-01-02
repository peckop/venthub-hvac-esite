// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { hamTohum } from '@/lib/rota/ham-tohum'
import { grupBaglantilari } from './grup-baglanti-tohum'

/**
 * Grup bağlantıları rota tohumundan (GR-52/53). Beklenen değer ham dosyadan, yükleyiciden bağımsız okunur: tohumda `baglanti` taşıyan
 * her kategori için sonuç dosyadakiyle aynı, taşımayanlar için boştur; bugün yalnız konut grubunun iki bağlantısı vardır.
 */
describe('grupBaglantilari', () => {
  const ham = hamTohum().kategori as Record<string, { baglanti?: string[] }>
  it('konut grubunun iki bağlantısı (tek oda ısı geri kazanım, nem alma), tohum sırasıyla', () => {
    expect(grupBaglantilari('konut')).toEqual(['single-room-hrv', 'dehumidifiers'])
  })
  it('tohumdaki her kategori için dosyadakiyle aynı; bağlantısı olmayan ya da bilinmeyen kod boş', () => {
    for (const [kod, k] of Object.entries(ham)) expect(grupBaglantilari(kod), kod).toEqual(k.baglanti ?? [])
    expect(grupBaglantilari('ticari-fan')).toEqual([])
    expect(grupBaglantilari('yok-boyle-bir-kod')).toEqual([])
  })
  it('bağlantısı olan grup sayısı bugün 1 (başka grup eklenirse bu test bilerek güncellenir)', () => {
    expect(Object.values(ham).filter((k) => (k.baglanti ?? []).length > 0)).toHaveLength(1)
  })
})
