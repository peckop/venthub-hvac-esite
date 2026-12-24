'use client'

import { SectionHeading } from '@/components/ds/content/SectionHeading'
import { TextField } from '@/components/ds/form/TextField'
import { telefonOk, type DonusKanali, type Rol } from '@/lib/teklif/form/form-durumu'
import { KANAL_ANAHTARLARI, ROL_ANAHTARLARI } from '@/lib/teklif/form/veri'
import { ChipSatiri, doldur, type BolumOrtak } from './ortak'

const ROLLER: readonly Rol[] = ['yapi-sahibi-son-kullanici', 'mekanik-muteahhit', 'proje-danismanlik-firmasi', 'bayi-satici', 'tesis-bina-yonetimi', 'diger']
const KANALLAR: readonly DonusKanali[] = ['eposta', 'telefon', 'whatsapp']

/** Kart 03 · İletişim (şartname TK-24..27). Telefon isteğe bağlıdır; girilmişse biçimi denetlenir ve açıklama metni değişir. */
export function IletisimBolumu({ o, metin }: { o: BolumOrtak; metin: Record<string, string> }) {
  const { f, ayarla, m, hata } = o
  const istege = m('ds.teklif-istege-bagli')
  const epostaYanlis = hata !== null && f.eposta.trim() !== '' && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(f.eposta.trim())
  // TK-44 (STS-85): boş zorunlu alanın altında "{alan} alanını doldurun." satırı (prototip); dolu ama hatalı e-posta zaten açıklama satırında.
  const bosMesaj = (alan: string): string => doldur(m('ds.form-alan-bos'), { alan })
  const adHata = hata?.has('ad') === true ? bosMesaj(m('tx.e_adSoyadN')) : false
  const epostaHata = hata?.has('eposta') === true && f.eposta.trim() === '' ? bosMesaj(m('tx.e_epostaKN')) : hata?.has('eposta') === true
  const telYanlis = f.tel.trim() !== '' && !telefonOk(f.tel)
  // Dönüş kanalı telefon ya da WhatsApp ise telefon zorunludur (uç `telefon_gerekli`); aksi hâlde isteğe bağlı.
  const telZorunlu = f.kanal.includes('telefon') || f.kanal.includes('whatsapp')
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--form-aralik)' }}>
      <SectionHeading seviye={3} etiket="03" baslik={m('tf.b3')} alt={m('tf.b3-alt')} />
      <div style={{ display: 'grid', gridTemplateColumns: 'var(--izgara-form)', gap: 'var(--form-aralik) var(--bosluk-16)' }}>
        <div data-form-alan="ad">
          <TextField etiket={m('tx.e_adSoyadN')} zorunlu otomatik="name" hata={adHata} deger={f.ad} onDeger={(v) => ayarla('ad', v)} metin={metin} />
        </div>
        <TextField etiket={m('ds.teklif-firma')} otomatik="organization" deger={f.firma} onDeger={(v) => ayarla('firma', v)} metin={metin} />
        <div data-form-alan="eposta">
          <TextField
            etiket={m('tx.e_epostaKN')}
            zorunlu
            tip="email"
            otomatik="email"
            yerTutucu={m('tx.e_epostaPhN')}
            aciklama={epostaYanlis ? m('ds.teklif-eposta-hata') : m('ds.teklif-eposta-not')}
            hata={epostaHata}
            deger={f.eposta}
            onDeger={(v) => ayarla('eposta', v)}
            metin={metin}
          />
        </div>
        <div data-form-alan="tel">
          <TextField
            etiket={telZorunlu ? m('tx.e_telefonN') : `${m('tx.e_telefonN')} (${istege})`}
            zorunlu={telZorunlu}
            tip="tel"
            otomatik="tel"
            yerTutucu={m('ds.teklif-telefon-ph')}
            aciklama={telYanlis ? m('ds.teklif-telefon-hata') : m('ds.teklif-telefon-not2')}
            hata={hata?.has('tel') === true}
            deger={f.tel}
            onDeger={(v) => ayarla('tel', v)}
            metin={metin}
          />
        </div>
      </div>
      <ChipSatiri
        alan="rol"
        etiket={m('ds.teklif-talebi-kim-olarak-gonderiyorsunuz')}
        ek={istege}
        rol="radiogroup"
        secenekler={ROLLER.map((r) => [r, m(ROL_ANAHTARLARI[r] as Parameters<typeof m>[0])] as const)}
        secili={f.rol === null ? [] : [f.rol]}
        onSec={(r) => ayarla('rol', f.rol === r ? null : r)}
      />
      <ChipSatiri
        etiket={m('tf.kanal')}
        ek={`${istege} · ${m('tf.coklu')}`}
        rol="group"
        secenekler={KANALLAR.map((k) => [k, m(KANAL_ANAHTARLARI[k])] as const)}
        secili={f.kanal}
        onSec={(k) => ayarla('kanal', f.kanal.includes(k) ? f.kanal.filter((x) => x !== k) : [...f.kanal, k])}
      />
    </div>
  )
}
