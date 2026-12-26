import type { Metadata } from 'next'
import type { ReactElement } from 'react'
import { cookies } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import { sozluk } from '@/i18n'
import { dilMi } from '@/lib/dil'
import { rotaAdresi } from '@/lib/rota'
import { supabaseSunucuIstemcisi } from '@/lib/supabase/sunucu'
import { guvenliHedef } from '@/lib/yetki/istek-kapisi'
import { HESAP_CEREZ_ADI, hesapIpucuDogrula } from '@/lib/yetki/hesap-cerezi'
import { hesapHedefi } from '@/lib/yetki/hesap-listesi'
import { girisHesapListesi, type HesapOkumaSonucu } from '@/lib/yetki/hesap-okuma'
import { isaretAnahtari } from '@/lib/yetki/kurtarma-isareti'
import { authMetni, MARKA_LOGOSU, sonrakiDeger } from '../_bilesen/auth-metin'
import { IkiSutunKabugu } from '../_bilesen/auth-parcalar'
import { HesapSecimListesi } from '../_bilesen/hesap-secim-listesi'
import '../auth.css'
import { hesapSec } from './eylem'

/**
 * Hesap seçimi (ALT-471 dilim 1; şartname docs/plans/yeni-site-hesap-secimi-sartname-2026-12-26.md §3). `/tr/auth/hesap-sec`, `/en/auth/hesap-sec`
 * (rota tablosunda `hesap-sec` kaydı var, `lib/rota/site-eki.ts`; yol `lib/yetki/hesap-listesi.ts` `hesapSecYolu`). Giriş başarısından sonra birden çok hesap varsa gelinen sayfadır.
 * Sunucu bileşenidir ve ORTURUM ŞART: oturum yoksa girişe döner. Liste her istekte sunucuda yeniden okunur; tek hesap kalmışsa doğrudan hedefe gider;
 * liste okunamazsa hata çizilir ve hiçbir hesaba bağlantı verilmez. Seçili gelen satır `vh-hesap` ipucudur (imzalı, kullanıcıya bağlı; yetki vermez),
 * yoksa ilk satır. Kişiye özel: her istekte çizilir, noindex, `/:lang/auth/*` özel başlık kapsamında.
 */
export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const { lang } = await params
  if (!dilMi(lang)) return {}
  return { title: sozluk(lang)['gr.hesap-baslik'], robots: { index: false, follow: false } }
}

async function listeOku(): Promise<HesapOkumaSonucu> {
  try {
    return await girisHesapListesi(await supabaseSunucuIstemcisi())
  } catch {
    return { tur: 'hata' }
  }
}

/** `vh-hesap` ipucunu doğrular (yalnız görünüm için). Şimdiki zaman bileşen dışında okunur (react-hooks/purity). */
async function ipucuOku(kimlikId: string) {
  const cerezler = await cookies()
  return hesapIpucuDogrula(cerezler.get(HESAP_CEREZ_ADI)?.value, isaretAnahtari(process.env.AUTH_ISARET_ANAHTARI), kimlikId, Date.now())
}

export default async function HesapSecRotasi({
  params,
  searchParams,
}: {
  params: Promise<{ lang: string }>
  searchParams?: Promise<{ next?: string | string[]; hata?: string | string[] }>
}) {
  const { lang } = await params
  if (!dilMi(lang)) notFound()
  const sorgu = (await searchParams) ?? {}
  const okuma = await listeOku()
  if (okuma.tur === 'oturumsuz') redirect(rotaAdresi('sabit', 'giris', lang) ?? `/${lang}/auth/login`)

  const m = authMetni(lang)
  const giris = rotaAdresi('sabit', 'giris', lang)
  // `next` yalnız `guvenliHedef` süzgecinden geçerse (varsayılandan farklıysa) taşınır; sayfa ve eylem yine de yeniden süzer.
  const ham = sonrakiDeger(sorgu.next)
  const next = ham !== null && guvenliHedef(ham, lang) !== guvenliHedef(null, lang) ? ham : null

  let govde: ReactElement
  if (okuma.tur === 'tamam') {
    const [tek, ...digerleri] = okuma.hesaplar
    // Tek hesap: seçecek bir şey yok (seçim sonrası ya da liste değişti): doğrudan hedef.
    if (tek !== undefined && digerleri.length === 0) redirect(hesapHedefi(tek, lang, ham))
    const ipucu = await ipucuOku(okuma.kimlikId)
    const secili = okuma.hesaplar.find((h) => ipucu !== null && h.tur === ipucu.tur && h.cari === ipucu.cari) ?? okuma.hesaplar[0]
    govde = (
      <HesapSecimListesi
        m={m}
        dil={lang}
        hesaplar={okuma.hesaplar}
        seciliAnahtar={secili?.anahtar ?? ''}
        eposta={okuma.eposta}
        next={next}
        eylem={hesapSec}
        hata={sonrakiDeger(sorgu.hata) !== null}
      />
    )
  } else {
    govde = <HesapSecimListesi m={m} dil={lang} hesaplar={[]} seciliAnahtar="" eposta={null} next={null} eylem={hesapSec} hata />
  }

  return (
    <IkiSutunKabugu
      m={m}
      logoSrc={MARKA_LOGOSU}
      adimlar={[
        { baslik: m['gr.a1-b'], aciklama: m['gr.a1-a'] },
        { baslik: m['gr.a2-b'], aciklama: m['gr.a2-a'] },
        { baslik: m['gr.a3-b'], aciklama: m['gr.a3-a'] },
        { baslik: m['gr.a4-b'], aciklama: m['gr.a4-a'] },
      ]}
      aktif={2}
      kirinti={[{ ad: m['tx.e_anasayfa'], href: `/${lang}` }, { ad: m['gr.baslik'], href: giris }, { ad: m['gr.hesap-baslik'] }]}
      etiket={m['gr.hesap-baslik']}
    >
      {govde}
    </IkiSutunKabugu>
  )
}
