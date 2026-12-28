/**
 * Panel ölçüm yolu › Kullanıcılar örnek verisi (STS-135): ekranın rol listesi, yetki tablosu ve işlem günlüğü bölümleri ölçümde "okunamadı" demesin diye
 * `tenant_roles`, `kullanici_rol`, `role_permissions` ve `admin_audit_log` örnek satırları. Saf veridir: ölçüm istemcisini ve `lib/panel-olcum` modüllerini İÇE ALMAZ
 * (üretim yolu o modülleri içe alamaz; iade ekranının `olcum-ornek.ts` kalıbı). Birleştirme `(panel-olcum)/.../kullanicilar/page.tsx` içindedir, kapıdan SONRA.
 * Ad ve e-posta uydurmadır. KULLANICI SATIRLARI prototipin örnek kayıtlarıdır (`moduller.js` `kullanici` tohumu: firma sahibi adsız, "Örnek satış", "Örnek depo", adsız izleyici;
 * aynı e-postalar ve roller; dördüncü kayıt (muhasebe) prototipte tablonun dördüncü satırıdır. Prototipin son giriş alanı sitede okunmaz: taşınmaz). Genel ölçüm verisindeki `user_profiles`
 * (Üyeler ekranı) bu ekranda bu satırlarla DEĞİŞİR. Roller prototipin yedi rolüdür; yetki tablosunun hücreleri prototipinkidir; günlüğün tek satırı prototipinkidir (prototipte günlük tarayıcı deposunda birikir; ölçümdeki 17 satır örnek değildir). Dördüncü kullanıcının (muhasebe) davet kaydı süresi dolmuştur: govde.tsx e-posta eşleşmesiyle "Süresi doldu" durumunu verir.
 * Davet: prototipin tek bekleyen daveti (`KULLANICILAR_DAVET_ORNEGI`); ÜRETİM verisi değildir (sitede davet tablosu yok), yalnız ölçüm sayfası gövdeye verir ve
 * Davetler bölümü yalnız o zaman çizilir.
 * `?bos=1`: personel yok; sistem rolleri (tohum, gerçekte hiç boş olmaz) kalır; hazır hücre değerleri, davet ve günlük verilmez.
 */

type OrnekHucre = string | number | boolean | null | readonly OrnekHucre[] | { readonly [anahtar: string]: OrnekHucre }
export type OrnekSatir = Readonly<Record<string, OrnekHucre>>

const rolKimligi = (n: number): string => `00000000-0000-4000-8000-0000000009${String(n).padStart(2, '0')}`
const kullaniciKimligi = (n: number): string => `00000000-0000-4000-8000-0000000008${String(n).padStart(2, '0')}`
const TUM_MODULLER = ['satis', 'cari', 'stok', 'satinalma', 'servis', 'uretim', 'muhasebe', 'magaza', 'katalog']

/** Prototip tohumu (aynı e-posta ve roller). Adı olmayan kullanıcıda `full_name` boştur: ekran e-postayı ana satıra yazar. */
const PROTOTIP_PERSONELI: readonly { n: number; rol: string; ad: string | null; eposta: string }[] = [
  { n: 1, rol: 'super_admin', ad: null, eposta: 'sahip@ornek-firma.com.tr' },
  { n: 2, rol: 'sales', ad: 'Örnek satış', eposta: 'satis@ornek-firma.com.tr' },
  { n: 3, rol: 'warehouse', ad: 'Örnek depo', eposta: 'depo@ornek-firma.com.tr' },
  { n: 4, rol: 'viewer', ad: null, eposta: 'muhasebe@ornek-firma.com.tr' },
]

/**
 * Prototipin tek bekleyen daveti (`moduller.js` kullanıcı tohumu u4): e-posta, izleyici rolü, 05.11.2026'da gönderilmiş, yedi gün geçtiğinden "Süresi doldu".
 * Yapı `govde.tsx` `DavetOrnegi` ile aynıdır (tür içe alınmaz: bu dosya saf veridir).
 */
export function kullanicilarOrnekDavet(bos: boolean): readonly { id: string; ad: string | null; eposta: string; rol: string; gonderildi: string; bitti: boolean }[] {
  return bos ? [] : [{ id: 'd-1', ad: null, eposta: 'muhasebe@ornek-firma.com.tr', rol: 'viewer', gonderildi: '2026-11-05T10:00:00Z', bitti: true }]
}

/** E-posta işlevi (`admin_list_all_users`, RPC) örneği: yalnız bu ekranın personeli; gerçek işlev telefon da döndürür, burada yoktur. */
export function kullanicilarOrnekEposta(bos: boolean): readonly OrnekSatir[] {
  return bos ? [] : PROTOTIP_PERSONELI.map((p) => ({ id: kullaniciKimligi(p.n), email: p.eposta, role: p.rol }))
}

/** Kısmi yetkili örnek firma rolünün kimliği (`?kismi=1`); yedi sistem rolünden sonraki sekizinci kimliktir. */
export const KISMI_ROL_KIMLIGI = rolKimligi(8)

