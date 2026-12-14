'use client'

import { Button } from '@/components/ds/button'
import { VerdictBox } from '@/components/ds/surface'
import type { FormSonucu } from '@/lib/hesap/form-islemleri'
import { hata } from '@/lib/hesap/ortak'
import { hesapMetni, type HesapAnahtari, type HesapMetni } from './metin'

/**
 * Hesabım bölümlerinin ortak parçaları (STS-27): eylem çağrısının güvenli sarmalayıcısı, sonucun ekran durumuna çevrilmesi ve
 * durum kutusu. İstemci dosyasıdır: tam sözlüğü ya da sunucu modüllerini içe almaz (INV-YENI-SITE-SOZLUK-3); metin `metin`
 * prop'undan gelir.
 */

/** Ekranda gösterilen durum: bilgi (başarı) ya da hata; `anahtar` sözlük anahtarıdır, metin ekranda çözülür. */
export interface Durum {
  tur: 'bilgi' | 'hata'
  anahtar: string
  /** Oturum düştüyse (oturum_yok) mesajın yanına giriş bağlantısı konur. */
  girisGerek?: boolean
}

/** Alan hataları: alan adı → sözlük anahtarı (hatasız alan yok). İstemci doğrulaması ve sunucunun `alan_hatasi` sonucu aynı biçimi verir. */
export type Hatalar = Readonly<Record<string, string | undefined>>

/**
 * Alanın hata yazısı (sözlükten çözülmüş) ya da alan hatasızsa `undefined`. DS `TextField.hata`ya doğrudan verilir: DS yazıyı
 * girişin altına çizer, `aria-invalid` ve `aria-describedby` bağlarını kendisi kurar (formda elle bağ kurulmaz).
 */
export function hataMetni(metin: HesapMetni, hatalar: Hatalar, alan: string): string | undefined {
  const anahtar = hatalar[alan]
  return anahtar === undefined ? undefined : hesapMetni(metin, anahtar)
}

/**
 * Sunucu eylemini çağırır; eylem REDDEDİLİRSE (ağ koptu, sunucu hatası, ortam eksik) sonuç ağ hatasıdır. Ham hata (mesaj,
 * istisna) ekrana ve konsola ASLA gitmez: kullanıcı yalnız sözlük metnini görür (kural 7, KVKK).
 */
export async function eylemiCalistir(calistir: () => Promise<FormSonucu>): Promise<FormSonucu> {
  try {
    return await calistir()
  } catch {
    return hata('ag_hatasi')
  }
}

/** Başarısız sonucun ekran durumu. Form dışı eylemde (silme, varsayılan atama) alan hatası beklenmez; gelirse girdi hatası sayılır. */
export function hataDurumu(sonuc: Exclude<FormSonucu, { tur: 'tamam' }>): Durum {
  if (sonuc.tur === 'alan_hatasi') return { tur: 'hata', anahtar: hata('gecersiz_girdi').sozlukAnahtari }
  return { tur: 'hata', anahtar: sonuc.sozlukAnahtari, girisGerek: sonuc.kod === 'oturum_yok' }
}

export interface DurumKutusuProps {
  durum: Durum | null
  metin: HesapMetni
  girisHref?: string
}

/**
 * Durum kutusu (DS `VerdictBox`): hata uyarı olarak (`role="alert"`), bilgi durum olarak (`role="status"`) duyurulur.
 * Etiket yok (kutu metni tek başına anlamlı). Oturum düştüyse giriş bağlantısı kutunun hemen altındadır.
 */
export function DurumKutusu({ durum, metin, girisHref }: DurumKutusuProps) {
  if (durum === null) return null
  const hatali = durum.tur === 'hata'
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 'var(--bosluk-8)' }}>
      <VerdictBox hal={hatali ? 'yetmez' : 'bilgi'} etiket={null} style={{ alignSelf: 'stretch' }}>
        {hesapMetni(metin, durum.anahtar)}
      </VerdictBox>
      {durum.girisGerek === true && girisHref !== undefined ? (
        <Button tur="baglanti" href={girisHref}>
          {hesapMetni(metin, 'hs.giris' satisfies HesapAnahtari)}
        </Button>
      ) : null}
    </div>
  )
}
