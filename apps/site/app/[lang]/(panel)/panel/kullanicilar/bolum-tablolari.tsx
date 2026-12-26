'use client'

import { useRef, useState } from 'react'

import { Button } from '@/components/ds/button/Button'
import { DataTable, type DataTableHucre, type DataTableSatir, type DataTableSutun } from '@/components/ds/data/DataTable'
import { SelectField } from '@/components/ds/form/SelectField'
import { dosyaIndir } from '@/components/panel/liste/indir'
import type { GunlukDisaAktarSonucu } from '@/lib/panel/kullanicilar/gunluk-disa-aktar'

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
  /** Sayı ya da "Okunamadı" ya da "–" (müşteri rolü sayılmaz). */
  readonly n: string
}

export interface RollerTablosuProps {
  satirlar: readonly RolSatiri[]
  baslik: { rol: string; tur: string; kapsam: string; kisi: string }
  etiket: string
  eylemAdlari: { kopya: string; duzenle: string; sil: string; esik: string }
  tabloMetni: TabloMetni
  dil: 'TR' | 'EN'
}

/** Prototip eylem kuralı (mantik:30): firma rolü düzenle · sil · eşik; sistem rolü (müşteri hariç) kopya · eşik (firma sahibi eşiksiz). Hepsi KAPALI. */
export function RollerTablosu({ satirlar, baslik, etiket, eylemAdlari, tabloMetni, dil }: RollerTablosuProps) {
  const sutunlar: DataTableSutun[] = [
    { id: 'rol', ad: baslik.rol, genislik: 'var(--sutun-rozet)' },
    { id: 'tur', ad: baslik.tur, genislik: 'var(--sutun-kisa)' },
    { id: 'kapsam', ad: baslik.kapsam },
    { id: 'n', ad: baslik.kisi, hiza: 'sag', genislik: 'var(--sutun-kisa)' },
  ]
  const tablo: DataTableSatir[] = satirlar.map((s) => ({
    id: s.id,
    hucreler: { rol: s.ad, tur: { rozetler: [{ ad: s.tur, sinif: s.sistem ? 'soluk' : 'nesnel' }] }, kapsam: s.kapsam, n: s.n },
  }))
  const eylemler = (id: string) => {
    const s = satirlar.find((x) => x.id === id)
    if (s === undefined || (s.sistem && s.kod === 'user')) return []
    const esik = s.sistem && s.kod === 'super_admin' ? [] : [{ ad: eylemAdlari.esik, disabled: true }]
    return s.sistem ? [{ ad: eylemAdlari.kopya, disabled: true }, ...esik] : [{ ad: eylemAdlari.duzenle, disabled: true }, { ad: eylemAdlari.sil, tehlike: true, disabled: true }, ...esik]
  }
  return <DataTable etiket={etiket} sutunAnahtar="ku-roller" sutunlar={sutunlar} satirlar={tablo} eylemler={eylemler} metin={tabloMetni} dil={dil} />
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

export interface GunlukCsvIletileri {
  readonly indi: string
  readonly kesildi: string
  readonly hataIz: string
  readonly hata: string
  readonly yetkisiz: string
  readonly bos: string
}

export interface GunlukTablosuProps {
  satirlar: readonly GunlukSatiri[]
  baslik: { tarih: string; kim: string; kayit: string; ne: string; deg: string }
  etiket: string
  /** "Kim" seçimi: başlık ve "Hepsi". */
  kimSecimi: { baslik: string; hepsi: string }
  /**
   * CSV düğmesi (STS-138). `eylem` sunucu eylemidir (KVKK izi önce, iz yazılamazsa dosya yok; yetki orada denetlenir, bu bileşen yalnız gösterimdir). Eylem verilmediyse
   * düğme KAPALI ve "Henüz açık değil" der. İletiler hazır metindir (bileşen sözlük bilmez); `indi` ve `kesildi` içinde `{n}` yer tutucusu olabilir.
   */
  csv: { ad: string; ipucu: string; eylem?: (dil: string) => Promise<GunlukDisaAktarSonucu>; dil?: string; metin?: GunlukCsvIletileri }
  tabloMetni: TabloMetni
  dil: 'TR' | 'EN'
}

const TIRE: DataTableHucre = '–'

/** Prototip günlüğü (mantik:76): Tarih · Kim · Kayıt (ana + alt) · İşlem · Eski → yeni; başlığın altında "Kim" seçimi ve yanında CSV. Seçim yalnız bellekte süzer (sorgu değişmez). */
export function GunlukTablosu({ satirlar, baslik, etiket, kimSecimi, csv, tabloMetni, dil }: GunlukTablosuProps) {
  const [kim, setKim] = useState('')
  const [csvBekliyor, setCsvBekliyor] = useState(false)
  const [csvIleti, setCsvIleti] = useState<{ tur: 'durum' | 'uyari'; metin: string } | null>(null)
  const csvSurer = useRef(false)
  const kimler = [...new Set(satirlar.map((s) => s.kim))]
  const gorunen = kim === '' ? satirlar : satirlar.filter((s) => s.kim === kim)
  const sutunlar: DataTableSutun[] = [
    { id: 't', ad: baslik.tarih, genislik: 'var(--sutun-orta)' },
    { id: 'kim', ad: baslik.kim },
    { id: 'kayit', ad: baslik.kayit },
    { id: 'ne', ad: baslik.ne },
    { id: 'deg', ad: baslik.deg },
  ]
  const csvAcik = csv.eylem !== undefined && csv.metin !== undefined
  // Dosya, ekranda süzülen satırlara DEĞİL, sunucunun okuduğu günlüğe (son 30 gün) dayanır; iz de sunucuda yazılır. Çift tıklama tek uçuşa indirilir.
  const csvIste = async () => {
    const { eylem, metin: m } = csv
    if (csvSurer.current || eylem === undefined || m === undefined) return
    csvSurer.current = true
    setCsvBekliyor(true)
    setCsvIleti(null)
    try {
      const sonuc = await eylem(csv.dil ?? 'tr')
      if (!sonuc.ok) {
        const ileti = sonuc.hata.kod === 'iz-yazilamadi' ? m.hataIz : sonuc.hata.kod === 'yetkisiz' ? m.yetkisiz : sonuc.hata.kod === 'bos' ? m.bos : m.hata
        setCsvIleti({ tur: 'uyari', metin: ileti })
        return
      }
      dosyaIndir(sonuc.dosyaAdi, sonuc.icerik, 'text/csv;charset=utf-8')
      const n = String(sonuc.satir)
      const yazi = sonuc.kesildi ? `${m.indi} ${m.kesildi}` : m.indi
      setCsvIleti({ tur: 'durum', metin: yazi.replaceAll('{n}', n) })
    } catch {
      setCsvIleti({ tur: 'uyari', metin: m.hata })
    } finally {
      csvSurer.current = false
      setCsvBekliyor(false)
    }
  }
  const tablo: DataTableSatir[] = gorunen.map((s) => ({ id: s.id, hucreler: { t: s.zaman, kim: s.kim, kayit: { ana: s.kayit.ana, alt: s.kayit.alt }, ne: s.ne, deg: s.deg ?? TIRE } }))
  return (
    <>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: 'var(--bosluk-12)' }}>
        <SelectField baslik={kimSecimi.baslik} secenekler={[{ deger: '', ad: kimSecimi.hepsi }, ...kimler.map((k) => ({ deger: k, ad: k }))]} secili={kim} onSec={(d) => setKim(String(d))} />
        {csvAcik ? (
          <Button tur="cerceveli" disabled={csvBekliyor} onClick={() => void csvIste()}>
            {csv.ad}
          </Button>
        ) : (
          <Button tur="cerceveli" disabled aria-disabled="true" title={csv.ipucu}>
            {csv.ad}
          </Button>
        )}
      </div>
      {csvIleti === null ? null : (
        <p role={csvIleti.tur === 'uyari' ? 'alert' : 'status'} style={{ margin: 0 }}>
          {csvIleti.metin}
        </p>
      )}
      <DataTable etiket={etiket} sutunAnahtar="islem-gunluk" sutunlar={sutunlar} satirlar={tablo} metin={tabloMetni} dil={dil} />
    </>
  )
}
