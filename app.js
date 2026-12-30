'use strict';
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
const readyChibi61=new Set(CHIBI_REACTIONS.map(r=>r.key));


const SUPABASE_URL = 'https://ytnujmzjwczgsiejuxii.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inl0bnVqbXpqd2N6Z3NpZWp1eGlpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTg1MzcyMTcsImV4cCI6MjExNDExMzIxN30.u3OIPfH7TyvUdgJEmzkdiMLm8Szld6DoYZzZtMHhn5I';

const $ = selector => document.querySelector(selector);
const page = $('#page');
const site = document.title;
const theme = $('#theme');
let db, generation = 0, progressKey, toastTimer, shelfRequested = false;

function read(key, fallback) {
  try { return localStorage.getItem(key) ?? fallback; }
  catch { return fallback; }
}
function save(key, value) {
  try { localStorage.setItem(key, value); } catch {}
}
function applyTheme(value) {
  theme.value = ['light','sepia','dark'].includes(value) ? value : 'light';
  document.documentElement.dataset.theme = theme.value;
}
if (theme) applyTheme(read('theme','light'));
if (theme) theme.onchange = () => {
  applyTheme(theme.value);
  save('theme', theme.value);
};

function el(tag, text, cls) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}
function link(text, href, cls) {
  const node = el('a', text, cls);
  node.href = href;
  return node;
}
function button(text, action) {
  const node = el('button', text);
  node.type = 'button';
  node.onclick = action;
  return node;
}
function toast(message) {
  clearTimeout(toastTimer);
  $('#toast').textContent = message;
  $('#toast').hidden = false;
  toastTimer = setTimeout(() => $('#toast').hidden = true, 4800);
}
function empty(text) { return el('p', text, 'empty'); }
function missing() {
  const box = el('section', null, 'empty');
  box.append(el('small','404'), el('h1','Такой страницы нет'), link('На главную','#/','button'));
  return {title:'Такой страницы нет', node:box};
}
const previewOnly = !!page && SUPABASE_URL.startsWith('YOUR_') && SUPABASE_ANON_KEY.startsWith('YOUR_');
function table(name) {
  if (previewOnly) return window.demoTable(name);
  if (!db) {
    if (SUPABASE_URL.startsWith('YOUR_') || SUPABASE_ANON_KEY.startsWith('YOUR_'))
      throw new Error('Укажите SUPABASE_URL и SUPABASE_ANON_KEY в app.js');
    db = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth:page ? {persistSession:true,autoRefreshToken:true,detectSessionInUrl:true} :
        {persistSession:true,storage:sessionStorage,storageKey:'library-admin',detectSessionInUrl:false}
    });
  }
  return db.from(name);
}
async function query(request) {
  const {data,error} = await request;
  if (error) throw error;
  return data;
}
async function all(build) {
  const items = [];
  for (;;) {
    const rows = await query(build().range(items.length, items.length + 199));
    items.push(...rows);
    if (!rows.length) return items;
  }
}
function published(fields) {
  return table('chapters').select(fields).eq('is_published',true);
}
function recent(request) {
  return request.order('created_at',{ascending:false}).order('id',{ascending:false});
}
function entries(bookId) {
  return all(() => {
    const request = published(communityReady?'id,author_id,title,number,created_at':'id,title,number,created_at');
    return bookId ? request.eq('book_id',bookId).order('number') :
      recent(request.is('book_id',null).eq('number',0));
  });
}
const bookPath = book => '#/book/' + encodeURIComponent(book.slug);
const chapterPath = item => '#/chapter/' + item.id;

function cover(book){
  const title=book.title.trim();
  function placeholder(){
    const box=el('div',null,'cover book-cover-placeholder');
    box.append(el('span',(Array.from(title)[0]||'書').toLocaleUpperCase('ru'),'placeholder-letter'),
      el('span',title,'placeholder-title'));
    box.setAttribute('aria-hidden','true');
    return box;
  }
  const src=book.cover_url?.trim();
  if(!src)return placeholder();
  try{if(!['http:','https:'].includes(new URL(src,document.baseURI).protocol))return placeholder();}
  catch{return placeholder();}
  const image=el('img',null,'cover custom');
  image.loading='lazy';image.alt='';
  image.onerror=()=>image.replaceWith(placeholder());
  image.src=src;
  return image;
}
function list(items, notes=false,counts=null) {
  const box = el('div');
  if (!items.length) return empty(notes ? 'Пока нет опубликованных заметок' : 'Пока нет опубликованных глав');
  for (const item of items) {
    const row = link(null,chapterPath(item),'row');
    const label = el('span');
    if (item.books) label.append(el('small',item.books.title));
    label.append(document.createTextNode((notes ? '' : 'Глава ' + item.number + ' · ') + item.title));
    const date = el('time',new Date(item.created_at).toLocaleDateString('ru-RU',{dateStyle:'medium'}));
    date.dateTime = item.created_at;
    row.append(label,date);
    if(people.has(item.author_id)){
      const wrap=el('div',null,'chapterRow6');wrap.append(row,byline(item));box.append(wrap);
    }else box.append(row);
    if(counts?.has(item.id))box.append(readButton61(item.id,counts.get(item.id)));
  }
  return box;
}
const fold = text => text.trim().toLocaleLowerCase('ru').replaceAll('ё','е');
function storedIds(key) {
  try {
    const ids = JSON.parse(read(key,'[]'));
    return Array.isArray(ids) ? [...new Set(ids.filter(id => typeof id === 'string'))] : [];
  } catch { return []; }
}
function bookmark(id) {
  const key = 'bookmarks';
  const control = button('',() => {
    const ids = storedIds(key);
    const next = ids.includes(id) ? ids.filter(x => x !== id) : [id,...ids];
    save(key,JSON.stringify(next));
    if (storedIds(key).includes(id) !== next.includes(id)) toast('Не удалось сохранить закладки');
    refresh();
  });
  function refresh() {
    const active = storedIds(key).includes(id);
    control.textContent = active ? 'Убрать закладку' : 'В закладки';
    control.setAttribute('aria-pressed',String(active));
  }
  refresh();
  return control;
}
async function portfolio() {
  const books = (await all(() => recent(table('books').select('*'))))
    .filter(b => b.status === 'completed')
    .sort((a,b) => (b.completed_at || '').localeCompare(a.completed_at || ''));
  const node = el('article',null,'narrow');
  node.append(el('h1','Портфолио'));
  if (!books.length) node.append(empty('Завершённых переводов пока нет'));
  for (const book of books) {
    const title = el('h2');
    title.append(link(book.title,bookPath(book)));
    node.append(title,byline(book));
    if (book.completed_at) {
      const date = el('time',new Date(book.completed_at+'T00:00:00').toLocaleDateString('ru-RU',{dateStyle:'long'}));
      date.dateTime = book.completed_at;
      node.append(date);
    }
    node.append(el('p',book.description));
  }
  return {node,title:'Портфолио'};
}
const critique = {none:'Не указано',welcome:'Приветствую любую критику',soft:'Только в мягкой форме',no:'Не приветствую критику'};
const roles = {author:'Автор',coauthor:'Соавтор',beta:'Бета',reader:'Читатель'};
const defaults = {hidden_tags:[],hidden_ratings:[],compact_headers:false,blacklist_users:[],notify_chapters:true,notify_replies:true};
const prefs = () => ({...defaults,...visitor.me?.preferences});
const blocked = id => prefs().blacklist_users.includes(id);
const unread = () => prefs().notify_replies ? all(() => db.rpc('unread_replies').order('created_at',{ascending:false}).order('id')) : [];
function picture(profile,wide=false,preview='') {
  const box=el('span',null,wide?'userBanner':'userAvatar');
  const src=preview || profile?.[wide?'banner_url':'avatar_url'];
  if (!wide) box.textContent=Array.from(profile?.username || '海')[0];
  const bucket=wide?'banners':'avatars';
  if (preview || (typeof src==='string' && src.startsWith(SUPABASE_URL.replace(/\/$/,'')+'/storage/v1/object/public/'+bucket+'/'+profile.id+'/'))) {
    const img=el('img');
    img.alt='';
    img.src=src;
    img.loading='lazy';
    img.onload=()=>box.firstChild?.nodeType===3 && box.firstChild.remove();
    img.onerror=()=>img.remove();
    box.append(img);
  }
  return box;
}
function identity(id,profile) {
  profile=people.get(id)||profile;
  const a=link(null,profilePath(id),'identity');
  a.append(picture({...profile,id}),el('strong',fullName(profile)));
  return a;
}
const statuses61={online:'В сети',translating:'Перевожу / Занят',away:'Отошёл',offline:'Не в сети'};
let lastVisitor61;
async function visit61(uid){
  if(!uid || lastVisitor61===uid)return;
  lastVisitor61=uid;
  try{await query(db.rpc('visit61'));}catch{lastVisitor61=null;}
}
function icon61(key){
  const found=CHIBI_REACTIONS.find(x=>x.key===key);
  const src=found?(readyChibi61.has(key)?found.url:''):(/^https:\/\/[^\s]+$/.test(key||'')?key:'');
  const fallback=()=>found?el('span',found.emoji,'chibi61'):document.createTextNode('');
  if(!src)return fallback();
  const img=el('img',null,'chibi61');img.alt=found?.label||'Иконка статуса';
  img.referrerPolicy='no-referrer';img.onerror=()=>img.replaceWith(fallback());img.src=src;return img;
}
function status61(p){
  const box=el('span',null,'presence61');
  const paint=(key,mood)=>{
    box.textContent=(statuses61[key]||statuses61.offline)+(mood?' · '+mood:'');
    box.classList.toggle('online',key==='online');
  };
  paint(p.online_status||'offline',p.custom_status_text);
  if(p.expires_in!=null)setTimeout(()=>paint('offline',''),Math.max(0,Number(p.expires_in)*1000));
  return box;
}
function choices61(form,p,icons=CHIBI_REACTIONS){
  const label=el('label','Статус'),select=el('select');
  for(const [key,text] of Object.entries(statuses61))select.add(new Option(text,key));
  select.value=p.online_status||'online';label.append(select);
  const caption=el('label','Настроение'),mood=el('input');mood.maxLength=100;
  mood.value=p.custom_status_text||'';caption.append(mood);
  const palette=el('div',null,'palette61'),custom=el('label','Своя иконка · HTTPS'),url=el('input');
  url.type='url';url.placeholder='https://';url.maxLength=2048;custom.append(url);
  let key=p.status_icon||'';
  if(key.startsWith('https://')){url.value=key;key='';}
  const paint=()=>{
    for(const b of palette.children)b.setAttribute('aria-pressed',String(!url.value && b.dataset.key===key));
  };
  for(const item of [{key:'',label:'Без иконки'},...icons]){
    const b=button(item.label,()=>{url.value='';key=item.key;paint();});
    b.dataset.key=item.key;b.prepend(icon61(item.key));palette.append(b);
  }
  url.oninput=()=>{key='';paint();};paint();
  form.append(label,caption,el('strong','Чиби-реакция'),palette,custom);
  return ()=>{
    if(url.value && (!url.validity.valid || !url.value.startsWith('https://')))throw Error('Нужна ссылка HTTPS на изображение');
    return {status:select.value,mood:mood.value.trim(),icon:url.value.trim()||key};
  };
}
async function connections61(id,kind,title,state,refresh){
  const info=await community(id);
  if(state!==visitor)return;
  const body=popup61(title);
  if(!info.lists_visible){body.append(empty('Пользователь скрыл свои подписки'));return;}
  const mine=state.active?(id===state.id?info:await community(state.id)):null;
  const follows=new Set(mine?.subscriptions||[]);
  for(const uid of info[kind]||[]){
    if(!people.has(uid))continue;
    const row=person61(people.get(uid));
    if(uid!==state.id){
      const label=()=>follows.has(uid)?'Отписаться':'Подписаться';
      row.append(action(label(),async b=>{
        if(!state.id){body.closest('dialog').close();return loginDialog();}
        const remove=follows.has(uid);
        await community(uid,remove?'unfollow':'follow');
        if(remove)follows.delete(uid);else follows.add(uid);
        b.textContent=label();
        if(id===state.id && kind==='subscriptions' && remove)row.remove();
        if(!body.childElementCount)body.append(empty('Пока никого'));
        await refresh();
      }));
    }
    body.append(row);
  }
  if(!body.childElementCount)body.append(empty('Пока никого'));
}
function profileHeader(p) {
  const box=el('section',null,'profileHead');
  const face=el('div',null,'profileFace');
  p={...p,...people.get(p.id)};
  face.append(picture(p),el('h1',fullName(p)),el('span',position(p),'badge'));
  const nick=el('span','@'+p.username,'nick61');nick.append(icon61(p.status_icon));
  face.append(nick,status61(p));
  box.append(picture(p,true),face);
  if(p.bio) box.append(el('p',p.bio,'notes'));
  if(p.contacts) box.append(el('small','Контакты'),el('p',p.contacts,'notes'));
  box.append(el('span','Критика · '+critique[p.critique_policy],'badge'));
  return box;
}
// Этап 6. Справочник содержит только поля, разрешённые для публичного поиска.
let people=new Map(),communityReady=false;
const profilePath=id=>(page?'':'index.html')+'#/user/'+id;
const fullName=p=>p?.display_name || p?.username || 'Читатель';
const position=p=>p.founder?'Переводчик • Основатель Уютного домика':p.role==='beta'?'Бета-ридер':roles[p.role]||'Читатель';
const community=(person,op='view',payload={})=>query(db.rpc('community6',{person,op,payload}));
function byline(row){
  const person=people.get(row.author_id);
  return person?link(fullName(person),profilePath(person.id),'credit'):document.createTextNode('');
}
const ratings64={G:'Для всех возрастов','PG-13':'До 13 лет рекомендуется читать со взрослыми',R:'Для старшей аудитории, возможны тяжёлые темы','NC-17':'Только для читателей от 17 лет','NC-21':'Только для читателей от 21 года'};
function http64(raw){
  try{
    const url=new URL(raw);
    if(['https:','http:'].includes(url.protocol))return url.href;
  }catch{}
  return null;
}
function external64(label,url){
  const a=link(label,url);
  a.target='_blank';a.rel='noopener noreferrer nofollow';
  return a;
}
function renderBookMeta(b){
  const box=el('section',null,'book-meta'),badges=el('div',null,'book-tags');
  const rating=el('span',b.rating||'PG-13','book-badge');
  rating.title=ratings64[rating.textContent];badges.append(rating);
  for(const name of [{in_progress:'В процессе',completed:'Завершена',frozen:'Заморожена'}[b.status],
    {drabble:'Драббл',mini:'Мини',midi:'Миди',maxi:'Макси'}[b.work_size],
    {gen:'Джен',het:'Гет',slash:'Слэш',femslash:'Фемслэш',other:'Другое'}[b.direction],
    {original:'Ориджинал',fanfic:'Фанфик'}[b.work_type],
    {translation:'Перевод',original_author:'Авторская работа'}[b.authorship_type]])
    if(name)badges.append(el('span',name,'book-badge'));
  box.append(badges);
  function line(label,value){
    if(!value)return;
    const row=el('div',null,'book-meta-row');
    row.append(el('strong',label+' · '),value);box.append(row);
  }
  if(b.authorship_type==='translation'&&b.original_author){
    const url=http64(b.original_url);
    line('Оригинал',url?external64(b.original_author,url):b.original_author);
  }
  if(b.work_type==='fanfic')line('Фэндом',b.fandom);
  line('Пейринг / персонажи',b.pairings_characters);
  if(b.genres?.length){
    const tags=el('div',null,'book-tags');
    for(const t of b.genres)tags.append(el('span',t,'book-tag'));
    box.append(tags);
  }
  if(b.description?.trim())box.append(el('p',b.description));
  if(b.author_notes?.trim()){
    const notes=el('details',null,'book-notes');notes.append(el('summary','Примечания'));
    for(const part of b.author_notes.split(/\r?\n\s*\r?\n/))notes.append(el('p',part));
    box.append(notes);
  }
  if(b.dedication_thanks?.trim()){
    const thanks=el('div',null,'book-dedications');
    thanks.append(el('strong','Посвящения и благодарности'),el('br'));
    for(const part of b.dedication_thanks.split(/(https?:\/\/[^\s<>"]*[^\s<>".,;!?)])/ig))
      thanks.append(/^https?:\/\//i.test(part)&&http64(part)?external64(part,http64(part)):part);
    box.append(thanks);
  }
  const policy={ask_author:'Уточнять у автора/переводчика',forbidden:'Запрещена',with_credit:'Разрешена с указанием ссылки'}[b.repost_policy];
  if(policy)box.append(el('small','Публикация на других ресурсах · '+policy,'book-publish-note'));
  return box;
}

