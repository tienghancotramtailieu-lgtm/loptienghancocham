const TABS = [
  {key:"vocab",label:"Từ vựng"},
  {key:"flashcard",label:"Flashcard"},
  {key:"vocabreview",label:"Ôn từ vựng"},
  {key:"grammar",label:"Ngữ pháp"},
  {key:"grammarreview",label:"Ôn ngữ pháp"},
  {key:"reading",label:"Luyện đọc"},
  {key:"writing",label:"Luyện viết"},
  {key:"speaking",label:"말하기 연습"},
];

let state = { view:"home", lessonId:null, tab:"vocab" };

/* ---------- PROGRESS TRACKING (lưu trong trình duyệt, tự động) ---------- */
const PROGRESS_KEY = 'cocham_progress_v2';
function grammarSectionKeys(lessonId){
  const secs = TRANSLATE_EX_DATA[lessonId] || [];
  return secs.map((s,i)=>'g'+i);
}
function totalSubmodes(lessonId){
  // Từ vựng(1) + Ngữ pháp(theo số điểm) + Luyện đọc(1) + Ôn từ vựng(3) + Ôn ngữ pháp(3) + Luyện viết cố định(3) + Dịch Việt→Hàn theo từng điểm ngữ pháp + Luyện nói(1)
  const l = LESSONS.find(x=>x.id===lessonId);
  const grammarPointsCount = l ? (l.grammar||[]).length : 0;
  return 1 + grammarPointsCount + 1 + 3 + 3 + 3 + grammarSectionKeys(lessonId).length + 1;
}
function loadProgress(){
  // Bản dự phòng cục bộ (dùng tạm khi mất mạng); nguồn chính thức là Firestore theo tài khoản, nạp qua startApp().
  try{ return JSON.parse(localStorage.getItem(PROGRESS_KEY)) || {}; }catch(e){ return {}; }
}
function saveProgress(){
  try{ localStorage.setItem(PROGRESS_KEY, JSON.stringify(PROGRESS)); }catch(e){}
  if(window.saveProgressToCloud) window.saveProgressToCloud(PROGRESS);
}
let PROGRESS = {};
function startApp(progressData){
  PROGRESS = progressData || {};
  render();
}
window.startApp = startApp;
function markDone(lessonId, cat, mode){
  if(!lessonId || !cat || !mode) return;
  PROGRESS[lessonId] = PROGRESS[lessonId] || {};
  PROGRESS[lessonId][cat] = PROGRESS[lessonId][cat] || {};
  if(PROGRESS[lessonId][cat][mode]) return; // đã đánh dấu rồi
  PROGRESS[lessonId][cat][mode] = true;
  saveProgress();
  updateProgressBadges();
}
function lessonDoneCount(lessonId){
  const p = PROGRESS[lessonId]; if(!p) return 0;
  let n = 0;
  ['content','vocabreview','grammarreview','writing','speaking'].forEach(cat=>{ const sub = p[cat]||{}; n += Object.values(sub).filter(Boolean).length; });
  return n;
}
function checkCompletion(){
  const c = document.getElementById('content'); if(!c) return;
  let cat=null, mode=null;
  if(state.tab==='vocabreview'){ cat='vocabreview'; mode=reviewState.mode; }
  else if(state.tab==='grammarreview'){ cat='grammarreview'; mode=gramReviewState.mode; }
  else if(state.tab==='writing'){
    cat='writing';
    if(writeState.mode==='vi2kr'){
      if(writeVi2krState.point==null) return; // đang ở màn chọn điểm ngữ pháp, chưa có gì để tính
      mode = 'vi2kr_g'+writeVi2krState.point;
    } else {
      mode = writeState.mode;
    }
  }
  if(!cat||mode==null) return;
  let complete=false;
  const optLists = c.querySelectorAll('.opt-list');
  const blanks = c.querySelectorAll('input.blank');
  const feedbacks = c.querySelectorAll('.feedback-box');
  const revealBoxes = c.querySelectorAll('.reveal-box');
  if(mode.indexOf('vi2kr_')===0){
    complete = revealBoxes.length>0 && Array.from(revealBoxes).every(f=>f.classList.contains('show'));
  } else if(mode==='match'){
    const items = c.querySelectorAll('.match-col:first-child .m-item');
    complete = items.length>0 && Array.from(items).every(it=>it.classList.contains('paired-correct')||it.classList.contains('paired-wrong'));
  } else if(optLists.length){
    complete = Array.from(optLists).every(ol=>ol.querySelector('.correct'));
  } else if(blanks.length){
    complete = Array.from(blanks).every(b=>b.classList.contains('correct')||b.classList.contains('wrong'));
  } else if(mode==='order'){
    complete = feedbacks.length>0 && Array.from(feedbacks).every(f=>f.classList.contains('show'));
  } else if(mode==='kr2vi'){
    complete = feedbacks.length>0 && Array.from(feedbacks).every(f=>f.style.display==='block');
  }
  if(complete) markDone(state.lessonId, cat, mode);
}
function updateProgressBadges(){
  document.querySelectorAll('[data-progress-id]').forEach(el=>{
    const id = el.getAttribute('data-progress-id');
    const n = lessonDoneCount(id);
    const total = totalSubmodes(id);
    el.textContent = n+'/'+total;
    el.classList.toggle('done', n===total);
  });
  document.querySelectorAll('[data-progress-bar]').forEach(el=>{
    const id = el.getAttribute('data-progress-bar');
    const n = lessonDoneCount(id);
    const total = totalSubmodes(id);
    el.style.width = Math.round(n/total*100)+'%';
  });
}


function esc(s){return (s||"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");}
function speak(text, rate){
  try{
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "ko-KR"; u.rate = rate||1;
    speechSynthesis.cancel(); speechSynthesis.speak(u);
  }catch(e){}
}

/* ---------- sidebar ---------- */
function renderSidebar(){
  const list = document.getElementById('lessonList');
  list.innerHTML = LESSONS.map(l=>{
    const has = l.vocab && l.vocab.length>0;
    const n = lessonDoneCount(l.id);
    const total = totalSubmodes(l.id);
    return `<button class="lesson-item ${state.view==='lesson'&&state.lessonId===l.id?'active':''}" onclick="openLesson(${l.id})">
      <span class="lesson-item-top">
        <span class="lesson-item-name">Bài ${l.id}${l.title?': '+esc(l.title):''}</span>
        ${has?'':'<span class="badge">trống</span>'}
        ${has?`<span class="prog-badge" data-progress-id="${l.id}">${n}/${total}</span>`:''}
      </span>
      <small>${l.title?esc(l.meaningVi):'Chưa có nội dung'}</small>
      ${has?`<span class="progress-mini-bar sidebar-mini-bar"><div data-progress-bar="${l.id}" style="width:${Math.round(n/total*100)}%"></div></span>`:''}
    </button>`;
  }).join('');
  document.getElementById('homeBtn').classList.toggle('active', state.view==='home');
  document.getElementById('progressBtn').classList.toggle('active', state.view==='progress');
  document.getElementById('vocabNotebookBtn').classList.toggle('active', state.view==='vocabnotebook');
  document.getElementById('grammarNotebookBtn').classList.toggle('active', state.view==='grammarnotebook');
  const vc = countStarred('starVocab'), gc = countStarred('starGrammar');
  document.getElementById('vocabNotebookCount').textContent = vc>0? ' '+vc : '';
  document.getElementById('grammarNotebookCount').textContent = gc>0? ' '+gc : '';
}
function countStarred(type){
  let n=0;
  Object.keys(PROGRESS).forEach(id=>{ const t=PROGRESS[id][type]; if(t) n+=Object.values(t).filter(Boolean).length; });
  return n;
}

function goHome(){ state = {view:"home", lessonId:null, tab:"vocab"}; render(); }
function openLesson(id, tab){ state = {view:"lesson", lessonId:id, tab: tab||"vocab"}; render(); }
function openProgress(){ state = {view:"progress", lessonId:null, tab:"vocab"}; render(); }
function openNotebook(kind){ state = {view: kind==='vocab'?'vocabnotebook':'grammarnotebook', lessonId:null, tab:"vocab"}; render(); }
let expandedCourses = {sc1:true};
function toggleCourse(id){
  expandedCourses[id] = !expandedCourses[id];
  const body = document.getElementById('courseBody-'+id);
  const caret = document.getElementById('courseCaret-'+id);
  const header = document.getElementById('courseHeader-'+id);
  if(body) body.classList.toggle('collapsed', !expandedCourses[id]);
  if(caret) caret.classList.toggle('collapsed', !expandedCourses[id]);
  if(header) header.classList.toggle('active', expandedCourses[id]);
}
window.toggleCourse = toggleCourse;
function setTab(key){ state.tab = key; render(); }
window.goHome=goHome; window.openLesson=openLesson; window.openProgress=openProgress; window.openNotebook=openNotebook; window.setTab=setTab;

/* ---------- top bar ---------- */
function renderTopbar(){
  const bar = document.getElementById('topbar');
  if(state.view!=='lesson'){ bar.style.display='none'; return; }
  bar.style.display='block';
  const l = LESSONS.find(x=>x.id===state.lessonId);
  const n = lessonDoneCount(l.id);
  const has = l.vocab && l.vocab.length>0;
  document.getElementById('lesson-heading').innerHTML = `
    <span class="kr">Bài ${l.id}${l.title?': '+esc(l.title):''}</span>
    ${l.meaningVi?`<span class="vi">— ${esc(l.meaningVi)}</span>`:''}
    ${has?`<span class="lesson-progress">
      <span class="progress-mini-bar" style="width:90px;display:inline-block;vertical-align:middle;margin:0 6px"><div data-progress-bar="${l.id}" style="width:${Math.round(n/totalSubmodes(l.id)*100)}%"></div></span>
      <span class="prog-badge" data-progress-id="${l.id}">${n}/${totalSubmodes(l.id)}</span>
    </span>`:''}`;
  document.getElementById('tabs').innerHTML = TABS.map(t=>
    `<button class="tab-btn ${state.tab===t.key?'active':''}" onclick="setTab('${t.key}')">${t.label}</button>`
  ).join('');
}

/* ---------- render dispatch ---------- */
function render(){
  renderSidebar(); renderTopbar();
  const c = document.getElementById('content');
  if(state.view==='home'){ c.innerHTML = renderHome(); return; }
  if(state.view==='progress'){ c.innerHTML = renderProgressPage(); return; }
  if(state.view==='vocabnotebook'){ c.innerHTML = renderVocabNotebook(); return; }
  if(state.view==='grammarnotebook'){ c.innerHTML = renderGrammarNotebook(); return; }
  const l = LESSONS.find(x=>x.id===state.lessonId);
  const fns = {vocab:renderVocab, flashcard:renderFlashcard, vocabreview:renderVocabReview,
    grammar:renderGrammar, grammarreview:renderGrammarReview, reading:renderReading,
    writing:renderWriting, speaking:renderSpeaking};
  c.innerHTML = fns[state.tab](l);
  postRender[state.tab] && postRender[state.tab](l);
  checkCompletion();
}
const postRender = {};

