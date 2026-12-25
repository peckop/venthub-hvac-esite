import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@db/database.types'
import { Button } from '@/components/ds/button/Button'
import { TaleplerListe } from '@/components/satis-talep/talepler-liste'
import type { Dil } from '@/lib/dil'
import { kiraciKimligiOku } from '@/lib/panel/urunler/kiraci'
import { talepKaydi } from '@/lib/satis-talep/liste'
import { TALEP_SAYFA_SINIRI, imhaUyarisiOku, talepleriOku } from '@/lib/satis-talep/okuma'
import type { ImhaUyarisi } from '@/lib/satis-talep/tipler'
import { talepMetniDilden } from './metin-dilden'

const UYARI_ANAHTARLARI: Record<Exclude<ImhaUyarisi, 'tamam' | 'yetkisiz'>, string> = {
  'hic-kosmadi': 'talep.imha.hic-kosmadi',
  gecikti: 'talep.imha.gecikti',
  eksik: 'talep.imha.eksik',
  olculemedi: 'talep.imha.olculemedi',
}

/**
 * Panel › Müşteri talepleri GÖVDESİ (STS-47; TSR-266 ölçüm yolu için sayfadan ayrıldı): başlık, imha uyarısı ve liste. Kapıyı (`panelKapisi`), dil doğrulamasını ve
 * gerçek istemci fabrikasını İÇE ALMAZ; `page.tsx` kapıyı geçip gerçek istemciyle, ölçüm sayfası sahte istemciyle çağırır. Okuma yalnız verilen istemciyle (RLS);
 * "kayıt yok" ile "okunamadı" ayrı durumdur. `sorgu` süzgeç/arama/sıralama adres parametreleridir (`liste-sorgusu.ts`), istemci bileşenine taşınır.
 */
export async function TaleplerGovdesi({ supabase, lang, sorgu }: { supabase: SupabaseClient<Database>; lang: Dil; sorgu: string }) {
  const kiraciId = await kiraciKimligiOku(supabase)
  const [talepler, uyari] = await Promise.all([talepleriOku(supabase, kiraciId), imhaUyarisiOku(supabase, kiraciId, new Date())])
  const metin = talepMetniDilden(lang)

  return (
    <main id="icerik" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)', padding: 'var(--bosluk-16)' }}>
      <header style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--bosluk-12)' }}>
        <div>
          <h1 style={{ margin: 0 }}>{metin['pn.talepler']}</h1>
          <p style={{ margin: 0 }}>{metin['tl.alt']}</p>
        </div>
        <Button tur="cerceveli" disabled aria-disabled="true" title={metin['pu.henuz-acik-degil']}>
          {metin['tl.ekle']}
        </Button>
      </header>
      {uyari === 'tamam' || uyari === 'yetkisiz' ? null : <p role="status">{metin[UYARI_ANAHTARLARI[uyari]]}</p>}
      {talepler.durum === 'olculemedi' ? (
        <p role="alert">{metin['talep.okunamadi']}</p>
      ) : talepler.durum === 'yetkisiz' ? (
        <p role="alert">{metin['talep.yetkisiz']}</p>
      ) : talepler.durum === 'bos' ? (
        <p>{metin['tl.bos-yeni']}</p>
      ) : (
        <TaleplerListe kayitlar={talepler.satirlar.map(talepKaydi)} dil={lang} metin={metin} kesildi={talepler.kesildi} sinir={TALEP_SAYFA_SINIRI} sorgu={sorgu} />
      )}
    </main>
  )
}
