/**
 * Teklif (RFQ) servisi — T067-VH (cetvel: docs/standards/quote-standard.md).
 *
 * DI kuralı (CLAUDE.md #2): her fonksiyon ilk parametre olarak
 * `SupabaseClient<Database>` alır; modül düzeyinde client importu yok.
 *
 * Fiyat otoritesi (cetvel Q3/R5): bu servis MÜŞTERİ yüzünün servisidir —
 * fiyat kolonlarına (unit_price/currency/valid_until) yazan hiçbir yol içermez.
 * Admin fiyatlaması admin kuyruğunda `mutateWithAudit` kapısından yapılır.
 *
 * Tipler `database.types.ts`'ten (supabase:gen) gelir; status/source DB'de text
 * olduğundan üretilen tip `string`'dir — geçiş meşruluğunu SSOT makinesi + DB
 * tetiği zorlar, UI kaynak-tip prop'ları için dar `QuoteSource` burada tanımlı.
 */

import type { SupabaseClient } from '@supabase/supabase-js'

import type { Database } from '../../types/database.types'
import {
  allowedCustomerQuoteActions,
  type QuoteStatus,
} from '../quotes/quoteStatusMachine'

export type QuoteRow = Database['public']['Tables']['venthub_quotes']['Row']
export type QuoteItemRow = Database['public']['Tables']['venthub_quote_items']['Row']

/** v1 giriş kapıları (cetvel Q4) — DB check kısıtının UI aynası. */
export type QuoteSource = 'pdp' | 'cart' | 'project'

export interface QuoteRequestItemInput {
  /**
   * v2'de ZORUNLU (cetvel §3.2): katalog-dışı kalem serbest metin değil, PASİF
   * ÜRÜN kaydıdır (`products.status='draft'`). DB kolonu NOT NULL'a çekildi;
   * tipi daraltmak kısıtı derleyiciye de öğretir — aksi hâlde ihlal ancak
   * çalışma zamanında 23502 olarak görünürdü.
   */
  productId: string
  productName: string
  qty: number
  note?: string | null
}

/**
 * Muhatap kimliği (cetvel §2.5) — **kimliksiz teklif OLMAZ.** Üçü de DB'de NOT NULL.
 * Hesap ekseninden ayrıdır: `user_id` teklifin ONAYLANABİLMESİ için gerekir,
 * bu üçlü teklifin VAR OLABİLMESİ için.
 */
export interface QuoteContactInput {
  name: string
  email: string
  phone: string
}

export interface CreateQuoteRequestInput {
  userId: string
  /** Kimlik üçlüsü — cetvel §2.5, DB'de NOT NULL. Boş geçilemez. */
  contact: QuoteContactInput
  source: QuoteSource
  sourceProjectId?: string | null
  items: QuoteRequestItemInput[]
}

export interface QuoteWithItems extends QuoteRow {
  items: QuoteItemRow[]
}

/**
 * Teklif talebi aç: başlık + kalem snapshot'ları (cetvel Q1 — içerik kopyalanır,
 * kaynak satır ID'leri kopyalanmaz). Kalemsiz talep anlamsızdır → hata.
 */
export async function createQuoteRequest(
  supabase: SupabaseClient<Database>,
  input: CreateQuoteRequestInput,
): Promise<QuoteRow> {
  if (input.items.length === 0) {
    throw new Error('quote request needs at least one item')
  }

  const { data: quote, error } = await supabase
    .from('venthub_quotes')
    .insert({
      user_id: input.userId,
      // Kimlik üçlüsü (§2.5): belgeye YAZILIR, profile bağlanmaz. Profil sonradan
      // değişse bile teklifin kime verildiği belgede sabit kalır — ERP normu.
      contact_name: input.contact.name,
      contact_email: input.contact.email,
      contact_phone: input.contact.phone,
      source: input.source,
      source_project_id: input.sourceProjectId ?? null,
    })
    .select()
    .single()
  if (error) throw error

  const { error: itemsError } = await supabase.from('venthub_quote_items').insert(
    input.items.map((item) => ({
      quote_id: quote.id,
      product_id: item.productId,
      product_name: item.productName,
      qty: item.qty,
      note: item.note ?? null,
    })),
  )
  if (itemsError) {
    // Kalem yazımı düştüyse başlık tek başına anlamsız — ama DELETE politikası
    // bilinçli olarak yok (ticari kayıt silinmez). Yarım başlık 'requested'ta
    // kalır ve admin kuyruğunda kalemsiz görünür; sessiz yutmak yerine hatayı
    // yükselt ki kullanıcı yeniden denesin (fail-closed dikişi görünür olsun).
    throw itemsError
  }

  return quote
}

