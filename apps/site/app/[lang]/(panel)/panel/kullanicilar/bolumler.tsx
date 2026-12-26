import type { CSSProperties, ReactNode } from 'react'
import { Button } from '@/components/ds/button/Button'
import { SectionHeading } from '@/components/ds/content/SectionHeading'
import { DataTable, type DataTableHucre, type DataTableSatir, type DataTableSutun } from '@/components/ds/data/DataTable'
import { TextField } from '@/components/ds/form/TextField'
import { eylemAnahtari, gunlukZamani, kisaKimlik, turAnahtari } from '@/lib/panel/kullanicilar/gunluk-gorunum'
import type { GunlukDegeri, GunlukDegisimi, GunlukOkuma } from '@/lib/panel/kullanicilar/gunluk-okuma'
import { GUNLUK_SINIRI, GUNLUK_TABLOLARI } from '@/lib/panel/kullanicilar/gunluk-okuma'
import { MATRIS_SATIRLARI, type Bayrak, firmaKapsami, izinHaritasi, matrisCizimi, matrisRolleri, rolIzni, rolSayilari } from '@/lib/panel/kullanicilar/roller-gorunum'
import type { RolKaydi, RolVerisi } from '@/lib/panel/kullanicilar/roller-okuma'
import { doldur } from '../site-siparisleri/metin-dilden'
import { GunlukTablosu, type GunlukSatiri, RollerTablosu, type RolSatiri, type TabloMetni } from './bolum-tablolari'
import { type KullaniciMetni, gunlukAltYazisi, rolAltYazisi, sistemRolAdi } from './metin-dilden'

/**
 * Panel › Kullanıcılar › Roller, yetki tablosu, işlem günlüğü ve şubeler bölümleri (STS-135 PR-B). SUNUCU bileşenleri, SALT OKUMA: yazma yolu yoktur; prototipte
 * olup henüz yazılamayan her düğme ÇİZİLİR ama devre dışıdır ve "Henüz açık değil" der (sahte başarı yok). Tablolar prototipteki gibi ortak `DataTable`'dır
 * (elle HTML tablo yok). Veri `roller-okuma.ts` ve `gunluk-okuma.ts`'ten gelir; okuma hatası ("yetkisiz", "okunamadı") boş sonuçtan AYRIDIR ve kendi iletisini
 * gösterir. Bölüm iletileri `role="status"`'tur (sayfa düzeyi uyarı `alert` kalır).
 */

const BOLUM: CSSProperties = { display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)' }

export interface BolumOrtak {
  metin: KullaniciMetni
  /** DataTable ve liste kalıbı sözcükleri (`tabloMetniDilden`). */
  tabloMetni: TabloMetni
  dil: 'tr' | 'en'
}

const tabloDili = (dil: 'tr' | 'en'): 'TR' | 'EN' => (dil === 'en' ? 'EN' : 'TR')

function Bildirim({ ileti }: { ileti: string }) {
  return (
    <p role="status" style={{ margin: 0, color: 'hsl(var(--text-body))' }}>
      {ileti}
    </p>
  )
}

/** Devre dışı düğme: gerçek `disabled`, ipucu ve ekran okuyucu için "Henüz açık değil" (sahte başarı yok). */
function KapaliDugme({ metin, children, etiket }: { metin: KullaniciMetni; children: ReactNode; etiket?: string }) {
  return (
    <Button tur="cerceveli" disabled aria-disabled="true" title={metin['pu.henuz-acik-degil']} aria-label={etiket === undefined ? undefined : `${etiket} (${metin['pu.henuz-acik-degil']})`}>
      {children}
    </Button>
  )
}

const ALAN_ANAHTARI = {
  siparis: 'ku.m-siparis',
  lojistik: 'ku.m-lojistik',
  iade: 'ku.m-iade',
  servis: 'ku.m-servis',
  teklif: 'ku.m-teklif',
  kupon: 'ku.m-kupon',
  urun: 'ku.m-urun',
  kategori: 'ku.m-kategori',
  stok: 'ku.m-stok',
  'stok-ayar': 'ku.m-stok-ayar',
  fiyat: 'ku.m-fiyat',
  satinalma: 'ku.m-satinalma',
  fatura: 'ku.m-fatura',
  'site-ayar': 'ku.m-site-ayar',
  icerik: 'ku.m-icerik',
  kullanici: 'ku.m-kullanici',
  denetim: 'ku.m-denetim',
} as const satisfies Readonly<Record<string, keyof KullaniciMetni>>

