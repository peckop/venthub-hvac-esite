// Stil dosyaları sunucu girişinden alınır (hesapla.tsx ile aynı gerekçe).
import './hesapla-arac.css'
import './hesapla-sahne.css'
import './hesapla-otopark.css'
import { sozluk } from '@/i18n'
import type { Dil } from '@/lib/dil'
import { urunKartBilgileri } from '@/lib/hesaplayici/fan-urun-bilgi'
import { anaFanListesi, type AnaFanKarti } from '@/lib/hesaplayici/otopark-ana-fan'
import { HESAP_VERISI } from '@/lib/hesaplayici/veri'
import type { HesapVeri } from '@/lib/hesaplayici/hesap'
import { katalogHazirMi } from '@/lib/katalog/sayfa/hazirlik'
import { HESAPLA_YUKLEYICILERI } from '@/lib/katalog/sayfa/hesapla-yukleyiciler'
import { KATALOG_HAZIRLIGI } from '@/lib/katalog/sayfa/yukleyiciler'
import { rotaAdresi } from '@/lib/rota'
import { seriModelleriTopluYukle, yayindakiSerilerYukle } from '@/lib/services/katalog/yukleyici'
import { haMetinSuz, seritMetni, type HesaplaUrun } from './hesapla-ortak'
import { OtoparkGovdesi } from './hesapla-otopark-govdesi'

/**
 * Otopark kat planı sayfası (TSR-332; şartname HS3-101…HS3-104, HS3-190…HS3-197): `/tr/hesapla/otopark` ↔ `/en/calculate/car-park`. SUNUCU bileşeni; statik/ISR (çerez, başlık ve
 * `searchParams` okunmaz). Jet fan sayıları `HESAP_VERISI`nden, ad/fotoğraf/adres ve ana egzoz listesi önbellekli katalog yükleyicilerinden gelir (yeni sorgu yok).
 * Derleme anında katalog okunamıyorsa sayfa katalogsuz üretilir: SKU ad yerine yazılır, ana egzoz "teklifte belirlenir" der (HS3-196).
 */
const JET = HESAP_VERISI.jet
/** Plan tek yöne üfler: ters yönlü modeller bu araçta yoktur (HS3-131). */
const TEK_YONLU = (JET?.model ?? []).filter((m) => m.ters !== true)

/** Yayında olmayan SKU önerilmez (HS3-191). Ürün bilgisi hiç okunamadıysa (derleme) süzülmez; yoksa boş liste "uygun fan yok" derdi. */
export function otoparkVerisi(urunler: Readonly<Record<string, HesaplaUrun>>): HesapVeri {
  if (JET === undefined) return {}
  const model = Object.keys(urunler).length === 0 ? TEK_YONLU : TEK_YONLU.filter((m) => urunler[m.sku] !== undefined)
  return { jet: { ...JET, model } }
}

export async function hesaplaOtoparkGovdesi(dil: Dil) {
  const s: Readonly<Record<string, string>> = sozluk(dil)
  const hazir = process.env.NEXT_PHASE !== 'phase-production-build' || (await katalogHazirMi(KATALOG_HAZIRLIGI))
  const kartlar = (d: Dil, skular: readonly string[]) => urunKartBilgileri(d, skular, HESAPLA_YUKLEYICILERI)
  const [tam, anaFanlar] = hazir
    ? await Promise.all([
        kartlar(dil, TEK_YONLU.map((m) => m.sku)),
        anaFanListesi(dil, { yayindakiSeriler: () => yayindakiSerilerYukle(), seriModelleri: (ids) => seriModelleriTopluYukle(ids), kartlar }),
      ])
    : [{}, [] as AnaFanKarti[]]
  const urunler: Record<string, HesaplaUrun> = {}
  for (const [sku, b] of Object.entries(tam)) urunler[sku] = { ad: b.ad, ...(b.gorsel === undefined ? {} : { foto: b.gorsel }), ...(b.href === undefined ? {} : { href: b.href }) }
  const anasayfa = `/${dil}`
  const adres = (kimlik: string): string => rotaAdresi('sabit', kimlik, dil) ?? anasayfa
  return (
    <OtoparkGovdesi
      dil={dil === 'en' ? 'EN' : 'TR'}
      metin={haMetinSuz(s, dil)}
      serit={seritMetni(s)}
      anasayfaHref={anasayfa}
      girisHref={adres('hesapla')}
      jetHref={adres('hesapla-jet')}
      listeHref={adres('teklif-listesi')}
      teklifHref={adres('teklif-iste')}
      veri={otoparkVerisi(urunler)}
      urunler={urunler}
      anaFanlar={anaFanlar}
    />
  )
}