/* ---------- PROGRESS PAGE (chi tiết từng bài, từng phần) ---------- */
const VOCABREVIEW_PARTS = [{key:'mcq',label:'Trắc nghiệm nghĩa'},{key:'match',label:'Nối từ'},{key:'fill',label:'Điền từ vào câu'}];
const GRAMMARREVIEW_PARTS = [{key:'mcq',label:'Trắc nghiệm nghĩa câu'},{key:'structure',label:'Chọn cấu trúc đúng'},{key:'fill',label:'Điền từ / đuôi câu'}];
const WRITING_PARTS = [{key:'order',label:'Sắp xếp câu'},{key:'kr2vi',label:'Dịch Hàn → Việt'},{key:'fill',label:'Điền từ / hoàn thành câu'}];
function toggleManualDone(lessonId, cat, key){
  PROGRESS[lessonId] = PROGRESS[lessonId] || {};
  PROGRESS[lessonId][cat] = PROGRESS[lessonId][cat] || {};
  PROGRESS[lessonId][cat][key] = !PROGRESS[lessonId][cat][key];
  saveProgress();
  render();
}
window.toggleManualDone = toggleManualDone;
function renderProgressPage(){
  const lessons = LESSONS.filter(l=>l.vocab&&l.vocab.length);
  const totalDone = lessons.reduce((s,l)=>s+lessonDoneCount(l.id),0);
  const totalAll = lessons.reduce((s,l)=>s+totalSubmodes(l.id),0);
  return `<div class="card">
    <span class="pill coral">Tiến trình học tập</span>
    <h2 style="margin:8px 0 4px">${totalDone}/${totalAll} phần đã hoàn thành</h2>
    <p style="color:var(--ink-soft);font-size:13px;margin:0">Tự động đánh dấu khi làm xong bài tập, hoặc bấm trực tiếp vào từng dòng bên dưới để tự đánh dấu "đã học xong". Bấm vào tên bài để vào học.</p>
  </div>
  ${lessons.map(l=>{
    const p = PROGRESS[l.id] || {};
    const n = lessonDoneCount(l.id);
    const total = totalSubmodes(l.id);
    const vi2krSecs = TRANSLATE_EX_DATA[l.id] || [];
    const rows = [];
    rows.push({label:'Từ vựng — Bảng từ vựng', done: !!(p.content && p.content.vocab), cat:'content', key:'vocab'});
    rows.push({label:'Luyện đọc', done: !!(p.content && p.content.reading), cat:'content', key:'reading'});
    rows.push({label:'말하기 연습 (Luyện nói)', done: !!(p.speaking && p.speaking.done), cat:'speaking', key:'done'});
    (l.grammar||[]).forEach((g,gi)=>{
      rows.push({label:'Ngữ pháp — '+cleanGTitle(g.title), done: !!(p.content && p.content['grammar_g'+gi]), cat:'content', key:'grammar_g'+gi});
    });
    VOCABREVIEW_PARTS.forEach(part=>{
      rows.push({label:'Ôn từ vựng — '+part.label, done: !!(p.vocabreview && p.vocabreview[part.key]), cat:'vocabreview', key:part.key});
    });
    GRAMMARREVIEW_PARTS.forEach(part=>{
      rows.push({label:'Ôn ngữ pháp — '+part.label, done: !!(p.grammarreview && p.grammarreview[part.key]), cat:'grammarreview', key:part.key});
    });
    WRITING_PARTS.forEach(part=>{
      rows.push({label:'Luyện viết — '+part.label, done: !!(p.writing && p.writing[part.key]), cat:'writing', key:part.key});
    });
    vi2krSecs.forEach((sec,i)=>{
      rows.push({label:'Luyện viết — Dịch Việt→Hàn: '+sec.point, done: !!(p.writing && p.writing['vi2kr_g'+i]), cat:'writing', key:'vi2kr_g'+i});
    });
    return `<div class="card">
      <div class="progress-lesson-head" onclick="openLesson(${l.id})">
        <div class="kr" style="font-size:16px;font-weight:700">Bài ${l.id}${l.title?': '+esc(l.title):''}</div>
        <span class="prog-badge ${n===total?'done':''}" data-progress-id="${l.id}">${n}/${total}</span>
      </div>
      <div class="progress-mini-bar" style="margin:8px 0 12px"><div data-progress-bar="${l.id}" style="width:${Math.round(n/total*100)}%"></div></div>
      <div class="progress-part-list">
        ${rows.map(r=>`<div class="progress-part-row ${r.done?'done':''}" onclick="toggleManualDone(${l.id},'${r.cat}','${r.key}')">
          <span class="progress-part-check">${r.done?'✓':'○'}</span>
          <span class="progress-part-label">${esc(r.label)}</span>
          <span class="progress-part-mark">${r.done?'Đã học xong':'Đánh dấu đã học xong'}</span>
        </div>`).join('')}
      </div>
    </div>`;
  }).join('')}`;
}

/* ---------- SỔ TAY TỪ VỰNG / NGỮ PHÁP (tổng hợp các mục đã đánh dấu ★ trên toàn khoá) ---------- */
function renderVocabNotebook(){
  const rows = [];
  LESSONS.forEach(l=>{
    if(!l.vocab||!l.vocab.length) return;
    l.vocab.forEach(v=>{
      if(isStarred(l.id,'starVocab',v.stt)) rows.push({lessonId:l.id, lessonTitle:l.title, v});
    });
  });
  return `<div class="card">
    <span class="pill coral">Sổ tay từ vựng</span>
    <h2 style="margin:8px 0 4px">${rows.length} từ đã đánh dấu</h2>
    <p style="color:var(--ink-soft);font-size:13px;margin:0">Bấm ☆ ở bảng từ vựng hoặc Flashcard để thêm/bớt từ khỏi sổ tay này.</p>
  </div>
  ${rows.length===0?`<div class="empty">Chưa có từ nào được đánh dấu.</div>`:
    rows.map(r=>`<div class="card notebook-row">
      <div class="notebook-row-main">
        <div class="kr" style="font-size:17px;font-weight:700">${esc(r.v.hangul)}</div>
        <div class="vi" style="color:var(--ink-soft);font-size:13.5px">${esc(r.v.meaning)} <span style="opacity:.6">· Bài ${r.lessonId}${r.lessonTitle?': '+esc(r.lessonTitle):''}</span></div>
      </div>
      <div class="notebook-row-actions">
        <button class="btn ghost" onclick="openLesson(${r.lessonId})">Tới bài</button>
        <button class="star-btn on" onclick="toggleStar(${r.lessonId},'starVocab',${r.v.stt})">★ Bỏ đánh dấu</button>
      </div>
    </div>`).join('')}`;
}
function renderGrammarNotebook(){
  const rows = [];
  LESSONS.forEach(l=>{
    if(!l.grammar||!l.grammar.length) return;
    l.grammar.forEach((g,gi)=>{
      if(isStarred(l.id,'starGrammar',gi)) rows.push({lessonId:l.id, lessonTitle:l.title, g, gi});
    });
  });
  return `<div class="card">
    <span class="pill coral">Sổ tay ngữ pháp</span>
    <h2 style="margin:8px 0 4px">${rows.length} điểm đã đánh dấu</h2>
    <p style="color:var(--ink-soft);font-size:13px;margin:0">Bấm ☆ ở thẻ ngữ pháp để thêm/bớt điểm khỏi sổ tay này.</p>
  </div>
  ${rows.length===0?`<div class="empty">Chưa có điểm ngữ pháp nào được đánh dấu.</div>`:
    rows.map(r=>`<div class="card notebook-row">
      <div class="notebook-row-main">
        <div style="font-size:15px;font-weight:700">${esc(r.g.title)}</div>
        ${r.g.nghia?`<div class="gm-nghia" style="margin:4px 0 0">${esc(r.g.nghia)}</div>`:''}
        <div style="color:var(--ink-soft);font-size:12.5px;margin-top:4px;opacity:.8">Bài ${r.lessonId}${r.lessonTitle?': '+esc(r.lessonTitle):''}</div>
      </div>
      <div class="notebook-row-actions">
        <button class="btn ghost" onclick="openLesson(${r.lessonId},'grammar')">Tới bài</button>
        <button class="star-btn on" onclick="toggleStar(${r.lessonId},'starGrammar',${r.gi})">★ Bỏ đánh dấu</button>
      </div>
    </div>`).join('')}`;
}

/* ---------- HOME ---------- */
function renderHome(){
  const featured = LESSONS.filter(l=>l.vocab&&l.vocab.length).slice(0,6);
  return `
  <div class="hero">
    <img class="hero-mark" src="logo.png" alt="Tiếng Hàn Cô Châm">
    <h1>Tiếng Hàn Cô Châm</h1>
    <p>Không gian học tiếng Hàn dành cho học viên — từ vựng, ngữ pháp, luyện nghe nói đọc viết theo từng bài học, đi cùng bạn từ Sơ cấp 1.</p>
    <div class="social-row">
      <a class="social-slot" href="https://youtube.com/@tienghancocham?si=ujHkJhqgJIWu9geQ" target="_blank" rel="noopener"><b>▶ YouTube</b>@tienghancocham</a>
      <a class="social-slot" href="https://www.facebook.com/share/19TKD5xJtR/?mibextid=wwXIfr" target="_blank" rel="noopener"><b>👍 Facebook</b>Tiếng Hàn Cô Châm</a>
      <a class="social-slot" href="https://www.tiktok.com/@cochamoi?_r=1&_t=ZS-99AmupVFF2t" target="_blank" rel="noopener"><b>♪ TikTok</b>@cochamoi</a>
      <a class="social-slot" href="https://zalo.me/0855502196" target="_blank" rel="noopener"><b>💬 Zalo</b>0855 502 196</a>
    </div>
  </div>
  <h2 class="featured-title">Bài học nổi bật</h2>
  <div class="lesson-grid">
    ${featured.map(l=>`
      <div class="lesson-card">
        <div class="kr">${esc(l.title)}</div>
        <div class="vi">${esc(l.meaningVi)}</div>
        <div class="pill">Mục tiêu bài học</div>
        <ul>${l.objectives.map(o=>`<li>${esc(o)}</li>`).join('')}</ul>
        <button onclick="openLesson(${l.id})">Vào học →</button>
      </div>`).join('')}
  </div>`;
}

