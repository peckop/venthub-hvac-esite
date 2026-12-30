import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@db/database.types'
import { Suspense } from 'react'
import { Button } from '@/components/ds/button/Button'
import { LoadingSkeleton } from '@/components/ds/data/LoadingSkeleton'
import { ListeSayfasi } from '@/components/panel/liste'
import { metinDoldur } from '@/components/panel/liste/metin'
import type { UrunMetni } from '@/components/panel/urunler/metin'
import { HenuzDugmesi } from '@/components/panel/urunler/henuz-dugmesi'
import { IceAktarDugmesi, IceAktarSaglayici, type IceAktarSaglayiciEylemleri } from '@/components/panel/urunler/ice-aktar-saglayici'
import { SeriListe, type SeriListeDurumu } from '@/components/panel/urunler/seri-liste'
import { UrunlerListe, type UrunListeDurumu } from '@/components/panel/urunler/urunler-liste'
import { fiyatlarAdresi, yeniUrunAdresi } from '@/components/panel/urunler/yeni-urun'
import type { Dil } from '@/lib/dil'
import type { SunucuSeciliDisaAktar } from '@/components/panel/liste'
import type { KimlikSonucu } from '@/lib/panel/liste/tipler'
import type { SeriSatiri } from '@/lib/panel/urunler/seri-tipler'
import type { UrunSatiri } from '@/lib/panel/urunler/tipler'
import { KURULU_SAYFALAR, PANEL_KOKU, tabanAdresi } from '@/lib/panel/adres'
import { adresiOku } from '@/lib/panel/liste/adres'
import { URUN_BOYUT, urunSorgusu } from '@/lib/panel/urunler/esleme'
import { kiraciKimligiOku } from '@/lib/panel/urunler/kiraci'
import { agaciOku, serileriOku, urunleriOku } from '@/lib/panel/urunler/okuma'
import { modelSayilariOku } from '@/lib/panel/urunler/sayim'
import { serileriListele } from '@/lib/panel/urunler/seri-okuma'
import { panelSimgeleri } from '@/components/kabuk/panel-simge'
import { seriSorgusu, seviyeGecisi, seviyeOku, siteKipiMi, type UrunSeviyesi } from '@/lib/panel/urunler/seri-esleme'
import { turAdlariOku } from '@/lib/panel/urunler/tur-okuma'

import { iceAktarMetniDilden, urunMetniDilden } from './metin-dilden'

/**
 * Panel › Ürünler sayfa GÖVDESİ (TSR-259, URN-380, URN-384): üretim sayfası (`page.tsx`) ve ölçüm yolu (`(panel-olcum)`) AYNI gövdeyi çizer.
 * İstemci ve temiz `sorgu` (sayfanın `urunSorgusuUret`ten geçirdiği adres sorgusu) PARAMETREDİR; seri adresinin yönlendirmesi çağıran sayfadadır.
 * Bu dosya kapı çağırmaz, istemci kurmaz ve ortam bayrağı okumaz.
 */