/** Bölüm adı; tanınmayan kod ham gösterilir. */
function alanAdi(metin: KullaniciMetni, alan: string): string {
  return Object.hasOwn(ALAN_ANAHTARI, alan) ? metin[ALAN_ANAHTARI[alan as keyof typeof ALAN_ANAHTARI]] : alan
}

const KAPSAM_ANAHTARI = {
  super_admin: 'ku.kapsam-super_admin',
  admin: 'ku.kapsam-admin',
  moderator: 'ku.kapsam-moderator',
  warehouse: 'ku.kapsam-warehouse',
  sales: 'ku.kapsam-sales',
  viewer: 'ku.kapsam-viewer',
  user: 'ku.kapsam-user',
  muhasebe: 'sy.ku-kapsam-muhasebe',
} as const satisfies Readonly<Record<string, keyof KullaniciMetni>>

const BAYRAK_ANAHTARI = { e: 'ku.iz-e', d: 'ku.iz-d', s: 'ku.iz-s' } as const satisfies Readonly<Record<Exclude<Bayrak, 'g'>, keyof KullaniciMetni>>

function rolBildirimi(metin: KullaniciMetni, veri: Exclude<RolVerisi, { durum: 'tamam' }>): string {
  return veri.durum === 'yetkisiz' ? metin['sy.ku-roller-yetkisiz'] : metin['sy.ku-roller-olculemedi']
}

/* ───────────────────────────── Roller ───────────────────────────── */

export function RollerBolumu({ metin, tabloMetni, dil, veri, kullanicilar, kesildi }: BolumOrtak & { veri: RolVerisi; kullanicilar: readonly { id: string; rol: string }[]; kesildi: boolean }) {
  // Alt yazı prototipin metnidir; sistem rolü sayısı metindeki sabit sayı yerine VERİDEKİ gerçek sayıdır.
  const alt = veri.durum === 'tamam' ? rolAltYazisi(metin, veri.roller.filter((r) => r.sistem).length) : metin['ku.roller-alt']
  return (
    <section data-roller="" aria-labelledby="ku-roller-baslik" style={BOLUM}>
      <SectionHeading baslik={metin['ku.roller']} alt={alt} id="ku-roller-baslik" sag={<KapaliDugme metin={metin}>{metin['ku.rol-ekle']}</KapaliDugme>} />
      {veri.durum !== 'tamam' ? <Bildirim ileti={rolBildirimi(metin, veri)} /> : <RollerDuzeni metin={metin} tabloMetni={tabloMetni} dil={dil} veri={veri} kullanicilar={kullanicilar} kesildi={kesildi} />}
    </section>
  )
}

function kapsamYazisi(metin: KullaniciMetni, rol: RolKaydi, veri: Extract<RolVerisi, { durum: 'tamam' }>): string {
  if (rol.sistem) return Object.hasOwn(KAPSAM_ANAHTARI, rol.kod) ? metin[KAPSAM_ANAHTARI[rol.kod as keyof typeof KAPSAM_ANAHTARI]] : '—'
  if (veri.izinOkunamadi) return metin['sy.ku-okunamadi']
  const k = firmaKapsami(rol.id, veri.izinler)
  const ad = (liste: readonly string[]): string => liste.map((a) => alanAdi(metin, a)).join(', ')
  const parcalar = [k.yazar.length > 0 ? doldur(metin['ku.oz-yazar'], { l: ad(k.yazar) }) : '', k.okur.length > 0 ? doldur(metin['ku.oz-okur'], { l: ad(k.okur) }) : ''].filter((p) => p !== '')
  return parcalar.length > 0 ? parcalar.join(' · ') : metin['ku.oz-bos']
}

/**
 * Bir rolün alan bazlı kapsam özeti (hızlı bakış "Modül yetkileri"): yetki tablosuyla AYNI kaynaktan (`rolIzni`: sistem rolü `tenant_roles`, firma rolü `role_permissions`).
 * Yazan alanlar "Yazar: ...", yalnız okuyanlar "Okur: ..."; hiçbiri yoksa "Yetki yok" özeti. Firma rolünün satırları okunamadıysa "Okunamadı" (boş yetki gibi sunulmaz).
 */
