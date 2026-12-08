/* Se instala después de los controles originales para respetar su validación y confirmación. */
document.addEventListener('submit',function(e){
 const f=e.target;if(e.defaultPrevented)return;
 e.preventDefault();
 const fd=new FormData(f),fields={};for(const k of new Set(fd.keys()))fields[k]=k.endsWith('[]')?fd.getAll(k):fd.get(k);
 if(f.method.toLowerCase()==='get'){location.href=location.pathname+'?'+new URLSearchParams(fd);return;}
 try{
  if(MR5_STORAGE_ERROR)throw Error(MR5_STORAGE_ERROR);
  if(fields.accion==='iniciar_sesion')throw Error('Esta es una demostración pública con perfil de administrador; no requiere contraseña.');
  const latest=JSON.parse(localStorage.getItem(MR5Data.key));
  if(!latest||latest.revision!==MR5_STATE.revision)throw Error('Los datos cambiaron en otra pestaña. Recarga antes de guardar.');
  const result=MR5Data.apply(MR5_STATE,fields.accion,fields);
  localStorage.setItem(MR5Data.key,JSON.stringify(result.state));
  const q=new URLSearchParams({tab:fields.tab_retorno||document.body.dataset.activeTab||'dashboard'});
  if(result.receipt)q.set('recibo',result.receipt);
  if(result.client)q.set('cliente',result.client);
  sessionStorage.setItem('mr5_demo_aviso',result.receipt?'Venta registrada y stock actualizado.':'Cambios guardados en este navegador.');
  location.href=location.pathname+'?'+q;
 }catch(err){
  setTimeout(()=>f.querySelectorAll('button[type=submit]').forEach(b=>{b.disabled=false;b.classList.remove('is-loading');}),0);
  toast(err.message,'error','No se guardó la operación');
 }
});
document.getElementById('demo-backup').addEventListener('click',()=>{
 const blob=new Blob([JSON.stringify(MR5_STATE,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');
 a.href=url;a.download='Mr5-respaldo-'+new Date().toISOString().slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
});
try{const message=sessionStorage.getItem('mr5_demo_aviso');if(message){sessionStorage.removeItem('mr5_demo_aviso');toast(message,'success');}}catch(e){}
// El recibo se abre una sola vez; una recarga posterior conserva la sección.
if(new URLSearchParams(location.search).has('recibo')){const u=new URL(location.href);u.searchParams.delete('recibo');history.replaceState(null,'',u);}
