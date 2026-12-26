import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'
import { Suspense } from 'react'
import { Button } from '@/components/ds/button/Button'
import { LoadingSkeleton } from '@/components/ds/data/LoadingSkeleton'
import { ListeBosKart, ListeKartlari, ListeSayfasi, ListeSuzgecSatiri } from '@/components/panel/liste'
import type { Dil } from '@/lib/dil'
import { PANEL_KOKU, tabanAdresi } from '@/lib/panel/adres'
import { adaGoreSirala, sayaclar, SUZGEC_KIMLIKLERI, suzgecUyar, type Suzgec } from '@/lib/panel/uyeler/gorunum'
import { UYE_SAYFA_SINIRI, uyeleriOku } from '@/lib/panel/uyeler/okuma'
import { oturumRolu } from '@/lib/panel/uyeler/oturum-rolu'
import { kiraciKimligiOku } from '@/lib/panel/urunler/kiraci'
import { ROL_YAZAN } from '@/lib/panel/uyeler/rol-yazma'
import { doldur } from '../site-siparisleri/metin-dilden'
import { SuzgecUstSatiri } from '../site-siparisleri/ust-satir'
import { type UyeMetni, uyeMetniDilden } from './metin-dilden'
import { type RolEylemi, UyeKarti } from './uye-karti'

const YOL = 'uyeler'
const SUZGEC_ADI: Readonly<Record<Suzgec, 'sy.s-musteri' | 'sy.s-personel' | 'bb.s-hepsi'>> = {
  musteri: 'sy.s-musteri',
  personel: 'sy.s-personel',
  hepsi: 'bb.s-hepsi',
}

/**
 * Panel › Site › Site kullanıcıları sayfa GÖVDESİ (şartname UY-1..UY-5): üretim sayfası (`page.tsx`) ve ölçüm yolu (`(panel-olcum)`) AYNI gövdeyi çizer.
 * İstemci ve rol eylemi PARAMETREDİR: üretimde oturumlu sunucu istemcisi ve `kaydetRol`; ölçüm yolunda yalnız sahte örnek veri ve `rolEylemi` YOK
 * (rol formu çizilir ama devre dışıdır, hiçbir yazma çağrısı yapılmaz). Bu dosya kapı çağırmaz, istemci kurmaz ve ortam bayrağı okumaz.
 */
export function UyelerGovdesi({ supabase, lang, suzgec, rolEylemi, taban = PANEL_KOKU, personelAdresi }: { taban?: string; supabase: SupabaseClient<Database>; lang: Dil; suzgec: Suzgec; rolEylemi?: RolEylemi; personelAdresi?: string }) {
  const metin = uyeMetniDilden(lang)
  return (
    // Ortak liste sayfası kalıbı (TSR-277/278): H1 + alt yazı + yan boşluk 24 `ListeSayfasi`, kısa hap süzgeç `ListeSuzgecSatiri`, kart yığını `ListeKartlari`.
    // "Personel ve roller" başlık satırından çıktı: eski başlık bloğu (başlık + alt yazı + düğme tek flex satırı) kalıbın PageTitle'ından farklıydı (sitede 120,7 px, prototipte 91 px);
    // prototipte (PanelSite.dc.html:15) düğme süzgeçle aynı satırda sağdadır, başlık bloğunda yalnız başlık ve alt yazı kalır.
    <ListeSayfasi
      depoKapsami={null}
      // Ana sayfa kırıntısı (masaüstü) ve telefon geri oku: ortak kalıp `kirinti` yuvası (ALT-476; Ürünler ve Talepler ile aynı bağlama).
      kirinti={{ ad: metin['pn.anasayfa'] ?? '', adres: tabanAdresi(taban, lang), geriAd: `${metin['pn.geri'] ?? ''}: ${metin['pn.anasayfa'] ?? ''}` }}
      baslik={metin['pn.site-kullanicilar']} alt={metin['sy.alt-uye']}
    >
      {/* Kural 5: sınır yalnız veri bölümünü sarar; başlık hemen gelir. */}
      <Suspense fallback={<LoadingSkeleton tur="kart" adet={4} etiket={metin['pu.yukleniyor']} />}>
        <UyelerVerisi taban={taban} supabase={supabase} metin={metin} lang={lang} suzgec={suzgec} rolEylemi={rolEylemi} personelAdresi={personelAdresi} />
      </Suspense>
    </ListeSayfasi>
  )
}

async function UyelerVerisi({ supabase, metin, lang, suzgec, rolEylemi, taban, personelAdresi }: { taban: string; supabase: SupabaseClient<Database>; metin: UyeMetni; lang: Dil; suzgec: Suzgec; rolEylemi?: RolEylemi; personelAdresi?: string }) {
  const [okuma, rol] = await Promise.all([kiraciKimligiOku(supabase).then((kiraci) => uyeleriOku(supabase, kiraci)), oturumRolu(supabase)])
  // Yazma yüzeyi yalnız firma sahibine açılır; bu yalnız GÖSTERİMDİR, asıl kapı sunucu eylemi ve veritabanıdır.
  const yazabilir = rol === ROL_YAZAN
  if (okuma.durum === 'olculemedi') return <p role="alert">{metin['liste.okunamadi']}</p>
  if (okuma.durum === 'yetkisiz') return <p role="alert">{metin['sy.goruntuleme-yok']}</p>
  const sayi = sayaclar(okuma.uyeler)
  const secenekler = SUZGEC_KIMLIKLERI.map((k) => ({ id: k, ad: doldur(metin[SUZGEC_ADI[k]], { n: sayi[k] }) }))
  const adresler = Object.fromEntries(SUZGEC_KIMLIKLERI.map((k) => [k, `${tabanAdresi(taban, lang, YOL)}?s=${k}`]))
  const gorunen = adaGoreSirala(okuma.uyeler.filter((u) => suzgecUyar(suzgec, u.rol)))
  return (
    <>
      {/* "Personel ve roller" (prototip: süzgeçle aynı satırda sağda). Adres verilirse (üretim sayfası) bağlantı Kullanıcılar ekranına gider; verilmezse
          (ölçüm yolu, o ekranın ölçüm karşılığı kurulana dek) çizilir ama devre dışıdır. Çerçeveli kalır: DS bağlantı düğmesi `title` ipucunu siler. */}
      <SuzgecUstSatiri
        suzgec={<ListeSuzgecSatiri secenekler={secenekler} secili={suzgec} adresler={adresler} etiket={metin['pn.site-kullanicilar']} henuzAcik={metin['pu.henuz-acik-degil']} />}
        yan={
          personelAdresi === undefined ? (
            <Button tur="cerceveli" disabled aria-disabled="true" title={metin['pu.henuz-acik-degil']}>
              {metin['sy.personel-git']}
            </Button>
          ) : (
            <Button tur="cerceveli" href={personelAdresi}>
              {metin['sy.personel-git']}
            </Button>
          )
        }
      />
      {okuma.kesildi ? <p data-kesildi>{doldur(metin['sy.uye-kesildi'], { n: UYE_SAYFA_SINIRI })}</p> : null}
      {gorunen.length === 0 ? (
        <ListeBosKart baslik={metin['sy.bos-uye']} aciklama={metin['sy.bos-ac-uye']} />
      ) : (
        <ListeKartlari etiket={metin['pn.site-kullanicilar']}>
          {gorunen.map((u) => (
            <li key={u.id}>
              <UyeKarti u={u} metin={metin} yazabilir={yazabilir} eylem={rolEylemi} />
            </li>
          ))}
        </ListeKartlari>
      )}
    </>
  )
}
