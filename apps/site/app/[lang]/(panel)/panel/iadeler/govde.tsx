import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'
import { Suspense } from 'react'
import { LoadingSkeleton } from '@/components/ds/data/LoadingSkeleton'
import { ListeBosKart, ListeKartlari, ListeSayfasi, ListeSuzgecSatiri } from '@/components/panel/liste'
import type { Dil } from '@/lib/dil'
import { PANEL_KOKU, tabanAdresi } from '@/lib/panel/adres'
import { sayaclar, SUZGEC_KIMLIKLERI, suzgecUyar, yeniyiUsteAl, type Suzgec } from '@/lib/panel/iadeler/gorunum'
import { IADE_SAYFA_SINIRI, iadeleriOku } from '@/lib/panel/iadeler/okuma'
import { kiraciKimligiOku } from '@/lib/panel/urunler/kiraci'
import { doldur } from '../site-siparisleri/metin-dilden'
import { type IadeEylemi, IadeKarti } from './iade-karti'
import { type IadeMetni, iadeMetniDilden } from './metin-dilden'

const YOL = 'iadeler'
const SUZGEC_ADI: Readonly<Record<Suzgec, 'sy.s-acik' | 'sy.s-bitti' | 'bb.s-hepsi'>> = {
  acik: 'sy.s-acik',
  kapanan: 'sy.s-bitti',
  hepsi: 'bb.s-hepsi',
}

/**
 * Panel › Site › İadeler sayfa GÖVDESİ (şartname IA-1..IA-7; STS-115 durum geçişi): üretim sayfası (`page.tsx`) ve ölçüm yolu (`(panel-olcum)`) AYNI gövdeyi çizer.
 * İstemci ve eylem PARAMETREDİR: üretimde oturumlu sunucu istemcisi ve `gecIade`; ölçüm yolunda yalnız sahte örnek veri ve `eylem` YOK (geçiş düğmeleri çizilir
 * ama devre dışıdır, hiçbir yazma çağrısı yapılmaz). Bu dosya kapı çağırmaz, istemci kurmaz ve ortam bayrağı okumaz.
 */
export function IadelerGovdesi({ supabase, lang, suzgec, eylem, taban = PANEL_KOKU }: { supabase: SupabaseClient<Database>; lang: Dil; suzgec: Suzgec; eylem?: IadeEylemi; taban?: string }) {
  const metin = iadeMetniDilden(lang)
  return (
    <ListeSayfasi
      depoKapsami={null}
      // Ana sayfa kırıntısı (masaüstü) ve telefon geri oku: ortak kalıp `kirinti` yuvası (ALT-476; Ürünler ve Talepler ile aynı bağlama).
      kirinti={{ ad: metin['pn.anasayfa'] ?? '', adres: tabanAdresi(taban, lang), geriAd: `${metin['pn.geri'] ?? ''}: ${metin['pn.anasayfa'] ?? ''}` }}
      baslik={metin['pn.site-iadeler']} alt={metin['sy.alt-iade']}
    >
      {/* Kural 5: sınır yalnız veri bölümünü sarar; başlık hemen gelir. */}
      <Suspense fallback={<LoadingSkeleton tur="kart" adet={4} etiket={metin['pu.yukleniyor']} />}>
        <IadelerVerisi supabase={supabase} metin={metin} lang={lang} suzgec={suzgec} eylem={eylem} taban={taban} />
      </Suspense>
    </ListeSayfasi>
  )
}

async function IadelerVerisi({ supabase, metin, lang, suzgec, eylem, taban }: { supabase: SupabaseClient<Database>; metin: IadeMetni; lang: Dil; suzgec: Suzgec; eylem?: IadeEylemi; taban: string }) {
  const okuma = await iadeleriOku(supabase, await kiraciKimligiOku(supabase))
  if (okuma.durum === 'olculemedi') return <p role="alert">{metin['liste.okunamadi']}</p>
  if (okuma.durum === 'yetkisiz') return <p role="alert">{metin['sy.goruntuleme-yok']}</p>
  const sayi = sayaclar(okuma.iadeler)
  const secenekler = SUZGEC_KIMLIKLERI.map((k) => ({ id: k, ad: doldur(metin[SUZGEC_ADI[k]], { n: sayi[k] }) }))
  // Adres tabanı çağıranındır: üretimde `/<dil>/panel`, ölçüm yolunda `/<dil>/panel-olcum` (sekme tıklaması ölçüm yolunda kalır).
  const adresler = Object.fromEntries(SUZGEC_KIMLIKLERI.map((k) => [k, `${tabanAdresi(taban, lang, YOL)}?s=${k}`]))
  const gorunen = yeniyiUsteAl(okuma.iadeler.filter((i) => suzgecUyar(suzgec, i.durum)))
  return (
    <>
      <ListeSuzgecSatiri
        secenekler={secenekler}
        secili={suzgec}
        adresler={adresler}
        etiket={metin['pn.site-iadeler']}
        eylem={{ ad: metin['sy.yeni-iade'] }}
        henuzAcik={metin['pu.henuz-acik-degil']}
      />
      {okuma.kesildi ? <p role="status">{doldur(metin['sy.iade-kesildi'], { n: IADE_SAYFA_SINIRI })}</p> : null}
      {gorunen.length === 0 ? (
        <ListeBosKart baslik={metin['sy.bos-iade']} aciklama={metin['sy.bos-ac-iade']} />
      ) : (
        <ListeKartlari etiket={metin['pn.site-iadeler']}>
          {gorunen.map((i) => (
            <li key={i.id}>
              <IadeKarti i={i} dil={lang} metin={metin} eylem={eylem} />
            </li>
          ))}
        </ListeKartlari>
      )}
    </>
  )
}
