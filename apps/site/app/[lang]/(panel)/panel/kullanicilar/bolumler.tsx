import type { CSSProperties, ReactNode } from 'react'
import { Button } from '@/components/ds/button/Button'
import { SectionHeading } from '@/components/ds/content/SectionHeading'
import { type DataTableHucre, type DataTableSatir, type DataTableSutun } from '@/components/ds/data/DataTable'
import { TextField } from '@/components/ds/form/TextField'
import { eylemAnahtari, gunlukZamani, kisaKimlik, turAnahtari } from '@/lib/panel/kullanicilar/gunluk-gorunum'
import type { GunlukDegeri, GunlukDegisimi, GunlukOkuma } from '@/lib/panel/kullanicilar/gunluk-okuma'
import { GUNLUK_SINIRI, GUNLUK_TABLOLARI } from '@/lib/panel/kullanicilar/gunluk-okuma'
import { MATRIS_SATIRLARI, type Bayrak, type MatrisOrnegi, firmaKapsami, izinHaritasi, matrisCizimi, matrisRolleri, rolIzni, rolSayilari, rolTablosuSirasi } from '@/lib/panel/kullanicilar/roller-gorunum'
import type { RolKaydi, RolVerisi } from '@/lib/panel/kullanicilar/roller-okuma'
import { doldur } from '../site-siparisleri/metin-dilden'
import { type DavetSatiri, DavetTablosu, GunlukTablosu, type GunlukSatiri, MatrisBasligi, MatrisTablosu, RollerTablosu, type RolSatiri, SubeTablosu, type SubeSatiri, type TabloMetni } from './bolum-tablolari'
import { RolEylemleri } from './rol-eylemleri'
import { type KullaniciMetni, gunlukAltYazisi, rolAltYazisi, sistemRolAdi } from './metin-dilden'

/**
 * Panel › Kullanıcılar › Roller, yetki tablosu, işlem günlüğü ve şubeler bölümleri (STS-135 PR-B). SUNUCU bileşenleri, SALT OKUMA: yazma yolu yoktur; prototipte
 * olup henüz yazılamayan her düğme ÇİZİLİR ama devre dışıdır ve "Henüz açık değil" der (sahte başarı yok). Tablolar prototipteki gibi ortak `DataTable`'dır
 * (elle HTML tablo yok). Veri `roller-okuma.ts` ve `gunluk-okuma.ts`'ten gelir; okuma hatası ("yetkisiz", "okunamadı") boş sonuçtan AYRIDIR ve kendi iletisini
 * gösterir. Bölüm iletileri `role="status"`'tur (sayfa düzeyi uyarı `alert` kalır).
 */

const BOLUM: CSSProperties = { display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)' }

