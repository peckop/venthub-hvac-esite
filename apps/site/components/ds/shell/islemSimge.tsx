'use client'

import type { VhPencere } from './vh-global';

/* 11-30 c-6 OPS-463: işlem adına göre simge — tek yer. Şerit (PanelShell → CommandRibbon) ve sağ tık / ⋯ menüsü (RowMenu) aynı işe aynı simgeyi verir.
 * kok: simge klasörü (PanelShell tekKutu.araSimge'den; sayfada bir kez window.__vhSimgeKok'a yazılır). Eşleşme yoksa simge yok. */
export function islemSimgeAd(ad: unknown): string | null { const s = String(ad || '').toLocaleLowerCase('tr'); return /tahsil|ödeme|tediye/.test(s) ? 'hesapla' /* 11-30 OPS: 'Tahsilat gir' içindeki 'sil' çarpı simgesi veriyordu (iptal sanılıyordu) */ : /katalog/.test(s) ? 'urunler' : /serbest|satır ekle|satir ekle/.test(s) ? 'arti' : /bölüm|başlık/.test(s) ? 'sirala' : /içe aktar|metraj/.test(s) ? 'indir' : /kapsam/.test(s) ? 'teklif-listesi' : /indirim|iskonto/.test(s) ? 'hesapla' : /teslim tarihi/.test(s) ? 'duzenle' : /whatsapp/.test(s) ? 'iletisim' : /e-posta/.test(s) ? 'ileri' : /yazdır|pdf|indir/.test(s) ? 'indir-pdf' : /görüşme|not |not$|akış|geçmiş|etkinlik|görev/.test(s) ? 'iletisim' : /kaydet/.test(s) ? 'onay' : /gönder|ilet|e-posta|paylaş/.test(s) ? 'ileri' : /sipariş|fatura|irsaliye|çevir|dönüş|aktar/.test(s) ? 'teklif-listesi' : /kopyala/.test(s) ? null /* f-62 7e: "Alan kodunu kopyala" + almıyordu; kütüphanede kopyala simgesi yok → simgesiz */ : /kopya|çoğalt|şablon|yeni/.test(s) ? 'arti' : /\bsil\b|^sil|iptal|reddet/.test(s) && !/tahsil/.test(s) ? 'kaldir' : /düzenle|değiştir|revizyon|sürüm/.test(s) ? 'duzenle' : /proje/.test(s) ? 'proje' : /ürün|stok/.test(s) ? 'urunler' : /iskonto|hesap|fiyat|tahsil|ödeme/.test(s) ? 'hesapla' : /görüşme|not|akış|geçmiş|etkinlik/.test(s) ? 'iletisim' : /onay/.test(s) ? 'onay' : /servis|iş emri/.test(s) ? 'ayar' : /vazgeç|geri al/.test(s) ? 'geri' : null;; }
/* Ad → adres tablosu (TSR-307): hashli yayın adresleri bir klasörde durmadığı için kök + dosya adı çalışmaz. Sunucu `panelSimgeleri()` `ui-<ad>` anahtarlarıyla verir, `PanelModul` kurar (sunucu ve istemci ilk çizimi aynı: modül düzeyi, sabit veri). Tablo kurulu değilse eski davranış: kök + prototip dosya adı. */
let tablo: Readonly<Record<string, string>> | null = null;
export function simgeTablosuKur(simgeler?: Readonly<Record<string, string>> | null): void { if (!simgeler) return; const t: Record<string, string> = {}; for (const [k, v] of Object.entries(simgeler)) if (k.startsWith('ui-')) t[k.slice(3)] = v; tablo = Object.keys(t).length ? t : null; }
/** Simge adı (`onay`, `teklif-listesi`) → adres; zaten adres ise (`/` ya da `.svg` içerir) aynen. Bulunamazsa undefined. */
export function simgeAdresi(ad: string | null | undefined, kok?: string | null): string | undefined {
  if (!ad) return undefined;
  if (ad.includes('/') || ad.endsWith('.svg')) return ad;
  if (tablo) return tablo[ad];
  const b = kok || (typeof window !== 'undefined' ? (window as VhPencere).__vhSimgeKok : null);
  return b ? b + 'venthub-ui-' + ad + '-22.svg' : undefined;
}
export function islemSimge(ad: unknown, kok?: string | null): string | undefined { return simgeAdresi(islemSimgeAd(ad), kok); }
