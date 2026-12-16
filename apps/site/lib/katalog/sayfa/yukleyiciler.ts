import {
  aileModelleriYukle,
  aileYukle,
  kategoriAgaciYukle,
  kategoriModelSayilariYukle,
  kategoriSerileriYukle,
  kategoriYukle,
  modelAdresiyleYukle,
  ustAileSerileriYukle,
  ustAileYukle,
  uygulamaAlanlariYukle,
} from '@/lib/services/katalog/yukleyici'
import { ortamiOku } from '@/lib/supabase/ortam'
import type { SayfaYukleyicileri } from './cozum'
import type { HazirlikBagimliliklari } from './hazirlik'
import type { ListeYukleyicileri } from './liste'

/**
 * `[bolum]/[slug]` sayfasının gerçek bağlamaları (URN-189 D0): URN-188 D3 yükleyicileri (`React.cache` sarmalı, çerezsiz anon
 * okuma istemcisi; `cookies()` okunmaz, sayfa statik kalır). Fiyat yükleyicisi BİLEREK içe alınmaz: bu sayfa fiyat göstermez
 * ve fiyat çerezli sunucu istemcisiyle okunur (sayfayı dinamik yapardı).
 */
export const SAYFA_YUKLEYICILERI: SayfaYukleyicileri = {
  kategori: kategoriYukle,
  aile: aileYukle,
  ustAile: ustAileYukle,
  model: modelAdresiyleYukle,
  uygulamalar: uygulamaAlanlariYukle,
}

/** Liste içeriğinin bağlamaları (URN-189 kök + D1 + D2): aynı çerezsiz yükleyiciler; çözümde okunan satır önbellekten gelir. */
export const LISTE_YUKLEYICILERI: ListeYukleyicileri = {
  kategoriAgaci: kategoriAgaciYukle,
  modelSayilari: kategoriModelSayilariYukle,
  kategori: kategoriYukle,
  kategoriSerileri: kategoriSerileriYukle,
  aile: aileYukle,
  aileModelleri: aileModelleriYukle,
  ustAile: ustAileYukle,
  ustAileSerileri: ustAileSerileriYukle,
}

/**
 * Supabase okuma ortamı kurulu mu? `process.env.NEXT_PUBLIC_*` burada DOĞRUDAN yazılır (Next bunları derlemede yalnız bu
 * biçimde satır içine alır; bkz. `lib/supabase/ortam.ts`). Doğrulama okuma fabrikasıyla aynı kuraldır (`ortamiOku`).
 * TEK kopya: kategori sayfaları (`KATALOG_HAZIRLIGI`) ve mega menü (`lib/katalog/menu`, URN-213) aynı işlevi kullanır; ikisinin ortam kuralı ayrışamaz.
 */
export function okumaOrtamiHazirMi(): boolean {
  try {
    ortamiOku({ url: process.env.NEXT_PUBLIC_SUPABASE_URL, anahtar: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY })
    return true
  } catch {
    return false
  }
}

/** Önceden üretim kapısı: ortam kurulu ve kategori ağacı (33 satır) okunabiliyorsa katalog hazırdır. */
export const KATALOG_HAZIRLIGI: HazirlikBagimliliklari = {
  ortamHazirMi: okumaOrtamiHazirMi,
  sondaj: () => kategoriAgaciYukle(),
}
