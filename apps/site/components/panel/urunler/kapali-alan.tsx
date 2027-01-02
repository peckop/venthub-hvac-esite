'use client'

import { type CSSProperties, type ReactNode, useState } from 'react'

import { SelectField } from '@/components/ds/form/SelectField'
import { TextField } from '@/components/ds/form/TextField'

import type { UrunKartiMetni } from './kart-metin'
import type { OlcumAlanDegeri } from './olcum-ek'

/**
 * Yazma yolu olmayan alan (D-4, D-7): şablondaki girdi görünümünde, ama KAPALI çizilir (etiket yanda, yazılamaz, odaklanmaz). Şablondaki gibi alan BOŞ ve altı çizilidir: "Henüz açık değil" alanın İÇİNE
 * yazılmaz (OPS kararı 26 Aralık, URN-404); yalnız alana BASILINCA alanın altında görünür. Ekran okuyucu için not her zaman vardır (görünmez metin). Seçici ve sayı alanları da bu görünümdedir: kolon ya da
 * kayıt yolu gelince bu satır gerçek alanla değişir. `deger` doluysa (okunan ama bu ekranda yazılmayan değer, ör. liste fiyatı) kapalı kutuda gösterilir; `ek` (yalnız ölçüm rotası) prototip değeri ya da ipucudur. `yerTutucu`: veri olmayan boş alandaki örnek biçim ipucu (GTİP, menşei, barkod; şablonda da vardır); değer değildir, ölçüm verisi gerekmez.
 */

const GIZLI: CSSProperties = { position: 'absolute', width: 1, height: 1, margin: 0, padding: 0, overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap', border: 0 }

export function KapaliAlan({ ad, metin, deger = '', birim, ek, etiketEk, yardim, aciklama, sayisal, yerTutucu, secici }: { ad: string; metin: UrunKartiMetni; deger?: string; birim?: string; ek?: OlcumAlanDegeri; etiketEk?: string; yardim?: string; aciklama?: string; sayisal?: boolean; yerTutucu?: string; secici?: boolean }) {
  const HAD = metin['pu.henuz-acik-degil'] ?? ''
  const [basildi, setBasildi] = useState(false)
  const gorunen = ek?.deger ?? deger
  return (
    <div data-henuz-acik="" data-alan-kapali="" data-olcum-ek={ek === undefined ? undefined : ''} style={{ position: 'relative', minWidth: 0 }}>
      {secici ? (
        /* Şablonda bu alan SelectField'dir (Ürün tipi, Faturalama, Birim): pasif seçici, ok simgesi dahil (#4044). Değer varsa tek seçenek olarak gösterilir. */
        <SelectField baslik={ad} etiket={ad} yardim={yardim} secenekler={gorunen === '' ? [] : [{ deger: gorunen, ad: gorunen }]} secili={gorunen === '' ? null : gorunen} yerTutucu={gorunen === '' ? HAD : undefined} disabled />
      ) : (
        <TextField etiket={ad} ek={etiketEk} yardim={yardim} aciklama={aciklama} sayisal={sayisal} deger={gorunen} yerTutucu={ek?.yerTutucu ?? yerTutucu} disabled birim={birim} />
      )}
      {/* Kapalı girdi fare olayı almaz: üstüne görünmez bir örtü konur; basınca not açılır. */}
      <span aria-hidden="true" data-henuz-bas="" onClick={() => setBasildi(true)} style={{ position: 'absolute', inset: 0, cursor: 'not-allowed' }} />
      <span data-henuz-not="" role={basildi ? 'status' : undefined} style={basildi ? { display: 'block', fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' } : GIZLI}>
        {HAD}
      </span>
    </div>
  )
}

/**
 * Yazma yolu olmayan SEÇİCİ ya da onay kutusu (Stok Var/Yok/Adet, Birim, Para birimi, KDV, Seri takipli, Satışa kapalı): çocuk şablondaki görünümünde çizilir, ama kapalı bir
 * `fieldset` içindedir (içindeki düğme ve kutular yazılamaz, odaklanmaz) ve HİÇBİR değer seçili gelmez (değer uydurulmaz). Üstüne konan örtüye BASILINCA "Henüz açık değil" görünür; ekran okuyucu
 * için not her zaman vardır (`KapaliAlan` ile aynı).
 */
export function KapaliKume({ metin, children }: { metin: UrunKartiMetni; children: ReactNode }) {
  const HAD = metin['pu.henuz-acik-degil'] ?? ''
  const [basildi, setBasildi] = useState(false)
  return (
    <div data-henuz-acik="" data-kume-kapali="" style={{ position: 'relative', minWidth: 0 }}>
      <fieldset disabled style={{ margin: 0, padding: 0, border: 0, minWidth: 0 }}>
        {children}
      </fieldset>
      <span aria-hidden="true" data-henuz-bas="" onClick={() => setBasildi(true)} style={{ position: 'absolute', inset: 0, cursor: 'not-allowed' }} />
      <span data-henuz-not="" role={basildi ? 'status' : undefined} style={basildi ? { display: 'block', fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' } : GIZLI}>
        {HAD}
      </span>
    </div>
  )
}