export interface CreateGuestQuoteRequestInput {
  contact: QuoteContactInput
  source: QuoteSource
  items: QuoteRequestItemInput[]
  /** KVKK aydınlatma metninin okunduğu beyanı — `false` ise uç 422 döner. */
  kvkkOnay: boolean
  /** Honeypot: gerçek kullanıcı bu alanı görmez ve doldurmaz. */
  website?: string
}

/**
 * ÜYELİKSİZ teklif talebi (REC-117, Recep kararı 2026-09-01).
 *
 * ⭐NİÇİN DOĞRUDAN `insert` DEĞİL: misafirin PostgREST üzerinden teklif tablolarına yazması
 * için `anon` rolüne INSERT politikası + kolon GRANT'i gerekirdi; bu, tabloları internetteki
 * herkese açar ve hız limiti / honeypot / aydınlatma onayı gibi DAVRANIŞLAR RLS'te güvenilir
 * biçimde ifade edilemez. Bunun yerine yazımı `quote-request-guest` Edge Function'ı yapar
 * (service_role) ve teklif tablolarının RLS yüzeyi HİÇ genişlemez — prod'da dokuz politikanın
 * dokuzu da `{authenticated}` kalır (2026-09-08 ölçümü). Migration da yazılmadı.
 *
 * DI kuralı korunur: client yine ilk parametredir ve çağrı onun üzerinden gider.
 */
export async function createGuestQuoteRequest(
  supabase: SupabaseClient<Database>,
  input: CreateGuestQuoteRequestInput,
): Promise<{ quoteId: string }> {
  if (input.items.length === 0) {
    throw new Error('quote request needs at least one item')
  }

  const { data, error } = await supabase.functions.invoke<{ ok?: boolean; quoteId?: string; error?: string }>(
    'quote-request-guest',
    {
      body: {
        contact: input.contact,
        source: input.source,
        items: input.items,
        kvkkOnay: input.kvkkOnay,
        website: input.website ?? '',
      },
    },
  )

  // ⭐HATA GÖVDESİ OKUNUR (güvenlik incelemesi, bulgu 4'ün istemci yarısı).
  //
  // `functions.invoke` non-2xx yanıtları `error` olarak döndürür ve GÖVDEYİ okumaz — yani
  // aşağıdaki `data?.error` dalı 409/422/429 için HİÇ çalışmazdı ve kullanıcı hepsinde
  // aynı genel hatayı görürdü ("çift gönderdim" ile "e-postam geçersiz" ayırt edilmezdi).
  // `error.context` gövdeyi taşır; kodu oradan çıkarıp çağırana veriyoruz.
  if (error) {
    const context = (error as { context?: unknown }).context
    let kod = ''
    if (context && typeof context === 'object' && 'json' in context) {
      try {
        const govde = await (context as { json: () => Promise<{ error?: string }> }).json()
        kod = govde?.error ?? ''
      } catch {
        // Gövde okunamadıysa genel hataya düşeriz — sessizce başarı SAYMAYIZ.
      }
    }
    throw new Error(kod || 'guest_quote_failed')
  }

  // Uç, doğrulama reddini gövdede taşıyabilir. Sessizce başarı saymak, kullanıcıya
  // gitmemiş bir talebi gitmiş göstermek olurdu.
  if (!data?.ok || !data.quoteId) {
    throw new Error(data?.error || 'guest_quote_failed')
  }
  return { quoteId: data.quoteId }
}

/**
 * Oturum kullanıcısının kimliği (yerel oturumdan; ağ çağrısı yok). Oturum yoksa fırlatır: "benim tekliflerim" sorgusu kimliksiz atılmaz.
 * STS-130: okuma yolu firma rollerine (ERP teklif alanı) genişleyince RLS tek başına sahiplik süzmez; sahiplik süzgeci açıkça yazılır.
 */
async function oturumKullanicisi(supabase: SupabaseClient<Database>): Promise<string> {
  const { data, error } = await supabase.auth.getSession()
  if (error) throw error
  const kimlik = data.session?.user.id
  if (!kimlik) throw new Error('not_authenticated')
  return kimlik
}

