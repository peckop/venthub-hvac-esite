'use client'

import { useState } from 'react'

import { DataTable, type DataTableSatir } from '@/components/ds/data/DataTable'
import { RecordPeek } from '@/components/ds/erp/RecordPeek'
import { durumAnahtari, durumSimgesi, type UiDurum } from '@/lib/panel/teklifler/durum'
import { doldur, doldurSayili } from '@/lib/panel/teklifler/doldur'
import { enEskiGun, gecikmeNedeni, ortalamaKar, panoSutunlari, paraToplami, tutarYazisi } from '@/lib/panel/teklifler/gorunum'
import type { TeklifKaydi } from '@/lib/panel/teklifler/okuma'

import { teklifPanoKarti } from './pano-kart'
import { karYazisi, teklifBakisi, type TabloBaglami } from './tablo'

/**
 * Teklif PANOSU (STS-141; prototip teklifler-mantik.js 99-116): durum sütunları ve kartlar. Üst özet (açık, kazanma oranı, süresi dolacak, cevapsız) pano içinde DEĞİL,
 * sayfa başlığındadır (`pano.ozetDisarda`, prototip `payDisarda`/`baslik-ek`; çizen `TeklifBaslikOzeti`, kalıp `ozetBaslik` yuvası). SALT OKUNUR: kart sürüklenmez
 * (`onTasi` yok, durum geçişi bu dilimde kapalı). "En eski n gün" dolu sütunda yazılır: n = sütundaki kayıtların (bugün − son güncelleme günü) en büyüğü (durum geçmişi canlıda okunmuyor, `updated_at` kullanılır; gerçek bekleme süresinin alt sınırı); boş sütunda yazılmaz. Karta basınca hızlı bakış açılır.
 */
export interface TeklifPanosuProps extends TabloBaglami {
  readonly teklifler: readonly TeklifKaydi[]
  readonly bos: string
  /** DS bileşenlerinin (DataTable, RecordPeek) sözcükleri: sayfanın sunucu bileşeninin verdiği metin. */
  readonly metin: Readonly<Record<string, string>>
}

export function TeklifPanosu({ teklifler, bos, metin, ...baglam }: TeklifPanosuProps) {
  const { M, dil, bugun } = baglam
  const yerel = dil === 'en' ? 'en-GB' : 'tr-TR'
  const [bakilan, setBakilan] = useState<string | null>(null)
  const [ileti, setIleti] = useState('')
  const { acik, kapali } = panoSutunlari(teklifler)
  const toplamYazisi = (liste: readonly TeklifKaydi[]): string => {
    const t = paraToplami(liste)
    return t === null ? '' : tutarYazisi(t.toplam, t.para, yerel)
  }
  const durumdakiler =(d: UiDurum): TeklifKaydi[] => teklifler.filter((t) => t.durum === d)

  const satirlar: DataTableSatir[] = teklifler.map((t) => {
    const neden = gecikmeNedeni(t, bugun)
    return {
      id: t.id,
      pano: t.durum,
      soluk: t.durum === 'kayip' || t.durum === 'suresi_doldu',
      vurgu: neden === null ? undefined : 'gecikti',
      hucreler: { no: t.no ?? M('bl.d-taslak'), cari: t.musteri },
      panoKart: teklifPanoKarti(t, { M, dil, bugun, maliyetYetkisi: baglam.maliyetYetkisi }),
    }
  })

  const bakilanKayit = bakilan === null ? undefined : teklifler.find((t) => t.id === bakilan)
  const bakis = bakilanKayit === undefined ? null : teklifBakisi(bakilanKayit, baglam)

  return (
    <>
      {ileti === '' ? null : (
        <p role="status" aria-live="polite" style={{ margin: 0, fontSize: 'var(--size-body-small)', fontWeight: 600, color: 'hsl(var(--text-strong))' }}>
          {ileti}
        </p>
      )}
      <DataTable
        etiket={M('pn.teklifler')}
        kip="pano"
        sutunlar={[
          { id: 'no', ad: M('pj.t-no') },
          { id: 'cari', ad: M('pj.t-cari') },
        ]}
        satirlar={satirlar}
        pano={{
          alan: 'durum',
          sutunlar: [...acik, ...kapali].map((d) => {
            const liste = durumdakiler(d)
            const ort = baglam.maliyetYetkisi === true ? ortalamaKar(liste) : null
            const eski = enEskiGun(liste, bugun)
            return {
              id: d,
              ad: M(durumAnahtari(d)),
              // Sütun başı simgesi (prototip `durumGorunum(d).simge`, 12-03 OPS-540); kalıp 16 px img çizer.
              simge: durumSimgesi(d),
              toplam: toplamYazisi(liste),
              alt: doldurSayili(M, 'tk.pano-n', 'tkl.teklif-tek', liste.length),
              // Sütun başında ortalama kâr (prototip `ort`: yalnız maliyet yetkisinde ve ölçülebiliyorsa).
              ...(ort === null ? {} : { kar: doldur(M('tk.pano-s-kar'), { n: karYazisi(ort, dil) }) }),
              // "En eski n gün" (prototip 104: sütundaki en uzun bekleme); boş sütunda ve tarih okunamazsa alan verilmez (uydurma "0" yok).
              ...(eski === null ? {} : { eski: doldur(M('tk.pano-s-eski'), { n: eski }) }),
              // Taslak sütununun altında "+ Teklif ekle": teklif yazma yolu bu dilimde yok, basınca "Henüz açık değil" (prototip: belgeGit).
              ...(d === 'taslak' ? { ekle: { ad: M('tk.pano-ekle'), onClick: () => setIleti(M('pu.henuz-acik-degil')) } } : {}),
            }
          }),
          kapali: [...kapali],
          kapaliAd: M('tk.pano-kapali'),
          kapaliToplam: toplamYazisi(teklifler.filter((t) => kapali.includes(t.durum))),
          // Özet (açık · kazanma · süresi dolacak · cevapsız) sayfa başlığındadır, durum payı çubuğu başlığın altında listeyle ortak çizilir (prototip `ozetDisarda`, `payDisarda`).
          ozetDisarda: true,
          payDisarda: true,
        }}
        onSatir={(id) => setBakilan(id)}
        bos={bos}
        metin={metin}
        dil={dil === 'en' ? 'EN' : 'TR'}
      />
      <RecordPeek
        acik={bakis !== null}
        onKapat={() => setBakilan(null)}
        baslik={bakis?.baslik}
        alt={bakis?.alt}
        uyari={bakis?.uyari}
        rozet={bakis?.rozet}
        eylemler={bakis?.eylemler}
        ozet={bakis?.ozet ?? []}
        metin={metin}
      >
        {bakis?.govde ?? null}
      </RecordPeek>
    </>
  )
}
