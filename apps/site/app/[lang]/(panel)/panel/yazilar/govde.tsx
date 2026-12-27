import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'
import { Suspense } from 'react'
import { LoadingSkeleton } from '@/components/ds/data/LoadingSkeleton'
import { ListeSayfasi } from '@/components/panel/liste'
import { YaziListesi } from '@/components/panel/yazilar/yazi-listesi'
import type { Dil } from '@/lib/dil'
import { PANEL_KOKU, tabanAdresi } from '@/lib/panel/adres'
import { kiraciKimligiOku } from '@/lib/panel/urunler/kiraci'
import { tarihiYaz, type YaziSatiri, yazilariOku } from '@/lib/panel/yazilar/okuma'
import type { YaziGorunumu } from '@/lib/panel/yazilar/suzgec'
import { konuAdiBul, type YaziMetni, yaziMetniDilden } from './metin-dilden'

/**
 * Panel › Yazılar sayfa GÖVDESİ (TSR-262; şartname sartname-panelyazi YZ-2, YZ-3, YZ-16): üretim sayfası (`page.tsx`) ve ölçüm yolu (`(panel-olcum)`) AYNI gövdeyi çizer.
 * İstemci PARAMETREDİR: kapıyı ve hangi istemcinin verildiğini sayfa belirler (üretimde oturumlu sunucu istemcisi, ölçüm yolunda yalnız üç kilitten sonra sahte örnek veri).
 * Bu dosya kapı çağırmaz, istemci kurmaz ve ortam bayrağı okumaz.
 */
export function YazilarGovdesi({ supabase, lang, taban = PANEL_KOKU }: { supabase: SupabaseClient<Database>; lang: Dil; taban?: string }) {
  const metin = yaziMetniDilden(lang)
  return (
    // Ortak liste sayfası kalıbı (TSR-277): H1 + alt metin + yan boşluk 24 `ListeSayfasi`. Arama satırı ve iki bölüm veri bileşenindedir (`YaziListesi`).
    <ListeSayfasi
      depoKapsami={null}
      // Ana sayfa kırıntısı (masaüstü) ve telefon geri oku: ortak kalıp `kirinti` yuvası (ALT-476; Ürünler ve Talepler ile aynı bağlama).
      kirinti={{ ad: metin['pn.anasayfa'] ?? '', adres: tabanAdresi(taban, lang), geriAd: `${metin['pn.geri'] ?? ''}: ${metin['pn.anasayfa'] ?? ''}` }}
      baslik={metin['pn.yazilar'] ?? ''} alt={metin['ic.alt-liste']}
    >
      {/* Kural 5: sınır yalnız veri bölümünü sarar; başlık ve alt metin hemen gelir. */}
      <Suspense fallback={<LoadingSkeleton tur="kart" adet={6} etiket={metin['pu.yukleniyor']} />}>
        <YazilarVerisi supabase={supabase} dil={lang} metin={metin} />
      </Suspense>
    </ListeSayfasi>
  )
}

function gorunumeCevir(y: YaziSatiri, metin: YaziMetni): YaziGorunumu {
  const durumAd = y.durum === 'yayinda' ? metin['ic.d-yayinda'] : y.durum === 'taslak' ? metin['ic.d-taslak'] : metin['yz.d-arsiv']
  const tarih = tarihiYaz(y.tarih)
  return {
    id: y.id,
    kod: y.kod,
    ad: y.ad,
    adEn: y.adEn,
    durumAd: durumAd ?? '',
    durum: y.durum,
    konuAd: konuAdiBul(metin, y.konu),
    tarihMetni: tarih === '' ? '' : (metin['ic.guncel'] ?? '').replace('{t}', tarih),
    dilMetni: y.enEksik ? (metin['ic.en-eksik'] ?? '') : 'TR · EN',
    enEksik: y.enEksik,
  }
}

async function YazilarVerisi({ supabase, dil, metin }: { supabase: SupabaseClient<Database>; dil: Dil; metin: YaziMetni }) {
  const okuma = await yazilariOku(supabase, await kiraciKimligiOku(supabase))
  if (okuma.durum === 'olculemedi') return <p role="alert">{metin['liste.okunamadi']}</p>
  if (okuma.durum === 'yetkisiz') return <p role="alert">{metin['liste.yetkisiz']}</p>
  return (
    <YaziListesi
      satirlar={okuma.yazilar.map((y) => gorunumeCevir(y, metin))}
      dil={dil}
      metin={{
        ara: metin['ic.ara'] ?? '',
        araEtiket: metin['t.ara-2'] ?? '',
        yeni: metin['ic.yeni'] ?? '',
        bos: metin['yz.liste-bos'] ?? '',
        hicYok: metin['yz.hic-yok'] ?? '',
        acikDegil: metin['pu.henuz-acik-degil'] ?? '',
        panelde: metin['ic.panelde'] ?? '',
        panelAlt: metin['ic.panelde-alt'] ?? '',
        // "Panelde yazılanlar" (YZ-3): taslakların var olup olmadığı bu oturumda görülemez; "yok" ya da "0" denmez (OPS şartı), nedeni söylenir.
        panelNot: metin['yz.yalniz-yayinda'] ?? '',
        sitede: metin['ic.sitede'] ?? '',
        siteAlt: metin['ic.sitede-alt'] ?? '',
      }}
    />
  )
}
