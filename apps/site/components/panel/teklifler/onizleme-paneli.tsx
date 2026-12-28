import { RecordPeek } from '@/components/ds/erp/RecordPeek'
import { Badge } from '@/components/ds/surface/Badge'
import { durumAnahtari, durumSinifi } from '@/lib/panel/teklifler/durum'
import { kalemAdi, revizyonEtiketi, tutarYazisi } from '@/lib/panel/teklifler/gorunum'
import { siradakiAdim } from '@/lib/panel/teklifler/menu'
import { karOrani, type TeklifKaydi } from '@/lib/panel/teklifler/okuma'
import { panelTarih } from '@/lib/panel/tarih'

import { gecikmeYazisi, karYazisi, type TabloBaglami } from './tablo'

/**
 * Teklifler sağ ÖNİZLEME paneli (STS-141; prototip teklifler-mantik.js 159-164 `ttSag`): tablonun sağında YERLEŞİK (`RecordPeek yerinde`), liste kabının iç genişliği yeterli ve tercih açıkken.
 * Satır seçilmemişse "Önizlemek için bir satıra basın." yazar. SALT OKUNUR: Aç ve yazan işlemler çizilmez ya da kapalıdır; maliyet, kâr ve görüşme verisi bu dilimde
 * okunmadığından uydurulmaz, "Henüz açık değil" yazar (hızlı bakış çekmecesiyle aynı kural, `teklifBakisi`). Kayıt listeden düşmüşse (süzgeç, yeniden okuma) boş hâl çizilir.
 */
export interface OnizlemePaneliProps {
  readonly kayit: TeklifKaydi | undefined
  readonly baglam: TabloBaglami
  /** DS bileşeninin (RecordPeek) sözcükleri: sayfanın sunucu bileşeninin verdiği metin. */
  readonly metin: Readonly<Record<string, string>>
}

export function OnizlemePaneli({ kayit, baglam, metin }: OnizlemePaneliProps) {
  const { M, dil } = baglam
  if (kayit === undefined) return <RecordPeek yerinde acik metin={metin} bos={M('tk.tt-onz-bos')} />
  const yerel = dil === 'en' ? 'en-GB' : 'tr-TR'
  const acikDegil = M('pu.henuz-acik-degil')
  const durumAd = M(durumAnahtari(kayit.durum))
  const adim = siradakiAdim(kayit.durum)
  return (
    <RecordPeek
      yerinde
      acik
      metin={metin}
      baslik={kayit.no ?? M('bl.d-taslak')}
      rozet={
        <Badge sinif={durumSinifi(kayit.durum)} durum={kayit.durum}>
          {durumAd}
        </Badge>
      }
      // Revizyon etiketi yalnız 2. ve sonraki revizyonda (tablodaki "Rev. n" ile aynı kural); ilk revizyonda "R1" yazılmaz.
      alt={[kayit.musteri, kayit.revizyon > 1 ? revizyonEtiketi(kayit.revizyon) : ''].filter((p) => p !== '').join(' · ')}
      uyari={gecikmeYazisi(kayit, baglam)}
      ozet={[
        [M('tk.tt-net'), tutarYazisi(kayit.vergisiz, kayit.para, yerel)],
        // Maliyet ve Kâr YALNIZ maliyet yetkisinde çizilir (yetkisizde satır hiç yok; değer sunucuda süzülür, istemciye hiç gelmez). Maliyet bu dilimde okunmaz: "—".
        ...(baglam.maliyetYetkisi === true
          ? ([
              // RecordPeek boş ("—") değeri satırla birlikte düşürür; veri okunmadığı için satır "Henüz açık değil" yazar (Proje satırıyla aynı kural).
              [M('tk.tt-maliyet'), acikDegil],
              [M('tk.tt-kar'), karOrani(kayit) === null ? acikDegil : karYazisi(karOrani(kayit) ?? 0, dil)],
            ] as Array<[string, string]>)
          : []),
        [M('tk.genel'), tutarYazisi(kayit.genel, kayit.para, yerel)],
        [M('ta.gecerlilik_t'), kayit.gecerlilik === null ? '—' : panelTarih(kayit.gecerlilik)],
        [M('pj.proje'), kayit.projeBagli ? acikDegil : '—'],
      ]}
      bolumler={[
        {
          baslik: M('tk.tt-kalemler'),
          satirlar: kayit.kalemler.slice(0, 4).map((k) => ({ ad: kalemAdi(k, yerel), deger: k.tutar === null ? '—' : tutarYazisi(k.tutar, kayit.para, yerel) })),
        },
        { baslik: M('tk.tt-gorusmeler'), satirlar: [{ ad: acikDegil }] },
      ]}
      // Ana eylem durumun sıradaki işidir (prototip `ttSag`, 162: `an`); ana işi olmayan durumda (siparişe döndü, reddedildi, iptal) hiç çizilmez. Yazan hiçbir iş açık
      // değildir: hepsi kapalı çizilir. Aç da kapalıdır (belge sayfası yok) ve ana değildir.
      eylemler={[...(adim === null ? [] : [{ ad: M(adim.anahtarlar[0] ?? ''), ana: true, disabled: true }]), { ad: M('pn.ac'), disabled: true }]}
    />
  )
}
