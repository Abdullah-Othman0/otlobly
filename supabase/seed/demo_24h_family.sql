-- DEMO DATA: family / sharing dishes for the 8 open-24h demo kitchens
-- (demo_24h.sql), so "عايز وجبة تكفي ٥" finds something at any hour.
-- Not real dishes. Adds rows only; safe to re-run (skips names that exist).

insert into public.menu_items
  (restaurant_id, name, name_ar, description, description_ar, image_url,
   price, category, tags, taste_vector_base)
select
  m.rid::uuid, m.name, m.name_ar, m.description, m.description_ar, '',
  m.price, m.category, m.tags,
  (select coalesce(jsonb_object_agg(t, 1), '{}'::jsonb) from unnest(m.tags) t where t ~ '^[a-z]')
from (values
  ('d0000000-0000-4000-8000-000000000041','Shawarma Family Meal (serves 4-5)','وجبة شاورما عائلية تكفي 4-5','Chicken and beef shawarma, fries, toum, tahini, pickles and saj bread for four to five.','شاورما فراخ ولحمة مع بطاطس وتومية وطحينة ومخلل وعيش صاج، تكفي 4 لـ 5 أفراد.',520,'Family',array['syrian','shawarma','chicken','beef','sharing','family','شاورما','عائلي']),
  ('d0000000-0000-4000-8000-000000000042','Koshary Family Tray (serves 4-5)','صينية كشري عائلي تكفي 4-5','A big tray of koshary with extra crispy onions, tomato sauce and daqqa.','صينية كشري كبيرة بالبصل المقرمش والصلصة والدقة، تكفي 4 لـ 5 أفراد.',280,'Family',array['egyptian','koshary','vegetarian','sharing','family','budget','كشري','عائلي']),
  ('d0000000-0000-4000-8000-000000000042','Hawawshi Family Box (5 pcs)','بوكس حواوشي عائلي 5 قطع','Five spiced hawawshi loaves with tahini and pickles.','5 حواوشي متبل مع طحينة ومخلل.',420,'Family',array['egyptian','hawawshi','beef','spicy','sharing','family','حواوشي','عائلي']),
  ('d0000000-0000-4000-8000-000000000043','Family Pizza Box (2 large)','بوكس بيتزا عائلي 2 لارج','One large margherita and one large pepperoni with garlic bread.','بيتزا مارجريتا لارج وبيتزا بيبروني لارج مع عيش بالتوم.',390,'Family',array['italian','pizza','sharing','family','بيتزا','عائلي']),
  ('d0000000-0000-4000-8000-000000000044','Sushi Party Platter (40 pcs)','طبق سوشي بارتي 40 قطعة','Forty pieces of maki, california and salmon rolls for four to five.','40 قطعة ماكي وكاليفورنيا وسلمون، تكفي 4 لـ 5 أفراد.',950,'Family',array['japanese','asian','sushi','sharing','family','premium','سوشي','عائلي']),
  ('d0000000-0000-4000-8000-000000000045','Chicken Biryani Family Pot (serves 4-5)','حلة برياني فراخ عائلي تكفي 4-5','A family pot of chicken biryani with raita and naan.','حلة برياني فراخ مع رايتا ونان، تكفي 4 لـ 5 أفراد.',620,'Family',array['indian','biryani','chicken','spicy','sharing','family','برياني','عائلي']),
  ('d0000000-0000-4000-8000-000000000046','Seafood Family Platter (serves 4-5)','طبق سي فود عائلي يكفي 4-5','Fried shrimp, calamari, bolti and sayadeya rice for four to five.','جمبري وكاليماري وبلطي مقلي مع رز صيادية، يكفي 4 لـ 5 أفراد.',1100,'Family',array['seafood','shrimp','fish','sharing','family','سمك','عائلي']),
  ('d0000000-0000-4000-8000-000000000047','Burger Family Box (5 burgers + fries)','بوكس برجر عائلي 5 برجر وبطاطس','Five classic beef burgers with two large fries.','5 برجر لحمة كلاسيك مع 2 بطاطس كبيرة.',690,'Family',array['american','burger','beef','sharing','family','برجر','عائلي']),
  ('d0000000-0000-4000-8000-000000000048','Family Mixed Grill (serves 4-5)','مشويات مشكلة عائلي تكفي 4-5','Kofta, kebab, shish tawook and half chicken with rice, tahini and salad.','كفتة وكباب وشيش طاووق ونص فرخة مع رز وطحينة وسلطة، تكفي 4 لـ 5 أفراد.',1250,'Family',array['grill','kofta','kebab','chicken','sharing','family','مشويات','عائلي'])
) as m(rid, name, name_ar, description, description_ar, price, category, tags)
where not exists (
  select 1 from public.menu_items x where x.restaurant_id = m.rid::uuid and x.name = m.name
);
