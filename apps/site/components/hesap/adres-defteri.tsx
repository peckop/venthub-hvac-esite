'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useId, useRef, useState } from 'react'
import { Button } from '@/components/ds/button'
import { SectionHeading } from '@/components/ds/content/SectionHeading'
import { Badge, Card, VerdictBox } from '@/components/ds/surface'
import type { HesapAdresi } from '@/lib/hesap/adres'
import type { AdresAlanlari } from '@/lib/hesap/form-dogrulama'
import { bosAdresAlanlari } from '@/lib/hesap/form-dogrulama'
import type { FormSonucu } from '@/lib/hesap/form-islemleri'
import { AdresFormu } from './adres-formu'
import { hesapMetni, type HesapAnahtari, type HesapMetni } from './metin'
import { DurumKutusu, eylemiCalistir, hataDurumu, type Durum } from './ortak'
import { sadeEtiket } from './sekmeler'

/**
 * Hesabım adres defteri ekranı (STS-27). Sayfa (sunucu) listeyi okur ve verir; bu bileşen yalnız etkileşimi taşır: ekleme ve
 * düzenleme formu, silme onayı, varsayılan teslimat/fatura atama. Yazma işlemleri sunucu eylemleridir (`eylemler`, prop):
 * bileşen Supabase istemcisi ya da sözlük içe almaz. Eylem sonucu `tamam` ise liste sunucudan yeniden okunur (`router.refresh`).
 *
 * Hata yolları: liste okunamadıysa (`hataAnahtari`) liste ve form yerine anlamlı mesaj ve "tekrar dene" bağlantısı; eylem
 * sonucu hata ise sözlük metni uyarı olarak; eylem REDDEDİLİRSE (ağ yok) ağ metni. Ham hata metni ekrana hiç gitmez.
 */

export interface AdresEylemleri {
  kaydet: (girdi: { id?: string; alanlar: AdresAlanlari }) => Promise<FormSonucu>
  sil: (id: string) => Promise<FormSonucu>
  varsayilanYap: (tur: 'shipping' | 'billing', id: string) => Promise<FormSonucu>
}

export interface AdresDefteriProps {
  metin: HesapMetni
  adresler: readonly HesapAdresi[]
  /** Liste okunamadıysa hata anahtarı (sözlük); verilirse liste ve form çizilmez. */
  hataAnahtari?: string
  eylemler: AdresEylemleri
  /** Oturum düşerse hata kutusunun yanında çıkan giriş bağlantısı. */
  girisHref?: string
  /** Liste okunamadığında "tekrar dene" bağlantısının adresi (sayfanın kendisi). */
  yenileHref?: string
}

interface AcikForm {
  id?: string
  baslangic: AdresAlanlari
}

function alanlaraCevir(adres: HesapAdresi): AdresAlanlari {
  return {
    label: adres.label ?? '',
    full_name: adres.full_name ?? '',
    phone: adres.phone ?? '',
    address_line: adres.address_line,
    city: adres.city,
    district: adres.district,
    is_default_shipping: adres.is_default_shipping ?? false,
    is_default_billing: adres.is_default_billing ?? false,
  }
}

/** Kartın başlığı: etiket varsa etiket, yoksa il. */
function baslikOlustur(adres: HesapAdresi): string {
  const etiket = adres.label?.trim() ?? ''
  return etiket === '' ? adres.city : etiket
}

const SATIR_STILI = { margin: 0, fontSize: 'var(--size-body-small)', lineHeight: 1.5, color: 'hsl(var(--text-body))' } as const