/**
 * Kısmi yetkili ÖRNEK firma rolü (`?kismi=1`; STS-135): gerçek roller gibi bazı alanlarda yalnız okur, bazılarında okur + ekler + değiştirir (siler yok),
 * biri yalnız "ekler", biri "ekler, siler", biri üçü de (Yazar). Prototipin yedi rolünde kısmi hücre yoktur (hepsi Yazar ya da Okur) ve yetki tablosunun
 * kısmi hücresi dar sütunda alttaki satırın üstüne biniyordu; bu rol o hücreyi ölçüm yolunda görünür kılar. VARSAYILAN örnek veri DEĞİŞMEZ (prototip yan yana ölçümü yedi rol,
 * altı sütun); rol yalnız `?kismi=1` ile gelir. Alan adları `role_permissions_alan_ck` değerleridir (yalnız açık yetki satırları).
 */
const KISMI_ROL_IZINLERI: readonly (readonly [string, boolean, boolean, boolean, boolean])[] = [
  ['siparis', true, false, false, false],
  ['lojistik', true, true, true, false],
  ['iade', true, true, true, false],
  ['servis', true, true, true, false],
  ['teklif', true, true, true, false],
  ['kupon', true, false, false, false],
  ['urun', true, true, true, false],
  ['kategori', true, true, true, false],
  ['stok', true, true, true, true],
  ['stok-ayar', true, false, false, false],
  ['fiyat', true, true, false, false],
  ['satinalma', true, true, false, true],
]

/**
 * Rol, atama ve yetki tabloları; `kiraci` örnek kiracının kimliğidir. `kismi` kısmi yetkili örnek firma rolünü ve yetki satırlarını ekler (`?kismi=1`; `bos` ile birlikte etkisizdir).
 * `zor` (`?zor=1`, STS-135; `bos` ile birlikte etkisizdir) gerçek verideki yedinci personel sistem rolünü (`muhasebe`; görünen ad sözlükten "Muhasebeci (müşavir)", `ku.oneri-muhasebe`)
 * ekler: uzun ad Roller tablosunun ad düğmesine ve yetki tablosunun 112 px başlığına sığmıyordu, ölçüm yolunda görünür olsun. VARSAYILAN örnek veri DEĞİŞMEZ (prototip
 * yan yana ölçümü yedi rol); bu rolün hücreleri `KULLANICILAR_MATRIS_ORNEGI`'nde yoktur ("–").
 */
export function kullanicilarOrnekTablolari(kiraci: string, bos: boolean, kismi = false, zor = false): Record<string, readonly OrnekSatir[]> {
  const sistemRolu = (n: number, kod: string, moduller: readonly string[], eylemler: readonly string[]): OrnekSatir => ({ id: rolKimligi(n), tenant_id: kiraci, kod, ad: kod, sistem: true, moduller, eylemler })
  /** Prototipin yedi rolü (Firma sahibi, Yönetici, İçerik, Depo, Satış, İzleyici, Site müşterisi); firma rolü, atama ve yetki satırı prototipte yoktur. */
  const sistemRolleri: readonly OrnekSatir[] = [
    sistemRolu(1, 'super_admin', TUM_MODULLER, ['gor', 'ekle', 'degistir', 'onayla', 'sil', 'maliyet', 'ayar', 'kullanici', 'firma_ayar']),
    sistemRolu(2, 'admin', TUM_MODULLER, ['gor', 'ekle', 'degistir', 'onayla', 'sil', 'maliyet', 'ayar', 'firma_ayar']),
    sistemRolu(3, 'moderator', ['katalog', 'magaza'], ['gor', 'ekle', 'degistir']),
    sistemRolu(4, 'warehouse', ['stok'], ['gor', 'ekle', 'degistir', 'ayar']),
    sistemRolu(5, 'sales', ['satis', 'cari', 'servis'], ['gor', 'ekle', 'degistir']),
    sistemRolu(6, 'viewer', [], ['gor']),
    sistemRolu(7, 'user', [], []),
  ]
  const kismiAcik = kismi && !bos
  const zorAcik = zor && !bos
  const kismiRol: OrnekSatir = { id: KISMI_ROL_KIMLIGI, tenant_id: kiraci, kod: 'ornek_servis', ad: 'Örnek servis', sistem: false, moduller: [], eylemler: ['gor'] }
  const sistemler: readonly OrnekSatir[] = zorAcik ? [...sistemRolleri, sistemRolu(9, 'muhasebe', ['muhasebe'], ['gor'])] : sistemRolleri
  return {
    user_profiles: bos ? [] : PROTOTIP_PERSONELI.map((p) => ({ id: kullaniciKimligi(p.n), tenant_id: kiraci, role: p.rol, full_name: p.ad, created_at: `2026-11-0${p.n}T09:00:00Z` })),
    tenant_roles: kismiAcik ? [...sistemler, kismiRol] : sistemler,
    kullanici_rol: [],
    role_permissions: kismiAcik ? KISMI_ROL_IZINLERI.map(([alan, g, e, d, s]) => ({ tenant_id: kiraci, rol_id: KISMI_ROL_KIMLIGI, alan, g, e, d, s })) : [],
  }
}

