import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@db/database.types'
import { ListeSayfasi } from '@/components/panel/liste'
import { TalepEkleDugmesi } from '@/components/satis-talep/talep-ekle-dugmesi'
import { TaleplerListe } from '@/components/satis-talep/talepler-liste'
import type { Dil } from '@/lib/dil'
import { PANEL_KOKU, tabanAdresi } from '@/lib/panel/adres'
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
export async function TaleplerGovdesi({ supabase, lang, sorgu, taban = PANEL_KOKU }: { supabase: SupabaseClient<Database>; lang: Dil; sorgu: string; taban?: string }) {
  const kiraciId = await kiraciKimligiOku(supabase)
  const [talepler, uyari] = await Promise.all([talepleriOku(supabase, kiraciId), imhaUyarisiOku(supabase, kiraciId, new Date())])
  const metin = talepMetniDilden(lang)

  return (
    // Ortak liste sayfası kalıbı (TSR-277/278): H1 + alt yazı + yan boşluk 24 `ListeSayfasi`; ana düğme dolu kiremit. Tablo ve süzgeçler `TaleplerListe`'dedir.
    // TSR-282: "Yeni talep" başlık satırının sağında (prototip PanelTalepler.dc.html:14,75: PanelShell eylemler).
    <ListeSayfasi
      depoKapsami={null}
      // Ana sayfa kırıntısı (masaüstü) ve telefon geri oku: prototip PanelTalepler PanelShell konum satırı, ortak kalıp `kirinti` yuvası (STS-133).
      kirinti={{ ad: metin['pn.anasayfa'], adres: tabanAdresi(taban, lang), geriAd: `${metin['pn.geri']}: ${metin['pn.anasayfa']}` }}
      baslik={metin['pn.talepler']} alt={metin['tl.alt']} baslikEylem={<TalepEkleDugmesi ad={metin['tl.ekle']} henuzAcik={metin['pu.henuz-acik-degil']} />}>
      {uyari === 'tamam' || uyari === 'yetkisiz' ? null : <p role="status">{metin[UYARI_ANAHTARLARI[uyari]]}</p>}
      {talepler.durum === 'olculemedi' ? (
        <p role="alert">{metin['talep.okunamadi']}</p>
      ) : talepler.durum === 'yetkisiz' ? (
        <p role="alert">{metin['talep.yetkisiz']}</p>
      ) : (
        // Hiç kayıt yokken de liste kalıbı çizilir (prototip PanelTalepler boş hâli: araç satırı, süzgeç sütunu, "Yeni talep yok" ve alttaki "0 kayıt" şeridi; STS-133).
        <TaleplerListe kayitlar={talepler.durum === 'bos' ? [] : talepler.satirlar.map(talepKaydi)} dil={lang} metin={metin} kesildi={talepler.durum === 'tamam' && talepler.kesildi} sinir={TALEP_SAYFA_SINIRI} sorgu={sorgu} />
      )}
    </ListeSayfasi>
  )
}
