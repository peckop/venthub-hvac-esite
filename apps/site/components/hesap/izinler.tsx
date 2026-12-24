'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { Button } from '@/components/ds/button'
import { SectionHeading } from '@/components/ds/content/SectionHeading'
import { CheckboxField } from '@/components/ds/form/CheckboxField'
import { VerdictBox } from '@/components/ds/surface'
import type { Dil } from '@/lib/dil'
import type { FormSonucu } from '@/lib/hesap/form-islemleri'
import type { RizaDurumu } from '@/lib/hesap/izin'
import type { HesapSonucu } from '@/lib/hesap/ortak'
import { hesapMetni, type HesapAnahtari, type HesapMetni } from './metin'
import { DurumKutusu, eylemiCalistir, hataDurumu, type Durum } from './ortak'
import { siparisTarihi } from './siparis-ortak'

/**
 * Hesabım > Bilgilerim > "İletişim izinleri" (ALT-399; prototip Hesap.dc A7 satır 4-7, şartname HB-41). Sepet hatırlatma e-postası için İSTEĞE BAĞLI açık rıza.
 * Onay kutusu VARSAYILAN İŞARETSİZDİR (kayıt yoksa); işaretlemek rızayı, kaldırmak geri çekmeyi kaydeder. Durum cümlesi üç hâlden biridir (prototip):
 * "İzin verildi: {tarih}…", "İzin geri çekildi: {tarih}.", "İzin verilmedi…".
 *
 * OKUNAMADI ≠ İZİN YOK: sayfa (sunucu) okuma sonucunu verir; okuma BAŞARISIZSA kutu ve "İzin verilmedi" cümlesi ÇİZİLMEZ (bölüm içinde sözlük metniyle hata ve
 * "tekrar dene"). "İzin verilmedi" yalnız başarılı bir okumanın sonucudur: yanlış bir "izin yok" gösterip kullanıcıyı verdiği izni yeniden vermeye itmek, ya da tersi
 * (verilmemiş izni verilmiş göstermek) rıza kaydını yanıltır.
 *
 * Yazma sunucu eylemidir (`eylemler`, prop): istemci yalnız türü (ve dili) yollar; kimlik, zaman, kaynak, metin sürümü ve özeti sunucuda belirlenir. Eylem sonucu `tamam` ise
 * durum sunucudan yeniden okunur (`router.refresh`): ekranın gösterdiği, her zaman DEFTERDEKİ son kayıttır. İstek sürerken kutu kapalıdır (çift tıklama yok); hata olursa
 * kutu eski durumuna döner, sözlük metniyle hata gösterilir (ham hata ekrana gitmez) VE durum yine yeniden okunur (yanıt kaybolduysa defterdeki gerçek durum görünsün). Eylemin kendisi reddedilirse (ağ) `eylemiCalistir` ağ hatasına çevirir.
 */

export interface IzinEylemleri {
  ver: (girdi: { tur: 'sepet_hatirlatma'; dil: Dil }) => Promise<FormSonucu>
  geriAl: (girdi: { tur: 'sepet_hatirlatma' }) => Promise<FormSonucu>
}

export interface IzinlerProps {
  metin: HesapMetni
  dil: Dil
  /** `izinleriOku` sonucu. Başarıda bilinen her tür için bir giriş vardır (kayıt yoksa `yok`). */
  izinler: HesapSonucu<{ izinler: readonly RizaDurumu[] }>
  eylemler: IzinEylemleri
  /** Oturum düşerse hata kutusunun yanına konan giriş bağlantısı; yoksa çizilmez. */
  girisHref?: string
  /** "Tekrar dene" bağlantısı (bu sayfanın kendisi); yoksa çizilmez. */
  yenileHref?: string
}

const DURUM_STILI = { margin: 0, fontSize: 'var(--size-body-small)', lineHeight: 1.5, color: 'hsl(var(--text-body))' } as const

/** Durum cümlesinin sözlük anahtarı: üç hâl. */
function durumAnahtari(izin: RizaDurumu): HesapAnahtari {
  if (izin.durum === 'verildi') return 'hs.izin-var'
  if (izin.durum === 'geri_alindi') return 'hs.izin-geri'
  return 'hs.izin-yok'
}