export function UrunlerGovdesi({ supabase, lang, sorgu, taban = PANEL_KOKU, iceAktar, kimlikler }: { supabase: SupabaseClient<Database>; lang: Dil; sorgu: string; taban?: string; iceAktar?: IceAktarSaglayiciEylemleri; kimlikler?: KimlikEylemleri }) {
  const seviye = seviyeOku(sorgu)
  const metin = urunMetniDilden(lang)
  const HAD = metin['pu.henuz-acik-degil'] ?? ''
  // Site kipi (URN-384, `?kip=site`): yalnız görünüş; başlık "Sitede ürünler", Ekle/İçe/Dışa aktar ve başlangıç kartları yok (prototip urunler-mantik.js:97, :121).
  const siteKipi = siteKipiMi(sorgu)
  // Seri · Model hap süzgeci (UR-4): geçiş adreste (`seviyeGecisi`); adres tabanı çağıranındır (üretimde `/<dil>/panel`, ölçüm yolunda `/<dil>/panel-olcum`).
  const yol = tabanAdresi(taban, lang, KURULU_SAYFALAR.urunler ?? 'urunler')
  const seviyeAdresi = (hedef: UrunSeviyesi): string => {
    const qs = seviyeGecisi(sorgu, hedef)
    return qs === '' ? yol : `${yol}?${qs}`
  }
  const seviyeAdresleri = { seri: seviyeAdresi('seri'), model: seviyeAdresi('model') }
  // "Yeni ürün" (UL-74): kurulu ürün kartının yeni ürün kabuğu. Adres kurulu panel adresidir; ölçüm yolunda da aynıdır (kart ölçüm yolunda çizilmez, kapı ister).
  const yeniAdres = yeniUrunAdresi(lang)

  const sayfa = (
    // Ortak liste sayfası kalıbı (TSR-277): H1 + yan boşluk 24 `ListeSayfasi`, hap süzgeç + ana düğme `ListeSuzgecSatiri`. Prototipte bu ekranda alt metin yoktur.
    <ListeSayfasi
      kirinti={{ ad: metin['pn.anasayfa'] ?? '', adres: tabanAdresi(taban, lang), geriAd: `${metin['pn.geri'] ?? ''}: ${metin['pn.anasayfa'] ?? ''}` }}
      baslik={siteKipi ? metin['pn.site-urunler'] ?? '' : seviye === 'seri' ? metin['pn.seriler'] ?? '' : metin['pu.baslik'] ?? ''}
      baslikEylemTelefon={
        // Telefon (prototip 375 ölçümü): başlık satırında yalnız Dışa aktar, İçe aktar (bu sırayla, sağa yaslı); "Yeni ürün" alt gezinmedeki "+ Yeni"dedir.
        siteKipi ? undefined : (
          <>
            <HenuzDugmesi yazi={HAD}>{metin['pu.disa']}</HenuzDugmesi>
            <IceAktarDugmesi tur="ana" yazi={HAD}>
              {metin['pu.ice']}
            </IceAktarDugmesi>
          </>
        )
      }
      baslikEylem={
        // Eylem seti (prototip, UL-74..76; TSR-282: başlık satırının sağında, PanelUrunler.dc.html:15, urunler-mantik.js:91): İçe aktar, Dışa aktar, Yeni ürün (ana düğme, en sağda).
        // Kaydet/Geri al ve "Kayıtlı" yoktur (taslak değişiklik üreten eylem yok). İçe/Dışa aktarma arka ucu yok: yerinde, devre dışı. "Yeni ürün" ürün kartının yeni ürün
        // kabuğuna gider; adres çözülmezse kapalı kalır. Site kipinde hiçbiri çizilmez.
        siteKipi ? undefined : (
          <>
            <IceAktarDugmesi yazi={HAD}>{metin['pu.ice']}</IceAktarDugmesi>
            <HenuzDugmesi yazi={HAD}>{metin['pu.disa']}</HenuzDugmesi>
            {yeniAdres === null ? (
              <Button tur="ana" disabled aria-disabled="true" title={HAD}>
                {metin['pu.ekle']}
              </Button>
            ) : (
              <Button tur="ana" href={yeniAdres}>
                {metin['pu.ekle']}
              </Button>
            )}
          </>
        )
      }
    >
      {/* Yükleniyor (UL-85): yalnız veri bölümü akar; başlık ve eylemler hemen gelir (kural 5: sınır uç bileşeni sarar, sayfa kökünü değil). */}
      <Suspense fallback={<LoadingSkeleton tur="kart" adet={6} etiket={metin['pu.yukleniyor']} />}>
        {seviye === 'seri' ? (
          <SerilerVerisi supabase={supabase} sorgu={sorgu} dil={lang} metin={metin} seviyeAdresleri={seviyeAdresleri} kimlikler={kimlikler} />
        ) : (
          <UrunlerVerisi supabase={supabase} sorgu={sorgu} dil={lang} metin={metin} seviyeAdresleri={seviyeAdresleri} taban={taban} kimlikler={kimlikler} />
        )}
      </Suspense>
    </ListeSayfasi>
  )
  // Eylemler verilmediyse (ölçüm yolu) ve site kipinde İçe aktar yoktur ya da eskisi gibi "Henüz açık değil" kalır.
  if (iceAktar === undefined || siteKipi) return sayfa
  return (
    <IceAktarSaglayici eylemler={iceAktar} dil={lang} metin={iceAktarMetniDilden(lang)} yazi={HAD}>
      {sayfa}
    </IceAktarSaglayici>
  )
}

/** "Süzgece uyan N satırın hepsini seç" sunucu eylemleri (URN-435; `kimlik-eylemi.ts`). Verilmediyse (ölçüm yolu) düğme çıkmaz. */
export interface KimlikEylemleri {
  urun: (sorgu: string) => Promise<KimlikSonucu>
  seri: (sorgu: string, dil: string) => Promise<KimlikSonucu>
  /** SEÇİLİ satırların iz yazan dışa aktarması (kimlikle, sunucudan; süzgeçle kesişmez). */
  urunSecili?: (kimlikler: readonly string[], dil: 'tr' | 'en') => ReturnType<SunucuSeciliDisaAktar<UrunSatiri>>
  seriSecili?: SunucuSeciliDisaAktar<SeriSatiri>
}

interface UrunlerVerisiProps {
  kimlikler?: KimlikEylemleri
  supabase: SupabaseClient<Database>
  sorgu: string
  dil: Dil
  metin: UrunMetni
  seviyeAdresleri: Readonly<Record<'seri' | 'model', string>>
  /** Ürün kartı bağlantılarının tabanı (`PANEL_KOKU` ya da `PANEL_OLCUM_KOKU`). */
  taban?: string
}

