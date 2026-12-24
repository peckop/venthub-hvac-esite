import { Button } from '@/components/ds/button'
import { VerdictBox } from '@/components/ds/surface'
import type { Dil } from '@/lib/dil'
import type { HesapSonucu } from '@/lib/hesap/ortak'
import type { HesapTalebi } from '@/lib/hesap/talepler'

import { BosDurum } from './bos-durum'
import { type HesapAnahtari, type HesapMetni, hesapMetni } from './metin'
import { sadeEtiket } from './sekmeler'
import { siparisTarihi } from './siparis-ortak'
import { talepDurumAnahtari, talepNo, talepOzeti, talepTuruAnahtari } from './talep-ortak'

/**
 * Hesabım "Gönderdiğim talepler" gövdesi (ALT-392; prototip Hesap.dc `talepler`, dökümde A3, C3 ve D3; şartname HT-11 ve HT-12). SUNUCU bileşenidir, durumsuzdur.
 *  - Satır (HT-11): üst satır "{tür} · {no}" (16/600), alt satır "{tarih} · {durum} · {özet}" (14/400); boş parça atılır. Prototipte satır bağlantıydı ama hedefi yoktu
 *    ("tıklanınca bir şey olmuyor"): ölü bağlantı konmaz, satır düz metindir.
 *  - Okunamadı ≠ kayıt yok: okuma hatası bölüm içinde sözlük metni ve "tekrar dene" ile görünür; veri varsa liste.
 *  - Boş (HT-12): kart gizlenmez, çizilir; ama metin prototipteki "Henüz talebiniz yok" DEĞİLDİR. Bu liste yalnız hesap açıkken gönderilen taleplere bakar
 *    (`satis_talep.kullanici_id`); kullanıcı kimliğini yazan uç yayında değilken ve geçmiş kayıtlar için liste boş döner. "Talebiniz yok" demek, talep göndermiş
 *    müşteriyi yanıltırdı: metin `hesap.talep.bos` hesaba bağlı talep bulunmadığını söyler ve oturumsuz ya da eski taleplerin burada görünmediğini açıklar (prototipten bilinçli sapma).
 *  - Ham değer ekrana gitmez: tür ve durum yalnız prototipin etiketlerine eşlenir (`talep-ortak.ts`); karşılığı olmayan parça atılır. Müşteri adı, e-posta, telefon,
 *    not ve ürün ayrıntısı bu ekrana HİÇ gelmez (RPC çıktısında yoktur).
 */

export interface TaleplerProps {
  metin: HesapMetni
  dil: Dil
  talepler: HesapSonucu<{ talepler: HesapTalebi[]; toplam: number }>
  /** Teknik destek sayfasının adresi (boş durum eylemi); yoksa null (bağlantı çizilmez). */
  destekHref: string | null
  /** "Tekrar dene" bağlantısının adresi (bu sekmenin kendisi); yoksa bağlantı çizilmez. */
  yenileHref?: string
}

const ROZET: React.CSSProperties = {
  fontVariantNumeric: 'tabular-nums',
  overflowWrap: 'anywhere',
}

/** "tarih · durum · özet" (prototip: boş parça atılır). */
export function talepAltMetni(t: HesapTalebi, m: (anahtar: HesapAnahtari) => string, dil: Dil): string {
  const durum = talepDurumAnahtari(t.durum)
  return [siparisTarihi(t.created_at, dil), durum === null ? '' : m(durum), talepOzeti(t, m)].filter((p) => p !== '').join(' · ')
}

/** "tür · no" (prototip: boş parça atılır). */
export function talepUstMetni(t: HesapTalebi, m: (anahtar: HesapAnahtari) => string): string {
  const tur = talepTuruAnahtari(t.tur)
  return [tur === null ? '' : m(tur), talepNo(t.id) ?? ''].filter((p) => p !== '').join(' · ')
}

export function Talepler({ metin, dil, talepler, destekHref, yenileHref }: TaleplerProps) {
  const m = (anahtar: HesapAnahtari) => hesapMetni(metin, anahtar)

  if (talepler.tur === 'hata') {
    // Okunamadı: "kayıt yok" DEĞİL. Başlığı sayfanın h1'i çizer; burada yalnız ileti ve yeniden deneme.
    return (
      <section aria-label={sadeEtiket(m('hs.taleplerim'))} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-grid)' }}>
        <VerdictBox hal="yetmez" etiket={null}>
          {hesapMetni(metin, talepler.sozlukAnahtari)}
        </VerdictBox>
        {yenileHref === undefined ? null : (
          <div>
            <Button tur="baglanti" href={yenileHref}>
              {m('ck.r-tekrar')}
            </Button>
          </div>
        )}
      </section>
    )
  }

  if (talepler.talepler.length === 0) {
    return <BosDurum baslik={m('hesap.talep.bos')} aciklama={m('hesap.talep.bos_ac')} eylemAdi={m('ds.destek-baslik')} eylemHref={destekHref} />
  }

  return (
    <section aria-label={sadeEtiket(m('hs.taleplerim'))}>
      <ul
        data-talep-liste=""
        style={{
          listStyle: 'none',
          margin: 0,
          padding: 0,
          background: 'hsl(var(--surface-card))',
          border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))',
          borderRadius: 'var(--radius-kart)',
        }}
      >
        {talepler.talepler.map((t, i) => (
          <li
            key={t.id}
            data-talep-satir=""
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 'var(--bosluk-4)',
              minHeight: 'var(--hedef-min)',
              padding: 'var(--bosluk-8) var(--bosluk-16)',
              boxSizing: 'border-box',
              borderBottom: i === talepler.talepler.length - 1 ? 'none' : 'var(--cizgi-ince) solid hsl(var(--border-row))',
            }}
          >
            <span style={{ ...ROZET, fontSize: 'var(--size-body)', fontWeight: 600, color: 'hsl(var(--primary-navy))' }}>{talepUstMetni(t, m)}</span>
            <span style={{ ...ROZET, fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-body))' }}>{talepAltMetni(t, m, dil)}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