/* ---------- VOCAB TABLE ---------- */
function renderVocab(l){
  if(!l.vocab.length) return emptyBox(l.id);
  const done = isDone(l.id,'content','vocab');
  return `<div class="card">
  <div class="content-mark-row">
    <span class="pill coral">Bảng từ vựng · Bài ${l.id}</span>
    <button class="ex-toggle ${done?'on':''}" onclick="toggleManualDone(${l.id},'content','vocab')">${done?'✓ Đã học xong':'○ Đánh dấu đã học xong'}</button>
  </div>
  <table><thead><tr><th>STT</th><th>한글</th><th>Nghĩa</th><th>Từ loại</th><th>Cụm từ thường gặp</th><th>Nghe</th><th>Sổ tay</th></tr></thead>
  <tbody>${l.vocab.map(v=>`<tr>
    <td>${v.stt}</td><td class="kr">${esc(v.hangul)}</td>
    <td>${esc(v.meaning)}</td><td>${esc(v.pos)}</td><td class="kr" style="font-size:13px">${esc(v.phrase)}</td>
    <td><button class="audio-btn" onclick="speak('${esc(v.hangul)}')">🔊</button></td>
    <td><button class="table-star-btn ${isStarred(l.id,'starVocab',v.stt)?'on':''}" onclick="toggleStar(${l.id},'starVocab',${v.stt})">${isStarred(l.id,'starVocab',v.stt)?'★':'☆'}</button></td>
  </tr>`).join('')}</tbody></table></div>`;
}

/* ---------- FLASHCARD ---------- */
let fcState = {};
function renderFlashcard(l){
  if(!l.vocab.length) return emptyBox(l.id);
  if(!fcState.lessonId || fcState.lessonId!==l.id){ fcState = {lessonId:l.id, order:l.vocab.map((_,i)=>i), idx:0, flipped:false, gridBack:false}; }
  const curV = l.vocab[fcState.order[fcState.idx]];
  const learnedCount = l.vocab.filter(v=>isWordLearned(l.id,v.stt)).length;
  const curLearned = isWordLearned(l.id, curV.stt);
  return `<div class="card">
  <div class="fc-toolbar">
    <span class="fc-progress">Thẻ ${fcState.idx+1} / ${l.vocab.length} · <b style="color:var(--correct)">${learnedCount}/${l.vocab.length} đã thuộc</b></span>
    <div class="btn-row" style="margin:0">
      <button class="btn" onclick="fcShuffle()">🔀 Xáo trộn</button>
      <button class="btn" onclick="fcToggleAll()">${fcState.gridBack?'Xem tất cả (mặt trước)':'Lật tất cả'}</button>
    </div>
  </div>
  <div class="fc-stage">
    <div class="flip-card ${fcState.flipped?'flipped':''}" onclick="fcFlip()">
      <div class="flip-inner">
        <div class="flip-face front"><div class="kr">${esc(curV.hangul)}</div></div>
        <div class="flip-face back">
          <div class="vi">${esc(curV.meaning)}</div>
        </div>
      </div>
    </div>
  </div>
  <div class="fc-nav">
    <button onclick="fcPrev()">‹</button>
    <button onclick="fcFlip()">⤾</button>
    <button onclick="fcNext()">›</button>
  </div>
  <div class="fc-learn-row">
    <button class="ex-toggle ${curLearned?'on':''}" onclick="toggleWordLearned(${l.id},${curV.stt})">${curLearned?'✓ Đã thuộc':'○ Đã thuộc?'}</button>
    ${starButton(l.id,'starVocab',curV.stt)}
  </div>
  <div class="fc-grid" id="fcGrid" style="display:${fcState.gridBack?'grid':'none'}"></div>
  </div>`;
}
function fcRenderGrid(l){
  const grid = document.getElementById('fcGrid'); if(!grid) return;
  grid.innerHTML = fcState.order.map(i=>{
    const v = l.vocab[i];
    const learned = isWordLearned(l.id, v.stt);
    const starred = isStarred(l.id, 'starVocab', v.stt);
    return `<div class="fc-mini show-back ${learned?'fc-learned':''}">
      <button class="fc-learn-check" onclick="event.stopPropagation();toggleWordLearned(${l.id},${v.stt})">${learned?'✓':'○'}</button>
      <button class="fc-star-check ${starred?'on':''}" onclick="event.stopPropagation();toggleStar(${l.id},'starVocab',${v.stt})">${starred?'★':'☆'}</button>
      <div class="back-mini"><div class="vi">${esc(v.meaning)}</div></div><div class="front-mini kr">${esc(v.hangul)}</div></div>`;
  }).join('');
}
postRender.flashcard = (l)=>{ if(fcState.gridBack) fcRenderGrid(l); };
function isWordLearned(lessonId, stt){
  return !!(PROGRESS[lessonId] && PROGRESS[lessonId].flashcard && PROGRESS[lessonId].flashcard[stt]);
}
function toggleWordLearned(lessonId, stt){
  PROGRESS[lessonId] = PROGRESS[lessonId] || {};
  PROGRESS[lessonId].flashcard = PROGRESS[lessonId].flashcard || {};
  PROGRESS[lessonId].flashcard[stt] = !PROGRESS[lessonId].flashcard[stt];
  saveProgress();
  render();
}
window.toggleWordLearned = toggleWordLearned;
function isStarred(lessonId, type, key){
  return !!(PROGRESS[lessonId] && PROGRESS[lessonId][type] && PROGRESS[lessonId][type][key]);
}
function toggleStar(lessonId, type, key){
  PROGRESS[lessonId] = PROGRESS[lessonId] || {};
  PROGRESS[lessonId][type] = PROGRESS[lessonId][type] || {};
  PROGRESS[lessonId][type][key] = !PROGRESS[lessonId][type][key];
  saveProgress();
  render();
}
window.toggleStar = toggleStar;
function starButton(lessonId, type, key){
  const on = isStarred(lessonId, type, key);
  return `<button class="star-btn ${on?'on':''}" onclick="event.stopPropagation();toggleStar(${lessonId},'${type}','${key}')" title="Đánh dấu vào sổ tay">${on?'★ Đã đánh dấu':'☆ Đánh dấu'}</button>`;
}
function fcFlip(){ fcState.flipped=!fcState.flipped; render(); }
function fcNext(){ const l=LESSONS.find(x=>x.id===fcState.lessonId); fcState.idx=(fcState.idx+1)%l.vocab.length; fcState.flipped=false; render(); }
function fcPrev(){ const l=LESSONS.find(x=>x.id===fcState.lessonId); fcState.idx=(fcState.idx-1+l.vocab.length)%l.vocab.length; fcState.flipped=false; render(); }
function fcShuffle(){ fcState.order = fcState.order.map(v=>[Math.random(),v]).sort((a,b)=>a[0]-b[0]).map(x=>x[1]); fcState.idx=0; fcState.flipped=false; render(); }
function fcToggleAll(){ fcState.gridBack = !fcState.gridBack; render(); }
window.fcFlip=fcFlip; window.fcNext=fcNext; window.fcPrev=fcPrev; window.fcShuffle=fcShuffle; window.fcToggleAll=fcToggleAll;

/* ---------- VOCAB REVIEW (3 dạng) ---------- */
let reviewState = {mode:null};
function renderVocabReview(l){
  if(!l.vocab.length) return emptyBox(l.id);
  if(reviewState.lessonId!==l.id || reviewState.kind!=='vocab') reviewState = {lessonId:l.id, kind:'vocab', mode:null};
  if(!reviewState.mode) return exerciseChooser([
    {key:'mcq',title:'Trắc nghiệm nghĩa',desc:'Chọn nghĩa tiếng Việt đúng cho từ tiếng Hàn.',done:isDone(l.id,'vocabreview','mcq')},
    {key:'match',title:'Nối từ',desc:'Nối từ Hàn với nghĩa Việt tương ứng.',done:isDone(l.id,'vocabreview','match')},
    {key:'fill',title:'Điền từ vào câu',desc:'Điền từ vựng đúng vào chỗ trống trong câu.',done:isDone(l.id,'vocabreview','fill')}
  ], 'vocabreview', l.id, 'vocabreview');
  if(reviewState.mode==='mcq') return renderMCQVocab(l);
  if(reviewState.mode==='match') return renderMatch(l);
  if(reviewState.mode==='fill') return renderFillVocab(l);
}
function exerciseChooser(items, tabKey, lessonId, cat){
  return `<div class="ex-choice-grid">${items.map(it=>{
    const canToggle = lessonId && cat && !it.noToggle;
    const tKey = it.toggleKey!==undefined ? it.toggleKey : it.key;
    return `
    <div class="ex-choice ${it.done?'ex-done':''}">
      ${canToggle?`<button class="ex-toggle ${it.done?'on':''}" onclick="event.stopPropagation();toggleManualDone(${lessonId},'${cat}','${tKey}')">${it.done?'✓ Đã học xong':'○ Đánh dấu đã học xong'}</button>`
        : (it.done?`<span class="ex-check">✓ Đã học xong</span>`:(it.note?`<span class="ex-note">${it.note}</span>`:''))}
      <h3>${it.title}</h3><p>${it.desc}</p>
      <button class="btn solid" onclick="pickMode('${tabKey}','${it.key}')">${it.done?'Làm lại':'Bắt đầu'}</button>
    </div>`;
  }).join('')}</div>`;
}
function isDone(lessonId, cat, key){
  return !!(PROGRESS[lessonId] && PROGRESS[lessonId][cat] && PROGRESS[lessonId][cat][key]);
}
function doneFooter(lessonId, cat, key){
  const done = isDone(lessonId, cat, key);
  return `<div class="done-footer">
    <button class="btn-done ${done?'on':''}" onclick="toggleManualDone(${lessonId},'${cat}','${key}')">${done?'✓ Đã làm xong bài này':'Đánh dấu đã làm xong bài này'}</button>
  </div>`;
}
function pickMode(tabKey, key){
  if(tabKey==='vocabreview') reviewState.mode = key;
  if(tabKey==='grammarreview') gramReviewState.mode = key;
  if(tabKey==='writing') writeState.mode = key;
  if(tabKey==='vi2krpoint') writeVi2krState.point = Number(key);
  render();
}
window.pickMode = pickMode;