/** Oturum sahibinin teklifleri, kalemleriyle — en yeni önce. Sahiplik süzgeci AÇIKTIR (RLS'e güvenilmez: firma rolleri başka teklifleri de okuyabilir). */
export async function listMyQuotes(
  supabase: SupabaseClient<Database>,
): Promise<QuoteWithItems[]> {
  const kullanici = await oturumKullanicisi(supabase)
  const { data: quotes, error } = await supabase
    .from('venthub_quotes')
    .select()
    .eq('user_id', kullanici)
    .order('created_at', { ascending: false })
  if (error) throw error
  if (!quotes || quotes.length === 0) return []

  // Kalemler ikinci sorguyla (köprü şemada ilişki metadata'sı yok — nested select
  // regen'den SONRA düşünülebilir; iki düz sorgu tip-güvenli ve yeterli).
  const { data: items, error: itemsError } = await supabase
    .from('venthub_quote_items')
    .select()
    .in('quote_id', quotes.map((q) => q.id))
    .order('created_at', { ascending: true })
  if (itemsError) throw itemsError

  const byQuote = new Map<string, QuoteItemRow[]>()
  for (const item of items ?? []) {
    const list = byQuote.get(item.quote_id) ?? []
    list.push(item)
    byQuote.set(item.quote_id, list)
  }

  return quotes.map((q) => ({ ...q, items: byQuote.get(q.id) ?? [] }))
}

/** Tek teklif + kalemleri. Bulunamadıysa, başkasınınsa (açık sahiplik süzgeci) ya da RLS süzdüyse null. */
export async function getQuoteDetail(
  supabase: SupabaseClient<Database>,
  quoteId: string,
): Promise<QuoteWithItems | null> {
  const kullanici = await oturumKullanicisi(supabase)
  const { data: quote, error } = await supabase
    .from('venthub_quotes')
    .select()
    .eq('id', quoteId)
    .eq('user_id', kullanici)
    .maybeSingle()
  if (error) throw error
  if (!quote) return null

  const { data: items, error: itemsError } = await supabase
    .from('venthub_quote_items')
    .select()
    .eq('quote_id', quoteId)
    .order('created_at', { ascending: true })
  if (itemsError) throw itemsError

  return { ...quote, items: items ?? [] }
}

/**
 * Müşteri kararı: quoted → accepted | rejected. İzin SSOT'tan sorulur (R1);
 * DB tetiği + RLS politikası aynı sınırı sunucu tarafında da zorlar.
 */
export async function decideQuote(
  supabase: SupabaseClient<Database>,
  quote: Pick<QuoteRow, 'id' | 'status' | 'revision_no'>,
  decision: Extract<QuoteStatus, 'accepted' | 'rejected'>,
): Promise<void> {
  if (!allowedCustomerQuoteActions(quote.status).includes(decision)) {
    throw new Error(`invalid customer quote transition: ${quote.status} -> ${decision}`)
  }

  // KABUL = kanıt üreten bir eylemdir (cetvel §7.1). Politikanın `with check` bloğu
  // bu alanları ŞART koşuyor (§7.2): kanal 'site', kabul edilen revizyon belgeye
  // PİNLENİR, ve `accept_recorded_by` boş kalır — müşteri, admin-işlenmiş bir
  // kabulü kendi adına yazamaz. Ret yolu kanıt seti istemez; koşsaydı müşteri
  // teklifi reddedemez hâle gelirdi.
  //
  // ⚠ `accept_ip` ve `accept_declaration_version` BURADAN YAZILMAZ ve politikada da
  // şart değildir: bu iki alanı yazabilecek tek taraf istemcidir ve istemciden gelen
  // IP kanıt değil BEYANdır. Şartı koymak kanıt üretmez, uydurmaya zorlar. Sunucu
  // damgalı kabul ucu AYRI kalemdir — eksiğin adı burada ve cetvel §15'te yazılı.
  const payload =
    decision === 'accepted'
      ? {
          status: decision,
          accepted_at: new Date().toISOString(),
          accept_channel: 'site',
          accepted_revision_no: quote.revision_no,
        }
      : { status: decision }

  const { error } = await supabase
    .from('venthub_quotes')
    .update(payload)
    .eq('id', quote.id)
  if (error) throw error
}
