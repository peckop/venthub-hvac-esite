import { gunluk } from '@/lib/tazeleme/gunluk'

import {
  SIFRE_EN_AZ,
  type GirisDurumu,
  type GoogleDurumu,
  type KayitDurumu,
  type SifremiUnuttumDurumu,
  type SifreKurali,
  type SifreYenileDurumu,
} from './auth-sozlesmesi'
import { epostaKilitAnahtari } from './eposta-kilidi'
import { hesapHedefi, hesapSecAdresi, type HesapSatiri } from './hesap-listesi'
import type { HesapOkumaSonucu } from './hesap-okuma'
import { guvenliHedef } from './istek-kapisi'
import { isaretAnahtari, isaretiTuket, kurtarmaIsaretiDogrula } from './kurtarma-isareti'
import type { OranSiniriAyari, OranSiniriSonucu } from './oran-siniri'
import { eskiOturumCerezleri, oturumCerezAnahtari } from './oturum-cerezi'

/**
 * Giriş eylemlerinin KARARI (ALT-371 aşama 2b; plan §4, §5, §7; sözleşme `auth-sozlesmesi.ts` başlık yorumu). Sunucu eylemi kabuğu
 * (`app/[lang]/(vitrin)/auth/eylemler.ts`) yalnız çerez/başlık/yönlendirme bağını kurar; kural burada, DI ile ve çerezsiz test edilir.
 *
 * HESAP VARLIĞI KURALI (sözleşme, bağlayıcı):
 *  - `cok-deneme` YALNIZ uygulamanın kendi oran sınırından döner ve GoTrue çağrılmadan ÖNCE denetlenir; GoTrue'nun 429'u eşlenmez.
 *  - Şifremi unuttum: GoTrue çağrısından sonraki HER sonuç (hata, istisna dahil) `gonderildi`'dir; GoTrue hata KODU yalnız günlüğe gider.
 *  - Giriş: yok/yanlış/onaysız/kilitli/429 dahil her GoTrue hatası tek `giris` kodudur; `sunucu` yalnız ağ/5xx (adresten bağımsız arıza).
 *  - Giriş, şifremi unuttum: başarı ve hata yolları aynı alt süreyi bekler (ortak süre tabanı; saat ve bekleme DI ile gelir).
 * Gizli veri (şifre, e-posta, belirteç, kod) günlüğe, hata iletisine ve yönlendirme adresine yazılmaz.
 *
 * E-posta kilidi (ALT-471, şartname §2c): IP sınırının YANINDA aynı e-postada 5 başarısız deneme → 15 dk kilit (`eposta-kilidi.ts`; sayaç `oran-siniri.ts`
 * açık anahtarlı hata kilidi; anahtar e-postanın HMAC özetidir, düz e-posta durmaz). Kilit iletisi `cok-deneme`dir ve hesabın varlığını ayırt etmez. Şifre sıfırlama
 * yolu kilitten ETKİLENMEZ; başarılı giriş ve başarılı şifre yenileme sayacı siler. Sayaç bellek içi ve süreç başınadır (bilinen sınır, şartname §2c madde 4).
 * Kayıt (aşama 3: KVKK onayı + migration) bilerek `sunucu` döner: sahte başarı yok.
 */

export const GIRIS_SINIRI: OranSiniriAyari = { uc: 'auth-giris', pencereMs: 900_000, azami: 10 }
export const UNUTTUM_SINIRI: OranSiniriAyari = { uc: 'auth-unuttum', pencereMs: 900_000, azami: 5 }
export const SIFRE_YENILE_SINIRI: OranSiniriAyari = { uc: 'auth-sifre-yenile', pencereMs: 900_000, azami: 10 }
export const GOOGLE_SINIRI: OranSiniriAyari = { uc: 'auth-google', pencereMs: 900_000, azami: 20 }

/** Ortak süre tabanı (ms): taban + 0..aralık rastgele. */
export const SURE_TABANI_MS = 1_000
export const SURE_TABANI_ARALIGI_MS = 500

