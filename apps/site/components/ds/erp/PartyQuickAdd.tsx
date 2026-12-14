'use client'

import React from 'react'
import { Panel } from '../surface/Panel'
import { TextField, type TextFieldProps } from '../form/TextField'
import { SelectField } from '../form/SelectField'
import { Segmented } from '../form/Segmented'
import { SimilarRecords } from './SimilarRecords'
import { sozluk, type Metin } from './metin'
import { useOdakTuzagi } from './odakTuzagi'

/* PartyQuickAdd — hızlı cari (ERP 1. adım · 11-04): cariler listesinde "Cari ekle" ve teklif açarken aynı parça.
 * En az alan: tür, unvan (zorunlu), vergi no, yetkili, telefon, e-posta, il. Yazarken benzer kayıt uyarısı (vergi no · e-posta · telefon · unvan); "Bunu kullan" var olanı seçer.
 * Ürüne özgü bir şey bilmez: değer, benzerler ve kayıt çağırandan.
 * @fark SiteQuickAdd: ikisi de hızlı ekleme paneli ama başka kayıt. Ortak "benzer kayıt" kutusu SimilarRecords. */
export interface PartyQuickAddValue { tur?: 'tuzel' | 'sahis'; /** 12. tur: müşteri (varsayılan) ya da tedarikçi */ roller?: Array<'musteri' | 'tedarikci'>; unvan?: string; vergiNo?: string; vergiDairesi?: string; adres?: string; il?: string; yetkili?: string; tel?: string; eposta?: string }
export interface PartyQuickAddProps {
  /** 11-30: belgeden açıldı — başlık Yeni müşteri / Yeni tedarikçi (deger.roller), ana düğme 'Kaydet ve seç'. */
  sec?: boolean
  acik?: boolean
  deger?: PartyQuickAddValue
  /** Değişen alan(lar). */
  onDeger?: (patch: Partial<PartyQuickAddValue>) => void
  /** Benzer kayıtlar (neden: vergi · eposta · tel · unvan). */
  benzer?: Array<{ id: string; ad: string; kod: string; neden: 'vergi' | 'eposta' | 'tel' | 'unvan' }>
  /** "Bunu kullan": var olan cari seçilir. */
  onBenzer?: (id: string) => void
  onKaydet?: () => void
  /** "Kaydet ve kartı aç" (verilmezse düğme yok). */
  onKaydetAc?: () => void
  /** "Tam formu aç" bağlantısı (verilmezse yok). */
  onTamForm?: () => void
  onKapat?: () => void
  /** Kaydet basıldı, unvan boş: alan kiremit çerçeve + altında "Unvan yazın"; odak Unvan'a. */
  hata?: boolean
  metin?: Metin
  mobil?: boolean
  /** d-56: kalıp çekmecesi (uploads/14-yeni-musteri-1.html); telefonda yok sayılır. Stil tokens/kalip.css (tüketici içe alır). */
  kalip?: boolean
  /** İl listesi; verilmezse arşivdeki gibi window.VHKatalog.liste.iller() efektte okunur. */
  iller?: string[]
  /** Vergi no denetimi (false → uyarı, kaydı durdurmaz). Arşiv window.VHCari'yi çizimde okuyordu. */
  vergiGecerli?: (vergiNo: string | undefined) => boolean | undefined
}

type Alan = 'unvan' | 'vergiNo' | 'vergiDairesi' | 'adres' | 'yetkili' | 'tel' | 'eposta'
interface GirdiSecenek { zorunlu?: boolean; hata?: string; tip?: string; sayisal?: boolean; otomatik?: string; yerTutucu?: string }
type IlPencere = Window & { VHKatalog?: { liste?: { iller?: () => Promise<string[] | null | undefined> } } }

