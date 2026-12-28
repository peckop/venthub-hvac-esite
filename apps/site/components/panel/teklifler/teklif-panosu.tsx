'use client'

import { useState } from 'react'

import { DataTable, type DataTableSatir } from '@/components/ds/data/DataTable'
import { RecordPeek } from '@/components/ds/erp/RecordPeek'
import { durumAnahtari, durumSinifi, GECERLILIK_ISLEYEN, type UiDurum } from '@/lib/panel/teklifler/durum'
import { doldur } from '@/lib/panel/teklifler/doldur'
import { CEVAP_GUN, DOLACAK_GUN, gecikmeNedeni, gunFarki, ortalamaKar, panoSutunlari, paraToplami, revizyonEtiketi, tutarYazisi } from '@/lib/panel/teklifler/gorunum'
import { karOrani, type TeklifKaydi } from '@/lib/panel/teklifler/okuma'

import { karYazisi, siradakiYazisi, teklifBakisi, type TabloBaglami } from './tablo'

/**
 * Teklif PANOSU (STS-141; prototip teklifler-mantik.js 99-116): durum sütunları ve kartlar. Üst özet (açık, kazanma oranı, süresi dolacak, cevapsız) pano içinde DEĞİL,
 * sayfa başlığındadır (`pano.ozetDisarda`, prototip `payDisarda`/`baslik-ek`; çizen `TeklifBaslikOzeti`, kalıp `ozetBaslik` yuvası). SALT OKUNUR: kart sürüklenmez
 * (`onTasi` yok, durum geçişi bu dilimde kapalı). "En eski n gün" bu dilimde yoktur (durum geçmişi canlıda okunmuyor), sütun başlığında hiç çizilmez. Karta basınca hızlı bakış açılır.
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
  const kartKari = (k: number) => ({ yazi: karYazisi(k, dil), yuzde: Math.min(100, Math.abs(k)), eksi: k < 0, ipucu: M('tk.k-oran') })
  const durumdakiler =(d: UiDurum): TeklifKaydi[] => teklifler.filter((t) => t.durum === d)

  const satirlar: DataTableSatir[] = teklifler.map((t) => {
    const g = GECERLILIK_ISLEYEN.includes(t.durum) ? gunFarki(t.gecerlilik, bugun) : null
    const neden = gecikmeNedeni(t, bugun)
    return {
      id: t.id,
      pano: t.durum,
      soluk: t.durum === 'kayip' || t.durum === 'suresi_doldu',
      vurgu: neden === null ? undefined : 'gecikti',
      hucreler: { no: t.no ?? M('bl.d-taslak'), cari: t.musteri },
      panoKart: {
        no: t.no ?? M('bl.d-taslak'),
        noYok: t.no === null,
        // Revizyon etiketi yalnız 2. ve sonraki revizyonda (prototip `b.revizyon ? ... : ''`, tablodaki "Rev. n" ile aynı kural).
        ...(t.revizyon > 1 ? { rev: revizyonEtiketi(t.revizyon) } : {}),
        kalan: g === null ? null : { yazi: g < 0 ? M('tk.pano-gecti') : doldur(M('tk.pano-gun'), { n: g }), ton: g < 0 ? 'tehlike' : g <= DOLACAK_GUN ? 'uyari' : 'nesnel', ipucu: M('ta.gecerlilik_t') },
        durum: { ad: M(durumAnahtari(t.durum)), sinif: durumSinifi(t.durum) },
        musteri: t.musteri === '' ? M('tk.pano-musterisiz') : t.musteri,
        meta: t.kalemler.length === 0 ? [] : [{ yazi: doldur(M('tk.pano-kalem'), { n: t.kalemler.length }) }],
        gecikti: neden === null ? null : { yazi: M('tk.pano-gecikti'), ipucu: doldur(M(`tk.pano-gecikti-${neden}`), { n: CEVAP_GUN }) },
        // Kartın "Sıradaki: …" satırı (prototip `adim: B.siradaki`): yalnız ad, yazan iş açılmaz; ana işi olmayan durumda alan verilmez.
        ...(siradakiYazisi(t.durum, M) === '' ? {} : { adim: siradakiYazisi(t.durum, M) }),
        tutar: t.genel === null ? '' : tutarYazisi(t.genel, t.para, yerel),
        // Kâr yalnız maliyet yetkisinde (yetkisizde alan hiç yok: değer sunucuda süzüldü, kart onu taşımaz). Kâr ÖLÇÜLEMİYORSA alan hiç verilmez
        // (prototip `kar != null ? {...} : null`: "–" ve boş çubuk çizilmez). Sorumlu yoksa avatar çizilmez.
        ...(baglam.maliyetYetkisi === true && karOrani(t) !== null ? { kar: kartKari(karOrani(t) ?? 0) } : {}),
        kisi: t.sorumlu === null ? null : { ad: t.sorumlu.ad, ben: t.sorumlu.ben },
      },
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
            return {
              id: d,
              ad: M(durumAnahtari(d)),
              toplam: toplamYazisi(liste),
              alt: doldur(M('tk.pano-n'), { n: liste.length }),
              // Sütun başında ortalama kâr (prototip `ort`: yalnız maliyet yetkisinde ve ölçülebiliyorsa).
              ...(ort === null ? {} : { kar: doldur(M('tk.pano-s-kar'), { n: karYazisi(ort, dil) }) }),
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
