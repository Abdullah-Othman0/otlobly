// Conversation state lives in chat_sessions.state (jsonb). It is the only
// reason the agent can answer "غيره" with the next result instead of a search.

export const PHASES = [
  'IDLE',
  'SEARCHING',
  'VIEWING_RECOMMENDATION',
  'BUILDING_ORDER',
  'CONFIRMING_ORDER',
  'ORDER_COMPLETED',
] as const;
export type Phase = (typeof PHASES)[number];

export const ACTIONS = [
  'SEARCH_FOOD',
  'SHOW_NEXT_RECOMMENDATION',
  'SHOW_PREVIOUS_RECOMMENDATION',
  'SHOW_DETAILS',
  'ADD_ITEM',
  'REMOVE_ITEM',
  'UPDATE_ITEM',
  'REVIEW_ORDER',
  'CONFIRM_ORDER',
  'CANCEL_ORDER',
  'SAVE_PREFERENCE',
  'ASK_CLARIFICATION',
  'NO_ACTION',
] as const;
export type Action = (typeof ACTIONS)[number];

export interface Candidate {
  menu_item_id: string;
  restaurant_id: string;
  restaurant_name: string;
  name: string;
  description: string;
  image_url: string;
  price: number;
  category: string;
  tags: string[];
  score: number;
  reasons: Record<string, number>;
  distance_km: number | null;
  delivery_fee: number;
}

/** What delivering this order costs and takes, from the customer's pin. */
export interface Quote {
  restaurant_name: string;
  in_range: boolean;
  open: boolean;
  distance_km: number;
  delivery_fee: number;
  min_order: number;
  eta_minutes: number;
}

export interface CartLine {
  menu_item_id: string;
  name: string;
  price: number;
  qty: number;
  image_url: string;
  category: string;
}

export interface ConversationState {
  phase: Phase;
  query: string | null;
  candidates: Candidate[];
  cursor: number;
  shown: string[];
  cart: CartLine[];
  restaurant_id: string | null;
  /** Set when the first dish goes into the cart; re-checked at confirm. */
  quote: Quote | null;
  order_id: string | null;
  /** We asked about their mood once this session; never nag twice. */
  mood_asked: boolean;
  /** Our last message was that question, so this one is the answer. */
  awaiting_mood: boolean;
  /** Words they refused this session ("مش عايز سوشي"); no dish may match. */
  avoid: string[];
  /** Their budget per dish, once they named one. */
  max_price: number | null;
  /** A dish we asked about before adding: over budget or another kitchen. */
  pending: PendingAdd | null;
  /** They said yes to going over budget; don't ask again this session. */
  budget_waived: boolean;
  /** How many are eating ("تكفي ٥", "احنا 4"), once they said it. */
  people: number | null;
  /** They said it is for a crowd, maybe before saying how many. */
  group: boolean;
}

export interface PendingAdd {
  candidate: Candidate;
  qty: number;
  /** group_qty: the dish is in the order once; yes makes it `qty`. */
  reason: 'over_budget' | 'other_kitchen' | 'group_qty';
}

export interface FoodView {
  id: string;
  name: string;
  description: string;
  image_url: string;
  price: number;
  category: string;
  tags: string[];
  restaurant_id: string;
  restaurant_name: string;
  score: number;
}

export interface OrderLineView {
  food_item_id: string;
  name: string;
  quantity: number;
  unit_price: number;
  image_url: string;
  category: string;
}

export interface OrderView {
  order_id: string;
  items: OrderLineView[];
  subtotal: number;
  tax: number;
  delivery_fee: number;
  total: number;
  min_order: number;
  payment_method: 'cash';
  status: string;
  estimated_delivery: string | null;
}

export type ViewType =
  'text' | 'food_card' | 'order_details' | 'order_confirmation';

export interface View {
  type: ViewType;
  food: FoodView | null;
  order: OrderView | null;
}

export const initialState = (): ConversationState => ({
  phase: 'IDLE',
  query: null,
  candidates: [],
  cursor: 0,
  shown: [],
  cart: [],
  restaurant_id: null,
  quote: null,
  order_id: null,
  mood_asked: false,
  awaiting_mood: false,
  avoid: [],
  max_price: null,
  pending: null,
  budget_waived: false,
  people: null,
  group: false,
});

