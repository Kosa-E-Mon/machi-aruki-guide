/* Course survey: coordinates remain in the tracker only; persisted checkpoints contain totals. */
(function(){
 'use strict';
 const $=id=>document.getElementById(id),track=new SurveyTracking.Tracker();
 let baseline=null,target=null,startedLabel='',savedBusy=false,lastPersist=0,dirty=false,proposal=false,hasGpsFix=false;
 let proposed={distance:false,duration:false,};
 window.SurveyTracker={sample:pos=>{if(track.sample(pos)||track.anchor)hasGpsFix=true;render();},error:err=>{const msg={1:'位置情報の許可が必要です',2:'位置情報を取得できません',3:'GPS取得がタイムアウトしました'}[err.code]||'GPS取得失敗';track.break(msg+'：距離に欠落あり');render();persist();}};
 const tab=document.createElement('button');tab.id='tab-course';tab.className='tab-btn';tab.textContent='📏 コース';tab.onclick=()=>showTab('course');document.querySelector('.topbar').insertBefore(tab,$('tab-hist'));
 const section=document.createElement('div');section.id='screen-course';section.className='screen';
 section.innerHTML=`<div class="sec-hdr">コースを選ぶ・作成する</div>
 <div class="form-group"><label class="form-label" for="sv-course-select">調査対象</label><select id="sv-course-select" class="field-in"></select><button id="sv-course-load" class="sv-btn">シートからコースを再読込</button><p id="sv-course-load-status" class="sv-note" role="status"></p></div>
 <div class="form-group"><label class="form-label" for="sv-course-id">コースID</label><input id="sv-course-id" class="field-in mono" placeholder="course_01"><label class="form-label" for="sv-course-name">コース名</label><input id="sv-course-name" class="field-in"><p id="sv-course-info" class="sv-note"></p><label class="form-label" for="sv-course-note">コースの一言メモ（任意）</label><textarea id="sv-course-note" class="field-in" maxlength="3000" placeholder="例：交差点は車が多く、渡るのに時間がかかる"></textarea></div>
 <div class="sec-hdr">現地の移動を計測</div><div class="sv-measure"><div class="sv-metrics"><div><span>採用した移動距離</span><strong id="sv-distance">0 m</strong></div><div><span>計測時間（停止を除く）</span><strong id="sv-active">00:00:00</strong></div><div><span>開始からの総経過</span><strong id="sv-total">00:00:00</strong></div></div><p id="sv-status" role="status"></p><p id="sv-start-label" class="sv-note"></p><p id="sv-incomplete" class="sv-warning"></p><div class="sv-actions"><button id="sv-start" class="sv-btn">調査開始</button><button id="sv-pause" class="sv-btn">一時停止</button><button id="sv-resume" class="sv-btn">再開</button><button id="sv-finish" class="sv-btn">終了</button><button id="sv-finish-submit" class="sv-btn" hidden>提出へ進む</button><button id="sv-cancel" class="sv-btn">リセットして最初から</button></div><p class="sv-note">時間は「調査開始」を押した時点から。距離は最初の有効なGPSから計測します。停止時間を除く時間にも見学・立ち止まりを含みます。</p><p class="sv-warning">画面を表示したままご利用ください。画面消灯・別アプリへの移動では自動的に一時停止します。戻ったら再開してください。取得できなかった区間の距離は補完しません。GPSの誤差により距離は目安です。</p></div>
 <div class="sec-hdr">結果を確認してコースへ反映</div><div class="form-group"><p class="sv-note">終了後に確認して反映してください。既存の値は反映ボタンを押すまで変わりません。</p><label class="form-label" for="sv-time-basis">所要時間に使う値</label><select id="sv-time-basis" class="field-in"><option value="active">計測時間（停止を除く）</option><option value="total">開始からの総経過（停止を含む）</option></select><label class="form-label" for="sv-distance-step">距離の切り上げ幅（m）</label><input id="sv-distance-step" type="number" min="1" value="50" class="field-in"><label class="form-label" for="sv-duration-step">時間の切り上げ幅（分）</label><input id="sv-duration-step" type="number" min="1" value="5" class="field-in"><button id="sv-apply" class="sv-btn">結果をフォームへ反映</button><label class="form-label" for="sv-course-distance">距離（m）</label><input id="sv-course-distance" type="number" min="0" step="1" class="field-in"><label class="form-label" for="sv-course-duration">所要時間（分）</label><input id="sv-course-duration" type="number" min="0" step="0.1" class="field-in"><button id="sv-draft-save" class="sv-btn">端末に下書きを保存</button><button id="sv-draft-restore" class="sv-btn">端末の下書きを開く</button><button id="sv-to-submit" class="sv-btn">提出へ進む</button><p id="sv-save-status" class="sv-note" role="status"></p><p class="sv-note">調査結果ファイルを編集担当へ渡します。ここでは本番シートを書き換えません。</p></div>`;
 document.querySelector('.content').appendChild(section);
 const courseFields=['sv-course-select','sv-course-id','sv-course-name','sv-course-note','sv-time-basis','sv-distance-step','sv-duration-step','sv-course-distance','sv-course-duration'];
 const memoKey=()=> 'field_course_note_'+($('sv-course-id').value.trim()||'_new');
 function restoreMemo(){ $('sv-course-note').value=lsg(memoKey())||''; }
 $('sv-course-note').addEventListener('input',()=>lsg(memoKey(),$('sv-course-note').value));
 S.courses=lsj('courses')||[];S.course_spots=lsj('course_spots')||[];
 function options(){const id=$('sv-course-select').value;$('sv-course-select').innerHTML='<option value="">新しいコース</option>'+S.courses.map(c=>'<option value="'+esc(c.course_id)+'">'+esc(c.course_name||c.course_id)+'</option>').join('');if(S.courses.some(c=>c.course_id===id))$('sv-course-select').value=id;}
 function choose(){const row=S.courses.find(c=>c.course_id===$('sv-course-select').value);baseline=row?{...row}:null;target=row?.course_id||null;$('sv-course-id').value=row?.course_id||'';$('sv-course-id').readOnly=!!row;$('sv-course-name').value=row?.course_name||'';$('sv-course-name').readOnly=!!row;$('sv-course-distance').value=row?.distance_m||'';$('sv-course-duration').value=row?.duration_min||'';$('sv-course-info').textContent=row?'既存値：'+(row.distance_m||'未設定')+' m / '+(row.duration_min||'未設定')+' 分。登録スポット '+S.course_spots.filter(x=>x.course_id===row.course_id).length+' 件':'新規コースのIDと名前を入力してください';restoreMemo();proposed={distance:false,duration:false};proposal=false;dirty=false;}
 function validCourse(){const id=$('sv-course-id').value.trim(),name=$('sv-course-name').value.trim();if(!/^[a-z][a-z0-9_]*$/.test(id)||!name)throw Error('コースID（小文字英数字・_、先頭は英字）と名前を入力してください');return id;}
 function persist(){
  const s=track.snapshot();
  try{
   window.SurveyAssignments.set('measure',JSON.stringify({...s,startedLabel,target,hasGpsFix,savedAt:Date.now()}));
   window.SurveyAssignments.set('course_form',JSON.stringify({fields:Object.fromEntries(courseFields.map(id=>[id,$(id).value])),baseline,target,proposed,proposal,dirty}));
  }catch{const status=$('sv-save-status');if(status)status.textContent='端末に保存できませんでした。必要ならこの画面を閉じる前に、計測を終了して書き出してください。';return false;}
  lastPersist=performance.now();return true;
 }
 window.SurveyCourseCheckpoint=()=>{
  if(track.state==='running')track.pause('別の調査へ切り替えるため一時停止しました');
  render();return persist();
 };
 function render(){const s=track.snapshot();$('sv-distance').textContent=Math.round(s.meters)+' m';$('sv-active').textContent=SurveyTracking.duration(s.activeMs);$('sv-total').textContent=SurveyTracking.duration(s.totalMs);$('sv-status').textContent=({idle:'未開始',running:'計測中',paused:'一時停止',finished:'終了'})[s.state]+' — '+s.message;$('sv-start-label').textContent=startedLabel?'開始：'+startedLabel:'';$('sv-incomplete').textContent=s.interruptions?'距離に欠落の可能性があります（区間切断 '+s.interruptions+' 回）。既知のコース距離と確認してください。':'';
 for(const [id,on] of [['sv-start',s.state==='idle'],['sv-pause',s.state==='running'],['sv-resume',s.state==='paused'],['sv-finish',['running','paused'].includes(s.state)],['sv-cancel',s.state!=='idle'],['sv-apply',s.state==='finished']])$(id).disabled=!on;
 $('sv-course-select').disabled=savedBusy||['running','paused'].includes(s.state);$('sv-course-load').disabled=['running','paused'].includes(s.state)||savedBusy;$('sv-course-id').disabled=savedBusy||['running','paused'].includes(s.state);for(const id of ['name','distance','duration'])$('sv-course-'+id).disabled=savedBusy;$('sv-draft-save').disabled=savedBusy;$('sv-draft-restore').disabled=savedBusy||['running','paused'].includes(s.state);$('sv-to-submit').disabled=['running','paused'].includes(s.state);$('sv-finish-submit').hidden=s.state!=='finished';}
 $('sv-course-select').onchange=()=>{if(track.state!=='idle'){if(!confirm('計測結果を取り消して対象を変更しますか？')){$('sv-course-select').value=target||'';return;}track.reset();hasGpsFix=false;startedLabel='';persist();}choose();render();persist();};
 $('sv-start').onclick=()=>{try{target=validCourse();if(!navigator.geolocation)throw Error('このブラウザーはGPSに対応していません');if(!track.start())return;hasGpsFix=false;startedLabel=new Date().toLocaleString();render();persist();}catch(e){toast(e.message,'err');}};
 for(const [id,method] of [['sv-pause','pause'],['sv-resume','resume'],['sv-finish','finish']])$(id).onclick=()=>{track[method]();render();persist();};
 $('sv-cancel').onclick=()=>{if(!confirm('現在の計測をリセットして最初からやり直しますか？既存コースと保存済み下書きは消しません。'))return;track.reset();hasGpsFix=false;startedLabel='';if(proposal){$('sv-course-distance').value=baseline?.distance_m||'';$('sv-course-duration').value=baseline?.duration_min||'';proposal=false;proposed={distance:false,duration:false};dirty=false;$('sv-save-status').textContent='計測と今回の案内値提案をリセットしました。';}render();persist();};
 $('sv-apply').onclick=()=>{try{if(track.state!=='finished'||validCourse()!==target)throw Error('計測した対象コースを確認してください');const s=track.snapshot();const meters=SurveyTracking.roundUp(s.meters,Number($('sv-distance-step').value));const minutes=SurveyTracking.roundUp(($('sv-time-basis').value==='total'?s.totalMs:s.activeMs)/60000,Number($('sv-duration-step').value));if(!confirm('実測 '+Math.round(s.meters)+' m を案内値 '+meters+' m、時間を '+minutes+' 分としてフォームへ反映します。'+(s.interruptions?'距離に欠落がある結果です。':'')))return;$('sv-course-distance').value=meters;$('sv-course-duration').value=minutes;dirty=true;proposal=true;proposed={distance:true,duration:true};$('sv-save-status').textContent='案内値をフォームへ反映しました。手修正できます。実測値は端末内に保持し、シートは未変更です。';persist();}catch(e){toast(e.message,'err');}};
 function draft(){const id=validCourse();for(const key of ['distance','duration']){const v=$('sv-course-'+key).value;if(v===''||!Number.isFinite(Number(v))||Number(v)<0)throw Error('距離と時間に0以上の数値を入力してください');}return {...(baseline||{course_type:'市街地',display_order:'99',recommended:'FALSE',is_published:'FALSE'}),course_id:id,course_name:$('sv-course-name').value.trim(),distance_m:$('sv-course-distance').value,duration_min:$('sv-course-duration').value};}
 function keepCourseDraft(data,sheetId,original){
  window.SurveyAssignments.set('course_draft_snapshot',JSON.stringify({data,sheetId,original,note:$('sv-course-note').value}));
 }
 $('sv-draft-save').onclick=()=>{
  try{
   keepCourseDraft(draft(),S.sheetId,baseline);
   $('sv-save-status').textContent='この端末に下書きを保存しました。シートの値は変更していません。';dirty=false;persist();
  }catch(e){toast(e.message,'err');}
 };
 $('sv-draft-restore').onclick=()=>{
  try{
   const saved=lsj('course_draft_snapshot');
   if(!saved)throw Error('この端末の新しい下書きはありません');
   if(saved.sheetId!==S.sheetId)throw Error('下書きの保存先と、現在設定しているシートが異なります');
   if(dirty&&!confirm('編集中の内容を取り消して、端末の下書きを開きますか？'))return;
   const d=saved.data;
   baseline=saved.original;target=baseline?.course_id||null;
   $('sv-course-select').value=baseline?.course_id||'';
   for(const [field,key] of [['id','course_id'],['name','course_name'],['distance','distance_m'],['duration','duration_min']])$('sv-course-'+field).value=d[key];
   $('sv-course-id').readOnly=!!baseline;$('sv-course-name').readOnly=!!baseline;
   $('sv-course-note').value=typeof saved.note==='string'?saved.note:(lsg(memoKey())||'');
   $('sv-course-info').textContent='端末の下書きを表示中。シートとは未照合です。';
   $('sv-save-status').textContent='下書きを開きました。シートは変更していません。';dirty=true;proposed={distance:true,duration:true};persist();
  }catch(e){$('sv-save-status').textContent=e.message;}
 };
 async function load(){if(dirty&&!confirm('未保存のフォームを破棄して再読込しますか？'))return;if(!S.sheetId){$('sv-course-load-status').textContent='設定タブでシートIDを設定してください';return;}try{const [courses,spots]=await Promise.all([fetchGviz(S.sheetId,'courses'),fetchGviz(S.sheetId,'course_spots')]);S.courses=SurveyTracking.parseCourseCsv(courses);S.course_spots=SurveyTracking.parseCourseCsv(spots);lsj('courses',S.courses);lsj('course_spots',S.course_spots);options();choose();persist();$('sv-course-load-status').textContent='コースを読み込みました';}catch(e){$('sv-course-load-status').textContent=e.message;}}
 $('sv-course-load').onclick=load;
 $('sv-to-submit').onclick=$('sv-finish-submit').onclick=()=>window.SurveyAssignments.goToSubmit();
 function proposedValue(k){
  if(!proposed[k])return null;
  const raw=$('sv-course-'+k).value.trim(),v=Number(raw);
  if(raw===''||!Number.isFinite(v)||v<0)throw Error('案内用の距離と時間に0以上の数値を入力してください。不要な場合は計測結果を戻さず提出できます。');
  return v;
 }
 window.SurveyCourseSubmission=()=>{
  const s=track.snapshot();
  if(['running','paused'].includes(s.state))throw Error('コース計測を「終了」してから提出してください。');
  const name=$('sv-course-name').value.trim(),id=$('sv-course-id').value.trim(),measured=s.state==='finished';
  if(id&&!/^[a-z][a-z0-9_]{0,126}$/.test(id))throw Error('コースIDは小文字英数字・_で、先頭を英字にしてください。');
  if(measured&&target!==id)throw Error('計測した対象のコースIDに戻してから提出してください。');
  const distance=proposedValue('distance'),duration=proposedValue('duration');
  return {name,...(id?{id}:{}),note:$('sv-course-note').value.trim(),distance_m:measured&&hasGpsFix?Math.round(s.meters*10)/10:null,active_seconds:measured?Math.floor(s.activeMs/1000):null,elapsed_seconds:measured?Math.floor(s.totalMs/1000):null,interruptions:measured?s.interruptions:0,...(distance!==null?{proposed_distance_m:distance}:{}),...(duration!==null?{proposed_duration_min:duration}:{})};
 };
 for(const id of courseFields.filter(x=>x!=='sv-course-select'))$(id).addEventListener('input',()=>{
  dirty=true;
  for(const k of ['distance','duration'])if(id==='sv-course-'+k)proposed[k]=$(id).value!=='';
  persist();
 });
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&track.state==='running')track.pause('画面が非表示になりました。距離に欠落あり。戻ったら再開してください');render();persist();});
 window.addEventListener('pagehide',()=>{if(!window.SurveyAssignments.switching)window.SurveyCourseCheckpoint();});
 window.addEventListener('beforeunload',e=>{
  if(!window.SurveyAssignments.switching&&Object.values(S.blobs).some(Boolean)){e.preventDefault();e.returnValue='';}
  if(!window.SurveyAssignments.switching)persist();
 });
 options();choose();
 try{
  const s=lsj('measure'),f=lsj('course_form');
  if(s&&['running','paused','finished'].includes(s.state)&&Number.isFinite(s.totalMs)&&Number.isFinite(s.activeMs)&&Number.isFinite(s.meters)){
   const n=performance.now(),gap=Math.max(0,Date.now()-s.savedAt);track.state=s.state==='finished'?'finished':'paused';track.started=n-s.totalMs-(track.state==='paused'?gap:0);track.ended=track.state==='finished'?n:null;track.activeMs=s.activeMs;track.meters=s.meters;hasGpsFix=!!s.hasGpsFix||s.meters>0;track.interruptions=(s.interruptions||0)+(s.state==='running'?1:0);track.message=track.state==='finished'?'端末内の計測結果を復元しました':'端末内の計測を一時停止の状態で復元しました。再開前に対象を確認してください。';startedLabel=s.startedLabel||'';target=s.target||null;
   if(Date.now()<s.savedAt)track.message+='（端末時計の変更：総経過は参考値）';
  }
  if(f?.fields){
   for(const id of courseFields)if(typeof f.fields[id]==='string')$(id).value=f.fields[id];
   baseline=f.baseline||null;target=f.target??target;proposed={distance:!!f.proposed?.distance,duration:!!f.proposed?.duration};proposal=!!f.proposal;dirty=!!f.dirty;
   $('sv-course-id').readOnly=!!baseline;$('sv-course-name').readOnly=!!baseline;
   if($('sv-course-name').value)$('sv-course-info').textContent='この調査の端末下書きを表示中';
  }else if(target)$('sv-course-id').value=target;
 }catch{}
 render();setInterval(()=>{render();if(track.state==='running'&&performance.now()-lastPersist>5000)persist();},1000);
})();
