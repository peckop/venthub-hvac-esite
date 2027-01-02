import type { YazmaHatasi } from './yazma-tipleri'

/**
 * RPC hatasını istemciye giden koda çevirir (ürün kalıbı `urunler/yazma.ts` rpcHatasiniEsle'nin genellemesi).
 * SIZINTI KURALI: `message` bilerek okunmaz; sonuçta yalnız `kod` vardır.
 *
 * `null` (hata nesnesi yok) ağ hatası sayılır: postgrest-js ağ kopmasında FIRLATMAZ, boş kodlu hata döndürür; kodsuz hata aynı kovaya düşer.
 */
export function rpcHatasiniEsle(hata: { code?: string | null; message?: string | null } | null): YazmaHatasi {
  switch (hata?.code ?? '') {
    // Boş kod (ağ kopması), zaman aşımı (57014), kilit zaman aşımı (55P03) ve boyut/kaynak sınırı (54000) geçici hatadır.
    case '':
    case '57014':
    case '55P03':
    case '54000':
      return { kod: 'ag' }
    case 'P0409':
    case 'VH409':
      return { kod: 'eski' }
    case 'P0002':
      return { kod: 'yok' }
    case '42501':
      return { kod: 'yetkisiz' }
    case 'P0422':
      return { kod: 'gecis' }
    case '22004':
    case '23514':
      return { kod: 'dogrulama', alanlar: {} }
    // 22023 = yazılamayan ya da geçersiz parametre gönderildi: KOD HATASI, kullanıcı düzeltemez.
    case '22023':
      return { kod: 'kayit-yapilamadi' }
    default:
      return { kod: 'kayit-yapilamadi' }
  }
}
