'use client'

import { useState } from 'react'

import { Button } from '@/components/ds/button/Button'
import { SectionHeading } from '@/components/ds/content/SectionHeading'
import { DataTable, type DataTableHucre, type DataTableSatir, type DataTableSutun } from '@/components/ds/data/DataTable'
import { SelectField } from '@/components/ds/form/SelectField'
import { useDarEkran } from '@/components/panel/liste/dar-ekran'
import { dosyaIndir } from '@/components/panel/liste/indir'
import { formulKoru } from '@/lib/panel/liste/disa-aktar'

/**
 * Panel › Kullanıcılar bölüm tabloları (STS-135 PR-B; prototip `kullanicilar-mantik.js` 27-30, 76): Roller ve İşlem günlüğü ortak `DataTable` ile çizilir. Bu dosya
 * İSTEMCİDİR çünkü `DataTable.eylemler` bir işlevdir (sunucu bileşeninden geçemez) ve günlükteki "Kim" seçimi tarayıcı durumudur. Veri ve metin SUNUCUDA hazırlanır
 * (düz dizgi ve nesne); burada kural yoktur. Hiçbir eylem yazma yapmaz: prototipte olup henüz yazılamayan satır eylemleri `disabled` çizilir (sahte başarı yok).
 */

export type TabloMetni = Readonly<Record<string, string>>

export interface RolSatiri {
  readonly id: string
  readonly kod: string
  readonly sistem: boolean
  readonly ad: string
  readonly tur: string
  readonly kapsam: string
  /** Kapsamın alt satırı (değişebilir rol açıklaması); yoksa tek satır. */
  readonly kapsamAlt?: string
  /** Sayı ya da "Okunamadı" ya da "–" (müşteri rolü sayılmaz). */
  readonly n: string
}

export interface RollerTablosuProps {
  satirlar: readonly RolSatiri[]
  baslik: { rol: string; tur: string; kapsam: string; kisi: string }
  etiket: string
  eylemAdlari: { kopya: string; duzenle: string; sil: string; esik: string }
  /** "Henüz açık değil": rol adı düğmesine basınca yazılır (rolü açan yazma yolu yok). */
  henuzAcik: string
  tabloMetni: TabloMetni
  dil: 'TR' | 'EN'
}

/** Prototip eylem kuralı (mantik:30): firma rolü düzenle · sil · eşik; sistem rolü (müşteri hariç) kopya · eşik (firma sahibi eşiksiz). Hepsi KAPALI. */
export function RollerTablosu({ satirlar, baslik, etiket, eylemAdlari, henuzAcik, tabloMetni, dil }: RollerTablosuProps) {
  const dar = useDarEkran()
  const [ileti, setIleti] = useState('')
  const sutunlar: DataTableSutun[] = [
    { id: 'rol', ad: baslik.rol, genislik: 'var(--sutun-rozet)' },
    { id: 'tur', ad: baslik.tur, genislik: 'var(--sutun-kisa)' },
    { id: 'kapsam', ad: baslik.kapsam },
    { id: 'n', ad: baslik.kisi, hiza: 'sag', genislik: 'var(--sutun-kisa)' },
  ]
  const tablo: DataTableSatir[] = satirlar.map((s) => ({
    id: s.id,
    // Prototip: rol adı düğmedir (en az 44 px hedef); rolü açan yazma yolu yok, basınca "Henüz açık değil" der.
    hucreler: { rol: { baglanti: { ad: s.ad, onClick: () => setIleti(henuzAcik), vurgu: 'duz' } }, tur: { rozetler: [{ ad: s.tur, sinif: s.sistem ? 'soluk' : 'nesnel' }] }, kapsam: s.kapsamAlt === undefined ? s.kapsam : { ana: s.kapsam, alt: s.kapsamAlt }, n: s.n },
  }))
  const eylemler = (id: string) => {
    const s = satirlar.find((x) => x.id === id)
    if (s === undefined || (s.sistem && s.kod === 'user')) return []
    const esik = s.sistem && s.kod === 'super_admin' ? [] : [{ ad: eylemAdlari.esik, disabled: true }]
    return s.sistem ? [{ ad: eylemAdlari.kopya, disabled: true }, ...esik] : [{ ad: eylemAdlari.duzenle, disabled: true }, { ad: eylemAdlari.sil, tehlike: true, disabled: true }, ...esik]
  }
  return (
    <>
      <DataTable etiket={etiket} sutunAnahtar="ku-roller" sutunlar={sutunlar} satirlar={tablo} eylemler={eylemler} mobil={dar} metin={tabloMetni} dil={dil} />
      {ileti === '' ? null : (
        <p role="status" aria-live="polite" style={{ margin: 0, fontSize: 'var(--size-body-small)', fontWeight: 600, color: 'hsl(var(--text-strong))' }}>
          {ileti}
        </p>
      )}
    </>
  )
}

