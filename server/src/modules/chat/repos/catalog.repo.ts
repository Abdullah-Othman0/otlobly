import { Injectable } from '@nestjs/common';
import { DbService } from '../db.service';
import { Candidate } from '../agent/state';

interface RankRow {
  menu_item_id: string;
  restaurant_id: string;
  restaurant_name: string | null;
  name: string;
  description: string;
  image_url: string;
  price: string | number;
  category: string;
  tags: string[] | null;
  final_score: string | number;
  reasons: Record<string, number> | null;
}

const toCandidate = (r: RankRow): Candidate => ({
  menu_item_id: r.menu_item_id,
  restaurant_id: r.restaurant_id,
  restaurant_name: r.restaurant_name ?? 'Zawq',
  name: r.name,
  description: r.description,
  image_url: r.image_url,
  price: Number(r.price),
  category: r.category,
  tags: r.tags ?? [],
  score: Number(r.final_score),
  reasons: r.reasons ?? {},
});

@Injectable()
export class CatalogRepo {
  constructor(private readonly db: DbService) {}

  /**
   * rank_menu_items has no restaurant name; the join saves an N+1 lookup.
   * `terms` narrows to what the customer asked for, `exclude` drops dishes
   * already shown this session — without both, every re-search returns the
   * same top-ranked dish.
   */
  async rank(
    userId: string,
    limit: number,
    opts: { terms?: string[]; exclude?: string[] } = {},
  ): Promise<Candidate[]> {
    const terms = opts.terms ?? [];
    const exclude = opts.exclude ?? [];
    // The ranker applies its limit internally, so filtering its output would
    // starve the result — over-fetch whenever a filter is on.
    const fetch =
      terms.length || exclude.length ? Math.max(limit * 5, 50) : limit;
    const res = await this.db.query<RankRow>(
      `select r.*, rest.name as restaurant_name
       from public.rank_menu_items($1, $2) r
       left join public.restaurants rest on rest.id = r.restaurant_id
       where (cardinality($3::text[]) = 0 or exists (
                select 1 from unnest($3::text[]) w
                where r.name ilike '%' || w || '%'
                   or r.description ilike '%' || w || '%'
                   or r.category ilike '%' || w || '%'
                   or exists (
                     select 1 from unnest(r.tags) t where t ilike '%' || w || '%'
                   )))
         and not (r.menu_item_id = any($4::uuid[]))
       order by r.final_score desc
       limit $5`,
      [userId, fetch, terms, exclude, limit],
    );
    return res.rows.map(toCandidate);
  }

  async findByName(name: string): Promise<Candidate | null> {
    const res = await this.db.query<RankRow>(
      `select mi.id as menu_item_id, mi.restaurant_id, rest.name as restaurant_name,
              mi.name, mi.description, mi.image_url, mi.price, mi.category, mi.tags,
              0 as final_score, '{}'::jsonb as reasons
       from public.menu_items mi
       left join public.restaurants rest on rest.id = mi.restaurant_id
       where mi.available = true and mi.name ilike '%' || $1 || '%'
       order by length(mi.name)
       limit 1`,
      [name],
    );
    return res.rows[0] ? toCandidate(res.rows[0]) : null;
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
