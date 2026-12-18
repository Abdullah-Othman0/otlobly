-- DEMO DATA: 8 fictional kitchens in New Cairo that are open 24 hours, one
-- for each cuisine the chat understands (see CUISINES in
-- server/src/modules/chat/agent/mood.ts), so the bot can be tested at any
-- hour. Not real businesses. Every row is is_demo = true. Safe to re-run.
--
-- opens_at = closes_at means open all day (public.is_open_now).
-- Remove before launch with the rest of the demo data (see demo_restaurants.sql).

insert into public.restaurants
  (id, name, name_ar, cuisine, area, location, price_level,
   delivery_radius_km, delivery_fee, min_order, prep_minutes,
   opens_at, closes_at, is_demo)
select
  v.id::uuid, v.name, v.name_ar, v.cuisine, 'New Cairo',
  ST_SetSRID(ST_MakePoint(v.lng, v.lat), 4326)::geography,
  2, 8.0, 20, 0, v.prep, '00:00'::time, '00:00'::time, true
from (values
  ('d0000000-0000-4000-8000-000000000041','Sham 24','شام 24','syrian',30.0040,31.4420,15),
  ('d0000000-0000-4000-8000-000000000042','Masr 24','مصر 24','egyptian',30.0025,31.4450,10),
  ('d0000000-0000-4000-8000-000000000043','Roma 24','روما 24','italian',30.0060,31.4400,20),
  ('d0000000-0000-4000-8000-000000000044','Tokyo 24','طوكيو 24','asian',30.0010,31.4470,20),
  ('d0000000-0000-4000-8000-000000000045','Masala 24','ماسالا 24','indian',30.0075,31.4440,25),
  ('d0000000-0000-4000-8000-000000000046','Bahr 24','بحر 24','seafood',29.9995,31.4500,25),
  ('d0000000-0000-4000-8000-000000000047','Burger 24','برجر 24','american',30.0050,31.4480,15),
  ('d0000000-0000-4000-8000-000000000048','Mashwy 24','مشويات 24','grill',30.0020,31.4390,25)
) as v(id, name, name_ar, cuisine, lat, lng, prep)
on conflict (id) do nothing;

insert into public.menu_items
  (restaurant_id, name, name_ar, description, description_ar, image_url,
   price, category, tags, taste_vector_base)
select
  m.rid::uuid, m.name, m.name_ar, m.description, m.description_ar, '',
  m.price, m.category, m.tags,
  (select coalesce(jsonb_object_agg(t, 1), '{}'::jsonb) from unnest(m.tags) t where t ~ '^[a-z]')
