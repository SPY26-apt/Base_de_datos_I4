/* Modelo independiente de la interfaz. Cada operación valida una copia antes de guardarla. */
(function(root){
'use strict';
const copy=x=>JSON.parse(JSON.stringify(x));
const key='mr5_pages_datos_v1';
function apply(state, action, fields) {
 const d=copy(state), all=k=>Array.isArray(fields[k])?fields[k]:[fields[k]], get=k=>String(fields[k]??'').trim();
 const fail=m=>{throw Error(m);};
 const integer=(v,min=1)=>{const n=Number(v);if(!Number.isSafeInteger(n)||n<min)fail('Cantidad o identificador no válido.');return n;};
 const money=v=>{const n=Number(v);if(!Number.isFinite(n)||n<=0||n>99999999)fail('El precio debe ser mayor a cero.');return Math.round(n*100)/100;};
 const find=(t,id)=>d[t].find(r=>r['id_'+t.toLowerCase()]===Number(id))||fail('El registro ya no existe.');
 const next=t=>{d.secuencias??={};return d.secuencias[t]=Math.max(d.secuencias[t]||0,...d[t].map(r=>r['id_'+t.toLowerCase()]||0))+1;};
 const stock=(s,p)=>{let r=d.INVENTARIO.find(r=>r.id_sucursal===s&&r.id_producto===p);if(!r){r={id_sucursal:s,id_producto:p,stock:0};d.INVENTARIO.push(r);}return r;};
 let receipt=null, client=null;
 if(action==='registrar_venta'){
  const s=find('SUCURSAL',get('id_sucursal')), e=find('EMPLEADO',get('id_empleado')), c=find('CLIENTE',get('id_cliente'));
  if(e.id_sucursal!==s.id_sucursal)fail('El empleado debe pertenecer a la sucursal.');
  const method=get('metodo_pago');if(!['QR','EFECTIVO'].includes(method))fail('Selecciona un método de pago.');
  const ids=all('id_producto[]'), qty=all('cantidad[]'), items=new Map();
  if(!ids.length||ids.length!==qty.length)fail('Agrega productos a la venta.');
  ids.forEach((id,i)=>{const p=find('PRODUCTO',id), n=integer(qty[i]);items.set(p.id_producto,(items.get(p.id_producto)||0)+n);});
  items.forEach((n,p)=>{if(stock(s.id_sucursal,p).stock<n)fail('Stock insuficiente para '+find('PRODUCTO',p).nombre);});
  receipt=next('VENTA');
  d.VENTA.push({id_venta:receipt,id_sucursal:s.id_sucursal,id_empleado:e.id_empleado,id_cliente:c.id_cliente,metodo_pago:method,fecha_hora:new Date().toISOString()});
  items.forEach((n,p)=>{stock(s.id_sucursal,p).stock-=n;d.DETALLE_VENTA.push({id_venta:receipt,id_producto:p,cantidad:n,precio_unitario:find('PRODUCTO',p).precio});});
 }else if(action==='eliminar_venta'){
  const v=find('VENTA',get('id_venta'));
  d.DETALLE_VENTA.filter(i=>i.id_venta===v.id_venta).forEach(i=>stock(v.id_sucursal,i.id_producto).stock+=i.cantidad);
  d.DETALLE_VENTA=d.DETALLE_VENTA.filter(i=>i.id_venta!==v.id_venta);d.VENTA=d.VENTA.filter(i=>i!==v);
 }else if(action==='reponer_stock'){
  const s=find('SUCURSAL',get('id_sucursal')),p=find('PRODUCTO',get('id_producto'));
  stock(s.id_sucursal,p.id_producto).stock+=integer(get('cantidad'));
 }else if(action==='actualizar_precio'){
  find('PRODUCTO',get('id_producto')).precio=money(get('nuevo_precio'));
 }else{
  const match=/^(nuevo|nueva|editar|eliminar)_(producto|cliente|sucursal|empleado|proveedor|categoria)$/.exec(action);
  if(!match)fail('Esta operación no está disponible en la demostración.');
  const [,op,type]=match,t=type.toUpperCase(),idkey='id_'+type;
  const existing=op==='editar'||op==='eliminar'?find(t,get(idkey)):null;
  if(op==='eliminar'){
   const id=existing[idkey],refs={producto:[['DETALLE_VENTA','id_producto']],cliente:[['VENTA','id_cliente']],empleado:[['VENTA','id_empleado']],sucursal:[['VENTA','id_sucursal'],['EMPLEADO','id_sucursal']],proveedor:[['PRODUCTO','id_proveedor']],categoria:[['PRODUCTO','id_categoria']]};
   if(refs[type].some(([tb,k])=>d[tb].some(r=>r[k]===id)))fail('No se puede eliminar: tiene registros relacionados.');
   if(type==='sucursal'&&d.INVENTARIO.some(r=>r.id_sucursal===id&&r.stock>0))fail('La sucursal todavía tiene stock.');
   d[t]=d[t].filter(r=>r!==existing);
   if(['producto','sucursal'].includes(type))d.INVENTARIO=d.INVENTARIO.filter(r=>r[idkey]!==id);
  }else{
   const nombre=get('nombre');if(!nombre)fail('El nombre es obligatorio.');if(nombre.length>150)fail('El nombre es demasiado largo.');
   const r=existing||{[idkey]:next(t)};r.nombre=nombre;
   const extra={producto:['codigo_barras'],cliente:[],sucursal:['direccion','telefono'],empleado:['cargo'],proveedor:['telefono'],categoria:['descripcion']}[type];extra.forEach(k=>r[k]=get(k));
   if(type==='producto'){
    r.precio=money(get('precio'));r.id_categoria=find('CATEGORIA',get('id_categoria')).id_categoria;r.id_proveedor=find('PROVEEDOR',get('id_proveedor')).id_proveedor;
    if(r.codigo_barras&&d.PRODUCTO.some(p=>p!==r&&p.codigo_barras===r.codigo_barras))fail('Ese código de barras ya existe.');
    if(!existing)d.SUCURSAL.forEach(s=>{stock(s.id_sucursal,r.id_producto).stock=integer(get('stock_inicial_'+s.id_sucursal)||0,0);});
   }
   if(type==='empleado')r.id_sucursal=find('SUCURSAL',get('id_sucursal')).id_sucursal;
   if(!existing)d[t].push(r);
   if(type==='sucursal'&&!existing)d.PRODUCTO.forEach(p=>stock(r.id_sucursal,p.id_producto));
   if(type==='cliente'&&!existing)client=r.id_cliente;
  }
 }
 d.revision=(state.revision||0)+1;return {state:d,receipt,client};
}
root.MR5Data={key,apply,copy};
if(typeof module!=='undefined')module.exports=root.MR5Data;
})(globalThis);