let stopWaiting64;
function startWaiting64(state){
  const btn=page.querySelector('[data-wait-book]');
  if(!btn)return;
  const id=btn.dataset.waitBook;
  let mine=false,version=0,busy=false;
  async function refresh(){
    const n=++version;
    try{
      const [total,own]=await Promise.all([
        table('book_waitlists').select('id',{count:'exact',head:true}).eq('book_id',id),
        state.id?query(table('book_waitlists').select('id').eq('book_id',id).eq('user_id',state.id).maybeSingle()):null
      ]);
      if(total.error)throw total.error;
      if(n!==version)return;
      mine=!!own;btn.setAttribute('aria-pressed',String(mine));
      btn.textContent=(mine?'✓ Жду продолжения':'⏳ Жду продолжения')+' • '+(total.count??total.data?.length??0);
      btn.title=mine?'Снять отметку':'Жду продолжения';
    }catch{if(n===version)btn.textContent='Обновить счётчик ожидания';}
  }
  btn.onclick=async()=>{
    if(!state.id)return toast('Войдите');
    if(!state.active)return toast('Доступ ограничен');
    if(busy)return;
    if(!btn.hasAttribute('aria-pressed'))return refresh();
    busy=btn.disabled=true;
    try{
      const t=table('book_waitlists');
      await query(mine?t.delete().eq('book_id',id).eq('user_id',state.id):t.insert({book_id:id,user_id:state.id}));
    }catch(e){if(e.code!=='23505')toast(e.message);}
    finally{await refresh();busy=btn.disabled=false;}
  };
  refresh();window.addEventListener('focus',refresh);
  const channel=db.channel?.('waiting-'+id+'-'+generation)
    .on('postgres_changes',{event:'INSERT',schema:'public',table:'book_waitlists',filter:'book_id=eq.'+id},refresh)
    .on('postgres_changes',{event:'DELETE',schema:'public',table:'book_waitlists'},refresh)
    .subscribe(status=>{if(status==='SUBSCRIBED')refresh()});
  stopWaiting64=()=>{window.removeEventListener('focus',refresh);if(channel)db.removeChannel(channel);};
}
function emojiPicker64(input){
  const panel=el('details',null,'emoji64'),row=el('div',null,'book-tags');
  panel.append(el('summary','Эмодзи'),row);
  for(const item of CHIBI_REACTIONS){
    const btn=button('',()=>{
      const code=':'+item.key+':';
      if(input.value.length+code.length-input.selectionEnd+input.selectionStart>input.maxLength)return toast('Недостаточно места для эмодзи');
      input.setRangeText(code,input.selectionStart,input.selectionEnd,'end');input.focus();
    });
    btn.title=item.label;btn.setAttribute('aria-label',item.label);btn.append(icon61(item.key));row.append(btn);
  }
  return panel;
}
function messageText64(text){
  const p=el('p');
  for(const piece of String(text??'').split(/(:[a-z0-9_]+:)/g)){
    const item=CHIBI_REACTIONS.find(x=>piece===':'+x.key+':');
    p.append(item?icon61(item.key):piece);
  }
  return p;
}
function renderBookCard(book,details=false){
  const tile=el('article',null,'volume'),card=link(null,bookPath(book),'book');
  const title=el('span',book.title,'bookTitle63'),rating=el('small',book.rating||'PG-13','book-badge');
  rating.title=ratings64[rating.textContent];title.append(' ',rating);
  card.append(cover(book),title);
  tile.append(card,byline(book),credits62(book));
  if(details===true)tile.append(
    el('small',(book.genres||[]).join(' · '),'bookTags'),
    el('span',book.description,'blurb'));
  return tile;
}
function directory(){
  const node=el('section',null,'narrow'),input=el('input'),out=el('div');
  input.type='search';input.placeholder='Имя или никнейм';input.setAttribute('aria-label',input.placeholder);
  input.className='peopleSearch';out.setAttribute('aria-live','polite');
  const render=()=>{
    out.replaceChildren();
    const q=fold(input.value).replace(/^@/,'');
    for(const p of people.values()){
      if(!fold(fullName(p)+' '+p.username).includes(q))continue;
      const row=el('div',null,'row');
      row.append(identity(p.id,p),el('span','@'+p.username+' · '+position(p)+(p.is_private?' · Закрыт':'')));
      out.append(row);
    }
    if(!out.childElementCount)out.append(empty(communityReady?'Никого не нашли':'Поиск появится после обновления базы'));
  };
  input.oninput=render;render();node.append(el('h1','Люди и авторы'),input,out);
  return {node,title:'Люди и авторы'};
}
function wallForm(hint,limit,send){
  const form=el('form',null,'social'),text=el('textarea'),submit=el('button','Опубликовать','button');
  text.rows=3;text.maxLength=limit;text.required=true;text.placeholder=hint;text.setAttribute('aria-label',hint);
  form.append(text,submit);
  if(hint==='Написать комментарий')form.append(emojiPicker64(text));
  form.onsubmit=async e=>{
    e.preventDefault();
    if(submit.disabled||!text.value.trim())return;
    text.readOnly=submit.disabled=true;
    try{await send(text.value.trim());text.value='';}
    catch(err){toast(err.message);}
    finally{text.readOnly=submit.disabled=false;}
  };
  return form;
}
async function wall(out,id,state){
  const mine=id===state.id && state.active;
  async function render(){
    const posts=await all(()=>recent(table('posts').select('*').eq('user_id',id).order('pinned',{ascending:false})));
    const block=el('div');
    if(mine)block.append(wallForm('Новая запись',20000,async content=>{
      await query(table('posts').insert({content}));await render();
    }));
    if(!posts.length)block.append(empty('Здесь пока нет записей'));
    for(const post of posts){
      const row=messageBlock(post);
      if(post.pinned)row.prepend(el('small','Закреплено · '));
      if(mine)row.append(action(post.pinned?'Открепить':'Закрепить',async()=>{
        await query(table('posts').update({pinned:!post.pinned}).eq('id',post.id).select('id').single());
        await render();
      }));
      const thread=el('details'),summary=el('summary','Комментарии'),feed=el('div');
      const refresh=async()=>{
        const rows=await all(()=>table('post_comments').select('*').eq('post_id',post.id).order('created_at').order('id'));
        feed.replaceChildren(...rows.filter(r=>!blocked(r.user_id)).map(messageBlock));
        if(!feed.childNodes.length)feed.append(empty('Комментариев пока нет'));
      };
      thread.ontoggle=()=>{if(thread.open)refresh().catch(e=>toast(e.message));};
      thread.append(summary,feed);
      if(state.active)thread.append(wallForm('Написать комментарий',5000,async content=>{
        await query(table('post_comments').insert({post_id:post.id,content}));await refresh();
      }));
      else askLogin(thread,state);
      row.append(panel62('post',post.id,state),thread);block.append(row);
    }
    out.replaceChildren(block);
  }
  await render();
}
async function universal(node,p,state){
  const id=p.id,mine=id===state.id,info=await community(id);
  const controls=el('div',null,'tools'),stats=el('div',null,'stats6');
  node.append(profileHeader(p),stats,controls);
  if(mine)controls.append(link('Настройки','#/settings','button'));
  const refresh=async()=>{Object.assign(info,await community(id));count();};
  const count=()=>stats.replaceChildren(
    action('Подписчики · '+info.fans,()=>connections61(id,'followers','Подписчики',state,refresh)),
    action('Подписки · '+info.follows,()=>connections61(id,'subscriptions','Подписки',state,refresh))
  );
  count();
  if(!mine){
    const follow=action('',async b=>{
      if(!state.id)return loginDialog();
      await community(id,info.following?'unfollow':'follow');
      Object.assign(info,await community(id));count();paint();
    });
    function paint(){
      follow.textContent=info.following?'Вы подписаны':'Подписаться';
      follow.setAttribute('aria-pressed',String(info.following));
      follow.title=info.following?'Отписаться от пользователя':'Подписаться на пользователя';
    }
    paint();controls.append(follow);
  }
  if(mine && info.requests?.length){
    const section=el('section');
    section.append(el('h2','Входящие заявки'));
    for(const uid of info.requests){
      const row=el('div',null,'tools');row.append(identity(uid,people.get(uid)));
      for(const [op,title] of [['approved','Одобрить'],['rejected','Отклонить']])
        row.append(action(title,async()=>{await community(uid,op);row.remove();if(!section.querySelector('.tools'))section.remove();toast('Решение сохранено');}));
      section.append(row);
    }
    node.append(section);
  }
  if(!info.allowed){
    node.append(empty(info.status==='pending'?'Заявка на рассмотрении':info.status==='rejected'?'Владелец отклонил заявку':'Публикации доступны по заявке'));
    if(info.status!=='pending')node.append(action('Подать заявку на доступ',async()=>{
      if(!state.id)return loginDialog();
      await community(id,'request');await route();
    }));
    return;
  }
  const tabs=el('div',null,'tools'),panel=el('section',null,'profilePanel');
  tabs.setAttribute('aria-label','Разделы профиля');node.append(tabs,panel);
  const labels=['Переводы','Главы','Записи','О себе'];
  let seq=0;
  async function show(label){
    const n=++seq,area=el('div');
    for(const b of tabs.children)b.setAttribute('aria-pressed',String(b.textContent===label));
    panel.replaceChildren(el('div',null,'skeleton'));
    try{
      if(label==='Переводы'){
        const rows=await all(()=>recent(table('books').select('*').eq('author_id',id)));
        const grid=el('div',null,'grid');grid.append(...rows.map(book=>renderBookCard(book)));
        area.append(rows.length?grid:empty('Переводов пока нет'));
      }else if(label==='Главы'){
        const rows=await all(()=>recent(published('id,author_id,number,title,created_at,books(title)').eq('author_id',id).not('book_id','is',null)));
        area.append(list(rows));
      }else if(label==='Записи')await wall(area,id,state);
      else{
        aboutContent63(area,await readAbout63(id));
      }
      if(n===seq)panel.replaceChildren(area);
    }catch(e){if(n===seq)panel.replaceChildren(empty(e.message));}
  }
  for(const label of labels)tabs.append(button(label,()=>show(label)));
  await show(['author','coauthor'].includes(p.role)?'Переводы':'Записи');
}
async function showcase(node,books,chapters){
  const founder=[...people.values()].find(p=>p.founder),byId=new Map(books.map(b=>[b.id,b]));
  const latest=chapters.filter(c=>byId.has(c.book_id)).slice(0,5);
  const [scores,posts]=await Promise.all([
    all(()=>db.rpc('popular6').order('score',{ascending:false}).order('book_id')),
    founder?query(recent(table('posts').select('*').eq('user_id',founder.id).order('pinned',{ascending:false})).limit(3)):[]
  ]);
  const box=el('section',null,'front6');
  const left=el('div'),right=el('aside');
  left.append(el('h2','Последние обновления'),list(latest));
  if(founder){
    const card=identity(founder.id,founder);
    const info=await query(db.rpc('visible_profile',{person:founder.id})).catch(()=>null);
    card.append(el('small','@'+founder.username),icon61(info?.status_icon));
    right.append(el('small','Переводчик • Основатель Уютного домика'),card,
      link('Профиль Ли Хайцин →',profilePath(founder.id),'credit'),el('h3','Новости библиотеки'));
    for(const post of posts){
      const news=el('details'),headline=el('summary',(post.pinned?'Закреплено · ':'')+new Date(post.created_at).toLocaleDateString('ru-RU'));
      news.append(headline,el('p',post.content,'newsText'));news.open=post===posts[0];right.append(news);
    }
    if(!posts.length)right.append(el('p','Здесь появятся объявления переводчика.'));
  }
  box.append(left);if(founder)box.append(right);else box.style.display='block';
  node.append(box);
  const popular=scores.map(s=>byId.get(s.book_id)).filter(Boolean).slice(0,3);
  for(const [label,rows] of [['Популярные произведения',popular],['В процессе',books.filter(b=>b.status==='in_progress').slice(0,3)],['Завершённые переводы',books.filter(b=>b.status==='completed').slice(0,3)]]){
    const grid=el('div',null,'grid');
    grid.append(...rows.map(book=>renderBookCard(book)));
    node.append(el('h2',label),rows.length?grid:empty(label==='Популярные произведения'?'Здесь появятся книги с реакциями читателей':'Пока нет переводов'));
  }
}
function inlineBeta(tools,body,item,state){
  const editor=el('section',null,'editor inlineBeta'),lines=item.content.split(/[\r\n\u2028\u2029]/);
  let on=false,selected=null;
  const toggle=button('Режим правки',()=>{
    on=!on;toggle.setAttribute('aria-pressed',String(on));body.classList.toggle('editing6',on);
    if(!on)close();
    for(const p of body.querySelectorAll('p')){
      if(on){p.tabIndex=0;p.setAttribute('role','button');}
      else {p.removeAttribute('tabindex');p.removeAttribute('role');}
    }
    if(on)toast('Нажмите на абзац для правки');
  });
  function close(){editor.replaceChildren();selected?.classList.remove('chosen6');selected=null;}
  function edit(e){
    const p=e.target.closest('p');
    if(!on||!p)return;
    if(e.type==='keydown'){
      if(!['Enter',' '].includes(e.key))return;
      e.preventDefault();
    }
    if(selected===p)return;
    close();selected=p;p.classList.add('chosen6');
    const index=Number(p.dataset.line),original=lines[index];
    const dialog=el('dialog',null,'editor betaDialog'),field=el('textarea'),form=el('form');
    field.value=original;field.rows=7;field.maxLength=499999;field.setAttribute('aria-label','Новый текст абзаца');
    const send=el('button','Отправить правку','button');
    form.append(el('h2','Правка абзаца'),field,send,button('Отмена',()=>dialog.close()));
    dialog.append(form);editor.append(dialog);dialog.onclose=close;dialog.showModal();
    form.onsubmit=async ev=>{
      ev.preventDefault();if(send.disabled)return;
      if(field.value===original){
        let msg=form.querySelector('output');if(!msg){msg=el('output');form.append(msg);}
        msg.textContent='Текст не изменился';return;
      }
      send.disabled=true;
      try{
        await query(table('beta_edits').insert({chapter_id:item.id,beta_id:state.id,paragraph_index:index,
          original_fragment:original,suggested_fragment:field.value,source_revision:item.updated_at}));
        dialog.close();toast('Правка отправлена');
      }catch(err){send.disabled=false;let msg=form.querySelector('output');if(!msg){msg=el('output');form.append(msg);}msg.textContent=err.message;}
    };
  }
  body.addEventListener('click',edit);body.addEventListener('keydown',edit);
  toggle.setAttribute('aria-pressed','false');tools.append(toggle,editor);
}

