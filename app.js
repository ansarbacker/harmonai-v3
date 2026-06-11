/* HarmonAI v3 — presence-first life companion.
   All data is stored locally (localStorage). Cloud sync arrives with the Supabase backend (Plus). */
'use strict';

/* ---------- store ---------- */
const KEY = 'harmonai_v3';
const DEFAULTS = {
  profile: { name: '', city: '', currency: 'AED', morning: '07:00', evening: '18:30', expense: '21:00', onboarded: false },
  people: [],            // {id,name,rel,phone,freq,bday,lastContact,contacts:0}
  days: {},               // 'YYYY-MM-DD' -> {checks:{}, goals:[{t,done}], water:0, breaks:0, eyes:0, contacts:0, momentSaved:false}
  moments: [],            // {date,text}
  expenses: [],           // {id,date,amount,cat,note}
  budget: null,            // {amount}
  waitlisted: false
};
let S = load();
function load(){ try{ const raw = localStorage.getItem(KEY); if(raw){ const s = JSON.parse(raw); return {...JSON.parse(JSON.stringify(DEFAULTS)), ...s, profile:{...DEFAULTS.profile, ...(s.profile||{})}}; } }catch(e){} return JSON.parse(JSON.stringify(DEFAULTS)); }
function save(){ localStorage.setItem(KEY, JSON.stringify(S)); }

