import type { Dil } from '@/lib/dil'
import { teknikSayi } from '@/lib/katalog/sayfa/tur-sayfasi'
import type { KatalogAile, KatalogModelOzet } from '@/lib/services/katalog/tipler'
import type { UrunKartBilgisi } from './fan-urun-bilgi'
import type { AnaFanModeli } from './otopark'

/**
 * Ana egzoz fanı listesi (TSR-332; şartname HS3-192…HS3-196): Vortice MPC-ED F400 serisinin modelleri, katalogdan. YALNIZ sunucuda koşar; istemciye seçim için
 * gereken alanlar iner. Yeni sorgu yok (seri listesi, seri modelleri ve model kartı aynı önbellekli yükleyicilerden; etiketleri dil ve kiracı taşır, HS3-197).
 * Debi ve basınç `teknik` alanından, ürün türü sayfasıyla aynı anahtarlardan okunur. Okuma düşerse ya da seri boşsa liste boştur, sayfa çalışır (HS3-196).
 */
export interface AnaFanKarti extends AnaFanModeli {
  ad: string
  href?: string
  foto?: string
}

export interface AnaFanOkuyuculari {
  yayindakiSeriler: () => Promise<readonly KatalogAile[]>
  seriModelleri: (aileIdleri: readonly string[]) => Promise<ReadonlyMap<string, { modeller: readonly KatalogModelOzet[] }>>
  kartlar: (dil: Dil, skular: readonly string[]) => Promise<Readonly<Record<string, UrunKartBilgisi>>>
}

export const ANA_FAN_SERISI = 'vortice-mpc-ed-f400'
const DEBI = ['max_delivery_m3h', 'nominal_delivery_m3h'] as const
const BASINC = ['max_static_pressure_pa', 'nominal_static_pressure_pa', 'max_pressure_pa'] as const
/** İki devirli modelin düşük devir debisi. Bugün hiçbir modelde yok (HS3-243, 31 Aralık canlı sayfa); alan dolunca kural kendiliğinden çalışır. */
const DUSUK_DEBI = ['low_speed_delivery_m3h'] as const

export async function anaFanListesi(dil: Dil, oku: AnaFanOkuyuculari): Promise<AnaFanKarti[]> {
  try {
    const aile = (await oku.yayindakiSeriler()).find((a) => a.kod === ANA_FAN_SERISI)
    if (aile === undefined) return []
    const modeller = (await oku.seriModelleri([aile.id])).get(aile.id)?.modeller ?? []
    const temel = modeller.flatMap((m): AnaFanModeli[] => {
      const debi = teknikSayi(m.teknik, DEBI)
      if (debi === null || debi <= 0) return []
      /* Sürüm SKU ekinde: `-D` iki devirli (Dahlander), `-SC` kısa gövde (HS3-194). */
      return [{ sku: m.sku, debi, basinc: teknikSayi(m.teknik, BASINC), ikiDevir: /-D$/.test(m.sku), kisa: /-SC(-D)?$/.test(m.sku), dusukDebi: teknikSayi(m.teknik, DUSUK_DEBI) }]
    })
    /* Kart bilgisi yalnız seçilebilecek modeller için okunur (düşük devir debisi olmayan iki devirli model hiçbir zaman seçilmez). */
    const kart = await oku.kartlar(dil, temel.filter((m) => !m.ikiDevir || m.dusukDebi !== null).map((m) => m.sku))
    return temel.map((m) => {
      const b = kart[m.sku], s: AnaFanKarti = { ...m, ad: b?.ad ?? m.sku }
      if (b?.href !== undefined) s.href = b.href
      if (b?.gorsel !== undefined) s.foto = b.gorsel
      return s
    })
  } catch {
    return []
  }
}
