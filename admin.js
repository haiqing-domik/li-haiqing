'use strict';
// Права на запись дополнительно проверяются политиками Supabase.
const booksMenu = $('#books'), chaptersMenu = $('#chapters');
const bookForm = $('#book'), chapterForm = $('#chapter');
const fields = bookForm.elements, editor = chapterForm.elements;
let library = [], userId, draftKey, baseline, lastSaved, activeChapter, busy = false;

async function run(action) {
  if (busy) return;
  busy = true;
  $('main').inert = $('#logout').disabled = true;
  $('#message').textContent = '';
  try {
    await action();
  } catch (error) {
    const message = error.message || 'Ошибка соединения. Повторите попытку.';
    $('#message').textContent = message;
    toast(message);
  } finally {
    busy = false;
    $('main').inert = $('#logout').disabled = false;
  }
}
function lastEditorKey() {
  return ['lastEditor',SUPABASE_URL,userId].join(':');
}
function chapterData() {
  return {
    number:editor.number.value, title:editor.title.value, content:editor.content.value,
    translator_notes:editor.translator_notes.value, is_published:editor.is_published.checked
  };
}
function autosave() {
  if (!draftKey) return;
  const value = JSON.stringify(chapterData());
  if (value === lastSaved) return;
  try {
    if (value === baseline) localStorage.removeItem(draftKey);
    else localStorage.setItem(draftKey,value);
    lastSaved = value;
    $('#draft').textContent = value === baseline ? '' : 'Черновик сохранён на устройстве';
  } catch {
    $('#draft').textContent = 'Не удалось сохранить черновик. Скачайте текст в .txt.';
  }
}
setInterval(autosave,5000);
addEventListener('pagehide',autosave);
document.addEventListener('visibilitychange',() => { if (document.hidden) autosave(); });

