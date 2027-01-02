'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { Button } from '@/components/ds/button'
import { SectionHeading } from '@/components/ds/content/SectionHeading'
import { Card, VerdictBox } from '@/components/ds/surface'
import type { HesapFaturaProfili } from '@/lib/hesap/fatura-profili'
import { bosFaturaProfiliAlanlari, type FaturaProfiliAlanlari } from '@/lib/hesap/form-dogrulama'
import type { FormSonucu } from '@/lib/hesap/form-islemleri'
import { FaturaProfiliFormu } from './fatura-profili-formu'
import { hesapMetni, type HesapAnahtari, type HesapMetni } from './metin'

/**
 * Hesabım > Bilgilerim "Fatura bilgisi" bölümü (STS-82, prototip `faturaVals`): TEK FORM, her zaman açık. Liste, "Ekle", silme ve
 * varsayılan atama yoktur. Gerçek fatura belgesi DEĞİLDİR (o `order_invoices` defteridir). Sayfa (sunucu) profilleri okur ve verir;
 * form kayıtlı profilin (varsayılan, yoksa ilk) değerleriyle dolu açılır, kayıt yoksa boş açılır. Kaydet, kayıt varsa güncelle (kimlikle),
 * yoksa oluştur (sunucu eylemi; yeni kayıt varsayılan olur). Birden çok eski kayıt varsa yalnız o profil gösterilir, öbürlerine dokunulmaz.
 * Eylem sonucu `tamam` ise liste sunucudan yeniden okunur (`router.refresh`). Hata yolları: liste okunamadıysa (`hataAnahtari`) form çizilmez,
 * hata kutusu ve yenileme bağlantısı görünür; eylem reddi (ağ yok) form içinde ağ metnine çevrilir, ham hata ekrana gitmez (`ortak.tsx`).
 *
 * `eylemler.sil` ve `eylemler.varsayilanYap` bu ekranda ÇAĞRILMAZ (servis işlevleri ve sunucu eylemleri kalır, arayüz tipi sayfayla uyumlu kalsın diye durur).
 */

export interface FaturaProfiliEylemleri {
  kaydet: (girdi: { id?: string; alanlar: FaturaProfiliAlanlari }) => Promise<FormSonucu>
  sil: (id: string) => Promise<FormSonucu>
  varsayilanYap: (id: string) => Promise<FormSonucu>
}

export interface FaturaProfilleriProps {
  metin: HesapMetni
  profiller: readonly HesapFaturaProfili[]
  /** Liste okunamadıysa hata anahtarı (sözlük); verilirse form çizilmez. */
  hataAnahtari?: string
  eylemler: FaturaProfiliEylemleri
  girisHref?: string
  yenileHref?: string
}

function alanlaraCevir(profil: HesapFaturaProfili | undefined): FaturaProfiliAlanlari {
  if (profil === undefined) return bosFaturaProfiliAlanlari()
  return {
    profile_type: profil.profile_type === 'corporate' ? 'corporate' : 'individual',
    first_name: profil.first_name ?? '',
    last_name: profil.last_name ?? '',
    company_name: profil.company_name ?? '',
    tax_number: profil.tax_number ?? '',
    tax_office: profil.tax_office ?? '',
  }
}

export function FaturaProfilleri({ metin, profiller, hataAnahtari, eylemler, girisHref, yenileHref }: FaturaProfilleriProps) {
  const m = (anahtar: HesapAnahtari) => hesapMetni(metin, anahtar)
  const router = useRouter()
  const [oldu, setOldu] = useState(false)
  const [olusturuldu, setOlusturuldu] = useState(false)
  const baslik = m('hf.fatura-b')

  if (hataAnahtari !== undefined) {
    return (
      <section aria-label={baslik} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-grid)' }}>
        <SectionHeading baslik={baslik} />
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

  // Tek profil gösterilir: varsayılan, yoksa ilk (liste servisten varsayılan önce gelir).
  const profil = profiller.find((aday) => aday.is_default) ?? profiller[0]
  const kimlik = profil?.id

  return (
    <section aria-label={baslik} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)' }}>
      <SectionHeading baslik={baslik} alt={m('hf.fatura-ac')} />
      <Card>
        <FaturaProfiliFormu
          key={kimlik ?? 'yeni'}
          metin={metin}
          baslangic={alanlaraCevir(profil)}
          girisHref={girisHref}
          kaydet={(alanlar) => eylemler.kaydet(kimlik === undefined ? { alanlar } : { id: kimlik, alanlar })}
          onKaydedildi={() => {
            if (kimlik === undefined) setOlusturuldu(true)
            setOldu(true)
            router.refresh()
          }}
          oldu={oldu}
          onDegisti={() => setOldu(false)}
          // Yeni kayıt yapıldı ve liste henüz yenilenmedi: kimlik gelene dek ikinci bir "oluştur" çağrısı yapılmaz.
          kilitli={olusturuldu && kimlik === undefined}
        />
      </Card>
    </section>
  )
}
