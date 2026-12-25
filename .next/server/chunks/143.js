"use strict";exports.id=143,exports.ids=[143],exports.modules={27143:(a,b,c)=>{c.a(a,async(a,d)=>{try{c.d(b,{$k:()=>s,BO:()=>z,CI:()=>D,Cc:()=>L,G5:()=>j,IW:()=>p,JF:()=>l,KU:()=>u,M1:()=>m,MV:()=>k,Mq:()=>G,N0:()=>M,Nq:()=>y,Pt:()=>q,WY:()=>w,Wc:()=>t,Z5:()=>A,ZZ:()=>H,Zp:()=>F,c3:()=>E,c5:()=>i,d4:()=>o,fS:()=>r,hD:()=>n,hm:()=>K,if:()=>J,nH:()=>B,qK:()=>v,rp:()=>C,vc:()=>x,yS:()=>I});var e=c(64939),f=c(55386),g=a([e]);e=(g.then?(await g)():g)[0];let N=a=>null==a?0:Number(a),O=null;function h(){let a=function(){let a=(0,f.S)("DATABASE_URL")??(0,f.s)("DATABASE_URL")??"",b=a.match(/postgres(?:ql)?:\/\/[^\s"'<>]+/);return(b?b[0]:a.trim())||void 0}();if(!a)throw Error("NO_DATABASE");return O&&O.url===a||(O={url:a,sql:function(a){let b=new e.Pool({connectionString:a,ssl:{rejectUnauthorized:!1},max:4,idleTimeoutMillis:1e4,connectionTimeoutMillis:1e4}),c=(a,c)=>b.query(a,c).then(a=>a.rows),d=(a,...b)=>{let d=a[0];for(let c=0;c<b.length;c++)d+=`$${c+1}${a[c+1]}`;return c(d,b)};return d.query=(a,b=[])=>c(a,b),d}(a)}),O.sql}let P=a=>({code:a.code,nameAr:a.name_ar,governorate:a.governorate,isActive:a.is_active,launchPhase:a.launch_phase,baseFee:N(a.base_fee),perKmFee:N(a.per_km_fee),minFee:N(a.min_fee),maxFee:N(a.max_fee),courierSharePct:N(a.courier_share_pct),targetCouriers:a.target_couriers});async function i(a=!1){return(await h()`
    SELECT code, name_ar, governorate, is_active, launch_phase, base_fee, per_km_fee,
           min_fee, max_fee, courier_share_pct, target_couriers
      FROM service_zones
     WHERE (${a}::boolean IS NOT TRUE) OR is_active
     ORDER BY launch_phase`).map(P)}async function j(a,b){let c=await h()`
    UPDATE service_zones
       SET is_active  = COALESCE(${b.isActive??null}::boolean, is_active),
           base_fee   = COALESCE(${b.baseFee??null}::numeric, base_fee),
           per_km_fee = COALESCE(${b.perKmFee??null}::numeric, per_km_fee)
     WHERE code = ${a}
     RETURNING code, name_ar, governorate, is_active, launch_phase, base_fee, per_km_fee,
               min_fee, max_fee, courier_share_pct, target_couriers`;return c.length?P(c[0]):null}async function k(a,b){return(await h()`
    SELECT o.id, o.order_number, o.status, o.subtotal, o.delivery_fee, o.total,
           o.distance_km, o.created_at, u.full_name AS customer_name, u.phone AS customer_phone,
           m.slug AS merchant_slug, z.code AS zone_code
      FROM orders o
      JOIN users u ON u.id = o.customer_id
      JOIN merchants m ON m.id = o.merchant_id
      JOIN service_zones z ON z.id = o.zone_id
     WHERE (${a??null}::text IS NULL OR o.status::text = ${a??null})
       AND (${b??null}::text IS NULL OR z.code = ${b??null})
     ORDER BY o.created_at DESC
     LIMIT 200`).map(a=>({id:a.id,orderNumber:a.order_number,customerName:a.customer_name,customerPhone:a.customer_phone,merchantSlug:a.merchant_slug,zoneCode:a.zone_code,status:a.status,subtotal:N(a.subtotal),deliveryFee:N(a.delivery_fee),total:N(a.total),distanceKm:null==a.distance_km?null:N(a.distance_km),createdAt:a.created_at instanceof Date?a.created_at.toISOString():String(a.created_at)}))}async function l(a,b){let c=await h()`
    WITH target AS (
      SELECT id, order_number, status::text AS status FROM orders
       WHERE id::text = ${a} OR order_number = ${a}
       LIMIT 1
    ), updated AS (
      UPDATE orders o SET status = ${b}::order_status
        FROM target t WHERE o.id = t.id
      RETURNING o.id
    ), logged AS (
      INSERT INTO order_status_history (order_id, from_status, to_status)
      SELECT t.id, t.status::order_status, ${b}::order_status FROM target t
      RETURNING order_id
    )
    SELECT t.order_number, t.status AS from_status, ${b}::text AS to_status FROM target t`;return 0===c.length?null:{orderNumber:c[0].order_number,from:c[0].from_status,to:c[0].to_status}}async function m(){let a=(await h()`
    SELECT
      (SELECT count(*) FROM orders WHERE status::text IN
         ('placed','merchant_accepted','preparing','ready_for_pickup','courier_assigned','picked_up')) AS active_orders,
      (SELECT count(*) FROM orders WHERE status::text = 'delivered') AS delivered_orders,
      (SELECT count(*) FROM orders) AS total_orders,
      (SELECT COALESCE(sum(total),0) FROM orders) AS gmv,
      (SELECT count(*) FROM merchants) AS merchants,
      (SELECT count(*) FROM couriers WHERE is_available AND status = 'approved') AS couriers_online,
      (SELECT count(*) FROM service_zones WHERE is_active) AS active_zones`)[0];return{activeOrders:N(a.active_orders),deliveredOrders:N(a.delivered_orders),totalOrders:N(a.total_orders),gmv:N(a.gmv),merchants:N(a.merchants),couriersOnline:N(a.couriers_online),activeZones:N(a.active_zones),currency:"EGP"}}async function n(a){let b=h(),c="personal_shipment"===a.serviceType?"personal_shipment":"merchant_order",d=null;if(a.zoneCode?d=(await b`
      SELECT id, code, name_ar, is_active FROM service_zones WHERE code = ${a.zoneCode}`)[0]??null:a.pickup&&(d=(await b`
      SELECT id, code, name_ar, is_active FROM service_zones
       WHERE id = zone_for_point(${a.pickup.lat}::float8, ${a.pickup.lng}::float8)
       LIMIT 1`)[0]??null),!d)throw Error("NO_ZONE");if(!d.is_active)throw Error(`ZONE_INACTIVE:${d.name_ar}`);let e=a.distanceKm;if(null==e){if(!a.pickup||!a.dropoff)throw Error("NO_DISTANCE");let c=await b`
      SELECT estimate_distance_km(
        ST_SetSRID(ST_MakePoint(${a.pickup.lng}::float8, ${a.pickup.lat}::float8), 4326)::geography,
        ST_SetSRID(ST_MakePoint(${a.dropoff.lng}::float8, ${a.dropoff.lat}::float8), 4326)::geography
      ) AS km`;e=N(c[0].km)}let f=await b`
    SELECT * FROM quote_delivery_fee(${d.id}::uuid, ${e}::numeric, ${c}::service_type)`;if(0===f.length)throw Error("NO_PRICING_RULE");let g=f[0];return{zoneCode:d.code,serviceType:c,distanceKm:N(g.distance_km),fee:N(g.fee),courierShare:N(g.courier_share),currency:"EGP",withinCoverage:!0,source:"postgres-function"}}async function o(){return(await h()`
    SELECT id, name_ar, slug, icon, sort_order FROM merchant_categories
     WHERE is_active ORDER BY sort_order`).map(a=>({id:a.id,nameAr:a.name_ar,slug:a.slug,icon:a.icon}))}async function p(a,b){return(await h()`
    SELECT m.id, m.name_ar, m.slug, m.phone, m.is_open, m.rating_avg, m.rating_count,
           m.description, c.slug AS category_slug, c.name_ar AS category_name, z.code AS zone_code,
           ST_Y(m.geom::geometry) AS lat, ST_X(m.geom::geometry) AS lng
      FROM merchants m
      LEFT JOIN merchant_categories c ON c.id = m.category_id
      LEFT JOIN service_zones z ON z.id = m.zone_id
     WHERE m.status = 'active'
       AND (${a??null}::text IS NULL OR z.code = ${a??null})
       AND (${b??null}::text IS NULL OR c.slug = ${b??null})
     ORDER BY m.is_open DESC, m.rating_avg DESC`).map(a=>({id:a.id,nameAr:a.name_ar,slug:a.slug,phone:a.phone,isOpen:a.is_open,rating:N(a.rating_avg),ratingCount:N(a.rating_count),description:a.description,categorySlug:a.category_slug,categoryName:a.category_name,zoneCode:a.zone_code,lat:N(a.lat),lng:N(a.lng)}))}async function q(a){return(await h()`
    SELECT p.id, p.name_ar, p.description, p.base_price, p.image_url,
           v.id AS variant_id, v.name_ar AS variant_name, v.price AS variant_price,
           i.quantity
      FROM products p
      JOIN merchants m ON m.id = p.merchant_id
      LEFT JOIN product_variants v ON v.product_id = p.id AND v.is_active
      LEFT JOIN inventory i ON i.variant_id = v.id
     WHERE m.slug = ${a} AND p.is_active
     ORDER BY p.sort_order, p.name_ar`).map(a=>({id:a.id,nameAr:a.name_ar,description:a.description,price:N(a.variant_price??a.base_price),imageUrl:a.image_url,variantId:a.variant_id,variantName:a.variant_name,stock:null==a.quantity?null:N(a.quantity)}))}async function r(a){let b=h(),c=(a.items??[]).filter(a=>a&&a.productId&&a.quantity>0);if(0===c.length)throw Error("NO_ITEMS");let d=await b`
    SELECT m.id, m.zone_id, m.name_ar, m.geom AS merchant_geom
      FROM merchants m WHERE m.slug = ${a.merchantSlug} AND m.status = 'active' LIMIT 1`;if(0===d.length)throw Error("NO_MERCHANT");let e=d[0],f=await b`
    SELECT u.id, a.id AS address_id
      FROM users u
      LEFT JOIN user_addresses a ON a.user_id = u.id AND a.is_default
     WHERE u.role = 'customer' AND u.deleted_at IS NULL
     ORDER BY u.created_at LIMIT 1`;if(0===f.length)throw Error("NO_CUSTOMER");let g=f[0],i=0,j=[];for(let a of c){let c=await b`
      SELECT p.id, p.name_ar, COALESCE(v.price, p.base_price) AS price
        FROM products p
        LEFT JOIN product_variants v ON v.product_id = p.id AND v.is_active
       WHERE p.id = ${a.productId}::uuid AND p.merchant_id = ${e.id}::uuid
       LIMIT 1`;if(0===c.length)throw Error(`NO_PRODUCT:${a.productId}`);let d=N(c[0].price);i+=d*a.quantity,j.push({productId:c[0].id,name:c[0].name_ar,unitPrice:d,quantity:a.quantity})}let k=a.address?.lat??29.9625,l=a.address?.lng??31.2585,m=await b`
    SELECT estimate_distance_km(
      ${e.merchant_geom}::geography,
      ST_SetSRID(ST_MakePoint(${l}::float8, ${k}::float8), 4326)::geography) AS km`,n=N(m[0].km),o=await b`
    SELECT * FROM quote_delivery_fee(${e.zone_id}::uuid, ${n}::numeric, 'merchant_order'::service_type)`;if(0===o.length)throw Error("NO_PRICING_RULE");let p=N(o[0].fee),q=Math.round((i+p)*100)/100,r=g.address_id;r||(r=(await b`
      INSERT INTO user_addresses (user_id, label, line1, area, city, governorate, geom, is_default)
      VALUES (${g.id}::uuid, ${a.address?.label??"البيت"},
              ${a.address?.line1??"عنوان تجريبي"},
              'المعادي', 'القاهرة', 'القاهرة',
              ST_SetSRID(ST_MakePoint(${l}::float8, ${k}::float8), 4326)::geography, true)
      RETURNING id`)[0].id);let s=(await b`
    INSERT INTO orders (customer_id, merchant_id, zone_id, address_id, status, payment_method,
                        subtotal, delivery_fee, total, distance_km, notes)
    VALUES (${g.id}::uuid, ${e.id}::uuid, ${e.zone_id}::uuid,
            ${r}::uuid, 'placed', 'cash_on_delivery',
            ${i}::numeric, ${p}::numeric, ${q}::numeric,
            ${n}::numeric, ${a.note??null})
    RETURNING id, order_number, status, subtotal, delivery_fee, total, distance_km, created_at`)[0];for(let a of j)await b`
      INSERT INTO order_items (order_id, product_id, name_snapshot, unit_price, quantity, line_total)
      VALUES (${s.id}::uuid, ${a.productId}::uuid, ${a.name},
              ${a.unitPrice}::numeric, ${a.quantity}::int, ${a.unitPrice*a.quantity}::numeric)`;return await b`
    INSERT INTO order_status_history (order_id, from_status, to_status, note)
    VALUES (${s.id}::uuid, NULL, 'placed', 'أنشأ الطلب من تطبيق العميل')`,{id:s.id,orderNumber:s.order_number,status:s.status,subtotal:N(s.subtotal),deliveryFee:N(s.delivery_fee),total:N(s.total),distanceKm:N(s.distance_km),merchantName:e.name_ar,items:j}}async function s(a,b){let c=h(),d=b?await c`SELECT id FROM couriers WHERE user_id = (SELECT id FROM users WHERE phone = ${b}) LIMIT 1`:await c`SELECT id FROM couriers WHERE status = 'approved' ORDER BY is_available DESC LIMIT 1`;if(0===d.length)throw Error("NO_COURIER");let e=d[0].id,f=String(Math.floor(1e3+9e3*Math.random())),g=await c`
    WITH target AS (
      SELECT id, status::text AS status FROM orders WHERE order_number = ${a} LIMIT 1
    ), upd AS (
      UPDATE orders o SET status = 'courier_assigned', courier_id = ${e}::uuid,
             delivery_otp = ${f}
        FROM target t WHERE o.id = t.id
      RETURNING o.id, o.order_number
    ), hist AS (
      INSERT INTO order_status_history (order_id, from_status, to_status, note)
      SELECT t.id, t.status::order_status, 'courier_assigned', 'قبل الطلب مندوب' FROM target t
      RETURNING order_id
    )
    SELECT id, order_number FROM upd`;if(0===g.length)throw Error("NO_ORDER");try{await c`
      INSERT INTO delivery_assignments (courier_id, order_id, assignment_type, status, responded_at)
      VALUES (${e}::uuid, ${g[0].id}::uuid, 'merchant_order', 'accepted', now())`}catch(a){}return{orderNumber:g[0].order_number,status:"courier_assigned",deliveryOtp:f}}async function t(a,b){let c=h(),d=await c`
    WITH target AS (
      SELECT id, status::text AS status, delivery_otp FROM orders WHERE order_number = ${a} LIMIT 1
    ), upd AS (
      UPDATE orders o SET status = 'delivered', delivered_at = now()
        FROM target t WHERE o.id = t.id AND t.delivery_otp = ${b}
      RETURNING o.id
    ), hist AS (
      INSERT INTO order_status_history (order_id, from_status, to_status, note)
      SELECT t.id, t.status::order_status, 'delivered', 'تأكيد التسليم بكود OTP' FROM target t
      RETURNING order_id
    )
    SELECT (SELECT count(*) FROM upd) AS updated`;if(0===N(d[0].updated))throw Error("BAD_OTP");return{orderNumber:a,status:"delivered"}}async function u(a){let b=h(),c=await b`
    SELECT o.id, o.order_number, o.status, o.subtotal, o.delivery_fee, o.total, o.distance_km,
           o.created_at, o.delivery_otp, m.name_ar AS merchant_name, m.slug AS merchant_slug,
           z.code AS zone_code
      FROM orders o
      JOIN merchants m ON m.id = o.merchant_id
      JOIN service_zones z ON z.id = o.zone_id
     WHERE o.order_number = ${a} OR o.id::text = ${a}
     LIMIT 1`;if(0===c.length)return null;let d=c[0],e=await b`
    SELECT name_snapshot, unit_price, quantity, line_total FROM order_items WHERE order_id = ${d.id}::uuid`;return{id:d.id,orderNumber:d.order_number,status:d.status,merchantName:d.merchant_name,merchantSlug:d.merchant_slug,zoneCode:d.zone_code,subtotal:N(d.subtotal),deliveryFee:N(d.delivery_fee),total:N(d.total),distanceKm:N(d.distance_km),createdAt:String(d.created_at),deliveryOtp:d.delivery_otp,items:e.map(a=>({name:a.name_snapshot,unitPrice:N(a.unit_price),quantity:N(a.quantity),lineTotal:N(a.line_total)}))}}async function v(a){return(await h()`
    SELECT p.id, p.name_ar, p.description, p.base_price, p.image_url, p.is_active,
           COALESCE(i.quantity, 0) AS stock
      FROM products p
      JOIN merchants m ON m.id = p.merchant_id
      LEFT JOIN product_variants v ON v.product_id = p.id
      LEFT JOIN inventory i ON i.variant_id = v.id
     WHERE m.slug = ${a}
     ORDER BY p.created_at DESC`).map(a=>({id:a.id,nameAr:a.name_ar,description:a.description,price:N(a.base_price),imageUrl:a.image_url,isActive:a.is_active,stock:N(a.stock)}))}async function w(a){let b=h(),c=(a.nameAr??"").trim(),d=Number(a.price);if(!c)throw Error("NO_NAME");if(!Number.isFinite(d)||d<=0)throw Error("BAD_PRICE");let e=await b`SELECT id FROM merchants WHERE slug = ${a.merchantSlug} LIMIT 1`;if(0===e.length)throw Error("NO_MERCHANT");let f=(await b`
    INSERT INTO products (merchant_id, name_ar, description, image_url, base_price)
    VALUES (${e[0].id}::uuid, ${c}, ${a.description??null}, ${a.imageUrl??null},
            ${d}::numeric)
    RETURNING id, name_ar, base_price, image_url, is_active`)[0];return{id:f.id,nameAr:f.name_ar,price:N(f.base_price),imageUrl:f.image_url,isActive:f.is_active}}async function x(a,b){let c=await h()`
    UPDATE products SET
      name_ar = COALESCE(${b.nameAr??null}::text, name_ar),
      base_price = COALESCE(${b.price??null}::numeric, base_price),
      image_url = COALESCE(${b.imageUrl??null}::text, image_url),
      is_active = COALESCE(${b.isActive??null}::boolean, is_active)
    WHERE id = ${a}::uuid
    RETURNING id, name_ar, base_price, image_url, is_active`;if(0===c.length)throw Error("NO_PRODUCT");let d=c[0];return{id:d.id,nameAr:d.name_ar,price:N(d.base_price),imageUrl:d.image_url,isActive:d.is_active}}async function y(a){return(await h()`
    SELECT m.id, m.name_ar, m.slug, m.phone, m.status, m.is_open, m.commission_pct,
           m.rating_avg, m.rating_count, m.area, m.governorate, m.created_at,
           c.name_ar AS category_name, z.code AS zone_code,
           (SELECT count(*) FROM products p WHERE p.merchant_id = m.id) AS products_count,
           (SELECT count(*) FROM orders o WHERE o.merchant_id = m.id) AS orders_count
      FROM merchants m
      LEFT JOIN merchant_categories c ON c.id = m.category_id
      LEFT JOIN service_zones z ON z.id = m.zone_id
     WHERE (${a??null}::text IS NULL OR m.status = ${a??null}::merchant_status)
     ORDER BY (m.status = 'pending') DESC, m.created_at DESC`).map(a=>({id:a.id,nameAr:a.name_ar,slug:a.slug,phone:a.phone,status:a.status,isOpen:a.is_open,commissionPct:N(a.commission_pct),rating:N(a.rating_avg),ratingCount:N(a.rating_count),area:a.area,governorate:a.governorate,categoryName:a.category_name,zoneCode:a.zone_code,productsCount:N(a.products_count),ordersCount:N(a.orders_count),createdAt:a.created_at}))}async function z(a,b){let c=await h()`
    UPDATE merchants SET status = ${b}::merchant_status,
           is_open = CASE WHEN ${b} = 'active' THEN is_open ELSE false END
     WHERE id = ${a}::uuid
     RETURNING id, name_ar, status`;if(0===c.length)throw Error("NO_MERCHANT");return{id:c[0].id,nameAr:c[0].name_ar,status:c[0].status}}async function A(a,b){let c=await h()`
    UPDATE merchants SET is_open = ${b}::boolean WHERE id = ${a}::uuid
    RETURNING id, name_ar, is_open`;if(0===c.length)throw Error("NO_MERCHANT");return{id:c[0].id,isOpen:c[0].is_open}}let Q={ا:"a",أ:"a",إ:"e",آ:"a",ب:"b",ت:"t",ث:"th",ج:"g",ح:"h",خ:"kh",د:"d",ذ:"z",ر:"r",ز:"z",س:"s",ش:"sh",ص:"s",ض:"d",ط:"t",ظ:"z",ع:"a",غ:"gh",ف:"f",ق:"q",ك:"k",ل:"l",م:"m",ن:"n",ه:"h",و:"w",ي:"y",ى:"a",ة:"a",ء:"",ئ:"e",ؤ:"o"," ":"-"};async function B(a){let b=h(),c=(a.nameAr??"").trim(),d=(a.phone??"").trim(),e=(a.ownerName??"").trim();if(c.length<3)throw Error("BAD_NAME");if(!/^\+?\d{8,15}$/.test(d))throw Error("BAD_PHONE");let f=c.split("").map(a=>void 0!==Q[a]?Q[a]:a).join("").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"").slice(0,60);f||(f="store"),(await b`SELECT 1 FROM merchants WHERE slug = ${f} LIMIT 1`).length>0&&(f=`${f}-${Math.random().toString(36).slice(2,6)}`);let g=await b`
    SELECT id FROM merchant_categories
     WHERE (${a.categorySlug??null}::text IS NOT NULL AND slug = ${a.categorySlug??null})
        OR (${a.categorySlug??null}::text IS NULL)
     ORDER BY sort_order LIMIT 1`,i=await b`SELECT id FROM service_zones WHERE is_active ORDER BY launch_phase LIMIT 1`,j=await b`
    INSERT INTO users (phone, full_name, role, status, phone_verified_at)
    VALUES (${d}, ${e||c}, 'merchant', 'active', now())
    ON CONFLICT (phone) DO UPDATE SET role = 'merchant', updated_at = now()
    RETURNING id`,k=Number.isFinite(a.lat)?a.lat:30.0444,l=Number.isFinite(a.lng)?a.lng:31.2357,m=await b`
    INSERT INTO merchants (owner_user_id, category_id, name_ar, slug, phone, description,
                           address_line, area, governorate, geom, zone_id, status, is_open)
    VALUES (${j[0].id}::uuid, ${g[0]?.id??null}::uuid, ${c}, ${f}, ${d},
            ${a.description??null}, ${a.addressLine??null}, ${a.area??null},
            ${a.governorate??"الجيزة"},
            ST_SetSRID(ST_MakePoint(${l}, ${k}), 4326)::geography,
            ${i[0]?.id??null}::uuid, 'pending', false)
    RETURNING id, name_ar, slug, status, created_at`;return{id:m[0].id,nameAr:m[0].name_ar,slug:m[0].slug,status:m[0].status,createdAt:m[0].created_at}}async function C(a){return(await h()`
    SELECT c.id, u.full_name, u.phone, c.status, c.is_available, c.rating_avg, c.rating_count,
           c.total_deliveries, c.national_id, c.license_number, c.approved_at, c.created_at,
           z.code AS zone_code,
           (SELECT vt.type FROM courier_vehicles vt WHERE vt.courier_id = c.id LIMIT 1) AS vehicle,
           (SELECT count(*) FROM delivery_assignments da WHERE da.courier_id = c.id) AS assignments
      FROM couriers c
      JOIN users u ON u.id = c.user_id
      LEFT JOIN service_zones z ON z.id = c.current_zone_id
     WHERE (${a??null}::text IS NULL OR c.status = ${a??null}::courier_status)
     ORDER BY (c.status = 'pending') DESC, c.total_deliveries DESC`).map(a=>({id:a.id,fullName:a.full_name,phone:a.phone,status:a.status,isAvailable:a.is_available,rating:N(a.rating_avg),ratingCount:N(a.rating_count),totalDeliveries:N(a.total_deliveries),nationalId:a.national_id,licenseNumber:a.license_number,zoneCode:a.zone_code,vehicle:a.vehicle,assignments:N(a.assignments),approvedAt:a.approved_at,createdAt:a.created_at}))}async function D(a,b){let c=await h()`
    UPDATE couriers SET status = ${b}::courier_status,
           approved_at = CASE WHEN ${b} = 'approved' THEN now() ELSE approved_at END,
           is_available = CASE WHEN ${b} = 'approved' THEN is_available ELSE false END
     WHERE id = ${a}::uuid
     RETURNING id, status`;if(0===c.length)throw Error("NO_COURIER");return{id:c[0].id,status:c[0].status}}async function E(a){return(await h()`
    SELECT s.id, s.shipment_number, s.status, s.parcel_description, s.parcel_size,
           s.delivery_fee, s.distance_km, s.created_at, s.delivered_at,
           u.full_name AS customer_name, u.phone AS customer_phone,
           z.code AS zone_code
      FROM personal_shipments s
      JOIN users u ON u.id = s.customer_id
      LEFT JOIN service_zones z ON z.id = s.zone_id
     WHERE (${a??null}::text IS NULL OR s.status = ${a??null}::shipment_status)
     ORDER BY s.created_at DESC LIMIT 100`).map(a=>({id:a.id,shipmentNumber:a.shipment_number,status:a.status,parcelDescription:a.parcel_description,parcelSize:a.parcel_size,fee:N(a.delivery_fee),distanceKm:null==a.distance_km?null:N(a.distance_km),customerName:a.customer_name,customerPhone:a.customer_phone,zoneCode:a.zone_code,createdAt:a.created_at,deliveredAt:a.delivered_at}))}async function F(a){return(await h()`
    SELECT c.id, c.category, c.subject, c.body, c.status, c.priority, c.resolution_note,
           c.created_at, c.resolved_at,
           u.full_name AS by_name, u.phone AS by_phone,
           o.order_number
      FROM complaints c
      JOIN users u ON u.id = c.raised_by_user_id
      LEFT JOIN orders o ON o.id = c.order_id
     WHERE (${a??null}::text IS NULL OR c.status = ${a??null}::complaint_status)
     ORDER BY (c.status = 'open') DESC, c.priority ASC, c.created_at DESC LIMIT 100`).map(a=>({id:a.id,category:a.category,subject:a.subject,body:a.body,status:a.status,priority:N(a.priority),resolutionNote:a.resolution_note,byName:a.by_name,byPhone:a.by_phone,orderNumber:a.order_number,createdAt:a.created_at,resolvedAt:a.resolved_at}))}async function G(a,b,c){let d=await h()`
    UPDATE complaints SET status = ${b}::complaint_status,
           resolution_note = COALESCE(${c??null}::text, resolution_note),
           resolved_at = CASE WHEN ${b} IN ('resolved','rejected') THEN now() ELSE NULL END
     WHERE id = ${a}::uuid
     RETURNING id, status`;if(0===d.length)throw Error("NO_COMPLAINT");return{id:d[0].id,status:d[0].status}}async function H(a){return(await h()`
    SELECT u.id, u.full_name, u.phone, u.email, u.role, u.status, u.created_at, u.last_login_at,
           (SELECT count(*) FROM orders o WHERE o.customer_id = u.id) AS orders_count
      FROM users u
     WHERE u.deleted_at IS NULL
       AND (${a??null}::text IS NULL OR u.role = ${a??null}::user_role)
     ORDER BY u.created_at DESC LIMIT 200`).map(a=>({id:a.id,fullName:a.full_name,phone:a.phone,email:a.email,role:a.role,status:a.status,ordersCount:N(a.orders_count),createdAt:a.created_at,lastLoginAt:a.last_login_at}))}async function I(a,b){let c=await h()`
    UPDATE users SET role = ${b}::user_role WHERE id = ${a}::uuid RETURNING id, role`;if(0===c.length)throw Error("NO_USER");return{id:c[0].id,role:c[0].role}}async function J(a,b){let c=await h()`
    UPDATE users SET status = ${b}::account_status WHERE id = ${a}::uuid RETURNING id, status`;if(0===c.length)throw Error("NO_USER");return{id:c[0].id,status:c[0].status}}async function K(){let a=h(),b=await a`
    SELECT status::text AS status, count(*) AS n, COALESCE(sum(total),0) AS gmv
      FROM orders GROUP BY status ORDER BY n DESC`,c=await a`
    SELECT z.code, z.name_ar,
           count(o.id) AS orders,
           COALESCE(sum(o.total),0) AS gmv,
           COALESCE(avg(o.total),0) AS avg_order
      FROM service_zones z
      LEFT JOIN orders o ON o.zone_id = z.id
     GROUP BY z.code, z.name_ar, z.launch_phase ORDER BY z.launch_phase`,d=await a`
    SELECT m.name_ar, m.slug, count(o.id) AS orders, COALESCE(sum(o.total),0) AS gmv
      FROM merchants m LEFT JOIN orders o ON o.merchant_id = m.id
     GROUP BY m.id, m.name_ar, m.slug ORDER BY gmv DESC LIMIT 5`,e=await a`
    SELECT u.full_name, c.status, c.total_deliveries, c.rating_avg
      FROM couriers c JOIN users u ON u.id = c.user_id
     ORDER BY c.total_deliveries DESC LIMIT 5`,f=(await a`
    SELECT
      (SELECT count(*) FROM orders) AS orders_total,
      (SELECT COALESCE(sum(total),0) FROM orders WHERE status = 'delivered') AS delivered_gmv,
      (SELECT count(*) FROM orders WHERE status = 'delivered') AS delivered_count,
      (SELECT count(*) FROM orders WHERE status IN ('cancelled_by_customer','cancelled_by_merchant','cancelled_by_admin')) AS cancelled_count,
      (SELECT count(*) FROM merchants WHERE status = 'active') AS active_merchants,
      (SELECT count(*) FROM merchants WHERE status = 'pending') AS pending_merchants,
      (SELECT count(*) FROM couriers WHERE status = 'approved') AS approved_couriers,
      (SELECT count(*) FROM complaints WHERE status = 'open') AS open_complaints,
      (SELECT COALESCE(sum(amount),0) FROM commissions) AS commission_total`)[0];return{totals:{ordersTotal:N(f.orders_total),deliveredCount:N(f.delivered_count),deliveredGmv:N(f.delivered_gmv),cancelledCount:N(f.cancelled_count),activeMerchants:N(f.active_merchants),pendingMerchants:N(f.pending_merchants),approvedCouriers:N(f.approved_couriers),openComplaints:N(f.open_complaints),commissionTotal:N(f.commission_total)},byStatus:b.map(a=>({status:a.status,count:N(a.n),gmv:N(a.gmv)})),byZone:c.map(a=>({code:a.code,nameAr:a.name_ar,orders:N(a.orders),gmv:N(a.gmv),avgOrder:N(a.avg_order)})),topMerchants:d.map(a=>({nameAr:a.name_ar,slug:a.slug,orders:N(a.orders),gmv:N(a.gmv)})),couriers:e.map(a=>({fullName:a.full_name,status:a.status,totalDeliveries:N(a.total_deliveries),rating:N(a.rating_avg)}))}}async function L(a){let b=h(),c=await b`
    SELECT o.order_number, o.status, o.total, o.delivery_fee,
           m.name_ar AS merchant_name, m.phone AS merchant_phone,
           ST_Y(m.geom::geometry) AS merchant_lat, ST_X(m.geom::geometry) AS merchant_lng,
           u.full_name AS courier_name, u.phone AS courier_phone,
           cl.lat AS courier_lat, cl.lng AS courier_lng, cl.recorded_at AS courier_at
      FROM orders o
      JOIN merchants m ON m.id = o.merchant_id
      LEFT JOIN delivery_assignments da ON da.order_id = o.id
      LEFT JOIN couriers c ON c.id = da.courier_id
      LEFT JOIN users u ON u.id = c.user_id
      LEFT JOIN LATERAL (
        SELECT ST_Y(l.geom::geometry) AS lat, ST_X(l.geom::geometry) AS lng, l.recorded_at
          FROM courier_locations l
         WHERE l.courier_id = c.id
         ORDER BY l.recorded_at DESC LIMIT 1
      ) cl ON true
     WHERE o.order_number = ${a}
     LIMIT 1`;if(0===c.length)throw Error("NO_ORDER");let d=c[0],e=await b`
    SELECT h.to_status AS status, h.created_at, h.note
      FROM order_status_history h
      JOIN orders o ON o.id = h.order_id
     WHERE o.order_number = ${a}
     ORDER BY h.created_at ASC`;return{orderNumber:d.order_number,status:d.status,total:N(d.total),deliveryFee:N(d.delivery_fee),merchant:{name:d.merchant_name,phone:d.merchant_phone,lat:N(d.merchant_lat),lng:N(d.merchant_lng)},courier:d.courier_name?{name:d.courier_name,phone:d.courier_phone,lat:null==d.courier_lat?null:N(d.courier_lat),lng:null==d.courier_lng?null:N(d.courier_lng),locatedAt:d.courier_at??null}:null,history:e.map(a=>({status:a.status,at:a.created_at,note:a.note}))}}async function M(a){let b=h(),c=await b`
    SELECT c.id FROM couriers c JOIN users u ON u.id = c.user_id
     WHERE u.phone = ${a.courierPhone} LIMIT 1`;if(0===c.length)throw Error("NO_COURIER");let d=c[0].id,e=Number(a.lat),f=Number(a.lng);if(!Number.isFinite(e)||!Number.isFinite(f)||Math.abs(e)>90||Math.abs(f)>180)throw Error("BAD_POINT");let g=await b`
    SELECT da.id AS assignment_id, o.order_number
      FROM delivery_assignments da
      JOIN orders o ON o.id = da.order_id
     WHERE da.courier_id = ${d}::uuid
       AND da.status IN ('accepted', 'picked_up')
       AND o.status IN ('courier_assigned', 'picked_up')
     ORDER BY da.created_at DESC LIMIT 1`;return await b`
    INSERT INTO courier_locations (courier_id, delivery_assignment_id, geom, accuracy_m, recorded_at)
    VALUES (${d}::uuid, ${g[0]?.assignment_id??null}::uuid,
            ST_SetSRID(ST_MakePoint(${f}, ${e}), 4326)::geography,
            ${a.accuracyM??null}, now())`,{courierId:d,lat:e,lng:f,orderNumber:g[0]?.order_number??null,recordedAt:new Date().toISOString()}}d()}catch(a){d(a)}})},55386:(a,b,c)=>{c.d(b,{S:()=>h,s:()=>i});var d=c(73024),e=c.n(d),f=c(76760),g=c.n(f);function h(a){try{for(let b of e().readFileSync(g().join(process.cwd(),".env.production"),"utf8").split("\n")){let c=b.match(/^\s*([A-Z0-9_]+)\s*=\s*(.+?)\s*$/);if(c&&c[1]===a&&c[2].trim())return c[2].trim()}}catch{}}function i(a){let b=process.env[a];return b&&b.trim()?b.trim():h(a)}}};