function fill(form, values) {
  form.reset();
  for (const field of form.elements) {
    if (!field.name) continue;
    if (field.type === 'checkbox') field.checked = values[field.name] === true;
    else field.value = values[field.name] ?? '';
  }
}
function isNote() { return booksMenu.value === 'notes'; }
function scoped(request) {
  return isNote() ? request.is('book_id',null) : request.eq('book_id',booksMenu.value);
}
function rowLabel(c) {
  return (isNote() ? '' : c.number+' · ')+c.title+(c.is_published ? '' : ' (черновик)');
}
async function loadChapter() {
  autosave();
  const id = chaptersMenu.value;
  const row = id ? await query(scoped(table('chapters').select('*').eq('id',id)).single()) : {number:isNote()?0:1};
  activeChapter = row;
  save(lastEditorKey(),booksMenu.value + ':' + id);
  fill(chapterForm,row);
  baseline = lastSaved = JSON.stringify(chapterData());
  draftKey = ['draft',SUPABASE_URL,userId,booksMenu.value,id || 'new'].join(':');
  $('#draft').textContent = '';
  const saved = read(draftKey,null);
  if (saved && saved !== baseline && confirm('Восстановить локальный черновик? Сохранённая на сайте версия останется без изменений до нажатия «Сохранить главу».')) {
    try { fill(chapterForm,JSON.parse(saved)); }
    catch { $('#draft').textContent = 'Повреждён локальный черновик'; return; }
    lastSaved = JSON.stringify(chapterData());
    $('#draft').textContent = 'Черновик восстановлен';
  }
  $('#translator').open = !!editor.translator_notes.value;
  $('#writing').hidden = false;
}
function showDate() {
  $('#finished').hidden = fields.status.value !== 'completed';
}
fields.status.onchange = showDate;
async function loadBook(chapterId = '') {
  autosave();
  draftKey = null;
  $('#writing').hidden = true;
  const book = library.find(b => b.id === booksMenu.value);
  fill(bookForm,{...book,rating:book?.rating || 'PG-13',status:book?.status || 'in_progress',genres:(book?.genres || []).join(', ')});
  showDate();
  bookForm.hidden = isNote();
  $('#numberLabel').hidden = isNote();
  $('#writingTitle').textContent = isNote() ? 'Заметки' : 'Главы';
  $('#chapter .button').textContent = isNote() ? 'Сохранить заметку' : 'Сохранить главу';
  $('#txt').textContent = 'Скачать текст (.txt)';
  if (!book && !isNote()) return;
  const rows = await all(() => scoped(table('chapters').select('id,number,title,is_published')).order('number').order('id'));
  chaptersMenu.replaceChildren(new Option(isNote()?'Новая заметка':'Новая глава',''));
  for (const c of rows)
    chaptersMenu.add(new Option(rowLabel(c),c.id));
  chaptersMenu.value = rows.some(c => c.id === chapterId) ? chapterId : '';
  await loadChapter();
}
async function loadLibrary(id = '',chapterId = '') {
  library = await all(() => table('books').select('*').order('title').order('id'));
  booksMenu.replaceChildren(new Option('Новая книга',''),new Option('Заметки автора','notes'));
  for (const b of library) booksMenu.add(new Option(b.title,b.id));
  booksMenu.value = id === "notes" || library.some(b => b.id === id) ? id : '';
  await loadBook(chapterId);
  $('#workspace').hidden = false;
}
booksMenu.onchange = () => run(() => loadBook());
chaptersMenu.onchange = () => run(async () => {
  try { await loadChapter(); }
  catch (error) { chaptersMenu.value = activeChapter?.id || ''; throw error; }
});
bookForm.onsubmit = event => {
  event.preventDefault();
  run(async () => {
    autosave();
    const data = Object.fromEntries(new FormData(bookForm));
    data.title = data.title.trim();
    data.slug = data.slug.trim();
    if (!data.title || !data.slug) throw Error('Введите название и адрес книги');
    data.cover_url ||= null;
    data.completed_at = data.status === 'completed' ? data.completed_at || null : null;
    data.genres = [...new Set(data.genres.split(',').map(fold).filter(Boolean))];
    const id = booksMenu.value;
    const tableBooks = table('books');
    const request = id ? tableBooks.update(data).eq('id',id) : tableBooks.insert(data);
    const book = await query(request.select('*').single());
    if (id) {
      library = library.map(b => b.id === id ? book : b);
      booksMenu.selectedOptions[0].text = book.title;
      fields.completed_at.value = book.completed_at || '';
    } else await loadLibrary(book.id);
    toast('Книга сохранена');
  });
};
chapterForm.onsubmit = event => {
  event.preventDefault();
  run(async () => {
    autosave();
    const data = chapterData();
    if (!data.content.trim() || !data.title.trim()) throw Error('Введите название и текст главы');
    data.number = Number(data.number);
    data.book_id = isNote() ? null : booksMenu.value;
    if (isNote()) data.number = 0;
    if (!data.translator_notes.trim()) data.translator_notes = null;
    const chapters = table('chapters');
    const request = activeChapter.id ? chapters.update(data).eq('id',activeChapter.id)
      .eq('updated_at',activeChapter.updated_at) : chapters.insert(data);
    const row = await query(request.select('*').maybeSingle());
    if (!row) throw Error('Глава изменилась в другой вкладке. Скачайте текст и сравните версии.');
    activeChapter = row;
    try { localStorage.removeItem(draftKey); } catch {}
    draftKey = null;
    if (!chaptersMenu.value) chaptersMenu.add(new Option('',row.id));
    chaptersMenu.value = row.id;
    save(lastEditorKey(),booksMenu.value + ':' + row.id);
    chaptersMenu.selectedOptions[0].text = rowLabel(row);
    draftKey = ['draft',SUPABASE_URL,userId,booksMenu.value,row.id].join(':');
    baseline = lastSaved = JSON.stringify(chapterData());
    $('#draft').textContent = 'Глава сохранена на сайте';
  });
};

