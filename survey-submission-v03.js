/* Local-only field handoff. The exporter cannot write to an external service. */
((root)=>{
 'use strict';
 const LIMIT=8*1024*1024;
 const clean=s=>String(s??'').trim();
 function normalSpot(x){
  const id=clean(x.spot_id), name=clean(x.spot_name);
  const rawLat=clean(x.lat),rawLng=clean(x.lng), lat=Number(rawLat),lng=Number(rawLng);
  const approach=Number(x.approach_dist),arrive=Number(x.arrive_dist);
  if(!/^[a-zA-Z][a-zA-Z0-9_-]{0,126}$/.test(id)||!name||name.length>180||!rawLat||!rawLng||
    !Number.isFinite(lat)||!Number.isFinite(lng)||Math.abs(lat)>90||Math.abs(lng)>180||
    !Number.isInteger(approach)||!Number.isInteger(arrive)||approach>5000||arrive<=0||arrive>approach)
    throw Error('地点「'+(name||id||'名称未入力')+'」の名前、位置、近接・到着範囲を確認してください。');
  const photo=x._field_photo||null;
  if(photo&&(photo.mime!=='image/jpeg'||typeof photo.data_url!=='string'||!/^data:image\/jpeg;base64,[a-zA-Z0-9+/]+={0,2}$/.test(photo.data_url)))
    throw Error('地点「'+name+'」の添付写真を確認してください。');
  return {id,name,lat,lng,approach_m:approach,arrive_m:arrive,note:clean(x._field_note).slice(0,3000),photo};
 }
 function build({area,team,id,created,course,spots}){
  if(!clean(area)||!clean(team)||clean(area).length>100||clean(team).length>100)throw Error('地区と班を入力してください。');
  if(!course||!clean(course.name)||clean(course.name).length>180)throw Error('「コース」タブでコース名を入力してください。');
  const drafts=spots.filter(x=>x._survey_local_draft).map(normalSpot);
  if(drafts.length>400)throw Error('地点が400件を超えます。調査結果を分けてください。');
  if(!drafts.length&&course.elapsed_seconds===null)throw Error('端末に地点を記録するか、コースを計測してください。');
  return {schema:'machi-aruki-field-survey',version:1,package_id:id,exported_at:created,area:clean(area),team:clean(team),course:{...course,name:clean(course.name)},spots:drafts};
 }
 if(typeof module==='object'&&module.exports){module.exports={normalSpot,build};return;}
 const $=id=>document.getElementById(id), busy=new Set();
 async function attachDraftPhoto(prefix,row){
  const file=S.blobs[prefix];if(!file)return true;
  if(busy.has(prefix))return false;
  if(file.size>30*1024*1024){toast('写真は30 MB以下にしてください。','err');return false;}
  busy.add(prefix);const u=URL.createObjectURL(file);
  try{
   const im=await new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=rej;i.src=u;});
   if(S.blobs[prefix]!==file)throw Error('写真が変更されたため、もう一度保存してください。');
   const ratio=Math.min(1,1280/Math.max(im.naturalWidth,im.naturalHeight)),can=document.createElement('canvas');
   can.width=Math.max(1,Math.round(im.naturalWidth*ratio));can.height=Math.max(1,Math.round(im.naturalHeight*ratio));
   const ctx=can.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,can.width,can.height);ctx.drawImage(im,0,0,can.width,can.height);
   let data=can.toDataURL('image/jpeg',.72);if(data.length>480000)data=can.toDataURL('image/jpeg',.45);
   if(!data.startsWith('data:image/jpeg;base64,')||data.length>560000)throw Error('提出用の写真に変換できませんでした。');
   row._field_photo={mime:'image/jpeg',data_url:data};return true;
  }catch(e){toast(e.message||'写真を読み込めませんでした。JPEGまたはPNGで試してください。','err',6500);return false;}
  finally{URL.revokeObjectURL(u);busy.delete(prefix);}
 }
 root.SurveySubmission={attachDraftPhoto,busy:()=>busy.size>0};
 const area=$('field-area'),team=$('field-team'),status=$('field-export-status');
 for(const [el,key] of [[area,'field_area'],[team,'field_team']]){el.value=lsg(key)||'';el.addEventListener('input',()=>lsg(key,el.value));}
 $('field-export').onclick=()=>{
  try{
   if(busy.size)throw Error('写真を処理中です。');
   if(S.blobs.s||$('s-name').value.trim())throw Error('編集中のスポットを先に端末へ保存してください。');
   const id=root.SurveyAssignments.id;
   const p=build({area:area.value,team:team.value,id,created:new Date().toISOString(),course:root.SurveyCourseSubmission(),spots:S.spots});
   const content=new Blob([JSON.stringify(p)],{type:'application/json'});
   if(content.size>LIMIT)throw Error('8 MBを超えています。写真を減らすか調査を分けてください。');
   const url=URL.createObjectURL(content), link=document.createElement('a');link.href=url;link.download='machi-aruki-survey-'+id+'.json';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),15000);
   status.textContent=p.spots.length+'地点のファイルのダウンロードを開始しました。「ファイル」または「ダウンロード」からこのJSONを選び、メール等で添付して運営へ送ってください。まだ送信はしていません。';
  }catch(e){status.textContent=e.message;}
 };
})(typeof globalThis==='object'?globalThis:window);
