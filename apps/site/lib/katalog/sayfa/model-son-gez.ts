import type { ModelSayfaVerisi } from './model-sayfasi'
import type { SonGezilenUrun } from './son-gezilen'

/**
 * Model sayfasının "Son baktıklarınız" kaydı (URN-265; okuyan taraf ana sayfa, URN-262). Kayıt sayfa verisinden kurulur: iki dilde ad ve adres
 * (kartı çizmek için katalog okunmaz), marka, seri kodu ve kapağın ilk görseli. Fotoğraf yoksa görsel alanı yoktur (uydurma yok).
 * Saf fonksiyon; yazım `ModelSonGez` ucunda (istemci, yalnız tarayıcıda).
 */
export function modeldenSonGezilen(veri: ModelSayfaVerisi): SonGezilenUrun {
  const kayit: SonGezilenUrun = { sku: veri.sku, adlar: { ...veri.adlar }, adresler: { ...veri.adresler } }
  if (veri.marka !== undefined) kayit.marka = veri.marka.ad
  if (veri.seriSlug !== undefined) kayit.seriSlug = veri.seriSlug
  const gorsel = veri.gorseller[0]
  if (gorsel !== undefined) {
    kayit.gorsel = gorsel
    if (veri.seriGorseli) kayit.seriGorseli = true
  }
  return kayit
}
