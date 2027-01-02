import type { ReactNode } from 'react'

import type { Dil } from '@/lib/dil'
import type { KargoModeli, MagazaAyari, SatisAcikOkuma } from '@/lib/panel/ayar/magaza-okuma'

import { AyarKabugu, type AyarKirintisi } from './ayar-kabugu'
import { acikKapali, EKRAN_STILI, MagazaAlani, MagazaBolumu } from './magaza-bolum'
import type { MagazaMetni } from './magaza-metin'

/**
 * Panel › Mağaza › Ödeme ve kargo (TSR-263; MA-9..MA-13, MM-9): SALT OKUNUR. Satış kartında istek kaydı ("Satış biçimi (istek)") ile gerçek satış durumu ("Satış şu an",
 * yalnız `satis_kipi_oku` RPC'sinden) AYRI satırlardır; istek `ikisi` olsa da ekran satışı "açık" demez (MM-9). Satış biçimi isteği `teklif` ise Ödeme, Kargo ve Teslimat
 * bölümleri gizlenir ve tek not görünür (MA-10); kayıt yoksa (istek `null`) bölümlerin hepsi "Tanımlı değil" ile görünür. Kapıda ödeme sabit nottur (seçenek yok).
 * Ağırlık sınırı üstündeki ürün sayımı (MM-6) bu ekranda YOK. IBAN ve alıcı adı gösterilir ama buradan değişmez (düz metin).
 */

export interface MagazaOdemeKargoEkraniProps {
  baslik: string
  alt: string
  kirinti?: AyarKirintisi
  sayfa: string
  ayar: MagazaAyari
  /** Satışın açık olup olmadığı: yalnız RPC sonucu (MM-9). */
  satis: SatisAcikOkuma
  dil: Dil
  metin: MagazaMetni
}

const KIP_ANAHTARI = { teklif: 'ma.kip-teklif', satis: 'ma.kip-satis', ikisi: 'ma.kip-ikisi' } as const
const FIYAT_ANAHTARI = { kdv_dahil: 'ma.fiyat-dahil', kdv_haric: 'ma.fiyat-haric', gizli: 'ma.fiyat-gizli' } as const
const STOK_ANAHTARI = { goster: 'ma.stok-goster', sor: 'ma.stok-sor', gizle: 'ma.stok-yok' } as const
const MONTAJ_ANAHTARI = { var: 'ma.montaj-var', yok: 'ma.montaj-yok' } as const
const KARGO_ANAHTARI = { sabit: 'ma.kTur-sabit', esik: 'ma.kTur-esik', agirlik: 'ma.kTur-agirlik' } as const

/** Kargo modeline göre görünen ücret alanları; model kayıtta yoksa dördü de görünür (hepsi kendi kaydı ya da "Tanımlı değil"). */
export function kargoAlanlari(model: KargoModeli | null): { ucret: boolean; esik: boolean; kg: boolean } {
  if (model === null) return { ucret: true, esik: true, kg: true }
  return { ucret: model !== 'agirlik', esik: model === 'esik', kg: model === 'agirlik' }
}

