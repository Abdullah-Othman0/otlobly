import { Injectable } from '@nestjs/common';
import { DbService } from '../../../db/db.service';
import { Candidate } from '../agent/state';

interface RankRow {
  menu_item_id: string;
  restaurant_id: string;
  restaurant_name: string | null;
  restaurant_name_ar: string | null;
  name: string;
  name_ar: string | null;
  description: string;
  description_ar: string | null;
  image_url: string;
  price: string | number;
  category: string;
  tags: string[] | null;
  distance_km: string | number | null;
  delivery_fee: string | number | null;
  final_score: string | number;
  reasons: Record<string, number> | null;
}

export type Lang = 'ar' | 'en';

/** The text in the app's language, falling back to the other one. */
const pick = (lang: Lang, en: string | null, ar: string | null): string =>
  (lang === 'en' ? en || ar : ar || en) ?? '';

// Arabic is the default; the app's language switch can ask for English. The
// restaurant's Telegram ticket reads the Arabic name from menu_items itself.
const toCandidate = (r: RankRow, lang: Lang = 'ar'): Candidate => ({
  menu_item_id: r.menu_item_id,
  restaurant_id: r.restaurant_id,
  restaurant_name:
    pick(lang, r.restaurant_name, r.restaurant_name_ar) || 'Otlobly',
  name: pick(lang, r.name, r.name_ar),
  description: pick(lang, r.description, r.description_ar),
  image_url: r.image_url,
  price: Number(r.price),
  category: r.category,
  tags: r.tags ?? [],
  score: Number(r.final_score),
  reasons: r.reasons ?? {},
  distance_km: r.distance_km === null ? null : Number(r.distance_km),
  delivery_fee: Number(r.delivery_fee ?? 0),
});

// A dish matches a word when the word is in its English or Arabic name,
// description, category or tags.
const MATCHES = `(
  r.name ilike '%' || w || '%'
  or coalesce(r.name_ar, '') ilike '%' || w || '%'
  or r.description ilike '%' || w || '%'
  or r.category ilike '%' || w || '%'
  or exists (select 1 from unnest(r.tags) t where t ilike '%' || w || '%')
)`;

// A dish asked for by name: the word is in its name or its tags, not merely
// in a description that mentions it.
// A named word must start a word of the dish's name ("فتة" is not "كفتة"),
// with an optional ال/و/ب in front; tags match from their start.
const NAMED = `(
  (' ' || r.name) ~* ('\\s' || w)
  or (' ' || coalesce(r.name_ar, '')) ~* ('\\s(ال|و|ب|بال)?' || w)
  or exists (select 1 from unnest(r.tags) t where t ilike w || '%')
)`;

@Injectable()
export class CatalogRepo {
  constructor(private readonly db: DbService) {}

  /**
   * rank_menu_items only returns dishes from open kitchens that deliver to
   * the customer's pin. `terms` narrows to what they asked for, `exclude`
   * drops dishes already shown this session — without both, every re-search
   * returns the same top-ranked dish.
   */
  async rank(
    userId: string,
    limit: number,
    opts: {
      terms?: string[];
      exclude?: string[];
      /** Words no returned dish may match ("مش عايز سوشي"). */
      avoid?: string[];
      /** Most a single dish may cost. */
      maxPrice?: number | null;
      /** Their budget: the dish plus its kitchen's delivery fee. */
      maxTotal?: number | null;
      lang?: Lang;
    } = {},
  ): Promise<Candidate[]> {
    const terms = opts.terms ?? [];
    const exclude = opts.exclude ?? [];
    const avoid = opts.avoid ?? [];
    const maxPrice = opts.maxPrice ?? null;
    const maxTotal = opts.maxTotal ?? null;
    // The ranker applies its limit internally, so filtering its output would
    // starve the result. A named search must see every reachable dish — a
    // cheap side outside the top 50 is still what "tahini salad" means.
    // ponytail: 500 covers a pilot neighbourhood; page it if a zone outgrows it
    const fetch =
      terms.length || avoid.length || maxPrice !== null || maxTotal !== null
        ? 500
        : exclude.length
          ? Math.max(limit * 5, 50)
          : limit;
    // Dishes whose NAME carries more of the words come first; a word that is
    // only in another dish's description ("…and salad") must not outrank it.
    const res = await this.db.query<RankRow>(
      `select r.*, rr.name_ar as restaurant_name_ar, mi.description_ar
       from public.rank_menu_items($1, $2) r
       left join public.restaurants rr on rr.id = r.restaurant_id
       left join public.menu_items mi on mi.id = r.menu_item_id
       where (cardinality($3::text[]) = 0 or exists (
                select 1 from unnest($3::text[]) w where ${MATCHES}))
         and not (r.menu_item_id = any($4::uuid[]))
         and not exists (
                select 1 from unnest($6::text[]) w where ${MATCHES})
         and ($7::numeric is null or r.price <= $7::numeric)
         and ($8::numeric is null
              or r.price + coalesce(r.delivery_fee, 0) <= $8::numeric)
       order by (select count(*) from unnest($3::text[]) w
                 where r.name ilike '%' || w || '%'
                    or coalesce(r.name_ar, '') ilike '%' || w || '%') desc,
                r.final_score desc
       limit $5`,
      [userId, fetch, terms, exclude, limit, avoid, maxPrice, maxTotal],
    );
    return res.rows.map((r) => toCandidate(r, opts.lang));
  }