from (values
  -- Sham 24 (Syrian / Levantine)
  ('d0000000-0000-4000-8000-000000000041','Chicken Shawarma Sandwich','ساندوتش شاورما فراخ','Chicken shawarma in saj bread with toum and pickles.','شاورما فراخ في عيش صاج مع توم ومخلل.',85,'Sandwiches',array['syrian','shawarma','chicken','budget','شاورما']),
  ('d0000000-0000-4000-8000-000000000041','Beef Shawarma Plate','طبق شاورما لحمة','Beef shawarma with fries, tahini and garlic sauce.','شاورما لحمة مع بطاطس وطحينة وتومية.',190,'Plates',array['syrian','shawarma','beef','comfort','شاورما']),
  ('d0000000-0000-4000-8000-000000000041','Fried Kibbeh (4 pcs)','كبة مقلية 4 قطع','Bulgur shells stuffed with spiced minced beef and pine nuts.','كبة برغل محشية لحمة مفرومة متبلة وصنوبر.',110,'Mezze',array['syrian','kibbeh','beef','mezze','كبة']),
  ('d0000000-0000-4000-8000-000000000041','Fattoush Salad','سلطة فتوش','Crisp vegetables, fried bread and sumac dressing.','خضار فريش وعيش محمص بتتبيلة السماق.',75,'Salads',array['syrian','fattoush','salad','light','healthy','vegetarian','فتوش']),
  ('d0000000-0000-4000-8000-000000000041','Manakish Zaatar','مناقيش زعتر','Flatbread baked with zaatar and olive oil.','عيش مخبوز بالزعتر وزيت الزيتون.',55,'Bakery',array['syrian','manakish','vegetarian','budget','breakfast','مناقيش']),
  ('d0000000-0000-4000-8000-000000000041','Hummus Fatteh','فتة حمص','Chickpeas, yogurt, toasted bread and pine nuts.','حمص وزبادي وعيش محمص وصنوبر.',95,'Mezze',array['syrian','fatteh','vegetarian','comfort','فتة']),
  -- Masr 24 (Egyptian)
  ('d0000000-0000-4000-8000-000000000042','Koshary Large','كشري كبير','Rice, lentils, pasta, chickpeas, crispy onions and tomato sauce.','رز وعدس ومكرونة وحمص وبصل مقرمش وصلصة.',75,'Mains',array['egyptian','koshary','vegetarian','comfort','budget','كشري']),
  ('d0000000-0000-4000-8000-000000000042','Foul Sandwich','ساندوتش فول','Fava beans with oil and cumin in baladi bread.','فول بالزيت والكمون في عيش بلدي.',20,'Sandwiches',array['egyptian','foul','vegetarian','budget','breakfast','فول']),
  ('d0000000-0000-4000-8000-000000000042','Ta''meya Sandwich','ساندوتش طعمية','Green ta''meya with tahini and salad.','طعمية خضرا مع طحينة وسلطة.',20,'Sandwiches',array['egyptian','taameya','vegetarian','budget','breakfast','طعمية']),
  ('d0000000-0000-4000-8000-000000000042','Hawawshi','حواوشي','Baladi bread stuffed with spiced minced beef, baked crisp.','عيش بلدي محشي لحمة مفرومة متبلة ومحمص.',95,'Mains',array['egyptian','hawawshi','beef','spicy','comfort','حواوشي']),
  ('d0000000-0000-4000-8000-000000000042','Feteer Meshaltet','فطير مشلتت','Flaky layered pastry with honey and old cheese.','فطير طبقات مع عسل وجبنة قديمة.',120,'Bakery',array['egyptian','feteer','comfort','فطير']),
  ('d0000000-0000-4000-8000-000000000042','Molokhia with Chicken','ملوخية بالفراخ','Molokhia with rice and a quarter chicken.','ملوخية مع رز وربع فرخة.',150,'Mains',array['egyptian','molokhia','chicken','comfort','ملوخية']),
  -- Roma 24 (Italian)
  ('d0000000-0000-4000-8000-000000000043','Margherita Pizza','بيتزا مارجريتا','Tomato, mozzarella and basil on a thin crust.','صلصة طماطم وموتزاريلا وريحان على عجينة رفيعة.',160,'Pizza',array['italian','pizza','vegetarian','بيتزا']),
  ('d0000000-0000-4000-8000-000000000043','Pepperoni Pizza','بيتزا بيبروني','Beef pepperoni and mozzarella.','بيبروني لحمة وموتزاريلا.',195,'Pizza',array['italian','pizza','beef','بيتزا']),
  ('d0000000-0000-4000-8000-000000000043','Penne Arrabbiata','بيني أرابياتا','Penne in a spicy tomato and garlic sauce.','مكرونة بيني بصلصة طماطم حراقة وتوم.',140,'Pasta',array['italian','pasta','penne','spicy','vegetarian','باستا']),
  ('d0000000-0000-4000-8000-000000000043','Chicken Fettuccine Alfredo','فيتوتشيني ألفريدو بالفراخ','Fettuccine in cream sauce with grilled chicken.','فيتوتشيني بصوص كريمة وفراخ مشوية.',185,'Pasta',array['italian','pasta','fettuccine','chicken','comfort','باستا']),
  ('d0000000-0000-4000-8000-000000000043','Beef Lasagna','لازانيا لحمة','Layers of pasta, beef ragu and béchamel.','طبقات مكرونة وصوص لحمة وبشاميل.',210,'Pasta',array['italian','lasagna','beef','comfort','لازانيا']),
  ('d0000000-0000-4000-8000-000000000043','Tiramisu','تيراميسو','Coffee-soaked ladyfingers with mascarpone cream.','بسكويت مغموس في القهوة مع كريمة ماسكاربوني.',90,'Desserts',array['italian','tiramisu','dessert','sweet','حلو']),
  -- Tokyo 24 (Asian)
  ('d0000000-0000-4000-8000-000000000044','California Roll (8 pcs)','كاليفورنيا رول 8 قطع','Crab stick, avocado and cucumber.','كابوريا وأفوكادو وخيار.',180,'Sushi',array['japanese','asian','sushi','california','سوشي']),
  ('d0000000-0000-4000-8000-000000000044','Salmon Sushi Set (12 pcs)','طقم سوشي سلمون 12 قطعة','Salmon nigiri and maki.','نيجيري وماكي سلمون.',320,'Sushi',array['japanese','asian','sushi','premium','سوشي']),
  ('d0000000-0000-4000-8000-000000000044','Chicken Teriyaki','فراخ ترياكي','Grilled chicken in teriyaki glaze with rice.','فراخ مشوية بصوص الترياكي مع رز.',190,'Mains',array['japanese','asian','teriyaki','chicken','فراخ']),
  ('d0000000-0000-4000-8000-000000000044','Shrimp Tempura','جمبري تمبورا','Crispy fried shrimp with dipping sauce.','جمبري مقلي مقرمش مع صوص.',240,'Mains',array['japanese','asian','tempura','shrimp','جمبري']),
  ('d0000000-0000-4000-8000-000000000044','Miso Soup','شوربة ميسو','Miso broth with tofu and seaweed.','شوربة ميسو بالتوفو والأعشاب البحرية.',70,'Soups',array['japanese','asian','miso','soup','light','شوربة']),
  ('d0000000-0000-4000-8000-000000000044','Korean Fried Chicken','فراخ كوري مقلية','Crispy chicken in sweet and spicy gochujang glaze.','فراخ مقرمشة بصوص كوري حلو وحراق.',210,'Mains',array['korean','asian','chicken','spicy','فراخ']),
  -- Masala 24 (Indian)
  ('d0000000-0000-4000-8000-000000000045','Butter Chicken','بتر تشيكن','Chicken in a creamy tomato and butter sauce with rice.','فراخ بصوص طماطم وزبدة وكريمة مع رز.',210,'Curries',array['indian','butter chicken','makhani','chicken','comfort','كاري']),
  ('d0000000-0000-4000-8000-000000000045','Chicken Biryani','برياني فراخ','Spiced basmati rice layered with chicken.','رز بسمتي متبل بطبقات فراخ.',200,'Rice',array['indian','biryani','chicken','spicy','برياني']),
  ('d0000000-0000-4000-8000-000000000045','Chicken Tikka Masala','تكا ماسالا فراخ','Grilled chicken tikka in masala sauce.','فراخ تكا مشوية بصوص ماسالا.',215,'Curries',array['indian','tikka','masala','chicken','spicy','كاري']),
  ('d0000000-0000-4000-8000-000000000045','Vegetable Curry','كاري خضار','Mixed vegetables in coconut curry with rice.','خضار مشكل بكاري جوز الهند مع رز.',160,'Curries',array['indian','curry','vegetarian','light','كاري']),
  ('d0000000-0000-4000-8000-000000000045','Garlic Naan','نان بالتوم','Tandoor bread brushed with garlic butter.','عيش تندوري بزبدة التوم.',45,'Sides',array['indian','naan','vegetarian','budget','عيش']),
  ('d0000000-0000-4000-8000-000000000045','Mango Lassi','مانجو لاسي','Yogurt drink blended with mango.','مشروب زبادي بالمانجا.',60,'Drinks',array['indian','lassi','drink','sweet','عصير']),
  -- Bahr 24 (Seafood)
  ('d0000000-0000-4000-8000-000000000046','Grilled Sea Bass','قاروص مشوي','Whole sea bass grilled with rice and salad.','قاروص مشوي كامل مع رز وسلطة.',320,'Seafood',array['seafood','fish','sea bass','grill','healthy','سمك']),
  ('d0000000-0000-4000-8000-000000000046','Fried Shrimp','جمبري مقلي','Breaded shrimp with fries and tartar sauce.','جمبري بانيه مع بطاطس وصوص تارتار.',290,'Seafood',array['seafood','shrimp','comfort','جمبري']),
  ('d0000000-0000-4000-8000-000000000046','Fried Calamari','كاليماري مقلي','Crispy calamari rings with lemon.','حلقات كاليماري مقرمشة بالليمون.',230,'Seafood',array['seafood','calamari','كاليماري']),
  ('d0000000-0000-4000-8000-000000000046','Fish Sayadeya','صيادية سمك','Fish fillet on caramelised onion rice.','فيليه سمك على رز صيادية بالبصل.',240,'Seafood',array['seafood','fish','sayadeya','egyptian','سمك']),
  ('d0000000-0000-4000-8000-000000000046','Fried Bolti','بلطي مقلي','Fried tilapia with tahini and baladi bread.','بلطي مقلي مع طحينة وعيش بلدي.',150,'Seafood',array['seafood','fish','bolti','egyptian','budget','سمك']),
  ('d0000000-0000-4000-8000-000000000046','Seafood Soup','شوربة سي فود','Shrimp, calamari and fish in a tomato broth.','جمبري وكاليماري وسمك في شوربة طماطم.',140,'Soups',array['seafood','soup','shrimp','light','شوربة']),
  -- Burger 24 (American / fast food)
  ('d0000000-0000-4000-8000-000000000047','Classic Beef Burger','برجر لحمة كلاسيك','Beef patty, lettuce, tomato and house sauce.','قطعة لحمة مع خس وطماطم وصوص البيت.',150,'Burgers',array['american','burger','beef','comfort','برجر']),
  ('d0000000-0000-4000-8000-000000000047','Double Cheese Burger','دبل تشيز برجر','Two beef patties with cheddar.','قطعتين لحمة مع شيدر.',210,'Burgers',array['american','burger','beef','cheese','برجر']),
  ('d0000000-0000-4000-8000-000000000047','Fried Chicken Bucket (8 pcs)','باكت فراخ مقلية 8 قطع','Crispy fried chicken for sharing.','فراخ مقلية مقرمشة للعزومة.',380,'Chicken',array['american','fried chicken','chicken','sharing','فراخ']),
  ('d0000000-0000-4000-8000-000000000047','Zinger Sandwich','ساندوتش زنجر','Spicy crispy chicken fillet with mayo.','فيليه فراخ مقرمش حراق مع مايونيز.',120,'Sandwiches',array['american','zinger','chicken','spicy','زنجر']),
  ('d0000000-0000-4000-8000-000000000047','Chicken Strips (5 pcs)','استربس فراخ 5 قطع','Crispy strips with honey mustard.','استربس مقرمشة مع صوص هاني ماستارد.',140,'Chicken',array['american','strips','chicken','فراخ']),
  ('d0000000-0000-4000-8000-000000000047','Loaded Fries','بطاطس لودد','Fries with cheese sauce and jalapeños.','بطاطس بصوص الجبنة وهالبينو.',80,'Sides',array['american','fries','vegetarian','budget','بطاطس']),
  -- Mashwy 24 (Grill)
  ('d0000000-0000-4000-8000-000000000048','Kofta Plate','طبق كفتة','Charcoal kofta with tahini, salad and bread.','كفتة على الفحم مع طحينة وسلطة وعيش.',260,'Grills',array['grill','kofta','beef','egyptian','كفتة','مشويات']),
  ('d0000000-0000-4000-8000-000000000048','Kebab Plate','طبق كباب','Charcoal lamb kebab with grilled vegetables.','كباب ضاني على الفحم مع خضار مشوي.',380,'Grills',array['grill','kebab','beef','premium','كباب','مشويات']),
  ('d0000000-0000-4000-8000-000000000048','Shish Tawook','شيش طاووق','Marinated chicken skewers with garlic sauce and rice.','أسياخ فراخ متبلة مع تومية ورز.',210,'Grills',array['grill','tawook','chicken','healthy','طاووق','مشويات']),
  ('d0000000-0000-4000-8000-000000000048','Lamb Chops','ريش ضاني','Grilled lamb chops with potatoes.','ريش ضاني مشوية مع بطاطس.',520,'Grills',array['grill','lamb chops','premium','ريش','مشويات']),
  ('d0000000-0000-4000-8000-000000000048','Mixed Grill for Two','مشويات مشكلة لفردين','Kofta, kebab and tawook with rice and salads.','كفتة وكباب وطاووق مع رز وسلطات.',650,'Grills',array['grill','kofta','kebab','sharing','مشويات']),
  ('d0000000-0000-4000-8000-000000000048','Grilled Half Chicken','نص فرخة مشوية','Charcoal half chicken with rice and salad.','نص فرخة على الفحم مع رز وسلطة.',230,'Grills',array['grill','chicken','healthy','فراخ','مشوي'])
) as m(rid, name, name_ar, description, description_ar, price, category, tags)
where not exists (
  select 1 from public.menu_items mi where mi.restaurant_id = m.rid::uuid and mi.name = m.name
);
