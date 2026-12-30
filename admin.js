'use strict';
async function adminStatus61(uid){
const CHIBI_REACTIONS=[
 ['sword_guard','Мечник','На страже','⚔️'],
 ['dark_grin','В чёрном','Ухмылка','😏'],
 ['dark_laugh','В чёрном','Смеётся','😂'],
 ['dark_facepalm','В чёрном','Ну вот…','🤦'],
 ['light_tea','В белом','Пьёт чай','🍵'],
 ['light_shock','В белом','Вот это поворот','😮'],
 ['light_peek','В белом','Подглядывает','👀']
].map(([key,character,emotion,emoji])=>({key,character,emotion,emoji,
 label:character+' · '+emotion,url:'assets/chibi/'+key+'.webp'}));


  const form=$('#status61 form');
  form.replaceChildren();
  await visit61(uid);
  const p=await query(db.rpc('my_settings'));
  if(!p||p.id!==userId||uid!==userId)return;
  const values=choices61(form,p,CHIBI_REACTIONS);
  const save=el('button','Сохранить статус','button');form.append(save);
  form.onsubmit=async e=>{
    e.preventDefault();save.disabled=true;
    try{await query(db.rpc('options61',{opts:values()}));toast('Статус сохранён');}
    catch(err){toast(err.message);}finally{save.disabled=false;}
  };
}

// Права на запись дополнительно проверяются политиками Supabase.
const booksMenu = $('#books'), chaptersMenu = $('#chapters');
const bookForm = $('#book'), chapterForm = $('#chapter');
const fields = bookForm.elements, editor = chapterForm.elements;
let library = [], userId, draftKey, baseline, lastSaved, activeChapter, busy = false;

