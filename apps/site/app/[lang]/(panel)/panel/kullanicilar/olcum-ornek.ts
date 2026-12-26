/**
 * Panel ölçüm yolu › Kullanıcılar örnek verisi (STS-135): ekranın rol listesi, yetki tablosu ve işlem günlüğü bölümleri ölçümde "okunamadı" demesin diye
 * `tenant_roles`, `kullanici_rol`, `role_permissions` ve `admin_audit_log` örnek satırları. Saf veridir: ölçüm istemcisini ve `lib/panel-olcum` modüllerini İÇE ALMAZ
 * (üretim yolu o modülleri içe alamaz; iade ekranının `olcum-ornek.ts` kalıbı). Birleştirme `(panel-olcum)/.../kullanicilar/page.tsx` içindedir, kapıdan SONRA.
 * Ad ve e-posta uydurmadır. KULLANICI SATIRLARI prototipin örnek kayıtlarıdır (`moduller.js` `kullanici` tohumu: firma sahibi adsız, "Örnek satış", "Örnek depo", adsız izleyici;
 * aynı e-postalar ve roller; prototipin tarih ve davet alanları sitede karşılığı olmadığı için taşınmaz: davet durumu, son giriş). Genel ölçüm verisindeki `user_profiles`
 * (Üyeler ekranı) bu ekranda bu satırlarla DEĞİŞİR. `?bos=1`: personel yok; sistem rolleri (tohum, gerçekte hiç boş olmaz) kalır; atama, firma rolü, yetki satırı ve günlük boştur.
 */

type OrnekHucre = string | number | boolean | null | readonly OrnekHucre[] | { readonly [anahtar: string]: OrnekHucre }
export type OrnekSatir = Readonly<Record<string, OrnekHucre>>

const rolKimligi = (n: number): string => `00000000-0000-4000-8000-0000000009${String(n).padStart(2, '0')}`
const kullaniciKimligi = (n: number): string => `00000000-0000-4000-8000-0000000008${String(n).padStart(2, '0')}`
const TUM_MODULLER = ['satis', 'cari', 'stok', 'satinalma', 'servis', 'uretim', 'muhasebe', 'magaza', 'katalog']

const gunOnce = (n: number): string => new Date(Date.now() - n * 86_400_000).toISOString()

/** Prototip tohumu (aynı e-posta ve roller). Adı olmayan kullanıcıda `full_name` boştur: ekran e-postayı ana satıra yazar. */
const PROTOTIP_PERSONELI: readonly { n: number; rol: string; ad: string | null; eposta: string }[] = [
  { n: 1, rol: 'super_admin', ad: null, eposta: 'sahip@ornek-firma.com.tr' },
  { n: 2, rol: 'sales', ad: 'Örnek satış', eposta: 'satis@ornek-firma.com.tr' },
  { n: 3, rol: 'warehouse', ad: 'Örnek depo', eposta: 'depo@ornek-firma.com.tr' },
  { n: 4, rol: 'viewer', ad: null, eposta: 'muhasebe@ornek-firma.com.tr' },
]

/** E-posta işlevi (`admin_list_all_users`, RPC) örneği: yalnız bu ekranın personeli; gerçek işlev telefon da döndürür, burada yoktur. */
export function kullanicilarOrnekEposta(bos: boolean): readonly OrnekSatir[] {
  return bos ? [] : PROTOTIP_PERSONELI.map((p) => ({ id: kullaniciKimligi(p.n), email: p.eposta, role: p.rol }))
}

/** Rol, atama ve yetki tabloları; `kiraci` örnek kiracının kimliğidir. */
export function kullanicilarOrnekTablolari(kiraci: string, bos: boolean): Record<string, readonly OrnekSatir[]> {
  const sistemRolu = (n: number, kod: string, moduller: readonly string[], eylemler: readonly string[]): OrnekSatir => ({ id: rolKimligi(n), tenant_id: kiraci, kod, ad: kod, sistem: true, moduller, eylemler })
  /** Tohumla aynı sekiz sistem rolü (migration 20261214083243_erp1a_yetki_ayar.sql). */
  const sistemRolleri: readonly OrnekSatir[] = [
    sistemRolu(1, 'super_admin', TUM_MODULLER, ['gor', 'ekle', 'degistir', 'onayla', 'sil', 'maliyet', 'ayar', 'kullanici', 'firma_ayar']),
    sistemRolu(2, 'admin', TUM_MODULLER, ['gor', 'ekle', 'degistir', 'onayla', 'sil', 'maliyet', 'ayar', 'firma_ayar']),
    sistemRolu(3, 'moderator', ['katalog', 'magaza'], ['gor', 'ekle', 'degistir']),
    sistemRolu(4, 'warehouse', ['stok'], ['gor', 'ekle', 'degistir', 'ayar']),
    sistemRolu(5, 'sales', ['satis', 'cari', 'servis'], ['gor', 'ekle', 'degistir']),
    sistemRolu(6, 'viewer', [], ['gor']),
    sistemRolu(7, 'user', [], []),
    sistemRolu(8, 'muhasebe', ['muhasebe'], ['gor', 'ekle', 'degistir']),
  ]
  const teknisyen: OrnekSatir = { id: rolKimligi(9), tenant_id: kiraci, kod: 'ornek-teknisyen', ad: 'Örnek Teknisyen', sistem: false, moduller: [], eylemler: [] }
  const izin = (alan: string, g: boolean, e: boolean, d: boolean, s: boolean): OrnekSatir => ({ tenant_id: kiraci, rol_id: rolKimligi(9), alan, g, e, d, s })
  return {
    user_profiles: bos ? [] : PROTOTIP_PERSONELI.map((p) => ({ id: kullaniciKimligi(p.n), tenant_id: kiraci, role: p.rol, full_name: p.ad, created_at: `2026-11-0${p.n}T09:00:00Z` })),
    tenant_roles: bos ? sistemRolleri : [...sistemRolleri, teknisyen],
    kullanici_rol: bos ? [] : [{ tenant_id: kiraci, kullanici_id: kullaniciKimligi(3), rol_id: rolKimligi(9) }],
    role_permissions: bos ? [] : [izin('servis', true, true, true, false), izin('stok', true, false, false, false), izin('iade', true, false, false, false)],
  }
}

/** İşlem günlüğü örnek satırları (`admin_audit_log`); uuid ham çıkmasın diye `y_rol` rol kodudur. */
export function kullanicilarOrnekGunluk(kiraci: string, bos: boolean): readonly OrnekSatir[] {
  if (bos) return []
  return [
    { id: 'g-1', tenant_id: kiraci, at: gunOnce(1), actor: kullaniciKimligi(1), table_name: 'user_profiles', row_pk: kullaniciKimligi(2), action: 'role_change', e_role: 'viewer', y_role: 'sales' },
    { id: 'g-2', tenant_id: kiraci, at: gunOnce(2), actor: kullaniciKimligi(1), table_name: 'role_permissions', row_pk: rolKimligi(9), action: 'insert', y_alan: 'servis', y_g: 'true', y_e: 'true', y_d: 'true', y_s: 'false' },
    { id: 'g-3', tenant_id: kiraci, at: gunOnce(3), actor: kullaniciKimligi(1), table_name: 'kullanici_rol', row_pk: kullaniciKimligi(6), action: 'role_insert', y_rol: 'warehouse' },
  ]
}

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
