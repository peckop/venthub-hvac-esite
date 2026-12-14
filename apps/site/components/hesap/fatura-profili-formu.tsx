'use client'

import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ds/button'
import { SectionHeading } from '@/components/ds/content/SectionHeading'
import { CheckboxField, Segmented, TextField } from '@/components/ds/form'
import { ilkHata } from '@/components/ds/form/FormFrame'
import type { FaturaProfiliTuru } from '@/lib/hesap/fatura-profili'
import {
  FORM_HATA_ANAHTARLARI,
  faturaProfiliDogrula,
  gorunurFaturaAlanlari,
  ulkeKoduGecerliMi,
  type FaturaProfiliAlani,
  type FaturaProfiliAlanlari,
} from '@/lib/hesap/form-dogrulama'
import type { FormSonucu } from '@/lib/hesap/form-islemleri'
import { hesapMetni, type HesapAnahtari, type HesapMetni } from './metin'
import { DurumKutusu, eylemiCalistir, hataDurumu, type Durum } from './ortak'

/**
 * Fatura bilgisi ekleme ve düzenleme formu (STS-27). Gönderimden ÖNCE istemcide denetlenir (`faturaProfiliDogrula`, sunucu aynı
 * işlevi yeniden koşar):
 *  - ÜLKE KODU boş ya da bozuksa (iki büyük harf bekleniyor, ör. TR) ülke alanı hata alır;
 *  - TÜR ile AD tutarlıdır (STS-25 CHECK kısıtının karşılığı): bireyselde ad ve soyad, firmada unvan zorunludur; öbür türün alanı
 *    gizlidir. Tür değişince yazılanlar korunur (geri dönülürse kaybolmaz), servis türe aykırı alanı null yazar.
 * Hata metni alana `aria-describedby` ile bağlanır (DS `TextField.aciklama`), alan `aria-invalid` olur, ilk hatalı alana odak gider.
 * Sunucu alan hatası dönerse (DB CHECK ihlali: tür-ad) aynı alanlarda görünür. Eylem reddedilirse (ağ yok) form ve değerler korunur.
 *
 * Düzenlemede ülke KAYITLI değerle açılır (güvenlik incelemesi #2970 b). Kayıtlı değer iki büyük harf değilse (eski kayıt, ör. "Turkey")
 * form ülke alan hatasıyla açılır ve odak ülkeye gider; değer sessizce başka bir değere çevrilmez, kullanıcı düzeltmeden kaydedemez.
 * Gönderilen alanlar `gorunurFaturaAlanlari` süzgecinden geçer: öbür türün gizli alanı sunucuya gitmez.
 */

export interface FaturaProfiliFormuProps {
  metin: HesapMetni
  baslangic: FaturaProfiliAlanlari
  duzenleme: boolean
  girisHref?: string
  kaydet: (alanlar: FaturaProfiliAlanlari) => Promise<FormSonucu>
  onKaydedildi: () => void
  onVazgec: () => void
}

type Hatalar = Readonly<Record<string, string | undefined>>

function turMu(deger: string): deger is FaturaProfiliTuru {
  return deger === 'individual' || deger === 'corporate'
}

