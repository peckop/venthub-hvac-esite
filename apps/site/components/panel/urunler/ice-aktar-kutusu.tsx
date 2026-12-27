'use client'

import { useEffect, useRef, useState, type CSSProperties } from 'react'

import { Button } from '@/components/ds/button/Button'
import { FileField } from '@/components/ds/form/FileField'
import { Card } from '@/components/ds/surface/Card'
import { Panel } from '@/components/ds/surface/Panel'
import { useMobil } from '@/components/kabuk/mobil-mi'
import { dosyaIndir } from '@/components/panel/liste/indir'
import { dosyayiOnizle, uyariListesi, VARSAYILAN_OKUYUCULAR, yazimiYurut, type DosyaOkuyucular, type DosyaOnizlemeSonucu, type YazimToplami } from '@/lib/panel/urunler/ice-aktar/akis'
import { hataCsv, hataDosyaAdi, sablonCsv, sablonDosyaAdi } from '@/lib/panel/urunler/ice-aktar/csv-uret'
import { ICE_AKTAR_ANAHTAR, metinFonksiyonu, type Metin } from '@/lib/panel/urunler/ice-aktar/metin'
import type { MevcutModel, OnizlemeSonucu, SeriKaydi, TurKaydi } from '@/lib/panel/urunler/ice-aktar/onizleme'
import { dosyaRedMetni, hataIndirMetni, hataKaydiYap, hataListesi, ozetMetni, yazimArsivUyarisi, yazimBittiMetni, yazimHataKaydiYap, yazimTeknikUyarisi, yazimYayinUyarisi } from '@/lib/panel/urunler/ice-aktar/rapor'
import type { HataKaydi, IceAktarDili, IceAktarGirisi, TeknikAlanlar } from '@/lib/panel/urunler/ice-aktar/tipler'
import { yazimSatirlari } from '@/lib/panel/urunler/ice-aktar/yaz'
import type { YazimSatiri, YazimSonucu } from '@/lib/panel/urunler/ice-aktar/yaz-tipleri'

/**
 * Ürünler "İçe aktar" kutusu (URN-408 ekran dilimi; şartname IA-1..IA-16 ve D2 kararları; prototip `PanelUrunler.dc.html` akPanel).
 * DS `Panel` (genişlik 520, mobilde alttan): başlık, açıklama, "Şablonu indir", tek dosya alanı, önizleme özet kartı (yeni · güncellenecek · yeni seri · hatalı satır),
 * ilk 8 hatalı satır + "… ve n hatalı satır daha", hatalı satırları indir, alt satırda ana "Uygula" ve ikincil "Değişiklikleri geri al" (X aynı işi yapar, hiçbir şey yazılmaz).
 * Prototipte tek satırlık "bitti" mesajı olan sonuç burada BÖLÜMDÜR: yazılan sayılar, yayına alınmayan / arşiv durumu korunan / atlanan teknik değer uyarıları,
 * sunucunun reddettiği satırlar (liste + hata dosyası) ve ağ hatasında "sonuç doğrulanamadı". Kutu sonuçtan sonra AÇIK kalır ("Kapat"); yeni dosya seçilirse baştan başlar.
 *
 * SÖZLEŞME (bağımlılıklar prop, kutu veri çekmez):
 *  - `mevcut`: SKU → kiracıdaki kayıt. `MevcutModel.guncelleme` önizleme anında okunan `updated_at` HAM metnidir ve ürün KARTININ okuduğu `updated_at` ile AYNI kaynaktan gelmelidir
 *    (aynı okuma, aynı sütun, dönüştürülmeden): yazma bunu `p_beklenen_guncelleme` olarak taşır, kartın o anki damgasıyla birebir karşılaştırır ve farklıysa satırı `eski` sayar.
 *    Kutu damgayı olduğu gibi `YazimSatiri.beklenen`e geçirir (test: ice-aktar-kutusu.test.tsx "damga").
 *  - `onUygula(parca)`: bir parçayı (`YAZIM_PARCA_UST` satıra kadar) yazar; üretimde `iceAktarYaz` sunucu eyleminin sarmalayıcısı, ölçüm yolunda sahte. Kutu parçalamayı ve toplamayı kendisi yapar.
 *  - `metin`: sözlükten seçilmiş `{ anahtar: değer }` (TUM_ANAHTARLAR); kutu `@/i18n` içe almaz (istemci kapanışı tam sözlüğü taşımaz).
 * Yeniden açılış her seferinde boş başlar (IA-16). Yazma sürerken kapatma (X dahil) yok sayılır: sonuç kaybolmaz.
 */

