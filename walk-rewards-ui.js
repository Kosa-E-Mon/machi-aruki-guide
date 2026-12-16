'use strict';
(function(){
  const R=WalkRewards,channel=window.WALK_RELEASE_CHANNEL||'production',storageKey='lwg_cards_v1';
  const element=(tag,text,cls)=>{const el=document.createElement(tag);if(text)el.textContent=text;if(cls)el.className=cls;return el;};
  function cards(){return R.mergeCards(lsGet(storageKey,{}),{});}
  function remember(spec){
    const saved=cards(),previous=saved[spec.id];
    saved[spec.id]={...spec,acquired_at:previous?.acquired_at||new Date().toISOString()};
    try{localStorage.setItem(storageKey,JSON.stringify(saved));return {saved:true,fresh:!previous};}catch{return {saved:false,fresh:false};}
  }
  async function saveImage(url,name,status){
    try{
      const response=await fetch(url);if(!response.ok)throw Error('image');
      const blob=await response.blob();if(!blob.type.startsWith('image/'))throw Error('image');
      const objectUrl=URL.createObjectURL(blob),link=element('a');link.href=objectUrl;
      const ext=blob.type.includes('png')?'png':blob.type.includes('jpeg')?'jpg':blob.type.includes('svg')?'svg':blob.type.includes('gif')?'gif':blob.type.includes('avif')?'avif':'webp';
      link.download=(String(name||'card').replace(/[^a-zA-Z0-9_-]/g,'_')||'card')+'.'+ext;
      document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(objectUrl),10000);
      status.textContent='保存操作を開始しました。保存できたことを確認してから次へ進んでください。';return true;
    }catch{status.textContent='自動保存できませんでした。「画像を開く」から長押しなどで保存してください。';return false;}
  }
  function imagePanel(spec,onLoad,retain=false){
    const panel=element('section',null,'reward-panel');
    panel.append(element('h3',spec.title));
    const status=element('p','画像を読み込んでいます…');status.setAttribute('role','status');panel.append(status);
    const image=element('img');image.alt=spec.title;image.loading=onLoad||retain?'eager':'lazy';
    image.onload=()=>{status.textContent=spec.message||'';if(onLoad)onLoad(status);};
    image.onerror=()=>{status.textContent='画像を読み込めません。通信と画像URLを確認して再試行してください。';};
    const actions=element('div',null,'reward-actions');
    const retry=element('button','再読み込み');retry.type='button';retry.onclick=()=>{status.textContent='画像を読み込んでいます…';if(retain&&window.CertificateGuard)CertificateGuard.prepareReward(image,status,spec);else image.src=spec.image_url;};
    const download=element('button','画像を保存');download.type='button';download.onclick=()=>retain&&window.CertificateGuard?CertificateGuard.saveReward(panel,spec):saveImage(spec.image_url,spec.spot_id||spec.course_id,status);
    const open=element('a','画像を開く');open.href=spec.image_url;open.target='_blank';open.rel='noopener noreferrer';
    actions.append(download,open,retry);panel.append(image,actions);if(retain&&window.CertificateGuard)CertificateGuard.prepareReward(image,status,spec);else image.src=spec.image_url;
    return panel;
  }
  let collection=null;
  window.openRewardCollection=function(){
    if(!collection){
      collection=element('section',null,'reward-collection');collection.setAttribute('role','dialog');collection.setAttribute('aria-modal','true');collection.setAttribute('aria-label','獲得カード');
      collection.onkeydown=e=>{if(e.key==='Escape')closeCollection();};document.body.append(collection);
    }
    collection.hidden=false;collection.replaceChildren();
    const body=element('div',null,'reward-collection-content'),close=element('button','閉じる','reward-open');close.onclick=closeCollection;
    body.append(close,element('h2','獲得カード'),element('p','この端末に保存されています。ブラウザーのデータを消すと失われます。御朱印帳の「データを保存」でバックアップできます。','reward-note'));
    const saved=Object.values(cards()).filter(c=>c.sheet_id===currentSheetId&&(channel==='preview'||allCourses.some(course=>course.course_id===c.course_id&&R.isPublished(course))));
    saved.sort((a,b)=>String(b.acquired_at).localeCompare(String(a.acquired_at)));
    if(!saved.length)body.append(element('p','まだ獲得したカードはありません。'));
    saved.forEach(c=>{const panel=imagePanel({...c,message:c.area_name+' ／ '+c.course_name+'\n獲得日：'+new Date(c.acquired_at).toLocaleDateString()},null);body.append(panel);});
    collection.append(body);close.focus();
  };
  function closeCollection(){if(collection)collection.hidden=true;document.querySelector('.reward-open')?.focus();}
  const originalExplain=showExplain;
  showExplain=function(spot){
    originalExplain(spot);
    document.getElementById('spot-reward')?.remove();
    const spec=R.cardSpec(cfg,currentCourse,spot,currentSheetId);if(!spec)return;
    const panel=imagePanel(spec,status=>{
      const result=remember(spec);
      status.textContent=result.saved?(result.fresh?spec.message:spec.label+'は獲得済みです。'):'画像は表示できましたが、端末に保存できません。「画像を保存」を利用してください。';
    });
    const initialActions=panel.querySelector('.reward-actions');initialActions.querySelector('button').remove();initialActions.querySelector('a').remove();
    panel.append(element('p','説明・音声のあと「カードを保存して次へ」から保存できます。','reward-note'));
    panel.id='spot-reward';document.getElementById('explain-text').after(panel);
    document.getElementById('btn-next').textContent='🎁 カードを保存して次へ';
  };
  const downloadedThisWalk=new Set();let downloadDialog=null;
  const originalSelect=selectCourse;selectCourse=function(course){downloadedThisWalk.clear();return originalSelect(course);};
  const originalNext=nextSpot;
  nextSpot=function(){
    const spec=R.cardSpec(cfg,currentCourse,courseSpots[currentIdx],currentSheetId);
    if(!spec||downloadedThisWalk.has(spec.id))return originalNext();
    if(downloadDialog)return;
    const course=currentCourse,index=currentIdx;
    downloadDialog=element('section',null,'reward-collection');downloadDialog.setAttribute('role','dialog');downloadDialog.setAttribute('aria-modal','true');downloadDialog.setAttribute('aria-label','カードを保存して次へ');
    const body=element('div',null,'reward-collection-content');body.append(element('h2',spec.label+'を保存'));
    body.append(element('p','画像を保存したあと、保存できたことを確認して次へ進んでください。','reward-note'));
    const panel=imagePanel(spec,null),status=panel.querySelector('[role="status"]'),actions=panel.querySelector('.reward-actions');
    const save=actions.querySelector('button'),open=actions.querySelector('a');
    const confirm=element('button','画像を保存しました');confirm.disabled=true;
    save.onclick=async()=>{save.disabled=true;const ok=await saveImage(spec.image_url,spec.spot_id,status);save.disabled=false;if(ok)confirm.disabled=false;};
    open.onclick=()=>{confirm.disabled=false;};
    confirm.onclick=()=>{downloadedThisWalk.add(spec.id);downloadDialog.remove();downloadDialog=null;if(currentCourse===course&&currentIdx===index)originalNext();};
    const back=element('button','説明に戻る');back.onclick=()=>{downloadDialog.remove();downloadDialog=null;document.getElementById('btn-next').focus();};
    const skip=element('button','今回は保存せずに進む');skip.onclick=()=>{downloadedThisWalk.add(spec.id);downloadDialog.remove();downloadDialog=null;if(currentCourse===course&&currentIdx===index)originalNext();};
    actions.append(confirm,back,skip);body.append(panel);downloadDialog.append(body);document.body.append(downloadDialog);save.focus();
  };
  const originalGoal=showGoal;
  showGoal=function(){
    originalGoal();document.getElementById('goal-reward')?.remove();
    const image=R.safeImage(currentCourse?.cert_image_url||cfg.cert_image_url||R.derivedCardImage(cfg,cfg.cert_image_id));if(!image)return;
    const panel=imagePanel({title:'完歩記念画像',image_url:image,course_id:currentCourse.course_id,message:'完歩おめでとうございます。記念に保存できます。'},null,true);
    panel.id='goal-reward';document.querySelector('.cert-sho-buttons').before(panel);
  };
  const originalHome=renderHome;
  renderHome=function(){
    originalHome();
    const body=document.getElementById('home-body')||document.querySelector('#screen-home');
    if(channel==='preview')body.prepend(element('div','先行・テスト版：テスト設定のコースも表示します','reward-channel'));
    const button=element('button','🎁 獲得カードを見る','reward-open');button.onclick=openRewardCollection;body.append(button);
  };
  const originalBackup=createBackupPayload;createBackupPayload=function(){return {...originalBackup(),lwg_cards:cards()};};
  const originalNormalize=normalizeBackupPayload;normalizeBackupPayload=function(data){return {...originalNormalize(data),lwg_cards:R.mergeCards(data?.lwg_cards,{})};};
  const originalMerge=mergeBackup;mergeBackup=function(a,b){return {...originalMerge(a,b),lwg_cards:R.mergeCards(a?.lwg_cards,b?.lwg_cards)};};
  const originalApply=applyBackupData;applyBackupData=function(data){lsSet(storageKey,R.mergeCards(data?.lwg_cards,cards()));originalApply(data);};
})();

