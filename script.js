(function(){
  const root = document.getElementById('focus-tracker-root');

  const DEFAULT_HABITS = [
    "Phone in another room during a study/coding block",
    "Completed at least one 25-min focus session",
    "No social media until first session is done"
  ];

  function todayKey(d){
    d = d || new Date();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  function dayLabel(dateStr){
    const d = new Date(dateStr + 'T00:00:00');
    return ['S','M','T','W','T','F','S'][d.getDay()];
  }

  function last14Dates(){
    const arr = [];
    for(let i=13;i>=0;i--){
      const d = new Date();
      d.setDate(d.getDate()-i);
      arr.push(todayKey(d));
    }
    return arr;
  }

  let habits = DEFAULT_HABITS.slice();
  let entries = {}; // dateStr -> [bool,bool,bool]
  let timerSeconds = 25*60;
  let timerMode = 'focus'; // focus | break
  let timerRunning = false;
  let timerInterval = null;
  let timerEndAt = null;

  async function loadData(){
    try{
      const h = localStorage.getItem('habits-list');
      if(h) habits = JSON.parse(h);
    }catch(e){ /* not set yet, use defaults */ }

    const dates = last14Dates();
    for(const d of dates){
      try{
        const r = localStorage.getItem('entry:' + d);
        if(r) entries[d] = JSON.parse(r);
      }catch(e){ /* no entry that day */ }
    }
  }

  async function saveEntry(dateStr, arr){
    entries[dateStr] = arr;
    try{
      localStorage.setItem('entry:' + dateStr, JSON.stringify(arr));
    }catch(e){
      console.error('save failed', e);
    }
  }

  function computeStreak(){
    const dates = last14Dates().slice().reverse();
    let streak = 0;
    for(const d of dates){
      const arr = entries[d];
      const allDone = arr && arr.length === habits.length && arr.every(Boolean);
      if(allDone) streak++;
      else break;
    }
    return streak;
  }

  function render(){
    const dates = last14Dates();
    const today = todayKey();
    const todayEntry = entries[today] || habits.map(()=>false);
    const streak = computeStreak();

    let graphHtml = '<div class="ft-graph">';
    for(const d of dates){
      const arr = entries[d];
      let cls = 'ft-node';
      let style = '';
      if(arr && arr.length){
        const doneCount = arr.filter(Boolean).length;
        const pct = Math.round((doneCount/habits.length)*100);
        if(pct === 100) cls += ' full';
        else if(pct > 0){ cls += ' partial'; style = `style="--pct:${pct}%"`; }
      }
      if(d === today) cls += ' today';
      graphHtml += `<div class="ft-node-wrap">
        <div class="${cls}" ${style} title="${d}"></div>
        <div class="ft-daylabel">${dayLabel(d)}</div>
      </div>`;
    }
    graphHtml += '</div>';

    let habitsHtml = '<div class="ft-habits">';
    habits.forEach((h, i) => {
      const done = !!todayEntry[i];
      habitsHtml += `<button type="button" class="ft-habit ${done ? 'done' : ''}" data-idx="${i}" aria-pressed="${done}">
        <div class="ft-check">${done ? '✓' : ''}</div>
        <div class="ft-habit-text">${h}</div>
      </button>`;
    });
    habitsHtml += '</div>';

    const mm = String(Math.floor(timerSeconds/60)).padStart(2,'0');
    const ss = String(timerSeconds%60).padStart(2,'0');

    root.innerHTML = `
      <div class="ft-prompt"><span>valerian@focus</span>:~$ log --habits --last-14d</div>
      <div class="ft-title">Focus log</div>

      <div class="ft-section-label">Commit history</div>
      ${graphHtml}
      <div class="ft-streak">current streak: ${streak} day${streak===1?'':'s'}${streak===0 ? ' — start one today' : ' 🔥'}</div>

      <div class="ft-section-label">Today's commit</div>
      ${habitsHtml}

      <div class="ft-section-label">Focus timer</div>
      <div class="ft-timer-box">
        <div class="ft-timer-display" id="ft-display">${mm}:${ss}</div>
        <div class="ft-timer-mode" id="ft-mode">${timerMode === 'focus' ? '25-min focus session' : '5-min break'}</div>
        <div class="ft-timer-controls">
          <button class="ft-btn primary" id="ft-start">${timerRunning ? 'Pause' : 'Start'}</button>
          <button class="ft-btn" id="ft-reset">Reset</button>
          <button class="ft-btn" id="ft-switch">${timerMode === 'focus' ? 'Switch to break' : 'Switch to focus'}</button>
        </div>
      </div>

      <div class="ft-note">Phone goes in another room before you hit start. When the timer ends, come back and check off today's session.</div>
    `;

    root.querySelectorAll('.ft-habit').forEach(el => {
      el.addEventListener('click', async () => {
        const idx = parseInt(el.getAttribute('data-idx'));
        const arr = (entries[today] || habits.map(()=>false)).slice();
        arr[idx] = !arr[idx];
        await saveEntry(today, arr);
        render();
      });
    });

    document.getElementById('ft-start').addEventListener('click', toggleTimer);
    document.getElementById('ft-reset').addEventListener('click', resetTimer);
    document.getElementById('ft-switch').addEventListener('click', switchMode);
  }

  function toggleTimer(){
    if(timerRunning){
      clearInterval(timerInterval);
      timerRunning = false;
      timerEndAt = null;
    } else {
      timerRunning = true;
      timerEndAt = Date.now() + timerSeconds * 1000;
      timerInterval = setInterval(() => {
        timerSeconds = Math.max(0, Math.ceil((timerEndAt - Date.now()) / 1000));
        if(timerSeconds === 0){
          clearInterval(timerInterval);
          timerRunning = false;
          timerEndAt = null;
          updateTimerDisplayOnly();
          setTimeout(() => {
            alert(timerMode === 'focus' ? "Session done. Nice work — check off today's session below." : "Break's over. Ready for another session?");
            timerMode = timerMode === 'focus' ? 'break' : 'focus';
            timerSeconds = timerMode === 'focus' ? 25*60 : 5*60;
            render();
          }, 50);
          return;
        }
        updateTimerDisplayOnly();
      }, 1000);
    }
    render();
  }

  function updateTimerDisplayOnly(){
    const disp = document.getElementById('ft-display');
    if(!disp) return;
    const mm = String(Math.floor(timerSeconds/60)).padStart(2,'0');
    const ss = String(timerSeconds%60).padStart(2,'0');
    disp.textContent = `${mm}:${ss}`;
  }

  function resetTimer(){
    clearInterval(timerInterval);
    timerRunning = false;
    timerEndAt = null;
    timerSeconds = timerMode === 'focus' ? 25*60 : 5*60;
    render();
  }

  function switchMode(){
    clearInterval(timerInterval);
    timerRunning = false;
    timerEndAt = null;
    timerMode = timerMode === 'focus' ? 'break' : 'focus';
    timerSeconds = timerMode === 'focus' ? 25*60 : 5*60;
    render();
  }

  loadData().then(render).catch(() => render());
})();