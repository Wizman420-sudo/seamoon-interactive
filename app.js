'use strict';
const $=id=>document.getElementById(id),video=$('video');
const {nodes,ranges,initialState,available,complete,locked}=Story;
let state=initialState(),active=null,part=0,busy=false,epoch=0,transitioning=false;
function notice(text){$('notice').textContent=text;$('notice').hidden=!text;}
function drawHistory(){$('history').replaceChildren(...state.done.filter(x=>!['intro','hall'].includes(x)).map(x=>{const el=document.createElement('span');el.textContent=nodes[x].title;return el;}));}
function card(id,isLocked=false){const node=nodes[id],b=document.createElement('button');b.className='choice';b.disabled=isLocked;const img=document.createElement('img');img.src=`${node.image}.jpg`;img.alt='';const content=document.createElement('span');content.className='choice-body';const title=document.createElement('strong');title.textContent=node.title;const desc=document.createElement('small');desc.textContent=isLocked?node.lockedText:`${node.description} ${node.duration}`;content.append(title,desc);b.append(img,content);b.onclick=()=>startNode(id);return b;}
function showChoices(){
 if(state.place!=='start'&&!hasAccess()){showLocked();return;}
 $('playback').hidden=true;busy=false;active=null;video.controls=false;$('resume').hidden=true;notice('');
 const copy={lounge:['回到客厅','接下来，去哪里？','选择下一段，继续这次来访。'],hall:['来到走廊','想去哪个房间？','房间探索结束后，会回到这里继续选择。'],guest:['次卧里的选择','平板和拉布布，要踩吗？','也可以不踩，直接离开次卧。'],end:['本次来访结束','下次，换一条路线','重新开始，试试另一种选择。']}[state.place];
 [$('phase').textContent,$('title').textContent,$('hint').textContent]=copy;
 $('count').textContent=`已探索 ${state.done.filter(x=>['master','toilet','guest','dining','tea','fridge'].includes(x)).length} 处`;
 $('choices').replaceChildren(...available(state).map(x=>card(x)),...locked(state).map(x=>card(x,true)));drawHistory();
 if(state.place==='end'){const b=document.createElement('button');b.className='primary';b.textContent='再来一次';b.onclick=restart;$('choices').replaceChildren(b);}
 $('choices').querySelector('button:not(:disabled)')?.focus({preventScroll:true});
}
const gate = $('accessGate');
let access = null;
let accessRequest = null;
let playlist = [];

function hasAccess() {
  return access !== null;
}

function hideGate() {
  if (gate.open && typeof gate.close === 'function') gate.close();
  else gate.removeAttribute('open');
}

function openGate() {
  if (!gate.open) {
    if (typeof gate.showModal === 'function') gate.showModal();
    else gate.setAttribute('open', '');
  }
  $('gateError').textContent = '';
  $('visitCode').removeAttribute('aria-invalid');
  $('gateTitle').focus({preventScroll: true});
}

function showLocked() {
  active = null;
  busy = false;
  transitioning = false;
  access = null;
  ++epoch;
  video.pause();
  if (video.hasAttribute('src')) {
    video.removeAttribute('src');
    video.load();
  }
  $('playback').hidden = true;
  $('resume').hidden = true;
  notice('');
  $('phase').textContent = '开场试看结束';
  $('title').textContent = '解锁完整版';
  $('hint').textContent = '输入完整版密码后，就可以继续选择剧情。';
  $('count').textContent = '';
  $('visitCode').value = '';
  $('visitCode').removeAttribute('aria-invalid');
  $('gateError').textContent = '';
  const button = document.createElement('button');
  button.className = 'primary';
  button.textContent = '输入完整版密码';
  button.onclick = openGate;
  $('choices').replaceChildren(button);
  openGate();
}

function dismissGate() {
  ++epoch;
  accessRequest?.abort();
  hideGate();
  $('choices').querySelector('button')?.focus({preventScroll: true});
}
$('dismissGate').onclick = dismissGate;
gate.addEventListener('cancel', event => {
  event.preventDefault();
  dismissGate();
});