// Commit a stamp on a valid release, not on a later browser click.
(function bindNextReleaseStamp(){
  if(!window.PointerEvent)return;
  const btn=document.getElementById('btn-next'),screen=document.getElementById('screen-explain');
  if(!btn||!screen)return;
  const ramp=[15,70,20,60,25,50,30,40,35,30,45,25,55,25,65];
  const rampMs=ramp.reduce((sum,n)=>sum+n,0);
  let held=null,ownClicksUntil=-Infinity,releaseClick=false;
  const ready=()=>!document.hidden&&!nextButtonLocked&&!btn.disabled&&screen.classList.contains('active');
  function buzz(p){try{return navigator.vibrate?.(p)===true;}catch{return false;}}
  function cancel(){
    const p=held;if(!p)return;
    held=null;ownClicksUntil=performance.now()+1200;clearTimeout(p.timer);delete btn.dataset.stampHeld;
    if(p.buzzing)buzz(0);
  }
  function valid(p,e){
    const r=btn.getBoundingClientRect();
    return ready()&&currentCourse===p.course&&currentIdx===p.index&&
      e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>=r.top&&e.clientY<=r.bottom&&
      Math.hypot(e.clientX-p.x,e.clientY-p.y)<=12;
  }
  // Never prevent the native scroll/pinch gesture. Prevent only the stamp's text callout.
  btn.style.touchAction='manipulation';btn.style.userSelect='none';
  btn.style.webkitUserSelect='none';btn.style.webkitTouchCallout='none';
  btn.addEventListener('pointerdown',e=>{
    if(!e.isTrusted||!e.isPrimary||e.button!==0||held||!ready())return;
    guard.takeRecords(); // discard mutations from before this press (e.g. the previous unlock)
    const p=held={id:e.pointerId,x:e.clientX,y:e.clientY,course:currentCourse,index:currentIdx,started:null,buzzing:false,timer:null};
    btn.dataset.stampHeld='true';buzz(0);
    p.timer=setTimeout(()=>{
      if(held!==p)return;
      if(!ready()||currentCourse!==p.course||currentIdx!==p.index){cancel();return;}
      p.started=performance.now();p.buzzing=buzz(ramp);
    },60);
    try{btn.setPointerCapture(p.id);}catch{}
  });
  btn.addEventListener('pointermove',e=>{if(held?.id===e.pointerId&&!valid(held,e))cancel();});
  btn.addEventListener('pointerup',e=>{
    const p=held;if(!e.isTrusted||!p||p.id!==e.pointerId)return;
    if(!valid(p,e)){cancel();return;}
    const charging=p.started!==null&&performance.now()-p.started<rampMs;
    // Retire this gesture before navigation can change focus, screens or capture.
    cancel();buzz(charging?[0,32,42]:42);
    // Use the exact same activation as keyboard/assistive input (including the reward dialog).
    releaseClick=true;try{btn.click();}finally{releaseClick=false;}
  });
  btn.addEventListener('click',e=>{
    // The button.click() above and native keyboard/AT clicks have no physical pointer.
    const fromPointer=!!(e.pointerType||e.detail>0||e.sourceCapabilities?.firesTouchEvents);
    if(!ready()||(!releaseClick&&fromPointer&&(held||performance.now()<=ownClicksUntil))){
      e.preventDefault();e.stopImmediatePropagation();
    }
  },true);
  for(const type of ['pointercancel','lostpointercapture'])btn.addEventListener(type,e=>{if(held?.id===e.pointerId)cancel();});
  btn.addEventListener('contextmenu',e=>{if(held)e.preventDefault();});
  btn.addEventListener('blur',cancel);window.addEventListener('blur',cancel);
  window.addEventListener('pagehide',cancel);
  window.addEventListener('keydown',e=>{if(e.key==='Escape')cancel();});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)cancel();});
  const guard=new MutationObserver(()=>{if(held)cancel();});
  // Observe state transitions, including a rapid lock/unlock or leave/return during a hold.
  guard.observe(btn,{attributes:true,attributeFilter:['disabled']});
  guard.observe(screen,{attributes:true,attributeFilter:['class']});
})();

