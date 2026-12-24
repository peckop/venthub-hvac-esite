'use client'

import { useActionState, useState } from 'react'
import {
  AUTH_ALANLARI,
  SIFRE_EN_AZ,
  type AuthEylemi,
  type SifreYenileDurumu,
  type SifreYenileHataKodu,
} from '@/lib/yetki/auth-sozlesmesi'
import type { AuthAnahtari, AuthMetni } from './auth-tipler'
import { Alan, BaslikSatiri, HataKutusu, IkiSutunKabugu, SifreKurallari, type AdimOgesi, type KirintiOgesi } from './auth-parcalar'

/**
 * Şifre yenile akışı (STS-57, GS-52..GS-64): üç hâl. `suresi`: kurtarma işareti yoksa (`formAcik` false) ya da eylem `suresi` dönerse;
 * form hiç çizilmez. `form`: yeni şifre + tekrar + kural listesi. `basari`: "Şifreniz değiştirildi" + "Girişe git". Marka sütunundaki etkin adım
 * hâle göre değişir (süresi dolmuş 1, form 2, başarı 3), bu yüzden kabuk de burada çizilir.
 */

const HATA: Readonly<Record<Exclude<SifreYenileHataKodu, 'suresi'>, AuthAnahtari>> = {
  kisa: 'sy.h-kisa',
  kural: 'auth.h-sifre-kural',
  ayni: 'sy.h-ayni',
  'cok-deneme': 'gr.h-cok-deneme',
  sunucu: 'gr.h-sunucu',
}

export function SifreYenileAkisi({
  m,
  eylem,
  formAcik,
  ucBagli,
  logoSrc,
  adresler,
}: {
  m: AuthMetni
  eylem: AuthEylemi<SifreYenileDurumu>
  /** Sunucuda kurtarma işareti var mı (`kurtarmaIsaretiVarMi`). Yoksa süresi dolmuş hâli. */
  formAcik: boolean
  /** Kurtarma ucu bağlı mı (`KURTARMA_UCU_BAGLI`). Değilse "şu an açılamıyor": süresi dolmuş DEMEZ, form çizilmez. */
  ucBagli: boolean
  logoSrc: string
  adresler: { anasayfa: string; giris: string | null; unuttum: string | null; destek: string | null }
}) {
  const [durum, form, bekliyor] = useActionState(eylem, { durum: 'bos' } as SifreYenileDurumu)
  const [susturulan, setSusturulan] = useState<SifreYenileDurumu | null>(null)
  const hal = !ucBagli
    ? 'kapali'
    : durum.durum === 'basari'
      ? 'basari'
      : !formAcik || (durum.durum === 'hata' && durum.kod === 'suresi')
        ? 'suresi'
        : 'form'
  const aktif = hal === 'suresi' ? 0 : hal === 'basari' ? 2 : 1
  const adimlar: AdimOgesi[] = [
    { baslik: m['sy.a1-b'], aciklama: m['sy.a1-a'] },
    { baslik: m['sy.a2-b'], aciklama: m['sy.a2-a'] },
    { baslik: m['sy.a3-b'], aciklama: m['sy.a3-a'] },
  ]
  const kirinti: KirintiOgesi[] = [
    { ad: m['tx.e_anasayfa'], href: adresler.anasayfa },
    { ad: m['gr.baslik'], href: adresler.giris },
    { ad: m['sy.baslik'] },
  ]
  const hata = durum.durum === 'hata' && durum.kod !== 'suresi' && susturulan !== durum ? durum : null
  const sustur = () => setSusturulan(durum)

  return (
    <IkiSutunKabugu m={m} logoSrc={logoSrc} adimlar={adimlar} aktif={aktif} kirinti={kirinti} etiket={m['sy.baslik']}>
      {hal === 'kapali' ? (
        <div className="auth-form" data-hal="kapali">
          <BaslikSatiri id="auth-h1" baslik={m['sy.baslik']} />
          <HataKutusu>{m['gr.h-sunucu']}</HataKutusu>
          <div className="auth-alt-baglantilar">
            {adresler.giris === null ? null : (
              <a className="auth-baglanti" href={adresler.giris}>
                {m['sy.geri']}
              </a>
            )}
          </div>
        </div>
      ) : hal === 'basari' ? (
        <div className="auth-form" role="status" data-hal="basari">
          <BaslikSatiri id="auth-h1" baslik={m['sy.basari-b']} />
          <div className="auth-not">{m['sy.basari-a']}</div>
          {adresler.giris === null ? null : (
            <a className="auth-dugme auth-dugme-ana" href={adresler.giris}>
              {m['sy.girise-git']}
            </a>
          )}
        </div>
      ) : hal === 'suresi' ? (
        <div className="auth-form" data-hal="suresi">
          <BaslikSatiri id="auth-h1" baslik={m['sy.suresi-b']} />
          <HataKutusu>{m['sy.suresi-a']}</HataKutusu>
          {adresler.unuttum === null ? null : (
            <a className="auth-dugme auth-dugme-ana" href={adresler.unuttum}>
              {m['sy.yeni-bag']}
            </a>
          )}
          <div className="auth-alt-baglantilar">
            {adresler.destek === null ? null : (
              <a className="auth-baglanti" href={adresler.destek}>
                {m['sy.destek']}
              </a>
            )}
          </div>
        </div>
      ) : (
        <form action={form} onInput={sustur} className="auth-form" noValidate aria-labelledby="auth-h1" data-hal="form">
          <BaslikSatiri id="auth-h1" baslik={m['sy.baslik']} ipucu={m['sy.ipucu']} />
          <Alan
            id="sy-sifre"
            ad={AUTH_ALANLARI.sifre}
            etiket={m['sy.baslik']}
            tip="password"
            otomatik="new-password"
            yerTutucu={m['sy.yeni-ph']}
            gecersiz={hata?.kod === 'kisa' || hata?.kod === 'kural'}
            tanim={hata === null ? 'sy-kural' : 'sy-kural auth-hata'}
          />
          <Alan
            id="sy-tekrar"
            ad={AUTH_ALANLARI.tekrar}
            etiket={m['sy.tekrar']}
            tip="password"
            otomatik="new-password"
            yerTutucu={m['sy.tekrar-ph']}
            gecersiz={hata?.kod === 'ayni'}
            tanim={hata === null ? undefined : 'auth-hata'}
          />
          <SifreKurallari id="sy-kural" m={m} eksik={hata?.kod === 'kural' ? hata.kurallar : undefined} />
          {hata === null ? null : (
            <HataKutusu id="auth-hata">
              {m[HATA[hata.kod === 'suresi' ? 'sunucu' : hata.kod]].replace('{n}', () => String(SIFRE_EN_AZ))}
            </HataKutusu>
          )}
          <button type="submit" className="auth-dugme auth-dugme-ana" disabled={bekliyor}>
            {m['sy.kaydet']}
          </button>
          <div className="auth-alt-baglantilar">
            {adresler.giris === null ? null : (
              <a className="auth-baglanti" href={adresler.giris}>
                {m['sy.geri']}
              </a>
            )}
          </div>
        </form>
      )}
    </IkiSutunKabugu>
  )
}
