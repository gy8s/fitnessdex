/* FitnessDex 0.7 — compact Strength/Bodyweight set grid.
 * The existing submitLog() remains the only saving path for quick logging.
 */
(()=>{
'use strict';
const oldRows=formSetRows;
const escSet=s=>String(s??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
function row(e,s,i){
 const reps=s?.reps??'',weight=s?.weight??'',done=Number(reps)>0,loaded=e.mode==='sets';
 return '<div class="setrow fd-set-row '+(done?'fd-set-done':'')+'"'+(s?.restAfterSeconds!=null?' data-rest-after-seconds="'+escSet(s.restAfterSeconds)+'"':'')+'>'+
  '<span class="fd-set-index">'+(i+1)+'</span>'+
  '<button type="button" class="fd-set-mark '+(done?'done':'')+'" aria-label="Set '+(i+1)+': '+(done?'clear recorded reps':'enter reps')+'" onclick="fdSetToggle(this)">'+(done?'✓':'○')+'</button>'+
  (loaded?'<label class="fd-set-input"><small>kg</small><input class="weight" type="number" inputmode="decimal" min="0" max="1000" step="0.5" aria-label="Set '+(i+1)+' weight in kg" value="'+escSet(weight)+'" oninput="fdSetEdited(this)"></label>':'<span class="fd-set-body">Bodyweight</span>')+
  '<div class="fd-set-reps"><button type="button" class="fd-rep-step" aria-label="Decrease reps" onclick="fdRepStep(this,-1)">−</button><label class="fd-set-input"><input class="reps" type="number" inputmode="numeric" readonly min="0" max="1000" step="1" aria-label="Set '+(i+1)+' repetitions; tap to add one, hold to type" value="'+escSet(reps)+'" oninput="fdSetEdited(this)" onclick="fdRepTap(this)" onpointerdown="fdRepPress(this)" onpointerup="fdRepRelease()" onpointercancel="fdRepRelease()" onblur="this.readOnly=true" onkeydown="if(event.key===\'Enter\'){this.readOnly=false;this.focus();}"></label><button type="button" class="fd-rep-step" aria-label="Increase reps" onclick="fdRepStep(this,1)">+</button></div>'+
  '<button type="button" class="fd-set-remove" aria-label="Remove set '+(i+1)+'" onclick="fdSetRemove(this)">×</button><details class="fd-set-timing" '+(s?.durationSeconds?'open':'')+'><summary>Set time (optional)</summary><div class="row"><input class="fd-set-seconds" aria-label="Set duration in seconds" type="number" min="1" max="86400" inputmode="numeric" value="'+escSet(s?.durationSeconds??'')+'" placeholder="Seconds"><button type="button" onclick="fdSetTime(this)">Start timer</button></div></details></div>';
}
formSetRows=function(e,existing){
 if(!['sets','bodysets'].includes(e?.mode))return oldRows(e,existing);
 const s=Array.isArray(existing?.sets)&&existing.sets.length?existing.sets:Array.from({length:3},()=>({weight:'',reps:''}));
 return '<div class="fd-set-grid">'+s.map((entry,i)=>row(e,entry,i)).join('')+'</div>';
};
let pressTimer=null;
function changeReps(input,delta){if(!input)return;input.value=String(Math.max(0,Math.min(1000,(Number(input.value)||0)+delta)));input.dispatchEvent(new Event('input',{bubbles:true}));}
window.fdRepStep=(b,d)=>changeReps(b.closest('.fd-set-row')?.querySelector('.reps'),d);
window.fdRepTap=input=>{if(input.readOnly)changeReps(input,1);};
window.fdRepRelease=()=>{if(pressTimer!==null)clearTimeout(pressTimer);pressTimer=null;};
window.fdRepPress=input=>{window.fdRepRelease();pressTimer=setTimeout(()=>{input.readOnly=false;input.focus();try{input.select();}catch(e){}},500);};
window.fdSetTime=b=>{const field=b.closest('.fd-set-timing')?.querySelector('.fd-set-seconds');if(!field)return;if(b.dataset.started){field.value=String(Math.max(1,Math.min(86400,Math.round((Date.now()-Number(b.dataset.started))/1000))));delete b.dataset.started;b.textContent='Start timer';field.dispatchEvent(new Event('input',{bubbles:true}));}else{b.dataset.started=String(Date.now());b.textContent='Stop timer';}};
window.fdSetEdited=function(input){
 const r=input.closest('.fd-set-row');if(!r)return;
 const done=Number(r.querySelector('.reps')?.value)>0;r.classList.toggle('fd-set-done',done);
 const mark=r.querySelector('.fd-set-mark');mark.classList.toggle('done',done);mark.textContent=done?'✓':'○';
 mark.setAttribute('aria-label','Set '+(Number(r.querySelector('.fd-set-index').textContent))+': '+(done?'clear recorded reps':'enter reps'));
};
window.fdSetToggle=function(button){
 const r=button.closest('.fd-set-row'),input=r?.querySelector('.reps');if(!input)return;
 if(Number(input.value)>0){input.value='';window.fdSetEdited(input);window.fdSaveQuickDraft?.();}
 else changeReps(input,1);
};
window.fdSetRemove=function(button){
 const a=document.querySelectorAll('#setrows .setrow');
 if(a.length<=1){const row=button.closest('.fd-set-row');row.querySelector('.reps').value='';window.fdSetEdited(row.querySelector('.reps'));window.fdSaveQuickDraft?.();return;}
 button.closest('.setrow')?.remove();
 document.querySelectorAll('#setrows .setrow').forEach((r,i)=>{
  r.querySelector('.fd-set-index').textContent=String(i+1);
  r.querySelector('.fd-set-mark').setAttribute('aria-label','Set '+(i+1));
 });
 window.fdSaveQuickDraft?.();
};
addSet=function(){
 const e=ex(chosen),holder=document.querySelector('#setrows .fd-set-grid');if(!holder)return;
 const i=holder.querySelectorAll('.setrow').length;if(i>=100)return;
 holder.insertAdjacentHTML('beforeend',row(e,{weight:'',reps:''},i));
 window.fdSaveQuickDraft?.();
};
})();