const hepsiYazar = (...roller: string[]): Readonly<Record<string, 'yazar' | 'okur'>> => Object.fromEntries(roller.map((r) => [r, 'yazar' as const]))

/**
 * Yetki tablosunun prototip hücre değerleri (`kullanicilar-mantik.js` MATRIS; ölçüm örneğinin 6 sütunu: firma sahibi, yönetici, içerik, depo, satış, izleyici).
 * Veride karşılığı olmayan üç satır (içerik, kullanıcılar, denetim) de prototipin değerleriyle gelir. Yalnız ölçüm sayfası gövdeye verir.
 */
export const KULLANICILAR_MATRIS_ORNEGI: Readonly<Record<string, Readonly<Record<string, 'yazar' | 'okur'>>>> = {
  siparis: hepsiYazar('super_admin', 'admin', 'sales'),
  lojistik: hepsiYazar('super_admin', 'admin', 'warehouse', 'sales'),
  iade: hepsiYazar('super_admin', 'admin', 'sales'),
  servis: hepsiYazar('super_admin', 'admin', 'sales'),
  teklif: hepsiYazar('super_admin', 'admin', 'sales'),
  kupon: { ...hepsiYazar('super_admin', 'admin', 'sales'), moderator: 'okur' },
  urun: hepsiYazar('super_admin', 'admin', 'moderator'),
  kategori: hepsiYazar('super_admin', 'admin', 'moderator'),
  stok: hepsiYazar('super_admin', 'admin', 'warehouse'),
  'stok-ayar': { ...hepsiYazar('super_admin', 'admin', 'warehouse'), moderator: 'okur' },
  fiyat: hepsiYazar('super_admin', 'admin'),
  satinalma: hepsiYazar('super_admin', 'admin'),
  fatura: hepsiYazar('super_admin', 'admin'),
  'site-ayar': hepsiYazar('super_admin', 'admin'),
  icerik: hepsiYazar('super_admin', 'admin', 'moderator'),
  kullanici: hepsiYazar('super_admin'),
  denetim: { super_admin: 'okur', admin: 'okur' },
}

/** İşlem günlüğü örnek satırları (`admin_audit_log`); uuid ham çıkmasın diye `y_rol` rol kodudur. */
export function kullanicilarOrnekGunluk(kiraci: string, bos: boolean): readonly OrnekSatir[] {
  if (bos) return []
  // Prototipin tek satırı: firma sahibi, "D0001 · depo" kaydını oluşturdu (değişim metni yok). Prototipte günlük gezdikçe tarayıcı deposunda birikir (`_kart/belge.js`
  // `VHKayit.gunlukYaz`): ölçümdeki 17 satır birikmişti, örnek veri değildir (OPS 28 Aralık); Tasarım temiz depoyla satır sayısını yazınca bu dizi ona göre değişir.
  const simdi = Date.now()
  return GUNLUK_ORNEGI.map(([tablo, kod, eylem], i) => ({ id: `g-${i + 1}`, tenant_id: kiraci, at: new Date(simdi - 60_000 - i * 3 * 3_600_000).toISOString(), actor: kullaniciKimligi(1), table_name: tablo, row_pk: kod, action: eylem }))
}

/** Günlük örnek satırları: [tablo, kayıt kodu, eylem]; kayıt kodları UUID değildir, ekranda "—" çıkar. */
const GUNLUK_ORNEGI: readonly (readonly [string, string, string])[] = [['depo', 'D0001', 'insert']]

interface GunlukSonucu {
  data: OrnekSatir[]
  error: null
  status: number
}

/**
 * İşlem günlüğü sorgusu: sahte istemcinin tablo sorgusu `gte` bilmez. Bu küçük sorgu yalnız günlüğün zincirini (select, eq, gte, order, limit) karşılar ve
 * örnek satırları yeniden eskiye döner; ölçüm yolu salt okunurdur.
 */
export class GunlukSorgusu implements PromiseLike<GunlukSonucu> {
  private alt: string | null = null
  private kiraci: unknown = null
  private sinir = Number.POSITIVE_INFINITY

  constructor(private readonly satirlar: readonly OrnekSatir[]) {}

  select(): this {
    return this
  }

  eq(kolon: string, deger: unknown): this {
    if (kolon === 'tenant_id') this.kiraci = deger
    return this
  }

  gte(kolon: string, deger: string): this {
    if (kolon === 'at') this.alt = deger
    return this
  }

  order(): this {
    return this
  }

  limit(n: number): this {
    this.sinir = n
    return this
  }

  then<A = GunlukSonucu, B = never>(tamam?: ((deger: GunlukSonucu) => A | PromiseLike<A>) | null, hata?: ((neden: unknown) => B | PromiseLike<B>) | null): PromiseLike<A | B> {
    const alt = this.alt
    const secilen = this.satirlar
      .filter((s) => (this.kiraci === null || s.tenant_id === this.kiraci) && (alt === null || (typeof s.at === 'string' && s.at >= alt)))
      .sort((a, b) => String(b.at).localeCompare(String(a.at)))
      .slice(0, this.sinir)
    return Promise.resolve({ data: secilen, error: null, status: 200 }).then(tamam, hata)
  }
}
