'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useId, useRef, useState } from 'react'
import { Button } from '@/components/ds/button'
import { SectionHeading } from '@/components/ds/content/SectionHeading'
import { Badge, Card, VerdictBox } from '@/components/ds/surface'
import type { HesapFaturaProfili } from '@/lib/hesap/fatura-profili'
import { bosFaturaProfiliAlanlari, type FaturaProfiliAlanlari } from '@/lib/hesap/form-dogrulama'
import type { FormSonucu } from '@/lib/hesap/form-islemleri'
import { FaturaProfiliFormu } from './fatura-profili-formu'
import { hesapMetni, type HesapAnahtari, type HesapMetni } from './metin'
import { DurumKutusu, eylemiCalistir, hataDurumu, type Durum } from './ortak'

/**
 * Hesabım fatura bilgisi ekranı (STS-27): kayıtlı bireysel ve kurumsal fatura bilgi profilleri. Gerçek fatura belgesi
 * DEĞİLDİR (o `order_invoices` defteridir; fatura listesi ALT-281 işidir). Sayfa (sunucu) listeyi okur ve verir; bu bileşen
 * yalnız etkileşimi taşır (form, silme onayı, varsayılan atama). Yazma işlemleri sunucu eylemleridir (`eylemler`, prop).
 * Eylem sonucu `tamam` ise liste sunucudan yeniden okunur (`router.refresh`). Hata yolları adres defteriyle aynıdır
 * (`adres-defteri.tsx` dosya başı): ham hata ekrana gitmez, eylem reddi ağ metnine çevrilir.
 *
 * Ülke kodu okunan kolonlardadır (`FATURA_PROFILI_OKUNAN_KOLONLAR`, ortak şema sözleşmesi): düzenleme formu KAYITLI değerle
 * açılır. Değer iki büyük harf değilse (eski kayıt) form ülke alan hatasıyla açılır, değer sessizce değiştirilmez.
 */

export interface FaturaProfiliEylemleri {
  kaydet: (girdi: { id?: string; alanlar: FaturaProfiliAlanlari }) => Promise<FormSonucu>
  sil: (id: string) => Promise<FormSonucu>
  varsayilanYap: (id: string) => Promise<FormSonucu>
}

export interface FaturaProfilleriProps {
  metin: HesapMetni
  profiller: readonly HesapFaturaProfili[]
  /** Liste okunamadıysa hata anahtarı (sözlük); verilirse liste ve form çizilmez. */
  hataAnahtari?: string
  eylemler: FaturaProfiliEylemleri
  girisHref?: string
  yenileHref?: string
}

interface AcikForm {
  id?: string
  baslangic: FaturaProfiliAlanlari
}

function kurumsalMi(profil: HesapFaturaProfili): boolean {
  return profil.profile_type === 'corporate'
}

function alanlaraCevir(profil: HesapFaturaProfili): FaturaProfiliAlanlari {
  return {
    profile_type: kurumsalMi(profil) ? 'corporate' : 'individual',
    first_name: profil.first_name ?? '',
    last_name: profil.last_name ?? '',
    company_name: profil.company_name ?? '',
    tax_number: profil.tax_number ?? '',
    tax_office: profil.tax_office ?? '',
    city: profil.city ?? '',
    district: profil.district ?? '',
    address_line: profil.address_line ?? '',
    // Kayıtlı ülke olduğu gibi gelir (güvenlik incelemesi #2970 b): sessizce TR yazılmaz. Geçersizse form hatayla açılır.
    country: profil.country,
    is_default: profil.is_default,
  }
}

const SATIR_STILI = { margin: 0, fontSize: 'var(--size-body-small)', lineHeight: 1.5, color: 'hsl(var(--text-body))' } as const

