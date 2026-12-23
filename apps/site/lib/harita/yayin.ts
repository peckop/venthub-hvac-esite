/**
 * Dizine açma şalteri (kart 1f9c27d4): `VENTHUB_YAYIN=canli` DERLEME argümanıdır ve `next.config.ts` `env` ile pakete gömülür (çalışma anı ortam
 * değişkeni etkisizdir; yeni-site-standard.md). Site haritası ve robots.txt aynı tek şalteri okur; ikinci bir bayrak yoktur.
 */
export function canliYayinMi(): boolean {
  return process.env.VENTHUB_YAYIN === 'canli'
}
