/**
 * Giriş, kayıt ve şifre yenileme eylemlerinin SÖZLEŞMESİ (STS-57; plan docs/plans/yeni-site-giris-oturum-plani-2026-12-22.md §4).
 * Yalnız tip ve sabit: çalışma kodu YOKTUR. Ekranlar (`app/[lang]/(vitrin)/auth`) bu sözleşmeye göre çizilir; uçların kendisi
 * (ALTYAPI, ALT-371 aşama 2-3) aynı imzayı uygular. 'use client' dosyalar bu modülü içe alabilir (sunucuya ait hiçbir şey çekmez).
 *
 * Eylemler `useActionState` kalıbıdır: `(onceki, form) => Promise<Durum>`. Başarıda sunucu yönlendirir (`redirect`);
 * dönüş yalnız hata, bekleme ya da "gönderildi/başarı" içindir. Hata KODU döner, metin dönmez: metin ekranda sözlükten
 * seçilir (kural 7) ve hesap varlığını sızdırmaz (giriş hatasında tek ortak ileti).
 *
 * Gizli veri (şifre, belirteç, e-posta) günlüğe, adrese, konsola ve tarayıcı depolamasına yazılmaz; `cok-deneme` iletisi
 * dakika sayısı taşımaz (kilit sunucudadır, sayısı ekrana bilinmez).
 */

/** Form alan adları (`name`): ekran ve eylem aynı sabiti kullanır. */
export const AUTH_ALANLARI = {
  eposta: 'eposta',
  sifre: 'sifre',
  tekrar: 'tekrar',
  ad: 'ad',
  /** Gizli alan: dönüş adresi. Sayfa yalnız aldığı değeri koyar; doğrulama (sabit küme, göreli yol) eylemin işidir. */
  next: 'next',
} as const

export type AuthAlani = (typeof AUTH_ALANLARI)[keyof typeof AUTH_ALANLARI]

/** Sunucu şifre kuralının parçaları (supabase/config.toml: en az 8 + küçük + büyük + rakam + sembol). */
export const SIFRE_KURALLARI = ['uzunluk', 'kucuk', 'buyuk', 'rakam', 'sembol'] as const
export type SifreKurali = (typeof SIFRE_KURALLARI)[number]

/** Şifre alt uzunluğu (karakter). */
export const SIFRE_EN_AZ = 8

/** Başlangıç durumu: henüz gönderilmedi. */
export interface AuthBos {
  readonly durum: 'bos'
}

/** Giriş: ortak hata (`giris`) yok, yanlış, kapalı hesapların hepsini kapsar. */
export type GirisHataKodu = 'bos' | 'eposta' | 'giris' | 'cok-deneme' | 'sunucu'
export type GirisDurumu = AuthBos | { readonly durum: 'hata'; readonly kod: GirisHataKodu }

/** Kayıt: yanıt hesap varlığını söylemez; `gonderildi` her zaman "doğrulama e-postası gönderildi" demektir. */
export type KayitHataKodu = 'ad' | 'eposta' | 'sifre-kural' | 'cok-deneme' | 'sunucu'
export type KayitDurumu =
  | AuthBos
  | { readonly durum: 'gonderildi' }
  | { readonly durum: 'hata'; readonly kod: KayitHataKodu; readonly kurallar?: readonly SifreKurali[] }

/** Şifremi unuttum: hesap olsun olmasın aynı yanıt (`gonderildi`); e-posta yanıtta yankılanmaz. */
export type SifremiUnuttumHataKodu = 'eposta' | 'cok-deneme' | 'sunucu'
export type SifremiUnuttumDurumu =
  | AuthBos
  | { readonly durum: 'gonderildi' }
  | { readonly durum: 'hata'; readonly kod: SifremiUnuttumHataKodu }

/** Şifre yenile: `suresi` = kurtarma oturumu yok ya da süresi dolmuş (ekran "bağlantının süresi dolmuş" hâline geçer). */
export type SifreYenileHataKodu = 'kisa' | 'kural' | 'ayni' | 'suresi' | 'cok-deneme' | 'sunucu'
export type SifreYenileDurumu =
  | AuthBos
  | { readonly durum: 'basari' }
  | { readonly durum: 'hata'; readonly kod: SifreYenileHataKodu; readonly kurallar?: readonly SifreKurali[] }

/** Google ile devam: başarıda sağlayıcıya yönlendirir; dönüş yalnız hata içindir (giriş ve kayıtta aynı düğme). */
export type GoogleDurumu = GirisDurumu

/** `useActionState` eylem imzası. */
export type AuthEylemi<D> = (onceki: D, form: FormData) => Promise<D>

export interface AuthEylemleri {
  readonly giris: AuthEylemi<GirisDurumu>
  readonly kayit: AuthEylemi<KayitDurumu>
  readonly sifremiUnuttum: AuthEylemi<SifremiUnuttumDurumu>
  readonly sifreYenile: AuthEylemi<SifreYenileDurumu>
  readonly google: AuthEylemi<GoogleDurumu>
}