let isDirty=false, isOwner=false, covers=[], primaryCover=null;
let bookDirty=false, loadedBook='', uploading=false;
bookForm.addEventListener('input',e=>{
  if(e.target.type!=='file') bookDirty=true;
});
chapterForm.addEventListener('input',()=>{isDirty=JSON.stringify(chapterData())!==baseline;});
window.addEventListener('beforeunload',event=>{
  if(isDirty || bookDirty || uploading){
    autosave();
    event.preventDefault();
    event.returnValue='';
  }
});
$('#cancelChapter').onclick=()=>run(async()=>{
  if(isDirty && !confirm('Отменить несохранённые изменения?'))return;
  if(draftKey)try{localStorage.removeItem(draftKey)}catch{toast('Не удалось удалить локальную копию')}
  isDirty=false;
  draftKey=null;
  await loadChapter();
});
async function coverBlob(file){
  if(!file.type.startsWith('image/') || file.size>32*1024*1024)throw Error('Выберите изображение до 32 МБ');
  const src=URL.createObjectURL(file), image=new Image(), canvas=el('canvas');
  try{
    image.src=src;await image.decode();
    const scale=Math.min(1,1200/image.naturalWidth,3600/image.naturalHeight);
    let width=Math.max(1,Math.round(image.naturalWidth*scale));
    let height=Math.max(1,Math.round(image.naturalHeight*scale));
    for(let i=0;i<10;i++){
      canvas.width=width;canvas.height=height;
      const ctx=canvas.getContext('2d');
      ctx.fillStyle='#FAF6EF';ctx.fillRect(0,0,width,height);
      ctx.drawImage(image,0,0,width,height);
      const encode=type=>new Promise(resolve=>canvas.toBlob(resolve,type,.8));
      let blob=await encode('image/webp');
      if(blob?.type!=='image/webp')blob=await encode('image/jpeg');
      if(!blob)throw Error('Ошибка сжатия изображения');
      if(blob.size<=150*1024)return blob;
      const ratio=Math.min(.91,Math.sqrt(150*1024/blob.size)*.98);
      width=Math.max(1,Math.floor(width*ratio));height=Math.max(1,Math.floor(height*ratio));
    }
    throw Error('Не удалось сжать до 150 КБ');
  }finally{URL.revokeObjectURL(src);}
}
function renderGallery(){
  const area=$('#cover-gallery');
  area.replaceChildren();
  for(const url of covers){
    const figure=el('figure'), img=el('img');
    img.src=url;img.alt='Обложка '+(area.childElementCount+1);img.loading='lazy';
    const main=button(url===primaryCover?'✓ Основная':'Сделать основной',()=>{
      primaryCover=url;bookDirty=true;renderGallery();
    });
    main.disabled=url===primaryCover;
    figure.classList.toggle('primary',main.disabled);
    const remove=button('Удалить',()=>{
      const index=covers.indexOf(url);
      covers.splice(index,1);bookDirty=true;
      if(primaryCover===url)primaryCover=covers[index] || covers[0] || null;
      renderGallery();
    });
    remove.className='remove';
    figure.append(img,main,remove);
    area.append(figure);
  }
}
$('#book-cover-files').onchange=event=>{
  const files=Array.from(event.target.files);
  event.target.value='';
  run(async()=>{
    uploading=true;
    try {
    const store=db.storage.from('covers');
    const errors=[];
    for(const [index,file] of files.entries()){
      $('#coverStatus').textContent='Обложка '+(index+1)+' из '+files.length;
      try{
        const blob=await coverBlob(file);
        const path=userId+'/'+crypto.randomUUID()+(blob.type==='image/webp'?'.webp':'.jpg');
        await query(store.upload(path,blob,{contentType:blob.type}));
        const url=store.getPublicUrl(path).data.publicUrl;
        bookDirty=true;covers.push(url);primaryCover ||= url;
        renderGallery();
      }catch(e){errors.push(file.name+' — '+e.message);}
    }
    $('#coverStatus').textContent=errors.join(' · ') || 'Загрузка завершена';
    } finally { uploading=false; }
  });
};
function listChapters(rows){
  const list=$('#chapter-list');
  list.replaceChildren();
  for(const row of rows){
    const block=el('div',null,'chapterActions');
    block.append(el('strong',rowLabel(row)),button('Редактировать',()=>{
      chaptersMenu.value=row.id;chaptersMenu.onchange();
      chapterForm.scrollIntoView({block:'start'});
    }));
    if(isOwner){
      const remove=button('Удалить',()=>run(async()=>{
        if(!confirm('Удалить «'+row.title+'» вместе с комментариями, реакциями и правками?'))return;
        await query(table('chapters').delete().eq('id',row.id).eq('updated_at',row.updated_at).select('id').single());
        if(activeChapter?.id===row.id){
          if(draftKey)try{localStorage.removeItem(draftKey)}catch{}
          draftKey=null;isDirty=false;
          chaptersMenu.value='';
          await loadChapter();
        }
        await syncChapterList();
      }));
      remove.className='remove';block.append(remove);
    }
    for(const ext of ['txt','json'])block.append(button('Экспорт .'+ext,()=>run(async()=>{
      const state=await query(db.rpc('reader_state'));
      if(!state.writer || state.id!==userId)throw Error('Доступ изменился. Войдите заново.');
      const current=await query(table('chapters').select('*').eq('id',row.id).single());
      exportChapter(current,ext);
    })));
    list.append(block);
  }
}
async function syncChapterList(){
  const previous=chaptersMenu.value;
  const rows=await all(()=>scoped(table('chapters').select('id,number,title,is_published,updated_at')).order('number').order('id'));
  chaptersMenu.replaceChildren(new Option(isNote()?'Новая заметка':'Новая глава',''));
  for(const row of rows)chaptersMenu.add(new Option(rowLabel(row),row.id));
  chaptersMenu.value=rows.some(row=>row.id===previous)?previous:'';
  listChapters(rows);
  return rows;
}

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
  isDirty=false;
  activeChapter = row;
  save(lastEditorKey(),booksMenu.value + ':' + id);
  fill(chapterForm,row);
  baseline = lastSaved = JSON.stringify(chapterData());
  draftKey = ['draft',SUPABASE_URL,userId,booksMenu.value,id || 'new'].join(':');
  $('#draft').textContent = '';
  const saved = read(draftKey,null);
  if (saved && saved !== baseline && confirm('Восстановить локальный черновик? Сохранённая на сайте версия останется без изменений до нажатия «Сохранить главу».')) {
    try { fill(chapterForm,JSON.parse(saved)); }
    catch {
      fill(chapterForm,row);
      $('#draft').textContent='Локальный черновик повреждён. Открыта версия с сайта.';
    }
    lastSaved = JSON.stringify(chapterData());
    isDirty=lastSaved!==baseline;
    if(isDirty) $('#draft').textContent = 'Черновик восстановлен';
  }
  $('#translator').open = !!editor.translator_notes.value;
  $('#writing').hidden = false;
}
function showDate() {
  $('#finished').hidden = fields.status.value !== 'completed';
}
fields.status.onchange = showDate;
function syncMeta64(){
  const source=fields.authorship_type.value==='translation';
  $('#source64').hidden=!source;
  for(const field of [fields.original_author,fields.original_url]){
    field.required=source;
    field.disabled=!source;
  }
  $('#fandom64').hidden=fields.fandom.disabled=fields.work_type.value!=='fanfic';
  $('#rating64').textContent=ratings64[fields.rating.value];
  const tags=selected64();
  for(const chip of $('#tags64').querySelectorAll('button'))
    chip.setAttribute('aria-pressed',String(tags.includes(fold(chip.textContent))));
}
function selected64(){return [...new Set(fields.genres.value.split(',').map(fold).filter(Boolean))]}
for(const [group,labels] of Object.entries({
  Жанры:'Ангст,Флафф,Юмор,Драма,Романтика,Приключения,Детектив,Фэнтези,Повседневность,Психология',
  Предупреждения:'Смерть персонажа,Насилие,OOC,Underage,AU',
  Категории:'Уся,Сянься,Даньмэй,Историческое,Современность'
})){
  const row=el('div',null,'book-tags');
  $('#tags64').append(el('strong',group),row);
  for(const name of labels.split(','))row.append(button(name,()=>{
    const set=new Set(selected64()),key=fold(name);
    if(!set.delete(key))set.add(key);
    fields.genres.value=[...set].join(', ');
    bookDirty=true;syncMeta64();
  }));
}
for(const field of [fields.rating,fields.authorship_type,fields.work_type,fields.genres])
  field.addEventListener('input',syncMeta64);