$('unlockForm').onsubmit = async event => {
  event.preventDefault();
  if (accessRequest) return;
  const input = $('visitCode');
  const error = $('gateError');
  if (!input.value.trim()) {
    error.textContent = '请输入完整版密码。';
    input.setAttribute('aria-invalid','true');
    input.focus();
    return;
  }
  const request = new AbortController();
  accessRequest = request;
  const timer = setTimeout(() => request.abort(), 25000);
  const token = epoch;
  const button = $('unlockVisit');
  button.disabled = true;
  button.textContent = '正在验证…';
  input.removeAttribute('aria-invalid');
  error.textContent = '';
  try {
    const grant = await VisitAccess.unlock(input.value.trim(), request.signal);
    if (epoch !== token) return;
    access = grant;
    input.value = '';
    hideGate();
    showChoices();
  } catch (reason) {
    if (epoch !== token) return;
    if (reason.code === 'password') {
      error.textContent = '密码不正确，请核对海月姐姐发给你的密码。';
      input.setAttribute('aria-invalid','true');
      input.select();
    } else {
      error.textContent = '暂时无法解锁，请检查网络后再试。';
    }
  } finally {
    clearTimeout(timer);
    if (accessRequest === request) {
      accessRequest = null;
      button.disabled = false;
      button.textContent = '解锁并继续';
    }
  }
};

function waitMetadata() {
  if (video.readyState >= 1) return Promise.resolve();
  return new Promise((resolve,reject) => {
    const cleanup = () => {
      clearTimeout(timer);
      video.removeEventListener('loadedmetadata', ready);
      video.removeEventListener('error', fail);
    };
    const ready = () => { cleanup(); resolve(); };
    const fail = () => { cleanup(); reject(new Error('media')); };
    const timer = setTimeout(fail, 25000);
    video.addEventListener('loadedmetadata', ready);
    video.addEventListener('error', fail);
  });
}

function durationOf(){return playlist.reduce((sum,clip)=>sum+clip.seconds,0);}
function offsetBefore(index){return playlist.slice(0,index).reduce((sum,clip)=>sum+clip.seconds,0);}
function formatTime(t){t=Math.max(0,Math.floor(t));return Math.floor(t/60)+':'+String(t%60).padStart(2,'0');}
let playRange = null;
let lastOffset = 0;
function updateProgress() {
  if (!active || !playRange || transitioning) return;
  const [first,last] = playRange;
  lastOffset = Math.max(0, Math.min(last - first, video.currentTime - first));
  const elapsed = offsetBefore(part) + lastOffset;
  const total = durationOf();
  $('seek').value = String(Math.round(elapsed / total * 1000));
  $('time').textContent = formatTime(elapsed) + ' / ' + formatTime(total);
  $('togglePlay').textContent = video.paused ? '播放' : '暂停';
  $('togglePlay').setAttribute('aria-label', $('togglePlay').textContent);
}

async function playPart(offset=0) {
  const token = ++epoch;
  const clip = playlist[part];
  const next = playlist[part + 1];
  VisitAccess.retain(access, clip, next);
  transitioning = true;
  playRange = null;
  lastOffset = offset;
  notice('正在加载片段…');
  $('resume').hidden = true;
  $('resume').textContent = '点击继续播放 ▶';
  $('playback').hidden = false;
  video.controls = false;
  try {
    const url = active === 'intro' ? 'https://seamoon-game-20260914.oss-cn-chengdu.aliyuncs.com/visit-intro-0e000beb84bf0e46.mp4' : await VisitAccess.media(access, clip);
    if (token !== epoch) return;
    if (video.getAttribute('src') !== url) {
      video.src = url;
      video.load();
    } else if (Math.abs(video.currentTime - offset) > 0.015 || video.ended) {
      video.currentTime = offset;
    }
    // Starting immediately preserves the user's tap for inline playback on iOS.
    const starting = offset === 0 ? video.play() : null;
    starting?.catch(() => {});
    await waitMetadata();
    if (token !== epoch) return;
    playRange = [0, clip.seconds];
    if (!starting) video.currentTime = offset;
    transitioning = false;
    updateProgress();
    await (starting || video.play());
    if (token === epoch) notice('');
  } catch (err) {
    if (token !== epoch) return;
    transitioning = false;
    if (err.name === 'NotAllowedError') { notice(''); }
    else {
      notice(active === 'intro' ? '试看加载失败，请检查网络后重试。' : '片段加载失败，请检查网络后重试。');
      $('resume').textContent = '重试播放 ▶';
    }
    $('resume').hidden = false;
  }
}

function finishPart() {
  if (!busy || !active || transitioning || !playRange) return;
  if (part + 1 < playlist.length) {
    video.pause();
    part++;
    void playPart();
    return;
  }
  const completed = active;
  active = null;
  busy = false;
  playRange = null;
  ++epoch;
  video.pause();
  state = complete(state, completed);
  if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(()=>{});
  if (video.webkitDisplayingFullscreen && video.webkitExitFullscreen) video.webkitExitFullscreen();
  showChoices();
}

