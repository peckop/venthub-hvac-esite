'use client'

import React from 'react'
import { Panel } from '../surface/Panel'
import { TextField, type TextFieldProps } from '../form/TextField'
import { SelectField } from '../form/SelectField'
import { SimilarRecords } from './SimilarRecords'
import { sozluk, type Metin } from './metin'

/* SiteQuickAdd — yer (tesis) hızlı ekleme ve düzenleme (ERP · Projeler · 11-05). PartyQuickAdd kalıbı: Panel + alanlar + benzer uyarısı.
 * Yerler listesi ve proje kartı aynı parçayı açar. Değer, seçenekler ve kayıt çağırandan (VHYer).
 * @fark PartyQuickAdd: başka kayıt türü (yer). Ortak "benzer kayıt" kutusu SimilarRecords. */
export interface SiteQuickAddValue { id?: string | null; ad?: string; tur?: string; ust?: string; il?: string; ilce?: string; adres?: string; not?: string }
export interface SiteQuickAddProps {
  acik?: boolean
  deger?: SiteQuickAddValue
  onDeger?: (patch: Partial<SiteQuickAddValue>) => void
  /** Tür seçenekleri (VHYer.TUR, adı sözlükten). */
  turler?: Array<{ deger: string; ad: string }>
  /** Üst yer seçenekleri (kendisi ve içindekiler hariç). */
  ustler?: Array<{ deger: string; ad: string }>
  /** Aynı adlı yerler (yalnız yeni kayıtta). */
  benzer?: Array<{ id: string; ad: string; kod: string }>
  onBenzer?: (id: string) => void
  onKaydet?: () => void
  onKapat?: () => void
  /** Kaydet basıldı, ad boş. */
  hata?: boolean
  metin?: Metin
  mobil?: boolean
}

type Alan = 'ad' | 'il' | 'ilce' | 'adres' | 'not'

export function SiteQuickAdd({ acik = false, deger = {}, onDeger, turler = [], ustler = [], benzer = [], onBenzer, onKaydet, onKapat, hata = false, metin, mobil = false }: SiteQuickAddProps) {
  const M = sozluk(metin)
  const d = (k: keyof SiteQuickAddValue) => (v: string) => onDeger?.({ [k]: v })
  const alan = (k: Alan, etiket: string, o: Partial<TextFieldProps>) => <TextField id={'sqa-' + k} etiket={etiket} deger={deger[k] || ''} onDeger={d(k)} metin={metin} {...o} />
  const iki: React.CSSProperties = { display: 'grid', gridTemplateColumns: mobil ? 'minmax(0,1fr)' : 'repeat(2, minmax(0,1fr))', gap: 'var(--form-aralik) var(--bosluk-16)', alignItems: 'end' }
  const bos = (v: string) => (v === '*' ? '' : v)
  return (
    <Panel acik={acik} mobil={mobil} genislik={520} onKapat={onKapat} baslik={M(deger.id ? 'yr.duzenle' : 'yr.yeni')} metin={metin}
      eylemler={{ ana: { ad: M('yr.kaydet', null, '✓'), onClick: onKaydet }, ikincil: { ad: M('yr.vazgec', null, '×'), onClick: onKapat } }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--form-aralik)' }}>
        {alan('ad', M('yr.ad'), { zorunlu: true, hata: hata && !String(deger.ad || '').trim(), yerTutucu: M('yr.ad-ipucu') })}
        <SimilarRecords baslik={M('yr.benzer-baslik')} kayitlar={benzer.map((b) => ({ id: b.id, ad: b.ad, alt: b.kod }))} eylem={M('ca.benzer-kullan')} onSec={onBenzer} />
        <div style={iki}>
          <SelectField baslik={M('yr.tur')} secenekler={[{ deger: '*', ad: M('ca.secilmedi') }, ...turler]} secili={deger.tur || '*'} onSec={(v) => d('tur')(bos(v))} />
          <SelectField baslik={M('yr.ust')} secenekler={[{ deger: '*', ad: M('yr.ust-yok') }, ...ustler]} secili={deger.ust || '*'} onSec={(v) => d('ust')(bos(v))} />
        </div>
        <div style={iki}>{alan('il', M('yr.il'), {})}{alan('ilce', M('yr.ilce'), {})}</div>
        {alan('adres', M('yr.adres'), { cokSatir: true, otomatik: 'street-address' })}
        {alan('not', M('yr.not'), { cokSatir: true })}
      </div>
    </Panel>
  )
}