async function loadBook(chapterId = '') {
  autosave();
  draftKey = null;
  isDirty=false;activeChapter=null;
  $('#writing').hidden = true;
  const book = library.find(b => b.id === booksMenu.value);
  fill(bookForm,{authorship_type:'translation',work_type:'original',direction:'gen',work_size:'midi',
    show_wait_button:true,repost_policy:'ask_author',comments_policy:'all',...book,rating:book?.rating || 'PG-13',status:book?.status || 'in_progress',genres:(book?.genres || []).join(', ')});
  showDate();syncMeta64();
  covers=[...new Set([...(Array.isArray(book?.covers)?book.covers:[]),book?.cover_url].filter(u=>typeof u==='string' && /^https?:\/\//i.test(u)))];
  primaryCover=covers.includes(book?.cover_url) ? book.cover_url : covers[0] || null;
  loadedBook=booksMenu.value;bookDirty=false;
  $('#coverStatus').textContent='';
  renderGallery();
  bookForm.hidden = isNote();
  teamPanel62(book);
  $('#numberLabel').hidden = isNote();
  $('#writingTitle').textContent = isNote() ? 'Заметки' : 'Главы';
  $('#chapter .button').textContent = isNote() ? 'Сохранить заметку' : 'Сохранить главу';
  $('#txt').textContent = 'Скачать текст (.txt)';
  if (!book && !isNote()) return;
  const rows=await syncChapterList();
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
booksMenu.onchange = () => run(async()=>{
  if(bookDirty && !confirm('Отменить несохранённые изменения книги и обложек?')){
    booksMenu.value=loadedBook;
    return;
  }
  await loadBook();
});
chaptersMenu.onchange = () => run(async () => {
  try { await loadChapter(); }
  catch (error) { chaptersMenu.value = activeChapter?.id || ''; throw error; }
});
bookForm.onsubmit = event => {
  event.preventDefault();
  run(async () => {
    autosave();
    const data = Object.fromEntries(new FormData(bookForm));
    data.show_wait_button=fields.show_wait_button.checked;
    for(const k of ['original_author','original_url','fandom','author_notes','dedication_thanks','pairings_characters'])
      if(k in data)data[k]=data[k].trim()||null;
    if(data.authorship_type==='translation'){
      if(!data.original_author||!data.original_url)throw Error('Укажите автора и ссылку на оригинал');
      data.original_url=http64(data.original_url);
      if(!data.original_url)throw Error('Ссылка на оригинал должна начинаться с http:// или https://');
    }
    if(data.author_notes?.length>20000||data.dedication_thanks?.length>5000)throw Error('Слишком длинные примечания или благодарности');
    data.title = data.title.trim();
    data.slug = data.slug.trim();
    if (!data.title || !data.slug) throw Error('Введите название и адрес книги');
    data.covers=covers.slice();
    data.cover_url=primaryCover;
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
    bookDirty=false;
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
    isDirty=false;
    activeChapter = row;
    try { localStorage.removeItem(draftKey); } catch {}
    draftKey = null;
    if (!chaptersMenu.value) chaptersMenu.add(new Option('',row.id));
    chaptersMenu.value = row.id;
    save(lastEditorKey(),booksMenu.value + ':' + row.id);
    chaptersMenu.selectedOptions[0].text = rowLabel(row);
    draftKey = ['draft',SUPABASE_URL,userId,booksMenu.value,row.id].join(':');
    baseline = lastSaved = JSON.stringify(chapterData());
    $('#draft').textContent = 'Запись сохранена на сайте';
    await syncChapterList();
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
function betaAssignment(){
  const box=el('div'),label=el('label','Поиск по @никнейму'),input=el('input'),out=el('div',null,'matches61');
  input.type='search';input.autocomplete='off';input.placeholder='@никнейм';
  out.setAttribute('aria-live','polite');label.append(input);box.append(label,out);
  let serial=0,timer;
  input.oninput=()=>{
    clearTimeout(timer);
    const term=input.value.trim().replace(/^@/,'');
    const token=++serial;
    out.replaceChildren();
    if(!term)return;
    timer=setTimeout(async()=>{
      try{
        const rows=await searchUserByNickname(term);
        if(token!==serial)return;
        if(!rows.length)out.append(empty('Пользователь не найден'));
        for(const p of rows){
          const row=person61(p),buttons=el('div',null,'tools');
          const role=el('small',roles[p.role]);
          row.append(role,buttons);out.append(row);
          for(const [value,text] of [['beta','Назначить бетой'],['coauthor','Назначить соавтором'],['reader','Снять роль']]){
            if(value===p.role)continue;
            buttons.append(action(text,async()=>{
              const group=buttons.querySelectorAll('button');
              group.forEach(b=>b.disabled=true);
              try{
                await query(db.rpc('role_set61',{target:p.id,nick:p.username,new_role:value}));
                role.textContent=roles[value];toast('Роль обновлена · @'+p.username);
                if(token===serial)input.oninput();
              }finally{group.forEach(b=>b.disabled=false);}
            }));
          }
        }
      }catch(e){if(token===serial)out.textContent=e.message;}
    },220);
  };
  input.onkeydown=e=>{if(e.key==='Escape'){input.value='';input.oninput();}};
  return box;
}
let countVersion = 0;
async function editBadge() {
  const version = ++countVersion;
  try {
    const {count,error} = await table('beta_edits').select('id',{count:'exact',head:true}).eq('status','pending');
    if (version === countVersion) $('#editCount').textContent = error ? '—' : String(count);
  } catch {
    if(version===countVersion) $('#editCount').textContent='—';
  }
}
async function decideEdit(edit,decision) {
  const open = activeChapter?.id === edit.chapter_id && !!draftKey;
  if (open && decision === 'accepted' && JSON.stringify(chapterData()) !== baseline)
    throw Error('Сначала сохраните изменения открытой главы в библиотеке');
  const review = value => query(db.rpc('review_beta_edit',{edit_id:edit.id,decision:value}));
  let result = await review(decision);
  if (result === 'conflict') {
    if(edit.paragraph_index!=null)throw Error('Абзац изменился. Проверьте текст и запросите новую правку.');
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
    .select('*,profiles(username),chapters(number,title,books(title))')));
  const box = $('#editPanel');
  box.replaceChildren(el('h2','Правки от бет'),button('Обновить',() => run(loadEdits)));
  ++countVersion;
  const archive=el('details'),pending=rows.filter(r=>r.status==='pending').length;
  archive.append(el('summary','История правок · '+(rows.length-pending)));
  $('#editCount').textContent=String(pending);
  if(!pending && rows.length)box.append(empty('Новых правок нет'));
  if (!rows.length) box.append(empty('Новых правок нет'));
  for (const row of rows) {
    const item = el('article',null,'message');
    const chapter = row.chapters;
    item.append(el('h3',(chapter?.books?.title || 'Без книги')+' · '+(chapter?.number ?? '')+'. '+(chapter?.title || 'Глава недоступна')),
      link(row.profiles?.username || 'Редактор',profilePath(row.beta_id)),el('time',' · '+new Date(row.created_at).toLocaleString('ru-RU')),
      comparison(row));
    if (row.comment) item.append(el('p',row.comment));
    if(row.status!=='pending'){
      item.append(el('small',row.status==='accepted'?'Принято':'Отклонено'));
      archive.append(item);continue;
    }
    const actions = el('div',null,'tools');
    actions.append(button('Принять',() => run(() => decideEdit(row,'accepted'))),
      button('Отклонить',() => run(() => decideEdit(row,'rejected'))));
    item.append(actions);
    box.append(item);
  }
  if(rows.length>pending)box.append(archive);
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
    const info = link(row.profiles?.username || 'Читатель',profilePath(row.user_id));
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
        if (row.user_id && row.user_id !== userId)
          controls.append(moderationAction('Заблокировать автора комментария',() =>
            query(db.rpc('ban_commenter63',{target:row.user_id})),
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

async function adminAbout63(uid){
  const box=$('#author63'),data=await readAbout63();
  if(!box.isConnected||data?.id!==uid||uid!==userId||!isOwner)return;
  box.replaceChildren(el('h2','Об авторе'),aboutForm63(data,()=>adminAbout63(uid)));
  box.hidden=false;
}
async function start(user) {
  $('#author63').hidden=true;
  $('#author63').replaceChildren();
  if (user) {
    const state = await query(db.rpc('reader_state'));
    isOwner=state.author;
    $('#editsTab').hidden=!state.writer;
    for(const id of ['#moderationTab','#backup']) $(id).hidden=!isOwner;
    if (!state.writer || state.id !== user.id) {
      await db.auth.signOut({scope:'local'});
      $('#workspace').hidden = $('#logout').hidden = true;
      $('#login').hidden = false;
      throw Error('Редактор доступен автору и соавтору. Для вычитки откройте кабинет беты на сайте.');
    }
  }
  $('#login').hidden = !!user;
  $('#logout').hidden = !user;
  if (!user) return;
  userId = user.id;
  if(isOwner)adminAbout63(userId).catch(e=>toast(e.message));
  adminStatus61(userId).catch(e=>toast(e.message));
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

function searchUserByNickname(queryText,work=null){
  return query(db.rpc('search62',{term:queryText.trim().replace(/^@/,''),work}));
}
function teamPanel62(book){
  document.getElementById('team62')?.remove();
  if(!book||(!isOwner&&book.author_id!==userId))return;
  const box=el('section',null,'editor'),input=el('input'),out=el('div',null,'matches61');
  box.id='team62';bookForm.after(box);
  input.placeholder='@никнейм';input.type='search';input.autocomplete='off';
  const work=book.id;
  let replacement=null,token=0,timer;
  const save=async request=>{
    await query(request.select('id').single());
    if(box.isConnected)teamPanel62(book);
  };
  box.append(el('h3','Бета-ридеры этой работы'));
  loadTeams62(work).then(rows=>{
    for(const r of rows){
      const nick='@'+(r.profiles?.username||r.beta_user_id);
      const row=el('div',null,'tools');
      const match={book_id:work,id:r.id,beta_user_id:r.beta_user_id};
      row.append(link(nick,profilePath(r.beta_user_id)),action('Снять',async()=>{
        if(confirm('Снять '+nick+' с работы «'+book.title+'»?'))await save(table('book_betas').delete().match(match));
      }));
      if(rows.length===1)row.append(button('Заменить',()=>{
        replacement=match;input.placeholder='Вместо '+nick;input.value='';input.oninput();input.focus();
      }));
      box.append(row);
    }
    input.oninput=()=>{
      const v=++token;clearTimeout(timer);out.replaceChildren();
      if(!input.value.trim())return;
      timer=setTimeout(async()=>{
        try{
          const users=await searchUserByNickname(input.value,work);
          if(v!==token)return;
          for(const p of users){
            if(rows.some(r=>r.beta_user_id===p.id)||p.id===book.author_id)continue;
            const row=person61(p),data={beta_user_id:p.id};
            row.append(el('small',roles[p.role]),action(replacement?'Заменить':'Назначить',()=>save(replacement?
              table('book_betas').update(data).match(replacement):table('book_betas').insert({...data,book_id:work}))));
            out.append(row);
          }
          if(!out.childElementCount)out.append(empty('Нет подходящих читателей'));
        }catch(e){if(v===token)out.textContent=e.message;}
      },220);
    };
    box.append(input,out,button('Сбросить поиск',()=>teamPanel62(book)));
  }).catch(e=>box.append(empty(e.message)));
}
