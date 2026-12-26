import { unstable_cache } from 'next/cache'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@db/database.types'
import { DILLER } from '@/lib/dil'
import { siteKoku } from '@/lib/rota/site-koku'
import { etiket } from '@/lib/tazeleme/etiket'
import { supabaseOkumaIstemcisi } from '@/lib/supabase/okuma'
import { VITRIN_KIRACI_ID } from '@/lib/tazeleme/kiraci'
import { haritaGirdileri } from './girdiler'
import { yayinKumeleriniOku, type YayinKumeleri } from './kumeler'
import { llmsMetni } from './llms'
import { haritaXml } from './xml'

/**
 * Site haritasının ÜRETİMİ, ÖNBELLEĞİ ve SON İYİ HARİTASI (kart ALT-385).
 *
 *  - DERLEMEDE ÜRETİLMEZ: rota `dynamic = 'force-dynamic'` (route.ts); canlı veritabanını okuyan derleme yükü artmaz (URN-248 dersi). İlk istekte üretilir.
 *  - ÖNBELLEK: `unstable_cache`, anahtarda kiracı ve sitenin adres kökü (kural 12), 6 saat (eski sitenin `sitemap.ts`i ile aynı), tek etiket
 *    (`vh-site-haritasi`, elle `revalidateTag` ile düşürülebilir). Hata önbelleğe YAZILMAZ (`unstable_cache` fırlatanı yazmaz).
 *  - YARIM HARİTA SAKLANMAZ: kategori, seri, model ya da rehber yazısı kümesi boşsa üretim FIRLATIR (boş katalog bu sitede bir okuma kaybıdır, gerçek durum değil);
 *    fırlayan sonuç ne önbelleğe ne son iyi haritaya yazılır.
 *  - SON İYİ HARİTA: üretim başarılıysa süreç belleğinde tutulur; sonraki üretim düşerse (veritabanı, ağ) o sunulur. Hiç iyi harita yoksa hata
 *    YÜKSELİR (route 503 verir; arama motoru eski haritasını korur, "boş 200" ise haritayı silmiş sayardı). Süreç yeniden başlayınca bellek boşalır;
 *    bu kasıtlıdır (kalıcı depo yok, ek bağımlılık yok).
 */
const HARITA_ETIKETI = 'vh-site-haritasi'
const HARITA_YENILEME_SN = 21600

let sonIyi: { kok: string; xml: string } | null = null

/** Testler için: bellekteki son iyi haritayı boşaltır. */
export function sonIyiHaritayiSifirla(): void {
  sonIyi = null
}

/** Yarım ya da boş okuma haritaya dönüşmez (yukarıdaki üçüncü madde). */
function kumelerTamMi(k: YayinKumeleri): boolean {
  return k.kategori.tr.length > 0 && k.aile.tr.length > 0 && k.urun.tr.length > 0 && k.yazi.length > 0
}

/** Okuma + kesişim + XML; yarım okumada fırlatır. Önbellek ve son iyi harita DIŞARIDA (`haritaXmlYukle`). */
export async function haritaXmlUret(supabase: SupabaseClient<Database>, kok: string): Promise<string> {
  const kumeler = await yayinKumeleriniOku(supabase)
  if (!kumelerTamMi(kumeler)) throw new Error('site haritası: katalog okuması boş ya da yarım (kategori, seri, model ve rehber yazısı kümeleri dolu olmalı); harita saklanmadı')
  return haritaXml(haritaGirdileri(kumeler, kok))
}

/** `/llms.txt` metni (kart ALT-466): harita ile AYNI kümelerden ve aynı yarım-okuma kuralıyla; yarım okumada fırlatır. */
export async function llmsMetniUret(supabase: SupabaseClient<Database>, kok: string): Promise<string> {
  const kumeler = await yayinKumeleriniOku(supabase)
  if (!kumelerTamMi(kumeler)) throw new Error('llms.txt: katalog okuması boş ya da yarım; metin saklanmadı')
  return llmsMetni(kumeler, kok, haritaGirdileri(kumeler, kok))
}

let sonIyiLlms: { kok: string; metin: string } | null = null

/** Testler için: bellekteki son iyi `llms.txt`yi boşaltır. */
export function sonIyiLlmsiSifirla(): void {
  sonIyiLlms = null
}

/** Önbellekten ya da taze üretimden `llms.txt`; haritayla aynı etiketler (webhook tazelemesi) ve 6 saat; üretim düşerse bu süreçteki son iyi metin. */
export async function llmsMetniYukle(): Promise<string> {
  const kok = siteKoku()
  try {
    const metin = await unstable_cache(() => llmsMetniUret(supabaseOkumaIstemcisi(), kok), ['vh-llms-txt', VITRIN_KIRACI_ID, encodeURIComponent(kok)], {
      tags: [HARITA_ETIKETI, ...DILLER.map((dil) => etiket.sitemap(VITRIN_KIRACI_ID, dil))],
      revalidate: HARITA_YENILEME_SN,
    })()
    sonIyiLlms = { kok, metin }
    return metin
  } catch (hata) {
    if (sonIyiLlms !== null && sonIyiLlms.kok === kok) return sonIyiLlms.metin
    throw hata
  }
}

/**
 * Yayına hazır harita XML'i. Önbellekten ya da taze üretimden gelir; üretim düşerse ve bu süreçte aynı kök için iyi bir harita görülmüşse o döner.
 * Hiçbiri yoksa üretimin hatası yükselir.
 */
export async function haritaXmlYukle(): Promise<string> {
  const kok = siteKoku()
  try {
    const xml = await unstable_cache(() => haritaXmlUret(supabaseOkumaIstemcisi(), kok), ['vh-site-haritasi', VITRIN_KIRACI_ID, encodeURIComponent(kok)], {
      // Tazeleme ucu (webhook) sayfa ekleme/silme, yayın durumu ve adres değişiminde kiracı+dil `sitemap` etiketini çeker (`lib/tazeleme/esleme.ts`); harita bu etiketleri taşımazsa
      // `revalidateTag` sessiz no-op olur ve yeni/geri alınan ürün en çok 6 saat haritada görünmezdi (SEO-68). Elle düşürme etiketi (`vh-site-haritasi`) kalır.
      tags: [HARITA_ETIKETI, ...DILLER.map((dil) => etiket.sitemap(VITRIN_KIRACI_ID, dil))],
      revalidate: HARITA_YENILEME_SN,
    })()
    sonIyi = { kok, xml }
    return xml
  } catch (hata) {
    if (sonIyi !== null && sonIyi.kok === kok) return sonIyi.xml
    throw hata
  }
}
