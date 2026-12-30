import type { DataTablePanoKart } from '@/components/ds/data/DataTable'
import { durumAnahtari, durumRozetAdi, durumSinifi, GECERLILIK_ISLEYEN } from '@/lib/panel/teklifler/durum'
import { doldur, doldurSayili } from '@/lib/panel/teklifler/doldur'
import { beklemeGunu, CEVAP_GUN, DOLACAK_GUN, gecikmeNedeni, gunFarki, revizyonEtiketi, tutarYazisi } from '@/lib/panel/teklifler/gorunum'
import { karOrani, type TeklifKaydi } from '@/lib/panel/teklifler/okuma'

import { karYazisi, siradakiYazisi, type TabloBaglami } from './tablo'

/**
 * Teklif kartı (STS-141; canlı şablon panel-teklifler/PanelTeklifler.dc.html + _kart/teklifler-mantik.js `PanoKart`): TEK eşleme, üç yerde kullanılır: Pano sütunlarındaki kart,
 * Kart görünümü ve telefon kartı (kalıp yuvası `panoKart`, TSR-307). Kip ayrımı YOKTUR: prototipte Kart ile Pano aynı satır dizisini taşır (no + durum + gün çipi + ⋯ · cari ·
 * N kalem · Sıradaki · tutar + avatar). Tablodaki hesaplarla aynı kaynak: durum sınıfı (`durumSinifi`), gün çipi (`gunFarki`, `DOLACAK_GUN`), gecikme (`gecikmeNedeni`),
 * "Sıradaki" (`siradakiYazisi`), tutar (`tutarYazisi`). Aşama zinciri canlı şablonda hiçbir görünümde yoktur (şablonda zincir çizen kod yok); kaldırıldı.
 *
 * Telefon (kalıp `telKip`): "Sıradaki" aynı satırda (kâr + avatarın solunda, tek satır, taşan "…" ile kısalır; satır avatar yüzünden zaten vardır), bu yüzden kartı uzatmaz.
 *
 * Kâr/maliyet: `kar` alanı YALNIZ maliyet yetkisinde ve kâr ölçülebiliyorsa verilir; yetkisizde ya da veri yoksa anahtar hiç yoktur (kayıtta değer sunucuda zaten süzülür).
 * Tutar yoksa "—" yazılır (uydurma tutar ya da ₺0,00 yok). Sorumlu: kayıtta yoksa avatar YERİ yine çizilir, içinde "–" (22 px daire, aria-label "Sorumlu: –"); sorumlu
 * STS-154'ten beri atama okumasından gelir (`venthub_quote_assignments`; `venthub_quotes.user_id` müşteri hesabıdır); atama yoksa ya da okunamadıysa "–".
 */
export type TeklifKarti = DataTablePanoKart

export function teklifPanoKarti(t: TeklifKaydi, baglam: TabloBaglami): TeklifKarti {
  const { M, dil, bugun } = baglam
  const yerel = dil === 'en' ? 'en-GB' : 'tr-TR'
  const g = GECERLILIK_ISLEYEN.includes(t.durum) ? gunFarki(t.gecerlilik, bugun) : null
  const neden = gecikmeNedeni(t, bugun)
  const kar = baglam.maliyetYetkisi === true ? karOrani(t) : null
  const adim = siradakiYazisi(t.durum, M)
  const bekleme = beklemeGunu(t, bugun)
  return {
    no: t.no ?? M('bl.d-taslak'),
    noYok: t.no === null,
    // Revizyon etiketi yalnız 2. ve sonraki revizyonda (prototip `b.revizyon ? ... : ''`, tablodaki "Rev. n" ile aynı kural).
    ...(t.revizyon > 1 ? { rev: revizyonEtiketi(t.revizyon) } : {}),
    kalan: g === null ? null : { yazi: g < 0 ? M('tk.pano-gecti') : doldur(M('tk.pano-gun'), { n: g }), ton: g < 0 ? 'tehlike' : g <= DOLACAK_GUN ? 'uyari' : 'nesnel', ipucu: M('ta.gecerlilik_t') },
    // `durum`: durum kodu; rozet renkli hap (Badge `durum`) olur, yoksa kalıp `soluk/nesnel` rengine düşer (tablo hücresi aynı alanı verir).
    durum: { ad: durumRozetAdi(t.durum, M), sinif: durumSinifi(t.durum), durum: t.durum },
    musteri: t.musteri === '' ? M('tk.pano-musterisiz') : t.musteri,
    // Meta: "N kalem" + (gün > 0 ise) "N gündür" (prototip `bk ? [...]`: sıfır olan bilgi yazılmaz; durum sınırı yok). İpucu "{n} gündür {durum}".
    meta: [
      ...(t.kalemler.length === 0 ? [] : [{ yazi: doldurSayili(M, 'tk.pano-kalem', 'tkl.kalem-tek', t.kalemler.length) }]),
      ...(bekleme === null || bekleme <= 0 ? [] : [{ yazi: doldur(M('tk.pano-bekle'), { n: bekleme }), ipucu: doldur(M('tk.pano-bekle-ipucu'), { n: bekleme, d: M(durumAnahtari(t.durum)) }), sabit: true }]),
    ],
    gecikti: neden === null ? null : { yazi: M('tk.pano-gecikti'), ipucu: doldur(M(`tk.pano-gecikti-${neden}`), { n: CEVAP_GUN }) },
    // "Sıradaki: …" satırı (prototip `adim: B.siradaki`): her görünümde, yalnız ad, yazan iş açılmaz; ana işi olmayan durumda alan verilmez.
    ...(adim === '' ? {} : { adim }),
    tutar: t.genel === null ? '—' : tutarYazisi(t.genel, t.para, yerel),
    // Kâr ÖLÇÜLEMİYORSA alan hiç verilmez (prototip `kar != null ? {...} : null`: "–" ve boş çubuk çizilmez).
    ...(kar === null ? {} : { kar: { yazi: karYazisi(kar, dil), yuzde: Math.min(100, Math.abs(kar)), eksi: kar < 0, ipucu: M('tk.k-oran') } }),
    // Avatar yeri her zaman çizilir; sorumlu yoksa "–" (prototip `sorumlu ? sahip : '—'`, gri daire, title "Sorumlu yok").
    kisi: t.sorumlu === null ? { ad: '–', etiket: M('pj.t-sorumlu') } : { ad: t.sorumlu.ad, ben: t.sorumlu.ben },
  }
}