export function Izinler({ metin, dil, izinler, eylemler, girisHref, yenileHref }: IzinlerProps) {
  const m = (anahtar: HesapAnahtari) => hesapMetni(metin, anahtar)
  const router = useRouter()
  const [bekliyor, setBekliyor] = useState(false)
  // İstek sürerken ve yenileme gelene dek kutunun gösterdiği HEDEF değer; null = sunucu durumu. Hedef, tıklandığı andaki SUNUCU DURUMUNA bağlıdır (`anahtar`):
  // sunucu durumu değişince (yenileme geldi) hedef kendiliğinden geçersiz olur ve ekran defterdeki son kaydı gösterir (efektle durum eşitlemesi yok).
  const [hedef, setHedef] = useState<{ anahtar: string; deger: boolean } | null>(null)
  const [durum, setDurum] = useState<Durum | null>(null)

  const sepet = izinler.tur === 'tamam' ? (izinler.izinler.find((i) => i.tur === 'sepet_hatirlatma') ?? null) : null
  const sunucuAnahtari = sepet === null ? 'okunamadi' : `${sepet.durum}|${sepet.zaman ?? ''}`

  const baslik = m('hs.izin-baslik')

  if (izinler.tur === 'hata' || sepet === null) {
    // Okunamadı: izin "yok" DEĞİL. Kutu ve durum cümlesi çizilmez; ileti ve yeniden deneme.
    const hataAnahtari = izinler.tur === 'hata' ? izinler.sozlukAnahtari : 'hesap.hata.genel'
    return (
      <section aria-label={baslik} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-grid)' }}>
        <SectionHeading baslik={baslik} alt={m('hs.izin-alt')} />
        <VerdictBox hal="yetmez" etiket={null}>
          {hesapMetni(metin, hataAnahtari)}
        </VerdictBox>
        {yenileHref !== undefined ? (
          <div>
            <Button tur="baglanti" href={yenileHref}>
              {m('ck.r-tekrar')}
            </Button>
          </div>
        ) : null}
      </section>
    )
  }

  const secili = hedef !== null && hedef.anahtar === sunucuAnahtari ? hedef.deger : sepet.durum === 'verildi'
  const tarih = sepet.zaman === null ? '' : siparisTarihi(sepet.zaman, dil)

  async function degistir(yeni: boolean) {
    if (bekliyor) return
    setBekliyor(true)
    setHedef({ anahtar: sunucuAnahtari, deger: yeni })
    setDurum(null)
    const sonuc = await eylemiCalistir(() => (yeni ? eylemler.ver({ tur: 'sepet_hatirlatma', dil }) : eylemler.geriAl({ tur: 'sepet_hatirlatma' })))
    setBekliyor(false)
    if (sonuc.tur === 'tamam') {
      router.refresh()
      return
    }
    // Kayıt yazılamadı: kutu eski durumuna döner ve hata görünür. Yanıt KAYBOLMUŞ olabilir (yazım defterde başarılıdır, yanıt gelmemiştir): ekranın durum cümlesi
    // defterdeki son kaydı göstersin diye bu dalda da sunucu durumu yeniden okunur.
    setHedef(null)
    setDurum(hataDurumu(sonuc))
    router.refresh()
  }

  return (
    <section aria-label={baslik} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-grid)' }}>
      <SectionHeading baslik={baslik} alt={m('hs.izin-alt')} />
      <DurumKutusu durum={durum} metin={metin} girisHref={girisHref} />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-4)' }}>
        <CheckboxField secili={secili} disabled={bekliyor} onDegis={(yeni) => void degistir(yeni)}>
          {m('hs.izin-sepet')}
        </CheckboxField>
        <p data-hesap-izin-durum="" aria-live="polite" aria-busy={bekliyor || undefined} style={DURUM_STILI}>
          {m(durumAnahtari(sepet)).replace('{t}', () => tarih)}
        </p>
      </div>
    </section>
  )
}
