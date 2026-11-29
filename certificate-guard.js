(function(){
 'use strict';
 const images=new WeakMap(),$=id=>document.getElementById(id),el=(tag,text)=>{const n=document.createElement(tag);if(text)n.textContent=text;return n;};
 const originalGoal=showGoal,originalScreen=showScreen,originalHome=goHome,originalConfirm=confirmGoHome,originalRenderHome=renderHome;
 let session=null,dialog=null,allow=false,action=null,sequence=0;
 const visible=()=>$('screen-goal').classList.contains('active');
 function message(text){if(session){session.state.message=text;session.status.textContent=text;updateDialog();}}
 function loaded(img){return new Promise((resolve,reject)=>{if(img.complete&&img.naturalWidth)return resolve();const timer=setTimeout(()=>done(false),8000);function done(ok){clearTimeout(timer);img.removeEventListener('load',yes);img.removeEventListener('error',no);ok?resolve():reject(Error('画像を読み込めません'));}const yes=()=>done(true),no=()=>done(false);img.addEventListener('load',yes);img.addEventListener('error',no);});}
 function toBlob(canvas){return new Promise((resolve,reject)=>{try{canvas.toBlob(b=>b?resolve(b):reject(Error('画像を生成できません')),'image/png');}catch{reject(Error('表示画像の読み出しがCORSで制限されています'));}});}
 async function drawImage(img){await loaded(img);const c=document.createElement('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight;c.getContext('2d').drawImage(img,0,0);return toBlob(c);}
 function download(blob,name){const url=URL.createObjectURL(blob),a=el('a');a.href=url;a.download=name;try{document.body.append(a);a.click();}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),10000);}}
 async function prepareImage(img,url,status){const existing=images.get(img),prior=existing?.url&&img.getAttribute('src')===existing.url?existing:null;if(existing?.loading&&existing.source===url)return existing.promise;if(!prior&&existing?.url)URL.revokeObjectURL(existing.url);const record={blob:prior?.blob||null,url:prior?.url||null,source:url,loading:true};images.set(img,record);record.promise=(async()=>{try{const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),8000);let res;try{res=await fetch(url,{signal:controller.signal});}finally{clearTimeout(timer);}if(!res.ok)throw Error('元画像の取得に失敗');const blob=await res.blob();if(!blob.type.startsWith('image/'))throw Error('画像の形式が不正');const objectUrl=URL.createObjectURL(blob),probe=new Image();probe.src=objectUrl;try{await loaded(probe);}catch(e){URL.revokeObjectURL(objectUrl);throw e;}if(images.get(img)!==record){URL.revokeObjectURL(objectUrl);return;}if(record.url)URL.revokeObjectURL(record.url);record.blob=blob;record.url=objectUrl;img.src=objectUrl;await loaded(img);if(status)status.textContent='表示した画像を保持しました。同じ画像を保存できます。';}catch(e){if(images.get(img)!==record)return;record.error=e.message;if(record.blob){if(status)status.textContent='再取得に失敗しました。現在表示中の画像を保持しています。';}else{img.src=url;try{await loaded(img);record.blob=await drawImage(img);if(status)status.textContent='元画像の取得は失敗しましたが、表示できた画像を保持しました。';}catch{if(status)status.textContent='元画像を保存用に取得できません。表示できている場合は「画像を開く」から保存するかスクリーンショットをご利用ください。';}}}finally{record.loading=false;}})();return record.promise;}
 window.CertificateGuard={prepareSeal:(img,url)=>prepareImage(img,url),prepareReward:(img,status,spec)=>prepareImage(img,spec.image_url,status),saveReward:async(panel,spec)=>{const img=panel.querySelector('img');return save('reward',img,spec.course_id);}};
 async function imageData(img){const record=images.get(img);if(record?.loading)await record.promise;let blob=record?.blob;if(!blob)blob=await drawImage(img);return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(Error('画像を読み出せません'));reader.readAsDataURL(blob);});}
 // Export-only layout: keep the labels centered and let long headings fit on one line.
 function fitExportLabel(node,maxWidth,align='center'){
   if(!node||!node.textContent.trim()||maxWidth<=0)return;
   Object.assign(node.style,{width:'auto',height:'auto',minWidth:'0',whiteSpace:'nowrap',
     wordBreak:'normal',overflowWrap:'normal',textAlign:align});
   const style=getComputedStyle(node),fontSize=parseFloat(style.fontSize),spacing=parseFloat(style.letterSpacing);
   const range=document.createRange();range.selectNodeContents(node);
   const width=range.getBoundingClientRect().width;
   // Allow for small differences in font metrics in the serialized SVG.
   const limit=Math.max(1,maxWidth*.94);
   const scale=width>limit?limit/width:1;
   if(scale<1)node.style.fontSize=(fontSize*scale)+'px';
   if(Number.isFinite(spacing)){
     node.style.letterSpacing=(spacing*scale)+'px';
     // CSS tracking also adds spacing after the last glyph. Balance it visually.
     if(align==='center')node.style.textIndent=(spacing*scale)+'px';
   }
 }
 function fitExportLabels(clone){
   const row=clone.querySelector('.cert-sho-title-row');
   const title=row?.querySelector('#cert-sho-title');
   if(title){
     Object.assign(row.style,{height:'auto',display:'grid',
       gridTemplateColumns:'minmax(0,1fr) auto minmax(0,1fr)'});
     for(const rule of row.querySelectorAll('.cert-sho-rule')){
       Object.assign(rule.style,{width:'auto',minWidth:'0',justifySelf:'stretch'});
     }
     const gap=parseFloat(getComputedStyle(row).columnGap)||0;
     fitExportLabel(title,row.clientWidth-2*gap);
   }
   const label=clone.querySelector('.cert-sho-course-label');
   if(label)fitExportLabel(label,label.parentElement.clientWidth-
     parseFloat(getComputedStyle(label.parentElement).paddingLeft)-
     parseFloat(getComputedStyle(label.parentElement).paddingRight));
   const footer=clone.querySelector('.cert-sho-footer');
   const issuer=footer?.querySelector('#cert-issuer');
   if(issuer?.textContent.trim()){
     const seal=footer.querySelector('.cert-sho-seal');
     footer.style.height='auto';
     if(seal)seal.style.flexShrink='0';
     issuer.style.flex='0 1 auto';
     const initialGap=parseFloat(getComputedStyle(footer).columnGap)||0;
     const sealWidth=seal?.offsetWidth||0;
     const overhang=seal?Math.ceil(Math.max(0,(seal.getBoundingClientRect().width-sealWidth)/2)):0;
     const gap=Math.max(initialGap,overhang+3);
     if(seal)footer.style.columnGap=gap+'px';
     fitExportLabel(issuer,footer.clientWidth-(seal?sealWidth+gap:0),'right');
   }
 }
 async function snapshot(){const root=document.querySelector('.cert-sho');await Promise.race([document.fonts.ready,new Promise(r=>setTimeout(r,3000))]);await Promise.all([...root.querySelectorAll('img')].filter(img=>!img.closest('#goal-reward')).map(img=>images.get(img)?.promise));const rect=root.getBoundingClientRect(),clone=root.cloneNode(true),sources=[root,...root.querySelectorAll('*')],copies=[clone,...clone.querySelectorAll('*')];for(let i=0;i<sources.length;i++){const source=sources[i],copy=copies[i];if(source.closest('#goal-reward,.cert-sho-buttons,.certificate-controls,.cert-sho-screenshot')){copy.remove();continue;}const style=getComputedStyle(source);for(const prop of style){const value=style.getPropertyValue(prop);if(/url\(/.test(value)&&!value.includes('data:'))throw Error('外部背景画像の読み出しに制限があります');copy.style.setProperty(prop,value);}copy.style.animation='none';copy.style.transition='none';for(const a of [...copy.attributes])if(a.name.startsWith('on'))copy.removeAttribute(a.name);if(source.tagName==='IMG'){if(style.display==='none'||!source.getAttribute('src')){copy.remove();continue;}copy.setAttribute('src',await imageData(source));copy.removeAttribute('srcset');}}
 clone.querySelectorAll('script,iframe,button,a,#goal-reward,.cert-sho-buttons,.cert-sho-screenshot,.certificate-controls').forEach(n=>n.remove());clone.querySelector('.cert-sho-inner').style.height='auto';clone.style.margin='0';clone.style.width=rect.width+'px';clone.style.height='auto';clone.style.maxWidth='none';const measure=el('div');measure.style.cssText='position:fixed;left:-10000px;top:0;pointer-events:none';measure.append(clone);document.body.append(measure);let contentHeight;try{fitExportLabels(clone);contentHeight=Math.ceil(clone.getBoundingClientRect().height);}finally{measure.remove();}clone.setAttribute('xmlns','http://www.w3.org/1999/xhtml');const html=new XMLSerializer().serializeToString(clone),svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+Math.ceil(rect.width)+'" height="'+contentHeight+'"><foreignObject width="100%" height="100%">'+html+'</foreignObject></svg>';return {svg,width:Math.ceil(rect.width),height:contentHeight};}
 async function asset(){if(session.asset)return session.asset;if(!session.svg)session.svg=await snapshot();const {svg,width,height}=session.svg,img=new Image();img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);await loaded(img);const c=document.createElement('canvas');c.width=width*2;c.height=height*2;c.getContext('2d').drawImage(img,0,0,c.width,c.height);session.asset=await toBlob(c);return session.asset;}
 async function save(kind='certificate',img=null,name=null,share=false){if(!session||!session.state.begin())return false;const current=session;message('表示中の修了証を保存用に準備しています…');setBusy(true);try{let blob;if(kind==='reward'){const rec=images.get(img);if(rec?.loading)await rec.promise;blob=rec?.blob||await drawImage(img);}else if(kind==='svg'){if(!current.svg)current.svg=await snapshot();blob=new Blob([current.svg.svg],{type:'image/svg+xml'});}else blob=await asset();if(current!==session)throw Error('表示が変更されました');const extension=blob.type.includes('svg')?'svg':blob.type.includes('jpeg')?'jpg':blob.type.includes('webp')?'webp':'png',filename=(String(name||current.name||'certificate').replace(/[\\/:*?"<>|]/g,'').slice(0,50)||'certificate')+'_certificate.'+extension;if(share){const file=new File([blob],filename,{type:blob.type});if(!navigator.share||!navigator.canShare?.({files:[file]}))throw Error('このブラウザーでは画像ファイルの共有に対応していません');await navigator.share({files:[file],title:current.name});}else download(blob,filename);current.state.requestedSave();message(share?'共有操作から戻りました。端末保存を確認してください。':'保存要求済み・完了未確認。端末のダウンロードを確認してください。');return true;}catch(e){current.state.fail(e.name==='AbortError'?'共有を取り消しました。画面を保持しています。':e.message+'。修了証は保持しています。');message(current.state.message+' 同内容のSVG保存、またはスクリーンショットをご利用ください。');return false;}finally{setBusy(false);}}
 downloadCertificate=()=>save();
 function setBusy(on){session?.controls.querySelectorAll('button').forEach(b=>b.disabled=on);updateDialog();}
 function closeDialog(){dialog?.remove();dialog=null;action=null;session?.controls.querySelector('button')?.focus();}
 function leave(fn){allow=true;try{fn();}finally{allow=false;}}
 function updateDialog(){if(!dialog||!session)return;dialog.querySelector('[role=status]').textContent=session.state.message;dialog.querySelectorAll('[data-save],[data-skip]').forEach(b=>b.disabled=session.state.busy);dialog.querySelector('[data-confirm]').disabled=session.state.busy||!session.state.requested;}
 function ask(fn){if(dialog)return;action=fn;dialog=el('section');dialog.className='certificate-dialog';dialog.setAttribute('role','dialog');dialog.setAttribute('aria-modal','true');dialog.setAttribute('aria-label','修了証を保存してから離れる');const body=el('div');body.className='certificate-dialog-body';body.append(el('h2','修了証はまだ保存確認されていません'),el('p','保存操作のあと、端末に保存できたことを確認してください。この画面を離れても同じページ内では再表示できます。再読込やブラウザー終了後の再表示は保証できません。'));const status=el('p');status.setAttribute('role','status');body.append(status);const saveButton=el('button','保存する');saveButton.dataset.save='';saveButton.onclick=()=>save();const back=el('button','この画面に戻る');back.onclick=closeDialog;const skip=el('button','保存せず離れる');skip.dataset.skip='';skip.onclick=()=>{const fn=action;session.state.dismissed=true;closeDialog();leave(fn);};const done=el('button','端末への保存を確認して離れる');done.dataset.confirm='';done.onclick=()=>{if(!session.state.confirm())return;const fn=action;closeDialog();leave(fn);};body.append(saveButton,back,skip,done);dialog.append(body);dialog.onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();closeDialog();}if(e.key==='Tab'){const items=[...body.querySelectorAll('button')].filter(x=>!x.disabled);if(e.shiftKey&&document.activeElement===items[0]){e.preventDefault();items.at(-1).focus();}else if(!e.shiftKey&&document.activeElement===items.at(-1)){e.preventDefault();items[0].focus();}}};document.body.append(dialog);updateDialog();saveButton.focus();}
 function guard(fn){if(!allow&&session&&visible()&&session.state.needsGuard()){ask(fn);return false;}fn();return true;}
 showScreen=function(id){if(id!=='screen-goal')return guard(()=>originalScreen(id));return originalScreen(id);};
 goHome=function(){return guard(()=>originalHome());};
 confirmGoHome=function(){if(session&&visible()&&session.state.needsGuard()){ask(()=>originalHome());return;}originalConfirm();};
 showGoal=function(){if(session&&visible()&&session.state.needsGuard()){ask(()=>showNewGoal());return;}return showNewGoal();};
 function showNewGoal(){sequence++;originalGoal();session?.controls.remove();const controls=el('section');controls.className='certificate-controls';const status=el('p','未保存。表示中の修了証を保存できます。');status.setAttribute('role','status');const downloadButton=el('button','表示中の修了証を保存'),share=el('button','共有して保存'),svg=el('button','同内容のSVGを保存'),confirm=el('button','端末への保存を確認した');downloadButton.onclick=()=>save();share.onclick=()=>save('certificate',null,null,true);share.hidden=!navigator.share;svg.onclick=()=>save('svg');confirm.onclick=()=>{if(session.state.confirm())message('利用者が端末への保存を確認しました。');else message('先に保存操作を行い、端末の保存を確認してください。');};controls.append(status,downloadButton,share,svg,confirm);document.querySelector('.cert-sho-buttons').before(controls);document.querySelector('.cert-sho-btn-download').hidden=true;session={id:sequence,state:new CertificateState.State(),controls,status,name:$('cert-course').textContent,asset:null,svg:null};return session;}
 renderHome=function(){originalRenderHome();document.querySelectorAll('.certificate-reopen').forEach(x=>x.remove());if(session){const button=el('button','直前の修了証をもう一度見る');button.className='certificate-reopen';button.onclick=()=>{session.state.dismissed=false;originalScreen('screen-goal');};($('home-body')||$('screen-home')).append(button);}};
 window.addEventListener('popstate',e=>{if(session&&visible()&&session.state.needsGuard()){e.stopImmediatePropagation();history.pushState({screen:'certificate'},'');ask(()=>originalHome());}},{capture:true});
 window.addEventListener('beforeunload',e=>{if(session&&visible()&&session.state.needsGuard()){e.preventDefault();e.returnValue='';}});
})();