export function FaturaProfilleri({ metin, profiller, hataAnahtari, eylemler, girisHref, yenileHref }: FaturaProfilleriProps) {
  const m = (anahtar: HesapAnahtari) => hesapMetni(metin, anahtar)
  const router = useRouter()
  const bolumId = useId()
  const vazgecRef = useRef<HTMLButtonElement>(null)
  const odakGeri = useRef<string | null>(null)
  const [form, setForm] = useState<AcikForm | null>(null)
  const [silinecek, setSilinecek] = useState<string | null>(null)
  const [bekliyor, setBekliyor] = useState(false)
  const [durum, setDurum] = useState<Durum | null>(null)

  // Silme onayı açılınca odak güvenli seçeneğe (Vazgeç) gider; onay kapanınca odak Sil düğmesine döner.
  useEffect(() => {
    if (silinecek !== null) {
      vazgecRef.current?.focus()
    } else if (odakGeri.current !== null) {
      document.getElementById(odakGeri.current)?.focus()
      odakGeri.current = null
    }
  }, [silinecek])

  const silDugmeKimligi = (id: string) => `${bolumId}-sil-${id}`
  const baslik = m('hf.fatura-b')

  async function listeEylemi(calistir: () => Promise<FormSonucu>, basariAnahtari: HesapAnahtari) {
    if (bekliyor) return
    setBekliyor(true)
    setDurum(null)
    const sonuc = await eylemiCalistir(calistir)
    setBekliyor(false)
    if (sonuc.tur === 'tamam') {
      setSilinecek(null)
      setDurum({ tur: 'bilgi', anahtar: basariAnahtari })
      router.refresh()
      return
    }
    setDurum(hataDurumu(sonuc))
  }

  function kaydedildi() {
    setForm(null)
    setDurum({ tur: 'bilgi', anahtar: 'hf.oldu' })
    router.refresh()
  }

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

  return (
    <section aria-label={baslik} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-grid)' }}>
      <SectionHeading
        baslik={baslik}
        alt={m('hf.fatura-ac')}
        sag={
          form === null ? (
            <Button tur="cerceveli" onClick={() => setForm({ baslangic: bosFaturaProfiliAlanlari() })}>
              {m('hesap.fatura.ekle')}
            </Button>
          ) : undefined
        }
      />
      {form === null ? <DurumKutusu durum={durum} metin={metin} girisHref={girisHref} /> : null}
      {form !== null ? (
        <Card>
          <FaturaProfiliFormu
            key={form.id ?? 'yeni'}
            metin={metin}
            baslangic={form.baslangic}
            duzenleme={form.id !== undefined}
            girisHref={girisHref}
            kaydet={(alanlar) => eylemler.kaydet(form.id === undefined ? { alanlar } : { id: form.id, alanlar })}
            onKaydedildi={kaydedildi}
            onVazgec={() => setForm(null)}
          />
        </Card>
      ) : null}
      {profiller.length === 0 ? (
        <p style={SATIR_STILI}>{m('hesap.fatura.bos')}</p>
      ) : (
        <ul role="list" style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 'var(--space-grid)' }}>
          {profiller.map((profil) => {
            const kurumsal = kurumsalMi(profil)
            const turEtiketi = kurumsal ? m('hf.firma') : m('hf.bireysel')
            const ad = kurumsal ? (profil.company_name ?? '').trim() : [profil.first_name, profil.last_name].filter((p): p is string => p !== null && p.trim() !== '').join(' ')
            const adi = ad === '' ? turEtiketi : ad
            const yer = [profil.district, profil.city].filter((p): p is string => p !== null && p.trim() !== '').join(' / ')
            const vergiNo = (profil.tax_number ?? '').trim()
            const vergiDairesi = (profil.tax_office ?? '').trim()
            const onayda = silinecek === profil.id
            return (
              <li key={profil.id}>
                <Card>
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-8) var(--bosluk-12)' }}>
                    <SectionHeading seviye={3} baslik={adi} />
                    <Badge sinif="nesnel">{turEtiketi}</Badge>
                    {profil.is_default ? <Badge sinif="hukum">{m('fm.varsayilan')}</Badge> : null}
                  </div>
                  {vergiNo !== '' ? <p style={SATIR_STILI}>{`${kurumsal ? m('hf.vkn') : m('hf.tckn')}: ${vergiNo}`}</p> : null}
                  {vergiDairesi !== '' ? <p style={SATIR_STILI}>{`${m('hf.vd')}: ${vergiDairesi}`}</p> : null}
                  <p style={SATIR_STILI}>{profil.address_line}</p>
                  <p style={SATIR_STILI}>{yer}</p>
                  {onayda ? (
                    <div
                      role="group"
                      aria-label={`${m('pn.sil-sor-b')} ${adi}`}
                      style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-8) var(--bosluk-16)' }}
                    >
                      <span style={{ fontSize: 'var(--size-body-small)', fontWeight: 600, color: 'hsl(var(--text-strong))' }}>{m('pn.sil-sor-b')}</span>
                      <Button tur="cerceveli" disabled={bekliyor} onClick={() => void listeEylemi(() => eylemler.sil(profil.id), 'hesap.fatura.silindi')}>
                        {m('pn.sil-sor-evet')}
                      </Button>
                      <Button
                        tur="baglanti"
                        dugmeRef={vazgecRef}
                        onClick={() => {
                          odakGeri.current = silDugmeKimligi(profil.id)
                          setSilinecek(null)
                        }}
                      >
                        {m('t.vazgec')}
                      </Button>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-4) var(--bosluk-16)' }}>
                      <Button
                        tur="sade"
                        disabled={bekliyor}
                        aria-label={`${m('hs.duzenle')}: ${adi}`}
                        onClick={() => {
                          setDurum(null)
                          setForm({ id: profil.id, baslangic: alanlaraCevir(profil) })
                        }}
                      >
                        {m('hs.duzenle')}
                      </Button>
                      {profil.is_default ? null : (
                        <Button
                          tur="baglanti"
                          disabled={bekliyor}
                          aria-label={`${m('fm.varsayilan-yap')}: ${adi}`}
                          onClick={() => void listeEylemi(() => eylemler.varsayilanYap(profil.id), 'hesap.fatura.varsayilan_oldu')}
                        >
                          {m('fm.varsayilan-yap')}
                        </Button>
                      )}
                      <Button
                        tur="sil"
                        id={silDugmeKimligi(profil.id)}
                        disabled={bekliyor}
                        aria-label={`${m('hs.sil')}: ${adi}`}
                        onClick={() => {
                          setDurum(null)
                          setSilinecek(profil.id)
                        }}
                      >
                        {m('hs.sil')}
                      </Button>
                    </div>
                  )}
                </Card>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
