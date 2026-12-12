# Otlobly Mobile — MVP Refactor Plan

## Goal
Strip the current full food-delivery app down to the minimal MVP flow:

```
Open app
  → Splash
  → Onboarding (first time only)
  → Sign in / Sign up
  → Chat with Zo
  → Zo finds food from menus based on user data
  → Zo suggests food
  → User accepts or denies
  → Denied: return to "find food" step
  → Accepted: Zo shows order details
  → User accepts or edits
  → Zo places the order
```

## What stays
| Feature | Responsibility |
|---------|----------------|
| `splash` | App launch, branding, decide where to route next. |
| `onboarding` | First-time only slides. Mark as seen. |
| `auth` | Sign in / sign up only. |
| `chat` | The entire Zo conversation + food suggestion + order confirmation + placement. |
| `core` | Router, DI, theme, colors, constants, network helpers. |

## What gets removed
- `home`, `search`, `restaurant`, `menu`, `cart`
- `orders` (history, detail, tracking)
- `profile`, `notifications`, `help`, `legal`
- `counter` (sample feature)
- `error` pages except a minimal `loading` / `no_internet` fallback if needed

USER NOTE: keep the orders history, profile, notification, help, legal, and errors. 

## Architecture changes

### State management
- Replace current `flutter_bloc` `Bloc` pattern with **Cubit**.
- `AuthCubit`: handles splash/onboarding decision, sign-in, sign-up, sign-out, auth state stream.
- `ChatCubit`: handles loading history, sending messages, accepting/denying suggestions, showing order details, editing/accepting order, placing order.

### Backend
- Add `supabase_flutter`.
- Use **Supabase Auth** for authentication.
- Use Supabase database for:
  - `profiles` (user data, dietary preferences, allergies)
  - `menus` / `menu_items` (the menus Zo searches)
  - `chat_messages` (conversation history)
  - `orders` (placed orders)
- Call suggestion logic through a Supabase **Edge Function** or **RPC** so Zo logic lives on the backend. If that is not ready yet, the repository can call a local rule-based simulator while the Supabase wiring is in place.

USER NOTE: use a simulator, no model or engine ready yet.

## File changes

### Create
- `lib/core/constants/supabase_config.dart`
- `lib/features/auth/cubit/auth_cubit.dart`
- `lib/features/auth/cubit/auth_state.dart`
- `lib/features/auth/data/auth_repository.dart`
- `lib/features/auth/data/supabase_auth_service.dart`
- `lib/features/chat/cubit/chat_cubit.dart`
- `lib/features/chat/cubit/chat_state.dart`
- `lib/features/chat/data/chat_repository.dart`
- `lib/features/chat/data/supabase_chat_service.dart`
- Updated `chat_models.dart` for Supabase JSON.

### Modify
- `pubspec.yaml` — add `supabase_flutter`, remove unused packages.
- `lib/main.dart` — initialize Supabase, provide Cubits.
- `lib/core/di/injection.dart` — register Cubits and Supabase services.
- `lib/core/router/app_router.dart` — reduce routes to MVP only.
- `lib/features/auth/presentation/pages/login_page.dart`
- `lib/features/auth/presentation/pages/register_page.dart`
- `lib/features/splash/presentation/pages/splash_page.dart`
- `lib/features/onboarding/presentation/pages/onboarding_page.dart`
- `lib/features/chat/presentation/pages/chat_page.dart` + widgets.

### Delete
- Unused feature folders listed above.

## Open questions

Please answer these before I start the refactor:

1. **App name**  
   The project folder is `otlobly`, the package is `mobile`, and the current app title is `Culinare Chat`. Which name should appear in the UI?

   USER NOTE: the app name must be Otlobly (اطلبلي). apply in all places.

2. **Auth method**  
   Do you want email + password only, or also phone OTP? For MVP I recommend email + password only.

   USER NOTE: MVP only

3. **Supabase credentials**  
   Do you have a Supabase project URL and anon key? If yes, I will add them to a config file. If no, I will leave `YOUR_SUPABASE_URL` / `YOUR_SUPABASE_ANON_KEY` placeholders.

4. **Supabase schema**  
   Do you already have tables for menus, orders, and chat messages? If not, I will design a minimal schema (`profiles`, `menus`, `menu_items`, `orders`, `order_items`, `chat_messages`) for you to create in Supabase.

   USER NOTE: do it

5. **First-time onboarding flag**  
   Should `onboarding_seen` be stored locally in `SharedPreferences`, or in the Supabase user profile?

   USER NOTE: locally

6. **Zo suggestion logic**  
   Should the food-matching logic live in Supabase as an Edge Function / RPC now, or is it OK to keep a simple rule-based simulator in the app while we wire up Supabase?

   USER NOTE: keep minimal

7. **Old files**  
   Should I delete the unused feature folders, or just remove them from the router and leave them in the repo?

   USER NOTE: delete them