export interface DavetSatiri {
  readonly id: string
  readonly kim: string
  readonly eposta: string | null
  readonly rol: string
  readonly gonderildi: string
  readonly durum: string
  /** Süresi dolmuş davet (prototip mantik:36: rozet soluk); bekleyen davet nesnel rozettir. */
  readonly bitti?: boolean
}

/** Bekleyen davetler (prototip mantik:34): Kullanıcı · Rol · Gönderildi · Durum; satır eylemleri (yeniden gönder, rolü değiştir, kaldır) yazma yolu yok: KAPALI. */
export function DavetTablosu({ satirlar, basliklar, etiket, henuzAcik, eylemAdlari, tabloMetni, dil }: { satirlar: readonly DavetSatiri[]; basliklar: { kim: string; rol: string; gonderildi: string; durum: string }; etiket: string; /** "Henüz açık değil": ad düğmesine basınca yazılır (davet satırını açan yazma yolu yok). */ henuzAcik: string; eylemAdlari: { yeniden: string; rol: string; kaldir: string }; tabloMetni: TabloMetni; dil: 'TR' | 'EN' }) {
  const dar = useDarEkran()
  const [ileti, setIleti] = useState('')
  const sutunlar: DataTableSutun[] = [
    { id: 'kim', ad: basliklar.kim },
    { id: 'rol', ad: basliklar.rol, genislik: 'var(--sutun-rozet)' },
    { id: 'tarih', ad: basliklar.gonderildi, genislik: 'var(--sutun-orta)' },
    { id: 'durum', ad: basliklar.durum, genislik: 'var(--sutun-rozet)' },
  ]
  // Prototip (dTablo `onSatir: rolAc_`): ilk hücre ad düğmesidir (en az 44 px hedef). Davet satırı için yazma yolu yok: basınca "Henüz açık değil" der, hiçbir şey yazmaz.
  const tablo: DataTableSatir[] = satirlar.map((s) => ({
    id: s.id,
    hucreler: {
      kim: { baglanti: { ad: s.kim, alt: s.eposta === null ? undefined : s.eposta, onClick: () => setIleti(henuzAcik), altDugmede: true, vurgu: 'duz' } },
      rol: s.rol,
      tarih: s.gonderildi,
      durum: { rozetler: [{ ad: s.durum, sinif: s.bitti === true ? 'soluk' : 'nesnel' }] },
    },
  }))
  const eylemler = () => [
    { ad: eylemAdlari.yeniden, disabled: true },
    { ad: eylemAdlari.rol, disabled: true },
    { ad: eylemAdlari.kaldir, tehlike: true, disabled: true },
  ]
  return (
    <>
      <DataTable etiket={etiket} sutunAnahtar="ku-davet" sutunlar={sutunlar} satirlar={tablo} eylemler={eylemler} mobil={dar} metin={tabloMetni} dil={dil} />
      {ileti === '' ? null : (
        <p role="status" aria-live="polite" style={{ margin: 0, fontSize: 'var(--size-body-small)', fontWeight: 600, color: 'hsl(var(--text-strong))' }}>
          {ileti}
        </p>
      )}
    </>
  )
}

export interface SubeSatiri {
  readonly id: string
  readonly ad: string
  readonly adres: string
  readonly depo: string
  readonly kisi: string
}

/** Şubeler (prototip mantik:71): Şube adı · Adres · Varsayılan depo · Kullanıcı; satır eylemi Kaldır KAPALI. */
export function SubeTablosu({ satirlar, basliklar, etiket, kaldirAd, bos, tabloMetni, dil }: { satirlar: readonly SubeSatiri[]; basliklar: { ad: string; adres: string; depo: string; kisi: string }; etiket: string; kaldirAd: string; bos: string; tabloMetni: TabloMetni; dil: 'TR' | 'EN' }) {
  const dar = useDarEkran()
  const sutunlar: DataTableSutun[] = [
    { id: 'ad', ad: basliklar.ad },
    { id: 'adres', ad: basliklar.adres },
    { id: 'depo', ad: basliklar.depo },
    { id: 'kisi', ad: basliklar.kisi, hiza: 'sag', genislik: 'var(--sutun-kisa)' },
  ]
  const tablo: DataTableSatir[] = satirlar.map((s) => ({ id: s.id, hucreler: { ad: s.ad, adres: s.adres, depo: s.depo, kisi: s.kisi } }))
  return <DataTable etiket={etiket} sutunAnahtar="subeler" sutunlar={sutunlar} satirlar={tablo} eylemler={() => [{ ad: kaldirAd, tehlike: true, disabled: true }]} bos={bos} mobil={dar} metin={tabloMetni} dil={dil} />
}

export interface MatrisCsv {
  readonly sutunlar: readonly string[]
  readonly satirlar: readonly (readonly string[])[]
}

