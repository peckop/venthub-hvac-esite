'use client'

import { useState } from 'react'

import { DataTable, type DataTableSatir } from '@/components/ds/data/DataTable'
import { RecordPeek } from '@/components/ds/erp/RecordPeek'
import { ACIK_DURUMLAR, durumAnahtari, durumSinifi, GECERLILIK_ISLEYEN, type UiDurum } from '@/lib/panel/teklifler/durum'
import { doldur } from '@/lib/panel/teklifler/doldur'
import { acikSayisi, CEVAP_GUN, DOLACAK_GUN, gecikmeNedeni, gunFarki, type HizliKimlik, hizliSayilari, kazanmaOrani, panoSutunlari, paraToplami, revizyonEtiketi, tutarYazisi } from '@/lib/panel/teklifler/gorunum'
import type { TeklifKaydi } from '@/lib/panel/teklifler/okuma'

import { teklifBakisi, type TabloBaglami } from './tablo'

/**
 * Teklif PANOSU (STS-141; prototip teklifler-mantik.js 99-116): durum sütunları, kartlar, üst özet (açık, kazanma oranı, süresi dolacak, cevapsız; özet öğeleri hızlı
 * görünümü açar) ve tutar dağılımı. SALT OKUNUR: kart sürüklenmez (`onTasi` yok, durum geçişi bu dilimde kapalı). Ortalama kâr ve "en eski n gün" bu dilimde yoktur
 * (maliyet ve durum geçmişi canlıda okunmuyor), özette hiç çizilmez. Karta basınca hızlı bakış açılır.
 */
export interface TeklifPanosuProps extends TabloBaglami {
  readonly teklifler: readonly TeklifKaydi[]
  readonly hizli: HizliKimlik
  readonly onHizli: (kimlik: HizliKimlik) => void
  readonly bos: string
  /** DS bileşenlerinin (DataTable, RecordPeek) sözcükleri: sayfanın sunucu bileşeninin verdiği metin. */
  readonly metin: Readonly<Record<string, string>>
}

export function TeklifPanosu({ teklifler, hizli, onHizli, bos, metin, ...baglam }: TeklifPanosuProps) {
  const { M, dil, bugun } = baglam
  const yerel = dil === 'en' ? 'en-GB' : 'tr-TR'
  const [bakilan, setBakilan] = useState<string | null>(null)
  const { acik, kapali } = panoSutunlari(teklifler)
  const sayilar = hizliSayilari(teklifler, bugun)
  const yuz = (v: number): string => `%${v.toLocaleString(yerel, { maximumFractionDigits: 1 })}`
  const toplamYazisi = (liste: readonly TeklifKaydi[]): string => {
    const t = paraToplami(liste)
    return t === null ? '' : tutarYazisi(t.toplam, t.para, yerel)
  }
  const durumdakiler = (d: UiDurum): TeklifKaydi[] => teklifler.filter((t) => t.durum === d)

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
        rev: revizyonEtiketi(t.revizyon),
        kalan: g === null ? null : { yazi: g < 0 ? M('tk.pano-gecti') : doldur(M('tk.pano-gun'), { n: g }), ton: g < 0 ? 'tehlike' : g <= DOLACAK_GUN ? 'uyari' : 'nesnel', ipucu: M('ta.gecerlilik_t') },
        durum: { ad: M(durumAnahtari(t.durum)), sinif: durumSinifi(t.durum) },
        musteri: t.musteri === '' ? M('tk.pano-musterisiz') : t.musteri,
        meta: t.kalemler.length === 0 ? [] : [{ yazi: doldur(M('tk.pano-kalem'), { n: t.kalemler.length }) }],
        gecikti: neden === null ? null : { yazi: M('tk.pano-gecikti'), ipucu: doldur(M(`tk.pano-gecikti-${neden}`), { n: CEVAP_GUN }) },
        tutar: t.genel === null ? '' : tutarYazisi(t.genel, t.para, yerel),
      },
    }
  })

  const kazanma = kazanmaOrani(teklifler)
  const acikListe = teklifler.filter((t) => ACIK_DURUMLAR.includes(t.durum))
  const acikToplam = toplamYazisi(acikListe)
  const bakilanKayit = bakilan === null ? undefined : teklifler.find((t) => t.id === bakilan)
  const bakis = bakilanKayit === undefined ? null : teklifBakisi(bakilanKayit, baglam)

  return (
    <>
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
            return { id: d, ad: M(durumAnahtari(d)), toplam: toplamYazisi(liste), alt: doldur(M('tk.pano-n'), { n: liste.length }) }
          }),
          kapali: [...kapali],
          kapaliAd: M('tk.pano-kapali'),
          kapaliToplam: toplamYazisi(teklifler.filter((t) => kapali.includes(t.durum))),
          ozet: [
            { ad: M('tk.hz-acik'), deger: `${acikSayisi(teklifler)}${acikToplam === '' ? '' : ` · ${acikToplam}`}`, onClick: () => onHizli(hizli === 'acik' ? '' : 'acik'), secili: hizli === 'acik' },
            { ad: M('so.s-kazanma'), deger: kazanma === null ? '—' : yuz(kazanma), ipucu: M('so.kisi-alt') },
            { ad: M('tk.hz-dolacak'), deger: String(sayilar.dolacak), uyari: sayilar.dolacak > 0, onClick: () => onHizli(hizli === 'dolacak' ? '' : 'dolacak'), secili: hizli === 'dolacak' },
            { ad: M('tk.hz-cevapsiz'), deger: String(sayilar.cevapsiz), uyari: sayilar.cevapsiz > 0, onClick: () => onHizli(hizli === 'cevapsiz' ? '' : 'cevapsiz'), secili: hizli === 'cevapsiz', ipucu: doldur(M('tk.pano-cevapsiz-ipucu'), { n: CEVAP_GUN }) },
          ],
          // Durum payı çubuğu sayfa başlığının altında, listeyle ve panoyla ortak çizilir (prototip `payDisarda`).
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
