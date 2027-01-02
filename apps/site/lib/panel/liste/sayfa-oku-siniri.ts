import { type CagiranAnahtari, pahaliEylemSiniri, type PahaliEylemSiniri } from './pahali-eylem-siniri'

/**
 * Panel liste SAYFALARININ (Görseller, Ürün ilişkileri) tam tarama okumasına kullanıcı anahtarlı oran sınırı (URN-438). Sınıf `sayfa-oku`: KİLİTSİZ (sayfa gezintisi paralel GET atar),
 * yalnız pencere sayacı. Saf ve DI'lı: kimlik okuyucu ve sınır enjekte edilir; ağ ve çerez yok.
 *
 * Sonuç üç durumdan biridir:
 *  - `tamam`: okuma kabul edildi, `deger` işin sonucudur (kiracı kimliği sınırın doğruladığı belirteçten gelir);
 *  - `cok-istek`: sınır doldu, iş HİÇ çağrılmadı (okuma yok);
 *  - `kimlik-yok`: kimlik çözülemedi, iş çağrılmadı ve sınır uygulanmadı; çağıran MEVCUT yetkisiz yoluna düşer (kiracısız okuma zaten sorgu atmaz).
 * İş fırlatırsa hata yukarı çıkar (kilit yok, bırakılacak bir şey yok).
 */
export type SayfaOkumaSonucu<T> = { readonly durum: 'tamam'; readonly deger: T } | { readonly durum: 'cok-istek' } | { readonly durum: 'kimlik-yok' }

export type SayfaOkumaSiniri = <T>(is: (kiraciId: string) => Promise<T>) => Promise<SayfaOkumaSonucu<T>>

export function sayfaOkumaSiniri(kimlikOku: () => Promise<CagiranAnahtari>, siniri: PahaliEylemSiniri = pahaliEylemSiniri): SayfaOkumaSiniri {
  return async <T>(is: (kiraciId: string) => Promise<T>): Promise<SayfaOkumaSonucu<T>> => {
    const sonuc = await siniri.calistir(await kimlikOku(), 'sayfa-oku', (k) => is(k.kiraciId))
    // `sayfa-oku` kilitsizdir ve süre sınırı yoktur (URN-439): `zaman-asimi` bu sınıfta üretilmez. Tip gereği muhafazakâr eşlenir (okuma yapılmadı sayılır).
    return sonuc.durum === 'zaman-asimi' ? { durum: 'cok-istek' } : sonuc
  }
}
