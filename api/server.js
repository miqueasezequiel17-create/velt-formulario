// VELT · servidor de pagos (Mercado Pago Checkout Pro). Sin dependencias.
// Variables en Render: MP_ACCESS_TOKEN (secreta), SITE_URL (https://velt-agency.onrender.com)
const http=require('http');
const TOKEN=process.env.MP_ACCESS_TOKEN||'';
const SITE=(process.env.SITE_URL||'https://velt-agency.onrender.com').replace(/\/$/,'');
const SELF=(process.env.RENDER_EXTERNAL_URL||'').replace(/\/$/,'');
// Precios fijados en el servidor: el navegador solo manda el id del producto.
const P={
 'ronin-1':['Plan RŌNIN · primer mes',100000],'samurai-1':['Plan SAMURAI · primer mes',200000],'shogun':['Plan SHŌGUN',500000],
 'ronin':['Plan RŌNIN · mensual',150000],'samurai':['Plan SAMURAI · mensual',250000],
 'of-historias':['Oferta: pack historias + reel',45000],'of-carruseles':['Oferta: carruseles x3',48000],'of-perfil':['Oferta: perfil listo',56000],
 'reel':['Reel editado',25000],'reel-motion':['Reel con motion graphics',45000],'video-3d':['Video animado / 3D',120000],
 'carrusel':['Carrusel',20000],'flyer':['Publicación / flyer',15000],'historias':['Historias (pack x5)',30000],
 'guion':['Guion de reel',10000],'subtitulos':['Subtítulos dinámicos',10000],'perfil':['Optimización de perfil',45000],
 'destacadas':['Íconos de destacadas',25000],'calendario':['Calendario mensual',40000],'redes':['Manejo de redes mensual',120000],
 'catalogo':['Catálogo WhatsApp Business',60000],'reporte':['Reporte de resultados',20000],'logo':['Logo',80000],
 'manual':['Manual de marca',150000],'identidad':['Identidad completa',250000],'mediakit':['Media kit para sponsors',50000],
 'landing':['Landing page',250000],'web':['Sitio web completo',450000],'reunion':['Reunión de estrategia',30000],'reunion-extra':['Reunión extra',20000]
};
const hits=new Map();
function limited(ip){const n=Date.now(),a=(hits.get(ip)||[]).filter(t=>n-t<60000);a.push(n);hits.set(ip,a);return a.length>20}
function send(res,code,obj){res.writeHead(code,{'Content-Type':'application/json','Access-Control-Allow-Origin':SITE,'Access-Control-Allow-Methods':'POST,GET,OPTIONS','Access-Control-Allow-Headers':'Content-Type'});res.end(JSON.stringify(obj))}
function body(req){return new Promise(r=>{let d='';req.on('data',c=>{d+=c;if(d.length>4000)req.destroy()});req.on('end',()=>{try{r(JSON.parse(d||'{}'))}catch(e){r({})}})})}
const clean=s=>String(s||'').replace(/[^\p{L}\p{N} .,'-]/gu,'').slice(0,60);
async function mp(path,opt={}){const r=await fetch('https://api.mercadopago.com'+path,{...opt,headers:{'Authorization':'Bearer '+TOKEN,'Content-Type':'application/json',...(opt.headers||{})}});return {ok:r.ok,status:r.status,data:await r.json().catch(()=>({}))}}
http.createServer(async(req,res)=>{
 const u=new URL(req.url,'http://x');
 if(req.method==='OPTIONS')return send(res,204,{});
 if(u.pathname==='/'||u.pathname==='/salud')return send(res,200,{ok:true,mp:!!TOKEN});
 if(u.pathname==='/api/pagar'&&req.method==='POST'){
  const ip=req.headers['x-forwarded-for']||req.socket.remoteAddress;if(limited(ip))return send(res,429,{error:'Demasiados intentos'});
  if(!TOKEN)return send(res,503,{error:'Pagos no configurados'});
  const b=await body(req);const p=P[b.id];if(!p)return send(res,400,{error:'Producto inválido'});
  const nombre=clean(b.nombre),apellido=clean(b.apellido),tel=String(b.tel||'').replace(/\D/g,'').slice(0,15);
  const amt=p[1].toFixed(2),ref=b.id+'_'+Date.now();
  const order={type:'online',processing_mode:'manual',total_amount:amt,external_reference:ref,description:p[0],
   items:[{title:p[0],unit_price:amt,quantity:1}],
   config:{online:{success_url:SITE+'/?pago=ok',failure_url:SITE+'/?pago=error',pending_url:SITE+'/?pago=pendiente',auto_return:'approved'}}};
  console.log('ORDEN',ref,p[0],nombre,apellido,tel);
  const r=await mp('/v1/orders',{method:'POST',body:JSON.stringify(order),headers:{'X-Idempotency-Key':require('crypto').randomUUID()}});
  if(!r.ok){console.log('MP error',r.status,JSON.stringify(r.data).slice(0,300));return send(res,502,{error:'No se pudo crear el pago'})}
  return send(res,200,{url:r.data.checkout_url});
 }
 if(u.pathname==='/api/estado'&&req.method==='GET'){ // el sitio confirma con Mercado Pago, no con lo que dice el navegador
  const id=(u.searchParams.get('payment_id')||'').replace(/\D/g,'');if(!id||!TOKEN)return send(res,400,{error:'Falta pago'});
  const r=await mp('/v1/payments/'+id);if(!r.ok)return send(res,404,{error:'Pago no encontrado'});
  const d=r.data,pk=String(d.external_reference||'').split('_')[0];return send(res,200,{status:d.status,producto:(P[pk]&&P[pk][0])||d.description||'',monto:d.transaction_amount});
 }
 if(u.pathname==='/api/webhook'){ // aviso de Mercado Pago: se verifica consultando el pago
  const b=await body(req);const id=(b&&b.data&&b.data.id)||u.searchParams.get('data.id')||u.searchParams.get('id');
  if(id&&TOKEN){const sid=String(id).replace(/[^\w]/g,'');const r=/^ORD/i.test(sid)?await mp('/v1/orders/'+sid):await mp('/v1/payments/'+sid.replace(/\D/g,''));if(r.ok)console.log('AVISO MP',sid,r.data.status,r.data.status_detail||'',r.data.total_paid_amount||r.data.transaction_amount,r.data.external_reference)}
  res.writeHead(200);return res.end('ok');
 }
 send(res,404,{error:'No encontrado'});
}).listen(process.env.PORT||10000,()=>console.log('VELT pagos listo'));
