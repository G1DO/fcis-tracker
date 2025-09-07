const sampleData = {
  math101: [
    {id: 1, type: 'assignment', title: 'HW 1', due: '2025-09-15'},
    {id: 2, type: 'quiz', title: 'Quiz 1', due: '2025-09-20'}
  ],
  cs102: [
    {id: 3, type: 'assignment', title: 'Project', due: '2025-09-30'}
  ]
};

// Student page
if (document.querySelector('#itemsList')) {
  const subjSel = document.getElementById('subjectSelect');
  const list = document.getElementById('itemsList');
  const refreshBtn = document.getElementById('refreshBtn');

  function renderStudent() {
    list.innerHTML = '';
    const items = sampleData[subjSel.value] || [];
    items.forEach(a => {
      const div = document.createElement('div');
      div.textContent = `${a.type.toUpperCase()}: ${a.title} (Due: ${a.due})`;
      list.appendChild(div);
    });
  }

  refreshBtn.addEventListener('click', renderStudent);
  renderStudent();
}

// Admin page
if (document.querySelector('#addAssessmentForm')) {
  const form = document.getElementById('addAssessmentForm');
  const adminList = document.getElementById('adminList');

  function renderAdmin() {
    adminList.innerHTML = '';
    Object.entries(sampleData).forEach(([subj, items]) => {
      items.forEach(a => {
        const li = document.createElement('li');
        li.textContent = `${subj}: ${a.type} – ${a.title} (Due: ${a.due})`;
        adminList.appendChild(li);
      });
    });
  }

  form.addEventListener('submit', e => {
    e.preventDefault();
    const fd = new FormData(form);
    sampleData.math101.push({
      id: Date.now(),
      type: fd.get('type'),
      title: fd.get('title'),
      due: fd.get('due')
    });
    form.reset();
    renderAdmin();
  });

  renderAdmin();
}