export function AdresDefteri({ metin, adresler, hataAnahtari, eylemler, girisHref, yenileHref }: AdresDefteriProps) {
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
  const baslik = m('hs.adreslerim').replace('{n}', String(adresler.length))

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
    setDurum({ tur: 'bilgi', anahtar: 'hesap.adres.kaydedildi' })
    router.refresh()
  }

  if (hataAnahtari !== undefined) {
    // Okunamayan listenin sayısı bilinmez: başlıkta "(0)" yazılmaz (HB-8, sahte sıfır olmaz).
    const sadeBaslik = sadeEtiket(m('hs.adreslerim'))
    return (
      <section aria-label={sadeBaslik} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-grid)' }}>
        <SectionHeading baslik={sadeBaslik} />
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
        sag={
          form === null ? (
            <Button tur="cerceveli" onClick={() => setForm({ baslangic: bosAdresAlanlari() })}>
              {m('hs.k-adr-ekle')}
            </Button>
          ) : undefined
        }
      />
      {form === null ? <DurumKutusu durum={durum} metin={metin} girisHref={girisHref} /> : null}
      {form !== null ? (
        <Card>
          <AdresFormu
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
      {adresler.length === 0 ? (
        // Boş durum kart (HB-38): "kayıt yok" iletisi; okunamadı durumu yukarıdaki hata dalıdır (ayrı ileti).
        <Card>
          <p style={{ ...SATIR_STILI, fontSize: 'var(--size-body)' }}>{m('hs.adr-bos')}</p>
        </Card>
      ) : (
        // Kart ızgarası (HB-36): prototip `repeat(auto-fit, minmax(min(100%, 300px), 1fr))`; 300 px = 18,75 rem.
        <ul role="list" style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 18.75rem), 1fr))', gap: 'var(--space-grid)' }}>
          {adresler.map((adres) => {
            const adi = baslikOlustur(adres)
            const kisi = [adres.full_name, adres.phone].filter((p): p is string => p !== null && p.trim() !== '').join(' · ')
            const yer = [[adres.district, adres.city].filter((p) => p.trim() !== '').join(' / '), adres.postal_code]
              .filter((p): p is string => p !== null && p.trim() !== '')
              .join(' · ')
            const onayda = silinecek === adres.id
            return (
              <li key={adres.id}>
                <Card>
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-8) var(--bosluk-12)' }}>
                    <SectionHeading seviye={3} baslik={adi} />
                    {adres.is_default_shipping === true ? <Badge sinif="hukum">{m('hesap.adres.varsayilan_teslimat')}</Badge> : null}
                    {adres.is_default_billing === true ? <Badge sinif="hukum">{m('hesap.adres.varsayilan_fatura')}</Badge> : null}
                  </div>
                  {kisi !== '' ? <p style={SATIR_STILI}>{kisi}</p> : null}
                  <p style={SATIR_STILI}>{adres.address_line}</p>
                  <p style={SATIR_STILI}>{yer}</p>
                  {onayda ? (
                    <div
                      role="group"
                      aria-label={`${m('pn.sil-sor-b')} ${adi}`}
                      style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-8) var(--bosluk-16)' }}
                    >
                      <span style={{ fontSize: 'var(--size-body-small)', fontWeight: 600, color: 'hsl(var(--text-strong))' }}>{m('pn.sil-sor-b')}</span>
                      <Button tur="cerceveli" disabled={bekliyor} onClick={() => void listeEylemi(() => eylemler.sil(adres.id), 'hesap.adres.silindi')}>
                        {m('pn.sil-sor-evet')}
                      </Button>
                      <Button
                        tur="baglanti"
                        dugmeRef={vazgecRef}
                        onClick={() => {
                          odakGeri.current = silDugmeKimligi(adres.id)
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
                          setForm({ id: adres.id, baslangic: alanlaraCevir(adres) })
                        }}
                      >
                        {m('hs.duzenle')}
                      </Button>
                      {adres.is_default_shipping !== true ? (
                        <Button
                          tur="baglanti"
                          disabled={bekliyor}
                          aria-label={`${m('hesap.adres.teslimat_yap')}: ${adi}`}
                          onClick={() => void listeEylemi(() => eylemler.varsayilanYap('shipping', adres.id), 'hesap.adres.varsayilan_oldu')}
                        >
                          {m('hesap.adres.teslimat_yap')}
                        </Button>
                      ) : null}
                      {adres.is_default_billing !== true ? (
                        <Button
                          tur="baglanti"
                          disabled={bekliyor}
                          aria-label={`${m('hesap.adres.fatura_yap')}: ${adi}`}
                          onClick={() => void listeEylemi(() => eylemler.varsayilanYap('billing', adres.id), 'hesap.adres.varsayilan_oldu')}
                        >
                          {m('hesap.adres.fatura_yap')}
                        </Button>
                      ) : null}
                      <Button
                        tur="sil"
                        id={silDugmeKimligi(adres.id)}
                        disabled={bekliyor}
                        aria-label={`${m('hs.sil')}: ${adi}`}
                        onClick={() => {
                          setDurum(null)
                          setSilinecek(adres.id)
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