const EPOSTA_UST_SINIRI = 254
const SIFRE_UST_SINIRI = 1_024
/** GoTrue sembol kümesi (`supabase/config.toml` lower_upper_letters_digits_symbols ile aynı küme). */
const SEMBOLLER = /[!@#$%^&*()_+\-=[\]{};'\\:"|<>?,./`~]/

export interface AuthIstemcisi {
  readonly auth: {
    signInWithPassword(girdi: { email: string; password: string }): Promise<{ data: { session: unknown } | null; error: unknown }>
    resetPasswordForEmail(eposta: string, secenek: { redirectTo: string }): Promise<{ error: unknown }>
    getUser(): Promise<{ data: { user: { id: string; email?: string | undefined } | null } | null; error: unknown }>
    updateUser(girdi: { password: string }): Promise<{ error: unknown }>
    signOut(secenek: { scope: 'others' | 'local' }): Promise<{ error: unknown }>
    signInWithOAuth(girdi: {
      provider: 'google'
      options: { redirectTo: string; skipBrowserRedirect: boolean }
    }): Promise<{ data: { url: string | null } | null; error: unknown }>
  }
}

export interface EylemBagimliliklari {
  /** Ortam eksikse fırlatır (eylem `sunucu` döner). */
  istemci(secenek?: { readonly silmesiz?: boolean }): AuthIstemcisi
  /** İstemcinin bu istekte YAZDIĞI çerez adları (girişte, eski oturum çerezlerinden hangilerinin yenilendiğini ayırmak için). */
  readonly yazilanCerezAdlari?: () => ReadonlySet<string>
  readonly basliklar: Headers
  readonly siteKoku: string
  readonly supabaseUrl: string | undefined
  readonly isaretAnahtariHam: string | undefined
  readonly kurtarmaCerezi: string | undefined
  readonly googleAcik: boolean
  /** İstekteki oturum çerezi adları (giriş öncesi silinir: oturum sabitlemeye karşı). */
  readonly oturumCerezAdlari: readonly string[]
  cerezleriSil(adlar: readonly string[]): void
  kurtarmaCereziniSil(): void
  sinirla(ayar: OranSiniriAyari, basliklar: Headers): OranSiniriSonucu
  /** E-posta kilidi (ALT-471): anahtar `epostaKilitAnahtari` özetidir (düz e-posta DEĞİL). `Bak` tüketmez; `HatasiKaydet` kilitliyse `izin: false` döner; `Sifirla` sayacı siler. */
  /** Kilit kontrolü VE bekleyen deneme rezervasyonu tek senkron adımda (paralel isteklerde TOCTOU yok); izin verilen her çağrı `epostaRezervasyonuBirak` ile kapatılır. */
  epostaKilidiBak(anahtar: string): OranSiniriSonucu
  epostaRezervasyonuBirak(anahtar: string): void
  epostaHatasiKaydet(anahtar: string): OranSiniriSonucu
  epostaKilidiniSifirla(anahtar: string): void
  /**
   * Giriş başarısından sonra, girişi yapan AYNI istemciyle hesap listesini okur (ALT-471: `girisHesapListesi`; panel yetkisi yalnız `panelKarari`'ndan).
   * Fırlatırsa ya da `tamam` dışında dönerse giriş TAMAMLANMAZ (oturum kapatılır, ortak `sunucu` hatası).
   */
  hesapListesiOku(): Promise<HesapOkumaSonucu>
  /** `vh-hesap` ipucunu yazar (`hesap` = `null`: siler). Yalnız ipucudur; yetki vermez. */
  hesapIpucuYaz(kimlikId: string, hesap: HesapSatiri | null): void
  simdiMs(): number
  bekle(ms: number): Promise<void>
  rastgele(): number
  /** Giriş sayfasının dili (istek başlıklarından türetilir; `dilBelirle`). */
  readonly dil: 'tr' | 'en'
}

export type EylemSonucu<D> = { readonly tur: 'durum'; readonly durum: D } | { readonly tur: 'yonlendir'; readonly hedef: string }

const durum = <D>(d: D): EylemSonucu<D> => ({ tur: 'durum', durum: d })
const hata = <K extends string>(kod: K) => ({ durum: 'hata', kod }) as const

export interface FormDegerleri {
  readonly eposta: string
  readonly sifre: string
  readonly tekrar: string
  readonly next: string | null
}

/** Giriş sayfasının dili: yalnız aynı kaynaktan gelen `Referer`'ın ilk yol parçası (`/en/...`); aksi hâlde `tr`. */
export function dilBelirle(basliklar: Headers, siteKoku: string): 'tr' | 'en' {
  try {
    const kaynaklar = new Set<string>([new URL(siteKoku).origin])
    const origin = basliklar.get('origin')
    if (origin !== null && origin !== 'null') kaynaklar.add(new URL(origin).origin)
    const yonlendiren = new URL(basliklar.get('referer') ?? '')
    if (!kaynaklar.has(yonlendiren.origin)) return 'tr'
    return yonlendiren.pathname.split('/')[1] === 'en' ? 'en' : 'tr'
  } catch {
    return 'tr'
  }
}

/** E-postayı kırpıp küçültür; boş, uzun ya da biçimi bozuksa `null`. Kaba biçim denetimi: asıl doğrulama GoTrue'dadır. */
export function epostaDuzelt(ham: string): string | null {
  const e = ham.trim().toLowerCase()
  if (e === '' || e.length > EPOSTA_UST_SINIRI) return null
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? e : null
}

/** Şifre kuralı (uzunluk dışı): eksik sınıflar. */
export function eksikSifreKurallari(sifre: string): SifreKurali[] {
  const eksik: SifreKurali[] = []
  if (!/[a-z]/.test(sifre)) eksik.push('kucuk')
  if (!/[A-Z]/.test(sifre)) eksik.push('buyuk')
  if (!/[0-9]/.test(sifre)) eksik.push('rakam')
  if (!SEMBOLLER.test(sifre)) eksik.push('sembol')
  return eksik
}

/** Ağ/zaman aşımı/5xx: adresten bağımsız arıza. Auth hataları (yanlış şifre, 429, onaysız) buraya girmez. */
function arizaMi(hata: unknown): boolean {
  if (typeof hata !== 'object' || hata === null) return false
  const ad: unknown = Object.getOwnPropertyDescriptor(hata, 'name')?.value
  const durumKodu: unknown = Object.getOwnPropertyDescriptor(hata, 'status')?.value
  return ad === 'AuthRetryableFetchError' || durumKodu === 0 || (typeof durumKodu === 'number' && durumKodu >= 500)
}

function hataDurumu(hata: unknown): number | null {
  if (typeof hata !== 'object' || hata === null) return null
  const durumKodu: unknown = Object.getOwnPropertyDescriptor(hata, 'status')?.value
  return typeof durumKodu === 'number' ? durumKodu : null
}

/** Kurtarma oturumu geçersiz/yok: auth-js `session_not_found` yanıtını KODSUZ `AuthSessionMissingError`a çevirir (cikis.ts ile aynı, ölçüldü); 401/403 de aynı sınıftır. */
function oturumHatasiMi(hata: unknown): boolean {
  if (typeof hata !== 'object' || hata === null) return false
  const ad: unknown = Object.getOwnPropertyDescriptor(hata, 'name')?.value
  const durumKodu: unknown = Object.getOwnPropertyDescriptor(hata, 'status')?.value
  const kod = hataKodu(hata)
  return ad === 'AuthSessionMissingError' || durumKodu === 401 || durumKodu === 403 || kod === 'session_not_found' || kod === 'not_authenticated' || kod === 'bad_jwt'
}

function hataKodu(hata: unknown): string {
  if (typeof hata !== 'object' || hata === null) return 'bilinmiyor'
  const kod: unknown = Object.getOwnPropertyDescriptor(hata, 'code')?.value
  return typeof kod === 'string' && /^[a-z0-9_]{1,64}$/.test(kod) ? kod : 'bilinmiyor'
}

async function sureTabani(basla: number, bag: EylemBagimliliklari): Promise<void> {
  const hedef = SURE_TABANI_MS + Math.floor(bag.rastgele() * SURE_TABANI_ARALIGI_MS)
  const gecen = bag.simdiMs() - basla
  if (gecen < hedef) await bag.bekle(hedef - gecen)
}

function geriDonusAdresi(bag: EylemBagimliliklari, next?: string): string {
  const adres = new URL('/auth/callback', bag.siteKoku)
  adres.searchParams.set('dil', bag.dil)
  if (next !== undefined) adres.searchParams.set('next', next)
  return adres.href
}

export async function girisYap(form: FormDegerleri, bag: EylemBagimliliklari): Promise<EylemSonucu<GirisDurumu>> {
  if (form.eposta.trim() === '' || form.sifre === '') return durum(hata('bos'))
  const eposta = epostaDuzelt(form.eposta)
  if (eposta === null) return durum(hata('eposta'))
  if (form.sifre.length > SIFRE_UST_SINIRI) return durum(hata('giris'))
  // E-posta kilidi anahtarı (şartname §2c): HMAC özeti; sır yoksa ya da kısaysa giriş REDDEDİLİR (kapalı karar: "sır yoksa kilitsiz geç" kilidi sessizce kaldırırdı).
  const kilitAnahtari = epostaKilitAnahtari(eposta, isaretAnahtari(bag.isaretAnahtariHam))
  if (kilitAnahtari === null) {
    gunluk('uyari', 'auth-giris-eposta-kilidi-anahtari-yok')
    return durum(hata('sunucu'))
  }
  if (!bag.sinirla(GIRIS_SINIRI, bag.basliklar).izin) return durum(hata('cok-deneme'))
  // Kilitli e-posta GoTrue çağrılmadan reddedilir; ileti ve davranış hesabın var olup olmadığına bağlı değildir (kayıtsız e-posta da aynı sayılır).
  if (!bag.epostaKilidiBak(kilitAnahtari).izin) return durum(hata('cok-deneme'))

  // Kontrol ile rezervasyon senkron tek adımdır (yukarıdaki `epostaKilidiBak`); bundan sonraki HER çıkış yolu rezervasyonu bırakır.
  const basla = bag.simdiMs()
  let istemci: AuthIstemcisi
  try {
    istemci = bag.istemci()
  } catch {
    bag.epostaRezervasyonuBirak(kilitAnahtari)
    return durum(hata('sunucu'))
  }
  let sonuc: 'basari' | 'giris' | 'sunucu'
  // GoTrue'nun 429'u (kendi hız sınırı) hesaba yazılmış bir hata DEĞİLDİR: sayılmaz, istemciye yine genel 'giris' iletisi döner (kayıtlı/kayıtsız aynı).
  let sayilir = true
  try {
    const yanit = await istemci.auth.signInWithPassword({ email: eposta, password: form.sifre })
    if (yanit.error) {
      sonuc = arizaMi(yanit.error) ? 'sunucu' : 'giris'
      if (hataDurumu(yanit.error) === 429) sayilir = false
    } else sonuc = yanit.data?.session ? 'basari' : 'giris'
  } catch {
    sonuc = 'sunucu'
  }
  // Rezervasyon hataya çevrilir ya da bırakılır; bırakma ve kayıt arasında await YOKTUR (atomik).
  // Sayaç: yalnız "giriş hatası" sayılır (yok/yanlış/onaysız/kilitli hesap AYNI sayılır); ağ, 5xx ve 429 sayılmaz. Başarılı giriş sayacı siler.
  // `azami`ncı hata kilidi kurar: o istek de `cok-deneme` döner (kilit iletisi tüm hesaplarda aynıdır).
  bag.epostaRezervasyonuBirak(kilitAnahtari)
  const kilitlendi = sonuc === 'giris' && sayilir && !bag.epostaHatasiKaydet(kilitAnahtari).izin
  // Kilit kurulumu izleme için tek sabit olaydır: e-posta, özet ya da anahtar günlüğe YAZILMAZ (kasıtlı kilitleme saldırısı görünür olsun).
  if (kilitlendi) gunluk('uyari', 'auth-giris-eposta-kilitlendi')
  if (sonuc === 'basari') bag.epostaKilidiniSifirla(kilitAnahtari)
  // Hesap listesi YALNIZ şifre doğrulandıktan sonra, doğrulanmış kimlikten kurulur (hesap türü şifre doğrulanmadan söylenmez, şartname §2 madde 1);
  // okuma süre tabanının İÇİNDE yapılır, böylece başarı yolu tabandan kısa dönmez.
  let liste: HesapOkumaSonucu = { tur: 'hata' }
  if (sonuc === 'basari') {
    try {
      liste = await bag.hesapListesiOku()
    } catch {
      liste = { tur: 'hata' }
    }
  }
  await sureTabani(basla, bag)
  if (sonuc !== 'basari') return durum(hata(kilitlendi ? 'cok-deneme' : sonuc))
  if (liste.tur !== 'tamam' || liste.hesaplar.length === 0) {
    // Giriş TAMAMLANMAZ (şartname §2 madde 6): liste okunamadı, kimlik doğrulanamadı ya da boş geldi. Oturum kapatılır ve varsayılan Hesabım'a düşülmez;
    // ortak sunucu hatası döner. Kapatma hatası (dönen `error` ya da istisna) günlüğe yazılır, yutulmaz; her durumda bu istekte yazılan oturum çerezleri ayrıca silinir.
    try {
      const kapat = await istemci.auth.signOut({ scope: 'local' })
      if (kapat.error) gunluk('uyari', 'auth-giris-liste-oturum-kapanmadi', { kod: hataKodu(kapat.error) })
    } catch {
      gunluk('uyari', 'auth-giris-liste-oturum-kapatma-istisnasi')
    }
    const yazilanlar = [...(bag.yazilanCerezAdlari?.() ?? new Set<string>())]
    if (yazilanlar.length > 0) bag.cerezleriSil(yazilanlar)
    gunluk('uyari', 'auth-giris-hesap-listesi-okunamadi', { tur: liste.tur })
    return durum(hata('sunucu'))
  }
  // Oturum sabitlemeye karşı: girişten ÖNCE var olan (önceden yerleştirilmiş olabilir) oturum çerezlerinden yeni oturumun YAZMADIKLARI silinir;
  // yazılanların üzerine yeni değer yazıldı. Silme yalnız BAŞARIDA yapılır: yanlış şifre ya da Auth arızası var olan oturumu düşürmez.
  // Parçalı oturumda SDK değeri DEĞİŞMEYEN parçayı yazmaz: yazılmayan her çerezi silmek yeni oturumun orta parçasını da götürürdü (`eskiOturumCerezleri`).
  const yazilan = bag.yazilanCerezAdlari?.() ?? new Set<string>()
  const anahtar = oturumCerezAnahtari(bag.supabaseUrl)
  const eskiler = anahtar === null ? bag.oturumCerezAdlari.filter((ad) => !yazilan.has(ad)) : eskiOturumCerezleri(bag.oturumCerezAdlari, yazilan, anahtar)
  if (eskiler.length > 0) bag.cerezleriSil(eskiler)
  bag.kurtarmaCereziniSil()
  // Tek hesap: doğrudan hedef (panel ise panel, aksi Hesabım; `next` yalnız `guvenliHedef` süzgecinden). Çok hesap: seçim sayfası; önceki
  // kullanıcıdan kalmış ipucu silinir (ipucu kullanıcıya bağlıdır, yine de bayat çerez bırakılmaz).
  const [tek, ...digerleri] = liste.hesaplar
  if (tek !== undefined && digerleri.length === 0) {
    bag.hesapIpucuYaz(liste.kimlikId, tek)
    return { tur: 'yonlendir', hedef: hesapHedefi(tek, bag.dil, form.next) }
  }
  bag.hesapIpucuYaz(liste.kimlikId, null)
  return { tur: 'yonlendir', hedef: hesapSecAdresi(bag.dil, form.next) }
}

export async function sifremiUnuttum(form: FormDegerleri, bag: EylemBagimliliklari): Promise<EylemSonucu<SifremiUnuttumDurumu>> {
  const eposta = epostaDuzelt(form.eposta)
  if (eposta === null) return durum(hata('eposta'))
  if (!bag.sinirla(UNUTTUM_SINIRI, bag.basliklar).izin) return durum(hata('cok-deneme'))

  const basla = bag.simdiMs()
  let istemci: AuthIstemcisi
  try {
    // `silmesiz`: SDK doğrulayıcı çerezini YAZAR, Auth hata dönerse (ör. aynı e-postaya 60 sn içinde ikinci istek: 429, yalnız var
    // olan hesapta) aynı çerezi SİLER. Yanıt çerezleri hesap varlığını sızdırmasın diye yalnız yazımlar uygulanır, silmeler yok sayılır: var olan ve
    // olmayan hesap, ilk ve ikinci istek AYNI `Set-Cookie` kümesini döner.
    istemci = bag.istemci({ silmesiz: true })
  } catch {
    return durum(hata('sunucu'))
  }
  try {
    const { error } = await istemci.auth.resetPasswordForEmail(eposta, { redirectTo: geriDonusAdresi(bag) })
    if (error) gunluk('uyari', 'auth-unuttum-gotrue-hatasi', { kod: hataKodu(error) })
  } catch {
    gunluk('uyari', 'auth-unuttum-istisna')
  }
  await sureTabani(basla, bag)
  return durum({ durum: 'gonderildi' })
}

export async function sifreYenile(form: FormDegerleri, bag: EylemBagimliliklari): Promise<EylemSonucu<SifreYenileDurumu>> {
  const simdi = bag.simdiMs()
  const isaret = kurtarmaIsaretiDogrula(bag.kurtarmaCerezi, isaretAnahtari(bag.isaretAnahtariHam), simdi)
  if (!isaret.gecerli) return durum(hata('suresi'))

  if (form.sifre !== form.tekrar) return durum(hata('ayni'))
  if (form.sifre.length < SIFRE_EN_AZ) return durum(hata('kisa'))
  if (form.sifre.length > SIFRE_UST_SINIRI) return durum(hata('kural'))
  const eksik = eksikSifreKurallari(form.sifre)
  if (eksik.length > 0) return durum({ durum: 'hata', kod: 'kural', kurallar: eksik })
  if (!bag.sinirla(SIFRE_YENILE_SINIRI, bag.basliklar).izin) return durum(hata('cok-deneme'))

  let istemci: AuthIstemcisi
  try {
    istemci = bag.istemci()
  } catch {
    return durum(hata('sunucu'))
  }
  let kilitEposta: string | null = null
  try {
    // Kurtarma oturumunun sahibi, işaretin bağlı olduğu kullanıcı olmalı (başka oturumla işaret taşınamaz).
    const kullanici = await istemci.auth.getUser()
    kilitEposta = kullanici.data?.user?.email ?? null
    if (kullanici.error || kullanici.data?.user?.id !== isaret.kullaniciKimligi) {
      // Geçici arıza (5xx/zaman aşımı/429): işaret SİLİNMEZ, kullanıcı aynı bağlantıyla yeniden dener. Kesin ret ya da kimlik uyuşmazlığında silinir.
      // 429 burada geçicidir (Auth `/user` kotası); işareti silmek kullanıcıyı yeni bağlantı istemeye iterdi. Dış görünüşü `sunucu`dur (hesap ayrımı yok).
      if (arizaMi(kullanici.error) || hataDurumu(kullanici.error) === 429) return durum(hata('sunucu'))
      bag.kurtarmaCereziniSil()
      return durum(hata('suresi'))
    }
    const { error } = await istemci.auth.updateUser({ password: form.sifre })
    if (error) {
      const kod = hataKodu(error)
      if (kod === 'weak_password') return durum(hata('kural'))
      if (oturumHatasiMi(error)) return durum(hata('suresi'))
      gunluk('uyari', 'auth-sifre-yenile-gotrue-hatasi', { kod })
      return durum(hata('sunucu'))
    }
  } catch {
    return durum(hata('sunucu'))
  }

  isaretiTuket(isaret.nonce, isaret.bitisSn, simdi)
  bag.kurtarmaCereziniSil()
  // Şifreyi kurtarma oturumuyla yenileyen hesap sahibidir: e-posta kilidi açılır (kasıtlı kilitleme mağduru yeni şifreyle hemen girebilsin; şartname §2c madde 3).
  // E-posta okunamazsa ya da imza anahtarı yoksa kilit kendiliğinden süresiyle (15 dk) kalkar; yenileme bundan etkilenmez.
  const duzgun = kilitEposta === null ? null : epostaDuzelt(kilitEposta)
  const kilitAnahtari = duzgun === null ? null : epostaKilitAnahtari(duzgun, isaretAnahtari(bag.isaretAnahtariHam))
  if (kilitAnahtari !== null) bag.epostaKilidiniSifirla(kilitAnahtari)
  // Diğer cihazlardaki oturumlar kapanır (hata yutulmaz, günlüğe); sonra kurtarma oturumu da kapanır (K9: "Girişe git").
  try {
    const diger = await istemci.auth.signOut({ scope: 'others' })
    if (diger.error) gunluk('uyari', 'auth-sifre-yenile-diger-oturumlar-kapanmadi', { kod: hataKodu(diger.error) })
    const yerel = await istemci.auth.signOut({ scope: 'local' })
    if (yerel.error) gunluk('uyari', 'auth-sifre-yenile-yerel-oturum-kapanmadi', { kod: hataKodu(yerel.error) })
  } catch {
    gunluk('uyari', 'auth-sifre-yenile-oturum-kapatma-istisnasi')
  }
  return durum({ durum: 'basari' })
}

export async function googleIleDevam(form: FormDegerleri, bag: EylemBagimliliklari): Promise<EylemSonucu<GoogleDurumu>> {
  if (!bag.googleAcik) return durum(hata('sunucu'))
  if (!bag.sinirla(GOOGLE_SINIRI, bag.basliklar).izin) return durum(hata('cok-deneme'))
  let beklenenKaynak: string
  try {
    beklenenKaynak = new URL(bag.supabaseUrl ?? '').origin
  } catch {
    return durum(hata('sunucu'))
  }
  try {
    const istemci = bag.istemci()
    const next = form.next === null ? undefined : guvenliHedef(form.next, bag.dil)
    const { data, error } = await istemci.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: geriDonusAdresi(bag, next), skipBrowserRedirect: true },
    })
    // Yönlendirme yalnız kendi Auth sunucumuzun adresine yapılır (SDK çıktısına körü körüne güvenilmez).
    if (!error && data?.url && new URL(data.url).origin === beklenenKaynak) return { tur: 'yonlendir', hedef: data.url }
  } catch {
    // aşağıdaki ortak sonuç
  }
  return durum(hata('sunucu'))
}

/** Kayıt aşama 3'tür (KVKK onayı + migration): bu sürümde sahte başarı üretilmez. */
export function kayitKapali(): EylemSonucu<KayitDurumu> {
  return durum(hata('sunucu'))
}