async function publicUser(id) {
  if(previewOnly || !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id)) return missing();
  const p=await query(db.rpc('visible_profile',{person:id}));
  if(!p || (communityReady && !people.has(id)))return missing();
  const node=el('article',null,'narrow');
  if(communityReady)await universal(node,p,visitor);
  else {
    node.append(profileHeader(p));
    if(id===visitor.id)node.append(link('Настройки','#/settings','button'));
  }
  return {node,title:p.username};
}
async function persist(changes) {
  const owner=visitor;
  const data=await query(db.rpc('save_settings',{changes}));
  if (!data || data.id!==owner.id) throw Error('Войдите заново');
  owner.me=data;
  if(visitor.id===owner.id){
    visitor.me=data;
    $('#portrait').replaceChildren(picture(data));
    updateBell();
  }
}
async function setBlock(id,enable) {
  const ids=new Set(prefs().blacklist_users);
  if(enable) ids.add(id); else ids.delete(id);
  await persist({preferences:{blacklist_users:[...ids]}});
}
function replyBlock(row,rows,state,refresh) {
  const box=messageBlock(row);
  box.id='comment-'+row.id;
  const parent=rows.find(p=>p.id===row.reply_to);
  if(parent){
    const reply=el('small','Ответ для ');
    reply.append(parent.user_id?link(fullName(people.get(parent.user_id)||parent.profiles),profilePath(parent.user_id)):parent.guest_name+' (гость)');
    box.prepend(reply);
  }
  if(state.active){
    const actions=el('div',null,'replyActions');
    const reply=el('div');
    actions.append(button('Ответить',()=>{
      if(reply.childElementCount) return reply.replaceChildren();
      reply.append(compose('comments',state.id,row.chapter_id,refresh,row.id));
      reply.querySelector('textarea').focus();
    }));
    if(row.user_id&&row.user_id!==state.id) actions.append(action('В ЧС',async()=>{
      await setBlock(row.user_id,true);
      await refresh();
      toast('Комментарии скрыты. Отменить можно в настройках.');
    }));
    box.append(actions,reply);
  }
  return box;
}
async function preparePicture(file,wide) {
  if(!file || file.size>20*1024*1024 || !/^image\/(png|jpeg|webp)$/i.test(file.type))
    throw Error('Выберите PNG, JPEG или WebP до 20 МБ');
  const image=new Image(), url=URL.createObjectURL(file);
  const c=el('canvas');
  c.width=wide?1200:300; c.height=wide?360:300;
  try {
    image.src=url;
    await image.decode();
    const scale=Math.max(c.width/image.width,c.height/image.height);
    const w=image.width*scale,h=image.height*scale;
    const ctx=c.getContext('2d');
    ctx.fillStyle='#FAF6EF';ctx.fillRect(0,0,c.width,c.height);
    ctx.drawImage(image,(c.width-w)/2,(c.height-h)/2,w,h);
  } finally { URL.revokeObjectURL(url); }
  let best;
  for(const type of ['image/webp','image/jpeg']){
    for(const quality of [.91,.83,.75,.66,.55,.42,.3,.2]){
      const blob=await new Promise(resolve=>c.toBlob(resolve,type,quality));
      if(blob?.type!==type) break;
      if(!best || best.size>blob.size) best=blob;
      if(blob.size<=(wide?120:30)*1024) return blob;
    }
  }
  if(!best) throw Error('Браузер не смог обработать изображение');
  return best;
}
async function clearFolder(bucket,id,except) {
  const store=db.storage.from(bucket);
  const paths=[];
  for(let offset=0;;offset+=100){
    const items=await query(store.list(id,{offset,limit:100}));
    for(const item of items) if(item.id && item.name!==except) paths.push(id+'/'+item.name);
    if(items.length<100) break;
  }
  while(paths.length) await query(store.remove(paths.splice(0,100)));
}
function mediaControl(wide,state) {
  const key=wide?'banner_url':'avatar_url', bucket=wide?'banners':'avatars';
  const box=el('section',null,'mediaEdit'), preview=el('div'), label=el('label',wide?'Фон профиля · 1200 × 360':'Аватар · 300 × 300');
  const input=el('input'); input.type='file';input.accept='image/png,image/jpeg,image/webp';
  label.append(input);
  const info=el('output');
  let blob=null;
  const saveButton=action('Сохранить изображение',async()=>{
    if(!blob) return;
    const name=crypto.randomUUID()+ (blob.type==='image/webp'?'.webp':'.jpg');
    const path=state.id+'/'+name;
    const store=db.storage.from(bucket);
    box.inert=true;
    try {
      await query(store.upload(path,blob,{contentType:blob.type}));
      const src=store.getPublicUrl(path).data.publicUrl;
      await persist({[key]:src});
      reset();
      await clearFolder(bucket,state.id,name);
      toast('Изображение сохранено');
    } finally {box.inert=false;}
  });
  const remove=action('Удалить',async()=>{
    if(!confirm('Удалить изображение профиля?')) return;
    box.inert=true;
    try {
      await persist({[key]:null});
      reset();
      await clearFolder(bucket,state.id);
      toast('Изображение удалено');
    } finally {box.inert=false;}
  });
  function reset(){
    blob=null;input.value='';info.textContent='';
    preview.replaceChildren(picture(state.me,wide));
    saveButton.hidden=true;
    remove.hidden=!state.me[key];
  }
  input.onchange=async()=>{
    box.inert=true;
    try{
      blob=await preparePicture(input.files[0],wide);
      const reader=new FileReader();
      reader.onload=()=>preview.replaceChildren(picture(state.me,wide,reader.result));
      reader.readAsDataURL(blob);
      info.textContent=Math.ceil(blob.size/1024)+' КБ · предварительный просмотр';
      saveButton.hidden=false;
    } catch(e){reset();toast(e.message);}
    finally{box.inert=false;}
  };
  reset();
  box.append(preview,label,info,saveButton,remove);
  return box;
}
async function deleteAccount(state) {
  if(!confirm('Удалить аккаунт, комментарии, отзывы, подписки, реакции и правки без возможности восстановления?')) return;
  if(prompt('Для подтверждения введите УДАЛИТЬ')!=='УДАЛИТЬ') return;
  const {user}=await query(db.auth.getUser());
  if(user.id!==state.id) throw Error('Аккаунт изменился');
  for(const bucket of ['avatars','banners']) await clearFolder(bucket,state.id);
  await query(db.rpc('delete_own_account'));
  try { await db.auth.signOut({scope:'local'}); } finally { location.replace(location.pathname+'#/');location.reload(); }
}
function settingsPage(state) {
  const node=el('section',null,'settingsPage');
  node.append(el('h1','Настройки'));
  if(!state.id || !state.active){askLogin(node,state);if(state.id)node.append(action('Удалить аккаунт',()=>deleteAccount(state)));return {node,title:'Настройки'};}
  const grid=el('div',null,'settingsGrid'), menu=el('aside'), body=el('section',null,'editor settingBody');
  const jump=el('select',null,'settingsJump');
  jump.setAttribute('aria-label','Раздел настроек');
  const sections=new Map();
  jump.onchange=()=>sections.get(jump.value)?.click();
  grid.append(jump,menu,body);node.append(grid);
  const tabs=[
    ['Настройки профиля','Общее','Настройки приватности','Личная информация','Аватар и фон профиля'],
    ['Безопасность','Смена имени','Электронная почта','Смена пароля'],
    ['Оповещения и предпочтения','Оповещения','Метки','Рейтинги','Шапки работ','Чёрный список']
  ];
  let serial=0;
  async function show(name,tab){
    const token=++serial;
    jump.value=name;
    for(const b of menu.querySelectorAll('button')) b.setAttribute('aria-pressed',String(b===tab));
    const form=el('form'), output=el('output');
    output.setAttribute('role','status');
    body.replaceChildren(el('h2',name),form,output);
    const p=state.me, options=prefs();
    const field=(title,type,value='')=>{
      const label=el('label',title), input=el(type==='textarea'?'textarea':'input');
      if(type==='textarea'){input.rows=4;input.maxLength=500;}
      else { input.type=type;input.required=true; }
      input.value=value || '';
      label.append(input);form.append(label);return input;
    };
    function choice(title,checked,group='',value=''){
      const label=el('label',null,'choice'), input=el('input');
      input.type=group?'radio':'checkbox';input.name=group;input.value=value;input.checked=checked;
      label.append(input,document.createTextNode(title));form.append(label);return input;
    }
    const selected=key=>new FormData(form).get(key);
    const savePref=preferences=>persist({preferences});
    let submit;
    if(name==='Общее'){
      form.append(el('strong','Отношение к критике'));
      for(const [key,text] of Object.entries(critique)) choice(text,p.critique_policy===key,'policy',key);

      if(communityReady){
        const name=field('Отображаемое имя','text',p.display_name || '');
        name.required=false;name.maxLength=64;
        const privacy=choice('Закрыть книги, главы и записи профиля',p.is_private);
        form.append(el('p','Имя, аватар, описание и контакты останутся видны. Заявки находятся в кабинете.'));
        submit=async()=>{
          await community(state.id,'settings',{name:name.value,private:privacy.checked});
          p.is_private=privacy.checked;p.display_name=name.value.trim();
          await persist({critique_policy:selected('policy')});
        };
      }else submit=()=>persist({critique_policy:selected('policy')});
    }else if(name==='Настройки приватности'){
      const label=el('label','Кто видит подписки и подписчиков'),access=el('select');
      for(const [v,t] of [['public','Все'],['followers','Только подписчики'],['private','Только я']])access.add(new Option(t,v));
      access.value=p.subscriptions_visibility||'public';label.append(access);form.append(label);
      const hide=choice('Не показывать меня в списке прочитавших главы',p.hide_read_history);
      const ghost=choice('Скрывать мой статус в сети',p.hide_online_status);
      const values=choices61(form,p);
      submit=async()=>{
        const opts={...values(),visibility:access.value,hide_reads:hide.checked,hide_online:ghost.checked};
        state.me=await query(db.rpc('options61',{opts}));
      };
    }else if(name==='Личная информация'){
      form.append(el('p','Эти сведения видны в вашем публичном профиле.'));
      const bio=field('О себе · до 500 символов','textarea',p.bio),contacts=field('Контакты','textarea',p.contacts);
      submit=()=>persist({bio:bio.value.trim(),contacts:contacts.value.trim()});
    }else if(name==='Аватар и фон профиля'){
      form.append(el('p','Файлы доступны по публичной ссылке. Изображения обрезаются по центру.'),mediaControl(false,state),mediaControl(true,state));
    }else if(name==='Смена имени'){
      const nick=field('Новый никнейм','text',p.username);nick.maxLength=48;
      nick.autocapitalize='none';nick.spellcheck=false;
      submit=async()=>{
        if(nick.value===p.username)return 'Имя не изменилось';
        const username=await available61(nick.value);
        try{await persist({username});nick.value=username;}
        catch(e){throw e.code==='23505'?Error(nickTaken61):e;}
      };
    }else if(name==='Электронная почта'){
      const email=field('Новый email','email');
      submit=async()=>{await query(db.auth.updateUser({email:email.value.trim()}));email.value='';return 'Проверьте новую и старую почту и подтвердите смену адреса.';};
    }else if(name==='Смена пароля'){
      const a=field('Новый пароль','password'),b=field('Подтвердите пароль','password');
      for(const item of [a,b]){item.minLength=6;item.autocomplete='new-password';}
      submit=async()=>{if(a.value!==b.value)throw Error('Пароли не совпадают');
        await query(db.auth.updateUser({password:a.value}));form.reset();return 'Пароль изменён';};
    }else if(name==='Оповещения'){
      const chapters=choice('Уведомлять о новых главах в подписках',options.notify_chapters);
      const replies=choice('Уведомлять об ответах на мои комментарии',options.notify_replies);
      submit=()=>savePref({notify_chapters:chapters.checked,notify_replies:replies.checked});
    }else if(name==='Шапки работ'){
      const compact=choice('Компактный вид только с обложкой и названием',options.compact_headers,'view','compact');
      choice('Полные шапки с описанием и метками',!options.compact_headers,'view','full');
      submit=()=>savePref({compact_headers:compact.checked});
    }else if(name==='Чёрный список'){
      if(!options.blacklist_users.length)form.append(empty('Нет заблокированных читателей'));
      for(const id of options.blacklist_users){
        const row=el('div',null,'row');
        const p=await query(db.rpc('visible_profile',{person:id}));
        if(token!==serial)return;
        row.append(p?identity(id,p):el('span','Профиль недоступен'),action('Разблокировать',async()=>{
          await setBlock(id,false);await show(name,tab);
        }));
        form.append(row);
      }
    }else{
      const tags=name==='Метки',key=tags?'hidden_tags':'hidden_ratings';
      const values=tags?[...new Set([...options[key],...(await all(()=>table('books').select('genres').order('id'))).flatMap(b=>b.genres.map(fold))])].sort():['G','PG-13','R','NC-17','NC-21'];
      form.append(el('p',values.length?'Отметьте то, что хотите скрыть из общей ленты.':'Пока нет меток'));
      const inputs=values.map(v=>choice(v,options[key].includes(v),'',v));
      submit=()=>savePref({[key]:inputs.filter(i=>i.checked).map(i=>i.value)});
    }
    if(!submit)return;
    const save=el('button','Сохранить','button');form.append(save);
    form.onsubmit=async e=>{
      e.preventDefault();if(save.disabled)return;
      save.disabled=true;output.textContent='';
      try{output.textContent=await submit() || 'Изменения сохранены';}
      catch(e){output.textContent=e.message;}
      finally{save.disabled=false;}
    };
  }
  for(const [heading,...labels] of tabs){
    menu.append(el('small',heading));
    const group=el('optgroup');group.label=heading;
    for(const name of labels) {
      const tab=action(name,t=>show(name,t));
      sections.set(name,tab);
      menu.append(tab);
      group.append(new Option(name,name));
    }
    jump.append(group);
  }
  const remove=action('Удалить аккаунт',()=>deleteAccount(state));
  remove.className='danger';menu.append(remove);
  menu.querySelector('button').click();
  return {node,title:'Настройки'};
}