function renderMCQVocab(l){
  const items = l.vocab.slice(0,10).map(v=>{
    const wrongs = l.vocab.filter(x=>x.stt!==v.stt).map(x=>x.meaning).sort(()=>Math.random()-0.5).slice(0,3);
    const options = [v.meaning,...wrongs].sort(()=>Math.random()-0.5);
    return {kr:v.hangul, options, answer:v.meaning};
  });
  return `<div class="card"><button class="btn ghost" onclick="backToChooser('vocab')">← Chọn dạng khác</button><br><br>
  ${items.map((it,i)=>`
    <div class="q-wrap"><div class="q-title">Câu ${i+1}</div>
    <div class="q-body kr">${esc(it.kr)}</div>
    <div class="opt-list">${it.options.map(o=>`<button class="opt" onclick="checkMCQ(this,'${esc(o)}','${esc(it.answer)}')">${esc(o)}</button>`).join('')}</div>
    </div>`).join('')}</div>${doneFooter(l.id,'vocabreview','mcq')}`;
}
function checkMCQ(btn, chosen, answer){
  const list = btn.parentElement.querySelectorAll('.opt');
  list.forEach(b=>{ b.disabled=true; if(b.textContent===answer) b.classList.add('correct'); });
  if(chosen!==answer) btn.classList.add('wrong');
  checkCompletion();
}
window.checkMCQ = checkMCQ;

function renderMatch(l){
  const items = l.vocab.slice(0,10);
  const left = items.map(v=>v.hangul);
  const right = items.map(v=>v.meaning).sort(()=>Math.random()-0.5);
  matchState = {selectedLeft:null, pairs:{}, items};
  return `<div class="card"><button class="btn ghost" onclick="backToChooser('vocab')">← Chọn dạng khác</button><br><br>
  <div class="q-title">Nối từ Hàn (trái) với nghĩa tiếng Việt (phải)</div>
  <div class="match-grid">
    <div class="match-col">${left.map(k=>`<div class="m-item kr" data-k="${esc(k)}" onclick="matchPick('L','${esc(k)}')">${esc(k)}</div>`).join('')}</div>
    <div class="match-col">${right.map(m=>`<div class="m-item" data-k="${esc(m)}" onclick="matchPick('R','${esc(m)}')">${esc(m)}</div>`).join('')}</div>
  </div><div id="matchMsg" class="feedback-box"></div></div>${doneFooter(l.id,'vocabreview','match')}`;
}
let matchState = {};
function matchPick(side, val){
  if(side==='L'){ matchState.selectedLeft = val; return; }
  if(!matchState.selectedLeft) return;
  const item = matchState.items.find(v=>v.hangul===matchState.selectedLeft);
  const correct = item && item.meaning===val;
  const lEl = document.querySelector(`.m-item.kr[data-k="${CSS.escape(matchState.selectedLeft)}"]`);
  const rEl = document.querySelector(`.match-col:nth-child(2) .m-item[data-k="${CSS.escape(val)}"]`);
  [lEl,rEl].forEach(el=>{ if(el) el.classList.add(correct?'paired-correct':'paired-wrong'); });
  matchState.selectedLeft = null;
  checkCompletion();
}
window.matchPick = matchPick;

function renderFillVocab(l){
  const items = l.vocab.filter(v=>v.phrase).slice(0,10).map(v=>({sentence:v.phrase.replace(v.hangul,'_____'), answer:v.hangul}));
  return `<div class="card"><button class="btn ghost" onclick="backToChooser('vocab')">← Chọn dạng khác</button><br><br>
  ${items.map((it,i)=>`<div class="q-wrap"><div class="q-title">Câu ${i+1}</div>
    <div class="q-body kr">${esc(it.sentence)}</div>
    <input class="blank kr" id="fv${i}" placeholder="điền từ">
    <button class="btn" style="margin-left:8px" onclick="checkFill('fv${i}','${esc(it.answer)}')">Kiểm tra</button>
    </div>`).join('')}</div>${doneFooter(l.id,'vocabreview','fill')}`;
}
function checkFill(id, answer){
  const inp = document.getElementById(id);
  const ok = inp.value.trim()===answer;
  inp.classList.remove('correct','wrong'); inp.classList.add(ok?'correct':'wrong');
  if(!ok) inp.title = 'Đáp án: '+answer;
  checkCompletion();
}
window.checkFill = checkFill;

/* ---------- GRAMMAR ---------- */
function renderGrammar(l){
  if(!l.grammar.length) return emptyBox(l.id);
  return l.grammar.map((g,gi)=>{
    const done = isDone(l.id,'content','grammar_g'+gi);
    return `
    <div class="gm-card">
      <div class="content-mark-row">
        <span class="pill coral">Ngữ pháp</span>
        <span class="content-mark-actions">
          <button class="ex-toggle ${done?'on':''}" onclick="toggleManualDone(${l.id},'content','grammar_g${gi}')">${done?'✓ Đã học xong':'○ Đánh dấu đã học xong'}</button>
          ${starButton(l.id,'starGrammar',gi)}
        </span>
      </div>
      <h3>${esc(g.title)}</h3>
      ${g.nghia?`<div class="gm-nghia">${esc(g.nghia)}</div>`:''}
      ${g.khainiem?`<p>${esc(g.khainiem)}</p>`:''}
      ${(g.congthuc&&g.congthuc.length)?`
        <div class="gm-section-label">Công thức</div>
        <ul class="gm-list">${g.congthuc.map(c=>`<li class="kr">${esc(c)}</li>`).join('')}</ul>`:''}
      ${(g.luuy&&g.luuy.length)?`
        <div class="gm-section-label">Lưu ý</div>
        <ul class="gm-list">${g.luuy.map(c=>`<li>${esc(c)}</li>`).join('')}</ul>`:''}
      ${(g.examples&&g.examples.length)?`
        <div class="gm-section-label">Ví dụ</div>
        ${g.examples.map(ex=>`<div class="gm-ex"><div class="kr">${esc(ex.kr)}</div><div class="vi">${esc(ex.vi)}</div></div>`).join('')}`:''}
    </div>`;
  }).join('');
}

/* ---------- GRAMMAR REVIEW: 3 dạng ôn tự nghĩ (dùng chính nội dung Ngữ pháp của bài) ---------- */
let gramReviewState = {mode:null};
function cleanGTitle(t){ return (t||'').replace(/^Ngữ pháp:\s*/,'').trim(); }
function structureItems(l){
  return (l.grammar||[]).flatMap(g=> (g.examples||[]).map(ex=>({kr:ex.kr, vi:ex.vi, answer:cleanGTitle(g.title)})) );
}
function allGrammarTitles(){
  const set = new Set();
  LESSONS.forEach(l=> (l.grammar||[]).forEach(g=> set.add(cleanGTitle(g.title))) );
  return Array.from(set);
}
function renderGrammarReview(l){
  if(!l.grammar.length) return emptyBox(l.id);
  if(gramReviewState.lessonId!==l.id) gramReviewState = {lessonId:l.id, mode:null};
  if(!gramReviewState.mode) return exerciseChooser([
    {key:'mcq',title:'Trắc nghiệm nghĩa câu',desc:'Chọn nghĩa tiếng Việt đúng cho câu tiếng Hàn.',done:isDone(l.id,'grammarreview','mcq')},
    {key:'structure',title:'Chọn cấu trúc đúng',desc:'Xem câu ví dụ, chọn đúng điểm ngữ pháp được dùng trong câu.',done:isDone(l.id,'grammarreview','structure')},
    {key:'fill',title:'Điền từ / đuôi câu',desc:'Điền đúng từ hoặc đuôi câu còn thiếu vào câu cho sẵn.',done:isDone(l.id,'grammarreview','fill')}
  ], 'grammarreview', l.id, 'grammarreview');
  if(gramReviewState.mode==='mcq'){
    const pool = shuffleArr(getPool(l));
    const items = pool.slice(0,10).map(it=>{
      const wrongs = pool.filter(x=>x.kr!==it.kr).map(x=>x.vi).sort(()=>Math.random()-0.5).slice(0,3);
      const options = [it.vi,...wrongs].sort(()=>Math.random()-0.5);
      return {kr:it.kr, options, answer:it.vi};
    });
    return `<div class="card"><button class="btn ghost" onclick="backToChooser('gram')">← Chọn dạng khác</button><br><br>
    ${items.map((it,i)=>`<div class="q-wrap"><div class="q-title">Câu ${i+1}</div><div class="q-body kr">${esc(it.kr)}</div>
      <div class="opt-list">${it.options.map(o=>`<button class="opt" onclick="checkMCQ(this,'${esc(o)}','${esc(it.answer)}')">${esc(o)}</button>`).join('')}</div></div>`).join('')}</div>${doneFooter(l.id,'grammarreview','mcq')}`;
  }
  if(gramReviewState.mode==='structure'){
    const src = shuffleArr(structureItems(l)).slice(0,10);
    const allTitles = allGrammarTitles();
    const items = src.map(it=>{
      const wrongs = shuffleArr(allTitles.filter(t=>t!==it.answer)).slice(0,3);
      const options = shuffleArr([it.answer, ...wrongs]);
      return {vi:it.vi, options, answer:it.answer};
    });
    return `<div class="card"><button class="btn ghost" onclick="backToChooser('gram')">← Chọn dạng khác</button><br><br>
    ${items.map((it,i)=>`<div class="q-wrap"><div class="q-title">Câu ${i+1} — câu này dùng cấu trúc nào?</div><div class="q-body">${esc(it.vi)}</div>
      <div class="opt-list">${it.options.map(o=>`<button class="opt kr" onclick="checkMCQ(this,'${esc(o)}','${esc(it.answer)}')">${esc(o)}</button>`).join('')}</div></div>`).join('')}</div>${doneFooter(l.id,'grammarreview','structure')}`;
  }
  if(gramReviewState.mode==='fill'){
    const pool = shuffleArr(getPool(l));
    const items = pool.slice(0,10);
    return `<div class="card"><button class="btn ghost" onclick="backToChooser('gram')">← Chọn dạng khác</button><br><br>
    ${items.map((ex,i)=>{
      const tok = lastToken(ex.kr);
      const options = [tok, ...shuffleArr(pool.map(p=>lastToken(p.kr)).filter(t=>t!==tok)).filter((t,j,a)=>a.indexOf(t)===j).slice(0,2)];
      const blanked = ex.kr.replace(new RegExp(tok.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'$'), '_____');
      return `<div class="q-wrap"><div class="q-title">Câu ${i+1}</div><div class="q-body kr">${esc(blanked)}</div>
      <div class="opt-list">${shuffleArr(options).map(o=>`<button class="opt kr" onclick="checkMCQ(this,'${esc(o)}','${esc(tok)}')">${esc(o)}</button>`).join('')}</div></div>`;
    }).join('')}</div>${doneFooter(l.id,'grammarreview','fill')}`;
  }
}
function backToChooserGram(){ gramReviewState.mode=null; render(); }
window.backToChoice = backToChooserGram;

