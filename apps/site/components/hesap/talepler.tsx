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
 *  - Boş (HT-12): kart gizlenmez, çizilir; metin prototipteki "Henüz talebiniz yok" (`hs.tal-bos`, OPS kararı). Liste yalnız hesap açıkken gönderilen taleplere
 *    bakar (`satis_talep.kullanici_id`); talep gönderimi kapalı olduğundan bugün doğrudur. Yazan uç yayına girerken metnin yeniden değerlendirilmesi STS-46 şartıdır.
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

  // Prototip (Hesap.dc `talSekme`): kap aralığı 12; boşken kart eylemsizdir, "Destek" düğmesi (cerceveli) her durumda altta ayrı durur; dolu liste kartsız LinkRow
  // satırlarıdır (56 px, 6/0 dolgu, ad 600 text-strong, alt caption, her satırın altında çizgi).
  const destek =
    destekHref === null ? null : (
      <div style={{ display: 'flex' }}>
        <Button tur="cerceveli" href={destekHref}>
          {m('ds.destek-baslik')}
        </Button>
      </div>
    )
  const bos = talepler.talepler.length === 0
  return (
    <section aria-label={sadeEtiket(m('hs.taleplerim'))} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)' }}>
      {bos ? (
        <BosDurum baslik={m('hs.tal-bos')} aciklama={m('hs.tal-bos-ac')} eylemAdi={m('ds.destek-baslik')} eylemHref={null} />
      ) : (
        <ul data-talep-liste="" style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)' }}>
          {talepler.talepler.map((t) => (
            <li
              key={t.id}
              data-talep-satir=""
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 'var(--bosluk-2)',
                minHeight: 'var(--bosluk-56)',
                justifyContent: 'center',
                padding: 'var(--bosluk-6) 0',
                boxSizing: 'border-box',
                borderBottom: 'var(--cizgi-ince) solid hsl(var(--border-row))',
              }}
            >
              <span style={{ ...ROZET, fontSize: 'var(--size-body)', fontWeight: 600, lineHeight: 1.3, color: 'hsl(var(--text-strong))' }}>{talepUstMetni(t, m)}</span>
              <span style={{ ...ROZET, fontSize: 'var(--size-caption)', lineHeight: 1.4, color: 'hsl(var(--text-body))' }}>{talepAltMetni(t, m, dil)}</span>
            </li>
          ))}
        </ul>
      )}
      {destek}
    </section>
  )
}
