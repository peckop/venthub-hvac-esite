import { createContext } from 'react'

/**
 * Liste tercihlerinin tarayıcı deposu KAPSAMI bağlamı (ALT-476, TSR-299). Kapsam = kullanıcı + kiracı kimliğidir ve YALNIZ sunucunun doğrulanmış oturumundan gelir
 * (liste kalıbı kimliği kendisi çözmez, uydurmaz, istemciden okumaz). Bağlam `ListeSayfasi`'nda kurulur; bağlam yoksa kapsam `null`dur.
 *
 * Saf işlevler (`depoKapsami`, `kapsamliAnahtar`, `aramasizSorgu`, `ARAMA_PARAMETRELERI`) `depo-kapsami-saf.ts`'tedir: bu dosya `createContext` içerdiği için
 * yalnız istemci bileşenleri içe aktarır; sunucu bileşenleri saf dosyayı kullanır (RSC sınırı).
 */
export const DepoKapsamiBaglam = createContext<string | null>(null)

export { ARAMA_PARAMETRELERI, aramasizSorgu, depoKapsami, kapsamliAnahtar } from './depo-kapsami-saf'