/* ---------- READING ---------- */
function renderReading(l){
  if(!l.reading || !l.reading.passage) return emptyBox(l.id);
  const r = l.reading;
  const done = isDone(l.id,'content','reading');
  return `<div class="card">
    <div class="content-mark-row">
      <span class="pill coral">Luyện đọc</span>
      <button class="ex-toggle ${done?'on':''}" onclick="toggleManualDone(${l.id},'content','reading')">${done?'✓ Đã học xong':'○ Đánh dấu đã học xong'}</button>
    </div>
    <h3>${esc(r.title)}</h3>
    <div class="passage kr">${esc(r.passage)}</div>

    <div class="gm-section-label">A. Đọc và trả lời câu hỏi (viết câu trả lời)</div>
    ${r.written.map((w,i)=>`
      <div class="q-wrap"><div class="q-title">Câu ${i+1}</div>
      <div class="q-body">${esc(w.q)}</div>
      <input class="answer-line kr" id="rdw${i}" placeholder="Viết câu trả lời...">
      <button class="btn" style="margin-left:8px" onclick="revealReadingAnswer(${i},'${esc(w.answer)}')">Xem đáp án gợi ý</button>
      <div class="reveal-box" id="rdwans${i}"><b>Gợi ý:</b> <span class="kr">${esc(w.answer)}</span></div>
      </div>`).join('')}

    <div class="gm-section-label">B. Chọn tất cả đáp án đúng</div>
    <div class="q-wrap">
      <div class="q-body">${esc(r.multi.q)}</div>
      <div class="multi-list">
        ${r.multi.options.map((o,oi)=>`<label class="multi-opt">
          <input type="checkbox" id="rdm${oi}"><span>${esc(o)}</span>
        </label>`).join('')}
      </div>
      <button class="btn" onclick="checkReadingMulti([${r.multi.correct.join(',')}])">Kiểm tra</button>
    </div>

    <div class="gm-section-label">C. Trắc nghiệm</div>
    ${r.mcq.map((q,i)=>`
      <div class="q-wrap"><div class="q-title">Câu hỏi ${i+1}</div>
      <div class="q-body kr">${esc(q.q)}</div>
      <div class="opt-list">${q.options.map((o,oi)=>`<button class="opt" onclick="checkMCQi(this,${oi},${q.answer})">${esc(o)}</button>`).join('')}</div>
      </div>`).join('')}
  </div>`;
}
function revealReadingAnswer(i, ans){
  const box = document.getElementById('rdwans'+i); box.classList.add('show');
}
window.revealReadingAnswer = revealReadingAnswer;
function checkReadingMulti(correctArr){
  const labels = document.querySelectorAll('.multi-opt');
  labels.forEach((label,oi)=>{
    const input = label.querySelector('input');
    const selected = input.checked;
    const should = correctArr.includes(oi);
    input.disabled = true;
    label.classList.remove('correct','wrong','missed');
    if(selected && should) label.classList.add('correct');
    else if(selected && !should) label.classList.add('wrong');
    else if(!selected && should) label.classList.add('missed');
  });
}
window.checkReadingMulti = checkReadingMulti;
function checkMCQi(btn, idx, answerIdx){
  const list = btn.parentElement.querySelectorAll('.opt');
  list.forEach((b,i)=>{ b.disabled=true; if(i===answerIdx) b.classList.add('correct'); });
  if(idx!==answerIdx) btn.classList.add('wrong');
}
window.checkMCQi = checkMCQi;

/* ---------- LISTENING ---------- */
function renderListening(l){
  if(!l.listening || !l.listening.script) return emptyBox(l.id);
  return `<div class="card">
    <span class="pill coral">Luyện nghe</span>
    <h3>${esc(l.listening.title)}</h3>
    <div class="audio-player">
      <button onclick="speak('${esc(l.listening.script)}')">▶</button>
      <div class="lbl">Phát đoạn hội thoại (giọng đọc mẫu — thay bằng file audio thu sẵn khi triển khai)</div>
    </div>
    ${l.listening.questions.map((q,i)=>`
      <div class="q-wrap"><div class="q-title">Câu hỏi ${i+1}</div>
      <div class="q-body kr">${esc(q.q)}</div>
      <div class="opt-list">${q.options.map((o,oi)=>`<button class="opt" onclick="checkMCQi(this,${oi},${q.answer})">${esc(o)}</button>`).join('')}</div>
      </div>`).join('')}
  </div>`;
}

/* ---------- WRITING (4 dạng) ---------- */
let writeState = {mode:null};
let writeVi2krState = {lessonId:null, point:null};
function renderWriting(l){
  const pool = getPool(l);
  const hasVi2kr = (TRANSLATE_EX_DATA[l.id]||[]).length>0;
  if(!pool.length && !hasVi2kr) return emptyBox(l.id);
  if(writeState.lessonId!==l.id) writeState = {lessonId:l.id, mode:null};
  if(!writeState.mode) {
    const vi2krSecs = TRANSLATE_EX_DATA[l.id] || [];
    const vi2krDone = vi2krSecs.filter((s,i)=>isDone(l.id,'writing','vi2kr_g'+i)).length;
    return exerciseChooser([
      {key:'order',title:'Sắp xếp câu',desc:'Sắp xếp các từ đã cho thành câu hoàn chỉnh.',done:isDone(l.id,'writing','order')},
      {key:'vi2kr',title:'Dịch Việt → Hàn',desc:'Chọn điểm ngữ pháp, đặt câu tiếng Hàn và tự đối chiếu đáp án mẫu.',
        done: vi2krSecs.length>0 && vi2krDone===vi2krSecs.length,
        note: (vi2krSecs.length>0 && vi2krDone<vi2krSecs.length) ? `${vi2krDone}/${vi2krSecs.length} điểm đã học xong` : '',
        noToggle:true},
      {key:'kr2vi',title:'Dịch Hàn → Việt',desc:'Dịch câu tiếng Hàn sang tiếng Việt.',done:isDone(l.id,'writing','kr2vi')},
      {key:'fill',title:'Điền từ / hoàn thành câu',desc:'Điền từ còn thiếu để hoàn thành câu.',done:isDone(l.id,'writing','fill')}
    ], 'writing', l.id, 'writing');
  }
  const shuffled = shuffleArr(pool);
  if(writeState.mode==='order'){
    const items = shuffled.filter(it=>it.kr.split(' ').length>=2).slice(0,10)
      .map(it=>({scrambled:it.kr.split(' '), answer:it.kr.split(' '), vi:it.vi}));
    return renderOrder(items, l.id);
  }
  if(writeState.mode==='vi2kr') return renderWriteVi2Kr(l);
  if(writeState.mode==='kr2vi') return renderTranslate(shuffled.slice(0,10).map(it=>({vi:it.vi,kr:it.kr})),'kr','vi',l.id,'kr2vi');
  if(writeState.mode==='fill'){
    const items = shuffled.slice(0,10).map(it=>{
      const tok = lastToken(it.kr);
      const options = [tok, ...shuffleArr(pool.map(p=>lastToken(p.kr)).filter(t=>t!==tok)).filter((t,i,a)=>a.indexOf(t)===i).slice(0,2)];
      return {sentence: it.kr.replace(new RegExp(tok.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'$'), '_____'), blank: tok, options: shuffleArr(options)};
    });
    return renderFillWriting(items, l.id);
  }
}
/* Dịch Việt → Hàn: chọn điểm ngữ pháp -> 10 câu, khung nhập + đáp án mẫu để tự đối chiếu */
function renderWriteVi2Kr(l){
  const secs = TRANSLATE_EX_DATA[l.id] || [];
  if(!secs.length) return emptyBox(l.id);
  if(writeVi2krState.lessonId!==l.id) writeVi2krState = {lessonId:l.id, point:null};
  if(writeVi2krState.point==null) return `<div>
    <button class="btn ghost" onclick="backToChooser('write')">← Chọn dạng khác</button>
    <div style="height:12px"></div>
    ${exerciseChooser(secs.map((s,i)=>({key:String(i), toggleKey:'vi2kr_g'+i, title:s.point, desc:`${s.items.length} câu dịch Việt → Hàn theo cấu trúc này.`, done:isDone(l.id,'writing','vi2kr_g'+i)})), 'vi2krpoint', l.id, 'writing')}
  </div>`;
  const sec = secs[writeVi2krState.point];
  return `<div class="card"><button class="btn ghost" onclick="backToVi2krPoints()">← Chọn điểm ngữ pháp khác</button>
  <div style="margin-top:10px"><span class="pill coral">${esc(sec.point)}</span></div>
  ${sec.items.map((it,i)=>`
    <div class="q-wrap">
      <div class="q-title">Câu ${i+1}</div>
      <div class="q-body">${esc(it.vi)}</div>
      <textarea class="answer-box kr" id="wv${i}" rows="2" placeholder="Nhập câu tiếng Hàn của bạn..."></textarea>
      <div class="btn-row" style="margin-top:8px">
        <button class="btn" onclick="revealVi2krAnswer(${i})">Xem đáp án mẫu</button>
      </div>
      <div class="reveal-box" id="wvans${i}"><b>Đáp án mẫu:</b> <span class="kr">${esc(it.kr)}</span></div>
    </div>`).join('')}
  </div>${doneFooter(l.id,'writing','vi2kr_g'+writeVi2krState.point)}`;
}
function revealVi2krAnswer(i){
  const box = document.getElementById('wvans'+i);
  box.classList.add('show');
  checkCompletion();
}
window.revealVi2krAnswer = revealVi2krAnswer;
function backToVi2krPoints(){ writeVi2krState.point=null; render(); }
window.backToVi2krPoints = backToVi2krPoints;
function backToChooser(kind){
  if(kind==='vocab') reviewState.mode=null;
  else if(kind==='gram') gramReviewState.mode=null;
  else writeState.mode=null;
  render();
}
function renderOrder(items, lessonId){
  orderState = items.map(it=>({...it, chosen:[], pool:[...it.scrambled].sort(()=>Math.random()-0.5)}));
  return `<div class="card"><button class="btn ghost" onclick="backToChooser('write')">← Chọn dạng khác</button><br><br>
  ${orderState.map((it,i)=>`
    <div class="q-wrap"><div class="q-title">Câu ${i+1} — nghĩa: "${esc(it.vi)}"</div>
    <div class="order-line" id="line${i}"></div>
    <div class="order-pool" id="pool${i}"></div>
    <button class="btn" onclick="checkOrder(${i})">Kiểm tra</button>
    <div class="feedback-box" id="ofb${i}"></div>
    </div>`).join('')}</div>${doneFooter(lessonId,'writing','order')}`;
}
let orderState = [];
postRender.writing = ()=>{ if(writeState.mode==='order') orderState.forEach((it,i)=>renderOrderChips(i)); };
function renderOrderChips(i){
  const it = orderState[i];
  document.getElementById('line'+i).innerHTML = it.chosen.map((w,ci)=>`<button class="order-chip kr" onclick="orderRemove(${i},${ci})">${esc(w)}</button>`).join('');
  document.getElementById('pool'+i).innerHTML = it.pool.map((w,pi)=>`<button class="order-chip kr" onclick="orderAdd(${i},${pi})">${esc(w)}</button>`).join('');
}
function orderAdd(i,pi){ const it=orderState[i]; it.chosen.push(it.pool[pi]); it.pool.splice(pi,1); renderOrderChips(i); }
function orderRemove(i,ci){ const it=orderState[i]; it.pool.push(it.chosen[ci]); it.chosen.splice(ci,1); renderOrderChips(i); }
function checkOrder(i){
  const it = orderState[i]; const ok = JSON.stringify(it.chosen)===JSON.stringify(it.answer);
  const fb = document.getElementById('ofb'+i); fb.classList.add('show', ok?'ok':'no');
  fb.textContent = ok? '✓ Chính xác!' : '✗ Chưa đúng — đáp án: '+it.answer.join(' ');
  checkCompletion();
}
window.orderAdd=orderAdd; window.orderRemove=orderRemove; window.checkOrder=checkOrder;