export function PartyQuickAdd({ sec = false, acik = false, deger = {}, onDeger, benzer = [], onBenzer, onKaydet, onKaydetAc, onTamForm, onKapat, hata = false, metin, mobil = false, kalip = false, iller, vergiGecerli }: PartyQuickAddProps) {
  const M = sozluk(metin)
  const d = (k: keyof PartyQuickAddValue) => (v: string) => onDeger?.({ [k]: v })
  const [okunan, setOkunan] = React.useState<string[]>([])
  const ilL = iller ?? okunan
  const oku = acik && !iller && !okunan.length
  React.useEffect(() => {
    if (!oku) return undefined
    let iptal = false
    const KI = (window as IlPencere).VHKatalog?.liste?.iller
    if (KI) KI().then((x) => { if (!iptal) setOkunan(x || []) }).catch(() => {})
    return () => { iptal = true }
  }, [oku])
  /* 11-26 TASARIM F4/F5: açılınca ve boş Unvan'la Kaydet'te odak Unvan'da; Enter (tek satırlı alanda) = Kaydet. */
  React.useEffect(() => {
    if (!acik || !hata) return undefined
    const t = setTimeout(() => document.getElementById('pqa-unvan')?.focus(), 0)
    return () => clearTimeout(t)
  }, [acik, hata])
  const enter = (e: React.KeyboardEvent) => {
    const t = e.target
    if (e.key === 'Enter' && !e.shiftKey && t instanceof HTMLInputElement && t.type !== 'checkbox' && !t.getAttribute('aria-autocomplete') && onKaydet) { e.preventDefault(); onKaydet() }
  }
  const alan = (k: Alan, etiket: string, o: Partial<TextFieldProps>) => <TextField id={'pqa-' + k} etiket={etiket} deger={deger[k] || ''} onDeger={d(k)} metin={metin} {...o} />
  const kalipAcik = acik && kalip && !mobil
  const cekmece = React.useRef<HTMLDivElement>(null)
  useOdakTuzagi(cekmece, kalipAcik, onKapat, { ilk: '#pqa-unvan' })
  const rol = deger.roller?.[0] || 'musteri', sahis = deger.tur === 'sahis'
  const vergiHatali = vergiGecerli?.(deger.vergiNo) === false
  const baslikK = deger.roller?.[0] === 'tedarikci' ? 'ca.hizli-baslik-tedarikci' : sec || deger.roller?.[0] === 'musteri' ? 'ca.hizli-baslik-musteri' : 'ca.hizli-baslik'
  const roller = ['musteri', 'tedarikci'] as const

  /* d-56 kalıp çekmecesi: alanlar aynı; kalıpta olup veride olmayan (VKN sorgu, kısa ad, e-fatura, sektör, ilçe, görev, WhatsApp, ticari bölüm) çizilmez. Telefonda eski panel. */
  if (kalip && !mobil) {
    if (!acik) return null
    const unvanH = hata && !String(deger.unvan || '').trim()
    const girdi = (k: Alan, etiket: string, o: GirdiSecenek = {}) => <div className="pt-alan"><label className="pt-etiket" htmlFor={'pqa-' + k}>{etiket}{o.zorunlu ? <span className="pt-zorunlu"> *</span> : null}</label><input id={'pqa-' + k} className={'pt-girdi' + (o.hata ? ' hatali' : '')} type={o.tip || 'text'} inputMode={o.sayisal ? 'numeric' : undefined} autoComplete={o.otomatik} placeholder={o.yerTutucu} aria-required={o.zorunlu || undefined} aria-invalid={o.hata ? true : undefined} value={deger[k] || ''} onChange={(e) => d(k)(e.target.value)} />{o.hata ? <span className="pt-alan-hata">{o.hata}</span> : null}</div>
    const secim = (etiket: string, val: string, L: Array<{ id: string; ad: string }>, on: (v: string) => void, id: string) => <div className="pt-alan"><label className="pt-etiket" htmlFor={id}>{etiket}</label><select id={id} className="pt-secim" value={val} onChange={(e) => on(e.target.value)}>{L.map((x) => <option key={x.id} value={x.id}>{x.ad}</option>)}</select></div>
    const ilS = deger.il && !ilL.includes(deger.il) ? [...ilL, deger.il] : ilL
    return (
      <div className="vh-kalip pt-cekmece-ortu" data-kalip="" onMouseDown={(e) => { if (e.target === e.currentTarget) onKapat?.() }}>
        <div ref={cekmece} tabIndex={-1} className="pt-cekmece-panel" data-parca="YeniMusteriCekmecesi" role="dialog" aria-modal="true" aria-labelledby="pqa-baslik">
          <div className="pt-cekmece-ust"><h1 id="pqa-baslik" className="pt-cekmece-baslik">{M(baslikK)}</h1><button data-vh-kapat="" type="button" className="pt-kapat-btn" aria-label={M('pn.kapat', null, '×')} onClick={onKapat}>×</button></div>
          <div className="pt-cekmece-govde" data-pqa="" onKeyDown={enter}>
            {benzer.map((b) => <div key={b.id} className="pt-benzer-uyari" data-parca="BenzerKayitUyarisi"><span>{M('ca.benzer-baslik')}: {b.ad} · {M('ca.benzer-' + b.neden)}</span><span>{b.kod}</span><button data-ds-ozel="ozel" type="button" className="pt-doldur-btn" onClick={() => onBenzer?.(b.id)}>{M('ca.benzer-kullan', null, '✓')}</button></div>)}
            <div className="pt-form-bolum-kutu" data-parca="FirmaBolumu"><div className="pt-bolum-baslik">{M('ca.bolum-firma')}</div>
              <div className="pt-ikili-satir">{secim(M('ca.tur'), deger.tur || 'tuzel', [{ id: 'tuzel', ad: M('ca.tur-tuzel') }, { id: 'sahis', ad: M('ca.tur-sahis') }], (v) => d('tur')(v), 'pqa-tur')}{secim(M('ca.rol'), rol, roller.map((r) => ({ id: r, ad: M('ca.rol-' + r) })), (v) => onDeger?.({ roller: [v === 'tedarikci' ? 'tedarikci' : 'musteri'] }), 'pqa-rol')}</div>
              {girdi('unvan', M(sahis ? 'ca.ad-soyad' : 'ca.unvan'), { zorunlu: true, hata: unvanH ? M('ca.unvan-hata') : '', otomatik: 'organization' })}
              <div className="pt-ikili-satir">{girdi('vergiNo', M(sahis ? 'ca.tckn' : 'ca.vergi-no'), { sayisal: true, yerTutucu: M(sahis ? 'ca.y-tckn' : 'ca.y-vergi'), hata: vergiHatali ? M('ca.vergi-gecersiz') : '' })}{girdi('vergiDairesi', M('ca.vergi-dairesi'))}</div>
            </div>
            <div className="pt-form-bolum-kutu" data-parca="AdresBolumu"><div className="pt-bolum-baslik">{M('ca.bolum-adres')}</div>
              {secim(M('ca.il'), deger.il || '', [{ id: '', ad: '' }, ...ilS.map((x) => ({ id: x, ad: x }))], (v) => d('il')(v), 'pqa-il')}
              {girdi('adres', M('ca.adres'), { otomatik: 'street-address' })}
            </div>
            <div className="pt-form-bolum-kutu" data-parca="YetkiliBolumu"><div className="pt-bolum-baslik">{M('ca.bolum-yetkili')}</div>
              {girdi('yetkili', M('ca.yetkili'), { otomatik: 'name' })}
              <div className="pt-ikili-satir">{girdi('tel', M('ca.tel'), { tip: 'tel', otomatik: 'tel', yerTutucu: M('ca.y-tel') })}{girdi('eposta', M('ca.eposta'), { tip: 'email', otomatik: 'email', yerTutucu: M('ca.y-eposta') })}</div>
            </div>
            {onTamForm ? <button data-ds-ozel="ozel" type="button" className="pt-doldur-btn" style={{ alignSelf: 'flex-start' }} onClick={onTamForm}>{M('ca.tam-form', null, '↗')} →</button> : null}
          </div>
          <footer className="pt-cekmece-alt" data-parca="CekmeceAltBar"><button data-ds-ozel="ozel" type="button" className="pt-vazgec-btn" onClick={onKapat}>{M('pn.vazgec', null, '×')}</button>{onKaydetAc ? <button data-ds-ozel="ozel" type="button" className="pt-kaydet-btn" onClick={onKaydetAc}>{M('ca.hizli-kaydet-ac', null, '↗')}</button> : null}<button data-ds-ozel="ozel" type="button" className="pt-kaydet-sec-btn" onClick={onKaydet}>{M(sec ? 'ca.hizli-kaydet-sec' : 'ca.hizli-kaydet', null, '✓')}</button></footer>
        </div>
      </div>
    )
  }
  const iki: React.CSSProperties = { display: 'grid', gridTemplateColumns: mobil ? 'minmax(0,1fr)' : 'repeat(2, minmax(0,1fr))', gap: 'var(--form-aralik) var(--bosluk-16)' }
  return (
    <Panel acik={acik} odak="pqa-unvan" mobil={mobil} genislik={520} onKapat={onKapat} baslik={M(baslikK)} metin={metin}
      eylemler={{ ana: { ad: M(sec ? 'ca.hizli-kaydet-sec' : 'ca.hizli-kaydet', null, '✓'), onClick: onKaydet }, ikincil: onKaydetAc ? { ad: M('ca.hizli-kaydet-ac', null, '↗'), onClick: onKaydetAc } : undefined }}>
      <div onKeyDown={enter} data-pqa="" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--form-aralik)', minWidth: 0 }}>
        <Segmented tur="kip" baslik={M('ca.tur')} secili={deger.tur || 'tuzel'} onSec={(v) => { if (v) d('tur')(v) }} secenekler={[{ id: 'tuzel', ad: M('ca.tur-tuzel') }, { id: 'sahis', ad: M('ca.tur-sahis') }]} />
        <Segmented tur="kip" baslik={M('ca.rol')} secili={rol} onSec={(v) => { if (v) onDeger?.({ roller: [v === 'tedarikci' ? 'tedarikci' : 'musteri'] }) }} secenekler={roller.map((r) => ({ id: r, ad: M('ca.rol-' + r) }))} />
        {alan('unvan', M(sahis ? 'ca.ad-soyad' : 'ca.unvan'), { zorunlu: true, hata: hata && !String(deger.unvan || '').trim() ? M('ca.unvan-hata') : false, otomatik: 'organization' })}
        <SimilarRecords baslik={M('ca.benzer-baslik')} kayitlar={benzer.map((b) => ({ id: b.id, ad: b.ad, alt: b.kod + ' · ' + M('ca.benzer-' + b.neden) }))} eylem={M('ca.benzer-kullan')} onSec={onBenzer} />
        <div style={iki}>{alan('vergiNo', M(sahis ? 'ca.tckn' : 'ca.vergi-no'), { sayisal: true, yerTutucu: M(sahis ? 'ca.y-tckn' : 'ca.y-vergi'), aciklama: vergiHatali ? M('ca.vergi-gecersiz') : undefined })}{alan('vergiDairesi', M('ca.vergi-dairesi'), { ek: M('pu.istege') })}</div>
        {alan('adres', M('ca.adres'), { ek: M('pu.istege'), otomatik: 'street-address' })}
        <div style={iki}><SelectField baslik={M('ca.il')} secenekler={(deger.il && !ilL.includes(deger.il) ? [...ilL, deger.il] : ilL).map((x) => ({ deger: x, ad: x }))} secili={deger.il || null} onSec={d('il')} yerTutucu={M('ca.il')} />{alan('yetkili', M('ca.yetkili'), { otomatik: 'name' })}</div>
        <div style={iki}>{alan('tel', M('ca.tel'), { tip: 'tel', otomatik: 'tel', yerTutucu: M('ca.y-tel') })}{alan('eposta', M('ca.eposta'), { tip: 'email', otomatik: 'email', yerTutucu: M('ca.y-eposta') })}</div>
        <p style={{ margin: 0, fontSize: 'var(--size-caption)', lineHeight: 1.5, color: 'hsl(var(--text-body))' }}>{M('ca.hizli-not')}</p>
        {onTamForm ? <button data-ds-ozel="baglanti" type="button" onClick={onTamForm} style={{ alignSelf: 'flex-start', minHeight: 'var(--hedef-min)', padding: 0, border: 0, background: 'none', fontFamily: 'inherit', fontSize: 'var(--size-body-small)', fontWeight: 600, color: 'hsl(var(--primary-navy))', textDecoration: 'underline', textUnderlineOffset: '3px', cursor: 'pointer' }}>{M('ca.tam-form', null, '↗')} →</button> : null}
      </div>
    </Panel>
  )
}