/** Seri seviyesinin veri bileşeni (Suspense içinde): `katalog_aile` sayfa başına okunur; hatalar durum olarak döner, fırlatmaz. */
async function SerilerVerisi({ supabase, sorgu, dil, metin, seviyeAdresleri, kimlikler }: UrunlerVerisiProps) {
  const kiraci = await kiraciKimligiOku(supabase)
  const okuma = await serileriListele(supabase, kiraci, seriSorgusu(adresiOku(sorgu), dil))
  const durum: SeriListeDurumu = okuma.durum
  return (
    <SeriListe
      durum={durum}
      satirlar={okuma.durum === 'tamam' ? okuma.sayfa.satirlar : []}
      toplam={okuma.durum === 'tamam' ? okuma.sayfa.toplam : 0}
      sayfa={okuma.durum === 'tamam' ? okuma.sayfa.sayfa : 1}
      boyut={okuma.durum === 'tamam' ? okuma.sayfa.boyut : URUN_BOYUT}
      sorgu={sorgu}
      dil={dil}
      metin={metin}
      seviyeAdresleri={seviyeAdresleri}
      kimlikleriOku={kimlikler?.seri}
      seciliDisaAktar={kimlikler?.seriSecili}
    />
  )
}

/** Veriyi okuyan sunucu bileşeni (Suspense içinde). Okuma hataları durum olarak döner, fırlatmaz. */
async function UrunlerVerisi({ supabase, sorgu, dil, metin, seviyeAdresleri, taban = PANEL_KOKU, kimlikler }: UrunlerVerisiProps) {
  const rpc = urunSorgusu(adresiOku(sorgu))
  // Kiracı önce: seri okuması da kiracı süzgeciyle gider (URN-382); kiracı yoksa hiçbir okuma sorgu atmaz.
  const kiraci = await kiraciKimligiOku(supabase)
  const [seriler, okuma, agac, sayilar] = await Promise.all([
    serileriOku(supabase, kiraci),
    urunleriOku(supabase, kiraci, rpc),
    agaciOku(supabase, kiraci),
    modelSayilariOku(supabase, kiraci),
  ])
  const durum: UrunListeDurumu = okuma.durum
  const satirlar = okuma.durum === 'tamam' ? okuma.sayfa.satirlar : []
  const toplam = okuma.durum === 'tamam' ? okuma.sayfa.toplam : 0
  // Tür adı (prototip: gerçek tür): sayfadaki serilerin türü, yalnız o sayfanın seri kimlikleriyle (tüm model okuması yok). Okunamazsa Tür hücresi "Henüz açık değil" kalır.
  const turler = satirlar.length === 0 ? null : await turAdlariOku(supabase, kiraci, satirlar.map((k) => k.aileId))
  // Alt şerit: sayılar okunamadıysa verilmez, şerit `{n} kayıt` yazar. "Süzgeçte" = adres süzgecinin toplamı.
  const sablon = metin['pu.ozet-model'] ?? ''
  const sayi = new Intl.NumberFormat(dil === 'en' ? 'en-GB' : 'tr-TR', { maximumFractionDigits: 0 })
  const durumMetni =
    sayilar === null || (okuma.durum !== 'tamam' && okuma.durum !== 'bos') || sablon === '' ? undefined : metinDoldur(sablon, { n: sayi.format(sayilar.toplam), g: sayi.format(sayilar.gizli), b: sayi.format(toplam) })
  return (
    <UrunlerListe
      durum={durum}
      satirlar={okuma.durum === 'tamam' ? okuma.sayfa.satirlar : []}
      toplam={okuma.durum === 'tamam' ? okuma.sayfa.toplam : 0}
      sayfa={okuma.durum === 'tamam' ? okuma.sayfa.sayfa : 1}
      boyut={okuma.durum === 'tamam' ? okuma.sayfa.boyut : URUN_BOYUT}
      sorgu={sorgu}
      seriler={seriler.durum === 'tamam' ? seriler.seriler : []}
      seriDurumu={seriler.durum}
      agac={agac}
      dil={dil}
      metin={metin}
      seviyeAdresleri={seviyeAdresleri}
      turAdlari={turler !== null && turler.durum === 'tamam' ? turler.adlar : undefined}
      aileKodlari={turler !== null && turler.durum === 'tamam' ? turler.kodlar : undefined}
      durumMetni={durumMetni}
      kimlikleriOku={kimlikler?.urun}
      seciliDisaAktar={kimlikler?.urunSecili}
      kartTaban={taban}
      baslangicHedefleri={{ yeniAdres: yeniUrunAdresi(dil), fiyatlarAdresi: fiyatlarAdresi(dil) }}
      gorunumSimgeleri={{ tablo: panelSimgeleri().gorunumTablo ?? '', kart: panelSimgeleri().gorunumKart ?? '' }}
    />
  )
}