/** Bölüm alt yazısı (prototip: başlığın altında AYRI paragraf, en çok 72 karakter, 13/1.5, gövde rengi). Günlük ve Şubeler başlığın kendi `alt`ını kullanır (prototip öyle). */
export function BolumAltYazisi({ children }: { children: ReactNode }) {
  return <p style={{ margin: 0, maxWidth: '72ch', fontSize: 'var(--size-body-small)', lineHeight: 1.5, color: 'hsl(var(--text-body))', textWrap: 'pretty' }}>{children}</p>
}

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
export function KapaliDugme({ metin, children, etiket, tur = 'cerceveli' }: { metin: KullaniciMetni; children: ReactNode; etiket?: string; tur?: 'cerceveli' | 'sade' }) {
  return (
    <Button tur={tur} disabled aria-disabled="true" title={metin['pu.henuz-acik-degil']} aria-label={etiket === undefined ? undefined : `${etiket} (${metin['pu.henuz-acik-degil']})`}>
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

/** Prototip `DEGISKEN` (moduller.js): kapsamı ilerideki sürümde genişleyebilen sistem rolleri; adın yanında " *", kapsam alt satırında açıklama. */
const DEGISKEN_ROLLER: readonly string[] = ['moderator', 'viewer']
const DEGISEBILIR_ISARETI = ' *'
const degisebilirMi = (r: RolKaydi): boolean => r.sistem && DEGISKEN_ROLLER.includes(r.kod)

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
      <style>{ROLLER_AD_KIRMA_CSS}</style>
      <SectionHeading baslik={metin['ku.roller']} id="ku-roller-baslik" />
      <BolumAltYazisi>{alt}</BolumAltYazisi>
      {/* Prototip (T:19, `rOneri`): Rol ekle ve iki hazır rol önerisi (Teknisyen, Muhasebeci) alt yazının altında, tabloyla başlık arasında. Rol yazma yolu yok: düğmeler
          prototipteki gibi etkin görünür, basılınca "Henüz açık değil" der (OPS kararı 12-27). */}
      <RolEylemleri
        henuzAcik={metin['pu.henuz-acik-degil']}
        rolEkle={metin['ku.rol-ekle']}
        oneriler={[doldur(metin['ku.oneri'], { ad: metin['ku.oneri-teknisyen'] }), doldur(metin['ku.oneri'], { ad: metin['ku.oneri-muhasebe'] })]}
      />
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
 * Hızlı bakış "Modül yetkileri" bölümü (prototip mantik:28): bir rolün her bölümdeki yetkisi, yetki tablosuyla AYNI kaynaktan (`rolIzni`: sistem rolü `tenant_roles`,
 * firma rolü `role_permissions`). Tam yetki "Tam yetki", hiçbiri "Yetki yok", ötesi açık bayraklar "Görür · Ekler". Veride karşılığı olmayan üç satır (içerik,
 * kullanıcı, denetim) yazılmaz. Firma rolünün satırları okunamadıysa `null` (boş yetki gibi sunulmaz; çağıran "Henüz açık değil" yazar).
 */
export function modulYetkileri(metin: KullaniciMetni, rol: RolKaydi, veri: Extract<RolVerisi, { durum: 'tamam' }>): readonly { ad: string; deger: string }[] | null {
  if (!rol.sistem && veri.izinOkunamadi) return null
  const harita = izinHaritasi(veri.izinler)
  return MATRIS_SATIRLARI.filter((s) => s.acik).map((s) => {
    const c = matrisCizimi(rolIzni(rol, s.alan, harita))
    const deger = c.tur === 'yok' ? metin['ku.bk-yok'] : c.tur === 'yazar' ? metin['ku.bk-tam'] : c.tur === 'okur' ? metin['ku.iz-g'] : [metin['ku.iz-g'], ...c.bayraklar.map((b) => metin[BAYRAK_ANAHTARI[b]])].join(' · ')
    return { ad: alanAdi(metin, s.alan), deger }
  })
}

function RollerDuzeni({ metin, tabloMetni, dil, veri, kullanicilar, kesildi }: BolumOrtak & { veri: Extract<RolVerisi, { durum: 'tamam' }>; kullanicilar: readonly { id: string; rol: string }[]; kesildi: boolean }) {
  // Sayı: `undefined` = sayılmaz (müşteri rolü bu ekranın dışındadır: "–"), `null` = atamalar okunamadı, sayı = listelenen personel (geçerli rol: atanmış rol, yoksa profil rolü kodlu sistem rolü).
  const sayilar = rolSayilari(veri.roller, kullanicilar, veri.atamalar, veri.atamaOkunamadi)
  const satirlar: RolSatiri[] = rolTablosuSirasi(veri.roller).map((r) => {
    const n = sayilar.get(r.id)
    return {
      id: r.id,
      kod: r.kod,
      sistem: r.sistem,
      ad: (r.sistem ? sistemRolAdi(metin, r.kod) : r.ad) + (degisebilirMi(r) ? DEGISEBILIR_ISARETI : ''),
      tur: r.sistem ? metin['ku.tur-sistem'] : metin['ku.tur-firma'],
      kapsam: kapsamYazisi(metin, r, veri),
      kapsamAlt: degisebilirMi(r) ? metin['ku.degisebilir-ac'] : undefined,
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
        henuzAcik={metin['pu.henuz-acik-degil']}
        tabloMetni={tabloMetni}
        dil={tabloDili(dil)}
      />
      {veri.atamaOkunamadi ? <Bildirim ileti={metin['sy.ku-atama-okunamadi']} /> : null}
      {veri.izinOkunamadi ? <Bildirim ileti={metin['sy.ku-izin-okunamadi']} /> : null}
    </>
  )
}

/* ───────────────────────────── Yetki tablosu ───────────────────────────── */

/** Yetki tablosu kapsamlı kural (dışa aktarılır: sınav aynı metni okur). */
export const MATRIS_ALT_SATIR_CSS = '[data-matris] .vh-tablo-iki{line-height:1.3}[data-matris] .vh-tablo-alt{color:hsl(var(--text-body))}'

/**
 * Uzun sistem rol adı ("Muhasebeci (müşavir)", gerçek verideki yedinci sistem rolü) tam okunur; sütun genişlikleri DEĞİŞMEZ. Ortak `DataTable` rol adı düğmesine ve başlık
 * hücresine satır içi `white-space: nowrap` (düğmede ayrıca `text-overflow: ellipsis`) koyar: 1604 genişlikte düğme 104 px, metin 115 px ("Muhasebeci (müşav…") ve başlık 112 px
 * sütuna sığmayıp sağ kenarda kesilerek tabloyu 7 px yatay kaydırıyordu. Satır içi kural yalnız `!important` ile ezilir; kural bu bölüme kapsanır (kalıp ve üretilmiş token
 * dosyasına dokunulmaz). Ad iki satıra kırılır, `anywhere` tek sözcüğün (ör. çok uzun firma rolü adı) dar sütundan taşmasını da önler. Prototipin `DataTable`ı da
 * rol düğmesine ve başlığa `nowrap` koyar (ad düğmesinde `overflow: hidden`): prototipte de kesik (kalıp kodundan okundu); iki satıra kırmak bilinçli sapmadır.
 */
export const ROLLER_AD_KIRMA_CSS = '[data-roller] tbody td:first-child button{white-space:normal!important;text-overflow:clip!important;overflow-wrap:anywhere;padding-block:2px!important;line-height:1.3}'
export const MATRIS_BASLIK_KIRMA_CSS = '[data-matris] th{white-space:normal!important;overflow-wrap:anywhere}'

export function YetkiMatrisiBolumu({ metin, tabloMetni, dil, veri, ornek }: BolumOrtak & { veri: RolVerisi; ornek?: MatrisOrnegi }) {
  return (
    <section data-matris="" aria-labelledby="ku-matris-baslik" style={BOLUM}>
      {/* Kısmi hücrenin alt satırı prototipte gövde rengi ve 1,3 satır aralığı (Tasarım ölçümü, STS-135); üretilmiş token dosyasına dokunulmaz, kural bu bölüme kapsanır. */}
      <style>{MATRIS_ALT_SATIR_CSS}</style>
      <style>{MATRIS_BASLIK_KIRMA_CSS}</style>
      {veri.durum !== 'tamam' ? (
        <>
          <SectionHeading baslik={metin['ku.matris']} id="ku-matris-baslik" sag={<KapaliDugme metin={metin}>{metin['ku.matris-indir']}</KapaliDugme>} />
          <BolumAltYazisi>{metin['ku.matris-alt']}</BolumAltYazisi>
          <Bildirim ileti={rolBildirimi(metin, veri)} />
        </>
      ) : (
        <MatrisDuzeni metin={metin} tabloMetni={tabloMetni} dil={dil} veri={veri} ornek={ornek} />
      )}
    </section>
  )
}

/**
 * Prototip hücresi (mantik:32): yok "–"; yalnız okur soluk "Okur" rozeti; üçü de "Yazar" rozeti; kısmi yazmada "Okur" + altında "ekler, değiştirir".
 * Rozetler `otomatik` kalır (panelin yeni görünümünde dolu hap; prototip Badge'i `data-gorsel="2"` + `data-panel-shell` altında aynı hapı çizer, `moduller.js:86` varsayılanı açıktır). Kısmi hücre `{ ana, alt }` DEĞİL `rozetler(duz) + alt` biçimidir:
 * `{ ana, alt }` hücresinde `alt` dar sütunda sarılır ve `max-height: 1.3em` ile kırpılır, ama satır yüksekliğini büyütmez; ikinci ve üçüncü satır alttaki satırın
 * üstüne biner (STS-135: Kuponlar, Ürünler, Kategoriler, Stok, Teklifler, Servis, İadeler). `rozetler + alt` iki satırı tek satır tutar (`white-space: nowrap`, kırpma yok), satır içerikle büyür.
 * "Okur" düz yazıdır (`duz`, prototipteki gibi rozetsiz); `Yazar` yazılmaz: açık eylemler tek tek sayılır, yetki olduğundan geniş gösterilmez.
 */
function hucreGorunumu(metin: KullaniciMetni, izin: ReturnType<typeof matrisCizimi>): DataTableHucre {
  switch (izin.tur) {
    case 'yok':
      return '–'
    case 'okur':
      return { rozetler: [{ ad: metin['ku.okur'], sinif: 'soluk' }] }
    case 'yazar':
      return { rozetler: [{ ad: metin['ku.yazar'], sinif: 'nesnel' }] }
    case 'kismi':
      return { rozetler: [{ ad: metin['ku.okur'], duz: true }], alt: izin.bayraklar.map((b) => metin[BAYRAK_ANAHTARI[b]].toLocaleLowerCase('tr')).join(', ') }
  }
}

/** CSV hücresi (prototip indirme): rozet adı; kısmi yazmada "Okur (ekler, değiştirir)". */
function hucreMetni(metin: KullaniciMetni, izin: ReturnType<typeof matrisCizimi>): string {
  switch (izin.tur) {
    case 'yok':
      return '–'
    case 'okur':
      return metin['ku.okur']
    case 'yazar':
      return metin['ku.yazar']
    case 'kismi':
      return `${metin['ku.okur']} (${izin.bayraklar.map((b) => metin[BAYRAK_ANAHTARI[b]].toLocaleLowerCase('tr')).join(', ')})`
  }
}

function MatrisDuzeni({ metin, tabloMetni, dil, veri, ornek }: BolumOrtak & { veri: Extract<RolVerisi, { durum: 'tamam' }>; ornek?: MatrisOrnegi }) {
  // Sütunlar bütün panel rolleridir (prototip): sistem rolleri `tenant_roles.moduller/eylemler`'den, firma rolleri `role_permissions`'tan türer (tek kaynak veritabanı).
  // Firma rollerinin satırları okunamadıysa yalnız sistem sütunları çizilir ve ayrı ileti yazılır (okunamayan veri "yok" gibi sunulmaz).
  const roller = matrisRolleri(veri.roller).filter((r) => r.sistem || !veri.izinOkunamadi)
  const harita = izinHaritasi(veri.izinler)
  const rolAdlari = roller.map((r) => (r.sistem ? sistemRolAdi(metin, r.kod) : r.ad) + (degisebilirMi(r) ? DEGISEBILIR_ISARETI : ''))
  // Rol sütunu `--sutun-orta`: kısmi hücrenin alt satırı ("ekler, değiştirir") tek satır yazılır ve en az bu genişliği ister; 80 px'te taşıyordu. Sabit düzen: sütun genişliği içeriğe göre değişmez.
  const sutunlar: DataTableSutun[] = [{ id: 'modul', ad: metin['ku.s-modul'] }, ...roller.map((r, i) => ({ id: r.id, ad: rolAdlari[i] ?? r.kod, genislik: 'var(--sutun-orta)' }))]
  const csvSatirlari: string[][] = []
  const satirlar: DataTableSatir[] = MATRIS_SATIRLARI.map((s) => {
    const hucreler: Record<string, DataTableHucre> = { modul: alanAdi(metin, s.alan) }
    const csv: string[] = [alanAdi(metin, s.alan)]
    for (const r of roller) {
      // Hazır hücre değerleri (yalnız ölçüm örneği): sistem rolü hücresi oradan okunur, veride karşılığı olmayan satır da o değerle çizilir.
      const hazir = ornek !== undefined && r.sistem ? ornek[s.alan]?.[r.kod] : undefined
      const cizim: ReturnType<typeof matrisCizimi> = ornek !== undefined && r.sistem ? { tur: hazir ?? 'yok' } : matrisCizimi(rolIzni(r, s.alan, harita))
      const goster = s.acik || (ornek?.[s.alan] !== undefined && r.sistem)
      // Veride karşılığı olmayan satır: prototipte hücre BOŞ (yazı yok); bilgi CSV'de ve soluk satırda kalır.
      hucreler[r.id] = goster ? hucreGorunumu(metin, cizim) : ''
      csv.push(goster ? hucreMetni(metin, cizim) : metin['pu.henuz-acik-degil'])
    }
    csvSatirlari.push(csv)
    return { id: s.alan, hucreler, soluk: !s.acik && ornek?.[s.alan] === undefined }
  })
  return (
    <>
      {/* Matris verisi okunduysa CSV gerçekten iner (kişisel veri yok: rol ve bölüm adları); okunamadıysa düğme kapalı kalır. */}
      <MatrisBasligi baslik={metin['ku.matris']} id="ku-matris-baslik" ad={metin['ku.matris-indir']} veri={{ sutunlar: sutunlar.map((s) => s.ad), satirlar: csvSatirlari }} />
      <BolumAltYazisi>{metin['ku.matris-alt']}</BolumAltYazisi>
      {veri.izinOkunamadi ? <Bildirim ileti={metin['sy.ku-izin-okunamadi']} /> : null}
      <MatrisTablosu etiket={metin['ku.matris']} sutunlar={sutunlar} satirlar={satirlar} tabloMetni={tabloMetni} dil={tabloDili(dil)} />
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
 * Şubeler ve departmanlar (prototip `sb.*`, T:25): bölüm şube verisi OLSA DA OLMASA DA çizilir (prototipte şube listesi boşken de tablo, alanlar, Ekle ve Departmanlar
 * görünür). Sitede şube tablosu yoktur (çağıran `[]` verir): tablo "Şube tanımlı değil (tek şube)." der. Yazma yolu olmadığından Kaldır, alanlar, Ekle ve Kaydet
 * KAPALIDIR. Varsayılan depo alanı kapalı metin alanıdır (DS `SelectField`te devre dışı kipi yok; seçilecek depo listesi de okunmaz).
 */
export function SubelerBolumu({ metin, tabloMetni, dil, subeler }: BolumOrtak & { subeler: readonly SubeSatiri[] }) {
  const HAD = metin['pu.henuz-acik-degil']
  return (
    <section data-subeler="" aria-labelledby="ku-subeler-baslik" style={BOLUM}>
      <SectionHeading baslik={metin['sb.baslik']} alt={metin['sb.alt']} id="ku-subeler-baslik" />
      <SubeTablosu
        satirlar={subeler}
        basliklar={{ ad: metin['sb.c-ad'], adres: metin['sb.c-adres'], depo: metin['sb.c-depo'], kisi: metin['sb.c-kisi'] }}
        etiket={metin['sb.baslik']}
        kaldirAd={`${metin['sb.kaldir']} (${HAD})`}
        bos={metin['sb.bos']}
        tabloMetni={tabloMetni}
        dil={tabloDili(dil)}
      />
      {/* Prototip (T:25): ad, adres, varsayılan depo ve Ekle tek satırda; Departmanlar ve Kaydet ikinci satırda. Alan genişlikleri `--alan-sayi`, `--alan-metin`, `--alan-genis`. */}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: 'var(--bosluk-8) var(--bosluk-12)' }}>
        <span style={{ flex: '1 1 var(--alan-sayi)', minWidth: 0 }}>
          <TextField etiket={metin['sb.c-ad']} deger="" disabled />
        </span>
        <span style={{ flex: '1 1 var(--alan-metin)', minWidth: 0 }}>
          <TextField etiket={metin['sb.c-adres']} deger="" disabled />
        </span>
        <span style={{ flex: '1 1 var(--alan-sayi)', minWidth: 0 }}>
          <TextField etiket={metin['sb.c-depo']} deger="" disabled />
        </span>
        <KapaliDugme metin={metin}>{metin['sb.ekle']}</KapaliDugme>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: 'var(--bosluk-8) var(--bosluk-12)' }}>
        <span style={{ flex: '1 1 var(--alan-genis, 480px)', minWidth: 0 }}>
          <TextField etiket={metin['sb.dep']} deger="" disabled aciklama={metin['sb.dep-ac']} />
        </span>
        <KapaliDugme metin={metin}>{metin['sb.dep-kaydet']}</KapaliDugme>
      </div>
    </section>
  )
}

/* ───────────────────────────── Bekleyen davetler ───────────────────────────── */

/** Bekleyen davetler (prototip T:18 `dVar`): davet yoksa bölüm çizilmez. Sitede davet verisi yoktur (çağıran `[]` verir); veri gelirse satır eylemleri KAPALI çizilir. */
export function DavetlerBolumu({ metin, tabloMetni, dil, davetler }: BolumOrtak & { davetler: readonly DavetSatiri[] }) {
  if (davetler.length === 0) return null
  const HAD = metin['pu.henuz-acik-degil']
  // Prototip (mantik:83): başlık "Davetler (n)" = `ku.davetler-n` {n} ile; n gösterilen davet sayısıdır.
  const baslik = metin['ku.davetler-n'].split('{n}').join(String(davetler.length))
  return (
    <section data-davetler="" aria-labelledby="ku-davetler-baslik" style={BOLUM}>
      <SectionHeading baslik={baslik} id="ku-davetler-baslik" />
      <BolumAltYazisi>{metin['ku.davetler-alt']}</BolumAltYazisi>
      <DavetTablosu
        satirlar={davetler}
        basliklar={{ kim: metin['ku.s-kim'], rol: metin['ku.s-rol'], gonderildi: metin['ku.s-gonderildi'], durum: metin['ku.s-durum'] }}
        etiket={baslik}
        henuzAcik={HAD}
        eylemAdlari={{ yeniden: `${metin['ku.e-yeniden']} (${HAD})`, rol: `${metin['ku.e-rol']} (${HAD})`, kaldir: `${metin['ku.e-kaldir']} (${HAD})` }}
        tabloMetni={tabloMetni}
        dil={tabloDili(dil)}
      />
    </section>
  )
}