video.addEventListener('timeupdate', updateProgress);
video.addEventListener('pause', updateProgress);
$('togglePlay').onclick = () => {
  if (!active || transitioning || !playRange) return;
  if (video.paused) video.play().catch(() => { $('resume').hidden = false; });
  else video.pause();
};
$('seek').oninput = () => {
  if (!active || transitioning) return;
  const total = durationOf();
  let offset = Math.min(total - 0.05, Number($('seek').value) / 1000 * total);
  let index = 0;
  while (index < playlist.length - 1 && offset >= playlist[index].seconds) {
    offset -= playlist[index++].seconds;
  }
  video.pause();
  part = index;
  void playPart(offset);
};
$('mute').onclick=()=>{video.muted=!video.muted;$('mute').textContent=video.muted?'取消静音':'静音';$('mute').setAttribute('aria-label',$('mute').textContent);};
$('fullscreen').onclick=()=>{const el=document.querySelector('.player-shell');if(document.fullscreenElement)document.exitFullscreen?.();else if(el.requestFullscreen)el.requestFullscreen().catch(()=>{});else video.webkitEnterFullscreen?.();};
function startNode(id) {
  if (busy || !available(state).includes(id)) throw new Error('当前路线不可选择');
  if (id !== 'intro' && !hasAccess()) throw new Error('请先输入完整版密码');
  const node = nodes[id];
  if (!node.files.length) {
    state = complete(state, id);
    showChoices();
    return;
  }
  playlist = id === 'intro'
    ? [{id:'intro', seconds:ranges.intro[1]}]
    : node.files.flatMap(file => access.scenes[file]);
  busy = true;
  active = id;
  part = 0;
  $('start').hidden = true;
  $('restart').hidden = false;
  $('choices').replaceChildren();
  $('phase').textContent = '正在播放';
  $('title').textContent = node.title;
  $('hint').textContent = id === 'intro'
    ? '看完 37 秒开场后，输入密码即可继续。'
    : '片段播放结束后，将出现下一步选择。';
  $('count').textContent = node.duration;
  void playPart();
}

video.addEventListener('ended', finishPart);
video.addEventListener('waiting', () => { if (busy) notice('正在缓冲…'); });
video.addEventListener('playing', () => {
  if (!active) return;
  notice('');
  $('resume').hidden = true;
  const next = playlist[part + 1];
  if (access && next) VisitAccess.media(access, next).catch(() => {});
});
video.addEventListener('error', () => {
  if (!busy) return;
  notice('片段加载失败，请检查网络后点击重试。');
  $('resume').textContent = '重试播放 ▶';
  $('resume').hidden = false;
});
$('resume').onclick = async () => {
  if (!active) return;
  if (video.error || video.readyState < 1 || !playRange) { void playPart(lastOffset); return; }
  try { await video.play(); }
  catch { notice('播放未能开始，请稍后重试。'); }
};

function restart() {
  ++epoch;
  hideGate();
  accessRequest?.abort();
  accessRequest = null;
  active = null;
  busy = transitioning = false;
  part = lastOffset = 0;
  playlist = [];
  playRange = null;
  video.pause();
  video.removeAttribute('src');
  video.load();
  VisitAccess.retain(access);
  access = null;
  state = initialState();
  $('visitCode').value = '';
  $('unlockVisit').disabled = false;
  $('unlockVisit').textContent = '解锁并继续';
  $('playback').hidden = true;
  $('resume').hidden = true;
  $('start').hidden = false;
  $('restart').hidden = true;
  notice('');
  $('choices').replaceChildren();
  $('history').replaceChildren();
  $('phase').textContent = '欢迎来访';
  $('title').textContent = '从门口开始';
  $('count').textContent = '约 14 分钟 · 多条路线';
  $('hint').textContent = '片段结束后，选择你想探索的地方。';
}
$('begin').onclick=()=>startNode('intro');$('restart').onclick=()=>{if(confirm('重新开始会清除本次探索路线。继续吗？'))restart();};
if(document.modelContext?.registerTool){for(const tool of [{name:'read_visit_state',description:'Read the current room, video and available branches.',inputSchema:{type:'object',properties:{},additionalProperties:false},annotations:{readOnlyHint:true},execute:()=>({active,place:state.place,completed:[...state.done],available:busy||(!hasAccess()&&state.place!=='start')?[]:available(state)})},{name:'start_visit_branch',description:'Start an available video or navigate between rooms using the same rules as the on-screen choices.',inputSchema:{type:'object',properties:{branch:{type:'string',enum:Object.keys(nodes)}},required:['branch'],additionalProperties:false},annotations:{readOnlyHint:false},execute:input=>{if(!input||typeof input.branch!=='string'||Object.keys(input).length!==1)throw new Error('Invalid branch input');startNode(input.branch);return {active,place:state.place,completed:[...state.done]};}}]){try{Promise.resolve(document.modelContext.registerTool(tool)).catch(()=>{});}catch{}}}
