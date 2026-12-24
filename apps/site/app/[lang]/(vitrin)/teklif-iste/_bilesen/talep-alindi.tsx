'use client'

import { useState } from 'react'
import { ResultView } from '@/components/ds/form/ResultView'
import type { SummaryCardOzet } from '@/components/ds/form/SummaryCard'
import type { TeklifFormuAnahtari } from '@/lib/teklif/form/anahtarlar'
import { epostaOk } from '@/lib/teklif/form/form-durumu'
import { doldur } from './ortak'

export interface TalepAlindiAdresleri {
  /** "Ürünlere dön"; yoksa düğme çizilmez. */
  urunler: string | null
  /** "Ana sayfaya dön"; yoksa düğme çizilmez. */
  anasayfa: string | null
  /** Hesap oluşturma sayfası; yoksa hesap önerisi çizilmez. */
  hesapOlustur: string | null
}

export interface TalepAlindiGirdisi {
  dil: 'TR' | 'EN'
  mobil: boolean
  /** Sunucuda çözülmüş düz sözlük metni (`TEKLIF_FORMU_ANAHTARLARI`). */
  metin: Record<string, string>
  /** Gönderim sonucundaki GERÇEK talep numarası; boşsa numara kapsülü (ve Kopyala) hiç çizilmez. Numara burada üretilmez. */
  talepNo: string | null
  /** Formdaki e-posta; yalnız geçerliyse "Teklif ... adresine gönderilir" satırı çizilir. */
  eposta: string
  /** Talep özeti (ürün satırları ya da ihtiyaç satırları); verilmezse kart çizilmez. */
  ozet?: SummaryCardOzet | null
  adresler: TalepAlindiAdresleri
  /** Hesap önerisi YALNIZ oturum yokken çizilir (TT-29). Bilinmiyorsa verilmez: öneri çizilmez. */
  oturumsuz?: boolean
  /** Adres açma (bağlantı düğmesi olmayan öneri düğmesi için). */
  git: (adres: string) => void
}

/**
 * "Talebiniz alındı" ekranı (STS-54, şartname TT-1..37). Formun yerine, gönderim BAŞARIYLA dönünce çizilir (rota değil; TT-2).
 * Çizimi DS `ResultView` yapar; bu dosya yalnız sözlük metnini, "Kopyala" davranışını ve koşullu öğeleri bağlar.
 * Yok sayılanlar (karar Tasarım+OPS): B yolu önerisi, "1 iş günü" sözü, prototipin uydurma numara biçimi.
 * 'use client' gerekçesi: ResultView işlev (Kopyala, öneri düğmesi) alır; bunlar sunucu bileşeninden geçemez.
 */
export function TalepAlindi({ dil, mobil, metin, talepNo, eposta, ozet = null, adresler, oturumsuz = false, git }: TalepAlindiGirdisi) {
  const [kopyalandi, setKopyalandi] = useState(false)
  const m = (anahtar: TeklifFormuAnahtari): string => metin[anahtar] ?? ''
  const numara = talepNo !== null && talepNo.trim() !== '' ? talepNo.trim() : undefined
  const temizEposta = eposta.trim()

  // Pano reddederse (izin yok, güvenli olmayan bağlam, eski tarayıcı) etiket "Kopyalandı" OLMAZ (TT-13: prototipteki yanıltıcı davranış kopyalanmadı).
  const kopyala = () => {
    if (numara === undefined || typeof navigator === 'undefined' || navigator.clipboard === undefined) return
    const pano = navigator.clipboard
    void Promise.resolve()
      .then(() => pano.writeText(numara))
      .then(
        () => setKopyalandi(true),
        () => {},
      )
  }

  const eylemler: Array<{ ad: string; href: string; tur?: 'cerceveli' | 'baglanti' }> = []
  if (adresler.urunler !== null) eylemler.push({ ad: m('ds.urunlere-don'), href: adresler.urunler, tur: 'cerceveli' })
  if (adresler.anasayfa !== null) eylemler.push({ ad: m('tx.e_anaDon'), href: adresler.anasayfa, tur: 'baglanti' })
  const hesapAdresi = adresler.hesapOlustur

  return (
    <ResultView
      dil={dil}
      mobil={mobil}
      baslik={m('tx.e_alindi')}
      alt={`${m('t.teklif-projenize-gore-hazirlanir')}.`}
      numaraEtiket={m('tx.e_talepNoUN').replace(/\s*·\s*$/, '')}
      numara={numara}
      kopyaEt={kopyalandi ? m('ds.teklif-kopyalandi') : m('ds.teklif-kopyala')}
      onKopyala={numara === undefined ? undefined : kopyala}
      bilgi={epostaOk(temizEposta) ? doldur(m('ds.teklif-alindi-eposta'), { eposta: temizEposta }) : undefined}
      adimlarBaslik={m('ds.teklif-alindi-sirada')}
      adimlar={[
        { ad: m('t.talebiniz-alindi'), ne: m('ds.teklif-alindi-0-ne'), durum: 'bitti' },
        { ad: m('ds.teklif-alindi-1-ad'), ne: m('ds.teklif-alindi-1-ne'), durum: 'simdi' },
        { ad: m('ds.teklif-alindi-2-ad'), ne: m('ds.teklif-alindi-2-ne'), durum: 'sonra' },
        { ad: m('ds.teklif-alindi-3-ad'), ne: m('ds.teklif-alindi-3-ne'), durum: 'sonra' },
      ]}
      ozet={ozet ?? undefined}
      eylemler={eylemler}
      oneri={
        oturumsuz && hesapAdresi !== null
          ? { baslik: m('ds.teklif-hesap-b'), metin: m('ds.teklif-hesap-olustur-not'), ad: m('ds.teklif-hesap-olustur'), onClick: () => git(hesapAdresi) }
          : undefined
      }
    />
  )
}