  /** Same reachability rules as rank(): a named dish from a closed or
   *  out-of-range kitchen is not found. Every word must be in the dish;
   *  the open order's kitchen and the size they asked for come first. */
  async findByName(
    userId: string,
    words: string[],
    opts: { lang?: Lang; restaurantId?: string | null; size?: string[] } = {},
  ): Promise<Candidate | null> {
    // Letters only (they go into a regex), and "الكشري" looks for "كشري".
    words = words
      .map((w) => w.replace(/[^\p{L}\p{N}]/gu, ''))
      .map((w) => (w.length > 4 ? w.replace(/^(?:بال|ال)/, '') : w))
      .filter(Boolean);
    if (!words.length) return null;
    const res = await this.db.query<RankRow>(
      `select r.*, rr.name_ar as restaurant_name_ar, mi.description_ar
       from public.rank_menu_items($1, 500) r
       left join public.restaurants rr on rr.id = r.restaurant_id
       left join public.menu_items mi on mi.id = r.menu_item_id
       where not exists (
               select 1 from unnest($2::text[]) w where not ${NAMED})
       order by (r.restaurant_id = $3::uuid) desc nulls last,
                -- "حمص" is the hummus, not the hummus fatta
                (coalesce(r.name_ar, '') ~* ('^(ال)?' || $2[1])
                 or r.name ~* ('^' || $2[1])) desc,
                (select count(*) from unnest($4::text[]) w
                 where r.name ilike '%' || w || '%'
                    or coalesce(r.name_ar, '') ilike '%' || w || '%') desc,
                (select count(*) from unnest($2::text[]) w
                 where r.name ilike '%' || w || '%'
                    or coalesce(r.name_ar, '') ilike '%' || w || '%') desc,
                length(r.name), r.final_score desc
       limit 1`,
      [userId, words, opts.restaurantId ?? null, opts.size ?? []],
    );
    return res.rows[0] ? toCandidate(res.rows[0], opts.lang) : null;
  }

  /** Every dish in one kitchen with all these words in its name: the sizes
   *  a dish comes in ("كشري صغير", "كشري كبير"). */
  async variants(
    restaurantId: string,
    words: string[],
    lang: Lang = 'ar',
  ): Promise<{ id: string; name: string; price: number }[]> {
    words = words
      .map((w) => w.replace(/[^\p{L}\p{N}]/gu, ''))
      .map((w) => (w.length > 4 ? w.replace(/^(?:بال|ال)/, '') : w))
      .filter(Boolean);
    if (!words.length) return [];
    const res = await this.db.query<{
      id: string;
      name: string;
      price: string;
    }>(
      `select id,
              case when $3 = 'en' then coalesce(nullif(name, ''), name_ar)
                   else coalesce(nullif(name_ar, ''), name) end as name,
              price
       from public.menu_items
       where restaurant_id = $1::uuid and available = true
         and not exists (
               select 1 from unnest($2::text[]) w
               where not (name ilike '%' || w || '%'
                          or coalesce(name_ar, '') ilike '%' || w || '%'))
       order by price
       limit 6`,
      [restaurantId, words, lang],
    );
    return res.rows.map((r) => ({ ...r, price: Number(r.price) }));
  }

  /** Current menu truth for the cart lines — the cart's own prices are
   *  never trusted at order time. */
  async menuLines(
    ids: string[],
    lang: Lang = 'ar',
  ): Promise<
    { id: string; name: string; price: number; restaurant_id: string }[]
  > {
    if (!ids.length) return [];
    const res = await this.db.query<{
      id: string;
      name: string;
      price: string;
      restaurant_id: string;
    }>(
      `select id,
              case when $2 = 'en' then coalesce(nullif(name, ''), name_ar)
                   else coalesce(nullif(name_ar, ''), name) end as name,
              price, restaurant_id
       from public.menu_items
       where id = any($1::uuid[]) and available = true`,
      [ids, lang],
    );
    return res.rows.map((r) => ({ ...r, price: Number(r.price) }));
  }

  async logRecommendations(
    userId: string,
    candidates: Candidate[],
  ): Promise<string[]> {
    const ids: string[] = [];
    for (const c of candidates) {
      const res = await this.db.query<{ id: string }>(
        `insert into public.recommendation_log (user_id, menu_item_id, final_score)
         values ($1, $2, $3)
         returning id`,
        [userId, c.menu_item_id, c.score],
      );
      if (res.rows[0]?.id) ids.push(String(res.rows[0].id));
    }
    return ids;
  }

  async setOutcome(
    userId: string,
    menuItemId: string,
    outcome: 'opened' | 'ordered' | 'ignored' | 'rejected',
  ): Promise<void> {
    await this.db.query(
      `update public.recommendation_log
       set outcome = $3
       where id = (
         select id from public.recommendation_log
         where user_id = $1 and menu_item_id = $2
         order by shown_at desc
         limit 1
       )`,
      [userId, menuItemId, outcome],
    );
  }
}
