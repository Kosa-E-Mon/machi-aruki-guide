/* A tab is bound to a single local assignment until reload. */
((root)=>{
'use strict';
const REG='sv3_assignments_v1', BASE='sv3_data_', idOK=x=>/^survey-[a-z0-9-]{4,72}$/.test(x??'');
function createStore(storage,makeId,now=()=>new Date().toISOString()){
 const read=(key,fallback=null)=>{try{const s=storage.getItem(key);return s===null?fallback:JSON.parse(s);}catch{return fallback;}};
 let registry=read(REG);
 if(!registry||!Array.isArray(registry.entries)||!registry.entries.some(e=>idOK(e.id)&&e.id===registry.active)){
  const id=makeId();registry={active:id,entries:[{id,created:now(),legacy:false}]};
 }
 const id=registry.active, key=(k,scope=id)=>BASE+scope+'_'+k;
 const saveRegistry=next=>{storage.setItem(REG,JSON.stringify(next));registry=next;};
 let available=true;
 try{saveRegistry(registry);}catch{available=false;}
 function fresh({legacy=false}={}){
  const latest=read(REG,registry);
  const nextId=makeId(); if(!idOK(nextId)||latest.entries.some(x=>x.id===nextId))throw Error('調査IDを作れませんでした。もう一度試してください。');
  const e={id:nextId,created:now(),legacy};
  if(legacy){
   for(const name of ['spots','facilities']){
    const rows=read('sv_'+name,[]);
    if(Array.isArray(rows))storage.setItem(key(name,nextId),JSON.stringify(rows.filter(r=>r?._survey_local_draft)));
   }
   for(const name of ['sheetId','field_area','field_team','course_draft_snapshot','measure','courses','course_spots']){
    const raw=storage.getItem('sv_'+name);
    if(raw!==null)storage.setItem(key(name,nextId),raw);
   }
  }
  saveRegistry({active:nextId,entries:[...latest.entries,e]});return nextId;
 }
 function select(target){
  const latest=read(REG,registry);
  if(!latest.entries.some(e=>e.id===target&&idOK(e.id)))throw Error('選んだ調査が見つかりません。');
  saveRegistry({active:target,entries:latest.entries});
 }
 function entries(){return (read(REG,registry).entries??[]).filter(e=>idOK(e.id)).map(e=>({...e,area:storage.getItem(key('field_area',e.id))||'',team:storage.getItem(key('field_team',e.id))||''}));}
 function legacyExists(){return ['spots','facilities'].some(k=>{const a=read('sv_'+k,[]);return Array.isArray(a)&&a.some(x=>x?._survey_local_draft);})||!!read('sv_measure')||!!read('sv_course_draft_snapshot');}
 return {id,available,key,fresh,select,entries,legacyExists,
  get(k){try{return storage.getItem(key(k));}catch{return null;}},
  set(k,value){storage.setItem(key(k),value);},
 };
}
if(typeof module==='object'&&module.exports){module.exports={createStore};return;}
let source;
try{source=root.localStorage;}catch{source=null;}
let storageWarning='';
const unavailable={getItem(){return null;},setItem(){throw Error('端末に保存できません。ブラウザーの保存設定や空き容量を確認してください。');}};
function makeId(){
 const suffix=root.crypto?.randomUUID?.()??(Date.now().toString(36)+'-'+Math.random().toString(36).slice(2));
 return 'survey-'+suffix;
}
const store=createStore(source||unavailable,makeId);
const forms={s:['name','note','id','ap','ar','fname'],f:['name','id','tr','announce','start','end','fname']};
function saveForms(){
 try{
  const out={};
  for(const [prefix,fields] of Object.entries(forms)){
   const values=Object.fromEntries(fields.map(field=>[field,document.getElementById(prefix+'-'+field)?.value??'']));
   const coords=MK[prefix]?.getLatLng();const edits=S.edit?.type===(prefix==='s'?'spot':'facility')?S.edit:null;
   out[prefix]={values,coords:coords?{lat:coords.lat,lng:coords.lng}:null,edits,manual:!!document.getElementById(prefix+'-id')?.dataset.manual};
  }
  // A newly selected photo deliberately stays in memory until spot save.
  store.set('field_forms',JSON.stringify(out));return true;
 }catch{return false;}
}
function restoreForms(){
 const raw=store.get('field_forms');if(!raw)return;
 try{
  const all=JSON.parse(raw);
  for(const [prefix,fields] of Object.entries(forms)){
   const x=all[prefix];if(!x)continue;
   for(const field of fields){const el=document.getElementById(prefix+'-'+field);if(el&&typeof x.values?.[field]==='string')el.value=x.values[field];}
   if(x.manual)document.getElementById(prefix+'-id').dataset.manual='1';
   if(x.edits&&S[x.edits.type==='spot'?'spots':'facilities'].some(r=>(r.spot_id??r.facility_id)===x.edits.id)){
    S.edit=x.edits;
    const b=document.querySelector('#screen-'+(prefix==='s'?'spot':'fac')+' .btn-submit');
    if(b)b.textContent=prefix==='s'?'💾 端末のスポットを更新':'💾 端末の施設を更新';
   }
   if(x.coords&&Number.isFinite(x.coords.lat)&&Math.abs(x.coords.lat)<=90&&Number.isFinite(x.coords.lng)&&Math.abs(x.coords.lng)<=180)setEditCoords(prefix,x.coords.lat,x.coords.lng);
   if(x.values?.id)checkId(prefix,prefix==='s'?'spot':'facility');
  }
 }catch{}
}
function goToSubmit(){
 showTab('hist');
 const target=document.getElementById('field-submit-heading');
 if(target){target.focus({preventScroll:true});target.scrollIntoView({block:'start'});}
}
root.SurveyAssignments={...store,saveForms,goToSubmit,switching:false};
function attachControls(){
 const $=id=>document.getElementById(id),sel=$('field-assignment-picker'),label=$('field-current-assignment'),msg=$('field-assignment-status');
 function status(s){if(msg)msg.textContent=s;}
 label.textContent='今回の調査：'+store.id.slice(-7);
 if(!store.available){storageWarning='このブラウザーでは端末内に調査を保存できません。設定や空き容量を確認してください。';status(storageWarning);}
 try{
  for(const item of store.entries().slice().reverse()){
   const o=document.createElement('option');o.value=item.id;
   const date=new Date(item.created);const base=Number.isNaN(date.valueOf())?'日付不明':date.toLocaleString('ja-JP');
   o.textContent=(item.id===store.id?'今回・':'')+(item.legacy?'旧版からコピー：':'')+([item.area,item.team].filter(Boolean).join(' / ')||'未記入')+' ・ '+base+' ・ '+item.id.slice(-7);sel.append(o);
  }
  sel.value=store.id;
  $('field-assignment-carry').hidden=!store.legacyExists();
 }catch{status(storageWarning||'以前の調査を読み込めませんでした。');}
 function switchTo(change,hint){
  if(Object.values(S.blobs).some(Boolean)||root.SurveySubmission?.busy?.()){
    status('処理中または未保存の写真があります。先にスポットを端末へ保存してください。');goToSubmit();return;
  }
  if(!confirm(hint))return;
  if(!saveForms()||root.SurveyCourseCheckpoint?.()===false){status('現在の下書きを保存できないため、調査を切り替えません。');return;}
  try{change();root.SurveyAssignments.switching=true;root.location.reload();}
  catch(e){status(e.message||'調査を切り替えられませんでした。');}
 }
 for(const id of ['field-assignment-new','field-assignment-new-top'])$(id).onclick=()=>switchTo(()=>store.fresh(),'新しい調査を始めますか？ いまの記録は前の調査として端末に残ります。');
 $('field-assignment-open').onclick=()=>{if(sel.value!==store.id)switchTo(()=>store.select(sel.value),'選んだ調査に切り替えますか？ いまの記録は残ります。');};
 $('field-assignment-carry').onclick=()=>switchTo(()=>store.fresh({legacy:true}),'旧版に残っている下書きを別の調査としてコピーしますか？ 旧版の記録は変更しません。取り込み後は地区・班・コースを確認してください。');
 for(const id of ['field-submit-from-spot','field-submit-from-fac'])$(id).onclick=goToSubmit;
 restoreForms();
 for(const [prefix,fields] of Object.entries(forms))for(const field of fields)document.getElementById(prefix+'-'+field)?.addEventListener('input',saveForms);
 root.addEventListener('pagehide',saveForms);
}
document.addEventListener('DOMContentLoaded',attachControls,{once:true});
})(typeof globalThis==='object'?globalThis:window);