export interface IceAktarIlkDurum {
  readonly dosyaAdi: string
  readonly giris: IceAktarGirisi
  readonly onizleme: OnizlemeSonucu
  /** Verilirse kutu yazılmış sonuçla açılır (ölçüm yolu ve testler için; üretimde verilmez). */
  readonly sonuc?: YazimToplami
}

export interface IceAktarKutusuProps {
  readonly acik: boolean
  readonly onKapat: () => void
  readonly dil: IceAktarDili
  readonly metin: Readonly<Record<string, string>>
  /** SKU → kiracıdaki kayıt (anahtar kırpılmış, harf duyarlı); `guncelleme` sözleşmesi için yukarıdaki nota bak. */
  readonly mevcut: ReadonlyMap<string, MevcutModel>
  readonly seriler: readonly SeriKaydi[]
  readonly turler: readonly TurKaydi[]
  readonly teknik: TeknikAlanlar
  readonly onUygula: (parca: readonly YazimSatiri[]) => Promise<YazimSonucu>
  /** Listede seçili tür varsa şablon onun teknik alanlarıyla iner (IA-3); yoksa sözlüğün tüm alanları. */
  readonly sablonTuru?: { readonly kod: string; readonly ad: string; readonly teknikKodlari: readonly string[] }
  /** Verilmezse telefon genişliğinden okunur. */
  readonly mobil?: boolean
  readonly ilkDurum?: IceAktarIlkDurum
  /** Dosya okuyucuları (test ve ölçüm yolu); verilmeyen varsayılanı kullanır. */
  readonly okuyucu?: Partial<DosyaOkuyucular>
}

interface Durum {
  readonly okuma: 'bos' | 'okuyor' | 'hazir'
  readonly dosyaAdi: string
  readonly giris: IceAktarGirisi | null
  readonly onizleme: OnizlemeSonucu | null
  /** Görünür red / okuma hatası metni (panelin hata satırında). */
  readonly red: string | null
  readonly yazim: 'bos' | 'yaziyor' | 'bitti'
  readonly sonuc: YazimToplami | null
}

const BOS_DURUM: Durum = { okuma: 'bos', dosyaAdi: '', giris: null, onizleme: null, red: null, yazim: 'bos', sonuc: null }

const durumdan = (ilk: IceAktarIlkDurum | undefined): Durum =>
  ilk === undefined ? BOS_DURUM : { okuma: 'hazir', dosyaAdi: ilk.dosyaAdi, giris: ilk.giris, onizleme: ilk.onizleme, red: null, yazim: ilk.sonuc === undefined ? 'bos' : 'bitti', sonuc: ilk.sonuc ?? null }

const GOVDE: CSSProperties = { display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-16)' }
const ACIKLAMA: CSSProperties = { margin: 0, fontSize: 'var(--size-body-small)', lineHeight: 1.5, color: 'hsl(var(--text-body))' }
const KART_ICI: CSSProperties = { display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)' }
const OZET: CSSProperties = { fontSize: 'var(--size-body-small)', fontVariantNumeric: 'tabular-nums' }
const SATIRLAR: CSSProperties = { margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)', fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }
const SATIR: CSSProperties = { minWidth: 0, overflowWrap: 'anywhere' }
const SATIR_DUGME: CSSProperties = { display: 'flex' }

function redMetni(s: Extract<DosyaOnizlemeSonucu, { ok: false }>, m: Metin): string {
  if (s.sebep === 'okunamadi' && s.tur === 'csv') return m(ICE_AKTAR_ANAHTAR.dosyaOkunamadi)
  return dosyaRedMetni(s.sebep, m, s.ayrinti)
}

const GENEL_HATA_ANAHTARI = { ag: ICE_AKTAR_ANAHTAR.agHata, girdi: ICE_AKTAR_ANAHTAR.girdiHata, yetkisiz: ICE_AKTAR_ANAHTAR.yetkisizHata } as const

/** Hatalı satırlar (ilk 8 + "… ve n daha") ve hata dosyası düğmesi. Önizleme ve sonuç bölümü aynı biçimi çizer. */
function HataBolumu({ kayitlar, m, indir }: { readonly kayitlar: readonly HataKaydi[]; readonly m: Metin; readonly indir: () => void }) {
  if (kayitlar.length === 0) return null
  const liste = hataListesi(kayitlar, m)
  return (
    <>
      <ul data-ia-hatalar="" style={SATIRLAR}>
        {liste.satirlar.map((s, i) => (
          <li key={`${i}-${s}`} style={SATIR}>
            {s}
          </li>
        ))}
        {liste.daha === null ? null : <li style={SATIR}>{liste.daha}</li>}
      </ul>
      <div data-hata-indir="" style={SATIR_DUGME}>
        <Button tur="cerceveli" onClick={indir}>
          {hataIndirMetni(kayitlar, m)}
        </Button>
      </div>
    </>
  )
}