$('#txt').onclick = () => {
  const c = chapterData();
  const notes = c.translator_notes.trim() ? '\n\nПримечания переводчика\n'+c.translator_notes : '';
  download(isNote()?'note.txt':'chapter-'+c.number+'.txt','\uFEFF'+(isNote()?'':'Глава '+c.number+' · ')+c.title+'\n\n'+c.content+notes,'text/plain');
};
$('#backup').onclick = () => run(async () => {
  const state = await query(db.rpc('reader_state'));
  if (!state.author || state.id !== userId) throw Error('Войдите как автор');
  const [books,chapters] = await Promise.all(['books','chapters'].map(name =>
    all(() => table(name).select('*').order('id'))));
  download('library-'+new Date().toISOString().slice(0,10)+'.json',
    JSON.stringify({exported_at:new Date().toISOString(),books,chapters},null,2),'application/json');
});
function betaAssignment() {
  const form = el('form'), label = el('label','Email зарегистрированного читателя');
  const email = el('input');
  email.type = 'email';
  email.required = true;
  email.autocomplete = 'off';
  label.append(email);
  form.append(label,el('button','Назначить бетой'));
  form.onsubmit = event => {
    event.preventDefault();
    const address = email.value.trim();
    if (!confirm('Открыть все главы, включая черновики, для '+address+'?')) return;
    run(async () => {
      await query(db.rpc('assign_beta',{reader_email:address}));
      form.reset();
      toast('Роль беты назначена');
    });
  };
  return form;
}
let countVersion = 0;
async function editBadge() {
  const version = ++countVersion;
  const {count,error} = await table('beta_edits').select('id',{count:'exact',head:true}).eq('status','pending');
  if (version === countVersion) $('#editCount').textContent = error ? '—' : String(count);
}
async function decideEdit(edit,decision) {
  const open = activeChapter?.id === edit.chapter_id && !!draftKey;
  if (open && decision === 'accepted' && JSON.stringify(chapterData()) !== baseline)
    throw Error('Сначала сохраните изменения открытой главы в библиотеке');
  const review = value => query(db.rpc('review_beta_edit',{edit_id:edit.id,decision:value}));
  let result = await review(decision);
  if (result === 'conflict') {
    if (!confirm('Автозамена невозможна. Фрагмент изменён, повторяется или результат недопустим. Отметить правку принятой без изменения главы?')) return;
    result = await review('manual');
  }
  if (result === 'accepted' && open) await loadChapter();
  toast(result === 'manual' ? 'Принято без изменения текста' :
    result === 'accepted' ? 'Текст главы обновлён' : 'Правка отклонена');
  await loadEdits();
}
async function loadEdits() {
  const rows = await all(() => recent(table('beta_edits')
    .select('*,profiles(username),chapters(number,title,books(title))').eq('status','pending')));
  const box = $('#editPanel');
  box.replaceChildren(el('h2','Правки от бет'),button('Обновить',() => run(loadEdits)));
  ++countVersion;
  $('#editCount').textContent = String(rows.length);
  if (!rows.length) box.append(empty('Новых правок нет'));
  for (const row of rows) {
    const item = el('article',null,'message');
    const chapter = row.chapters;
    item.append(el('h3',chapter.books.title+' · '+chapter.number+'. '+chapter.title),
      el('strong',row.profiles.username),el('time',' · '+new Date(row.created_at).toLocaleString('ru-RU')),
      comparison(row));
    if (row.comment) item.append(el('p',row.comment));
    const actions = el('div',null,'tools');
    actions.append(button('Принять',() => run(() => decideEdit(row,'accepted'))),
      button('Отклонить',() => run(() => decideEdit(row,'rejected'))));
    item.append(actions);
    box.append(item);
  }
  adminTab('edits');
}
$('#editsTab').onclick = () => run(async () => {
  autosave();
  await loadEdits();
});
setInterval(() => {
  if (userId && !document.hidden && !busy) editBadge();
},60000);
function adminTab(tab) {
  for (const [name,panel] of [['library','libraryPanel'],['moderation','moderation'],['edits','editPanel']]) {
    $('#'+panel).hidden = name !== tab;
    $('#'+name+'Tab').setAttribute('aria-pressed',String(name === tab));
  }
}
function moderationAction(label,perform,warning) {
  return button(label,() => run(async () => {
    if (warning && !confirm(warning)) return;
    await perform();
    await loadModeration();
  }));
}
async function loadModeration() {
  const [privacy,requests,comments,reviews] = await Promise.all([
    query(table('site_settings').select('value').eq('key','is_private').single()),
    all(() => table('access_requests').select('*,profiles(username)').order('created_at').order('user_id')),
    all(() => recent(table('comments').select('*,profiles(username),chapters(title)'))),
    all(() => recent(table('reviews').select('*,profiles(username)').eq('is_approved',false)))
  ]);
  const box = $('#moderation');
  const label = el('label'), toggle = el('input');
  toggle.type = 'checkbox';
  toggle.checked = privacy.value;
  toggle.onchange = () => run(async () => {
    try {
      await query(table('site_settings').update({value:toggle.checked})
        .eq('key','is_private').select('key').single());
      toast('Режим доступа изменён');
    } catch (error) { toggle.checked = !toggle.checked; throw error; }
  });
  label.append(toggle,' Закрытый профиль (доступ только одобренным читателям)');
  box.replaceChildren(el('h2','Редакторы'),betaAssignment(),el('h2','Доступ к сайту'),label,
    button('Обновить',() => run(loadModeration)),el('h2','Заявки на доступ'));
  if (!requests.length) box.append(empty('Новых заявок нет'));
  for (const row of requests) {
    const block = el('div',null,'row');
    const info = el('span',row.profiles?.username || 'Читатель');
    info.append(el('small',row.user_id));
    block.append(info,moderationAction('Одобрить',() =>
      query(db.rpc('approve_reader',{reader:row.user_id}))));
    box.append(block);
  }
  for (const [kind,title,rows] of [
    ['reviews','Новые отзывы',reviews],['comments','Свежие комментарии',comments]
  ]) {
    box.append(el('h2',title));
    if (!rows.length) box.append(empty('Пока пусто'));
    for (const row of rows) {
      const block = messageBlock(row);
      const controls = el('div',null,'tools');
      const update = data => query(table(kind).update(data).eq('id',row.id).select('id').single());
      if (kind === 'comments') {
        block.prepend(link(row.chapters?.title || 'Глава','index.html'+chapterPath({id:row.chapter_id}),'row'));
        controls.append(moderationAction(row.is_hidden ? 'Показать' : 'Скрыть',
          () => update({is_hidden:!row.is_hidden})));
        if (row.user_id !== userId)
          controls.append(moderationAction('Заблокировать автора комментария',() =>
            query(table('profiles').update({is_banned:true}).eq('id',row.user_id).select('id').single()),
            'Запретить этому читателю публикации и реакции?'));
      } else {
        controls.append(moderationAction('Одобрить на сайт',() => update({is_approved:true})));
      }
      controls.append(moderationAction('Удалить',() =>
        query(table(kind).delete().eq('id',row.id).select('id').single()),'Удалить запись без возможности восстановления?'));
      block.append(controls);
      box.append(block);
    }
  }
  adminTab('moderation');
}
$('#libraryTab').onclick = () => adminTab('library');
$('#moderationTab').onclick = () => run(async () => {
  autosave();
  await loadModeration();
});

async function start(user) {
  if (user) {
    const state = await query(db.rpc('reader_state'));
    if (!state.author || state.id !== user.id) {
      await db.auth.signOut({scope:'local'});
      $('#workspace').hidden = $('#logout').hidden = true;
      $('#login').hidden = false;
      throw Error('Кабинет доступен только автору');
    }
  }
  $('#login').hidden = !!user;
  $('#logout').hidden = !user;
  if (!user) return;
  userId = user.id;
  editBadge();
  await loadLibrary(...read(lastEditorKey(),'').split(':'));
}
$('#login').onsubmit = event => {
  event.preventDefault();
  const form = event.currentTarget;
  run(async () => {
    const {user} = await query(db.auth.signInWithPassword(Object.fromEntries(new FormData(form))));
    form.reset();
    await start(user);
  });
};
$('#logout').onclick = () => run(async () => {
  autosave();
  const {error} = await db.auth.signOut({scope:'local'});
  if (error) throw error;
  location.reload();
});
run(async () => {
  table('books');
  const {session} = await query(db.auth.getSession());
  await start(session?.user);
});