// jsonb round-trips as untyped JSON; a state written by an older build must not
// crash the request, so every field falls back to its initial value.
export function parseState(raw: unknown): ConversationState {
  const base = initialState();
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Record<string, unknown>;
  return {
    phase: PHASES.includes(r.phase as Phase) ? (r.phase as Phase) : base.phase,
    query: typeof r.query === 'string' ? r.query : null,
    candidates: Array.isArray(r.candidates)
      ? (r.candidates as Candidate[])
      : [],
    cursor: typeof r.cursor === 'number' && r.cursor >= 0 ? r.cursor : 0,
    shown: Array.isArray(r.shown) ? r.shown.map((v) => String(v)) : [],
    cart: Array.isArray(r.cart) ? (r.cart as CartLine[]) : [],
    restaurant_id: typeof r.restaurant_id === 'string' ? r.restaurant_id : null,
    quote: r.quote && typeof r.quote === 'object' ? (r.quote as Quote) : null,
    order_id: typeof r.order_id === 'string' ? r.order_id : null,
    mood_asked: r.mood_asked === true,
    awaiting_mood: r.awaiting_mood === true,
    avoid: Array.isArray(r.avoid) ? r.avoid.map((v) => String(v)) : [],
    max_price:
      typeof r.max_price === 'number' && r.max_price > 0 ? r.max_price : null,
    pending: parsePending(r.pending),
    budget_waived: r.budget_waived === true,
    people:
      typeof r.people === 'number' && r.people >= 2 && r.people <= 30
        ? r.people
        : null,
    group: r.group === true,
  };
}

function parsePending(raw: unknown): PendingAdd | null {
  if (!raw || typeof raw !== 'object') return null;
  const p = raw as Record<string, unknown>;
  const c = p.candidate as Candidate | undefined;
  if (!c || typeof c !== 'object' || typeof c.menu_item_id !== 'string') {
    return null;
  }
  const reason =
    p.reason === 'over_budget' ||
    p.reason === 'other_kitchen' ||
    p.reason === 'group_qty'
      ? p.reason
      : null;
  if (!reason) return null;
  const qty = Math.min(Math.max(Math.floor(Number(p.qty)) || 1, 1), 30);
  return { candidate: c, qty, reason };
}

export function currentCandidate(state: ConversationState): Candidate | null {
  return state.candidates[state.cursor] ?? null;
}

export function toFoodView(c: Candidate): FoodView {
  return {
    id: c.menu_item_id,
    name: c.name,
    description: c.description,
    image_url: c.image_url,
    price: c.price,
    category: c.category,
    tags: c.tags ?? [],
    restaurant_id: c.restaurant_id,
    restaurant_name: c.restaurant_name,
    score: c.score,
  };
}

export interface Money {
  subtotal: number;
  tax: number;
  delivery_fee: number;
  total: number;
}

const round2 = (n: number): number => Math.round(n * 100) / 100;

export function priceCart(
  cart: CartLine[],
  taxRate: number,
  deliveryFee: number,
): Money {
  const subtotal = round2(
    cart.reduce((sum, line) => sum + line.price * line.qty, 0),
  );
  const fee = cart.length ? deliveryFee : 0;
  const tax = round2(subtotal * taxRate);
  return {
    subtotal,
    tax,
    delivery_fee: fee,
    total: round2(subtotal + tax + fee),
  };
}

export function toOrderView(
  cart: CartLine[],
  money: Money,
  orderId: string,
  status: string,
  estimatedDelivery: Date | null = null,
  minOrder = 0,
): OrderView {
  return {
    order_id: orderId,
    items: cart.map((line) => ({
      food_item_id: line.menu_item_id,
      name: line.name,
      quantity: line.qty,
      unit_price: line.price,
      image_url: line.image_url,
      category: line.category,
    })),
    ...money,
    min_order: minOrder,
    payment_method: 'cash',
    status,
    estimated_delivery: estimatedDelivery?.toISOString() ?? null,
  };
}