async function home() {
  const [catalog,chapters] = await Promise.all([
    all(() => recent(table('books').select('*'))),
    all(() => recent(published(communityReady?'id,author_id,book_id,title,number,created_at':'id,book_id,title,number,created_at').not('book_id','is',null)))
  ]);
  const options=prefs();
  const books=catalog.filter(b=>!options.hidden_ratings.includes(b.rating || 'PG-13') &&
    !(b.genres || []).some(tag=>options.hidden_tags.includes(fold(tag))));
  const byBook = new Map(catalog.map(b => [b.id,b]));
  const byId = new Map();
  for (const c of chapters) {
    c.books = byBook.get(c.book_id);
    byId.set(c.id,c);
  }
  const node = $('#welcome').content.cloneNode(true);
  for (const [key,label] of [['recentChapters','Продолжить чтение'],['bookmarks','Закладки']]) {
    const rows = storedIds(key).map(id => byId.get(id)).filter(Boolean);
    if (!rows.length) continue;
    const block = el('details');
    block.open = key === 'recentChapters';
    block.append(el('summary',label),list(rows));
    node.append(block);
  }
  if(communityReady)await showcase(node,books,chapters);
  const heading = el('h2','Книги и переводы');
  heading.id = 'shelf';
  const controls = el('div',null,'tools');
  let status = '';
  const tabs = new Map();
  for (const [value,label] of [['','Все'],['in_progress','В процессе'],['completed','Законченные работы'],['frozen','Замороженные']]) {
    const tab = button(label,() => { status = value; render(); });
    tabs.set(value,tab);
    controls.append(tab);
  }
  const genre = el('select');
  genre.setAttribute('aria-label','Жанр');
  genre.add(new Option('Все жанры',''));
  const tags = b => (b.genres || []).map(fold).filter(Boolean);
  for (const tag of [...new Set(books.flatMap(tags))].sort((a,b) => a.localeCompare(b,'ru')))
    genre.add(new Option(tag,tag));
  const search = el('input');
  search.type = 'search';
  search.placeholder = 'Название книги или главы';
  search.setAttribute('aria-label',search.placeholder);
  controls.append(genre,search);
  const results = el('div');
  results.setAttribute('aria-live','polite');
  node.append(heading,controls,results);
  function render() {
    for (const [value,tab] of tabs) tab.setAttribute('aria-pressed',String(status === value));
    const q = fold(search.value);
    const eligible = books.filter(b => (!status || (b.status || 'in_progress') === status)
      && (!genre.value || tags(b).includes(genre.value)));
    const ids = new Set(eligible.map(b => b.id));
    const hits = chapters.filter(c => ids.has(c.book_id) && (!q || fold(c.title).includes(q)));
    const matches = new Set(hits.map(c => c.book_id));
    const grid = el('div',null,'grid');
    for (const book of eligible) {
      if (q && !matches.has(book.id) && !fold(book.title).includes(q)) continue;
      grid.append(renderBookCard(book,!options.compact_headers));
    }
    results.replaceChildren(grid.childElementCount ? grid : empty(books.length ? 'Ничего не найдено' : 'Здесь скоро появятся книги'));
    if (books.length && !grid.childElementCount) {
      results.firstChild.append(button('Сбросить фильтры',()=>{
        genre.value=search.value=status='';
        render();
        search.focus();
      }));
    }
    if ((q || !communityReady || status || genre.value) && (hits.length || (!q && eligible.length)))
      results.append(el('h2',q ? 'Найденные главы' : 'Свежие главы'),list(q ? hits : hits.slice(0,10)));
  }
  search.oninput = genre.onchange = render;
  render();
  return {node};
}
async function bookPage(slug) {
  const book = await query(table('books').select('*').eq('slug',slug).maybeSingle());
  if (!book) return missing();
  const node = el('article');
  const top = el('div',null,'detail');
  const info = el('div');
  info.append(link('← Все книги','#/'),el('h1',book.title),byline(book),renderBookMeta(book));
  info.append(credits62(book));
  top.append(cover(book),info);
  node.append(top,el('h2','Оглавление'),await contents61(await entries(book.id)));
  return {node,title:book.title};
}
function settings(body) {
  const tools = el('div',null,'tools');
  let size = Math.min(34,Math.max(14,Number(read('fontSize',20)) || 20));
  const family = el('select');
  family.setAttribute('aria-label','Гарнитура');
  for (const face of ['Lora','Inter','Georgia']) family.add(new Option(face,face));
  family.value = read('fontFamily','Lora');
  if (!family.value) family.value = 'Lora';
  const spacing = el('select');
  spacing.setAttribute('aria-label','Межстрочный интервал');
  for (const value of ['1.4','1.6','1.8','2','2.2'])
    spacing.add(new Option('Интервал ' + value,value));
  spacing.value = read('spacing','1.8');
  if (!spacing.value) spacing.value = '1.8';
  const display = el('span');
  const less=button('A−',()=>update(-2)), more=button('A+',()=>update(2));
  less.setAttribute('aria-label','Уменьшить шрифт');
  more.setAttribute('aria-label','Увеличить шрифт');
  display.setAttribute('aria-live','polite');
  function update(delta) {
    size = Math.min(34,Math.max(14,size + delta));
    less.disabled=size<=14;more.disabled=size>=34;
    display.textContent = size + ' px';
    requestAnimationFrame(readingProgress);
    body.style.fontFamily = family.value === 'Lora' ? 'var(--serif)' :
      family.value === 'Inter' ? 'Inter,sans-serif' : 'Georgia,serif';
    save('fontFamily',family.value);
    body.style.fontSize = size + 'px';
    body.style.lineHeight = spacing.value;
    save('fontSize',size);
    save('spacing',spacing.value);
  }
  family.onchange = spacing.onchange = () => update(0);
  tools.append(less,display,more,spacing,family);
  update(0);
  return tools;
}
const emojis = {like:'👍',heart:'❤️',fire:'🔥',cry:'😢',broken_heart:'💔',wow:'😮'};
let visitor = {}, bellVersion = 0;

