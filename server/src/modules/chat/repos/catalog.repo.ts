import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DbService } from '../db.service';
import { EmbeddingService } from '../embedding.service';
import { Candidate } from '../agent/state';

export type Outcome = 'opened' | 'ordered' | 'ignored' | 'rejected';

// Same ordering as the plan's scoring table (order ≫ add-to-cart > skip), on
// the scale rank_menu_items actually uses: it divides the tag sum by 5, so
// ~5 orders of a tag saturate its taste term. Starting point — tune with
// CHAT_LEARNING_RATE once there is real usage.
const OUTCOME_DELTA: Record<Outcome, number> = {
  ordered: 1,
  opened: 0.25,
  rejected: -0.25,
  ignored: 0,
};
const CATEGORY_SHARE = 0.4;
const TASTE_CEILING = 5;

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
  private readonly rate: number;

  constructor(
    private readonly db: DbService,
    private readonly embeddings: EmbeddingService,
    config: ConfigService,
  ) {
    this.rate = config.get<number>('chat.learningRate') ?? 1;
  }

  /**
   * rank_menu_items has no restaurant name; the join saves an N+1 lookup.
   * `terms` narrows to what the customer asked for, `exclude` drops dishes
   * already shown this session — without both, every re-search returns the
   * same top-ranked dish. `query` is the raw sentence: it feeds the semantic
   * term, which is the half of search that finds "comfort food" when no dish
   * is literally tagged that way.
   */
  async rank(
    userId: string,
    limit: number,
    opts: { terms?: string[]; exclude?: string[]; query?: string } = {},
  ): Promise<Candidate[]> {
    const terms = opts.terms ?? [];
    const exclude = opts.exclude ?? [];
    // Cached per process, so the three widening retries inside one search all
    // reuse the first call's vector.
    const embedding = opts.query
      ? await this.embeddings.embed(opts.query)
      : null;
    // The ranker applies its limit internally, so filtering its output would
    // starve the result — over-fetch whenever a filter is on.
    const fetch =
      terms.length || exclude.length ? Math.max(limit * 5, 50) : limit;
    const res = await this.db.query<RankRow>(
      `select r.*, rest.name as restaurant_name
       from public.rank_menu_items($1, $2, $6::text) r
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
      [userId, fetch, terms, exclude, limit, embedding],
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

  /**
   * Records the outcome and lets it teach the ranker.
   *
   * ponytail: recommendation_log is already the append-only event log and
   * taste_tags is already the score table — no separate preference_events /
   * user_preference_scores pair and no aggregation cron. Apply the delta on
   * write; the audit trail is the log row next to it.
   */
  async setOutcome(
    userId: string,
    menuItemId: string,
    outcome: Outcome,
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
    await this.learn(userId, menuItemId, OUTCOME_DELTA[outcome] * this.rate);
  }

  /**
   * The dish's own tags move by `delta`, its category by a fraction of it —
   * "I ordered a spicy burger" says more about spicy than about Mains.
   * Clamped to ±TASTE_CEILING because rank_menu_items normalises the tag sum
   * by 5: without a ceiling a tag ordered fifty times would take fifty
   * rejections to unlearn.
   */
  private async learn(
    userId: string,
    menuItemId: string,
    delta: number,
  ): Promise<void> {
    if (!delta) return;
    await this.db.query(
      `insert into public.taste_tags (user_id, tag, weight, updated_at)
       select $1, lower(trim(t.tag)), $3::numeric * t.mult, now()
       from public.menu_items mi
       cross join lateral (
         select unnest(mi.tags) as tag, 1::numeric as mult
         union all
         select mi.category, ${CATEGORY_SHARE}::numeric
       ) t
       where mi.id = $2 and trim(t.tag) <> ''
       on conflict (user_id, tag) do update
         set weight = greatest(
               least(public.taste_tags.weight + excluded.weight, $4::numeric),
               -$4::numeric),
             updated_at = now()`,
      [userId, menuItemId, delta, TASTE_CEILING],
    );
  }
}