function renderTranslate(items, fromKey, toKey, lessonId, doneKey){
  return `<div class="card"><button class="btn ghost" onclick="backToChooser('write')">← Chọn dạng khác</button><br><br>
  ${items.map((it,i)=>`<div class="q-wrap"><div class="q-title">Câu ${i+1}</div>
    <div class="q-body ${fromKey==='kr'?'kr':''}">${esc(it[fromKey])}</div>
    <textarea id="tr${i}" rows="2" style="width:100%;border:1.5px solid var(--cream-3);border-radius:10px;padding:10px;font-family:inherit;font-size:14px" class="${toKey==='kr'?'kr':''}" placeholder="Nhập bản dịch..."></textarea>
    <button class="btn" style="margin-top:8px" onclick="revealAnswer(${i},'${esc(it[toKey])}')">Xem đáp án gợi ý</button>
    <div class="feedback-box show ok" id="tra${i}" style="display:none"></div>
    </div>`).join('')}</div>${doneFooter(lessonId,'writing',doneKey)}`;
}
function revealAnswer(i, ans){
  const box = document.getElementById('tra'+i); box.style.display='block'; box.textContent = 'Gợi ý: '+ans;
  checkCompletion();
}
window.revealAnswer = revealAnswer;

function renderFillWriting(items, lessonId){
  return `<div class="card"><button class="btn ghost" onclick="backToChooser('write')">← Chọn dạng khác</button><br><br>
  ${items.map((it,i)=>`<div class="q-wrap"><div class="q-title">Câu ${i+1}</div>
    <div class="q-body kr">${esc(it.sentence)}</div>
    <div class="opt-list">${it.options.map(o=>`<button class="opt kr" onclick="checkMCQ(this,'${esc(o)}','${esc(it.blank)}')">${esc(o)}</button>`).join('')}</div>
    </div>`).join('')}</div>${doneFooter(lessonId,'writing','fill')}`;
}

/* ---------- HANGUL ---------- */
function renderHangul(l){
  if(!l.hangul.length) return emptyBox(l.id);
  return l.hangul.map((h,i)=>`
    <div class="card">
      <div class="syl-head">
        <div class="syl-big kr">${esc(h.syl)}</div>
        <div>
          <span class="pill coral">Cấu tạo âm tiết</span>
          <div class="decomp-row">
            <div class="decomp-chip">Phụ âm đầu<b class="kr">${esc(h.initial)}</b></div>
            <div class="decomp-chip">Nguyên âm<b class="kr">${esc(h.medial)}</b></div>
            ${h.final?`<div class="decomp-chip">Batchim (phụ âm cuối)<b class="kr">${esc(h.final)}</b></div>`:''}
          </div>
        </div>
      </div>
      <div class="canvas-row">
        <div class="canvas-box">
          <div class="lbl">Đồ theo nét mờ</div>
          <canvas class="trace-canvas" data-syl="${esc(h.syl)}" data-mode="trace" width="180" height="180"></canvas>
        </div>
        <div class="canvas-box">
          <div class="lbl">Tự viết</div>
          <canvas class="trace-canvas" data-mode="blank" width="180" height="180"></canvas>
        </div>
        <div style="flex:1;min-width:180px">
          <div class="stroke-steps"><b>Thứ tự nét viết:</b><br>${h.steps.map((s,si)=>`${si+1}. ${esc(s)}<br>`).join('')}</div>
          <button class="btn" style="margin-top:10px" onclick="clearCanvases(${i})">Xoá & viết lại</button>
        </div>
      </div>
      <div class="mnemonic-box"><b>Mẹo nhớ mặt chữ & cách đọc</b>${esc(h.mnemonic)}</div>
    </div>`).join('');
}
postRender.hangul = (l)=>{
  document.querySelectorAll('.trace-canvas').forEach(cv=>{
    const ctx = cv.getContext('2d');
    ctx.clearRect(0,0,cv.width,cv.height);
    if(cv.dataset.mode==='trace'){
      ctx.font = "130px 'Noto Sans KR'"; ctx.fillStyle = "#e6d9bd"; ctx.textAlign='center'; ctx.textBaseline='middle';
      ctx.fillText(cv.dataset.syl, cv.width/2, cv.height/2+8);
    } else {
      ctx.strokeStyle="#e6d9bd"; ctx.setLineDash([4,4]); ctx.strokeRect(4,4,cv.width-8,cv.height-8); ctx.setLineDash([]);
    }
    let drawing=false;
    ctx.strokeStyle="#c23320"; ctx.lineWidth=5; ctx.lineCap='round';
    function pos(e){ const r=cv.getBoundingClientRect(); const t=e.touches?e.touches[0]:e; return {x:t.clientX-r.left,y:t.clientY-r.top}; }
    function start(e){ drawing=true; const p=pos(e); ctx.beginPath(); ctx.moveTo(p.x,p.y); e.preventDefault(); }
    function move(e){ if(!drawing) return; const p=pos(e); ctx.lineTo(p.x,p.y); ctx.stroke(); e.preventDefault(); }
    function end(){ drawing=false; }
    cv.addEventListener('mousedown',start); cv.addEventListener('mousemove',move); window.addEventListener('mouseup',end);
    cv.addEventListener('touchstart',start); cv.addEventListener('touchmove',move); cv.addEventListener('touchend',end);
  });
};
function clearCanvases(){ render(); }
window.clearCanvases = clearCanvases;

function emptyBox(lessonId){
  const ov = OVERVIEW[lessonId];
  if(!ov) return `<div class="empty">Bài này chưa có nội dung — thêm dữ liệu vào mảng LESSONS trong mã nguồn để hiển thị tại đây.</div>`;
  return `<div class="card">
    <span class="pill coral">Tổng quan bài học (theo mục lục giáo trình)</span>
    <table style="margin-top:8px">
      <tr><td style="width:130px;color:var(--ink-soft);font-size:12px">Kỹ năng</td><td>${esc(ov.skill)}</td></tr>
      <tr><td style="color:var(--ink-soft);font-size:12px">Ngữ pháp</td><td class="kr">${esc(ov.grammarPts)}</td></tr>
      <tr><td style="color:var(--ink-soft);font-size:12px">Nhóm từ vựng</td><td>${esc(ov.vocabCat)}</td></tr>
      <tr><td style="color:var(--ink-soft);font-size:12px">Phát âm</td><td>${esc(ov.pronun)}</td></tr>
      <tr><td style="color:var(--ink-soft);font-size:12px">Văn hoá</td><td>${esc(ov.culture)}</td></tr>
    </table>
  </div>
  <div class="empty">Nội dung chi tiết (từ vựng cụ thể, bài khoá, câu ví dụ...) chưa được nhập — thêm vào mảng LESSONS ứng với bài ${lessonId}.</div>`;
}

/* ================== LUYỆN NÓI (말하기 연습) ================== */
const SPEAK_PART_KEYS = ['listenRepeat','keywordSentence','quickResponse','sentenceTransformation','speakingChallenge'];
const SPEAK_PART_LABELS = ['01 듣고 따라 말하기','02 문장 만들기','03 바로 대답하기','04 바꿔 말하기','05 Speaking Challenge'];
let speakState = {lessonId:null};
let micState = {recording:false, mediaRecorder:null, chunks:[], stream:null};

