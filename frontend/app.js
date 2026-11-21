(function () {
  'use strict';
  const E = window.PracticeEngine;
  const STORE = 'nextstep-space-browser-v1';
  const API = window.PracticeAPI;
  let service={connected:false,aiAvailable:false}, busy=false, busyMessage='';

  function questionContext(question){
    return Object.fromEntries(['cvEvidence','roleRelevance'].filter(key=>typeof question[key]==='string' && question[key].trim()).map(key=>[key,question[key]]));
  }
  function payloadFor(answer,question){
    const context=questionContext(question);
    return {role:session.role,focus:session.focus,question:question.text,answer,mode:session.mode || 'demo',...(session.mode==='ai' && Object.keys(context).length?{question_context:context}:{})};
  }
  function requireService(){if(session?.mode==='ai' && (!service.connected || !service.aiAvailable))throw new Error('Refresh the page in a moment to reconnect to the AI interview.');}
  async function perform(task,label='Working…'){
    if(busy)return;
    busy=true;busyMessage=label;render();
    try {await task();} catch(e){error=e.message || 'Something went wrong. Please try again.';toast(error);}
    finally{busy=false;busyMessage='';render();}
  }

  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const icons = {
    arrow:'<path d="M4 12h16m-6-6 6 6-6 6"/>',
    download:'<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>',
    trash:'<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/>',
  };
  const ico = name => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`;
  let storageProblem = false;
  let data = {sessions:[],draft:null,pending:{}};
  try {
    const raw = localStorage.getItem(STORE);
    if(raw){const parsed = JSON.parse(raw);if(!parsed || !Array.isArray(parsed.sessions))throw Error('Invalid storage');data={sessions:parsed.sessions.filter(validSession),draft:validSession(parsed.draft)?parsed.draft:null,pending:parsed.pending && typeof parsed.pending==='object'?parsed.pending:{}};}
  } catch { storageProblem=true; }
  function validSession(s){
    const confidence=v=>Number.isInteger(v) && v>=1 && v<=5;
    return !!s && typeof s.id==='string' && typeof s.startedAt==='string' && Number.isFinite(Date.parse(s.startedAt)) && (!s.savedAt || (typeof s.savedAt==='string' && Number.isFinite(Date.parse(s.savedAt)))) && confidence(s.confidenceBefore) && (s.confidenceAfter===null || confidence(s.confidenceAfter)) && typeof s.reflection==='string' && typeof s.isDemo==='boolean' && Array.isArray(s.questions) && s.questions.length>0 && s.questions.length<=3 && s.questions.every(q=>q && typeof q.text==='string' && typeof q.hint==='string') && Array.isArray(s.answers) && s.answers.length===s.questions.length && s.answers.every(a=>a && typeof a.original==='string' && typeof a.followUp==='string' && typeof a.followUpAnswer==='string' && typeof a.revision==='string' && (a.revisionDraft===undefined || typeof a.revisionDraft==='string')) && Number.isInteger(s.index) && s.index>=0 && s.index<s.questions.length && ['primary','followup','reflection','review'].includes(s.stage);
  }
  let route='home', session=data.draft, selectedQuestion=0, reviewTab='feedback', coachReply='', error='';
  let config={role:'',focus:'teamwork',count:1,confidence:3,advanced:false};
  // Full CV text stays in memory. Generated question evidence may be saved with the questions.
  let cv=null, cvError='';
  function cvUpload(){
    return `<div class="field cv-field">
      <div class="cv-label" id="cvLabel">CV <span>(optional)</span></div>
      <div class="cv-upload">
        <label class="cv-picker">
          <input id="cvFile" type="file" accept=".pdf,application/pdf"
            aria-labelledby="cvLabel cvChoose" aria-describedby="cvHelp${cvError?' cvError':''}" ${cvError?'aria-invalid="true"':''}>
          <span id="cvChoose">${cv?'Change PDF':'Choose PDF'}</span>
        </label>
        ${cv?`<div class="cv-selected" role="status"><b>${esc(cv.filename)}</b><span>${countLabel(cv.pages, 'page')}</span></div>
          <button type="button" class="link cv-remove" data-action="remove-cv">Remove</button>`:''}
        <span class="field-help" id="cvHelp">Use a PDF with selectable text, up to 5 MB and 10 pages.</span>
      </div>
      ${cvError?`<p class="error" id="cvError" role="alert">${esc(cvError)}</p>`:''}
    </div>`;
  }
  async function selectCV(file){
    if(!file || busy)return;
    cv=null;cvError='';error='';
    if(!/\.pdf$/i.test(file.name) || (file.type && !['application/pdf','application/octet-stream'].includes(file.type)))cvError='Choose a PDF file for your CV.';
    else if(file.size>5*1024*1024)cvError='Your CV must be 5 MB or smaller.';
    else if(!file.size)cvError='This PDF is empty. Choose another file.';
    if(cvError){render();document.getElementById('cvFile')?.focus();return;}
    await perform(async()=>{
      try{
        if(!service.connected)throw new Error('The CV service is unavailable. Refresh the page and try again.');
        cv=await API.uploadCV(file);
      }catch(e){cvError=e.message || 'The upload failed. Choose the PDF and try again.';}
    },'Reading your CV…');
    document.getElementById('cvFile')?.focus();
  }
  const roleOf = s => E.roles.find(x=>x.id===s.role) || {name:s.role || 'General role',label:s.role || 'General role'};
  const focusOf = s => E.focuses.find(x=>x.id===s.focus) || E.focuses[0];
  const practiceScope = s => s.mode==='ai'?'Your target role and any CV you added':focusOf(s).label;
  const countLabel = (n, noun) => `${n} ${noun}${n === 1 ? '' : 's'}`;
  const dateOf = v => new Date(v).toLocaleString('en-GB',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'});
  const uid = () => window.crypto?.randomUUID?.() || `session-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  function persist(nextData=data){
    try{
      localStorage.setItem(STORE,JSON.stringify(nextData));
      data=nextData;
      storageProblem=false;
      return true;
    }catch{
      storageProblem=true;
      return false;
    }
  }
  function keepDraft(){if(session && !session.savedAt){data.draft=session;persist();}}
  function toast(msg){const t=document.getElementById('toast');t.textContent=msg;t.classList.add('show');clearTimeout(toast.timer);toast.timer=setTimeout(()=>t.classList.remove('show'),3500);}
  const routeLabels = {
    home:'Interview practice', interview:'Mock interview', reflection:'Reflection',
    review:'Feedback and revisions', history:'Practice history', research:'About'
  };
  const main = document.getElementById('main');
  const navButtons = document.querySelectorAll('.app-nav button');
  function render(focusSelector){
    const navRoute = ['interview','reflection','review'].includes(route) ? 'home' : route;
    navButtons.forEach(button => {
      button.disabled = busy;
      if (button.dataset.route === navRoute) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    });
    main.classList.toggle('home-main', route === 'home');
    main.innerHTML = `
        ${busy?`<div class="busy-overlay" role="status"><div class="busy-card"><span class="spinner" aria-hidden="true"></span>${esc(busyMessage)}</div></div>`:''}
        ${error && !['interview','review'].includes(route)?`<div class="error" role="alert">${esc(error)}</div>`:''}
        ${storageProblem?'<div class="storage-warning" role="alert">Your browser could not save this session. Export it before closing the page.</div>':''}
        ${({home,interview,reflection,review,history,research}[route])()}`;
    if(busy)main.querySelectorAll('button,input,select,textarea').forEach(el=>el.disabled=true);
    document.title=`${routeLabels[route]} · NextStep`;
    if(focusSelector)main.querySelector(focusSelector)?.focus({preventScroll:true});
  }
  function navigate(next){error='';route=next;render();window.scrollTo({top:0});main.focus({preventScroll:true});}
  function home(){
    const available = service.connected && service.aiAvailable;
    return `<div class="setup-heading"><h1>Interview practice</h1></div>
      ${data.draft?`<section class="banner" aria-label="Unfinished session">
        <div><span class="small muted">Draft</span> <strong>${esc(roleOf(data.draft).name)}</strong></div>
        <div class="row"><button class="link" data-action="resume">Resume</button><button class="btn ghost" data-action="discard">Discard draft</button></div>
      </section>`:''}
      <form id="setupForm" class="setup-form" novalidate>
        <div class="field role-field">
          <label for="targetRole">Target role</label>
          <input id="targetRole" name="role" type="text" value="${esc(config.role)}" placeholder="e.g. Data analyst" maxlength="100" required autocomplete="off">
        </div>
        ${cvUpload()}
        <details id="practiceOptions" class="setup-options" ${config.advanced?'open':''}>
          <summary>Practice settings <span>${countLabel(config.count, 'question')}</span></summary>
          <div class="controls-row">
            <div class="field"><label for="questionCount">Number of questions</label><select id="questionCount">${[1,2,3].map(n=>`<option value="${n}" ${config.count===n?'selected':''}>${countLabel(n, 'question')}, with one follow-up each</option>`).join('')}</select></div>
            <div class="field"><label for="confidenceBefore">How confident do you feel?</label><select id="confidenceBefore">${[1,2,3,4,5].map(n=>`<option value="${n}" ${config.confidence===n?'selected':''}>${n} / 5 · ${['Not at all confident','Slightly confident','Somewhat confident','Confident','Very confident'][n-1]}</option>`).join('')}</select></div>
          </div>
        </details>
        <details class="data-note">
          <summary>${service.aiProvider==='openai'?'AI practice sends your target role, CV text and answers to OpenAI.':'How we use your data'}</summary>
          <p>The app reads the text from your PDF on its server. ${service.aiProvider==='qwen'?'Qwen processes your role, CV text and answers in this Space. ':''}The app uses your full CV text only to write questions during practice. This browser saves your drafts, quoted passages and practice history.</p>
        </details>
        <div class="form-actions">
          <button type="submit" class="btn start-button" ${available?'':'disabled aria-describedby="aiStatus"'}>Start AI interview ${ico('arrow')}</button>
          <button type="button" class="${available?'btn ghost':'btn secondary'}" data-action="demo">Try the demo</button>
        </div>
        ${!available?`<p class="service-status" id="aiStatus">${busy?'Connecting…':'AI practice is unavailable. You can still try the demo in your browser.'}</p>`:''}
      </form>`;
  }
  function sessionBanner(){
    if(session.mode==='ai' && service.aiProvider==='openai')return '<p class="demo-note">OpenAI processes the AI requests for this interview.</p>';
    return session.isDemo?'<p class="demo-note">Demo · Includes fictional sample answers</p>':'';
  }
  function questionWhy(question){
    if(session.mode!=='ai')return '';
    const context=questionContext(question);
    if(!Object.keys(context).length)return '';
    return `<details class="question-context"><summary>Why this question?</summary><dl>${context.cvEvidence?`<div><dt>From your CV</dt><dd>${esc(context.cvEvidence)}</dd></div>`:''}${context.roleRelevance?`<div><dt>How it relates to the role</dt><dd>${esc(context.roleRelevance)}</dd></div>`:''}</dl></details>`;
  }
  function interview(){
    if(!session){route='home';return home();}
    const q=session.questions[session.index], a=session.answers[session.index];
    const follow=session.stage==='followup';
    const next=follow?(session.index===session.questions.length-1?'Finish answering':'Next question'):'Submit and see follow-up';
    return `<div class="writing-page">
      <header class="page-heading">
        <div class="question-meta">${esc(roleOf(session).name)} · Question ${session.index+1} of ${session.questions.length}${follow?' · Follow-up':''}</div>
        <button class="link" data-action="nav" data-route="home">Continue later</button>
      </header>
      ${sessionBanner()}
      <h1 class="question" lang="en">${esc(follow?a.followUp:q.text)}</h1>
      ${follow?`<details class="previous"><summary>View the first question and your answer</summary><p lang="en">${esc(q.text)}</p><blockquote class="quote">${esc(a.original)}</blockquote></details>`:questionWhy(q)}
      <div class="writing-form">
        <label class="field-label" for="answer">${follow?'Your follow-up answer':'Your answer'} (in English)</label>
        <textarea id="answer" class="answer-box" lang="en" maxlength="12000" ${error?'aria-invalid="true" aria-describedby="answerError"':''}>${esc(follow?a.followUpAnswer:a.original)}</textarea>
        <div class="answer-meta"><span id="wordCount">${countLabel(E.analyzeAnswer(follow?a.followUpAnswer:a.original).wordCount, 'word')}</span>
          <span id="draftStatus">${storageProblem?'Your browser cannot save this draft. Keep this page open.':'Drafts save automatically'}</span></div>
        ${error?`<p class="error" id="answerError" role="alert">${esc(error)}</p>`:''}
        <div class="form-actions">
          <button class="btn" data-action="submit-answer">${next} ${ico('arrow')}</button>
          ${session.mode!=='ai'?'<button class="btn ghost" data-action="fill-demo">Use a sample answer</button>':''}
        </div>
      </div>
      <details class="auxiliary"><summary>Answer tips</summary>
        ${!follow && q.hint?`<p>${esc(q.hint)}</p>`:''}
        <p>For questions about past experience, try STAR. Describe the situation, your task, the action you took and the result. For technical questions, explain your approach and why you chose it.</p>
      </details>
    </div>`;
  }
  function reflection(){
    return `<div class="writing-page">
      <header class="page-heading"><h1>Reflection</h1></header>${sessionBanner()}
      <div class="auxiliary">${session.questions.map((q,i)=>{
        const a=session.answers[i];
        return `<details class="previous"><summary>Review your answers to question ${i+1}</summary>
          <p lang="en">${esc(q.text)}</p><blockquote class="quote">${esc(a.original)}</blockquote>
          <p lang="en">${esc(a.followUp)}</p><blockquote class="quote">${esc(a.followUpAnswer)}</blockquote></details>`;
      }).join('')}</div>
      <div class="writing-form">
        <label class="field-label" for="reflection">What would you like to improve? (optional)</label>
        <textarea id="reflection" class="answer-box" maxlength="4000">${esc(session.reflection)}</textarea>
        <div class="form-actions"><button class="btn" data-action="show-feedback">See feedback ${ico('arrow')}</button></div>
      </div>
    </div>`;
  }
  function analysisFor(a){
    if(a.analysis)return a.analysis;
    const result=E.analyzeAnswer(a.original+'\n'+a.followUpAnswer);
    if(session?.mode==='ai')result.note='This session has no AI feedback yet. The following tips come from keyword matches in your answer.';
    return result;
  }
  function miniSignals(t){return `<div class="mini-signals">${E.analyzeAnswer(t).signals.map(s=>`<span class="${s.found?'on':''}" title="${esc(s.found?'Match found':'No match')}">${s.key} ${s.found?'✓':'–'}</span>`).join('')}</div>`;}
  function feedbackContent(answer) {
    const analysis = analysisFor(answer);
    const strengths = analysis.strengths.map(item => `
      <div class="feedback-item">
        <b>${esc(item.title)}</b>
        <p>${esc(item.detail)}</p>
        ${item.evidence ? `<blockquote class="evidence">${esc(item.evidence)}</blockquote>` : ''}
      </div>`).join('');
    const improvements = analysis.improvements.map(item => `
      <div class="feedback-item"><b>${esc(item.title)}</b><p>${esc(item.detail)}</p></div>`).join('');
    return `
      <div class="feedback-list">
        <section><h3>Strengths</h3>${strengths || '<p class="hint">There is too little detail in your answer to highlight a strength yet.</p>'}</section>
        <section><h3>Ways to improve</h3>${improvements || '<p class="hint">No more suggestions for this question.</p>'}</section>
      </div>
      <details class="previous">
        <summary>Review your answers and the follow-up</summary>
        <blockquote class="quote">${esc(answer.original)}</blockquote>
        <p lang="en">${esc(answer.followUp)}</p>
        <blockquote class="quote">${esc(answer.followUpAnswer)}</blockquote>
      </details>
      <details class="previous">
        <summary>STAR breakdown and feedback notes</summary>
        <dl>${analysis.signals.map(signal => `
          <div>
            <dt>${esc(signal.key)} · ${esc(signal.title || signal.label)} (${signal.found ? 'found' : 'not found'})</dt>
            <dd>${esc(signal.suggestion)}${signal.evidence ? `<blockquote class="evidence">${esc(signal.evidence)}</blockquote>` : ''}</dd>
          </div>`).join('')}
        </dl>
        <p class="disclaimer">${esc(analysis.note)}</p>
      </details>
      <button class="btn" data-action="review-tab" data-tab="revise">Revise answer ${ico('arrow')}</button>`;
  }

  function revisionContent(answer) {
    return `
      <details class="previous"><summary>View original answer</summary><blockquote class="quote">${esc(answer.original)}</blockquote></details>
      <label class="field-label" for="revision">Your revised answer</label>
      <textarea id="revision" class="answer-box" lang="en" maxlength="12000">${esc(answer.revisionDraft ?? answer.revision)}</textarea>
      <div class="row between">
        <button class="btn ghost" data-action="copy-original">Copy original answer</button>
        <button class="btn" data-action="save-revision">Save and compare</button>
      </div>`;
  }

  function comparisonContent(answer) {
    return `
      <div class="compare-grid">
        <section class="compare-col"><h3>Original answer</h3><p lang="en">${esc(answer.original)}</p></section>
        <section class="compare-col after"><h3>Revised answer</h3>${answer.revision ? `<p lang="en">${esc(answer.revision)}</p>` : '<p class="hint">You have not saved a revision yet.</p>'}</section>
      </div>
      ${answer.revision ? `<details class="previous">
        <summary>Compare the STAR elements</summary>
        <div class="compare-grid">
          <div><h3>Original answer</h3>${miniSignals(answer.original)}</div>
          <div><h3>Revised answer</h3>${miniSignals(answer.revision)}</div>
        </div>
        <p class="hint">These markers show which keywords appear in each version.</p>
      </details>` : ''}
      <button class="btn secondary" data-action="review-tab" data-tab="revise">${answer.revision ? 'Continue editing' : 'Revise answer'}</button>`;
  }

  function review() {
    const question = session.questions[selectedQuestion];
    const answer = session.answers[selectedQuestion];
    const views = [['feedback', 'Feedback'], ['revise', 'Revise'], ['compare', 'Compare']];
    const coaching = [['structure', 'Organize my answer'], ['evidence', 'Add evidence'], ['next', 'What should I change next?']];
    return `
      ${sessionBanner()}
      <div class="page-heading">
        <div><h1>Feedback and revisions</h1><p class="review-context">${esc(roleOf(session).name)}</p></div>
        <button class="btn secondary" data-action="export-current">${ico('download')}Export as Markdown</button>
      </div>
      ${session.questions.length > 1 ? `<div class="feedback-tabs" role="group" aria-label="Choose a question">
        ${session.questions.map((_, i) => `<button data-action="select-question" data-index="${i}" class="${i === selectedQuestion ? 'active' : ''}" aria-pressed="${i === selectedQuestion}">Question ${i + 1}${session.answers[i].revision ? ' · Revised' : ''}</button>`).join('')}
      </div>` : ''}
      <div class="grid">
        <section class="card">
          <h2 class="review-question" lang="en">${esc(question.text)}</h2>
          ${questionWhy(question)}
          <div class="subtabs" role="group" aria-label="Answer views">
            ${views.map(([id, label]) => `<button data-action="review-tab" data-tab="${id}" class="${reviewTab === id ? 'active' : ''}" aria-pressed="${reviewTab === id}">${label}</button>`).join('')}
          </div>
          ${error ? `<div class="error" role="alert">${esc(error)}</div>` : ''}
          ${reviewTab === 'feedback' ? feedbackContent(answer) : reviewTab === 'revise' ? revisionContent(answer) : comparisonContent(answer)}
        </section>
        <aside class="right-stack" aria-label="This session">
          <section class="card">
            <h2>${session.mode === 'ai' ? 'AI coach' : 'Demo coach'}</h2>
            <div class="coach-buttons">${coaching.map(([kind, label]) => `<button data-action="coach" data-kind="${kind}">${label}</button>`).join('')}</div>
            ${coachReply ? `<p class="coach-reply" role="status">${esc(coachReply)}</p>` : ''}
          </section>
          <section class="card">
            <h2>Confidence after practice</h2>
            <p class="hint">Before practice you rated your confidence ${session.confidenceBefore} out of 5.</p>
            <div class="confidence" role="group" aria-label="Rate your confidence after practice">
              ${[1, 2, 3, 4, 5].map(n => `<button class="${session.confidenceAfter === n ? 'selected' : ''}" data-action="confidence-after" data-value="${n}" aria-label="${n} out of 5 after practice" aria-pressed="${session.confidenceAfter === n}">${n}</button>`).join('')}
            </div>
            <div class="scale-labels"><span>Not at all confident</span><span>Very confident</span></div>
            ${session.reflection ? `<details class="previous"><summary>My reflection</summary><p class="reflection-text">${esc(session.reflection)}</p></details>` : ''}
          </section>
          <button class="btn full" data-action="save-session">${session.savedAt ? 'Update saved session' : 'Save this session'}</button>
          ${session.savedAt ? `<p class="small muted" role="status">${data.pending[session.id] ? 'Unconfirmed changes' : 'Saved'} · ${dateOf(session.savedAt)}</p>` : ''}
        </aside>
      </div>`;
  }

  function history() {
    const sessions = data.sessions;
    return `
      <div class="page-heading">
        <h1>Practice history</h1>
        ${sessions.length ? `<button class="btn secondary" data-action="export-all">${ico('download')}Export all as JSON</button>` : ''}
      </div>
      ${sessions.length ? `<div class="history-list">
        ${sessions.map(item => {
          const role = esc(roleOf(item).label);
          const time = dateOf(item.startedAt);
          return `<article class="card history-item">
            <div class="history-info">
              <h2><button class="link history-title" data-action="open-session" data-id="${esc(item.id)}" aria-label="Open ${role}, ${time}">${role} ${ico('arrow')}</button></h2>
              <p>${time} · ${countLabel(item.questions.length, 'question')} · ${item.answers.filter(a => a.revision).length} revised${item.isDemo ? ' · Demo' : ''}${data.pending[item.id] ? ' · Unconfirmed changes' : ''}</p>
            </div>
            <div class="history-actions"><button class="btn ghost" data-action="delete-session" data-id="${esc(item.id)}" aria-label="Delete ${role}, ${time}">${ico('trash')}</button></div>
          </article>`;
        }).join('')}
      </div><p class="small muted">This browser stores your practice history. Clearing site data deletes it.</p>` : `
      <section class="empty"><h2>No saved sessions yet</h2><button class="btn" data-action="nav" data-route="home">Start practicing ${ico('arrow')}</button></section>`}`;
  }

  function research() {
    return `
      <div class="page-heading"><h1>About NextStep</h1></div>
      <section class="card">
        <h2>Interview practice</h2>
        <p>The AI uses your target role and any CV you add to write questions. The app checks that quotes in the feedback match your answers. The demo uses built-in questions and keyword matching.</p>
        <p class="hint">Use the feedback for personal practice. This prototype has not been tested for its effect on learning.</p>
      </section>
      <section class="stack">
        <h2>Research behind NextStep</h2>
        ${(window.PracticeResearch || []).map(paper => `<article class="card research-card">
          <h3><a href="${esc(paper.url)}" target="_blank" rel="noopener noreferrer">${esc(paper.title)}</a></h3>
          <p class="authors">${esc(paper.authors)} · ${esc(paper.year)}</p>
          <details class="previous"><summary>How we used this research and its limits</summary>
            <p>${esc(paper.design)}</p><p>${esc(paper.limitation)}</p>
          </details>
        </article>`).join('')}
      </section>`;
  }

  async function start(demo){
    const role=config.role.trim() || (demo?'Graduate / Internship Role':'');
    if(!role || role.length>100)throw new Error('Enter a target role between 1 and 100 characters long.');
    if(!demo && !service.connected)throw new Error('The AI interview service is unavailable. Refresh the page and try again.');
    if(!demo && !service.aiAvailable)throw new Error('AI interviews are unavailable right now. You can try the demo.');
    if(data.draft && !confirm('Start a new session and replace your unfinished draft?'))return;
    const mode=demo?'demo':'ai', count=demo?1:config.count;
    const questions=demo?E.getQuestions(role,config.focus,count):(await API.questions({role,focus:config.focus,count,mode:'ai',...(cv?{cv_text:cv.text}:{})})).questions;
    if(!Array.isArray(questions) || questions.length!==count || questions.some(q=>!q || typeof q.text!=='string' || !q.text.trim() || typeof q.hint!=='string'))throw new Error('The AI returned an incomplete set of questions. Start the interview again.');
    session={id:uid(),mode,startedAt:new Date().toISOString(),role,focus:config.focus,confidenceBefore:config.confidence,confidenceAfter:null,isDemo:!!demo,questions,index:0,stage:'primary',reflection:'',answers:questions.map(()=>({original:'',followUp:'',followUpAnswer:'',revision:''}))};
    if(demo)session.answers[0].original=E.getDemoAnswer(questions[0]);
    keepDraft();navigate('interview');
  }
  function saveSession(){
    if(!session)return;
    const saved=JSON.parse(JSON.stringify(session));
    saved.stage='review';
    saved.mode=saved.mode || 'demo';
    saved.savedAt=new Date().toISOString();
    const sessions=data.sessions.slice();
    const index=sessions.findIndex(item=>item.id===saved.id);
    if(index>=0)sessions[index]=saved;
    else sessions.unshift(saved);

    const pending={...data.pending};
    delete pending[saved.id];
    const draft=data.draft?.id===saved.id?null:data.draft;
    if(!persist({sessions,pending,draft})){
      throw new Error('Your browser could not save this session. You can still export it.');
    }
    session=JSON.parse(JSON.stringify(saved));
    toast('Session saved in this browser.');
  }
  function preserveChanges(){
    if(session?.savedAt){
      const i=data.sessions.findIndex(x=>x.id===session.id);
      if(i>=0)data.sessions[i]=JSON.parse(JSON.stringify(session));
      data.pending[session.id]=true;persist();
    }else keepDraft();
  }
  function download(name,content,type){const blob=new Blob([content],{type});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);toast('Download started. If the file does not appear, check your browser download settings.');}
  function report(s) {
    const after = s.confidenceAfter == null ? "Not rated" : `${s.confidenceAfter}/5`;
    const sections = [
      "# NextStep interview practice",
      ...(s.isDemo ? ["This demo includes fictional sample answers."] : []),
      [`Date: ${dateOf(s.startedAt)}`, `Target role: ${roleOf(s).name}`, `Focus: ${practiceScope(s)}`,
       `Confidence before practice: ${s.confidenceBefore}/5`, `Confidence after practice: ${after}`].join("\n"),
      s.mode === "ai"
        ? "The AI model provided this feedback for personal practice. It does not assess you for a job."
        : "The demo uses keyword matches to give feedback. The matches do not measure performance or learning.",
      `## Reflection\n${s.reflection || "No reflection added."}`
    ];
    s.questions.forEach((q, i) => {
      const a = s.answers[i], analysis = analysisFor(a);
      const signals = analysis.signals.map(x => `- ${x.key}: ${x.found ? "found" : "not found"}`);
      const tips = analysis.improvements.map(x => `- ${x.title}: ${x.detail}`);
      sections.push(`## Question ${i + 1}\n${q.text}`, `### Original answer\n${a.original}`,
        `### Follow-up\n${a.followUp}\n\n${a.followUpAnswer}`, `### STAR elements\n${signals.join("\n")}`,
        `### Ways to improve\n${tips.length ? tips.join("\n") : "No more suggestions for this question."}`,
        `### Revised answer\n${a.revision || "No revision saved."}`);
    });
    return sections.join("\n\n") + "\n";
  }
  document.addEventListener('click',async event=>{
    const b=event.target.closest('[data-action]');if(!b)return;
    const action=b.dataset.action;if(busy)return;
    if(action==='nav'){event.preventDefault();navigate(b.dataset.route);return;}
    if(action==='remove-cv'){cv=null;cvError='';render();document.getElementById('cvFile').focus();return;}
    if(action==='demo'){await perform(()=>start(true),'Preparing interview questions…');return;}
    if(action==='resume'){session=data.draft;selectedQuestion=0;reviewTab='feedback';coachReply='';navigate(session.stage==='review'?'review':session.stage==='reflection'?'reflection':'interview');return;}
    if(action==='discard'){
      if(confirm('Delete this unfinished draft?')){
        const draftId=data.draft?.id;
        if(persist({...data,draft:null})){
          if(session?.id===draftId)session=null;
          toast('Draft deleted.');
        }else{
          toast('Your browser could not delete the draft. Try again.');
        }
        render();
      }
      return;
    }
    if(action==='open-session'){session=JSON.parse(JSON.stringify(data.sessions.find(s=>s.id===b.dataset.id)));selectedQuestion=0;reviewTab='feedback';coachReply='';navigate('review');return;}
    if(action==='delete-session'){
      if(confirm('Permanently delete this session, including your answers, reflection and revisions?')){
        await perform(()=>{
          const id=b.dataset.id;
          const pending={...data.pending};
          delete pending[id];
          if(!persist({...data,sessions:data.sessions.filter(s=>s.id!==id),pending})){
            throw new Error('Your browser could not delete this session. Try again.');
          }
          if(session?.id===id)session=null;
          toast('Session deleted.');
        },'Deleting session…');
      }
      return;
    }
    if(action==='export-all'){download('nextstep-practice-records.json',JSON.stringify({version:1,exportedAt:new Date().toISOString(),sessions:data.sessions},null,2),'application/json;charset=utf-8');return;}
    if(!session)return;
    const a=session.answers[session.index];
    if(action==='fill-demo'){const value=session.stage==='followup'?E.getDemoFollowUp(a.original,session.questions[session.index]):E.getDemoAnswer(session.questions[session.index]);if((session.stage==='followup'?a.followUpAnswer:a.original).trim() && !confirm('Replace your current answer with a fictional sample?'))return;session.isDemo=true;if(session.stage==='followup')a.followUpAnswer=value;else a.original=value;keepDraft();render();return;}
    if(action==='submit-answer'){
      const value=(session.stage==='followup'?a.followUpAnswer:a.original).trim();
      if(value.length<10){error='Enter at least 10 characters.';render();document.getElementById('answer').focus();return;}
      error='';if(session.stage==='primary'){a.original=value;keepDraft();await perform(async()=>{requireService();a.followUp=session.mode==='ai'?(await API.followUp(payloadFor(value,session.questions[session.index]))).followUp:E.analyzeAnswer(value).followUp;session.stage='followup';keepDraft();navigate('interview');},'Writing your follow-up question…');}
      else{a.followUpAnswer=value;if(session.index<session.questions.length-1){session.index++;session.stage='primary';keepDraft();navigate('interview');}else{session.stage='reflection';keepDraft();navigate('reflection');}}return;
    }
    if(action==='show-feedback'){await perform(async()=>{requireService();for(let i=0;i<session.answers.length;i++){const item=session.answers[i];if(!item.analysis){item.analysis=session.mode==='ai'?await API.feedback(payloadFor(item.original+'\n'+item.followUpAnswer,session.questions[i])):E.analyzeAnswer(item.original+'\n'+item.followUpAnswer);keepDraft();}}session.stage='review';selectedQuestion=0;reviewTab='feedback';coachReply='';keepDraft();navigate('review');},'Reviewing your answers and checking quotes…');return;}
    if(action==='select-question'){selectedQuestion=Number(b.dataset.index);coachReply='';error='';render('.feedback-tabs [aria-pressed="true"]');return;}
    if(action==='review-tab'){reviewTab=b.dataset.tab;error='';render('.subtabs [aria-pressed="true"]');return;}
    if(action==='coach'){await perform(async()=>{requireService();const answer=session.answers[selectedQuestion];const text=answer.original+'\n'+answer.followUpAnswer;coachReply=session.mode==='ai'?(await API.coach({...payloadFor(text,session.questions[selectedQuestion]),kind:b.dataset.kind})).reply:E.getCoachReply(b.dataset.kind,text,session.questions[selectedQuestion].text);},'Preparing coaching tips…');return;}
    if(action==='copy-original'){const item=session.answers[selectedQuestion];if((item.revisionDraft || item.revision) && !confirm('Replace this draft with your original answer? Your saved revision stays available until you save again.'))return;item.revisionDraft=item.original;preserveChanges();render();return;}
    if(action==='save-revision'){const item=session.answers[selectedQuestion];const value=(item.revisionDraft ?? item.revision).trim();if(value.length<10){error='Enter at least 10 characters to save your revision.';render();document.getElementById('revision').focus();return;}item.revision=value;item.revisionDraft=value;error='';preserveChanges();reviewTab='compare';render();toast('Revision saved. You can now compare both answers.');return;}
    if(action==='confidence-after'){session.confidenceAfter=Number(b.dataset.value);preserveChanges();render('.confidence [aria-pressed="true"]');return;}
    if(action==='save-session'){await perform(saveSession,'Saving session…');return;}
    if(action==='export-current'){download(`nextstep-practice-${session.id.slice(0,8)}.md`,report(session),'text/markdown;charset=utf-8');return;}
  });
  document.addEventListener('submit',async event=>{
    if(event.target.id!=='setupForm')return;
    event.preventDefault();
    if(busy)return;
    const input=document.getElementById('targetRole');
    config.role=input.value.trim();
    input.setCustomValidity(config.role?'':'Enter the role you want to apply for.');
    if(!event.target.reportValidity())return;
    error='';
    await perform(()=>start(false),'Preparing interview questions…');
  });
  document.addEventListener('toggle',event=>{
    if(event.target.id==='practiceOptions' && event.target.isConnected)config.advanced=event.target.open;
  },true);
  document.addEventListener('change',async event=>{
    if(busy)return;
    if(event.target.id==='cvFile'){await selectCV(event.target.files[0]);return;}
    if(event.target.id==='questionCount'){
      config.count=Number(event.target.value);
      document.querySelector('#practiceOptions summary span').textContent=countLabel(config.count, 'question');
    }
    if(event.target.id==='confidenceBefore')config.confidence=Number(event.target.value);
  });
  document.addEventListener('input',event=>{
    if(busy)return;const el=event.target;
    if(el.id==='targetRole'){config.role=el.value;el.setCustomValidity('');return;}
    if(!session)return;
    if(el.id==='answer'){const a=session.answers[session.index];if(session.stage==='followup')a.followUpAnswer=el.value;else a.original=el.value;keepDraft();document.getElementById('wordCount').textContent=countLabel(E.analyzeAnswer(el.value).wordCount, 'word');document.getElementById('draftStatus').textContent=storageProblem?'Your browser cannot save this draft. Keep this page open.':'Draft saved';}
    if(el.id==='reflection'){session.reflection=el.value;keepDraft();}
    if(el.id==='revision'){session.answers[selectedQuestion].revisionDraft=el.value;preserveChanges();}
  });
  async function initialise(){
    if(location.protocol==='file:'){render();return;}
    busy=true;busyMessage='Loading practice…';render();
    try{
      const configuration=await API.config();
      service={connected:true,aiAvailable:!!configuration.aiAvailable,aiProvider:configuration.aiProvider};
    }catch{service={connected:false,aiAvailable:false};}
    finally{busy=false;render();}
  }
  initialise();
})();
