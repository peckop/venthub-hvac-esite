import type { CSSProperties, ReactNode } from 'react'
import { Button } from '@/components/ds/button/Button'
import { SectionHeading } from '@/components/ds/content/SectionHeading'
import { Badge } from '@/components/ds/surface/Badge'
import { eylemAnahtari, gunlukZamani, kisaKimlik, turAnahtari } from '@/lib/panel/kullanicilar/gunluk-gorunum'
import type { GunlukDegeri, GunlukDegisimi, GunlukOkuma } from '@/lib/panel/kullanicilar/gunluk-okuma'
import { GUNLUK_SINIRI, GUNLUK_TABLOLARI } from '@/lib/panel/kullanicilar/gunluk-okuma'
import { MATRIS_SATIRLARI, firmaKapsami, firmaRolleri, izinHaritasi, matrisHucresi, rolSayilari, type Bayrak } from '@/lib/panel/kullanicilar/roller-gorunum'
import type { RolKaydi, RolVerisi } from '@/lib/panel/kullanicilar/roller-okuma'
import { doldur } from '../site-siparisleri/metin-dilden'
import { type KullaniciMetni, sistemRolAdi } from './metin-dilden'

/**
 * Panel › Kullanıcılar › Roller, yetki matrisi ve işlem günlüğü bölümleri (STS-135 PR-B). SUNUCU bileşenleri, SALT OKUMA: yazma yolu yoktur; prototipte
 * olup henüz yazılamayan her düğme ÇİZİLİR ama devre dışıdır ve "Henüz açık değil" der (sahte başarı yok). Veri `roller-okuma.ts` ve `gunluk-okuma.ts`'ten gelir;
 * okuma hatası ("yetkisiz", "okunamadı") boş sonuçtan AYRIDIR ve kendi iletisini gösterir. Bölüm iletileri `role="status"`'tur (sayfa düzeyi uyarı `alert` kalır).
 */

const BOLUM: CSSProperties = { display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)' }
const TABLO: CSSProperties = { width: '100%', borderCollapse: 'collapse', textAlign: 'start' }
const HUCRE: CSSProperties = { padding: 'var(--bosluk-8) var(--bosluk-12)', borderBottom: 'var(--cizgi-ince) solid hsl(var(--border-row))', verticalAlign: 'top', textAlign: 'start' }
const SAG: CSSProperties = { ...HUCRE, textAlign: 'end', fontVariantNumeric: 'tabular-nums' }
const SOLUK: CSSProperties = { color: 'hsl(var(--text-muted))' }
const GORUNMEZ: CSSProperties = { position: 'absolute', width: 1, height: 1, overflow: 'hidden', clipPath: 'inset(50%)', whiteSpace: 'nowrap' }
const EYLEM_SATIRI: CSSProperties = { display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-8)' }

/** Kaydırılabilir kap: dar pencerede yatay kayar, klavyeyle odaklanır (axe: scrollable-region-focusable). */
function Kap({ etiket, children }: { etiket: string; children: ReactNode }) {
  return (
    <div role="region" aria-label={etiket} tabIndex={0} style={{ overflowX: 'auto' }}>
      {children}
    </div>
  )
}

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

