(() => {
  const $ = (sel, root=document) => root.querySelector(sel);
  const $$ = (sel, root=document) => Array.from(root.querySelectorAll(sel));
  const API_DEFAULT = 'http://localhost:3001/api';

  const api = {
    get base(){
      return localStorage.getItem('fcis_api_base') || API_DEFAULT;
    },
    set base(v){
      localStorage.setItem('fcis_api_base', v);
    },
    async get(path, params){
      const url = new URL(api.base + path);
      if (params) Object.entries(params).forEach(([k,v]) => v!=null && url.searchParams.set(k, v));
      const res = await fetch(url);
      if(!res.ok) throw new Error(await res.text());
      return res.json();
    },
    async post(path, body){
      const res = await fetch(api.base + path, {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body)});
      if(!res.ok) throw new Error(await res.text());
      return res.json();
    },
    async put(path, body){
      const res = await fetch(api.base + path, {method:'PUT', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body)});
      if(!res.ok) throw new Error(await res.text());
      return res.json();
    }
  };

  // ---------- Utilities ----------
  const fmtDate = (s) => s ? new Date(s + (s.length===10?'T00:00:00':'')).toLocaleDateString() : '—';
  const isOverdue = (s) => {
    if(!s) return false;
    const d = new Date(s);
    const today = new Date(); today.setHours(0,0,0,0);
    return d < today;
  };
  const toast = (msg) => {
    const el = $('#toast') || Object.assign(document.createElement('div'),{id:'toast',className:'toast'});
    if(!el.parentNode) document.body.appendChild(el);
    el.textContent = msg; el.classList.add('show');
    setTimeout(()=> el.classList.remove('show'), 1600);
  };

  // ---------- Local progress (fallback) ----------
  const progressKey = (studentId, assessmentId) => `progress:${studentId}:${assessmentId}`;
  const saveProgressLocal = (studentId, assessmentId, payload) => {
    localStorage.setItem(progressKey(studentId, assessmentId), JSON.stringify(payload));
  };
  const loadProgressLocal = (studentId, assessmentId) => {
    try { return JSON.parse(localStorage.getItem(progressKey(studentId, assessmentId)) || 'null'); } catch { return null; }
  };

  // ---------- Student Page ----------
  async function initStudent(){
    const yearSel = $('#yearSelect');
    const semSel = $('#semesterSelect');
    const subjSel = $('#subjectSelect');
    const refreshBtn = $('#refreshBtn');
    const tabs = $$('.tab');
    const list = $('#itemsList');
    const empty = $('#emptyState');
    const summary = $('#summaryBar');
    const studentIdInput = $('#studentIdInput');

    // Restore studentId
    const savedStudentId = localStorage.getItem('fcis_student_id') || '';
    studentIdInput.value = savedStudentId;
    studentIdInput.addEventListener('change', () => {
      localStorage.setItem('fcis_student_id', studentIdInput.value.trim());
    });

    // Active type
    let activeType = 'assignment';
    tabs.forEach(t => t.addEventListener('click', () => {
      tabs.forEach(x => x.classList.remove('active')); t.classList.add('active');
      activeType = t.dataset.type; loadItems();
    }));

    // Populate offerings -> subjects
    async function loadSubjects(){
      const year = yearSel.value, semester = semSel.value;
      let rows = [];
      try {
        rows = await api.get('/catalog', {year, semester});
      } catch (e) {
        console.warn('Catalog load failed, showing empty.', e);
        rows = [];
      }
      subjSel.innerHTML = '';
      for(const r of rows){
        const opt = document.createElement('option');
        opt.value = r.offering_id; opt.textContent = `${r.subject_code} — ${r.subject_name}`;
        opt.dataset.code = r.subject_code; subjSel.appendChild(opt);
      }
      if(!rows.length){
        const opt = document.createElement('option');
        opt.textContent = '— No offerings found —'; opt.disabled = true; opt.selected = true; opt.value='';
        subjSel.appendChild(opt);
      }
    }

    async function loadItems(){
      const offeringId = subjSel.value; if(!offeringId){ list.innerHTML=''; empty.classList.remove('hidden'); summary.textContent=''; return; }
      let items = [];
      try{
        items = await api.get('/assessments', {offeringId, type: activeType});
      }catch(e){ console.warn('Assessments load failed', e); items = []; }

      // Render
      list.innerHTML = '';
      if(!items.length){ empty.classList.remove('hidden'); summary.textContent=''; return; }
      empty.classList.add('hidden');

      let doneCount=0, overdueCount=0, graded=0, gradeSum=0;
      const studentId = (studentIdInput.value || '').trim() || 'demo-student';

      items.forEach(a => {
        const prog = loadProgressLocal(studentId, a.id) || {status:'todo', grade:null};
        if (prog.status==='done') doneCount++;
        if (isOverdue(a.due_date)) overdueCount++;
        if (prog.grade!=null && !Number.isNaN(+prog.grade)) { graded++; gradeSum += +prog.grade; }

        const card = document.createElement('div'); card.className='card';
        const left = document.createElement('div');
        left.innerHTML = `
          <h3>${a.title}</h3>
          <div class="meta">ID ${a.id} · ${a.type} · Due: <span>${fmtDate(a.due_date)}</span>
            ${isOverdue(a.due_date) ? '<span class="badge overdue">Overdue</span>' : ''}
            · Weight: <strong>${(a.weight ?? 0)}</strong>
          </div>`;
        const right = document.createElement('div'); right.className='actions';

        const statusSel = document.createElement('select');
        statusSel.innerHTML = '<option value="todo">To do</option><option value="done">Done</option>';
        statusSel.value = prog.status || 'todo';
        statusSel.setAttribute('aria-label', 'Status');

        const gradeInp = document.createElement('input');
        gradeInp.type='number'; gradeInp.min='0'; gradeInp.max='100'; gradeInp.placeholder='Grade';
        if (prog.grade!=null) gradeInp.value = prog.grade;

        const saveBtn = document.createElement('button'); saveBtn.className='btn'; saveBtn.textContent='Save';
        saveBtn.addEventListener('click', async () => {
          const payload = { status: statusSel.value, grade: gradeInp.value===''? null : Number(gradeInp.value) };
          try{
            await api.put(`/submissions/${a.id}`, { studentId, ...payload });
            saveProgressLocal(studentId, a.id, payload);
            toast('Saved');
            loadItems();
          }catch(err){
            console.error(err); toast('Save failed');
          }
        });

        right.append(statusSel, gradeInp, saveBtn);
        card.append(left, right);
        list.appendChild(card);
      });

      const avg = graded ? (gradeSum/graded).toFixed(1) : '—';
      summary.textContent = `${items.length} item(s) · ${doneCount} done · ${overdueCount} overdue · Avg grade: ${avg}`;
    }

    yearSel.addEventListener('change', loadSubjects);
    semSel.addEventListener('change', loadSubjects);
    $('#refreshBtn').addEventListener('click', loadItems);
    $('#subjectSelect').addEventListener('change', loadItems);

    await loadSubjects();
    await loadItems();
  }

  // ---------- Admin Page ----------
  async function initAdmin(){
    const apiBaseInput = $('#apiBaseInput');
    apiBaseInput.value = api.base;
    apiBaseInput.addEventListener('change', () => { api.base = apiBaseInput.value.trim() || API_DEFAULT; toast('API base saved'); loadCatalogIntoUI(); });

    const subjectsList = $('#subjectsList');
    const offeringsTableBody = $('#offeringsTable tbody');
    const offeringSelect = $('#offeringSelect');

    // Forms
    $('#formSubject').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.currentTarget);
      const payload = { code: fd.get('code').trim(), name: fd.get('name').trim(), credits: Number(fd.get('credits')) };
      try{ await api.post('/subjects', payload); toast('Subject added'); e.currentTarget.reset(); await loadCatalogIntoUI(); }
      catch(err){ console.error(err); toast('Add subject failed'); }
    });

    $('#formOffering').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.currentTarget);
      const payload = {
        subjectCode: fd.get('subjectCode').trim(),
        year: Number(fd.get('year')),
        semester: Number(fd.get('semester')),
        trackCode: (fd.get('trackCode')||'').trim() || undefined
      };
      try{ await api.post('/offerings', payload); toast('Offering added'); e.currentTarget.reset(); await loadCatalogIntoUI(); }
      catch(err){ console.error(err); toast('Add offering failed'); }
    });

    $('#formAssessment').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.currentTarget);
      const payload = {
        offeringId: Number(fd.get('offeringId')),
        type: fd.get('type'),
        title: fd.get('title').trim(),
        due_date: fd.get('due_date') || null,
        weight: Number(fd.get('weight')||0)
      };
      try{ await api.post('/assessments', payload); toast('Assessment added'); e.currentTarget.reset(); await loadAssessmentsForSelected(); }
      catch(err){ console.error(err); toast('Add assessment failed'); }
    });

    async function loadCatalogIntoUI(){
      let rows = [];
      try{ rows = await api.get('/catalog'); } catch(e){ console.warn('catalog load failed', e); rows = []; }

      // Build Subjects datalist (unique by code)
      const byCode = new Map();
      rows.forEach(r => { if (!byCode.has(r.subject_code)) byCode.set(r.subject_code, r.subject_name); });
      subjectsList.innerHTML = '';
      for(const [code,name] of byCode){
        const opt = document.createElement('option'); opt.value = code; opt.label = `${code} — ${name}`; subjectsList.appendChild(opt);
      }

      // Offerings table & offering select
      offeringsTableBody.innerHTML = '';
      offeringSelect.innerHTML = '';
      rows.sort((a,b)=> a.year - b.year || a.semester - b.semester || a.subject_code.localeCompare(b.subject_code));
      for(const r of rows){
        const tr = document.createElement('tr');
        tr.innerHTML = `<td>${r.offering_id}</td><td>${r.year}</td><td>${r.semester}</td><td>${r.subject_code} — ${r.subject_name}</td><td>${r.credits}</td><td>${r.track_code || ''}</td>`;
        offeringsTableBody.appendChild(tr);

        const opt = document.createElement('option');
        opt.value = r.offering_id; opt.textContent = `#${r.offering_id} · Y${r.year}S${r.semester} · ${r.subject_code}`;
        offeringSelect.appendChild(opt);
      }
      await loadAssessmentsForSelected();
    }

    async function loadAssessmentsForSelected(){
      const offId = $('#offeringSelect').value;
      const tbody = $('#assessmentsTable tbody');
      if(!offId){ tbody.innerHTML=''; return; }
      let rows=[]; try{ rows = await api.get('/assessments', {offeringId: offId}); } catch(e){ rows=[]; }
      tbody.innerHTML = '';
      for(const a of rows){
        const tr = document.createElement('tr');
        tr.innerHTML = `<td>${a.id}</td><td>${a.type}</td><td>${a.title}</td><td>${fmtDate(a.due_date)}</td><td>${a.weight ?? 0}</td>`;
        tbody.appendChild(tr);
      }
    }

    $('#offeringSelect').addEventListener('change', loadAssessmentsForSelected);
    await loadCatalogIntoUI();
  }

  // ---------- Router ----------
  const page = document.documentElement.getAttribute('data-page');
  if(page === 'student') initStudent();
  if(page === 'admin') initAdmin();
})();