function escJs(s){ return (s||'').replace(/\\/g,'\\\\').replace(/'/g,"\\'"); }

function speakItemsFor(l, partIdx){
  const data = SPEAKING_DATA[l.id];
  if(!data) return [];
  const key = SPEAK_PART_KEYS[partIdx-1];
  return key==='speakingChallenge' ? [data.speakingChallenge] : data[key];
}

function renderSpeaking(l){
  const data = SPEAKING_DATA[l.id];
  if(!data) return emptyBox(l.id);
  if(!speakState.lessonId || speakState.lessonId!==l.id){
    speakState = {lessonId:l.id, part:1, idx:0, reflex:false, hintShown:false, revealed:false,
      rate:1, timeLeft:6, timerHandle:null, finished:false, sttTranscript:null,
      counts:{listenRepeat:0,keywordSentence:0,quickResponse:0,sentenceTransformation:0,speakingChallenge:0}};
  }
  if(speakState.finished) return renderSpeakingSummary(l, data);
  const items = speakItemsFor(l, speakState.part);
  const total = items.length;
  const item = items[speakState.idx];
  const partKey = SPEAK_PART_KEYS[speakState.part-1];
  let body = '';
  if(partKey==='listenRepeat') body = renderSpeakListenRepeat(item);
  else if(partKey==='keywordSentence') body = renderSpeakKeyword(item);
  else if(partKey==='quickResponse') body = renderSpeakQuick(item);
  else if(partKey==='sentenceTransformation') body = renderSpeakTransform(item);
  else if(partKey==='speakingChallenge') body = renderSpeakChallenge(item);

  return `<div class="card speak-card">
    <div class="speak-header">
      <span class="pill coral">말하기 연습 · Luyện nói</span>
      <div class="speak-dots">${SPEAK_PART_LABELS.map((lb,i)=>`<span class="speak-dot ${i+1===speakState.part?'active':''} ${i+1<speakState.part?'done':''}"></span>`).join('')}</div>
    </div>
    <div class="speak-part-label">${esc(SPEAK_PART_LABELS[speakState.part-1])} <span class="speak-counter">${speakState.idx+1}/${total}</span></div>
    ${body}
  </div>`;
}

function speakMicRow(targets){
  const targetsLit = '[' + targets.map(t=>"'"+escJs(t)+"'").join(',') + ']';
  return `<div class="speak-mic-row">
    <button class="mic-btn" id="speakMicBtn" onclick="toggleMicRecord()">🎙️ Ghi âm (nghe lại)</button>
    <audio id="speakMicPlayback" controls style="display:none"></audio>
    <button class="mic-btn stt-btn" id="speakSttBtn" onclick="startSTT(${targetsLit})">🗣️ Nói và kiểm tra</button>
  </div>
  ${speakState.sttTranscript?renderSpeechFeedback(speakState.sttTranscript, speakState.sttTargets||targets):''}`;
}
function speakChallengeMicRow(grammarList, vocabList){
  const gLit = '[' + grammarList.map(t=>"'"+escJs(t)+"'").join(',') + ']';
  const vLit = '[' + vocabList.map(t=>"'"+escJs(t)+"'").join(',') + ']';
  return `<div class="speak-mic-row">
    <button class="mic-btn" id="speakMicBtn" onclick="toggleMicRecord()">🎙️ Ghi âm (nghe lại)</button>
    <audio id="speakMicPlayback" controls style="display:none"></audio>
    <button class="mic-btn stt-btn" id="speakSttBtn" onclick="startSTTChallenge(${gLit},${vLit})">🗣️ Nói và kiểm tra</button>
  </div>
  ${speakState.sttTranscript?renderChallengeFeedback(speakState.sttTranscript, speakState.sttGrammarList||grammarList, speakState.sttVocabList||vocabList):''}`;
}
function norm(s){ return (s||'').replace(/[.,?!~，。？！]/g,'').replace(/\s+/g,' ').trim(); }
function checkSpeechMatch(transcript, targets){
  const t = norm(transcript);
  let best = 0, bestTarget = targets[0]||'';
  targets.forEach(function(target){
    const words = norm(target).split(' ').filter(Boolean);
    if(!words.length) return;
    let matched = 0;
    words.forEach(function(w){ if(t.indexOf(w)>-1) matched++; });
    const ratio = matched/words.length;
    if(ratio>best){ best=ratio; bestTarget=target; }
  });
  return {ratio:best, bestTarget:bestTarget};
}
function renderSpeechFeedback(transcript, targets){
  const r = checkSpeechMatch(transcript, targets);
  let verdict;
  if(r.ratio>=0.7) verdict = `<div class="stt-feedback good">✅ Nội dung phù hợp với câu mẫu.</div>`;
  else if(r.ratio>=0.4) verdict = `<div class="stt-feedback mid">⚠️ Câu trả lời có một phần đúng. Câu tự nhiên hơn: <span class="kr">${esc(r.bestTarget)}</span></div>`;
  else verdict = `<div class="stt-feedback low">💡 Nội dung khác với câu gợi ý — không sao nếu bạn vẫn trả lời đúng nghĩa. Câu mẫu: <span class="kr">${esc(r.bestTarget)}</span></div>`;
  return `<div class="stt-panel">
    <div class="stt-transcript">🗣️ Bạn đã nói: <span class="kr">"${esc(transcript)}"</span></div>
    ${verdict}
    <div class="stt-disclaimer">* Đây là gợi ý tự động dựa trên nội dung câu nói (không đánh giá phát âm).</div>
  </div>`;
}
function grammarMarker(g){
  return (g||'').replace(/[-()\/]/g,'').replace(/\s+/g,' ').trim().split(' ')[0] || '';
}
function checkChallengeCoverage(transcript, grammarList, vocabList){
  const t = norm(transcript);
  const grammarHit = grammarList.map(function(g){ const m=grammarMarker(g); return {label:g, ok: m && t.indexOf(m)>-1}; });
  const vocabHit = vocabList.map(function(v){ return {label:v, ok: t.indexOf(norm(v))>-1}; });
  return {grammarHit:grammarHit, vocabHit:vocabHit, wordCount: t.split(' ').filter(Boolean).length};
}
function renderChallengeFeedback(transcript, grammarList, vocabList){
  const r = checkChallengeCoverage(transcript, grammarList, vocabList);
  return `<div class="stt-panel">
    <div class="stt-transcript">🗣️ Bạn đã nói: <span class="kr">"${esc(transcript)}"</span></div>
    <div class="stt-checklist">
      <div class="stt-checklist-label">Ngữ pháp đã dùng:</div>
      ${r.grammarHit.map(function(g){ return `<span class="chk-chip ${g.ok?'ok':'no'}">${g.ok?'✓':'○'} ${esc(g.label)}</span>`; }).join('')}
    </div>
    <div class="stt-checklist">
      <div class="stt-checklist-label">Từ vựng đã dùng:</div>
      ${r.vocabHit.map(function(v){ return `<span class="chk-chip ${v.ok?'ok':'no'}">${v.ok?'✓':'○'} ${esc(v.label)}</span>`; }).join('')}
    </div>
    <div class="stt-feedback ${r.wordCount>=8?'good':'mid'}">${r.wordCount>=8?'✅ Bạn đã nói khá đầy đủ.':'⚠️ Bạn có thể nói dài hơn một chút, thêm chi tiết vào câu trả lời.'}</div>
    <div class="stt-disclaimer">* Đây là gợi ý tự động dựa trên nội dung, không đánh giá phát âm.</div>
  </div>`;
}
function startSTT(targets){
  if(!window.isSecureContext){
    alert('Trình duyệt chặn quyền micro vì trang này không chạy qua HTTPS. Khi đưa web lên GitHub Pages (https://...) tính năng này sẽ hoạt động bình thường.');
    return;
  }
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if(!SR){ alert('Trình duyệt này chưa hỗ trợ nhận diện giọng nói tự động (thử Chrome trên máy tính/Android). Bạn vẫn có thể luyện nói và ghi âm bình thường.'); return; }
  const btn = document.getElementById('speakSttBtn');
  try{
    const rec = new SR();
    rec.lang = 'ko-KR'; rec.interimResults = false; rec.maxAlternatives = 1;
    if(btn){ btn.textContent = '🎙️ Đang nghe...'; btn.disabled = true; }
    rec.onresult = function(e){
      const transcript = e.results[0][0].transcript;
      speakState.sttTranscript = transcript;
      speakState.sttTargets = targets;
      render();
    };
    rec.onerror = function(e){
      if(btn){ btn.textContent = '🗣️ Nói và kiểm tra'; btn.disabled = false; }
      if(e && e.error==='not-allowed') alert('Bạn chưa cấp quyền micro cho trang web này. Hãy bấm vào biểu tượng khoá trên thanh địa chỉ để cấp quyền, rồi thử lại.');
      else if(e && e.error==='no-speech'){ /* không nói gì — im lặng bỏ qua, không cần báo lỗi */ }
      else if(e && e.error) alert('Có lỗi khi nhận diện giọng nói (' + e.error + '). Thử lại nhé.');
    };
    rec.onend = function(){ if(btn){ btn.textContent = '🗣️ Nói và kiểm tra'; btn.disabled = false; } };
    rec.start();
  }catch(e){
    if(btn){ btn.textContent = '🗣️ Nói và kiểm tra'; btn.disabled = false; }
    alert('Không thể khởi động nhận diện giọng nói trên trình duyệt này.');
  }
}
window.startSTT = startSTT;
function startSTTChallenge(grammarList, vocabList){
  if(!window.isSecureContext){
    alert('Trình duyệt chặn quyền micro vì trang này không chạy qua HTTPS. Khi đưa web lên GitHub Pages (https://...) tính năng này sẽ hoạt động bình thường.');
    return;
  }
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if(!SR){ alert('Trình duyệt này chưa hỗ trợ nhận diện giọng nói tự động (thử Chrome trên máy tính/Android). Bạn vẫn có thể luyện nói và ghi âm bình thường.'); return; }
  const btn = document.getElementById('speakSttBtn');
  try{
    const rec = new SR();
    rec.lang = 'ko-KR'; rec.interimResults = false; rec.maxAlternatives = 1;
    rec.continuous = true;
    let finalTranscript = '';
    if(btn){ btn.textContent = '🎙️ Đang nghe... (bấm lại để dừng)'; }
    rec.onresult = function(e){
      for(let i=e.resultIndex;i<e.results.length;i++){
        if(e.results[i].isFinal) finalTranscript += e.results[i][0].transcript + ' ';
      }
    };
    rec.onerror = function(){ if(btn) btn.textContent = '🗣️ Nói và kiểm tra'; };
    rec.onend = function(){
      if(btn) btn.textContent = '🗣️ Nói và kiểm tra';
      if(finalTranscript.trim()){
        speakState.sttTranscript = finalTranscript.trim();
        speakState.sttGrammarList = grammarList;
        speakState.sttVocabList = vocabList;
        render();
      }
    };
    rec.start();
    if(btn){
      btn.onclick = function(){ rec.stop(); btn.onclick=null; };
    }
  }catch(e){ if(btn) btn.textContent = '🗣️ Nói và kiểm tra'; }
}
window.startSTTChallenge = startSTTChallenge;
function speakNavRow(){
  const canBack = speakState.part>1 || speakState.idx>0;
  return `<div class="speak-nav-row">
    ${canBack?'<button class="btn ghost" onclick="prevSpeak()">← Câu trước</button>':'<span></span>'}
    <button class="btn ghost" onclick="skipSpeak()">Bỏ qua →</button>
  </div>`;
}
function speakRateRow(text){
  return `<div class="speak-rate-row">
    <button class="btn-audio-big" onclick="speak('${escJs(text)}', ${speakState.rate})">🔊 Nghe</button>
    <button class="rate-btn ${speakState.rate===1?'active':''}" onclick="setSpeakRate(1)">1x</button>
    <button class="rate-btn ${speakState.rate===0.75?'active':''}" onclick="setSpeakRate(0.75)">0.75x</button>
  </div>`;
}

function renderSpeakListenRepeat(item){
  return `
  <div class="speak-sentence kr">${esc(item)}</div>
  ${speakRateRow(item)}
  ${speakMicRow([item])}
  <button class="btn-done" onclick="advanceSpeak()">Tôi đã nói xong →</button>
  ${speakNavRow()}`;
}
function renderSpeakKeyword(item){
  return `
  <div class="speak-keywords">${item.keywords.map(k=>`<span class="kw-chip kr">${esc(k)}</span>`).join('')}</div>
  <p class="speak-instruction">Từ các từ gợi ý, hãy nói thành một câu hoàn chỉnh.</p>
  ${speakMicRow([item.sample])}
  <div class="speak-actions">
    <button class="btn" onclick="toggleSpeakHint()">💡 Gợi ý</button>
    <button class="btn" onclick="toggleSpeakReveal()">👀 Xem câu mẫu</button>
  </div>
  ${speakState.hintShown?`<div class="speak-hint kr">${esc(item.hint.join(' / '))}</div>`:''}
  ${speakState.revealed?`<div class="reveal-box show"><b>Câu mẫu:</b> <span class="kr">${esc(item.sample)}</span> <button class="audio-btn" onclick="speak('${escJs(item.sample)}',${speakState.rate})">🔊</button></div>`:''}
  <button class="btn-done" onclick="advanceSpeak()">Câu tiếp theo →</button>
  ${speakNavRow()}`;
}
function renderSpeakQuick(item){
  return `
  <div class="speak-reflex-toggle">
    <label><input type="radio" name="reflexmode" ${!speakState.reflex?'checked':''} onclick="setReflex(false)"> Luyện bình thường</label>
    <label><input type="radio" name="reflexmode" ${speakState.reflex?'checked':''} onclick="setReflex(true)"> Luyện phản xạ</label>
  </div>
  <div class="speak-question kr">${esc(item.question)}</div>
  <p class="speak-instruction">🎙️ Hãy trả lời bằng tiếng Hàn.</p>
  ${speakState.reflex?`<div class="speak-timer" id="speakTimer">⏱ ${speakState.timeLeft}s</div>`:''}
  ${speakMicRow(item.samples)}
  <div class="speak-actions">
    <button class="btn" onclick="toggleSpeakHint()">💡 Gợi ý</button>
    <button class="btn" onclick="toggleSpeakReveal()">👀 Xem câu trả lời mẫu</button>
  </div>
  ${speakState.hintShown?`<div class="speak-hint kr">${esc(item.hints.join(' / '))}</div>`:''}
  ${speakState.revealed?`<div class="reveal-box show">${item.samples.map(s=>`<div class="kr">${esc(s)} <button class="audio-btn" onclick="speak('${escJs(s)}',${speakState.rate})">🔊</button></div>`).join('')}</div>`:''}
  <button class="btn-done" onclick="advanceSpeak()">Câu tiếp theo →</button>
  ${speakNavRow()}`;
}
function renderSpeakTransform(item){
  return `
  <p class="speak-instruction">${esc(item.instruction)}</p>
  <div class="speak-sentence kr">${esc(item.original)}</div>
  ${speakMicRow([item.sample])}
  <div class="speak-actions">
    <button class="btn" onclick="toggleSpeakReveal()">👀 Xem đáp án</button>
  </div>
  ${speakState.revealed?`<div class="reveal-box show">→ <span class="kr">${esc(item.sample)}</span> <button class="audio-btn" onclick="speak('${escJs(item.sample)}',${speakState.rate})">🔊</button></div>`:''}
  <button class="btn-done" onclick="advanceSpeak()">Câu tiếp theo →</button>
  ${speakNavRow()}`;
}
function renderSpeakChallenge(item){
  return `
  <div class="speak-challenge-topic">🎯 오늘의 Speaking Challenge</div>
  <p class="speak-instruction">${esc(item.topic)}</p>
  <div class="speak-challenge-points"><b>Gợi ý:</b><ul>${item.points.map(p=>`<li>${esc(p)}</li>`).join('')}</ul></div>
  <div class="speak-challenge-tags"><b>Ngữ pháp nên dùng:</b> ${item.grammar.map(g=>`<span class="tag-chip kr">${esc(g)}</span>`).join(' ')}</div>
  <div class="speak-challenge-tags"><b>Từ vựng gợi ý:</b> ${item.vocab.map(v=>`<span class="tag-chip kr">${esc(v)}</span>`).join(' ')}</div>
  ${speakChallengeMicRow(item.grammar, item.vocab)}
  <div class="speak-actions">
    <button class="btn" onclick="toggleSpeakReveal()">📖 Xem bài mẫu</button>
  </div>
  ${speakState.revealed?`<div class="reveal-box show kr">${esc(item.sample)} <button class="audio-btn" onclick="speak('${escJs(item.sample)}',${speakState.rate})">🔊</button></div>`:''}
  <button class="btn-done" onclick="advanceSpeak()">🎉 Hoàn thành</button>`;
}
function renderSpeakingSummary(l, data){
  const c = speakState.counts;
  const total = c.listenRepeat+c.keywordSentence+c.quickResponse+c.sentenceTransformation+c.speakingChallenge;
  return `<div class="card speak-summary">
    <div class="speak-summary-emoji">🎉</div>
    <h2>오늘의 말하기 연습 완료!</h2>
    <p>Hôm nay bạn đã hoàn thành bài luyện nói.</p>
    <div class="speak-summary-list">
      <div>✓ ${c.listenRepeat} câu đọc theo</div>
      <div>✓ ${c.keywordSentence} câu tạo câu</div>
      <div>✓ ${c.quickResponse} câu phản xạ</div>
      <div>✓ ${c.sentenceTransformation} câu biến đổi</div>
      <div>✓ ${c.speakingChallenge} Speaking Challenge</div>
    </div>
    <div class="speak-summary-total">총 ${total}문장 · ${total} câu tiếng Hàn đã được luyện.</div>
    <button class="btn solid" onclick="restartSpeak()">Làm lại từ đầu</button>
  </div>`;
}

function setSpeakRate(r){ speakState.rate=r; render(); }
function toggleSpeakHint(){ speakState.hintShown=!speakState.hintShown; render(); }
function toggleSpeakReveal(){ speakState.revealed=!speakState.revealed; render(); }
function setReflex(v){ speakState.reflex=v; speakState.timeLeft=6; render(); }
function advanceSpeak(){
  const partKey = SPEAK_PART_KEYS[speakState.part-1];
  speakState.counts[partKey] = (speakState.counts[partKey]||0)+1;
  moveNextSpeak();
}
function skipSpeak(){ moveNextSpeak(); }
function moveNextSpeak(){
  const l = LESSONS.find(x=>x.id===speakState.lessonId);
  const items = speakItemsFor(l, speakState.part);
  speakState.hintShown=false; speakState.revealed=false; speakState.sttTranscript=null;
  if(speakState.idx < items.length-1){
    speakState.idx++;
  } else if(speakState.part<5){
    speakState.part++; speakState.idx=0;
  } else {
    speakState.finished = true;
    markDone(speakState.lessonId,'speaking','done');
  }
  render();
}
function prevSpeak(){
  speakState.hintShown=false; speakState.revealed=false; speakState.sttTranscript=null;
  if(speakState.idx>0){ speakState.idx--; }
  else if(speakState.part>1){
    speakState.part--;
    const l = LESSONS.find(x=>x.id===speakState.lessonId);
    const items = speakItemsFor(l, speakState.part);
    speakState.idx = items.length-1;
  }
  render();
}
function restartSpeak(){
  speakState = {lessonId:null};
  render();
}
window.setSpeakRate=setSpeakRate; window.toggleSpeakHint=toggleSpeakHint; window.toggleSpeakReveal=toggleSpeakReveal;
window.setReflex=setReflex; window.advanceSpeak=advanceSpeak; window.skipSpeak=skipSpeak;
window.prevSpeak=prevSpeak; window.restartSpeak=restartSpeak;

function toggleMicRecord(){
  if(!window.isSecureContext){
    alert('Trình duyệt chặn quyền micro vì trang này không chạy qua HTTPS (hoặc đang mở trực tiếp từ file). Khi bạn đưa web lên GitHub Pages (địa chỉ https://...) thì tính năng ghi âm sẽ hoạt động bình thường.');
    return;
  }
  if(!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder){
    alert('Trình duyệt này không hỗ trợ ghi âm. Bạn vẫn có thể luyện nói bình thường, chỉ là không ghi lại được. Hãy thử Chrome hoặc Edge bản mới nhất.');
    return;
  }
  if(!micState.recording){
    navigator.mediaDevices.getUserMedia({audio:true}).then(function(stream){
      micState.stream = stream;
      micState.chunks = [];
      let mr;
      try{ mr = new MediaRecorder(stream); }
      catch(e){ alert('Không thể khởi động bộ ghi âm trên trình duyệt này.'); stream.getTracks().forEach(function(t){t.stop();}); return; }
      micState.mediaRecorder = mr;
      mr.ondataavailable = function(e){ if(e.data && e.data.size>0) micState.chunks.push(e.data); };
      mr.onstop = function(){
        const blob = new Blob(micState.chunks, {type:'audio/webm'});
        const url = URL.createObjectURL(blob);
        const audioEl = document.getElementById('speakMicPlayback');
        if(audioEl){ audioEl.src = url; audioEl.style.display='inline-block'; }
        stream.getTracks().forEach(function(t){ t.stop(); });
      };
      mr.start();
      micState.recording = true;
      const btn = document.getElementById('speakMicBtn');
      if(btn) btn.textContent = '⏹ Dừng';
    }).catch(function(err){
      let msg = 'Không thể truy cập micro.';
      if(err && err.name==='NotAllowedError') msg = 'Bạn chưa cấp quyền micro cho trang web này. Hãy bấm vào biểu tượng khoá/camera trên thanh địa chỉ trình duyệt để cấp quyền, rồi thử lại.';
      else if(err && err.name==='NotFoundError') msg = 'Không tìm thấy micro trên thiết bị này.';
      alert(msg);
    });
  } else {
    if(micState.mediaRecorder) micState.mediaRecorder.stop();
    micState.recording = false;
    const btn = document.getElementById('speakMicBtn');
    if(btn) btn.textContent = '🎙️ Ghi âm (nghe lại)';
  }
}
window.toggleMicRecord = toggleMicRecord;

postRender.speaking = function(l){
  if(speakState.timerHandle){ clearInterval(speakState.timerHandle); speakState.timerHandle=null; }
  if(speakState.finished) return;
  const partKey = SPEAK_PART_KEYS[speakState.part-1];
  if(partKey==='quickResponse' && speakState.reflex){
    speakState.timeLeft = 6;
    const el = document.getElementById('speakTimer');
    if(el) el.textContent = '⏱ '+speakState.timeLeft+'s';
    speakState.timerHandle = setInterval(function(){
      speakState.timeLeft--;
      const e2 = document.getElementById('speakTimer');
      if(e2) e2.textContent = speakState.timeLeft>0 ? ('⏱ '+speakState.timeLeft+'s') : '⏱ Hết giờ (không sao, cứ trả lời khi bạn sẵn sàng)';
      if(speakState.timeLeft<=0){ clearInterval(speakState.timerHandle); speakState.timerHandle=null; }
    }, 1000);
  }
};

/* render() giờ được gọi từ startApp() (auth.js) sau khi đăng nhập và tải xong tiến độ từ Firestore */