function Yok({ metin }: { metin: KullaniciMetni }) {
  return (
    <>
      <span aria-hidden="true">—</span>
      <span style={GORUNMEZ}>{metin['ku.bk-yok']}</span>
    </>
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

const BAYRAK_ANAHTARI = { g: 'ku.iz-g', e: 'ku.iz-e', d: 'ku.iz-d', s: 'ku.iz-s' } as const satisfies Readonly<Record<Bayrak, keyof KullaniciMetni>>

function rolBildirimi(metin: KullaniciMetni, veri: Exclude<RolVerisi, { durum: 'tamam' }>): string {
  return veri.durum === 'yetkisiz' ? metin['sy.ku-roller-yetkisiz'] : metin['sy.ku-roller-olculemedi']
}

/* ───────────────────────────── Roller ───────────────────────────── */

export function RollerBolumu({ metin, veri, kullanicilar, kesildi }: { metin: KullaniciMetni; veri: RolVerisi; kullanicilar: readonly { id: string; rol: string }[]; kesildi: boolean }) {
  return (
    <section data-roller="" aria-labelledby="ku-roller-baslik" style={BOLUM}>
      <SectionHeading baslik={metin['ku.roller']} alt={metin['sy.ku-roller-alt']} id="ku-roller-baslik" sag={<KapaliDugme metin={metin}>{metin['ku.rol-ekle']}</KapaliDugme>} />
      {veri.durum !== 'tamam' ? <Bildirim ileti={rolBildirimi(metin, veri)} /> : <RollerTablosu metin={metin} veri={veri} kullanicilar={kullanicilar} kesildi={kesildi} />}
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

function RollerTablosu({ metin, veri, kullanicilar, kesildi }: { metin: KullaniciMetni; veri: Extract<RolVerisi, { durum: 'tamam' }>; kullanicilar: readonly { id: string; rol: string }[]; kesildi: boolean }) {
  // Sayı: `undefined` = sayılmaz (müşteri rolü bu ekranın dışındadır), `null` = atamalar okunamadı, sayı = listelenen personel (geçerli rol: atanmış rol, yoksa profil rolü kodlu sistem rolü).
  const sayilar = rolSayilari(veri.roller, kullanicilar, veri.atamalar, veri.atamaOkunamadi)
  return (
    <Kap etiket={metin['ku.roller']}>
      <table aria-label={metin['ku.roller']} style={TABLO}>
        <thead>
          <tr>
            <th scope="col" style={HUCRE}>{metin['ku.s-rol']}</th>
            <th scope="col" style={HUCRE}>{metin['ku.s-tur']}</th>
            <th scope="col" style={HUCRE}>{metin['ku.s-kapsam']}</th>
            <th scope="col" style={{ ...HUCRE, textAlign: 'end' }}>{metin['ku.s-kisi']}</th>
            <th scope="col" style={HUCRE}>
              <span style={GORUNMEZ}>{metin['pu.henuz-acik-degil']}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {veri.roller.map((r) => {
            const ad = r.sistem ? sistemRolAdi(metin, r.kod) : r.ad
            const n = sayilar.get(r.id)
            return (
              <tr key={r.id} data-rol={r.kod} data-rol-sistem={r.sistem ? '' : undefined}>
                <th scope="row" style={HUCRE}>{ad}</th>
                <td style={HUCRE}>
                  <Badge sinif={r.sistem ? 'soluk' : 'nesnel'}>{r.sistem ? metin['ku.tur-sistem'] : metin['ku.tur-firma']}</Badge>
                </td>
                <td style={HUCRE}>{kapsamYazisi(metin, r, veri)}</td>
                <td style={SAG}>{n === undefined ? <Yok metin={metin} /> : n === null ? metin['sy.ku-okunamadi'] : `${n}${kesildi ? '+' : ''}`}</td>
                <td style={HUCRE}>
                  <div style={EYLEM_SATIRI}>
                    {r.sistem ? (
                      r.kod === 'user' ? null : <KapaliDugme metin={metin} etiket={`${metin['ku.r-kopya']}: ${ad}`}>{metin['ku.r-kopya']}</KapaliDugme>
                    ) : (
                      <>
                        <KapaliDugme metin={metin} etiket={`${metin['ku.r-duzenle']}: ${ad}`}>{metin['ku.r-duzenle']}</KapaliDugme>
                        <KapaliDugme metin={metin} etiket={`${metin['ku.r-sil']}: ${ad}`}>{metin['ku.r-sil']}</KapaliDugme>
                      </>
                    )}
                  </div>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      {veri.atamaOkunamadi ? <Bildirim ileti={metin['sy.ku-atama-okunamadi']} /> : null}
      {veri.izinOkunamadi ? <Bildirim ileti={metin['sy.ku-izin-okunamadi']} /> : null}
    </Kap>
  )
}

/* ───────────────────────────── Yetki matrisi ───────────────────────────── */

export function YetkiMatrisiBolumu({ metin, veri }: { metin: KullaniciMetni; veri: RolVerisi }) {
  return (
    <section data-matris="" aria-labelledby="ku-matris-baslik" style={BOLUM}>
      <SectionHeading baslik={metin['ku.matris']} alt={metin['sy.ku-matris-alt']} id="ku-matris-baslik" sag={<KapaliDugme metin={metin}>{metin['ku.matris-indir']}</KapaliDugme>} />
      {veri.durum !== 'tamam' ? <Bildirim ileti={rolBildirimi(metin, veri)} /> : veri.izinOkunamadi ? <Bildirim ileti={metin['sy.ku-izin-okunamadi']} /> : <MatrisTablosu metin={metin} veri={veri} />}
    </section>
  )
}

function hucreYazisi(metin: KullaniciMetni, izin: ReturnType<typeof matrisHucresi>): ReactNode {
  switch (izin.tur) {
    case 'yok':
      return <Yok metin={metin} />
    case 'okur':
      return metin['ku.okur']
    case 'yazar':
      return metin['ku.yazar']
    case 'ozel':
      return izin.bayraklar.map((b) => metin[BAYRAK_ANAHTARI[b]]).join(', ')
  }
}

function MatrisTablosu({ metin, veri }: { metin: KullaniciMetni; veri: Extract<RolVerisi, { durum: 'tamam' }> }) {
  const firma = firmaRolleri(veri.roller)
  const harita = izinHaritasi(veri.izinler)
  return (
    <>
      {firma.length === 0 ? <Bildirim ileti={metin['sy.ku-matris-bos']} /> : null}
      <Kap etiket={metin['ku.matris']}>
        <table aria-label={metin['ku.matris']} style={TABLO}>
          <thead>
            <tr>
              <th scope="col" style={HUCRE}>{metin['ku.s-modul']}</th>
              {firma.length === 0 ? (
                <th scope="col" style={HUCRE}>{metin['ku.s-rol']}</th>
              ) : (
                firma.map((r) => (
                  <th key={r.id} scope="col" style={HUCRE}>{r.ad}</th>
                ))
              )}
            </tr>
          </thead>
          <tbody>
            {MATRIS_SATIRLARI.map((s) => (
              <tr key={s.alan} data-alan={s.alan} data-alan-kapali={s.acik ? undefined : ''}>
                <th scope="row" style={HUCRE}>{alanAdi(metin, s.alan)}</th>
                {firma.length === 0 ? (
                  <td style={{ ...HUCRE, ...(s.acik ? {} : SOLUK) }}>{s.acik ? <Yok metin={metin} /> : metin['pu.henuz-acik-degil']}</td>
                ) : (
                  firma.map((r) => (
                    <td key={r.id} style={{ ...HUCRE, ...(s.acik ? {} : SOLUK) }}>
                      {s.acik ? hucreYazisi(metin, matrisHucresi(harita.get(r.id)?.get(s.alan))) : metin['pu.henuz-acik-degil']}
                    </td>
                  ))
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </Kap>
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

/** Yetki tablosu dışı satırda Değişiklik sütunu değer YAZMAZ: işlemin türü (oluşturdu / değiştirdi / sildi), İşlem sütunuyla aynı metinse "—". */
function turYazisi(metin: KullaniciMetni, eylem: string | null, islem: string): string | null {
  if (eylem === null) return null
  const t = turAnahtari(eylem)
  if (t === null) return null
  return metin[t] === islem ? null : metin[t]
}

/** `rolYetkisiz`: rol listesi okuması yetkisiz döndü; günlük BOŞKEN boşluk "kayıt yok" değil yetkisiz sayılır (sessiz RLS reddi). */
export function IslemGunlugu({ metin, okuma, adlar, benimId, rolYetkisiz = false }: { metin: KullaniciMetni; okuma: GunlukOkuma; adlar: ReadonlyMap<string, string | null>; benimId: string | null; rolYetkisiz?: boolean }) {
  const kim = (actor: string | null): string => {
    // actor NULL = BİLİNMİYOR (DB işlevleri "sistem" DEMEZ).
    if (actor === null) return metin['sy.ku-g-bilinmiyor']
    const ad = adlar.get(actor) ?? kisaKimlik(actor)
    return actor === benimId ? `${ad} (${metin['ku.ben']})` : ad
  }
  return (
    <section data-islem-gunlugu="" aria-labelledby="ku-gunluk-baslik" style={BOLUM}>
      <SectionHeading baslik={metin['ku.gunluk-b']} alt={metin['sy.ku-gunluk-alt']} id="ku-gunluk-baslik" sag={<KapaliDugme metin={metin}>{metin['ek.csv']}</KapaliDugme>} />
      {okuma.durum === 'yetkisiz' ? (
        <Bildirim ileti={metin['sy.ku-gunluk-yetkisiz']} />
      ) : okuma.durum === 'olculemedi' ? (
        <Bildirim ileti={metin['sy.ku-gunluk-olculemedi']} />
      ) : okuma.kayitlar.length === 0 ? (
        <Bildirim ileti={rolYetkisiz ? metin['sy.ku-gunluk-yetkisiz'] : metin['ku.g-bos']} />
      ) : (
        <>
          {okuma.kesildi ? <Bildirim ileti={doldur(metin['sy.ku-gunluk-n'], { n: GUNLUK_SINIRI })} /> : null}
          <Kap etiket={metin['ku.gunluk-b']}>
            <table aria-label={metin['ku.gunluk-b']} style={TABLO}>
              <thead>
                <tr>
                  <th scope="col" style={HUCRE}>{metin['ek.c-tarih']}</th>
                  <th scope="col" style={HUCRE}>{metin['ku.g-kim']}</th>
                  <th scope="col" style={HUCRE}>{metin['ku.g-kayit']}</th>
                  <th scope="col" style={HUCRE}>{metin['ku.g-ne']}</th>
                  <th scope="col" style={HUCRE}>{metin['ak.t-degisiklik']}</th>
                </tr>
              </thead>
              <tbody>
                {okuma.kayitlar.map((k) => {
                  const anahtar = k.eylem === null ? null : eylemAnahtari(k.eylem)
                  // Bilinmeyen eylem ham yazılmaz: "Diğer"; teknik ada uymayan eylem "—".
                  const islem = k.eylem === null ? '—' : anahtar === null ? metin['t.diger-2'] : metin[anahtar]
                  const yetkiTablosu = k.tablo !== null && (GUNLUK_TABLOLARI as readonly string[]).includes(k.tablo)
                  const tur = yetkiTablosu ? null : turYazisi(metin, k.eylem, islem)
                  return (
                    <tr key={k.id} data-gunluk={k.id}>
                      <td style={HUCRE}>{gunlukZamani(k.at)}</td>
                      <td style={HUCRE}>{kim(k.actor)}</td>
                      <td style={HUCRE}>
                        {k.tablo ?? '—'}
                        {k.satirVar ? <span style={SOLUK}>{` · ${k.satir === null ? '—' : kisaKimlik(k.satir)}`}</span> : null}
                      </td>
                      <td style={HUCRE}>{islem}</td>
                      <td style={HUCRE}>{k.degisimler.length > 0 ? k.degisimler.map((d) => degisimYazisi(metin, d)).join(' · ') : tur !== null ? tur : <Yok metin={metin} />}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </Kap>
        </>
      )}
    </section>
  )
}
