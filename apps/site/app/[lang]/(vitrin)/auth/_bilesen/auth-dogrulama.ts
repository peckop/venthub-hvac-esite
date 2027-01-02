import { SIFRE_EN_AZ } from '@/lib/yetki/auth-sozlesmesi'

/**
 * Giriş ekranlarının İSTEMCİ doğrulaması (STS-64, OPS kararı 23 Aralık): boş ya da geçersiz form sunucuya gitmez, ekran kendi metniyle
 * uyarır (prototip Giris.dc.html `gr.h-bos` / `gr.h-eposta`, Hesap.dc.html `hs.h-kayit`). Saf işlevlerdir: kancasız, sözlüksüz, 'use client'
 * dosyalar içe alabilir. Kuralın yetkili kopyası sunucudadır (eylem aynı alanları yeniden doğrular); bu yalnız gereksiz gidiş-dönüşü ve
 * "şu an açılamıyor" iletisini önler. Hata KODU döner, metin ekranda sözlükten seçilir (kural 7).
 *
 * Kod adları sunucu sözleşmesindekilerle (`lib/yetki/auth-sozlesmesi.ts`) çakışmaz: kayıtta `kayit` ve `onay` yalnız istemcidedir.
 */

/** E-posta biçimi: prototip `epOk` ile aynı (boşluk ve @ yok, alan adında nokta, son parça en az 2 karakter). */
const EPOSTA_BICIMI = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

/** RFC 5321 üst sınırı: düzenli ifade çok uzun girdide (sunucuda yeniden kullanılırsa) işlemciyi uzun süre meşgul etmesin. */
export const EPOSTA_EN_UZUN = 254

export function epostaGecerliMi(deger: string): boolean {
  const kirpilmis = deger.trim()
  return kirpilmis.length <= EPOSTA_EN_UZUN && EPOSTA_BICIMI.test(kirpilmis)
}

/** Giriş: e-posta ya da şifre boş → `bos`; ikisi dolu ama e-posta biçimi bozuk → `eposta` (GS-14). */
export type GirisIstemciHatasi = 'bos' | 'eposta'

export function girisKontrol(eposta: string, sifre: string): GirisIstemciHatasi | null {
  if (eposta.trim() === '' || sifre === '') return 'bos'
  return epostaGecerliMi(eposta) ? null : 'eposta'
}

/**
 * Kayıt: ad boş, e-posta geçersiz ya da şifre 8 karakterden kısaysa tek ileti (`kayit`, hs.h-kayit, GS-46); KVKK onayı işaretsizse `onay`.
 * Şifrenin büyük/küçük harf, rakam ve sembol kuralı sunucudadır (sunucu kuralı sıkıdır); istemci yalnız uzunluğa bakar.
 */
export type KayitIstemciHatasi = 'kayit' | 'onay'

export interface KayitAlanlari {
  readonly ad: string
  readonly eposta: string
  readonly sifre: string
  readonly onay: boolean
}

/** Hangi alanların geçersiz işaretleneceği (aria-invalid) ve genel sonuç; sonuç `null` ise gönderim serbesttir. */
export function kayitKontrol(a: KayitAlanlari): {
  hata: KayitIstemciHatasi | null
  adGecersiz: boolean
  epostaGecersiz: boolean
  sifreGecersiz: boolean
} {
  const adGecersiz = a.ad.trim() === ''
  const epostaGecersiz = !epostaGecerliMi(a.eposta)
  const sifreGecersiz = a.sifre.length < SIFRE_EN_AZ
  const alanHatasi = adGecersiz || epostaGecersiz || sifreGecersiz
  return { hata: alanHatasi ? 'kayit' : a.onay ? null : 'onay', adGecersiz, epostaGecersiz, sifreGecersiz }
}

/** Şifremi unuttum: e-posta boş ya da geçersizse `eposta` ("E-posta adresi geçerli değil."). */
export function unuttumKontrol(eposta: string): 'eposta' | null {
  return epostaGecerliMi(eposta) ? null : 'eposta'
}
