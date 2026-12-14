'use client'

import { useId, useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ds/button'
import { SectionHeading } from '@/components/ds/content/SectionHeading'
import { CheckboxField, TextField } from '@/components/ds/form'
import { ilkHata } from '@/components/ds/form/FormFrame'
import { adresDogrula, type AdresAlani, type AdresAlanlari } from '@/lib/hesap/form-dogrulama'
import type { FormSonucu } from '@/lib/hesap/form-islemleri'
import { hesapMetni, type HesapAnahtari, type HesapMetni } from './metin'
import { DurumKutusu, eylemiCalistir, hataDurumu, type Durum } from './ortak'

/**
 * Adres ekleme ve düzenleme formu (STS-27). Alan doğrulaması gönderimden ÖNCE istemcide koşar (`adresDogrula`, sunucu aynı işlevi
 * yeniden koşar); geçmezse eylem çağrılmaz, hatalı alanlar `aria-invalid` olur ve hata metni alana `aria-describedby` ile
 * bağlanır (DS `TextField.aciklama`), ilk hatalı alana odak gider (DS `ilkHata`). Tarayıcının kendi doğrulaması kapalıdır
 * (`noValidate`): hata metni tarayıcıdan değil sözlükten gelir. Eylem reddedilirse (ağ yok) form ve değerler korunur.
 */

export interface AdresFormuProps {
  metin: HesapMetni
  baslangic: AdresAlanlari
  /** Düzenleme (başlık değişir); yeni adreste false. */
  duzenleme: boolean
  /** Oturum düşerse hata kutusunun yanında çıkan giriş bağlantısı. */
  girisHref?: string
  kaydet: (alanlar: AdresAlanlari) => Promise<FormSonucu>
  onKaydedildi: () => void
  onVazgec: () => void
}

type Hatalar = Readonly<Record<string, string | undefined>>

export function AdresFormu({ metin, baslangic, duzenleme, girisHref, kaydet, onKaydedildi, onVazgec }: AdresFormuProps) {
  const m = (anahtar: HesapAnahtari) => hesapMetni(metin, anahtar)
  const baslikId = useId()
  const ipucuId = useId()
  const formRef = useRef<HTMLFormElement>(null)
  const [alanlar, setAlanlar] = useState<AdresAlanlari>(baslangic)
  const [hatalar, setHatalar] = useState<Hatalar>({})
  const [durum, setDurum] = useState<Durum | null>(null)
  const [bekliyor, setBekliyor] = useState(false)

  function yaz<K extends keyof AdresAlanlari>(alan: K, deger: AdresAlanlari[K]) {
    setAlanlar((onceki) => ({ ...onceki, [alan]: deger }))
    // Düzeltilen alanın hatası kalkar; öteki alanların hatası yerinde kalır.
    setHatalar((onceki) => (onceki[alan] === undefined ? onceki : { ...onceki, [alan]: undefined }))
  }

  /** Alanın hata durumu: bayrak ve açıklama (aria-describedby ile bağlanan metin). */
  function hataOzellikleri(alan: AdresAlani): { hata?: boolean; aciklama?: string } {
    const anahtar = hatalar[alan]
    return anahtar === undefined ? {} : { hata: true, aciklama: hesapMetni(metin, anahtar) }
  }

  async function gonder(olay: FormEvent<HTMLFormElement>) {
    olay.preventDefault()
    if (bekliyor) return
    const bulunan = adresDogrula(alanlar)
    if (Object.keys(bulunan).length > 0) {
      setHatalar(bulunan)
      setDurum({ tur: 'hata', anahtar: 'hesap.form.duzelt' })
      ilkHata(formRef.current)
      return
    }
    setHatalar({})
    setDurum(null)
    setBekliyor(true)
    const sonuc = await eylemiCalistir(() => kaydet(alanlar))
    setBekliyor(false)
    if (sonuc.tur === 'tamam') {
      onKaydedildi()
      return
    }
    if (sonuc.tur === 'alan_hatasi') {
      setHatalar(sonuc.alanlar)
      setDurum({ tur: 'hata', anahtar: 'hesap.form.duzelt' })
      ilkHata(formRef.current)
      return
    }
    setDurum(hataDurumu(sonuc))
  }

  return (
    <form
      ref={formRef}
      noValidate
      aria-labelledby={baslikId}
      aria-describedby={ipucuId}
      onSubmit={gonder}
      style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-grid)' }}
    >
      <SectionHeading seviye={3} id={baslikId} baslik={duzenleme ? m('hesap.adres.duzenle') : m('hs.k-adr-ekle')} />
      <p id={ipucuId} style={{ margin: 0, fontSize: 'var(--size-caption)', lineHeight: 1.45, color: 'hsl(var(--text-body))' }}>
        {m('hs.k-adr-ekle-ac')}
      </p>
      <TextField
        etiket={m('hs.k-adr-ad')}
        yerTutucu={m('hs.k-adr-ad-ph')}
        deger={alanlar.label}
        onDeger={(d) => yaz('label', d)}
        otomatik="off"
        {...hataOzellikleri('label')}
      />
      <TextField etiket={m('ck.ad')} deger={alanlar.full_name} onDeger={(d) => yaz('full_name', d)} otomatik="name" {...hataOzellikleri('full_name')} />
      <TextField etiket={m('ck.tel')} tip="tel" deger={alanlar.phone} onDeger={(d) => yaz('phone', d)} otomatik="tel" {...hataOzellikleri('phone')} />
      <TextField
        etiket={m('ck.adres-satir')}
        cokSatir
        satir={3}
        zorunlu
        deger={alanlar.address_line}
        onDeger={(d) => yaz('address_line', d)}
        otomatik="street-address"
        {...hataOzellikleri('address_line')}
      />
      <TextField
        etiket={m('ck.il')}
        zorunlu
        deger={alanlar.city}
        onDeger={(d) => yaz('city', d)}
        otomatik="address-level1"
        {...hataOzellikleri('city')}
      />
      <TextField
        etiket={m('ck.ilce')}
        zorunlu
        deger={alanlar.district}
        onDeger={(d) => yaz('district', d)}
        otomatik="address-level2"
        {...hataOzellikleri('district')}
      />
      <CheckboxField secili={alanlar.is_default_shipping} onDegis={(s) => yaz('is_default_shipping', s)}>
        {m('hesap.adres.varsayilan_teslimat')}
      </CheckboxField>
      <CheckboxField secili={alanlar.is_default_billing} onDegis={(s) => yaz('is_default_billing', s)}>
        {m('hesap.adres.varsayilan_fatura')}
      </CheckboxField>
      <DurumKutusu durum={durum} metin={metin} girisHref={girisHref} />
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-12) var(--bosluk-20)' }}>
        <Button type="submit" tur="cerceveli" disabled={bekliyor} aria-busy={bekliyor}>
          {m('hf.kaydet')}
        </Button>
        <Button tur="baglanti" onClick={onVazgec}>
          {m('t.vazgec')}
        </Button>
      </div>
    </form>
  )
}
