import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { ReactNode } from 'react'
import { Suspense } from 'react'

import { LoadingSkeleton } from '@/components/ds/data/LoadingSkeleton'
import { OrtakEkran } from '@/components/panel/ortak-listeler/ekran'
import { ListeSayfasi } from '@/components/panel/liste'
import type { Dil } from '@/lib/dil'
import { PANEL_KOKU, tabanAdresi } from '@/lib/panel/adres'
import { cagiranBilgisi, type CagiranBilgisi } from '@/lib/panel/kullanicilar/kimlik'
import { bolumCoz } from '@/lib/panel/ortak-listeler/bolum'
import { ortakKartlari } from '@/lib/panel/ortak-listeler/kartlar'
import type { OrtakMetni } from '@/lib/panel/ortak-listeler/metin'
import { olcuBirimleriniOku } from '@/lib/panel/ortak-listeler/okuma'
import { yedekGorunumu } from '@/lib/panel/ortak-listeler/yedek'

import { ortakMetniDilden, yedekMetni } from './metin-dilden'

/**
 * Panel › Ayarlar › Ortak listeler sayfa GÖVDESİ (URN-413 B; şartname OL-1..OL-25): üretim sayfası (`page.tsx`) ve ölçüm yolu (`(panel-olcum)`) AYNI gövdeyi çizer.
 * İstemci, adres parametreleri ve (ölçüm yolunda) çağıran kimliği PARAMETREDİR: kapıyı ve hangi istemcinin verildiğini sayfa belirler. Bu dosya kapı çağırmaz,
 * istemci kurmaz ve ortam bayrağı okumaz. Kimlik üretimde doğrulanmış belirteçten çözülür (`cagiranBilgisi`); ölçüm yolu sabit örnek kimliği verir.
 * Sayfa kabı ölçülmüş ortak kaptır (`PlanSayfaKabi`: başlık `PageTitle` jetonu, yan boşluk 24/16); kırıntıyı kabuk ortak kırıntı kartı verir, burada elle yazılmaz.
 * Başlık hemen gelir; veri bölümü Suspense içindedir (kural 5: sınır uç bileşeni sarar, kabı değil).
 */
export function OrtakListelerGovdesi({ supabase, lang, arama, kim, taban = PANEL_KOKU }: { supabase: SupabaseClient<Database>; lang: Dil; arama?: Record<string, string | string[] | undefined>; kim?: CagiranBilgisi; taban?: string }): ReactNode {
  const metin = ortakMetniDilden(lang)
  return (
    // Ortak liste sayfası kalıbı (ALT-476): masaüstünde "Ana sayfa /" kırıntısı başlıkla aynı satırda, telefonda lacivert uygulama çubuğu (prototip `desen="detay"`: ‹ geri, başlık).
    <ListeSayfasi
      depoKapsami={null}
      telefonUst="uygulama"
      baslikBoyu="kucuk"
      kirinti={{ ad: metin['pn.anasayfa'] ?? '', adres: tabanAdresi(taban, lang), geriAd: `${metin['pn.geri'] ?? ''}: ${metin['pn.anasayfa'] ?? ''}`, digerAd: metin['pn.diger-islemler'] }}
      // Telefon çubuğundaki ⋮ (prototip PanelShell: eylem çubuğunun taşma menüsünü açar). Bu sayfada açacak işlem yok: açılan yerde "Henüz açık değil" yazar.
      baslikEylemTelefon={<span data-ol-diger-bos="" style={{ fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-muted))' }}>{metin['pu.henuz-acik-degil']}</span>}
      baslik={metin['ol.baslik'] ?? ''}
      alt={metin['ol.alt']}
    >
      <Suspense fallback={<LoadingSkeleton tur="kart" adet={5} etiket={metin['liste.yukleniyor']} />}>
        <OrtakVerisi supabase={supabase} lang={lang} metin={metin} bolum={arama?.bolum} kim={kim} />
      </Suspense>
    </ListeSayfasi>
  )
}

/**
 * Veriyi hazırlayan sunucu bileşeni (Suspense içinde). Yalnız ölçü birimi kartı veri okur (`birim_sozlugu`, `okuma.ts`: kiracı süzgeçli, yalnız GET); öbür dört liste sabittir.
 * Okuma durumları fırlatmaz (kayıt yok, okunamadı, yetkisiz ayrı); ayrıntı kullanıcıya sızmaz. Kimlik çözülemezse kiracı yoktur ve birim kartı "yetkisiz" der.
 */
async function OrtakVerisi({ supabase, lang, metin, bolum, kim: verilenKim }: { supabase: SupabaseClient<Database>; lang: Dil; metin: OrtakMetni; bolum: string | string[] | undefined; kim?: CagiranBilgisi }) {
  const kim = verilenKim ?? (await cagiranBilgisi(supabase))
  const birim = await olcuBirimleriniOku(supabase, kim.kiraciId)
  return <OrtakEkran kartlar={ortakKartlari({ metin, dil: lang, birim })} metin={metin} yedekMetni={yedekMetni(metin)} yedek={yedekGorunumu(kim.oturumRolu)} bolum={bolumCoz(bolum)} />
}