function protectReader() {
  const obscure=value=>$('#chapter-content')?.classList.toggle('obscured',value);
  const editable=e=>e.target.closest?.('input,textarea,select,button,[contenteditable=true],dialog');
  for(const type of ['contextmenu','copy','cut','dragstart']){
    document.addEventListener(type,e=>{
      const body=$('#chapter-content');
      if(!body || editable(e))return;
      if(body.contains(e.target) || (['copy','cut'].includes(type) && body.contains(getSelection()?.anchorNode))){
        e.preventDefault();
        if(type!=='dragstart')toast('Поделитесь ссылкой на главу вместо копирования текста.');
      }
    },true);
  }
  document.addEventListener('keydown',e=>{
    const body=$('#chapter-content');
    if(!body || editable(e) || !(e.ctrlKey||e.metaKey))return;
    if(!body.contains(e.target) && ![document.body,page,document.documentElement].includes(e.target))return;
    if((/^Key[SPCU]$/.test(e.code)||/^[spcu]$/i.test(e.key)) &&
      !(e.code==='KeyC' && !getSelection()?.isCollapsed && !body.contains(getSelection().anchorNode))){
      e.preventDefault();if(!e.repeat)toast('Поделитесь ссылкой на главу.');
    }
  },true);
  window.addEventListener('blur',() => obscure(true));
  window.addEventListener('focus',() => obscure(false));
  window.addEventListener('pageshow',() => obscure(document.hidden || !document.hasFocus()));
  document.addEventListener('pointerdown',() => {
    if (!document.hidden && document.hasFocus()) obscure(false);
  });
  document.addEventListener('visibilitychange',() => obscure(document.hidden || !document.hasFocus()));
}
function paragraph(text) {
  if(text==='***'){
    const divider=el('div',null,'scene-divider');
    divider.append(el('span','❖'));
    return divider;
  }
  // Никакой HTML не интерпретируется. В документ попадают только текстовые узлы.
  const p=el('p');
  let offset=0;
  for(const match of text.matchAll(/\*\*([^*]+)\*\*|\*([^*]+)\*/g)){
    p.append(document.createTextNode(text.slice(offset,match.index)),
      el(match[1]?'strong':'em',match[1] || match[2]));
    offset=match.index+match[0].length;
  }
  p.append(document.createTextNode(text.slice(offset)));
  return p;
}
function readingProgress(){
  const body=$('#chapter-content'), line=$('#reading-progress');
  if(!body || !line)return;
  const rect=body.getBoundingClientRect();
  const fraction=rect.bottom<=innerHeight ? 1 : Math.max(0,-rect.top/Math.max(1,rect.height-innerHeight));
  line.style.transform='scaleX('+fraction+')';
  $('#to-top').hidden=scrollY<250;
}
function chapterHeader(node,item,items){
  const words=item.content.match(/[\p{L}\p{N}]+(?:[-’'][\p{L}\p{N}]+)*/gu)?.length || 0;
  const mark=el('div','© Ли Хайцин','watermark');
  mark.setAttribute('aria-hidden','true');
  const line=el('div');line.id='reading-progress';
  const up=button('Наверх ↑',()=>scrollTo({top:0,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'}));
  up.id='to-top';up.hidden=true;
  const jump=el('select',null,'chapterJump');
  jump.setAttribute('aria-label',item.book_id?'Перейти к главе':'Перейти к заметке');
  for(const row of items) jump.add(new Option((item.book_id?'Глава '+row.number+' · ':'')+row.title,chapterPath(row)));
  jump.value=chapterPath(item);
  jump.onchange=()=>location.hash=jump.value;
  node.append(el('small',(item.book_id?' · ~':'~')+Math.max(1,Math.ceil(words/200))+' мин чтения'),jump,mark,line,up);
}
function exportChapter(row,format){
  const {id,book_id,number,title,content,is_published,created_at,updated_at}=row;
  const json=format==='json';
  const notes=row.translator_notes || '';
  const text=json?JSON.stringify({id,book_id,number,title,content,translator_notes:notes,is_published,created_at,updated_at},null,2)
    :title+'\n\n'+content+(notes?'\n\nПримечания переводчика\n'+notes:'');
  download('chapter-'+number+'-'+id+'.'+format,text,json?'application/json':'text/plain');
}
function action(label,fn) {
  const control = button(label,async () => {
    control.disabled = true;
    try { await fn(control); }
    catch (error) { toast(error.message || 'Не удалось сохранить изменения'); }
    finally { control.disabled = false; }
  });
  return control;
}
const nickTaken61='Этот никнейм уже занят, выберите другой';
async function available61(value){
  const nick=value.trim().toLowerCase();
  if(!/^[a-z0-9_]{3,48}$/.test(nick))throw Error('Никнейм должен содержать 3–48 символов a–z, 0–9 или _');
  if(!await query(db.rpc('nick_free61',{nick})))throw Error(nickTaken61);
  return nick;
}
function person61(p){
  const item=el('div',null,'person61'),a=identity(p.id,p);
  a.append(el('small','@'+p.username));
  item.append(a);
  return item;
}
function popup61(title){
  const dialog=el('dialog',null,'social61'),body=el('div');
  dialog.setAttribute('aria-label',title);
  const close=button('Закрыть',()=>dialog.close());
  dialog.append(close,el('h2',title),body);
  dialog.onclose=()=>dialog.remove();
  dialog.onclick=e=>{if(e.target.closest('a'))dialog.close();};
  document.body.append(dialog);dialog.showModal();
  return body;
}
function readButton61(id,total){
  const b=action('Прочитано: '+total,async()=>{
    const result=await query(db.rpc('readers61',{cid:id}));
    if(!result)throw Error('Глава недоступна');
    if(!b.isConnected)return;
    const body=popup61('Прочитано: '+result.total);
    for(const uid of result.ids)if(people.has(uid))body.append(person61(people.get(uid)));
    if(result.hidden_count)body.append(el('p','и ещё '+result.hidden_count+' читателей'));
    if(!result.total)body.append(empty('Пока нет отметок'));
  });
  b.className='count61';return b;
}
async function contents61(items){
  const counts=new Map();
  for(let i=0;i<items.length;i+=400){
    const ids=items.slice(i,i+400).map(x=>x.id);
    try{for(const r of await query(db.rpc('counts61',{ids})))counts.set(r.chapter_id,r.total);}
    catch{toast('Не удалось получить число прочитавших');break;}
  }
  return list(items,false,counts);
}
let readObserver61;
function track61(){
  const marker=$('#end61');
  if(!marker)return;
  const id=marker.dataset.id;
  window.__chapterMarkedRead??=Object.create(null);
  if(window.__chapterMarkedRead[id])return;
  const observer=readObserver61=new IntersectionObserver(entries=>{
    if(!marker.isConnected||document.hidden||!entries.some(e=>e.isIntersecting)||window.__chapterMarkedRead[id])return;
    window.__chapterMarkedRead[id]=true;
    observer.disconnect();
    query(db.rpc('mark61',{cid:id})).then(r=>{
      if(marker.isConnected && r)marker.replaceChildren(readButton61(id,r.total));
    }).catch(()=>toast('Не удалось отметить прочтение. Обновите страницу для повторной попытки.'));
  });
  observer.observe(marker);
}
document.addEventListener('visibilitychange',()=>{
  if(page && !document.hidden){readObserver61?.disconnect();track61();}
});
function loginDialog() {
  if (previewOnly) return toast('Вход доступен после подключения Supabase');
  $('#authDialog').showModal();
}
function setupLogin() {
  const dialog = $('#authDialog'), form = $('#readerLogin');
  const message = $('#authMessage'), submit = $('#submitLogin');
  let registering = false;
  function mode(value) {
    registering = value;
    $('#nickname').hidden = !value;
    form.elements.username.required = value;
    form.elements.username.disabled = !value;
    form.elements.password.autocomplete = value ? 'new-password' : 'current-password';
    $('#authTitle').textContent = submit.textContent = value ? 'Зарегистрироваться' : 'Войти';
    $('#swapLogin').textContent = value ? 'Войти' : 'Регистрация';
    message.textContent = '';
  }
  $('#swapLogin').onclick = () => mode(!registering);
  $('#closeLogin').onclick = () => dialog.close();
  dialog.onclose = () => { form.reset(); mode(false); };
  $('#enter').onclick = async () => {
    if (!visitor.id) return loginDialog();
    const {error} = await db.auth.signOut({scope:'local'});
    if (error) toast(error.message);
  };
  form.onsubmit = async e => {
    e.preventDefault();
    const {email,password,username} = Object.fromEntries(new FormData(form));
    submit.disabled = $('#swapLogin').disabled = true;
    try {
      const nick=registering?await available61(username):null;
      const data = await query(registering ?
        db.auth.signUp({email,password,options:{data:{username:nick}}}) :
        db.auth.signInWithPassword({email,password}));
      if (data.session) dialog.close();
      else {
        mode(false);
        form.elements.password.value = '';
        message.textContent = 'Проверьте почту и подтвердите регистрацию.';
      }
    } catch (error) {
      message.textContent=error.message;
      if(registering && /database error saving new user|23505/i.test(error.message+' '+error.code)){
        try{await available61(username);}catch(e){if(e.message===nickTaken61)message.textContent=nickTaken61;}
      }
    }
    finally { submit.disabled = $('#swapLogin').disabled = false; }
  };
}
function closedPage(state) {
  const node = el('article',null,'narrow');
  node.append(el('h1','Профиль закрыт автором'));
  if (!state.id) node.append(button('Войти / Регистрация',loginDialog));
  else if (!state.active) node.append(empty('Доступ заблокирован'));
  else if (state.pending) node.append(empty('Ваш запрос отправлен.'),button('Проверить доступ',route));
  else node.append(action('Подать заявку',async () => {
    try { await query(table('access_requests').insert({user_id:state.id})); }
    catch (error) { if (error.code !== '23505') throw error; }
    await route();
  }));
  return {node,title:'Закрытый профиль'};
}
function subscriptions() {
  return all(() => db.rpc('my_subscriptions').order('title').order('book_id'));
}
async function updateBell() {
  const version = ++bellVersion;
  const bell = $('#bell');
  bell.hidden = !visitor.id || !visitor.allowed;
  if (bell.hidden) return;
  try {
    const [rows,replies] = await Promise.all([prefs().notify_chapters ? subscriptions() : [],unread()]);
    if (version !== bellVersion) return;
    const count = replies.length + rows.reduce((sum,row) => sum + Number(row.unread),0);
    bell.textContent = count ? '🔔 '+count : '🔔';
    bell.setAttribute('aria-label','Новых уведомлений: '+count);
  } catch { if (version === bellVersion) bell.textContent = '🔔 ?'; }
}
function subscriptionButton(bookId,following,userId,onRemove) {
  const label = () => following ? 'Отписаться' : 'Подписаться на книгу';
  return action(label(),async control => {
    const key = {user_id:userId,book_id:bookId};
    const request = table('subscriptions');
    await query(following ? request.delete().match(key) : request.insert(key));
    following = !following;
    control.textContent = label();
    if (!following) onRemove?.();
    updateBell();
  });
}
function messageBlock(row) {
  const block = el('article',null,'message');
  block.append(row.user_id?identity(row.user_id,row.profiles):el('strong',(row.guest_name||'Читатель')+' (гость)'),
    el('time',' · '+new Date(row.created_at).toLocaleString('ru-RU')),messageText64(row.content));
  return block;
}
function compose(kind,userId,chapterId,refresh,replyTo) {
  const form = el('form');
  const input = el('textarea');
  input.required = true;
  input.maxLength = 5000;
  input.rows = 4;
  input.placeholder = kind === 'reviews' ? 'Ваш отзыв' : 'Ваш комментарий';
  input.setAttribute('aria-label',input.placeholder);
  const submit = el('button',kind === 'reviews' ? 'Отправить на модерацию' : 'Отправить','button');
  const guest=kind==='comments'&&!userId?el('input'):null;
  if(guest){
    guest.placeholder='Ваше имя';guest.setAttribute('aria-label',guest.placeholder);
    guest.required=true;guest.maxLength=60;form.append(guest);
  }
  form.append(input,submit);
  if(kind==='comments')form.append(emojiPicker64(input));
  form.onsubmit = async e => {
    e.preventDefault();
    if(guest&&!guest.value.trim())return toast('Укажите имя');
    const content = input.value.trim();
    if (!content || submit.disabled) return;
    submit.disabled = input.readOnly = true;
    try {
      const row = guest?{guest_name:guest.value.trim(),content}:{user_id:userId,content};
      if (chapterId) row.chapter_id = chapterId;
      if (replyTo) row.reply_to=replyTo;
      await query(table(kind).insert(row));
      input.value = '';
      if (refresh) await refresh();
      else toast('Отзыв отправлен на модерацию');
    } catch (error) { toast(error.message); }
    finally { submit.disabled = input.readOnly = false; }
  };
  return form;
}
function askLogin(node,state) {
  if (!state.id) node.append(button('Войти / Регистрация',loginDialog));
  else if (!state.active) node.append(empty('Возможность публикации заблокирована'));
}
async function social(item,state) {
  const node = el('section',null,'social');
  const panel = el('div',null,'tools');
  const comments = el('div'),heading=el('h2','Комментарии');
  const mode=item.books?.comments_policy||'registered_only';
  async function refresh() {
    if(mode==='disabled')return;
    const rows = await all(() => recent(table('comments').select('*,profiles(username,avatar_url)')
      .eq('chapter_id',item.id).eq('is_hidden',false)));
    const visible=rows.filter(r=>!blocked(r.user_id));
    heading.textContent='Комментарии ('+visible.length+')';
    comments.replaceChildren(...visible.map(r=>replyBlock(r,visible,state,refresh)));
    if (!visible.length) comments.append(empty('Пока нет комментариев'));
  }
  const [sub] = await Promise.all([
    item.book_id && state.id ? query(table('subscriptions').select('book_id')
      .eq('user_id',state.id).eq('book_id',item.book_id).maybeSingle()) : null,
    refresh()
  ]);
  panel.append(panel62('chapter',item.id,state));
  if (item.book_id && state.active) panel.append(subscriptionButton(item.book_id,!!sub,state.id));
  if (item.book_id && !state.id) panel.append(button('Подписаться на книгу',loginDialog));
  node.append(panel,heading);
  if(mode==='disabled'){node.append(empty('Комментарии отключены автором'));return node;}
  if (!previewOnly) {
    const author=await query(db.rpc('visible_profile',{person:item.author_id||null})).catch(()=>null);
    if(author?.critique_policy) node.append(el('span','Критика · '+critique[author.critique_policy],'badge'));
  }
  if(state.active||(!state.id&&mode==='all'))node.append(compose('comments',state.id,item.id,refresh));
  else{
    if(!state.id)node.append(empty('Войдите, чтобы оставить комментарий'));
    askLogin(node,state);
  }
  node.append(comments);
  return node;
}
async function reviewsPage(state) {
  const node = el('article',null,'narrow social');
  node.append(el('h1','Отзывы'));
  if (state.active) node.append(compose('reviews',state.id));
  else askLogin(node,state);
  const rows = await all(() => recent(table('reviews').select('*,profiles(username,avatar_url)').eq('is_approved',true)));
  if (!rows.length) node.append(empty('Пока нет опубликованных отзывов'));
  for (const row of rows) node.append(messageBlock(row));
  return {node,title:'Отзывы'};
}
async function profilePage(state) {
  const node = el('article',null,'narrow');
  node.append(el('h1',state.username || 'Личный кабинет'));
  askLogin(node,state);
  if (!state.id) return {node,title:'Кабинет'};
  if (state.me) {
    const me={...state.me,online:state.active && !state.me.is_invisible};
    if(communityReady && state.active){
      node.replaceChildren();await universal(node,me,state);
      node.append(el('h2','Личный кабинет'),el('small','Только для вас'));
    }else node.replaceChildren(profileHeader(me),link('Настройки','#/settings','button'));
    const replies=await unread();
    if(replies.length){
      const box=el('section');
      box.append(el('h2','Ответы на комментарии'));
      for(const row of replies){
        const entry=link(null,chapterPath({id:row.chapter_id}),'row');
        const ref=communityReady?await query(table('comments').select('user_id').eq('id',row.id).maybeSingle()):null;
        if(ref)box.append(link(row.username,profilePath(ref.user_id),'credit'));
        entry.append(el('small',(ref?'':row.username+' · ')+row.title),el('span',row.content));
        box.append(entry);
      }
      box.append(action('Отметить прочитанными',async()=>{
        await query(db.rpc('read_replies',{reply_ids:replies.map(r=>r.id)}));
        box.remove(); updateBell();
      }));
      node.append(box);
    }
  }
  const historyRows = kind => all(() => recent(table(kind)
    .select('*,chapters!inner(title,books(title))').eq('user_id',state.id)));
  const [books,comments,reactions] = await Promise.all([
    subscriptions(),historyRows('comments'),historyRows('reactions')
  ]);
  node.append(el('h2','Подписки на книги'));
  if (!books.length) node.append(empty('Нет подписок'));
  for (const book of books) {
    const row = el('div',null,'row');
    row.append(link(book.title,bookPath(book)));
    if (prefs().notify_chapters && Number(book.unread)) row.append(el('small','Новых глав: '+book.unread));
    row.append(subscriptionButton(book.book_id,true,state.id,() => row.remove()));
    node.append(row);
  }
  for (const [label,rows] of [['Мои комментарии',comments],['Мои реакции',reactions]]) {
    node.append(el('h2',label));
    if (!rows.length) node.append(empty('Пока пусто'));
    for (const row of rows) {
      const entry = link(null,chapterPath({id:row.chapter_id}),'row');
      const caption = [row.chapters.books?.title,row.chapters.title].filter(Boolean).join(' · ');
      entry.append(el('small',caption),el('span',row.content ?? emojis[row.emoji]));
      node.append(entry);
    }
  }
  return {node,title:'Кабинет'};
}

async function reader(id,state) {
  if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id)) return missing();
  const item = await query(published('*,books(*)').eq('id',id).maybeSingle());
  if (!item) return missing();
  const items = await entries(item.book_id);
  const i = items.findIndex(row => row.id === item.id);
  if (i < 0) return missing();
  const book = item.books;
  const node = el('article',null,'narrow');
  if (book) node.append(el('small','Глава ' + (i+1) + ' из ' + items.length));
  chapterHeader(node,item,items);
  if(book){
    const sheet=el('details',null,'sheet64');
    sheet.append(el('summary','О работе · '+book.title),renderBookMeta(book));node.append(sheet);
  }
  const body = el('div',null,'prose');
  body.id = 'chapter-content';
  for(const [index,text] of item.content.split(/[\r\n\u2028\u2029]/).entries()){
    if(!text.trim())continue;
    const block=paragraph(text.trim());block.dataset.line=String(index);body.append(block);
  }
  const pager = el('nav',null,'pager');
  pager.setAttribute('aria-label','Навигация по текстам');
  if (i > 0) pager.append(link(book ? '← Предыдущая глава' : '← Предыдущая заметка',chapterPath(items[i-1])));
  pager.append(link(book ? 'Оглавление' : 'Все заметки',book ? bookPath(book) : '#/notes'));
  if (items[i+1]) pager.append(link(book ? 'Следующая глава →' : 'Следующая заметка →',chapterPath(items[i+1])));
  const tools = settings(body);
  if (book) tools.append(bookmark(item.id));
  if(book && eligible62(state,item.book_id,book.author_id))inlineBeta(tools,body,item,state);
  node.append(el('h1',item.title),byline(item),tools,body);
  if(book && !previewOnly){
    const end=el('div');end.id='end61';end.dataset.id=item.id;
    try{
      const data=await query(db.rpc('chapter_readers_count',{chapter_id:item.id}));
      if(data)end.append(readButton61(item.id,data.total));
    }catch{end.textContent='Счётчик временно недоступен';}
    node.append(end);
    if(item.is_published && book.show_wait_button!==false){
      const wait=el('div',null,'chapter-waiting');
      if(book.status==='completed')wait.append('Работа завершена ✓');
      else{
        const btn=button('⏳ Жду продолжения • …',()=>{});
        btn.className='button btn-waiting';btn.dataset.waitBook=item.book_id;
        wait.append(btn);
      }
      node.append(wait);
    }
  }
  if (item.translator_notes?.trim()) {
    const notes = el('details');
    notes.append(el('summary','Примечания переводчика'),el('p',item.translator_notes,'notes'));
    node.append(notes);
  }
  node.append(pager);
  if (book) {
    try { node.append(await social(item,state)); }
    catch (error) {
      console.error(error);
      node.append(empty('Обсуждение временно недоступно'),button('Повторить',route));
    }
  }
  return {node,title:item.title + (book ? ' · ' + book.title : ''),
    chapterId:book && item.id, bookId:item.book_id,
    key:book ? 'scroll:' + item.book_id + ':' + item.id : null};
}
function download(name,text,type) {
  const url = URL.createObjectURL(new Blob([text],{type:type+';charset=utf-8'}));
  const a = link('',url);
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url),60000);
}
function comparison(row) {
  const box = el('div',null,'comparison');
  function fragment(label,text) {
    const part = el('section');
    part.append(el('strong',label),el('p',text || 'Удалить фрагмент'));
    return part;
  }
  box.append(fragment('Было',row.original_fragment),el('span','→'),fragment('Стало',row.suggested_fragment));
  return box;
}
async function betaPage(state) {
  if (!state.editor) return missing();
  const node = el('article',null,'narrow editor');
  const menu = el('select'), area = el('section');
  const label = el('label','Книга и глава');
  menu.add(new Option('Выберите главу',''));
  label.append(menu);
  node.append(el('h1','Кабинет беты'),label,area);
  const chapters = await all(() => table('chapters')
    .select('id,book_id,number,title,is_published,books(title,author_id)').not('book_id','is',null)
    .order('book_id').order('number').order('id'));
  for (const c of chapters) {
    if(!eligible62(state,c.book_id,c.books?.author_id))continue;
    const caption = (c.books?.title || 'Без книги')+' · '+c.number+'. '+c.title+(c.is_published ? '' : ' (черновик)');
    menu.add(new Option(caption,c.id));
  }
  if (menu.options.length===1) area.append(empty('Глав для вычитки пока нет'));
  let current = '', dirty = false;
  menu.onchange = async () => {
    if (dirty && !confirm('Перейти к другой главе и сбросить неотправленную правку?')) {
      menu.value = current;
      return;
    }
    dirty = false;
    current = menu.value;
    area.replaceChildren();
    if (!current) return;
    menu.disabled = true;
    try {
      const chapter = await query(table('chapters').select('id,book_id,number,title,content,is_published,created_at,updated_at')
        .eq('id',current).not('book_id','is',null).single());
      const text = el('div',chapter.content,'betaText');
      text.tabIndex = 0;
      const saveText = button('Экспорт .txt',()=>exportChapter(chapter,'txt'));
      const form = el('form'), historyBox = el('section');
      function field(caption,maxLength) {
        const label = el('label',caption), input = el('textarea');
        input.maxLength = maxLength;
        input.rows = 4;
        label.append(input);
        form.append(label);
        return input;
      }
      const original = field('Исходный фрагмент',499999);
      original.required = true;
      const suggestion = field('Предложенный вариант (пусто — удалить фрагмент)',499999);
      const note = field('Комментарий',5000);
      const submit = el('button','Отправить правку','button');
      form.append(submit);
      form.oninput = () => { dirty = true; };
      const saveJSON=button('Экспорт .json',()=>exportChapter(chapter,'json'));
      area.append(el('h2',chapter.title),saveText,saveJSON,text,form,el('h2','Мои правки'),historyBox);
      async function refresh() {
        const names = {pending:'На рассмотрении',accepted:'Принята',rejected:'Отклонена'};
        const edits = await all(() => recent(table('beta_edits').select('*')
          .eq('beta_id',state.id).eq('chapter_id',chapter.id)));
        historyBox.replaceChildren();
        for (const edit of edits) {
          const line = el('details');
          line.append(el('summary',names[edit.status]+' · '+new Date(edit.created_at).toLocaleString('ru-RU')),
            comparison(edit),el('p',edit.comment,'notes'));
          historyBox.append(line);
        }
        if (!edits.length) historyBox.append(empty('Здесь появятся отправленные правки'));
      }
      form.onsubmit = async event => {
        event.preventDefault();
        if (submit.disabled) return;
        const source = chapter.content.includes(original.value) ? original.value :
          original.value.replaceAll('\n','\r\n');
        if (!chapter.content.includes(source)) return toast('Скопируйте точный фрагмент из главы');
        if (original.value === suggestion.value) return toast('Вариант совпадает с исходным текстом');
        if (!suggestion.value && !confirm('Предложить удаление фрагмента?')) return;
        submit.disabled = menu.disabled = true;
        form.inert = true;
        try {
          await query(table('beta_edits').insert({chapter_id:chapter.id,beta_id:state.id,
            original_fragment:source,suggested_fragment:suggestion.value,comment:note.value.trim()}));
          form.reset();
          dirty = false;
          toast('Правка отправлена');
          await refresh();
        } catch (error) { toast(error.message); }
        finally { form.inert = submit.disabled = menu.disabled = false; }
      };
      await refresh();
    } catch (error) {
      area.append(empty(error.message));
      if (!area.querySelector('form')) menu.value = current = '';
    } finally { menu.disabled = false; }
  };
  return {node,title:'Кабинет беты'};
}
const readAbout63=(person=null)=>query(db.rpc('read_about63',{person}));
function links63(value,strict=false){
  const list=el('ul');
  for(const raw of (value||'').split(/\r?\n/)){
    if(!raw.trim())continue;
    const match=raw.trim().match(/^([^:]+):\s*(https:\/\/\S+)$/i);
    try{
      if(!match||!match[1].trim())throw Error();
      const url=new URL(match[2]);
      if(url.protocol!=='https:'||url.username||url.password)throw Error();
      const li=el('li'),a=link(match[1].trim(),url.href);
      a.target='_blank';a.rel='noopener';li.append(a);list.append(li);
    }catch{
      if(strict)throw Error('Каждая ссылка должна иметь вид «Платформа: https://example.org»');
    }
  }
  return list;
}
function aboutContent63(out,data,main=false){
  if(!data)return;
  const title=data.about_title?.trim(),text=data.about_text?.trim(),links=links63(data.about_links);
  if(!main&&!title&&!text&&!links.childElementCount)return;
  out.classList.add('about63');
  out.append(el('h1',title||'Об авторе'));
  for(const block of (text||'').replace(/\r\n?/g,'\n').split(/\n(?:[ \t]*\n)+/)){
    if(block.trim())out.append(el('p',block.trim(),'aboutParagraph'));
  }
  if(links.childElementCount)out.append(links);
}
function aboutForm63(data,done){
  const form=el('form',null,'editor aboutForm63'),message=el('output');
  message.setAttribute('role','alert');
  const fields=[
    ['about_title','Заголовок',100,1],
    ['about_text','Основной текст',5000,8],
    ['about_links','Ссылки, по одной на строку',1000,3]
  ];
  for(const [key,name,max,rows] of fields){
    const label=el('label',name+' · до '+max),field=el(rows===1?'input':'textarea');
    field.name=key;field.value=data[key]||'';
    if(rows>1)field.rows=rows;
    if(key==='about_links')field.placeholder='Telegram: https://t.me/username';
    label.append(field);form.append(label);
  }
  const save=el('button','Сохранить','button');save.type='submit';
  form.append(save,message);
  form.onsubmit=async e=>{
    e.preventDefault();if(save.disabled)return;
    const changes={};message.textContent='';
    try{
      for(const [key,name,max] of fields){
        const value=form.elements.namedItem(key).value.trim();
        if(Array.from(value).length>max)throw Error(name+' — максимум '+max+' символов');
        changes[key]=value||null;
      }
      if(/[\r\n\u2028\u2029]/.test(changes.about_title||''))throw Error('Введите заголовок одной строкой');
      links63(changes.about_links,true);
      save.disabled=true;
      await query(table('profiles').update(changes).eq('id',data.id).select('id').single());
      await done();toast('Сохранено');
    }catch(err){message.textContent=err.message;toast(err.message);}
    finally{save.disabled=false;}
  };
  return form;
}
async function authorPage63(state){
  const original=()=>$('#about').content.cloneNode(true).querySelector('article');
  const data=previewOnly?null:await readAbout63().catch(()=>null);
  const custom=!!data?.about_text?.trim(),node=custom?el('article',null,'narrow'):original();
  if(custom)aboutContent63(node,data,true);
  if(state.id&&state.id===data?.id){
    node.prepend(button('✏️ Редактировать',()=>{
      const dialog=el('dialog',null,'aboutDialog63');
      const form=aboutForm63(data,async()=>{
        dialog.close();
        if(location.hash==='#/about')await route();
      });
      dialog.append(button('Закрыть',()=>dialog.close()),el('h2','Об авторе'),form);
      dialog.onclose=()=>dialog.remove();
      document.body.append(dialog);dialog.showModal();
    }));
    node.firstElementChild.className='editAbout63';
  }
  const title=data?.about_title?.trim();
  return {node,browserTitle:title?title+' — Ли Хайцин — Уютный домик':site};
}
async function resolve(hash,state) {
  if (hash === '#/beta' && state.editor) return betaPage(state);
  if (!state.allowed) return closedPage(state);
  if (hash === '#/people')return directory();
  if (hash === '#/settings') return settingsPage(state);
  if (hash.startsWith('#/user/')) return publicUser(hash.slice(7));
  if(hash.startsWith('#/profile/@')){
    const nick=decodeURIComponent(hash.slice(11)).toLowerCase();
    const p=[...people.values()].find(x=>x.username.toLowerCase()===nick);
    return p?publicUser(p.id):missing();
  }
  if (hash === '#/profile') return profilePage(state);
  if (hash === '#/reviews') return reviewsPage(state);
  if (hash === '#/') return home();
  if (hash === '#/portfolio') return portfolio();
  if (hash === '#/faq') return {title:'FAQ',node:$('#faq').content.cloneNode(true)};
  if (hash === '#/about') return authorPage63(state);
  if (hash === '#/notes') {
    const node = el('section');
    node.append(el('h1','Заметки'),list(await entries(null),true));
    return {node,title:'Заметки'};
  }
  const match = hash.match(/^#\/(book|chapter)\/([^/]+)$/);
  if (!match) return missing();
  let value;
  try { value = decodeURIComponent(match[2]); } catch { return missing(); }
  if (value.includes('\0')) return missing();
  return match[1] === 'book' ? bookPage(value) : reader(value,state);
}
function remember() {
  if (progressKey) save(progressKey,Math.round(scrollY));
}
function markHomeSection(shelf) {
  for(const a of document.querySelectorAll('header nav a[href="#/"]')){
    if(a.hasAttribute('data-shelf')===shelf)a.setAttribute('aria-current','page');
    else a.removeAttribute('aria-current');
  }
}
function scrollShelf() {
  markHomeSection(true);
  $('#shelf')?.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'});
}
async function route() {
  stopWaiting64?.();stopWaiting64=null;
  readObserver61?.disconnect();
  document.querySelectorAll('dialog.social61').forEach(d=>d.close());
  document.querySelectorAll('dialog.aboutDialog63').forEach(d=>d.close());
  const token = ++generation;
  remember();
  progressKey = null;
  const hash = location.hash || '#/';
  if (hash !== '#/') shelfRequested = false;
  page.setAttribute('aria-busy','true');
  page.replaceChildren(...Array.from({length:3},() => el('div',null,'skeleton')));
  scrollTo(0,0);
  try {
    table('profiles');
    const state = await query(db.rpc('reader_state'));
    if (token !== generation) return;
    if(!state.id)lastVisitor61=null;
    if(state.id && state.allowed){
      state.me=await query(db.rpc('my_settings'));
      if(token!==generation)return;
      if(state.active)await visit61(state.id);
    }
    state.teams=state.allowed&&!previewOnly?await loadTeams62().catch(e=>{toast(e.message);return [];}):[];
    if(token!==generation)return;
    state.editor=state.writer||!!(state.active&&state.teams.some(r=>r.beta_user_id===state.id));
    let directoryRows=null;
    if(state.allowed && !previewOnly){
      try{directoryRows=await all(()=>db.rpc('people6').order('username').order('id'));}
      catch(e){if(!['PGRST202','42883'].includes(e.code))console.warn('Справочник временно недоступен');}
    }
    if(token!==generation)return;
    communityReady=directoryRows!==null;
    people=new Map((directoryRows||[]).map(p=>[p.id,p]));
    document.querySelector('a[href="#/people"]').hidden=!communityReady;
    visitor = state;
    $('#portrait').hidden=$('#settingsLink').hidden=!state.me;
    $('#portrait').replaceChildren(...(state.me?[picture(state.me)]:[]));
    $('#enter').textContent = state.id ? 'Выйти' : 'Войти / Регистрация';
    $('#authorLink').hidden = !state.writer;
    $('#betaLink').hidden = !state.editor;
    $('#profileLink').hidden = !state.id || !state.allowed;
    updateBell();
    const result = await resolve(hash,state);
    if (token !== generation) return;
    document.title = result.browserTitle||site;
    page.replaceChildren(result.node);track61();startWaiting64(state);
    requestAnimationFrame(readingProgress);
    if (!document.hasFocus()) $('#chapter-content')?.classList.add('obscured');
    if (state.id && result.bookId) {
      query(db.rpc('mark_book_seen',{book:result.bookId})).then(updateBell)
        .catch(() => toast('Не удалось обновить уведомления'));
    }
    page.focus({preventScroll:true});
    for (const a of document.querySelectorAll('header nav a, #more a[href^="#/"]')) {
      a.removeAttribute('aria-current');
      if (a.hasAttribute('data-shelf') ? hash.startsWith('#/book/') || Boolean(result.bookId) : a.hash === hash)
        a.setAttribute('aria-current','page');
    }
    if (result.key) {
      const ids = storedIds('recentChapters').filter(id => id !== result.chapterId);
      save('recentChapters',JSON.stringify([result.chapterId,...ids].slice(0,10)));
      const y = Number(read(result.key,0)) || 0;
      scrollTo(0,y);
      progressKey = result.key;
      const initial = scrollY;
      document.fonts.ready.then(() => {
        if (token === generation && scrollY === initial) scrollTo(0,y);
      });
    }
    if (shelfRequested) scrollShelf();
  } catch (error) {
    if (token !== generation) return;
    console.error(error);
    document.title = site;
    const message = error.message?.startsWith('Укажите ') ? error.message : 'Не удалось загрузить данные';
    page.replaceChildren(empty(message),button('Повторить',route));
    toast(message);
  } finally {
    if (token === generation) {
      page.removeAttribute('aria-busy');
      shelfRequested = false;
    }
  }
}
if (page) {
history.scrollRestoration = 'manual';
document.addEventListener('click',event => {
  const a = event.target.closest('a[href="#/"]');
  if (!a || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  shelfRequested = a.hasAttribute('data-shelf');
  if (location.hash !== '#/') location.hash = '#/';
  else if (!page.hasAttribute('aria-busy')) {
    if (shelfRequested) scrollShelf();
    else {markHomeSection(false);scrollTo(0,0);}
    shelfRequested = false;
  }
});
let scrollTimer;
addEventListener('scroll',() => {
  clearTimeout(scrollTimer);
  scrollTimer = setTimeout(remember,150);
},{passive:true});
addEventListener('pagehide',remember);
addEventListener('hashchange',route);
protectReader();
addEventListener('scroll',readingProgress,{passive:true});
addEventListener('resize',readingProgress);
setupLogin();
const more = $('#more');
document.addEventListener('click',event => {
  if (!more.contains(event.target) || event.target.closest('.dropdown a,.dropdown button')) more.open=false;
});
document.addEventListener('keydown',e => { if(e.key==='Escape' && more.open){more.open=false;more.querySelector('summary').focus();} });
if (previewOnly) {
(() => {
  const books=[
    ['Луна над перевалом','关山月','moon','На северном перевале молодой страж встречает странника, который помнит его прежнее имя. Но с тех пор, как это имя высекли на могильной плите, прошло уже сто лет.'],
    ['Мэйхуа в снегу','雪中梅','plum','В каждую годовщину первой метели к окну лекаря прилетает белая птица. В этом году она принесла письмо.'],
    ['Лодка на закате','暮舟','boat','Последний паром отходит в сумерках. Перевозчик обещал дождаться друга и вот уже семь лет не покидает пристани.']
  ].map(([title,cn,slug,description],i)=>({id:String(i+1),title,cn,slug,description,art:i+1}));
  books.forEach((b,i) => {
    b.genres=[['уся'],['романтика'],['сянься']][i];
    if(i===2) b.completed_at='2026-12-19';
    b.status=i===2?'completed':'in_progress';
  });
  const chapters=[];
  function add(book,number,title,content) {
    const n=chapters.length+1;
    chapters.unshift({id:'12400000-1111-4444-8888-'+String(n).padStart(12,'0'),
      translator_notes:book && number===1 ? "Стража — часть ночи в традиционном китайском счёте времени." : null,book_id:book?.id??null,books:book,number,title,content,is_published:true,created_at:'2026-12-'+(18+n)+'T10:00:00Z'});
  }
  add(books[2],1,'Последний паром',`— Сколько стоит переправа?
— Одну историю.
Путник порылся за пазухой и вытащил две связки монет. Лодочник покачал головой.
— Историю, господин. Серебро на том берегу ни к чему.
Солнце уже коснулось воды. Тени от вёсел вытянулись до самого тростника.
— Хорошо, — сказал путник. — Расскажу тебе, как семь лет назад я опоздал на этот паром.`);
  add(books[1],1,'Белое крыло',`Лекарь услышал стук в окно, когда растирал в ступке сушёный имбирь.
— Опять ты? Входи, раз уж прилетела.
Птица ловко просочилась в щель между створками. На этот раз к её лапке была привязана красная нить.
Под нитью белел свёрнутый в трубочку листок.
«Не затворяй калитку. К рассвету буду дома».
Лекарь долго смотрел на знакомый почерк. Потом отложил пестик и пошёл расчищать дорожку.`);
  add(books[0],1,'Ночной дозор',`Луна над перевалом показалась только к третьей страже.
К этому времени чай в котелке выкипел наполовину, а молодой страж Лу Цин успел трижды пожалеть, что вызвался сменить старика Чэня.
Ветер шёл с севера. Он забирался под воротник, шевелил бумагу в окнах караульни и время от времени тихонько звонил в колокольчик у заставы.
На четвёртый звон Лу Цин поднял голову.
Колокольчик висел неподвижно.
Зато на дороге, ещё мгновение назад совершенно пустой, стоял человек в белом. С плеч его на камни осыпался рыхлый снег.
— Далеко ли до города? — спросил он.
— До рассвета не дойдёте. А ворота всё равно заперты.
Странник кивнул, словно именно этого ответа и ждал.
— Тогда позволишь погреться?
Лу Цин подвинул к огню вторую скамью. Только когда гость сел, он заметил, что от дороги до порога на снегу не осталось ни единого следа.
В котелке глухо булькнуло.
— Всё ещё кладёшь в чай сушёную грушу, А-Юань?
Щипцы выпали у Лу Цина из рук.
Сам он не знал, почему отозвался на чужое имя.`);
  add(books[0],2,'Старая застава',`— Мы встречались?
Странник обхватил ладонями чашку. На левом мизинце у него белел тонкий шрам.
— Здесь же. Ты сидел у окна и чинил мне плащ.
Лу Цин оглянулся. За спиной была глухая стена.
— В старой караульне окно выходило на восток, — негромко добавил гость.
Об этом Лу Цин знал от деда. Старая застава сгорела за сто лет до его рождения.
Снаружи снова зазвонил колокольчик.
На этот раз они оба встали.`);
  add(null,0,'Зачем в чае сушёная груша',`Мне хотелось, чтобы первой памятью о прошлой жизни стала какая-нибудь мелочь. Например, привычка добавлять в чай ломтик груши.
Её мог заметить только тот, кто много раз сидел рядом у огня.`);
  add(null,0,'Письмо читателям',`Добро пожаловать! Для знакомства с читалкой я оставила здесь три короткие вымышленные истории.
Попробуйте сменить тему и размер букв. Мне особенно нравится читать вечером на фоне цвета старой бумаги.`);
  window.demoTable=name=>{
    let rows=[...(name==='books'?books:name==='chapters'?chapters:[])];
    return {
      select(){return this},order(k){if(k==="number")rows.sort((a,b)=>a.number-b.number);return this},
      eq(k,v){rows=rows.filter(x=>x[k]===v);return this},
      is(k,v){return this.eq(k,v)},
      not(k,op,v){rows=rows.filter(x=>x[k]!==v);return this},
      range(a,b){return {data:rows.slice(a,b+1)}},
      limit(n){return this.range(0,n-1)},
      maybeSingle(){return {data:rows[0]}}
    };
  };
})();

  db = {rpc:() => ({data:{allowed:true,active:false}})};
  $('footer').prepend('Демоверсия · ');
  route();
} else try {
  table('profiles');
  let sessionId;
  db.auth.onAuthStateChange((event,session) => {
    const id = session?.user.id || null;
    if (id === sessionId) return;
    sessionId = id;
    setTimeout(() => {
      if (!location.hash || location.hash==='#') history.replaceState(null,'','#/');
      route();
    },0);
  });
  setInterval(() => {
    if (!document.hidden && visitor.id && visitor.allowed) {
      updateBell();

    }
  },60000);
} catch { route(); }
}

function loadTeams62(work){
  return all(()=>{
    const q=table('book_betas').select('id,book_id,beta_user_id,profiles!book_betas_beta_user_id_fkey(username)').order('created_at').order('id');
    return work?q.eq('book_id',work):q;
  });
}
function eligible62(state,id,owner){
  return state.active&&(state.writer||state.id===owner||state.teams.some(r=>r.book_id===id&&r.beta_user_id===state.id));
}
function credits62(b){
  const line=document.createDocumentFragment();
  const rows=(visitor.teams||[]).filter(r=>r.book_id===b.id&&r.profiles?.username);
  if(rows.length){
    const text=el('small','Бета: ','credit');
    rows.forEach(({profiles:p},i)=>text.append(i?', ':'',link('@'+p.username,'#/profile/@'+encodeURIComponent(p.username))));
    line.append(text);
  }
  return line;
}
function panel62(target_type,target_id,state){
  const box=el('div',null,'tools reacts62'),target={target_type,target_id};
  all(()=>table('content_reactions').select('reaction_key,user_id').match(target).order('id')).then(rows=>{
    for(const r of CHIBI_REACTIONS){
      const list=rows.filter(x=>x.reaction_key===r.key);
      let mine=list.some(x=>x.user_id===state.id),n=list.length;
      const b=action('',async()=>{
        if(!state.id)return loginDialog();
        if(!state.active)return toast('Реакции недоступны');
        const key={...target,reaction_key:r.key},q=table('content_reactions');
        await query((mine?q.delete().match({...key,user_id:state.id}):q.insert(key)).select('id').single());
        n+=mine?-1:1;mine=!mine;paint();
      });
      function paint(){
        b.title=r.label;b.setAttribute('aria-label',r.label+' · '+n);
        b.setAttribute('aria-pressed',String(mine));b.replaceChildren(icon61(r.key),String(n));
      }
      paint();box.append(b);
    }
  }).catch(e=>box.textContent=e.message);
  return box;
}