export function IceAktarKutusu({ acik, onKapat, dil, metin, mevcut, seriler, turler, teknik, onUygula, sablonTuru, mobil, ilkDurum, okuyucu }: IceAktarKutusuProps) {
  const sistemMobil = useMobil()
  const m = metinFonksiyonu(metin)
  const [durum, setDurum] = useState<Durum>(() => durumdan(ilkDurum))
  const [oncekiAcik, setOncekiAcik] = useState(acik)
  const [dosyaAnahtari, setDosyaAnahtari] = useState(0)
  const sira = useRef(0)
  const acikRef = useRef(acik)
  const yaziyorRef = useRef(false)

  // IA-16: kapanışta durum silinir (yeniden açılış boş başlar); render sırasında türetilmiş sıfırlama (efekt değil).
  if (oncekiAcik !== acik) {
    setOncekiAcik(acik)
    if (!acik) setDurum(durumdan(ilkDurum))
  }
  useEffect(() => {
    acikRef.current = acik
    // Kapanışta uçuştaki okuma geçersiz sayılır: geç dönen yanıt kapalı kutuya yazmaz.
    if (!acik) sira.current += 1
  }, [acik])

  const yaziyor = durum.yazim === 'yaziyor'
  const kapat = (): void => {
    if (yaziyor) return
    onKapat()
  }

  const dosyaSec = (dosyalar: File[]): void => {
    const dosya = dosyalar[0]
    if (dosya === undefined) return
    const benim = (sira.current += 1)
    setDurum({ ...BOS_DURUM, okuma: 'okuyor', dosyaAdi: dosya.name })
    const bitir = (yeni: Durum): void => {
      if (sira.current !== benim) return
      setDurum(yeni)
      // Aynı dosya düzeltilip yeniden seçilebilsin: yerel dosya alanı sıfırlanır.
      setDosyaAnahtari((n) => n + 1)
    }
    void dosyayiOnizle(dosya, { mevcut, seriler, turler, teknik }, { ...VARSAYILAN_OKUYUCULAR, ...okuyucu }).then(
      (s) => {
        if (!s.ok) bitir({ ...BOS_DURUM, red: redMetni(s, m) })
        else bitir({ ...BOS_DURUM, okuma: 'hazir', dosyaAdi: dosya.name, giris: s.giris, onizleme: s.onizleme })
      },
      () => bitir({ ...BOS_DURUM, red: m(ICE_AKTAR_ANAHTAR.dosyaOkunamadi) }),
    )
  }

  const uygula = async (): Promise<void> => {
    const { onizleme } = durum
    if (onizleme === null || yaziyorRef.current) return
    yaziyorRef.current = true
    setDurum((d) => ({ ...d, yazim: 'yaziyor' }))
    try {
      const sonuc = await yazimiYurut(yazimSatirlari(onizleme), onUygula)
      if (acikRef.current) setDurum((d) => ({ ...d, yazim: 'bitti', sonuc }))
    } finally {
      yaziyorRef.current = false
    }
  }

  const sablonIndir = (): void => {
    const csv = sablonCsv({ teknik, teknikKodlari: sablonTuru?.teknikKodlari, turAdi: sablonTuru?.ad })
    dosyaIndir(sablonDosyaAdi(sablonTuru?.kod), csv, 'text/csv;charset=utf-8')
  }
  const hataDosyasiIndir = (giris: IceAktarGirisi, kayitlar: readonly HataKaydi[]): void => {
    dosyaIndir(hataDosyaAdi(durum.dosyaAdi), hataCsv(giris, kayitlar, m), 'text/csv;charset=utf-8')
  }

  const { onizleme, giris, sonuc } = durum
  const bitti = durum.yazim === 'bitti'
  const onizlemeHatalari = onizleme === null ? [] : onizleme.hatalar.map((h) => hataKaydiYap(h, m))
  const uyarilar = onizleme === null ? null : uyariListesi(onizleme.uyarilar, m)
  const sonucHatalari = sonuc === null ? [] : sonuc.rapor.hatalar.map((h) => yazimHataKaydiYap(h, m))
  const sonucUyarilari = sonuc === null ? [] : [yazimYayinUyarisi(sonuc.rapor, m), yazimArsivUyarisi(sonuc.rapor, m), yazimTeknikUyarisi(sonuc.rapor, m)].filter((u): u is string => u !== null)
  const uygulanabilir = onizleme !== null && (onizleme.ozet.yeni > 0 || onizleme.ozet.guncel > 0)
  const genelHata = sonuc === null ? null : sonuc.genel
  const panelHata = durum.red ?? (genelHata === null ? undefined : m(GENEL_HATA_ANAHTARI[genelHata]))

  return (
    <Panel
      acik={acik}
      mobil={mobil ?? sistemMobil}
      genislik={520}
      sorma
      onKapat={kapat}
      baslik={m(ICE_AKTAR_ANAHTAR.baslik)}
      hata={panelHata}
      metin={{
        [ICE_AKTAR_ANAHTAR.kapat]: m(ICE_AKTAR_ANAHTAR.kapat),
        [ICE_AKTAR_ANAHTAR.vazgecPanel]: m(ICE_AKTAR_ANAHTAR.vazgecPanel),
        [ICE_AKTAR_ANAHTAR.panelKirli]: m(ICE_AKTAR_ANAHTAR.panelKirli),
        [ICE_AKTAR_ANAHTAR.panelKirliKal]: m(ICE_AKTAR_ANAHTAR.panelKirliKal),
        [ICE_AKTAR_ANAHTAR.panelKirliKapat]: m(ICE_AKTAR_ANAHTAR.panelKirliKapat),
      }}
      /* İkincil onClick, Panel'e verilen onKapat ile AYNI işlev olmamalı: aynıysa DS Panel ikinciyi "Vazgeç" sayar, ayrı Vazgeç çizmez (prototip akPanel: üç düğme). */
      eylemler={
        bitti
          ? { ana: { ad: m(ICE_AKTAR_ANAHTAR.kapat), onClick: onKapat } }
          : { ana: { ad: m(ICE_AKTAR_ANAHTAR.uygula), disabled: !uygulanabilir || yaziyor, onClick: () => void uygula() }, ikincil: { ad: m(ICE_AKTAR_ANAHTAR.vazgec), disabled: yaziyor, onClick: () => kapat() } }
      }
    >
      <div data-ice-aktar="" lang={dil} style={GOVDE}>
        <p style={ACIKLAMA}>{m(ICE_AKTAR_ANAHTAR.alt)}</p>
        <div style={SATIR_DUGME}>
          <Button tur="baglanti" onClick={sablonIndir}>
            {m(ICE_AKTAR_ANAHTAR.sablon)}
          </Button>
        </div>
        <FileField
          key={dosyaAnahtari}
          baslik={m(ICE_AKTAR_ANAHTAR.dosya)}
          dugme={m(ICE_AKTAR_ANAHTAR.dugme)}
          aciklama={m(ICE_AKTAR_ANAHTAR.dosyaAc)}
          cok={false}
          dosyalar={durum.okuma === 'bos' ? [] : [durum.dosyaAdi]}
          onSec={dosyaSec}
        />
        {durum.okuma === 'okuyor' ? (
          <span role="status" style={ACIKLAMA}>
            {m(ICE_AKTAR_ANAHTAR.okunuyor)}
          </span>
        ) : null}
        {onizleme !== null && giris !== null ? (
          <Card data-ia-onizleme="">
            <div style={KART_ICI}>
              <b style={OZET}>{ozetMetni(onizleme.ozet, m)}</b>
              <HataBolumu kayitlar={onizlemeHatalari} m={m} indir={() => hataDosyasiIndir(giris, onizlemeHatalari)} />
              {uyarilar === null || uyarilar.satirlar.length === 0 ? null : (
                <ul data-ia-uyarilar="" style={SATIRLAR}>
                  {uyarilar.satirlar.map((s, i) => (
                    <li key={`${i}-${s}`} style={SATIR}>
                      {s}
                    </li>
                  ))}
                  {uyarilar.daha === null ? null : <li style={SATIR}>{uyarilar.daha}</li>}
                </ul>
              )}
            </div>
          </Card>
        ) : null}
        {yaziyor ? (
          <span role="status" style={ACIKLAMA}>
            {m(ICE_AKTAR_ANAHTAR.yaziliyor)}
          </span>
        ) : null}
        {bitti && sonuc !== null && giris !== null ? (
          <Card data-ia-sonuc="">
            <div style={KART_ICI}>
              <b role="status" style={OZET}>
                {yazimBittiMetni(sonuc.rapor, m)}
              </b>
              {sonucUyarilari.length === 0 ? null : (
                <ul data-ia-sonuc-uyarilar="" style={SATIRLAR}>
                  {sonucUyarilari.map((s) => (
                    <li key={s} style={SATIR}>
                      {s}
                    </li>
                  ))}
                </ul>
              )}
              <HataBolumu kayitlar={sonucHatalari} m={m} indir={() => hataDosyasiIndir(giris, sonucHatalari)} />
            </div>
          </Card>
        ) : null}
      </div>
    </Panel>
  )
}