// The existing explanation button keeps its label, action, gesture listeners and tab order.
(function installWalkNextDock(){
  const screen=document.getElementById('screen-explain'),btn=document.getElementById('btn-next');
  if(!screen||!btn||!screen.contains(btn))return;
  const style=document.createElement('style');
  style.textContent=`
    .walk-next-dock{display:none;position:fixed;z-index:800;left:50%;bottom:0;transform:translateX(-50%);
      width:100%;max-width:480px;box-sizing:border-box;background:var(--bg);border-top:1px solid var(--border);
      padding:6px max(12px,env(safe-area-inset-right,0px)) calc(6px + env(safe-area-inset-bottom,0px)) max(12px,env(safe-area-inset-left,0px));}
    #screen-explain.active + .walk-next-dock{display:grid;}
    #screen-explain.active{padding-bottom:calc(var(--walk-dock-height,calc(61px + env(safe-area-inset-bottom,0px))) + 8px);}
    #screen-explain.active ~ .voice-notice{bottom:calc(var(--walk-dock-height,calc(61px + env(safe-area-inset-bottom,0px))) + 8px);}
    .walk-next-dock > *{grid-area:1/1;min-width:0;}
    .walk-next-dock #btn-next{margin:0;width:100%;min-height:48px;padding:8px 12px;line-height:1.35;letter-spacing:.08em;overflow-wrap:anywhere;}
    .walk-next-dock #btn-next:focus-visible{outline:2px solid var(--ink);outline-offset:2px;}
    .walk-next-dock #btn-next:disabled,.walk-next-dock[data-guide] #btn-next{visibility:hidden;pointer-events:none;}
    .walk-next-dock #btn-next:disabled{font-size:0;line-height:0;letter-spacing:0;}
    .walk-next-dock #btn-next:disabled::after{content:attr(data-orig-text);font:var(--font-size-heading)/1.35 var(--font-title);letter-spacing:.08em;}
    .walk-next-dock .walk-next-status{visibility:hidden;place-self:center;text-align:center;color:var(--muted);font-size:13px;line-height:1.45;pointer-events:none;}
    .walk-next-dock #btn-next:disabled + .walk-next-status,.walk-next-dock[data-guide] .walk-next-status{visibility:visible;}
  `;
  document.head.append(style);
  const dock=document.createElement('div'),status=document.createElement('span');
  dock.className='walk-next-dock';status.className='walk-next-status';status.setAttribute('role','status');
  screen.after(dock);dock.append(btn,status);
  function updateStatus(){
    const label=t('🔊 音声ガイド再生中…').replace(/^🔊\s*/u,'').replace(/(?:…|\.{3})$/u,'').trim();
    if(status.textContent!==label)status.textContent=label;
  }
  function measure(){
    const h=Math.ceil(dock.getBoundingClientRect().height);
    if(h>0)document.body.style.setProperty('--walk-dock-height',h+'px');
  }
  updateStatus();
  const observer=new MutationObserver(()=>{updateStatus();measure();});
  observer.observe(screen,{attributes:true,attributeFilter:['class']});
  observer.observe(btn,{attributes:true,attributeFilter:['disabled'],childList:true,subtree:true,characterData:true});
  if(typeof ResizeObserver==='function')new ResizeObserver(measure).observe(dock);
  else window.addEventListener('resize',measure);
  measure();

  // A configured time limit may unlock the native button before the initial audio ends.
  // Wait for the original sequence callback; never start or stop sound from this view.
  let initialGuide=null;
  function endGuide(token){if(token===initialGuide){initialGuide=null;delete dock.dataset.guide;}}
  const playInitial=playArriveSequence;
  playArriveSequence=function(spot,onComplete){
    if(!nextButtonLocked||onComplete!==unlockNextButton)return playInitial.apply(this,arguments);
    const token=initialGuide={};dock.dataset.guide='';updateStatus();
    try{
      return playInitial.call(this,spot,function(...args){
        if(token!==initialGuide)return; // an interrupted/superseded clip must not unlock the next arrival
        endGuide(token);return onComplete.apply(this,args);
      });
    }catch(error){
      if(token===initialGuide){endGuide(token);unlockNextButton();}
      throw error;
    }
  };
  const stop=stopVoice;
  stopVoice=function(...args){endGuide(initialGuide);return stop.apply(this,args);};
  btn.addEventListener('click',e=>{if(initialGuide){e.preventDefault();e.stopImmediatePropagation();}},true);
})();
