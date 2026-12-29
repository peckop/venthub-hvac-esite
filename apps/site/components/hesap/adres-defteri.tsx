'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useId, useRef, useState } from 'react'
import { Button } from '@/components/ds/button'
import { Card, VerdictBox } from '@/components/ds/surface'
import type { HesapAdresi } from '@/lib/hesap/adres'
import type { AdresAlanlari } from '@/lib/hesap/form-dogrulama'
import { bosAdresAlanlari } from '@/lib/hesap/form-dogrulama'
import type { FormSonucu } from '@/lib/hesap/form-islemleri'
import { AdresFormu } from './adres-formu'
import { hesapMetni, type HesapAnahtari, type HesapMetni } from './metin'
import { DurumKutusu, eylemiCalistir, hataDurumu, type Durum } from './ortak'
import { sadeEtiket } from './sekmeler'

/**
 * Hesabım adres defteri ekranı (STS-27; prototip düzeni ALT-392, Hesap.dc A6, F1, C6). Sayfa (sunucu) listeyi okur ve verir; bu bileşen yalnız
 * etkileşimi taşır: ekleme formu ve silme onayı. Ek bölüm başlığı yoktur (başlığı sayfanın h1'i çizer); "Yeni adres ekle" düğmesi h1'in altında
 * solda, boş hâl kartsız düz metindir; kart başlığı h2 (prototipte span; h1 sonrası başlık sırası atlanmaz, axe heading-order). Kayıtlı adres kartında yalnız Sil vardır (düzenleme, varsayılan yapma, teslimat/fatura etiketleri prototipte
 * yok); form kaydedilince kapanır ve başarı iletisi çıkmaz, kart listede görünür. Yazma işlemleri sunucu eylemleridir (`eylemler`, prop):
 * bileşen Supabase istemcisi ya da sözlük içe almaz. Eylem sonucu `tamam` ise liste sunucudan yeniden okunur (`router.refresh`).
 *
 * Hata yolları: liste okunamadıysa (`hataAnahtari`) liste ve form yerine anlamlı mesaj ve "tekrar dene" bağlantısı; eylem
 * sonucu hata ise sözlük metni uyarı olarak; eylem REDDEDİLİRSE (ağ yok) ağ metni. Ham hata metni ekrana hiç gitmez.
 */

export interface AdresEylemleri {
  kaydet: (girdi: { id?: string; alanlar: AdresAlanlari }) => Promise<FormSonucu>
  sil: (id: string) => Promise<FormSonucu>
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
  const [formAcik, setFormAcik] = useState(false)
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
  const sadeBaslik = sadeEtiket(m('hs.adreslerim'))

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
    // Prototip F1: kayıt sonrası form kapanır, başarı iletisi yok; kart listede çıkar.
    setFormAcik(false)
    router.refresh()
  }

  if (hataAnahtari !== undefined) {
    // Okunamayan listenin sayısı bilinmez; başlığı sayfanın h1'i çizer (ek bölüm başlığı yok).
    return (
      <section aria-label={sadeBaslik} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-grid)' }}>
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
    // Prototip Hesap.dc adrSekme: öğeler içerik sütununun doğrudan çocuğudur (aralık 24); ekle düğmesi ve form kabı ayrıca alt boşluk 16 taşır (ölçüm 1366: düğme altından kart üstüne 40).
    <section aria-label={sadeBaslik} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-24)' }}>
      {formAcik ? null : (
        <div style={{ marginBottom: 'var(--bosluk-16)' }}>
          <Button tur="cerceveli" onClick={() => setFormAcik(true)}>
            {m('hs.k-adr-ekle')}
          </Button>
        </div>
      )}
      {formAcik ? null : <DurumKutusu durum={durum} metin={metin} girisHref={girisHref} />}
      {formAcik ? (
        <div style={{ marginBottom: 'var(--bosluk-16)' }}>
        <Card>
          <AdresFormu
            metin={metin}
            baslangic={bosAdresAlanlari()}
            girisHref={girisHref}
            kaydet={(alanlar) => eylemler.kaydet({ alanlar })}
            onKaydedildi={kaydedildi}
            onVazgec={() => setFormAcik(false)}
          />
        </Card>
        </div>
      ) : null}
      {adresler.length === 0 ? (
        // Boş durum (HB-38; prototip Hesap.dc adrBos): Card içinde body-small (15) yazı; okunamadı durumu yukarıdaki hata dalıdır (ayrı ileti).
        <Card>
          <span style={{ fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-body))' }}>{m('hs.adr-bos')}</span>
        </Card>
      ) : (
        // Kart ızgarası (HB-36): prototip `repeat(auto-fit, minmax(min(100%, 300px), 1fr))`; 300 px = 18,75 rem.
        <ul role="list" style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 18.75rem), 1fr))', gap: 'var(--bosluk-12)' }}>
          {adresler.map((adres) => {
            const adi = baslikOlustur(adres)
            // Prototip (Hesap.dc `adresler.metin`): ad · adres · ilçe / il · telefon tek yazıdır, satır sarar (DOLU ölçüm 1366: kart 163,5; üç ayrı satırda 200,5 idi).
            const yer = [[adres.district, adres.city].filter((p) => p.trim() !== '').join(' / '), adres.postal_code]
              .filter((p): p is string => p !== null && p.trim() !== '')
              .join(' · ')
            const metin = [adres.full_name, adres.address_line, yer, adres.phone].filter((p): p is string => p !== null && p.trim() !== '').join(' · ')
            const onayda = silinecek === adres.id
            return (
              <li key={adres.id} style={{ display: 'flex' }}>
                <Card style={{ flex: 1, minWidth: 0 }}>
                  {/* Prototip: kart içi tek sütun, aralık 6, sola yaslı; silme tetikleyicisi "sade" düğme (yazılı "Sil"); onay adımı güvenlik için korunur. */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-6)', alignItems: 'flex-start' }}>
                  <h2 style={{ margin: 0, fontSize: 'var(--size-body)', fontWeight: 600 }}>{adi}</h2>
                  <p style={SATIR_STILI}>{metin}</p>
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
                  </div>
                </Card>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
