import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'
import { Suspense } from 'react'
import { Button } from '@/components/ds/button/Button'
import { LoadingSkeleton } from '@/components/ds/data/LoadingSkeleton'
import { ListeBosKart, ListeKartlari, ListeSayfasi, ListeSuzgecSatiri } from '@/components/panel/liste'
import type { Dil } from '@/lib/dil'
import { PANEL_KOKU, tabanAdresi } from '@/lib/panel/adres'
import { sayaclar, SUZGEC_KIMLIKLERI, suzgecUyar, yeniyiUsteAl, type Suzgec } from '@/lib/panel/site-siparisleri/gorunum'
import { SIPARIS_SAYFA_SINIRI, siparisleriOku } from '@/lib/panel/site-siparisleri/okuma'
import { kiraciKimligiOku } from '@/lib/panel/urunler/kiraci'
import { doldur, type SiparisMetni, siparisMetniDilden } from './metin-dilden'
import { SiparisKarti, type SiparisEylemi } from './siparis-karti'
import { SuzgecUstSatiri } from './ust-satir'

const YOL = 'site-siparisleri'
const SUZGEC_ADI: Readonly<Record<Suzgec, 'sy.s-acik' | 'sy.s-kargo' | 'sy.s-bitti' | 'bb.s-hepsi'>> = {
  acik: 'sy.s-acik',
  kargoda: 'sy.s-kargo',
  kapanan: 'sy.s-bitti',
  hepsi: 'bb.s-hepsi',
}

/**
 * Panel › Site siparişleri sayfa GÖVDESİ (STS-107 okuma, STS-115 durum geçişi): üretim sayfası (`page.tsx`) ve ölçüm yolu (`(panel-olcum)`) AYNI gövdeyi çizer.
 * İstemci ve eylem PARAMETREDİR: kapıyı, hangi istemcinin ve hangi sunucu eyleminin verildiğini sayfa belirler. Üretimde oturumlu sunucu istemcisi ve `gecSiparis`;
 * ölçüm yolunda yalnız sahte örnek veri ve `eylem` YOK (geçiş düğmeleri çizilir ama devre dışıdır, hiçbir yazma çağrısı yapılmaz).
 * Bu dosya kapı çağırmaz, istemci kurmaz ve ortam bayrağı okumaz.
 */
export function SiparislerGovdesi({ supabase, lang, suzgec, eylem, taban = PANEL_KOKU }: { taban?: string; supabase: SupabaseClient<Database>; lang: Dil; suzgec: Suzgec; eylem?: SiparisEylemi }) {
  const metin = siparisMetniDilden(lang)
  return (
    // Ortak liste sayfası kalıbı (TSR-277/278): H1 + alt yazı + yan boşluk 24 `ListeSayfasi`, kısa hap süzgeç `ListeSuzgecSatiri`, kart yığını `ListeKartlari`.
    <ListeSayfasi
      depoKapsami={null}
      // Ana sayfa kırıntısı (masaüstü) ve telefon geri oku: ortak kalıp `kirinti` yuvası (ALT-476; Ürünler ve Talepler ile aynı bağlama).
      kirinti={{ ad: metin['pn.anasayfa'] ?? '', adres: tabanAdresi(taban, lang), geriAd: `${metin['pn.geri'] ?? ''}: ${metin['pn.anasayfa'] ?? ''}` }}
      baslik={metin['pn.site-siparis-durum']} alt={metin['sy.alt-siparis']}
    >
      {/* Kural 5: sınır yalnız veri bölümünü sarar; başlık hemen gelir. */}
      <Suspense fallback={<LoadingSkeleton tur="kart" adet={4} etiket={metin['pu.yukleniyor']} />}>
        <SiparislerVerisi taban={taban} supabase={supabase} metin={metin} lang={lang} suzgec={suzgec} eylem={eylem} />
      </Suspense>
    </ListeSayfasi>
  )
}

async function SiparislerVerisi({ supabase, metin, lang, suzgec, eylem, taban }: { taban: string; supabase: SupabaseClient<Database>; metin: SiparisMetni; lang: Dil; suzgec: Suzgec; eylem?: SiparisEylemi }) {
  const okuma = await siparisleriOku(supabase, await kiraciKimligiOku(supabase))
  if (okuma.durum === 'olculemedi') return <p role="alert">{metin['liste.okunamadi']}</p>
  if (okuma.durum === 'yetkisiz') return <p role="alert">{metin['sy.goruntuleme-yok']}</p>
  const sayi = sayaclar(okuma.siparisler)
  const secenekler = SUZGEC_KIMLIKLERI.map((k) => ({ id: k, ad: doldur(metin[SUZGEC_ADI[k]], { n: sayi[k] }) }))
  const adresler = Object.fromEntries(SUZGEC_KIMLIKLERI.map((k) => [k, `${tabanAdresi(taban, lang, YOL)}?s=${k}`]))
  const gorunen = yeniyiUsteAl(okuma.siparisler.filter((s) => suzgecUyar(suzgec, s.durum)))
  return (
    <>
      {/* CSV (prototip: çerçeveli, süzgeçle aynı satırda sağda): dışa aktarma arka ucu yok, düğme çizilir ama devre dışıdır. */}
      <SuzgecUstSatiri
        suzgec={<ListeSuzgecSatiri secenekler={secenekler} secili={suzgec} adresler={adresler} etiket={metin['pn.site-siparis-durum']} henuzAcik={metin['pu.henuz-acik-degil']} />}
        yan={
          <Button tur="cerceveli" disabled aria-disabled="true" title={metin['pu.henuz-acik-degil']}>
            {metin['kh.csv']}
          </Button>
        }
      />
      {okuma.kesildi ? <p role="status">{doldur(metin['sy.siparis-kesildi'], { n: SIPARIS_SAYFA_SINIRI })}</p> : null}
      {gorunen.length === 0 ? (
        <ListeBosKart baslik={metin['sy.bos-siparis']} aciklama={metin['sy.bos-ac-siparis']} />
      ) : (
        <ListeKartlari etiket={metin['pn.site-siparis-durum']}>
          {gorunen.map((s) => (
            <li key={s.id}>
              <SiparisKarti s={s} dil={lang} metin={metin} eylem={eylem} />
            </li>
          ))}
        </ListeKartlari>
      )}
    </>
  )
}
