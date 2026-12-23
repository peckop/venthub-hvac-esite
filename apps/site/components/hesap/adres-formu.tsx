'use client'

import { useId, useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ds/button'
import { SectionHeading } from '@/components/ds/content/SectionHeading'
import { CheckboxField, TextField, ilkHata } from '@/components/ds/form'
import { adresDogrula, type AdresAlani, type AdresAlanlari } from '@/lib/hesap/form-dogrulama'
import type { FormSonucu } from '@/lib/hesap/form-islemleri'
import { hesapMetni, type HesapAnahtari, type HesapMetni } from './metin'
import { DurumKutusu, eylemiCalistir, hataDurumu, hataMetni, type Durum, type Hatalar } from './ortak'

/**
 * Adres ekleme ve düzenleme formu (STS-27). Alan doğrulaması gönderimden ÖNCE istemcide koşar (`adresDogrula`, sunucu aynı işlevi
 * yeniden koşar); geçmezse eylem çağrılmaz. Hatalı alana sözlükten çözülen hata yazısı DS `TextField.hata` olarak verilir: DS
 * yazıyı girişin altına çizer, alanı `aria-invalid` yapar ve yazıyı `aria-describedby` ile bağlar (formda elle bağ yok). İlk
 * hatalı alana odak DS `ilkHata` ile gider. Zorunlu alanlar prototipteki gibi (HB-30/31/32/33/34): ad soyad, telefon, adres, il, ilçe;
 * adres TEK satırlı alandır (prototip). Kaydet ana, Vazgeç çerçeveli düğmedir (HB-35); "Adres kaydedildi." iletisi kayıt yazıldıktan sonra
 * (`onKaydedildi`) gösterilir. Tarayıcının kendi doğrulaması kapalıdır (`noValidate`): hata metni tarayıcıdan
 * değil sözlükten gelir. Eylem reddedilirse (ağ yok) form ve değerler korunur.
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

  /** Alanın hata yazısı (DS `TextField.hata`); alan adı `AdresAlani` ile sınırlıdır, yanlış yazım derleyicide yakalanır. */
  const hataYazisi = (alan: AdresAlani) => hataMetni(metin, hatalar, alan)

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
        hata={hataYazisi('label')}
      />
      <TextField etiket={m('ck.ad')} zorunlu deger={alanlar.full_name} onDeger={(d) => yaz('full_name', d)} otomatik="name" hata={hataYazisi('full_name')} />
      <TextField etiket={m('ck.tel')} zorunlu tip="tel" deger={alanlar.phone} onDeger={(d) => yaz('phone', d)} otomatik="tel" hata={hataYazisi('phone')} />
      <TextField
        etiket={m('ck.adres-satir')}
        zorunlu
        deger={alanlar.address_line}
        onDeger={(d) => yaz('address_line', d)}
        otomatik="street-address"
        hata={hataYazisi('address_line')}
      />
      <TextField
        etiket={m('ck.il')}
        zorunlu
        deger={alanlar.city}
        onDeger={(d) => yaz('city', d)}
        otomatik="address-level1"
        hata={hataYazisi('city')}
      />
      <TextField
        etiket={m('ck.ilce')}
        zorunlu
        deger={alanlar.district}
        onDeger={(d) => yaz('district', d)}
        otomatik="address-level2"
        hata={hataYazisi('district')}
      />
      <CheckboxField secili={alanlar.is_default_shipping} onDegis={(s) => yaz('is_default_shipping', s)}>
        {m('hesap.adres.varsayilan_teslimat')}
      </CheckboxField>
      <CheckboxField secili={alanlar.is_default_billing} onDegis={(s) => yaz('is_default_billing', s)}>
        {m('hesap.adres.varsayilan_fatura')}
      </CheckboxField>
      <DurumKutusu durum={durum} metin={metin} girisHref={girisHref} />
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-12) var(--bosluk-20)' }}>
        {/* HB-35, prototip: Kaydet ana düğme, Vazgeç çerçeveli. */}
        <Button type="submit" tur="ana" disabled={bekliyor} aria-busy={bekliyor}>
          {m('hf.kaydet')}
        </Button>
        <Button tur="cerceveli" onClick={onVazgec}>
          {m('t.vazgec')}
        </Button>
      </div>
    </form>
  )
}