export function turetilmisKapsam(metin: KullaniciMetni, rol: RolKaydi, veri: Extract<RolVerisi, { durum: 'tamam' }>): string {
  if (!rol.sistem && veri.izinOkunamadi) return metin['sy.ku-okunamadi']
  const harita = izinHaritasi(veri.izinler)
  const yazar: string[] = []
  const okur: string[] = []
  for (const s of MATRIS_SATIRLARI) {
    if (!s.acik) continue
    const c = matrisCizimi(rolIzni(rol, s.alan, harita))
    if (c.tur === 'yazar' || c.tur === 'kismi') yazar.push(alanAdi(metin, s.alan))
    else if (c.tur === 'okur') okur.push(alanAdi(metin, s.alan))
  }
  const parcalar = [yazar.length > 0 ? doldur(metin['ku.oz-yazar'], { l: yazar.join(', ') }) : '', okur.length > 0 ? doldur(metin['ku.oz-okur'], { l: okur.join(', ') }) : ''].filter((p) => p !== '')
  return parcalar.length > 0 ? parcalar.join(' · ') : metin['ku.oz-bos']
}

function RollerDuzeni({ metin, tabloMetni, dil, veri, kullanicilar, kesildi }: BolumOrtak & { veri: Extract<RolVerisi, { durum: 'tamam' }>; kullanicilar: readonly { id: string; rol: string }[]; kesildi: boolean }) {
  // Sayı: `undefined` = sayılmaz (müşteri rolü bu ekranın dışındadır: "–"), `null` = atamalar okunamadı, sayı = listelenen personel (geçerli rol: atanmış rol, yoksa profil rolü kodlu sistem rolü).
  const sayilar = rolSayilari(veri.roller, kullanicilar, veri.atamalar, veri.atamaOkunamadi)
  const satirlar: RolSatiri[] = veri.roller.map((r) => {
    const n = sayilar.get(r.id)
    return {
      id: r.id,
      kod: r.kod,
      sistem: r.sistem,
      ad: r.sistem ? sistemRolAdi(metin, r.kod) : r.ad,
      tur: r.sistem ? metin['ku.tur-sistem'] : metin['ku.tur-firma'],
      kapsam: kapsamYazisi(metin, r, veri),
      n: n === undefined ? '–' : n === null ? metin['sy.ku-okunamadi'] : `${n}${kesildi ? '+' : ''}`,
    }
  })
  return (
    <>
      <RollerTablosu
        satirlar={satirlar}
        baslik={{ rol: metin['ku.s-rol'], tur: metin['ku.s-tur'], kapsam: metin['ku.s-kapsam'], kisi: metin['ku.s-kisi'] }}
        etiket={metin['ku.roller']}
        eylemAdlari={{ kopya: metin['ku.r-kopya'], duzenle: metin['ku.r-duzenle'], sil: metin['ku.r-sil'], esik: metin['ku.e-esik'] }}
        tabloMetni={tabloMetni}
        dil={tabloDili(dil)}
      />
      {veri.atamaOkunamadi ? <Bildirim ileti={metin['sy.ku-atama-okunamadi']} /> : null}
      {veri.izinOkunamadi ? <Bildirim ileti={metin['sy.ku-izin-okunamadi']} /> : null}
    </>
  )
}

/* ───────────────────────────── Yetki tablosu ───────────────────────────── */

export function YetkiMatrisiBolumu({ metin, tabloMetni, dil, veri }: BolumOrtak & { veri: RolVerisi }) {
  return (
    <section data-matris="" aria-labelledby="ku-matris-baslik" style={BOLUM}>
      <SectionHeading baslik={metin['ku.matris']} alt={metin['ku.matris-alt']} id="ku-matris-baslik" sag={<KapaliDugme metin={metin}>{metin['ku.matris-indir']}</KapaliDugme>} />
      {veri.durum !== 'tamam' ? <Bildirim ileti={rolBildirimi(metin, veri)} /> : <MatrisDuzeni metin={metin} tabloMetni={tabloMetni} dil={dil} veri={veri} />}
    </section>
  )
}

/** Prototip hücresi (mantik:32): yok "–"; yalnız okur soluk "Okur" rozeti; üçü de "Yazar" rozeti; kısmi yazmada "Okur" + altında "ekler, değiştirir". */
function hucreGorunumu(metin: KullaniciMetni, izin: ReturnType<typeof matrisCizimi>): DataTableHucre {
  switch (izin.tur) {
    case 'yok':
      return '–'
    case 'okur':
      return { rozetler: [{ ad: metin['ku.okur'], sinif: 'soluk' }] }
    case 'yazar':
      return { rozetler: [{ ad: metin['ku.yazar'], sinif: 'nesnel' }] }
    case 'kismi':
      return { ana: metin['ku.okur'], alt: izin.bayraklar.map((b) => metin[BAYRAK_ANAHTARI[b]].toLocaleLowerCase('tr')).join(', ') }
  }
}

