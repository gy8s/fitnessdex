/* FitnessDex 0.6 — one decision per logging screen. */
(() => {
'use strict';
let stage='type', category=null, family=null, query='', returnStage='variants';
const baseNavigate=navigate, baseChoose=choose, baseSubmit=submitLog, baseEdit=editLog, baseDexRoot=openDexRoot;
let holdStarted=null, holdTick=null, holdResult=null, holdSide=null;
let undoCopy=null;
let submitting=false;
let logOrigin='home';
const categoryNames={
 'Calisthenics':['◆','Bodyweight','Push-ups, pull-ups and core'],
 'Weight training':['▥','Weights','Squats, pressing and pulling'],
 'Flexibility & mobility':['◎','Mobility','Stretches and controlled movement'],
 'Cardio':['↗','Cardio','Walking, running, swimming and cycling']
};
const simplify=s=>String(s||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const top=()=>window.scrollTo({top:0,behavior:'instant'});
function familyName(e){
 if(e.cat==='Calisthenics'&&/push[ -]?up/i.test(e.name))return 'Push-ups';
 if(e.cat==='Weight training'&&/squat/i.test(e.name))return 'Squats';
 return familyOf(e);
}
function familiar(cat=null){
 const records=new Map();
 for(const l of S.logs){
  const e=ex(l.id);if(!e||(cat&&cat!==e.cat))continue;
  const old=records.get(e.id)||{e,uses:0,last:0};
  old.uses++;old.last=Math.max(old.last,logWhen(l)||0);
  records.set(e.id,old);
 }
 return [...records.values()].sort((a,b)=>b.uses-a.uses||b.last-a.last).slice(0,5).map(x=>x.e);
}
function stepLabel(position){return 'Step '+position.step+' of '+position.total;}
function item(e){
 const paths=dexPathPositions(e.id);
 const skill=[dexDifficulty(e),paths.length===1?stepLabel(paths[0]):''].filter(Boolean).join(' · ');
 return '<button class="fd-option" type="button" onclick="fdSelectExercise(\''+e.id+'\')"><span><strong>'+esc(e.name)+'</strong><small>'+esc(skill||familyName(e))+'</small></span><span class="fd-arrow" aria-hidden="true">›</span></button>';
}
function exerciseHeading(e){
 const paths=dexPathPositions(e.id),difficulty=dexDifficultyTag(e);
 return '<header class="fd-step-hero"><small>'+esc(e.cat)+'</small><h1>'+esc(e.name)+'</h1>'
  +(difficulty?'<div class="fd-log-skill">'+difficulty
   +(paths.length===1?'<span>'+stepLabel(paths[0])+'</span>':'')
   +(paths.length>1?'<details><summary>View skill tree</summary><ul>'+paths.map((path,index)=>'<li><button type="button" onclick="fdOpenLogSkillTree('+index+')">'
    +esc(path.name)+' · '+stepLabel(path)+'</button></li>').join('')+'</ul></details>':'')+'</div>':'')+'</header>';
}
function comparableResult(e,entry){
 const result=logMetrics(entry);
 let value,unit,descending=true;
 switch(e.mode){
  case 'sets': {
   const heaviest=(entry.sets||[]).reduce((best,set)=>
    !best||set.weight>best.weight||set.weight===best.weight&&set.reps>best.reps?set:best,null);
   if(!heaviest)return null;
   return {score:heaviest.weight,tie:heaviest.reps,value:heaviest.weight,unit:'kg',label:heaviest.weight+' kg × '+heaviest.reps};
  }
  case 'bodysets':
   value=entry.mode==='reps'?result.reps:result.bestReps;
   unit=entry.mode==='reps'?'total reps':'reps in one set';
   break;
  case 'time': value=result.seconds;unit='s';break;
  case 'duration': value=result.minutes;unit='min';break;
  case 'distance': value=result.distance;unit='km';break;
  case 'range': value=result.range;unit='cm gap';descending=false;break;
  default: return null;
 }
 if(!Number.isFinite(value)||(descending&&value<=0))return null;
 return {score:descending?value:-value,tie:0,value,unit,label:round(value,2)+' '+unit};
}
function resultRows(e){
 return logsFor(e.id).map(entry=>({entry,result:comparableResult(e,entry)})).filter(row=>row.result);
}
function sameResultType(e,a,b){
 return a.mode===b.mode&&(!e.side||(a.side||'both')===(b.side||'both'));
}
function compareResults(a,b){return a.score-b.score||a.tie-b.tie;}
function latestResult(rows){
 return rows.reduce((last,row)=>!last||logWhen(row.entry)>=logWhen(last.entry)?row:last,null);
}
function bestResult(rows){
 return rows.reduce((best,row)=>!best||compareResults(row.result,best.result)>0?row:best,null);
}
function matchingResults(e,side){
 const results=resultRows(e);
 if(e.mode==='time'||e.side){
  return results.filter(row=>row.entry.id===e.id&&sameResultType(e,row.entry,{mode:e.mode,side}));
 }
 return results;
}
function exerciseComparison(e,side,running){
 const results=matchingResults(e,side);
 const previousSets=['sets','bodysets'].includes(e.mode)?previousSetLog(e,side):null;
 const latest=previousSets?results.find(row=>row.entry===previousSets):latestResult(results);
 if(!latest)return '';
 const best=bestResult(results.filter(row=>sameResultType(e,row.entry,latest.entry)));
 const lastSide=latest.entry.side||'both';
 const sideLabel=e.side?' ('+(lastSide==='both'?'both sides':lastSide)+')':'';
 const copy=previousSets?'<button class="small" type="button" onclick="prefillSets()">Copy '+previousSets.sets.length+' '+(previousSets.sets.length===1?'set':'sets')+'</button>'
  :e.mode==='time'?'<button id="fd-copy-last-hold" class="small" type="button" onclick="fdCopyLastHold()"'
   +(running?' disabled':'')+'>Copy '+esc(latest.result.label)+'</button>':'';
 return '<div class="fd-log-comparison"><dl><div><dt>Last'+esc(sideLabel)+'</dt><dd>'+esc(latest.result.label)
  +'</dd></div><div><dt>Best</dt><dd>'+esc(best.result.label)+'</dd></div></dl>'+copy+'</div>';
}
function logCopyTarget(){
 const mode=ex(chosen)?.mode;
 return mode==='time'?$('value'):['sets','bodysets'].includes(mode)?$('setrows'):null;
}
const performanceValue=target=>target.id==='setrows'?readSetRows():target.value;
const signature=target=>JSON.stringify(performanceValue(target));
window.fdCopiedLogSide=()=>{
 const target=logCopyTarget();
 return target?.dataset.copySide&&target.dataset.copyValue===signature(target)?target.dataset.copySide:null;
};
function markCopiedSide(target,side){
 if(side){
  target.dataset.copySide=side;
  target.dataset.copyValue=signature(target);
 }else{
  delete target.dataset.copySide;
  delete target.dataset.copyValue;
 }
}
window.fdUpdateLogCopyUndo=()=>{
 const button=$('fd-undo-log-copy');
 if(!button)return;
 const target=logCopyTarget();
 button.hidden=holdStarted!==null||!target||undoCopy?.target!==target||undoCopy.after!==signature(target);
};
window.fdMarkLogCopy=(target,before,beforeSide)=>{
 const side=ex(chosen)?.side?$('side')?.value:null;
 markCopiedSide(target,side);
 const after=signature(target);
 const entered=Array.isArray(before)?before.some(row=>row.reps!==''||row.weight!==''):Boolean(before);
 if(entered&&JSON.stringify(before)!==after)undoCopy={target,before,beforeSide,after};
 window.fdUpdateLogCopyUndo();
};
window.fdRestoreCopiedLogSide=side=>{
 const target=logCopyTarget();
 if(target&&ex(chosen)?.side&&side&&side===$('side')?.value)markCopiedSide(target,side);
};
window.fdUndoLogCopy=()=>{
 const target=logCopyTarget();
 if(!target||undoCopy?.target!==target||undoCopy.after!==signature(target)||holdStarted!==null)return;
 const {before,beforeSide}=undoCopy;
 undoCopy=null;
 if(target.id==='setrows')target.innerHTML=formSetRows(ex(chosen),{sets:before});
 else target.value=before;
 markCopiedSide(target,beforeSide);
 window.fdUpdateLogCopyUndo();
 target.dispatchEvent(new Event('input',{bubbles:true}));
};
window.fdRefreshLogComparison=()=>{
 const panel=$('fd-log-previous'),e=ex(chosen);
 if(panel&&e)panel.innerHTML=exerciseComparison(e,$('side')?.value||'both',holdStarted!==null);
};
window.fdChangeLogSide=()=>{
 const side=$('side');
 if(!side)return;
 if(holdStarted!==null&&holdSide){
  side.value=holdSide;
  return;
 }
 const target=logCopyTarget(),copiedSide=window.fdCopiedLogSide();
 undoCopy=null;
 if(target&&copiedSide&&copiedSide!==side.value){
  if(target.id==='setrows')target.innerHTML=formSetRows(ex(chosen),null);
  else{
   target.value='';
   holdResult=null;
   const clock=$('fd-hold-clock'),toggle=$('fd-hold-toggle');
   if(clock&&toggle){clock.textContent='00:00';toggle.textContent='Start timer';}
  }
  if($('fd-hold-earlier'))$('fd-hold-earlier').value='';
  markCopiedSide(target,null);
  toast('Previous value cleared for '+side.value+'.');
 }
 if(target&&target.dataset.copySide!==side.value)markCopiedSide(target,null);
 if(!editId&&ex(chosen)?.mode==='time'&&$('fd-hold-earlier'))$('fd-hold-earlier').value='';
 window.fdRefreshLogComparison();
 window.fdUpdateLogCopyUndo();
};
window.fdCopyLastHold=()=>{
 const e=ex(chosen),input=$('value');
 if(tab!=='log'||stage!=='record'||editId||e?.mode!=='time'||!input||input.disabled||holdStarted!==null)return;
 const latest=latestResult(matchingResults(e,$('side')?.value||'both'));
 if(!latest)return;
 const before=input.value,beforeSide=window.fdCopiedLogSide();
 input.value=String(latest.result.value);
 window.fdMarkLogCopy(input,before,beforeSide);
 input.dispatchEvent(new Event('input',{bubbles:true}));
};
function savedComparison(saved){
 if(!saved)return '';
 const e=ex(saved.id),current=e&&comparableResult(e,saved);
 if(!current)return '';
 const others=resultRows(e).filter(row=>logId(row.entry)!==logId(saved)&&sameResultType(e,row.entry,saved));
 const last=latestResult(others.filter(row=>logWhen(row.entry)<=logWhen(saved)));
 if(!last)return '';
 const best=bestResult(others);
 const tiedWeight=e.mode==='sets'&&current.score===last.result.score;
 const delta=round(tiedWeight?current.tie-last.result.tie:current.value-last.result.value,2);
 const unit=tiedWeight||current.unit==='reps in one set'?'reps':current.unit;
 const change=delta===0?'Same as last time':(delta>0?'+':'−')+Math.abs(delta)+' '+unit+' since last time';
 return '<div class="fd-logged-progress"><span>'+esc(change)+'</span>'
  +(compareResults(current,best.result)>0?'<strong>New personal best</strong>':'')+'</div>';
}
function back(label,number){return '<div class="fd-stepback"><button onclick="fdLogBack()">‹ Back</button><span>'+esc(label)+' · '+number+'/4</span></div>';}
function frequent(cat){const r=familiar(cat);return r.length?'<section class="fd-step-section"><div class="fd-section-label"><h2>Recent &amp; frequent</h2></div><div class="fd-option-list">'+r.map(e=>item(e)).join('')+'</div></section>':'';}
function categories(){return '<div class="fd-step-screen"><header class="fd-step-hero"><h1>Log activity</h1></header><div class="fd-category-list">'+CATS.map(cat=>{
 const [symbol,name,note]=categoryNames[cat];
 return '<button class="fd-category-option" data-cat="'+esc(cat)+'" onclick="fdPickActivityType(this.dataset.cat)"><span class="fd-category-symbol" aria-hidden="true">'+symbol+'</span><span><strong>'+esc(name)+'</strong><small>'+esc(note)+'</small></span><span class="fd-arrow" aria-hidden="true">›</span></button>';
 }).join('')+'</div>'+frequent()+'</div>';}
function find(){
 const exercises=DATA.filter(e=>e.cat===category),families=[...new Set(exercises.map(familyName))].sort((a,b)=>a.localeCompare(b)),q=simplify(query);
 let content;
 if(q){
  const results=exercises.filter(e=>simplify(e.name).includes(q)||simplify(familyName(e)).includes(q));
  content='<div class="fd-section-label"><h2>Matching exercises</h2><small>'+results.length+' found</small></div><div class="fd-option-list">'+results.slice(0,60).map(e=>item(e)).join('')+'</div>';
  if(!results.length)content='<p class="fd-step-empty">Nothing found in this activity type. Try another search.</p>';
 }else{
  content=frequent(category)+'<section class="fd-step-section"><div class="fd-section-label"><h2>Exercise groups</h2></div><div class="fd-option-list fd-group-list">'+families.map(f=>{
   const count=exercises.filter(e=>familyName(e)===f).length;
   return '<button class="fd-option" data-group="'+esc(f)+'" onclick="fdPickExerciseGroup(this.dataset.group)"><span><strong>'+esc(f)+'</strong><small>'+count+' '+(count===1?'exercise':'variations')+'</small></span><span class="fd-arrow" aria-hidden="true">›</span></button>';
  }).join('')+'</div></section>';
 }
 return '<div class="fd-step-screen">'+back('Find exercise',2)+'<header class="fd-step-hero"><small>'+esc(category)+'</small><h1>Find an exercise</h1></header><label class="fd-search-label" for="fd-exercise-search">Search exercises</label><input id="fd-exercise-search" class="fd-exercise-search" type="search" autocomplete="off" placeholder="Search exercise or group" value="'+esc(query)+'" oninput="fdExerciseQuery(this.value)"><div class="fd-find-results">'+content+'</div></div>';
}
function variants(){const exercises=DATA.filter(e=>e.cat===category&&familyName(e)===family);
 return '<div class="fd-step-screen">'+back('Choose variation',3)+'<header class="fd-step-hero"><small>'+esc(category)+'</small><h1>'+esc(family)+'</h1></header><div class="fd-option-list">'+exercises.map(e=>item(e)).join('')+'</div></div>';
}
function method(){const e=ex(chosen);return '<div class="fd-step-screen fd-method-screen">'+back('Training method',4)+exerciseHeading(e)+'<div class="fd-option-list"><button class="fd-option fd-method-choice" onclick="fdQuickLog()"><span><strong>Just log sets and reps</strong><small>Record what you actually complete, without targets</small></span><span class="fd-arrow" aria-hidden="true">›</span></button><button class="fd-option fd-method-choice" onclick="fdStartProgression(\''+e.id+'\')"><span><strong>Follow a progression</strong><small>Suggested sets, variations, recovery and persistence awards</small></span><span class="fd-arrow" aria-hidden="true">›</span></button></div></div>';}
function holdSeconds(){return Math.max(0,Math.floor((performance.now()-holdStarted)/1000));}
function holdClock(seconds){return String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0');}
function holdTimer(){
 const running=holdStarted!==null;
 return `<div class="fd-hold-timer">
   <div id="fd-hold-clock" role="timer" aria-label="Elapsed time">${holdClock(running?holdSeconds():holdResult??0)}</div>
   <button id="fd-hold-toggle" class="primary" type="button" onclick="fdToggleHold()">${running?'Stop timer':holdResult===null?'Start timer':'Start next hold'}</button>
 </div>`;
}
function keepHoldScreenOn(enabled){
 window.Capacitor?.Plugins?.HoldTimer?.setScreenOn({enabled}).catch(()=>{});
}
function stopHoldTimer(){
 if(holdStarted===null)return;
 clearInterval(holdTick);
 holdStarted=null;
 holdTick=null;
 keepHoldScreenOn(false);
}
function clearHoldTimer(){stopHoldTimer();holdResult=null;holdSide=null;}
window.fdToggleHold=()=>{
 const display=$('fd-hold-clock'),button=$('fd-hold-toggle'),value=$('value'),saveButton=$('fd-hold-save'),copyButton=$('fd-copy-last-hold');
 const side=ex(chosen)?.side?$('side'):null;
 if(!display||!button||!value||!saveButton)return;
 if(holdStarted===null){
  holdStarted=performance.now();
  holdSide=side?.value||null;
  display.textContent='00:00';
  button.textContent='Stop timer';
  value.disabled=saveButton.disabled=true;
  if(side)side.disabled=true;
  if(copyButton)copyButton.disabled=true;
  window.fdUpdateLogCopyUndo();
  holdTick=setInterval(()=>{
   const clock=$('fd-hold-clock');
   if(clock)clock.textContent=holdClock(holdSeconds());
  },200);
  keepHoldScreenOn(true);
  return;
 }
 const elapsed=holdSeconds();
 stopHoldTimer();
 if(elapsed>0){
  const earlier=$('fd-hold-earlier');
  if(earlier&&holdResult!==null&&Number(value.value)===holdResult){
   const next=[earlier.value.trim(),String(holdResult)].filter(Boolean).join(', ');
   if(!parseHoldDurations(next+', '+elapsed)){toast('Hold limit reached. Save this activity first.');value.disabled=saveButton.disabled=false;if(side)side.disabled=false;if(copyButton)copyButton.disabled=false;button.textContent='Start next hold';display.textContent=holdClock(holdResult??0);holdSide=null;window.fdUpdateLogCopyUndo();return;}
   earlier.value=next;
  }
  holdResult=elapsed;
  value.value=String(elapsed);
  markCopiedSide(value,holdSide);
  undoCopy=null;
 }
 if(side){side.value=holdSide;side.disabled=false;}
 holdSide=null;
 display.textContent=holdClock(holdResult??0);
 button.textContent=holdResult===null?'Start timer':'Start next hold';
 value.disabled=saveButton.disabled=false;
 if(copyButton)copyButton.disabled=false;
 window.fdUpdateLogCopyUndo();
 if(elapsed>0){value.dispatchEvent(new Event('input',{bubbles:true}));window.fdHoldSummary?.();}
};
function record(){
 const e=ex(chosen)||DATA[0], l=editId?S.logs.find(x=>logId(x)===editId):null,m=e.mode;
 const setMode=m==='sets'||m==='bodysets';
 const timedHold=m==='time'&&!l;
 const running=timedHold&&holdStarted!==null;
 const cardio=!l&&(window.fdCardioRecorder?.(e)||'');
 const cardioSession=cardio&&window.fdCardioForSave?.(e);
 const activeCardio=cardioSession&&!cardioSession.finished;
 const defaultSets=l||null;
 const valueTitle=m==='time'?'Seconds':m==='range'?'Gap from floor (cm)':m==='duration'?'Minutes':'Distance (km)';
 const selectedSide=l?.side||holdSide||'both';
 const editSets=l&&setMode?previousSetLog(e,selectedSide):null;
 const side=e.side?'<div class="field"><label for="side">Side</label><select id="side" onchange="fdChangeLogSide()"'+(running?' disabled':'')+'>'+['both','left','right'].map(x=>'<option value="'+x+'" '+(x===selectedSide?'selected':'')+'>'+x+'</option>').join('')+'</select></div>':'';
 const comparison=l?'':'<div id="fd-log-previous">'+exerciseComparison(e,selectedSide,running)+'</div>';
 const undo='<button id="fd-undo-log-copy" class="small" type="button" onclick="fdUndoLogCopy()" hidden>Undo copy</button>';
 const sets=side+comparison+'<label class="fd-record-label">'+(m==='sets'?'Weight and repetitions':'Repetitions per set')+'</label>'
  +'<div id="setrows" oninput="fdUpdateLogCopyUndo()">'+(setMode?formSetRows(e,defaultSets):'')+'</div>'
  +'<div class="fd-set-actions"><button class="small" type="button" onclick="addSet()">+ Add set</button>'
  +(editSets?'<button class="small" type="button" onclick="prefillSets()">Copy '+editSets.sets.length+' '+(editSets.sets.length===1?'set':'sets')+'</button>':'')
  +undo+'</div>';
 const measurement='<div class="field"><label for="value">'+valueTitle+'</label><input id="value" type="number" '
  +(m==='range'?'':'min="0"')+' step="any" oninput="fdUpdateLogCopyUndo()" value="'+esc(l?.value??(timedHold?holdResult||'':''))
  +'" placeholder="'+esc(e.unit)+'"'+(running?' disabled':'')+'></div>';
 const earlier=m==='time'?'<div class="field"><label for="fd-hold-earlier">Other completed holds (seconds, separated by commas)</label><input id="fd-hold-earlier" type="text" inputmode="text" value="'+esc(l?.holds?.length?l.holds.filter((x,i)=>i!==l.holds.indexOf(l.value)).join(', '):'')+'" placeholder="e.g. 20, 30"><small id="fd-hold-summary" class="hint"></small></div>':'';
 const gap=LINKED_RANGE[e.id]?'<div class="field"><label for="fd-linked-range">Floor gap (cm, optional)</label><input id="fd-linked-range" type="number" min="-100" max="200" step="any" value="'+esc(l?.rangeCm??'')+'"></div>':'';
 const metrics=(setMode?sets:side+(timedHold?holdTimer():cardio||'')+comparison+measurement+earlier+(timedHold?undo:''))+gap;
 const extra=m==='distance'||m==='duration'?'<div class="field"><label for="extra">'+(m==='distance'?'Minutes':'Distance (km)')+' (optional)</label><input id="extra" type="number" min="0" step="any" value="'+esc(m==='distance'?l?.minutes??(cardioSession?.finished?Math.round(cardioSession.elapsedMs/60)/1000:''):l?.distance??'')+'"'+(activeCardio?' readonly':'')+'></div>':'';
 const isSwim=m==='duration'&&(e.id==='e051'||['e121','e122','e123','e124'].includes(e.id));
 const swim=isSwim?'<div class="two"><div class="field"><label for="stroke">Stroke</label><select id="stroke">'+['','Front crawl','Breaststroke','Backstroke','Butterfly','Mixed'].map(x=>'<option '+(x===(l?.stroke||'')?'selected':'')+'>'+esc(x)+'</option>').join('')+'</select></div><div class="field"><label for="lengths">Lengths</label><input id="lengths" type="number" min="0" step="1" value="'+esc(l?.lengths??'')+'"></div></div>':'';
 const mobility=e.cat==='Flexibility & mobility'?'<div class="field"><label for="mobilityType">Movement type (optional)</label><select id="mobilityType">'+['','Passive stretch','Active mobility','Controlled end range'].map(x=>'<option '+(x===(l?.mobilityType||'')?'selected':'')+'>'+esc(x)+'</option>').join('')+'</select></div>':'';
 const groupPicker=window.fdWorkoutSelector?window.fdWorkoutSelector(l):'<div class="field"><label>How to save</label><select id="session"><option value="standalone">Standalone</option></select></div>';
 const timedFinish=cardioSession?.finished?new Date(cardioSession.finishedAt):null;
 const details='<details class="fd-log-details"><summary>More details <small>Time, notes, workout</small></summary><div class="fd-log-details-inner"><div class="two"><div class="field"><label for="date">Date</label><input id="date" type="date" value="'+esc(l?.date||(timedFinish?stamp(timedFinish):today()))+'"></div><div class="field"><label for="clock">Time</label><input id="clock" type="time" value="'+(timedFinish?localTime(timedFinish):timeText(l))+'"></div></div>'+mobility+groupPicker+'<div class="field"><label for="notes">Notes (optional)</label><input id="notes" maxlength="500" value="'+esc(l?.notes||'')+'" placeholder="Technique, route, how it felt…"></div></div></details>';
 const saveButton='<div class="fd-save-actions"><button class="primary" onclick="submitLog()"'
  +(timedHold?' id="fd-hold-save"':cardio?' id="fd-cardio-save"':'')+((running||activeCardio)?' disabled':'')+'>'
  +(l?'Save corrections':'Save activity')+'</button></div>';
 return '<div class="fd-step-screen fd-log-record">'+back('Record activity',4)+exerciseHeading(e)+'<section class="fd-entry-card"><h2>'
  +(timedHold?'Time your hold':'Activity details')+'</h2>'+metrics+extra+swim+saveButton+'</section>'+details
  +'<details class="fd-log-details"><summary>Suggested warm-up</summary><p>'+esc(e.cat==='Weight training'?'Easy movement for 3–5 minutes; then lighter practice sets before working weight.':e.cat==='Flexibility & mobility'?'Easy movement and gentle dynamic range before holding. Do not force the stretch.':e.cat==='Calisthenics'?'Easy movement, gentle wrist and shoulder circles or leg swings, then a comfortable easier variation.':'Start at an easy pace and increase gradually.')+'</p></details><details class="fd-log-details"><summary>How to do this exercise</summary><p>'+esc(EXERCISE_GUIDES[e.id]||'')+'</p>'+hybridGuide(e.id)+(window.fdExerciseMediaPanel?.(e.id)||'')+'</details></div>';
}
function done(){const last=S.v4?.lastResult||{},xp=last.xpGain||0;
 const saved=last.logId&&S.logs.find(x=>logId(x)===last.logId);
 const actions=saved?.mode==='time'
  ? '<button class="primary" onclick="fdRepeatHold()">Repeat</button><button onclick="fdNextAfterHold()">Next exercise</button><button onclick="navigate(\'home\')">Finish</button>'
  : '<button class="primary" onclick="navigate(\'log\')">Log another</button><button onclick="navigate(\'home\')">Done for now</button>';
 return '<div class="fd-step-screen fd-logged"><div class="fd-logged-symbol" aria-hidden="true">✓</div><h1>'+esc(last.exercise||'Exercise')+' logged</h1><p>'+esc(last.summary||'')+'</p>'+savedComparison(saved)+(xp?'<div class="fd-logged-xp">+'+Math.round(xp)+' XP</div>':'')+(last.milestones?.length?'<button class="fd-reward-link" onclick="navigate(\'achievements\')">🏆 '+last.milestones.length+' new milestone'+(last.milestones.length===1?'':'s')+' · '+esc(last.milestones.slice(0,2).join(' · '))+' ›</button>':'')+(last.challengeNames?.length?'<button class="fd-reward-link" onclick="navigate(\'achievements\')">★ '+last.challengeNames.length+' challenge'+(last.challengeNames.length===1?'':'s')+' complete · '+esc(last.challengeNames.slice(0,2).join(' · '))+' ›</button>':'')+'<div class="fd-logged-actions">'+actions+(saved?'<button class="fd-undo-last" onclick="fdUndoLastLog()">Undo this log</button>':'')+'</div></div>';
}
window.fdRepeatHold=()=>{
 const saved=S.logs.find(x=>logId(x)===S.v4?.lastResult?.logId);
 if(saved?.mode!=='time')return;
 activeSessionId=saved.sessionId||null;
 choose(saved.id);
 if(saved.side&&$('side')){
  $('side').value=saved.side;
  window.fdRefreshLogComparison();
 }
 if(saved.mobilityType&&$('mobilityType'))$('mobilityType').value=saved.mobilityType;
};
window.fdNextAfterHold=()=>{
 const saved=S.logs.find(x=>logId(x)===S.v4?.lastResult?.logId);
 const exercise=saved&&ex(saved.id);
 if(!exercise)return;
 activeSessionId=saved.sessionId||null;
 category=exercise.cat;
 family=null;
 query='';
 stage='find';
 render();top();
};
window.fdLogStage=()=>stage;
window.fdPickActivityType=cat=>{if(!CATS.includes(cat))return;category=cat;family=null;query='';stage='find';render();top();};
window.fdPickExerciseGroup=group=>{if(!DATA.some(e=>e.cat===category&&familyName(e)===group))return;family=group;stage='variants';render();top();};
window.fdExerciseQuery=value=>{query=value;render();const input=document.getElementById('fd-exercise-search');if(input){input.focus();input.setSelectionRange(value.length,value.length);}};
window.fdSelectExercise=id=>{if(!ex(id))return;returnStage=stage;stage=['sets','bodysets'].includes(ex(id).mode)?'method':'record';family=familyName(ex(id));category=ex(id).cat;editId=null;baseChoose(id);};
window.fdQuickLog=()=>{stage='record';render();top();};
window.fdCanLeaveExercise=()=>{
 if(tab==='progression')return window.fdCanLeaveProgression?.()??true;
 if(tab!=='log'||!editId&&stage!=='record')return true;
 const message=editId?'Discard changes to this exercise?':'Discard this exercise? It won’t be saved.';
 if(!confirm(message))return false;
 if(!editId&&window.fdCardioDiscard?.(chosen)===false)return false;
 window.fdClearQuickDraft?.(chosen,editId);
 clearHoldTimer();
 undoCopy=null;
 return true;
};
window.fdOpenLogSkillTree=index=>{
 const path=dexPathPositions(chosen)[index];
 if(!path||tab!=='log'||!window.fdCanLeaveExercise())return;
 activeSessionId=null;
 editId=null;
 openDexFamily(path.category,path.family);
};
function leaveLog(){
 stage='type';editId=null;activeSessionId=null;
 if(logOrigin==='dex'){tab='dex';render();top();return;}
 navigate(logOrigin);
}
window.fdLogBack=()=>{
 if(!window.fdCanLeaveExercise())return;
 if(editId)return leaveLog();
 if(stage==='record'&&['sets','bodysets'].includes(ex(chosen)?.mode))stage='method';
 else if(stage==='method'||stage==='record'){
  if(!returnStage)return leaveLog();
  stage=returnStage;
 }else if(stage==='variants')stage='find';
 else if(stage==='find'||stage==='done')stage='type';
 else return leaveLog();
 render();top();
};
navigate=function(next){
 if(!window.fdCanLeaveExercise())return false;
 if(tab==='log')activeSessionId=null;
 if(next==='log'){
  if(tab!=='log')logOrigin=tab;
  stage='type';query='';family=null;
 }
 baseNavigate(next);
 return true;
};
choose=function(id){
 const exercise=ex(id);
 if(!exercise||!window.fdCanLeaveExercise())return false;
 if(tab!=='log')logOrigin=tab;
 returnStage=null;
 stage=['sets','bodysets'].includes(exercise.mode)?'method':'record';
 category=exercise.cat;family=familyName(exercise);
 baseChoose(id);
 return true;
};
editLog=function(id){
 if(!S.logs.some(x=>logId(x)===id)||!window.fdCanLeaveExercise())return false;
 if(tab!=='log')logOrigin=tab;
 baseEdit(id);
 return true;
};
openDexRoot=function(){
 if(!window.fdCanLeaveExercise())return false;
 if(tab==='log'){editId=null;activeSessionId=null;}
 baseDexRoot();
 return true;
};
window.fdAndroidBack=()=>{
 if(tab==='home')return false;
 if(tab==='log')window.fdLogBack();
 else if(tab==='dex'){
  if(dexSelected&&dexFamily)openDexFamily(cat,dexFamily);
  else if(dexSelected)openDexRoot();
  else if(dexFamily)openDexCategory(cat);
  else if(cat!=='All'||search)openDexRoot();
  else navigate('home');
 }else if(tab==='progression'&&window.fdProgressionBack?.())return true;
 else {
  const backButton=$('app')?.querySelector?.('.fd-minimal-back, .fd-care-back, .fd-campaign-back');
  if(backButton)backButton.click();
  else navigate(tab==='more'?'home':'more');
 }
 return true;
};
logForm=function(){return editId?record():stage==='type'?categories():stage==='find'?find():stage==='variants'?variants():stage==='method'?method():stage==='done'?done():record();};
submitLog=function(){
 if(submitting||holdStarted!==null||tab!=='log'||!editId&&stage!=='record')return;
 submitting=true;
 try{
  baseSubmit(editId?undefined:()=>{
   clearHoldTimer();undoCopy=null;stage='done';tab='log';render();top();
  });
 }finally{submitting=false;}
};
const baseRender=render;
render=function(){
 if(tab!=='log'||stage!=='record'||editId||migrationError)clearHoldTimer();
 baseRender();
};
})();

window.fdHoldSummary=()=>{const node=document.getElementById('fd-hold-summary'),v=document.getElementById('value'),e=document.getElementById('fd-hold-earlier');if(!node||!v||!e)return;const times=parseHoldDurations([e.value.trim(),v.value].filter(Boolean).join(', '));node.textContent=times?times.length+' holds · '+round(times.reduce((a,b)=>a+b,0),1)+' s total · '+Math.max(...times)+' s longest':'';};
document.addEventListener?.('input',event=>{if(['value','fd-hold-earlier'].includes(event.target?.id))window.fdHoldSummary();});
