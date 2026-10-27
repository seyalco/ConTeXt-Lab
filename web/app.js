'use strict';
const $ = id => document.getElementById(id);
let workspace, selectedBook, selectedTemplate, selectedSkill, changeCount = 0, savedCount = 0, busy = false;
const uid = () => crypto.randomUUID();
function message(text) { const node = $('toast'); node.textContent = text; node.hidden = false; clearTimeout(message.timer); message.timer = setTimeout(() => node.hidden = true, 6000); }
async function api(path, options = {}) { const response = await fetch(path, options); if (!response.ok) throw new Error((await response.text()) || `Request failed (${response.status})`); return response.json(); }
function dirty() { changeCount++; updateStatus(); }
function updateStatus() { $('save-status').textContent = busy ? 'Saving…' : changeCount === savedCount ? 'All changes saved' : 'Unsaved changes'; }
function currentBook() { return workspace.books.find(x => x.id === selectedBook); }
function currentTemplate() { return workspace.templates.find(x => x.id === selectedTemplate); }
function currentSkill() { return workspace.skills.find(x => x.id === selectedSkill); }
function listItem(parent, title, subtitle, active, icon, onClick) {
  const button = document.createElement('button'); button.className = `item${active ? ' active' : ''}`;
  const iconNode = document.createElement('span'); iconNode.className = 'item-icon'; iconNode.textContent = icon;
  const wrap = document.createElement('span'); wrap.className = 'item-text';
  const name = document.createElement('strong'); name.textContent = title || 'Untitled';
  const sub = document.createElement('small'); sub.textContent = subtitle;
  wrap.append(name, sub); button.append(iconNode, wrap); button.addEventListener('click', onClick); parent.append(button);
}
function renderLists() {
  $('book-list').replaceChildren(); $('template-list').replaceChildren(); $('skill-list').replaceChildren();
  $('book-count').textContent = workspace.books.length;
  for (const book of workspace.books) listItem($('book-list'), book.title, workspace.templates.find(t => t.id === book.template_id)?.name || 'Template', book.id === selectedBook, '▤', () => { selectedBook = book.id; render(); clearPreview(); });
  for (const template of workspace.templates) listItem($('template-list'), template.name, 'Design & setup', template.id === selectedTemplate, '◇', () => { selectedTemplate = template.id; render(); });
  for (const skill of workspace.skills) listItem($('skill-list'), skill.name, skill.scope || 'General', skill.id === selectedSkill, '✳', () => { selectedSkill = skill.id; render(); });
}
function render() {
  renderLists(); const b = currentBook(), t = currentTemplate(), s = currentSkill();
  $('book-title').value = b?.title || ''; $('book-body').value = b?.body || '';
  const select = $('book-template'); select.replaceChildren();
  for (const template of workspace.templates) { const option = document.createElement('option'); option.value = template.id; option.textContent = template.name || 'Untitled'; select.append(option); }
  if (b) select.value = b.template_id;
  $('template-name').value = t?.name || ''; $('template-setup').value = t?.setup || '';
  $('skill-name').value = s?.name || ''; $('skill-scope').value = s?.scope || ''; $('skill-instructions').value = s?.instructions || '';
  countWords();
}
function countWords() { const words = (currentBook()?.body || '').trim().split(/\s+/u).filter(Boolean).length; $('word-count').textContent = `${words} words`; }
function clearPreview() { $('pdf').hidden = true; $('pdf').removeAttribute('src'); $('preview-empty').hidden = false; $('build-message').textContent = 'Your PDF will appear here after a successful build.'; $('build-message').classList.remove('error'); $('build-log').textContent = ''; $('build-details').open = false; }
function attach(id, getter, property, refresh = false) { $(id).addEventListener('input', e => { const item = getter(); if (!item) return; item[property] = e.target.value; dirty(); if (refresh) renderLists(); if (id === 'book-body') countWords(); }); }
async function save() {
  if (busy) throw new Error('A save is already in progress.');
  if (changeCount === savedCount) return;
  busy = true; updateStatus(); const stamp = changeCount; const snapshot = structuredClone(workspace);
  try {
    const result = await api('/api/workspace', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(snapshot) });
    workspace.revision = result.revision; savedCount = stamp;
  } finally { busy = false; updateStatus(); }
}
async function build() {
  if (!currentBook()) return;
  $('build').disabled = true;
  try {
    await save();
    if (changeCount !== savedCount) throw new Error('Changes were made while saving. Please build again.');
    const id = selectedBook; const buildStamp = changeCount;
    $('build-message').textContent = 'Building your PDF…'; $('build-message').classList.remove('error');
    const result = await api('/api/build', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ book_id: id, revision: workspace.revision }) });
    if (id !== selectedBook) { message('Build finished for another book. Select it and build again to preview.'); return; }
    $('build-log').textContent = result.log || 'No build output.';
    $('build-message').textContent = result.success ? (buildStamp === changeCount ? 'Your PDF is ready.' : 'PDF built from an earlier version. Save and build again for your latest changes.') : 'The build did not finish. Open the build log for details.';
    $('build-message').classList.toggle('error', !result.success);
    $('build-details').open = !result.success;
    if (result.success) { $('pdf').src = result.pdf_url; $('pdf').hidden = false; $('preview-empty').hidden = true; }
  } catch (e) { $('build-message').textContent = e.message; $('build-message').classList.add('error'); }
  finally { $('build').disabled = false; }
}
function setup() {
  document.querySelectorAll('[data-section]').forEach(button => button.addEventListener('click', () => {
    document.querySelectorAll('[data-section]').forEach(b => b.classList.toggle('active', b === button));
    document.querySelectorAll('.section').forEach(section => section.hidden = section.id !== button.dataset.section);
  }));
  attach('book-title', currentBook, 'title', true); attach('book-body', currentBook, 'body');
  attach('template-name', currentTemplate, 'name', true); attach('template-setup', currentTemplate, 'setup');
  attach('skill-name', currentSkill, 'name', true); attach('skill-scope', currentSkill, 'scope', true); attach('skill-instructions', currentSkill, 'instructions');
  $('book-template').addEventListener('change', e => { if (currentBook()) { currentBook().template_id = e.target.value; dirty(); renderLists(); } });
  $('new-book').addEventListener('click', () => { const book = { id: uid(), title: 'Untitled book', body: '', template_id: workspace.templates[0].id }; workspace.books.push(book); selectedBook = book.id; dirty(); render(); clearPreview(); $('book-title').focus(); });
  $('new-template').addEventListener('click', () => { const template = { id: uid(), name: 'Untitled template', setup: '% Add your ConTeXt setup here.\n\\setuppapersize[A5]\n' }; workspace.templates.push(template); selectedTemplate = template.id; dirty(); render(); $('template-name').focus(); });
  $('new-skill').addEventListener('click', () => { const skill = { id: uid(), name: 'Untitled skill', scope: 'General', instructions: '' }; workspace.skills.push(skill); selectedSkill = skill.id; dirty(); render(); $('skill-name').focus(); });
  $('save').addEventListener('click', () => save().catch(e => message(e.message)));
  $('build').addEventListener('click', build);
  document.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); save().catch(err => message(err.message)); } });
  window.addEventListener('beforeunload', e => { if (changeCount !== savedCount) { e.preventDefault(); e.returnValue = ''; } });
}
(async () => {
  try { workspace = await api('/api/workspace'); if (!workspace.books.length || !workspace.templates.length || !workspace.skills.length) throw new Error('The workspace is missing required starter items.'); selectedBook = workspace.books[0].id; selectedTemplate = workspace.templates[0].id; selectedSkill = workspace.skills[0].id; setup(); render(); updateStatus(); }
  catch (e) { $('save-status').textContent = 'Workspace unavailable'; $('save').disabled = true; $('build').disabled = true; message(e.message); }
})();
