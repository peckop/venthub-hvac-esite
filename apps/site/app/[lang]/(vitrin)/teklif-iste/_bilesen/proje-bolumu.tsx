'use client'

import { useState } from 'react'
import { SectionHeading } from '@/components/ds/content/SectionHeading'
import { FieldLabel } from '@/components/ds/form/FieldLabel'
import { FileField } from '@/components/ds/form/FileField'
import { SelectField } from '@/components/ds/form/SelectField'
import { TextField } from '@/components/ds/form/TextField'
import { ApplicationTile } from '@/components/ds/home/ApplicationTile'
import { ExpandCard } from '@/components/ds/surface/ExpandCard'
import type { FormYolu } from '@/lib/teklif/form/form-durumu'
import { ILLER, SEKTORLER } from '@/lib/teklif/form/veri'
import { SecimAlani, type BolumOrtak } from './ortak'

export interface ProjeBolumuGirdisi {
  o: BolumOrtak
  yol: FormYolu | null
  /** Seçili dosyaların adları (dosyalar saklanmaz ve gönderilmez; sunucuda dosya yolu yok). */
  dosyalar: readonly string[]
  dosyaSec: (adlar: string[]) => void
  metin: Record<string, string>
  /** Sektör kimliği → simge adresi (TASARIM simge seti gelene kadar boş). */
  simgeler: Readonly<Record<string, string | null>>
  /** Proje adı ya da notu sınırı aşıldığında katlı bölümler açılır; kullanıcı hatalı alanı görür. */
  acZorla?: boolean
}

/**
 * Proje alanları (sektör, proje durumu, zaman, dosya, ek bilgiler). Listede ürün varken (yol a) katlı ve isteğe bağlı,
 * aksi hâlde doğrudan görünür (prototip 11-23: listesi olan kullanıcı uzun forma düşmesin).
 */
function ProjeAlanlari({ o, yol, dosyalar, dosyaSec, metin, simgeler, acZorla }: ProjeBolumuGirdisi) {
  const { f, ayarla, m, hata } = o
  const [ekAcik, setEkAcik] = useState(false)
  const b = yol === 'b'
  const istege = m('ds.teklif-istege-bagli')
  const sektorEk = (b ? '' : `${istege} · `) + m('tf.coklu')
  const sektorHata = hata?.has('sektor') === true
  const cevir = (id: string) => ayarla('sektor', f.sektor.includes(id) ? f.sektor.filter((x) => x !== id) : [...f.sektor, id])

  return (
    <>
      <div data-form-alan="sektor" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)' }}>
        <FieldLabel zorunlu={b} ek={sektorEk}>
          {m('ds.teklif-hangi-yapi-ya-da-sektor-icin')}
        </FieldLabel>
        <div role="group" aria-label={m('ds.teklif-hangi-yapi-ya-da-sektor-icin')} data-hata={sektorHata ? '1' : '0'} style={{ display: 'grid', gridTemplateColumns: 'var(--izgara-sektor)', gap: 'var(--bosluk-8)', borderRadius: 'var(--radius-dugme)' }}>
          {SEKTORLER.map((s) => (
            <ApplicationTile key={s.id} ad={m(s.sozlukAnahtari as Parameters<typeof m>[0])} ikon={simgeler[s.id] ?? s.simge} secili={f.sektor.includes(s.id)} onClick={() => cevir(s.id)} mobil />
          ))}
        </div>
      </div>
      <div data-form-alan="prj">
        <SecimAlani
          baslik={m('ds.teklif-projeniz-var-mi')}
          ek={b ? undefined : istege}
          zorunlu={b}
          hata={hata?.has('prj') === true}
          secenekler={[
            ['var', m('ds.teklif-evet-proje-var')],
            ['degisiklik', m('ds.teklif-mevcut-binada-degisiklik')],
            ['yok', m('ds.teklif-henuz-proje-yok')],
          ] as const}
          deger={f.prj}
          onDeger={(v) => ayarla('prj', v)}
        />
      </div>
      <SecimAlani
        baslik={m('tf.zaman')}
        ek={istege}
        secenekler={[
          ['hemen', m('tf.zaman-hemen')],
          ['1ay', m('tf.zaman-1ay')],
          ['3ay', m('tf.zaman-3ay')],
          ['belirsiz', m('tf.zaman-belirsiz')],
        ] as const}
        deger={f.zaman}
        onDeger={(v) => ayarla('zaman', v)}
      />
      <FileField dugme={m('ds.teklif-dosya-ekle')} aciklama={m('ds.teklif-dosya-not')} dosyalar={[...dosyalar]} onSec={(l) => dosyaSec(l.map((d) => d.name))} />
      <ExpandCard tur="cizgi" baslik={m('ds.teklif-ek-bilgiler')} alt={istege} acik={ekAcik || acZorla === true} onAcik={setEkAcik}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--form-aralik)', padding: 'var(--bosluk-8) 0 var(--form-aralik)' }}>
          <TextField etiket={m('tf.proje-ad')} yerTutucu={m('tf.proje-ad-ph')} deger={f.projeAd} onDeger={(v) => ayarla('projeAd', v)} metin={metin} />
          {/* TK-23: montaj sorusu prototipteki yerinde; kiracı ayarı henüz yok, bu yüzden her zaman çizilir (STS-45). */}
          <SecimAlani
            baslik={m('ds.teklif-montaj-soru')}
            secenekler={[['evet', m('ds.teklif-evet')], ['hayir', m('ds.teklif-hayir')]] as const}
            deger={f.montaj}
            onDeger={(v) => ayarla('montaj', v)}
          />
          <TextField etiket={m('tx.e_projeNotuN')} cokSatir yerTutucu={m('tx.e_formPh')} deger={f.not} onDeger={(v) => ayarla('not', v)} metin={metin} />
        </div>
      </ExpandCard>
    </>
  )
}

/** Kart 02 · Proje (şartname TK-16..23). */
export function ProjeBolumu(g: ProjeBolumuGirdisi) {
  const { o, yol, metin } = g
  const { f, ayarla, m, hata } = o
  const [ac, setAc] = useState(false)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--form-aralik)' }}>
      <SectionHeading seviye={3} etiket="02" baslik={m('tf.b2')} alt={m('tf.b2-alt')} />
      <div data-form-alan="sehir" style={{ maxWidth: 'var(--teklif-yan-max)' }}>
        <SelectField
          baslik={m('ds.teklif-sehir')}
          zorunlu
          hata={hata?.has('sehir') === true}
          secenekler={ILLER.map((il) => ({ deger: il, ad: il }))}
          secili={f.sehir}
          onSec={(v) => ayarla('sehir', v)}
          yerTutucu={m('ds.teklif-secin')}
        />
      </div>
      {yol === 'a' ? (
        <ExpandCard tur="cizgi" baslik={m('ds.teklif-prj-kat')} alt={m('ds.teklif-istege-bagli')} acik={ac || g.acZorla === true} onAcik={setAc}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--form-aralik)', paddingTop: 'var(--bosluk-12)' }}>
            <ProjeAlanlari {...g} metin={metin} />
          </div>
        </ExpandCard>
      ) : (
        <ProjeAlanlari {...g} metin={metin} />
      )}
    </div>
  )
}