export function MagazaOdemeKargoEkrani({ baslik, alt, kirinti, sayfa, ayar, satis, dil, metin }: MagazaOdemeKargoEkraniProps): ReactNode {
  const M = (k: string): string => metin[k] ?? ''
  const para = new Intl.NumberFormat(dil === 'en' ? 'en-GB' : 'tr-TR', { style: 'currency', currency: 'TRY' })
  const tutar = (d: number | null): string | null => (d === null ? null : para.format(d))
  const kkg = (d: number | null): string | null => (d === null ? null : `${new Intl.NumberFormat(dil === 'en' ? 'en-GB' : 'tr-TR').format(d)} ${M('ds.birim-agirlik')}`)
  const teklifKipi = ayar.satisIstegi === 'teklif'
  const kargo = kargoAlanlari(ayar.kargoModeli)
  const satisDegeri: ReactNode =
    satis.durum === 'tamam' ? (
      satis.acik ? M('t.acik') : M('t.kapali')
    ) : (
      <span role="alert" data-durum="olculemedi">
        {M('ma.satis-okunamadi')}
      </span>
    )
  return (
    <AyarKabugu baslik={baslik} alt={alt} kirinti={kirinti} sayfa={sayfa} metin={metin}>
      <div data-magaza-ekrani="odeme-kargo" style={EKRAN_STILI}>
        <MagazaBolumu kimlik="satis" baslik={M('ma.satis')}>
          <MagazaAlani ilk alan="satis_kipi" etiket={M('ma.kip-istek')} deger={ayar.satisIstegi === null ? null : M(KIP_ANAHTARI[ayar.satisIstegi])} metin={metin} />
          <MagazaAlani alan="fiyat_gosterimi" etiket={M('ma.fiyat')} deger={ayar.fiyatGosterimi === null ? null : M(FIYAT_ANAHTARI[ayar.fiyatGosterimi])} metin={metin} />
          <MagazaAlani alan="stok_bilgisi" etiket={M('ma.stok')} deger={ayar.stokBilgisi === null ? null : M(STOK_ANAHTARI[ayar.stokBilgisi])} metin={metin} />
          <MagazaAlani alan="montaj" etiket={M('ma.montaj')} deger={ayar.montaj === null ? null : M(MONTAJ_ANAHTARI[ayar.montaj])} metin={metin} />
          {/* MM-9: satışın açık olması yalnız RPC'den; okunamayınca "Tanımlı değil" ya da "kapalı" DENMEZ, okunamadı iletisi çıkar. */}
          <MagazaAlani alan="satis_acik" etiket={M('ma.satis-simdi')} deger={satisDegeri} metin={metin} aciklama={M('ma.satis-not')} />

        </MagazaBolumu>

        {teklifKipi ? (
          <p data-teklif-not="" role="status" style={{ margin: 0 }}>
            {M('ma.teklif-not')}
          </p>
        ) : (
          <>
            <MagazaBolumu kimlik="odeme" baslik={M('ma.odeme-b')}>
              <MagazaAlani ilk alan="kart_acik" etiket={M('ma.odKart')} deger={acikKapali(ayar.kartAcik, metin)} metin={metin} />
              {ayar.kartAcik === false ? null : (
                <MagazaAlani alan="taksit_azami" etiket={M('ma.taksit')} deger={ayar.taksitAzami === null ? null : M(`ma.taksit-${ayar.taksitAzami}`)} metin={metin} />
              )}
              <MagazaAlani alan="havale_acik" etiket={M('ma.odHavale')} deger={acikKapali(ayar.havaleAcik, metin)} metin={metin} />
              {ayar.havaleAcik === false ? null : (
                <>
                  <MagazaAlani alan="iban" etiket={M('ma.iban')} deger={ayar.iban} metin={metin} />
                  <MagazaAlani alan="alici_adi" etiket={M('ma.ibanAd')} deger={ayar.aliciAdi} metin={metin} />
                </>
              )}
              <p data-kapida="" style={{ margin: 0, fontSize: 'var(--size-body-small)' }}>
                {M('ma.kapida')}
              </p>
            </MagazaBolumu>

            <MagazaBolumu kimlik="kargo" baslik={M('ma.kargo-b')}>
              <MagazaAlani ilk alan="kargo_modeli" etiket={M('ma.kTur')} deger={ayar.kargoModeli === null ? null : M(KARGO_ANAHTARI[ayar.kargoModeli])} metin={metin} />
              {kargo.ucret ? <MagazaAlani alan="kargo_ucreti" etiket={M('ma.kUcret')} deger={tutar(ayar.kargoUcreti)} metin={metin} /> : null}
              {kargo.esik ? <MagazaAlani alan="ucretsiz_kargo_siniri" etiket={M('ma.kargo')} deger={tutar(ayar.ucretsizKargoSiniri)} metin={metin} /> : null}
              {kargo.kg ? (
                <>
                  <MagazaAlani alan="kargo_kg_basi" etiket={M('ma.kKg')} deger={tutar(ayar.kargoKgBasi)} metin={metin} />
                  <MagazaAlani alan="kargo_taban" etiket={M('ma.kTaban')} deger={tutar(ayar.kargoTaban)} metin={metin} />
                </>
              ) : null}
              <MagazaAlani alan="teslim_suresi_yazisi" etiket={M('ma.teslim')} deger={ayar.teslimSuresiYazisi} metin={metin} />
              <MagazaAlani alan="kargo_agirlik_siniri" etiket={M('ma.kMaxKg')} deger={kkg(ayar.kargoAgirlikSiniri)} metin={metin} />
            </MagazaBolumu>

            <MagazaBolumu kimlik="teslimat" baslik={M('ma.teslimat-b')}>
              <MagazaAlani ilk alan="teslimat_kargo" etiket={M('ma.tKargo')} deger={acikKapali(ayar.teslimatKargo, metin)} metin={metin} />
              <MagazaAlani alan="teslimat_magaza" etiket={M('ma.tMagaza')} deger={acikKapali(ayar.teslimatMagaza, metin)} metin={metin} />
              <MagazaAlani alan="teslimat_nakliye" etiket={M('ma.tNakliye')} deger={acikKapali(ayar.teslimatNakliye, metin)} metin={metin} />
            </MagazaBolumu>
          </>
        )}
      </div>
    </AyarKabugu>
  )
}