function MatrisDuzeni({ metin, tabloMetni, dil, veri }: BolumOrtak & { veri: Extract<RolVerisi, { durum: 'tamam' }> }) {
  // Sütunlar bütün panel rolleridir (prototip): sistem rolleri `tenant_roles.moduller/eylemler`'den, firma rolleri `role_permissions`'tan türer (tek kaynak veritabanı).
  // Firma rollerinin satırları okunamadıysa yalnız sistem sütunları çizilir ve ayrı ileti yazılır (okunamayan veri "yok" gibi sunulmaz).
  const roller = matrisRolleri(veri.roller).filter((r) => r.sistem || !veri.izinOkunamadi)
  const harita = izinHaritasi(veri.izinler)
  const sutunlar: DataTableSutun[] = [{ id: 'modul', ad: metin['ku.s-modul'] }, ...roller.map((r) => ({ id: r.id, ad: r.sistem ? sistemRolAdi(metin, r.kod) : r.ad, genislik: 'var(--sutun-kisa)' }))]
  const satirlar: DataTableSatir[] = MATRIS_SATIRLARI.map((s) => {
    const hucreler: Record<string, DataTableHucre> = { modul: alanAdi(metin, s.alan) }
    for (const r of roller) hucreler[r.id] = s.acik ? hucreGorunumu(metin, matrisCizimi(rolIzni(r, s.alan, harita))) : metin['pu.henuz-acik-degil']
    return { id: s.alan, hucreler, soluk: !s.acik }
  })
  return (
    <>
      {veri.izinOkunamadi ? <Bildirim ileti={metin['sy.ku-izin-okunamadi']} /> : null}
      <DataTable etiket={metin['ku.matris']} sutunAnahtar="ku-matris" sutunlar={sutunlar} satirlar={satirlar} metin={tabloMetni} dil={tabloDili(dil)} />
    </>
  )
}

/* ───────────────────────────── İşlem günlüğü ───────────────────────────── */

/** Alan değeri çizimi: rol kodları ve bölüm kodları adlanır, öteki değerler (boolean, kimlik) ham; boş "—". */
function degerYazisi(metin: KullaniciMetni, alan: GunlukDegisimi['alan'], deger: GunlukDegeri): string {
  if (deger === null) return '—'
  if (typeof deger !== 'string') return metin['sy.ku-g-gizlendi']
  if (alan === 'role' || alan === 'rol') return sistemRolAdi(metin, deger)
  if (alan === 'alan') return alanAdi(metin, deger)
  return deger
}

function degisimYazisi(metin: KullaniciMetni, d: GunlukDegisimi): string {
  return `${d.alan}: ${degerYazisi(metin, d.alan, d.eski)} → ${degerYazisi(metin, d.alan, d.yeni)}`
}

/** Yetki tablosu dışı satırda Eski → yeni sütunu değer YAZMAZ: işlemin türü (oluşturdu / değiştirdi / sildi), İşlem sütunuyla aynı metinse boş. */
function turYazisi(metin: KullaniciMetni, eylem: string | null, islem: string): string | null {
  if (eylem === null) return null
  const t = turAnahtari(eylem)
  if (t === null) return null
  return metin[t] === islem ? null : metin[t]
}

/** Tanınan yetki tablolarının okunur adı (prototip "Kayıt" alt satırı); tanınmayan teknik ad ham kalır. */
function tabloAdi(metin: KullaniciMetni, tablo: string | null): string {
  switch (tablo) {
    case 'user_profiles':
      return metin['ku.kullanicilar']
    case 'role_permissions':
      return metin['ku.matris']
    case 'kullanici_rol':
    case 'tenant_roles':
      return metin['ku.roller']
    default:
      return tablo ?? '—'
  }
}