/**
 * Yetki tablosu başlığı (prototip: `SectionHeading tumu`, başlığın sağında bağlantı biçiminde "Yetki tablosunu indir"). Basınca CSV iner (prototip mantik:83):
 * ekrandaki rol × bölüm tablosu, `;` ayırıcılı, BOM'lu (Excel TR). Veride kişisel veri yoktur (rol ve bölüm adları); dosya tarayıcıda üretilir. Firma rolünün adı
 * kullanıcı girdisidir: formül başlangıcı nötrlenir.
 */
export function MatrisBasligi({ baslik, id, ad, veri }: { baslik: string; id: string; ad: string; veri: MatrisCsv }) {
  const indir = (): void => {
    const tirnak = (x: string): string => `"${formulKoru(x).replaceAll('"', '""')}"`
    const govde = [veri.sutunlar, ...veri.satirlar].map((s) => s.map(tirnak).join(';')).join('\r\n')
    dosyaIndir(`yetki-tablosu-${new Date().toISOString().slice(0, 10)}.csv`, `\ufeff${govde}`, 'text/csv;charset=utf-8')
  }
  return <SectionHeading baslik={baslik} id={id} tumu={{ metin: ad, onClick: indir }} />
}

export interface GunlukSatiri {
  readonly id: string
  readonly zaman: string
  readonly kim: string
  readonly kayit: { ana: string; alt: string }
  readonly ne: string
  /** Eski → yeni metni; yoksa `null` ("–"). */
  readonly deg: string | null
}

export interface GunlukTablosuProps {
  satirlar: readonly GunlukSatiri[]
  baslik: { tarih: string; kim: string; kayit: string; ne: string; deg: string }
  etiket: string
  /** "Kim" seçimi: başlık ve "Hepsi". */
  kimSecimi: { baslik: string; hepsi: string }
  /** CSV düğmesi KAPALI: metin ve "Henüz açık değil" ipucu (KVKK iz yolu bu PR'da yok). */
  csv: { ad: string; ipucu: string }
  tabloMetni: TabloMetni
  dil: 'TR' | 'EN'
}

const TIRE: DataTableHucre = '–'

/** Prototip günlüğü (mantik:76): Tarih · Kim · Kayıt (ana + alt) · İşlem · Eski → yeni; başlığın altında "Kim" seçimi ve yanında CSV. Seçim yalnız bellekte süzer (sorgu değişmez). */
export function GunlukTablosu({ satirlar, baslik, etiket, kimSecimi, csv, tabloMetni, dil }: GunlukTablosuProps) {
  const dar = useDarEkran()
  const [kim, setKim] = useState('')
  const kimler = [...new Set(satirlar.map((s) => s.kim))]
  const gorunen = kim === '' ? satirlar : satirlar.filter((s) => s.kim === kim)
  const sutunlar: DataTableSutun[] = [
    { id: 't', ad: baslik.tarih, genislik: 'var(--sutun-orta)' },
    { id: 'kim', ad: baslik.kim },
    { id: 'kayit', ad: baslik.kayit },
    { id: 'ne', ad: baslik.ne },
    { id: 'deg', ad: baslik.deg },
  ]
  const tablo: DataTableSatir[] = gorunen.map((s) => ({ id: s.id, hucreler: { t: s.zaman, kim: s.kim, kayit: { ana: s.kayit.ana, alt: s.kayit.alt }, ne: s.ne, deg: s.deg ?? TIRE } }))
  return (
    <>
      {/* Prototip (T:25): "Kim" seçimi 240 genişlikte (`--alan-metin`), yanında CSV; satır aralığı 8 / 12. */}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: 'var(--bosluk-8) var(--bosluk-12)' }}>
        <span style={{ flex: '0 1 var(--alan-metin)' }}>
          <SelectField baslik={kimSecimi.baslik} secenekler={[{ deger: '', ad: kimSecimi.hepsi }, ...kimler.map((k) => ({ deger: k, ad: k }))]} secili={kim} onSec={(d) => setKim(String(d))} />
        </span>
        <Button tur="cerceveli" disabled aria-disabled="true" title={csv.ipucu}>
          {csv.ad}
        </Button>
      </div>
      <DataTable etiket={etiket} sutunAnahtar="islem-gunluk" sutunlar={sutunlar} satirlar={tablo} mobil={dar} metin={tabloMetni} dil={dil} />
    </>
  )
}

/** Yetki tablosu (prototip `mTablo`): DataTable istemcidir; dar ekranda (liste kalıbıyla aynı ölçü) kart satırı çizilir, "Bölüm" kartın satır etiketidir. */
export function MatrisTablosu({ etiket, sutunlar, satirlar, tabloMetni, dil }: { etiket: string; sutunlar: readonly DataTableSutun[]; satirlar: readonly DataTableSatir[]; tabloMetni: TabloMetni; dil: 'TR' | 'EN' }) {
  const dar = useDarEkran()
  return <DataTable etiket={etiket} sutunAnahtar="ku-matris" sutunlar={[...sutunlar]} satirlar={[...satirlar]} mobil={dar} metin={tabloMetni} dil={dil} />
}