/* ---------- helpers ---------- */
const $ = id => document.getElementById(id);
const todayKey = () => new Date().toISOString().slice(0,10);
const dayKeyOffset = n => { const d = new Date(); d.setDate(d.getDate()+n); return d.toISOString().slice(0,10); };
function day(k){ k = k || todayKey(); if(!S.days[k]) S.days[k] = {checks:{}, goals:[{t:'',done:false},{t:'',done:false},{t:'',done:false}], water:0, breaks:0, eyes:0, contacts:0, momentSaved:false}; return S.days[k]; }
function toast(msg){ const t = $('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(t._h); t._h = setTimeout(()=>t.classList.remove('show'), 2400); }
function esc(s){ const d = document.createElement('div'); d.textContent = s||''; return d.innerHTML; }
function cleanPhone(p){ return (p||'').replace(/[^\d]/g,''); }
function fmtMoney(n){ return Number(n).toLocaleString(undefined,{maximumFractionDigits:0}); }
const REL = { spouse:{e:'❤️',l:'Spouse / Partner'}, child:{e:'👶',l:'Child'}, parent:{e:'👴',l:'Parent'}, sibling:{e:'🧑',l:'Sibling'}, friend:{e:'👤',l:'Close Friend'} };
const CATS = [ ['food','🍽️','Food'],['groceries','🛒','Grocery'],['bills','💡','Bills'],['transport','🚗','Transport'],['kids','👶','Kids'],['health','💊','Health'],['home','🏠','Home'],['other','💳','Other'] ];
const CHECKS = [
  ['phone','Was your phone away during family time?'],
  ['talk','Did you have at least one real conversation?'],
  ['self','Did you do one thing for yourself today?'],
  ['off','Did you mentally switch off from work?'],
  ['grateful','Did you feel grateful for at least one moment?']
];

/* ---------- presence score (presence dominates) ----------
   Inner circle on-schedule .... 40
   Presence checklist .......... 30
   Top-3 goals ................. 15
   Health (water+movement) ..... 15                                 */
function scoreFor(k){
  const d = S.days[k]; if(!d && k!==todayKey()) return null;
  const dd = d || day(k);
  let people = 0;
  if(S.people.length){
    const onTrack = S.people.filter(p => { const st = personStatus(p).state; return st !== 'over' && st !== 'never'; }).length;
    people = Math.round(40 * onTrack / S.people.length);
    if((dd.contacts||0) > 0) people = Math.min(40, people + 8); // reward action today
  }
  const yes = CHECKS.filter(c => dd.checks[c[0]] === true).length;
  const checks = Math.round(30 * yes / CHECKS.length);
  const set = dd.goals.filter(g => g.t.trim()).length;
  const done = dd.goals.filter(g => g.t.trim() && g.done).length;
  const goals = set ? Math.round(15 * done / set) : 0;
  const health = Math.min(15, Math.round(10 * Math.min(1,(dd.water||0)/8) + (dd.breaks?3:0) + (dd.eyes?2:0)));
  return Math.min(100, people + checks + goals + health);
}
function verdict(n){ return n>=80?'Fully present 🌟':n>=60?'Strong day 💪':n>=40?'Getting there 🌱':n>=20?'Needs work — small steps':'Today is a fresh start'; }

/* ---------- people ---------- */
function personStatus(p){
  if(!p.lastContact) return {state:'never', label:'Not yet connected', days:Infinity};
  const diff = Math.floor((Date.now() - new Date(p.lastContact).getTime()) / 86400000);
  const left = p.freq - diff;
  if(left < 0) return {state:'over', label:`Overdue by ${-left} day${-left>1?'s':''}`, days:left};
  if(left === 0) return {state:'due', label:'Due today', days:0};
  return {state:'good', label:`Next in ${left} day${left>1?'s':''}`, days:left};
}
function mostUrgent(){
  if(!S.people.length) return null;
  return [...S.people].sort((a,b) => personStatus(a).days - personStatus(b).days)[0];
}
const MSGS = {
  spouse:[ "Thinking of you right now ❤️ How's your day really going?", "Can't wait to see you tonight. Anything I can pick up on the way?", "Just wanted to say I appreciate you. That's it, that's the message ❤️" ],
  child:[ "Hey champ! What was the best part of your day? 🌟", "I'm so proud of you. Tell me one thing you learned today!", "Movie night this weekend — you pick! 🍿" ],
  parent:[ "Hi! Was just thinking about you. How are you feeling today?", "Miss you. Can we have a call this evening? ☎️", "Tell me what you cooked today — I miss home food 😋" ],
  sibling:[ "Yo! It's been too long. What's new with you? 😄", "Remember that time we got in trouble together? Just made me laugh. Call soon?", "Checking in on you. How's everything, really?" ],
  friend:[ "Hey! You crossed my mind today. How have you been? 😊", "Long overdue catch-up — coffee this week?", "Just checking in. No agenda, just miss talking to you!" ]
};
function renderPeople(){
  const list = $('p-list');
  if(!S.people.length){ list.innerHTML = '<div class="empty"><span class="ei">👥</span>Add the people who matter most.<br>HarmonAI will make sure you never drift apart.</div>'; $('p-birthday').innerHTML=''; return; }
  const sorted = [...S.people].sort((a,b) => personStatus(a).days - personStatus(b).days);
  list.innerHTML = sorted.map(p => {
    const st = personStatus(p);
    const pill = st.state==='over'||st.state==='never' ? `<span class="pill over">${st.state==='never'?'Say hello 👋':st.label}</span>`
               : st.state==='due' ? `<span class="pill due">${st.label}</span>`
               : `<span class="pill good">${st.label}</span>`;
    return `<div class="person">
      <div class="avatar">${REL[p.rel].e}</div>
      <div class="grow" onclick="openPerson('${p.id}')" style="cursor:pointer">
        <div class="name">${esc(p.name)}</div>
        <div class="meta">${REL[p.rel].l} · every ${p.freq} days ${p.contacts?` · ${p.contacts} connects`:''}</div>
        <div style="margin-top:3px">${pill}</div>
      </div>
      <button class="icon-btn" title="Call" onclick="callPerson('${p.id}')">📞</button>
      <button class="icon-btn wa" title="WhatsApp" onclick="openMsg('${p.id}')">💬</button>
      <button class="icon-btn" title="Mark connected" style="background:#D1FAE5" onclick="markDone('${p.id}')">✓</button>
    </div>`;
  }).join('');
  // birthday banner (next 7 days)
  const soon = S.people.filter(p => p.bday).map(p => {
    const b = new Date(p.bday); const now = new Date();
    const next = new Date(now.getFullYear(), b.getMonth(), b.getDate());
    if(next < new Date(now.getFullYear(), now.getMonth(), now.getDate())) next.setFullYear(now.getFullYear()+1);
    const diff = Math.round((next - new Date(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000);
    return {p, diff};
  }).filter(x => x.diff <= 7).sort((a,b)=>a.diff-b.diff);
  $('p-birthday').innerHTML = soon.length ? `<div class="banner">🎂 <b>${esc(soon[0].p.name)}</b>'s birthday is ${soon[0].diff===0?'<b>today!</b>':`in ${soon[0].diff} day${soon[0].diff>1?'s':''}`} — plan something special.</div>` : '';
}
function openPerson(id){
  const p = id ? S.people.find(x=>x.id===id) : null;
  $('pm-title').textContent = p ? `Edit ${p.name}` : 'Add to inner circle';
  $('pm-name').value = p?p.name:''; $('pm-rel').value = p?p.rel:'spouse';
  $('pm-phone').value = p?p.phone:''; $('pm-freq').value = p?p.freq:7; $('pm-bday').value = p?(p.bday||''):'';
  $('pm-del').style.display = p ? 'block' : 'none';
  $('ov-person').dataset.id = id || '';
  openOv('ov-person');
}
function savePerson(){
  const name = $('pm-name').value.trim(); if(!name) return toast('Give them a name 🙂');
  const id = $('ov-person').dataset.id;
  const data = { name, rel: $('pm-rel').value, phone: $('pm-phone').value.trim(), freq: Math.max(1, parseInt($('pm-freq').value)||7), bday: $('pm-bday').value || null };
  if(id){ Object.assign(S.people.find(x=>x.id===id), data); }
  else S.people.push({ id:'p'+Date.now(), ...data, lastContact:null, contacts:0 });
  save(); closeOv('ov-person'); renderAll(); toast(`${name} is in your circle ✨`);
}
function deletePerson(){
  const id = $('ov-person').dataset.id; if(!id) return;
  const p = S.people.find(x=>x.id===id);
  if(!confirm(`Remove ${p.name} from your inner circle?`)) return;
  S.people = S.people.filter(x=>x.id!==id); save(); closeOv('ov-person'); renderAll();
}
function callPerson(id){ const p = S.people.find(x=>x.id===id); const n = cleanPhone(p.phone); if(!n) return toast('No phone number saved'); location.href = 'tel:+' + n; }
function openMsg(id){
  const p = S.people.find(x=>x.id===id); const n = cleanPhone(p.phone);
  if(!n) return toast('No phone number saved');
  const opts = MSGS[p.rel] || MSGS.friend;
  $('msg-options').innerHTML = opts.map(m =>
    `<button class="btn secondary" style="margin-bottom:8px;text-align:left;font-weight:500" onclick="sendWa('${id}', this.dataset.m)" data-m="${esc(m)}">${esc(m)}</button>`).join('') +
    `<button class="btn ghost" onclick="sendWa('${id}','')">Write my own →</button>`;
  openOv('ov-msg');
}
function sendWa(id, msg){
  const p = S.people.find(x=>x.id===id); const n = cleanPhone(p.phone);
  closeOv('ov-msg');
  window.open(`https://wa.me/${n}${msg?'?text='+encodeURIComponent(msg):''}`, '_blank');
  markDone(id, true);
}
function markDone(id, silent){
  const p = S.people.find(x=>x.id===id);
  p.lastContact = new Date().toISOString(); p.contacts = (p.contacts||0)+1;
  day().contacts = (day().contacts||0)+1;
  save(); renderAll();
  if(!silent) toast(`Connected with ${p.name} 💛`);
}

/* ---------- today ---------- */
function renderToday(){
  const d = day();
  const now = new Date();
  $('t-date').textContent = now.toLocaleDateString(undefined,{weekday:'long', day:'numeric', month:'short'});
  const h = now.getHours();
  $('t-greet').textContent = (h<12?'Good morning':h<17?'Good afternoon':'Good evening') + (S.profile.name?`, ${S.profile.name}`:'') + ' ✨';
  // ring
  const sc = scoreFor(todayKey());
  $('t-ring').innerHTML = ringSVG(sc, 92);
  $('qa-score').textContent = `${sc}/100 today`;
  // nudge — one clear action
  const u = mostUrgent();
  if(u){
    const st = personStatus(u);
    const urgent = st.state==='over' || st.state==='never' || st.state==='due';
    $('t-nudge').innerHTML = `<div class="nudge">
      <div class="eyebrow" style="color:#E2D5FF">${urgent ? 'YOUR ONE THING TODAY' : 'STAY AHEAD'}</div>
      <div class="who">${st.state==='never'?'Say hello to':'Reach out to'} ${esc(u.name)} ${REL[u.rel].e}</div>
      <div class="why">${st.state==='never' ? 'First connection — make it count.' : st.state==='over' ? st.label + " — they'd love to hear from you." : st.state==='due' ? "It's been " + u.freq + " days — time for a check-in." : st.label + ' — or surprise them early.'}</div>
      <div class="row">
        <button class="main" onclick="openMsg('${u.id}')">💬 WhatsApp</button>
        <button onclick="callPerson('${u.id}')">📞 Call</button>
        <button onclick="markDone('${u.id}')">✓ Done</button>
      </div></div>`;
  } else {
    $('t-nudge').innerHTML = `<div class="nudge"><div class="who">Build your inner circle</div><div class="why">Add the 3–5 people who matter most. HarmonAI makes sure you never drift apart.</div><div class="row"><button class="main" onclick="show('people');openPerson()">+ Add your first person</button></div></div>`;
  }
  // goals
  $('t-goals').innerHTML = d.goals.map((g,i) => `<div class="goal ${g.done?'done':''}">
    <input type="checkbox" ${g.done?'checked':''} onchange="toggleGoal(${i}, this.checked)">
    <input type="text" class="grow" value="${esc(g.t)}" placeholder="Tap to add goal ${i+1}…" onchange="setGoal(${i}, this.value)">
  </div>`).join('');
  const gset = d.goals.filter(g=>g.t.trim()).length, gdone = d.goals.filter(g=>g.t.trim()&&g.done).length;
  $('t-goalcount').textContent = gset ? `${gdone}/${gset} done` : '';
  // checklist
  $('t-checklist').innerHTML = CHECKS.map(([k,q]) => `<div class="check-item">
    <div class="q">${q}</div>
    <div class="yn">
      <button class="${d.checks[k]===true?'sel-y':''}" onclick="setCheck('${k}',true)">✓</button>
      <button class="${d.checks[k]===false?'sel-n':''}" onclick="setCheck('${k}',false)">✗</button>
    </div></div>`).join('');
  const answered = CHECKS.filter(([k]) => d.checks[k] !== undefined).length;
  $('t-checkcount').textContent = `${answered}/5`;
  // quick stats
  $('qa-water').textContent = `${d.water||0}/8 today`;
  $('qa-moments').textContent = d.momentSaved ? 'Captured today ✓' : 'Capture one memory';
  const spentToday = S.expenses.filter(e=>e.date===todayKey()).reduce((s,e)=>s+e.amount,0);
  $('qa-exp').textContent = spentToday ? `${S.profile.currency} ${fmtMoney(spentToday)} logged` : 'Keep it honest';
}
function setGoal(i,v){ day().goals[i].t = v; save(); renderToday(); }
function toggleGoal(i,v){ day().goals[i].done = v; save(); renderToday(); renderScore(); }
function setCheck(k,v){ const d = day(); d.checks[k] = (d.checks[k]===v) ? undefined : v; save(); renderToday(); renderScore(); }

/* ---------- health ---------- */
function addWater(){ const d = day(); d.water = Math.min(12,(d.water||0)+1); save(); renderHealth(); renderToday(); if(d.water===8) toast('Hydration goal hit! 💧🎉'); }
function renderHealth(){
  const d = day();
  $('h-wcount').textContent = `${d.water||0} / 8`;
  $('h-glasses').innerHTML = Array.from({length:8},(_,i)=>`<div class="glass ${i<(d.water||0)?'full':''}"></div>`).join('');
  $('h-breaks').textContent = `${d.breaks||0} break${d.breaks===1?'':'s'} today`;
  $('h-eyes').textContent = d.eyes ? `(${d.eyes}× today)` : '';
}
let timerInt = null, timerLeft = 300;
function toggleTimer(){
  const btn = $('h-timerbtn');
  if(timerInt){ clearInterval(timerInt); timerInt = null; timerLeft = 300; $('h-timer').textContent = '5:00'; btn.textContent = 'Start 5-minute break'; return; }
  btn.textContent = 'Cancel break';
  timerInt = setInterval(()=>{
    timerLeft--;
    $('h-timer').textContent = `${Math.floor(timerLeft/60)}:${String(timerLeft%60).padStart(2,'0')}`;
    if(timerLeft<=0){
      clearInterval(timerInt); timerInt = null; timerLeft = 300;
      $('h-timer').textContent = '5:00'; btn.textContent = 'Start 5-minute break';
      day().breaks = (day().breaks||0)+1; save(); renderHealth(); renderToday();
      notifyNow('Break complete 🌿','Well done. Back to it with fresh eyes.');
      toast('Break logged 🌿');
    }
  },1000);
}
function eyeDone(){ day().eyes = (day().eyes||0)+1; save(); renderHealth(); toast('Eyes thanked you 👁️'); }

/* ---------- money ---------- */
let selCat = 'food';
function renderMoney(){
  $('m-cur').textContent = S.profile.currency;
  $('bm-cur').textContent = S.profile.currency;
  $('m-cats').innerHTML = CATS.map(([k,e,l]) => `<button class="cat ${selCat===k?'sel':''}" onclick="selCat='${k}';renderMoney()"><span class="ci">${e}</span>${l}</button>`).join('');
  // month summary
  const mk = todayKey().slice(0,7);
  const monthSpent = S.expenses.filter(e=>e.date.startsWith(mk)).reduce((s,e)=>s+e.amount,0);
  if(S.budget && S.budget.amount){
    const pct = Math.min(100, Math.round(100*monthSpent/S.budget.amount));
    const dayOfMonth = new Date().getDate();
    const daysInMonth = new Date(new Date().getFullYear(), new Date().getMonth()+1, 0).getDate();
    const pace = Math.round(100*dayOfMonth/daysInMonth);
    const cls = pct > 90 ? 'bad' : pct > pace+10 ? 'warn' : '';
    const status = pct > 90 ? '🔴 Near the limit — ease off' : pct > pace+10 ? '🟡 Spending faster than the month' : '🟢 On track — peace of mind';
    $('m-summary').innerHTML = `<div class="card">
      <div class="row between"><h2>${new Date().toLocaleDateString(undefined,{month:'long'})} so far</h2><b>${S.profile.currency} ${fmtMoney(monthSpent)} <span class="muted small">/ ${fmtMoney(S.budget.amount)}</span></b></div>
      <div class="budget-bar"><i class="${cls}" style="width:${pct}%"></i></div>
      <div class="muted small">${status}</div></div>`;
  } else {
    $('m-summary').innerHTML = `<div class="card" style="text-align:center">
      <h2>Set your monthly budget</h2>
      <p class="muted small" style="margin:6px 0 12px">Knowing where your money goes = peace of mind. One number, no spreadsheets.</p>
      <button class="btn" onclick="openBudget()">Set budget →</button></div>`;
  }
  // week list
  const weekAgo = dayKeyOffset(-6);
  const week = S.expenses.filter(e => e.date >= weekAgo).sort((a,b)=>b.date.localeCompare(a.date));
  $('m-weektotal').textContent = `${S.profile.currency} ${fmtMoney(week.reduce((s,e)=>s+e.amount,0))}`;
  $('m-list').innerHTML = week.length ? week.slice(0,20).map(e => {
    const c = CATS.find(c=>c[0]===e.cat)||CATS[7];
    return `<div class="exp-row"><span>${c[1]} ${esc(e.note)||c[2]} <span class="muted small">· ${e.date===todayKey()?'today':e.date.slice(5)}</span></span><b>${fmtMoney(e.amount)}</b></div>`;
  }).join('') : '<div class="empty"><span class="ei">🧾</span>Nothing logged this week yet.<br>Daily logging takes 10 seconds — that\'s the whole trick.</div>';
}
function addExpense(){
  const amt = parseFloat($('m-amount').value);
  if(!amt || amt<=0) return toast('Enter an amount first');
  S.expenses.push({ id:'e'+Date.now(), date:todayKey(), amount:amt, cat:selCat, note:$('m-note').value.trim() });
  $('m-amount').value=''; $('m-note').value='';
  save(); renderMoney(); renderToday(); toast('Logged ✓ — future you says thanks');
}
function openBudget(){ $('bm-amount').value = S.budget?S.budget.amount:''; openOv('ov-budget'); }
function saveBudget(){
  const a = parseFloat($('bm-amount').value);
  if(!a || a<=0) return toast('Enter a budget amount');
  S.budget = {amount:a}; save(); closeOv('ov-budget'); renderMoney(); toast('Budget set 💛');
}
function openExpense(){ show('money'); setTimeout(()=>$('m-amount').focus(),250); }

/* ---------- score ---------- */
function ringSVG(score, size){
  const r = size/2 - 6, c = 2*Math.PI*r;
  const off = c * (1 - (score||0)/100);
  const col = score>=60?'#10B981':score>=35?'#F59E0B':'#7C3AED';
  return `<svg width="${size}" height="${size}">
    <circle cx="${size/2}" cy="${size/2}" r="${r}" fill="none" stroke="#EFEAFB" stroke-width="9"/>
    <circle cx="${size/2}" cy="${size/2}" r="${r}" fill="none" stroke="${col}" stroke-width="9" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${off}"/>
  </svg><div class="val">${score||0}<span>/100</span></div>`;
}
function renderScore(){
  const k = todayKey(), sc = scoreFor(k);
  $('s-date').textContent = new Date().toLocaleDateString(undefined,{day:'numeric',month:'short'});
  $('s-ring').innerHTML = ringSVG(sc, 130);
  $('s-verdict').textContent = verdict(sc);
  // history & stats
  const days = Object.keys(S.days).sort();
  const scores7 = [], hist = [];
  for(let i=13;i>=0;i--){ const dk = dayKeyOffset(-i); const v = S.days[dk] ? scoreFor(dk) : 0; hist.push({dk,v: dk===k?sc:v}); }
  for(let i=6;i>=0;i--){ const dk = dayKeyOffset(-i); if(S.days[dk]) scores7.push(dk===k?sc:scoreFor(dk)); }
  $('s-avg7').textContent = scores7.length ? Math.round(scores7.reduce((a,b)=>a+b,0)/scores7.length) : '—';
  $('s-logged').textContent = days.length;
  // streak: consecutive active days ending today (or yesterday, so mornings don't reset it)
  const isActive = dk => { const d = S.days[dk]; return !!(d && ((d.contacts||0) || (d.water||0) || Object.values(d.checks).some(v=>v!==undefined) || d.goals.some(g=>g.t.trim()) || d.momentSaved)); };
  let streak = 0, i = isActive(todayKey()) ? 0 : 1;
  while(i <= 366 && isActive(dayKeyOffset(-i))){ streak++; i++; }
  if(isActive(todayKey())) streak++;
  $('s-streak').textContent = streak + '🔥';
  // breakdown
  const d = day();
  const onTrack = S.people.length ? S.people.filter(p=>personStatus(p).state!=='over'&&personStatus(p).state!=='never').length : 0;
  const yes = CHECKS.filter(c=>d.checks[c[0]]===true).length;
  const gset = d.goals.filter(g=>g.t.trim()).length, gdone = d.goals.filter(g=>g.t.trim()&&g.done).length;
  const rows = [
    ['👥 Inner circle on schedule', S.people.length?Math.round(100*onTrack/S.people.length):0, '40%'],
    ['✅ Presence checklist', Math.round(100*yes/5), '30%'],
    ['🎯 Top-3 goals', gset?Math.round(100*gdone/gset):0, '15%'],
    ['🌿 Health habits', Math.round(100*Math.min(1,((d.water||0)/8*.66)+(d.breaks?0.34:0))), '15%']
  ];
  $('s-breakdown').innerHTML = rows.map(([l,v,w]) => `<div class="bk">
    <div class="row"><span>${l} <span class="muted small">(${w})</span></span><b>${v}%</b></div>
    <div class="bkbar"><i style="width:${v}%"></i></div></div>`).join('');
  $('s-hist').innerHTML = hist.map(h => `<div class="b" style="height:${Math.max(4,h.v)}%"><span>${h.dk.slice(8)}</span></div>`).join('');
  // moments
  $('s-moments').innerHTML = [...S.moments].reverse().slice(0,5).map(m =>
    `<div class="moment"><div class="d">${m.date}</div>${esc(m.text)}</div>`).join('');
}
function saveMoment(){
  const t = $('s-moment').value.trim(); if(!t) return toast('Write one sentence first 🙂');
  S.moments.push({date:todayKey(), text:t}); day().momentSaved = true;
  $('s-moment').value=''; save(); renderScore(); renderToday(); toast('Memory saved ✨ It compounds.');
}
function openMoment(){ $('mm-text').value=''; openOv('ov-moment'); }
function saveMomentModal(){
  const t = $('mm-text').value.trim(); if(!t) return toast('Write one sentence first 🙂');
  S.moments.push({date:todayKey(), text:t}); day().momentSaved = true;
  save(); closeOv('ov-moment'); renderAll(); toast('Memory saved ✨');
}

/* ---------- settings ---------- */
function renderSettings(){
  $('set-name').value = S.profile.name; $('set-city').value = S.profile.city;
  $('set-cur').value = S.profile.currency;
  $('set-morning').value = S.profile.morning; $('set-evening').value = S.profile.evening; $('set-expense').value = S.profile.expense;
  if(Notification && Notification.permission === 'granted'){ $('set-notifbtn').textContent = '🔔 Notifications enabled ✓'; }
}
function saveSettings(){
  S.profile.name = $('set-name').value.trim();
  S.profile.city = $('set-city').value.trim();
  S.profile.currency = $('set-cur').value;
  S.profile.morning = $('set-morning').value || '07:00';
  S.profile.evening = $('set-evening').value || '18:30';
  S.profile.expense = $('set-expense').value || '21:00';
  save(); renderAll(); toast('Saved 💛');
}
function joinWaitlist(){ S.waitlisted = true; save(); toast("You're on the Plus list ✨ We'll be in touch at launch."); }
function exportData(){
  const blob = new Blob([JSON.stringify(S,null,2)], {type:'application/json'});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `harmonai-backup-${todayKey()}.json`;
  a.click(); toast('Backup downloaded ⬇️');
}
function importData(ev){
  const f = ev.target.files[0]; if(!f) return;
  const r = new FileReader();
  r.onload = () => { try{ const data = JSON.parse(r.result); if(!data.profile) throw 0; S = {...JSON.parse(JSON.stringify(DEFAULTS)), ...data}; save(); renderAll(); toast('Backup restored ✓'); }catch(e){ toast('That file is not a HarmonAI backup'); } };
  r.readAsText(f);
}
function resetAll(){
  if(!confirm('Delete ALL your HarmonAI data on this device? Export a backup first!')) return;
  if(!confirm('Really sure? This cannot be undone.')) return;
  localStorage.removeItem(KEY); location.reload();
}

/* ---------- notifications (local, while app/PWA is open) ---------- */
function enableNotifs(){
  if(!('Notification' in window)) return toast('Notifications not supported in this browser');
  Notification.requestPermission().then(p => {
    if(p === 'granted'){ renderSettings(); toast('Notifications on 🔔'); notifyNow('HarmonAI is set ✨','We\'ll nudge you at the right moments — never spam.'); }
    else toast('You can enable them later in browser settings');
  });
}
function notifyNow(title, body){
  if(!('Notification' in window) || Notification.permission !== 'granted') return;
  if(navigator.serviceWorker && navigator.serviceWorker.ready){
    navigator.serviceWorker.ready.then(reg => reg.showNotification(title, {body, icon:'icons/icon-192.png', badge:'icons/icon-192.png'}));
  } else new Notification(title, {body});
}
let lastMinute = '';
setInterval(() => {
  const now = new Date();
  const hm = String(now.getHours()).padStart(2,'0') + ':' + String(now.getMinutes()).padStart(2,'0');
  if(hm === lastMinute) return; lastMinute = hm;
  if(hm === S.profile.morning){
    const u = mostUrgent();
    notifyNow('Morning intention ☀️', u ? `Before the inbox: reach out to ${u.name} today.` : 'Set your top 3 before the inbox gets you.');
  }
  if(hm === S.profile.evening) notifyNow('Work ends now 🏠', 'Time to be home fully. Phone away, presence on.');
  if(hm === S.profile.expense) notifyNow('10-second money log 💳', 'What did you spend today? Log it and keep your peace of mind.');
}, 20000);

/* ---------- onboarding ---------- */
let obPeople = [];
function renderOnboard(step){
  const c = $('ob-content');
  const stepsHTML = n => `<div class="steps">${[0,1,2].map(i=>`<i class="${i<=n?'on':''}"></i>`).join('')}</div>`;
  if(step === 0){
    c.innerHTML = `<div class="logo">🏠</div>
      <h1>Your presence is <em>the greatest gift.</em></h1>
      <p>HarmonAI is the two-minute daily companion that defends your personal time, keeps you close to the people who matter, and looks after your wellbeing.</p>
      <div class="ob-card">
        <label>What should we call you?</label><input id="ob-name" placeholder="Your first name">
        <label>Your city</label><input id="ob-city" placeholder="e.g. Dubai">
        <label>Currency</label><select id="ob-cur">
          <option value="AED">🇦🇪 AED</option><option value="USD">🇺🇸 USD</option><option value="EUR">🇪🇺 EUR</option>
          <option value="GBP">🇬🇧 GBP</option><option value="SAR">🇸🇦 SAR</option><option value="INR">🇮🇳 INR</option><option value="CAD">🇨🇦 CAD</option></select>
        <button class="btn" style="margin-top:16px" onclick="obNext1()">Continue →</button>
      </div>${stepsHTML(0)}`;
  }
  if(step === 1){
    c.innerHTML = `<div class="logo">👥</div>
      <h1>Who matters <em>most?</em></h1>
      <p>Add 3–5 people. HarmonAI will quietly make sure you never drift apart — no social feed, no noise, just real connection.</p>
      <div class="ob-card">
        <label>Name</label><input id="ob-pname" placeholder="e.g. Mum">
        <label>Relationship</label><select id="ob-prel">
          <option value="spouse">❤️ Spouse / Partner</option><option value="child">👶 Child</option>
          <option value="parent">👴 Parent</option><option value="sibling">🧑 Sibling</option><option value="friend">👤 Close Friend</option></select>
        <label>Phone (with country code)</label><input id="ob-pphone" type="tel" placeholder="+971 50 123 4567">
        <label>Connect every X days</label><input id="ob-pfreq" type="number" value="7" min="1">
        <button class="btn secondary" style="margin-top:12px" onclick="obAddPerson()">+ Add to circle</button>
        <div id="ob-plist"></div>
        <button class="btn" style="margin-top:14px" onclick="renderOnboard(2)">Continue →</button>
      </div>${stepsHTML(1)}`;
    obRenderList();
  }
  if(step === 2){
    c.innerHTML = `<div class="logo">🔔</div>
      <h1>Gentle nudges, <em>never noise.</em></h1>
      <p>Three quiet reminders a day. That's it. No streak-shaming, no spam — just the moments that matter.</p>
      <div class="ob-card">
        <label>Morning intention</label><input type="time" id="ob-morning" value="07:00">
        <label>Work ends — be home fully</label><input type="time" id="ob-evening" value="18:30">
        <label>Evening money log</label><input type="time" id="ob-expense" value="21:00">
        <button class="btn" style="margin-top:16px" onclick="obFinish()">Start living present →</button>
      </div>${stepsHTML(2)}`;
  }
}
function obNext1(){
  const n = $('ob-name').value.trim(); if(!n) return toast('Tell us your name 🙂');
  S.profile.name = n; S.profile.city = $('ob-city').value.trim(); S.profile.currency = $('ob-cur').value;
  save(); renderOnboard(1);
}
function obAddPerson(){
  const n = $('ob-pname').value.trim(); if(!n) return toast('Name first 🙂');
  obPeople.push({ id:'p'+Date.now()+Math.random().toString(36).slice(2,5), name:n, rel:$('ob-prel').value, phone:$('ob-pphone').value.trim(), freq:Math.max(1,parseInt($('ob-pfreq').value)||7), bday:null, lastContact:null, contacts:0 });
  $('ob-pname').value=''; $('ob-pphone').value='';
  obRenderList(); toast(`${n} added 💛`);
}
function obRenderList(){
  const el = $('ob-plist'); if(!el) return;
  el.innerHTML = obPeople.map(p=>`<div class="ob-person"><span>${REL[p.rel].e}</span><b>${esc(p.name)}</b><span class="muted small">every ${p.freq}d</span></div>`).join('');
}
function obFinish(){
  S.people = [...S.people, ...obPeople];
  S.profile.morning = $('ob-morning').value || '07:00';
  S.profile.evening = $('ob-evening').value || '18:30';
  S.profile.expense = $('ob-expense').value || '21:00';
  S.profile.onboarded = true;
  save();
  $('onboard').classList.remove('open');
  renderAll(); show('today');
  if('Notification' in window && Notification.permission === 'default') setTimeout(enableNotifs, 1200);
}

/* ---------- shell ---------- */
function show(s){
  document.querySelectorAll('.screen').forEach(el=>el.classList.remove('active'));
  $('scr-'+s).classList.add('active');
  document.querySelectorAll('nav .tab').forEach(t=>t.classList.toggle('active', t.dataset.s===s));
  window.scrollTo({top:0});
  renderAll();
}
function openOv(id){ $(id).classList.add('open'); }
function closeOv(id){ $(id).classList.remove('open'); }
document.querySelectorAll('.overlay').forEach(ov => ov.addEventListener('click', e => { if(e.target===ov) ov.classList.remove('open'); }));
function renderAll(){ renderToday(); renderPeople(); renderHealth(); renderMoney(); renderScore(); renderSettings(); }

/* ---------- boot ---------- */
if('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(()=>{});
if(!S.profile.onboarded){ $('onboard').classList.add('open'); renderOnboard(0); }
else { show('today'); }