/** `rolYetkisiz`: rol listesi okuması yetkisiz döndü; günlük BOŞKEN boşluk "kayıt yok" değil yetkisiz sayılır (sessiz RLS reddi). */
export function IslemGunlugu({ metin, tabloMetni, dil, okuma, adlar, benimId, rolYetkisiz = false }: BolumOrtak & { okuma: GunlukOkuma; adlar: ReadonlyMap<string, string | null>; benimId: string | null; rolYetkisiz?: boolean }) {
  const kim = (actor: string | null): string => {
    // actor NULL = BİLİNMİYOR (DB işlevleri "sistem" DEMEZ).
    if (actor === null) return metin['sy.ku-g-bilinmiyor']
    const ad = adlar.get(actor) ?? kisaKimlik(actor)
    return actor === benimId ? `${ad} (${metin['ku.ben']})` : ad
  }
  return (
    <section data-islem-gunlugu="" aria-labelledby="ku-gunluk-baslik" style={BOLUM}>
      <SectionHeading baslik={metin['ku.gunluk-b']} alt={gunlukAltYazisi(metin)} id="ku-gunluk-baslik" />
      {okuma.durum === 'yetkisiz' ? (
        <Bildirim ileti={metin['sy.ku-gunluk-yetkisiz']} />
      ) : okuma.durum === 'olculemedi' ? (
        <Bildirim ileti={metin['sy.ku-gunluk-olculemedi']} />
      ) : okuma.kayitlar.length === 0 ? (
        <Bildirim ileti={rolYetkisiz ? metin['sy.ku-gunluk-yetkisiz'] : metin['ku.g-bos']} />
      ) : (
        <>
          {okuma.kesildi ? <Bildirim ileti={doldur(metin['sy.ku-gunluk-n'], { n: GUNLUK_SINIRI })} /> : null}
          <GunlukTablosu
            satirlar={okuma.kayitlar.map((k): GunlukSatiri => {
              const anahtar = k.eylem === null ? null : eylemAnahtari(k.eylem)
              // Bilinmeyen eylem ham yazılmaz: "Diğer"; teknik ada uymayan eylem "—".
              const islem = k.eylem === null ? '—' : anahtar === null ? metin['t.diger-2'] : metin[anahtar]
              const yetkiTablosu = k.tablo !== null && (GUNLUK_TABLOLARI as readonly string[]).includes(k.tablo)
              const tur = yetkiTablosu ? null : turYazisi(metin, k.eylem, islem)
              return {
                id: k.id,
                zaman: gunlukZamani(k.at),
                kim: kim(k.actor),
                kayit: { ana: k.satirVar && k.satir !== null ? kisaKimlik(k.satir) : '—', alt: tabloAdi(metin, k.tablo) },
                ne: islem,
                deg: k.degisimler.length > 0 ? k.degisimler.map((d) => degisimYazisi(metin, d)).join(' · ') : tur,
              }
            })}
            baslik={{ tarih: metin['ek.c-tarih'], kim: metin['ku.g-kim'], kayit: metin['ku.g-kayit'], ne: metin['ku.g-ne'], deg: metin['ku.g-deg'] }}
            etiket={metin['ku.gunluk-b']}
            kimSecimi={{ baslik: metin['ku.g-kim'], hepsi: metin['pf.g-hepsi'] }}
            csv={{ ad: metin['ek.csv'], ipucu: metin['pu.henuz-acik-degil'] }}
            tabloMetni={tabloMetni}
            dil={tabloDili(dil)}
          />
        </>
      )}
    </section>
  )
}

/* ───────────────────────────── Şubeler (KR-12) ───────────────────────────── */

/**
 * Şubeler ve departmanlar (prototip `sb.*`): veride şube tablosu YOKTUR, bu yüzden bölüm tamamen KAPALI çizilir: boş tablo, kapalı "Ekle" ve kapalı Departmanlar
 * alanı; her biri "Henüz açık değil" der (sahte kayıt ve sahte başarı yok).
 */
export function SubelerBolumu({ metin, tabloMetni, dil }: BolumOrtak) {
  const sutunlar: DataTableSutun[] = [
    { id: 'ad', ad: metin['sb.c-ad'] },
    { id: 'adres', ad: metin['sb.c-adres'] },
    { id: 'depo', ad: metin['sb.c-depo'] },
    { id: 'kisi', ad: metin['sb.c-kisi'], hiza: 'sag', genislik: 'var(--sutun-kisa)' },
  ]
  return (
    <section data-subeler="" aria-labelledby="ku-subeler-baslik" style={BOLUM}>
      <SectionHeading baslik={metin['sb.baslik']} alt={metin['sb.alt']} id="ku-subeler-baslik" sag={<KapaliDugme metin={metin}>{metin['sb.ekle']}</KapaliDugme>} />
      <DataTable etiket={metin['sb.baslik']} sutunAnahtar="subeler" sutunlar={sutunlar} satirlar={[]} bos={metin['sb.bos']} metin={tabloMetni} dil={tabloDili(dil)} />
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: 'var(--bosluk-12)' }}>
        <TextField etiket={metin['sb.dep']} deger="" disabled aciklama={`${metin['sb.dep-ac']} ${metin['pu.henuz-acik-degil']}`} />
        <KapaliDugme metin={metin}>{metin['sb.dep-kaydet']}</KapaliDugme>
      </div>
    </section>
  )
}