export function FaturaProfiliFormu({ metin, baslangic, duzenleme, girisHref, kaydet, onKaydedildi, onVazgec }: FaturaProfiliFormuProps) {
  const m = (anahtar: HesapAnahtari) => hesapMetni(metin, anahtar)
  const baslikId = useId()
  const formRef = useRef<HTMLFormElement>(null)
  const baslangicUlkeHatali = !ulkeKoduGecerliMi(baslangic.country)
  const [alanlar, setAlanlar] = useState<FaturaProfiliAlanlari>(baslangic)
  const [hatalar, setHatalar] = useState<Hatalar>(() => (baslangicUlkeHatali ? { country: FORM_HATA_ANAHTARLARI.ulke } : {}))
  const [durum, setDurum] = useState<Durum | null>(() => (baslangicUlkeHatali ? { tur: 'hata', anahtar: 'hesap.form.duzelt' } : null))
  const [bekliyor, setBekliyor] = useState(false)
  const bireysel = alanlar.profile_type === 'individual'

  // Eski kayıtta geçersiz ülke varsa form hatayla açılır: odak ilk hatalı alana (ülke) gider.
  useEffect(() => {
    if (baslangicUlkeHatali) ilkHata(formRef.current)
  }, [baslangicUlkeHatali])

  function yaz<K extends keyof FaturaProfiliAlanlari>(alan: K, deger: FaturaProfiliAlanlari[K]) {
    setAlanlar((onceki) => ({ ...onceki, [alan]: deger }))
    // Düzeltilen alanın hatası kalkar; öteki alanların hatası yerinde kalır.
    setHatalar((onceki) => (onceki[alan] === undefined ? onceki : { ...onceki, [alan]: undefined }))
  }

  function turSec(deger: string) {
    if (!turMu(deger) || deger === alanlar.profile_type) return
    setAlanlar((onceki) => ({ ...onceki, profile_type: deger }))
    // Öteki türün alanları gizlendi; eski türün hataları (ve "düzeltin" özeti) bayat kalmasın.
    setHatalar({})
    setDurum(null)
  }

  /** Alanın hata durumu: bayrak ve açıklama (aria-describedby ile bağlanan metin). */
  function hataOzellikleri(alan: FaturaProfiliAlani): { hata?: boolean; aciklama?: string } {
    const anahtar = hatalar[alan]
    return anahtar === undefined ? {} : { hata: true, aciklama: hesapMetni(metin, anahtar) }
  }

  async function gonder(olay: FormEvent<HTMLFormElement>) {
    olay.preventDefault()
    if (bekliyor) return
    // Yalnız görünen türün alanları doğrulanır ve gönderilir; gizli alandaki eski değer isteği düşürmez, sunucuya gitmez.
    const gonderilecek = gorunurFaturaAlanlari(alanlar)
    const bulunan = faturaProfiliDogrula(gonderilecek)
    if (Object.keys(bulunan).length > 0) {
      setHatalar(bulunan)
      setDurum({ tur: 'hata', anahtar: 'hesap.form.duzelt' })
      ilkHata(formRef.current)
      return
    }
    setHatalar({})
    setDurum(null)
    setBekliyor(true)
    const sonuc = await eylemiCalistir(() => kaydet(gonderilecek))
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

  const ulkeHatasi = hataOzellikleri('country')

  return (
    <form
      ref={formRef}
      noValidate
      aria-labelledby={baslikId}
      onSubmit={gonder}
      style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-grid)' }}
    >
      <SectionHeading seviye={3} id={baslikId} baslik={duzenleme ? m('hesap.fatura.duzenle') : m('hesap.fatura.ekle')} />
      <Segmented
        tur="secim"
        baslik={m('hf.tur')}
        secenekler={[
          { id: 'individual', ad: m('hf.bireysel') },
          { id: 'corporate', ad: m('hf.firma') },
        ]}
        secili={alanlar.profile_type}
        onSec={turSec}
      />
      {bireysel ? (
        <>
          <TextField
            etiket={m('hesap.fatura.ad')}
            zorunlu
            deger={alanlar.first_name}
            onDeger={(d) => yaz('first_name', d)}
            otomatik="given-name"
            {...hataOzellikleri('first_name')}
          />
          <TextField
            etiket={m('hesap.fatura.soyad')}
            zorunlu
            deger={alanlar.last_name}
            onDeger={(d) => yaz('last_name', d)}
            otomatik="family-name"
            {...hataOzellikleri('last_name')}
          />
        </>
      ) : (
        <TextField
          etiket={m('hf.unvan')}
          zorunlu
          deger={alanlar.company_name}
          onDeger={(d) => yaz('company_name', d)}
          otomatik="organization"
          {...hataOzellikleri('company_name')}
        />
      )}
      <TextField
        etiket={bireysel ? m('hf.tckn') : m('hf.vkn')}
        zorunlu
        sayisal
        deger={alanlar.tax_number}
        onDeger={(d) => yaz('tax_number', d)}
        otomatik="off"
        {...hataOzellikleri('tax_number')}
      />
      {bireysel ? null : (
        <TextField etiket={m('hf.vd')} deger={alanlar.tax_office} onDeger={(d) => yaz('tax_office', d)} otomatik="off" {...hataOzellikleri('tax_office')} />
      )}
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
        etiket={m('hesap.fatura.ulke')}
        zorunlu
        deger={alanlar.country}
        onDeger={(d) => yaz('country', d)}
        otomatik="country"
        aciklama={m('hesap.fatura.ulke_ipucu')}
        {...ulkeHatasi}
      />
      <CheckboxField secili={alanlar.is_default} onDegis={(s) => yaz('is_default', s)}>
        {m('hesap.fatura.varsayilan')}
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
