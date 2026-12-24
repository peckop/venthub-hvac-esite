import type { Dil } from '@/lib/dil'
import type { SutunKodu } from './kart-ozellikleri'
import type { ModelSayfaVerisi } from './model-sayfasi'
import type { SonGezilenUrun } from './son-gezilen'

/** Kart özellik satırları: Debi, Basınç, Ses (hava ürünlerinin kategori sütunları); ses yoksa Güç üçüncü satır olur. En çok üç satır. */
const KART_SIRASI: readonly SutunKodu[] = ['debi', 'basinc', 'ses', 'guc']

/**
 * Model sayfasının "Son baktıklarınız" kaydı (URN-265; okuyan taraf ana sayfa, URN-262). Kayıt sayfa verisinden kurulur: iki dilde ad ve adres
 * (kartı çizmek için katalog okunmaz), marka, seri kodu ve kapağın ilk görseli. Fotoğraf yoksa görsel alanı yoktur (uydurma yok).
 * Saf fonksiyon; yazım `ModelSonGez` ucunda (istemci, yalnız tarayıcıda).
 */
export function modeldenSonGezilen(veri: ModelSayfaVerisi, dil: Dil = 'tr'): SonGezilenUrun {
  const kayit: SonGezilenUrun = { sku: veri.sku, adlar: { ...veri.adlar }, adresler: { ...veri.adresler } }
  if (veri.marka !== undefined) kayit.marka = veri.marka.ad
  if (veri.seriSlug !== undefined) kayit.seriSlug = veri.seriSlug
  // Prototip kartı seri adı satırını ve kategori sütunlarını (Debi, Basınç, Ses) yazar; sayfanın dilindeki metinler bu dilin anahtarına gider (son-gezilen.ts).
  if (veri.seriAdi !== undefined) kayit.seri = { [dil]: veri.seriAdi }
  const satirlar = KART_SIRASI.flatMap((kod) => {
    const d = veri.kapakDegerleri.find((x) => x.kod === kod)
    return d === undefined ? [] : [d.birim === undefined ? { k: kod, v: d.v } : { k: kod, v: d.v, birim: d.birim }]
  }).slice(0, 3)
  if (satirlar.length > 0) kayit.degerler = { [dil]: satirlar }
  const gorsel = veri.gorseller[0]
  if (gorsel !== undefined) {
    kayit.gorsel = gorsel
    if (veri.seriGorseli) kayit.seriGorseli = true
  }
  return kayit
}
