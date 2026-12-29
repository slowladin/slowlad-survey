import {piece} from './pieces.js';
const $=id=>document.getElementById(id);
const paths={
 help:'<circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 1 1 4 2.8c-1 .4-1 1-1 2M12 17v.1"/>',
 net:'<rect x="5" y="5" width="14" height="14" rx="3"/><rect x="9" y="9" width="6" height="6" rx="1"/><path d="M9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3"/>',
 user:'<circle cx="12" cy="8" r="4"/><path d="M4 20c0-8 16-8 16 0"/>',
 plus:'<path d="M5 12h14M12 5v14"/>',x:'<path d="M6 6l12 12M6 18L18 6"/>',
 flip:'<path d="M4 8a9 9 0 0 1 16-1l1 2m0-5v5h-5M20 16a9 9 0 0 1-16 1l-1-2m0 5v-5h5"/>',
 undo:'<path d="M9 5L3 11l6 6M4 11h10q7 0 7 8"/>',
 save:'<path d="M12 3v12m-5-5 5 5 5-5M4 15v4q0 2 2 2h12q2 0 2-2v-4"/>',
 flag:'<path d="M5 21V4m0 0c5-5 10 5 15 0v10c-5 5-10-5-15 0"/>',
 shuffle:'<path d="M3 6h3c6 0 6 12 12 12h3m-4-4 4 4-4 4M3 18h3q2 0 4-3m4-6q2-3 4-3h3m-4-4 4 4-4 4"/>'
};
const svg=n=>'<svg aria-hidden="true" viewBox="0 0 24 24">'+paths[n]+'</svg>';
document.querySelectorAll('[data-i]').forEach(x=>x.innerHTML=svg(x.dataset.i));
$('logo').innerHTML=piece('n');
$('white').innerHTML=piece('K');$('black').innerHTML=piece('k');
let game,busy=false,flipped=false,selected='',timer,drag;
const names={k:'король',q:'ферзь',p:'пешка',n:'конь',b:'слон',r:'ладья'};
const ends={checkmate:'Мат',stalemate:'Пат',insufficient_material:'Недостаточно материала',threefold:'Троекратное повторение',fifty:'Правило 50 ходов',context:'Предел контекста',resignation:'Вы сдались',illegal:'Недопустимый ход модели'};
const over=()=>game.result!=='*';
const canPlay=()=>game && !busy && game.humanTurn && !over();
const playerPiece=s=>game.pieces[s] && (game.pieces[s]===game.pieces[s].toUpperCase())===(game.side==='white');
function announce(text){$('notice').textContent=text;$('notice').hidden=false}
function empty(text,sub){
 return '<div class="empty"><div class="mini">'+'<i></i>'.repeat(9)+'</div><b>'+text+'</b><p>'+sub+'</p></div>'
}
function player(id,human){
 const mark=human?'user':'net',black=(game.side==='white')!==human;
 const tag=!over()&&game.humanTurn===human?'<span class="active-side">'+(human?'Ваш ход':'Ход модели')+'</span>':'';
 $(id).innerHTML='<div class="identity"><span class="avatar '+(black?'black ':'')+(human?'':'bot')+'" data-i="'+mark+'">'+svg(mark)+'</span><strong></strong></div>'+tag;
 $(id).querySelector('strong').textContent=human?'Вы':game.model.name;
}
function drawBoard(){
 const board=$('board'),last=game.moves.at(-1)?.uci||'';
 const focus=document.activeElement?.dataset.sq;
 const reverse=(game.side==='black')!==flipped;
 player('north',flipped);player('south',!flipped);
 board.replaceChildren();
 for(let i=0;i<64;i++){
  const j=reverse?63-i:i, f='abcdefgh'[j%8],r=8-Math.floor(j/8),sq=f+r,v=game.pieces[sq];
  const target=selected && game.legal.some(m=>m.startsWith(selected+sq));
  const el=document.createElement('button'); el.dataset.sq=sq;
  el.className='sq'+((j%8+Math.floor(j/8))%2?' deep':'')+
    (last.slice(0,2)===sq||last.slice(2,4)===sq?' last':'')+(sq===selected?' selected':'')+
    (game.check===sq?' check':'')+(target?(v?' take':' move'):'')+
    (canPlay()&&(playerPiece(sq)||target)?' can':'');
  el.setAttribute('aria-label',sq+(v?' '+(v===v.toUpperCase()?'белые ':'чёрные ')+names[v.toLowerCase()]:''));
  el.setAttribute('aria-pressed',String(selected===sq));
  el.innerHTML=(i%8===0?'<span class="coord rank">'+r+'</span>':'')+
    (i>=56?'<span class="coord file">'+f+'</span>':'')+(v?piece(v):'');
  board.append(el);
  if(focus===sq)el.focus({preventScroll:true});
 }
}
function drawPanel(){
 const done=over(), won=(game.side==='white')===(game.result==='1-0');
 $('turn').textContent=done?(game.result==='1/2-1/2'?'Ничья':won?'Вы победили':'Победа модели'):
  game.humanTurn?(game.check?'Шах · ваш ход':'Ваш ход'):'Модель думает…';
 $('pulse').className='pulse'+(!game.humanTurn&&!done?' wait':'');
 $('side').textContent=done?(ends[game.reason]||game.reason):'Вы играете '+(game.side==='white'?'белыми':'чёрными');
 $('mode').textContent=done?game.result:game.mode==='strict'?'Строгий режим':'С фильтром';
 $('model').textContent=game.model.name;
 $('source').textContent='Обучена с нуля · 1 млрд токенов';
 $('filterLabel').textContent=game.mode==='strict'?'Ошибки':'Замены';
 $('invalid').textContent=game.invalid+' / '+game.calls;
 $('invalid').className=game.invalid?'bad':'';
 const moves=game.moves,h=$('history');
 let html='';
 for(let i=0;i<moves.length;i+=2){
  html+='<div class="moveRow"><span>'+(i/2+1)+'.</span>';
  for(const n of [i,i+1])html+='<b class="'+(n===moves.length-1?'hot':'')+'">'+(moves[n]?.san||'')+'</b>';
  html+='</div>';
 }
 if(done)html+='<div class="endnote">'+game.result+' · '+(ends[game.reason]||'Конец игры')+'</div>';
 h.innerHTML=html||empty('Начало партии','Выберите фигуру на доске<br>и укажите поле для хода.');
 h.scrollTop=h.scrollHeight;
 const pr=game.last;
 if(pr){
   const lines=pr.options.map(o=>{
    const pc=100*o.probability;
    const label=(o.san||o.uci).replaceAll('<','&lt;').replaceAll('>','&gt;');
    return '<div class="pred'+(o.legal?'':' bad')+'"><b>'+label+'</b><i><span style="width:'+pc+'%"></span></i><strong>'+pc.toFixed(1).replace('.',',')+'%</strong></div>';
   });
   const actual=moves[pr.ply-1]?.san;
   $('scores').innerHTML='<div class="scores"><strong>'+(actual?'Модель сыграла '+actual:'Ход модели недопустим')+
     '</strong>'+lines.join('')+'<p class="muted">'+(pr.raw_legal?'Первый вариант допустим.':actual?
      'Ход заменён. Сыгран вариант № '+pr.played_rank+'.':'Недопустимый ход засчитан как поражение.')+
     ' Показаны три самых вероятных варианта до фильтрации.</p></div>';
 }else $('scores').innerHTML=empty('Пока нет прогноза','Здесь появятся варианты модели<br>после её первого хода.');
 $('undo').disabled=busy||moves.length<(game.side==='white'?1:2);
 $('resign').disabled=busy||done;
 $('new').disabled=busy;
 $('pgn').classList.toggle('disabled',!moves.length&&!done);
}
function cancelDrag(){
 if(!drag)return;
 drag.ghost?.remove();drag.el.classList.remove('dragging');
 document.querySelectorAll('.sq.target').forEach(el=>el.classList.remove('target'));drag=null
}
function render(){
 cancelDrag();drawBoard();drawPanel();clearTimeout(timer);
 if(!over()&&!game.humanTurn&&!busy)timer=setTimeout(()=>act('bot'),360)
}
import {MODEL} from "./weights.mjs";
import {Match} from "./match.mjs";
const worker=new Worker(new URL("./worker.mjs",import.meta.url),{type:"module"});
const descriptor={name:"SlowKnight 01",detail:"1 млрд токенов",sha256:MODEL.sha};
let match=new Match(descriptor), ready=false, pending=null, pg="", jsfile="";
const discard=url=>{if(url)URL.revokeObjectURL(url)};
function links(){
  discard(pg);discard(jsfile);
  pg=URL.createObjectURL(new Blob([match.board.pgn()],{type:"application/x-chess-pgn"}));
  jsfile=URL.createObjectURL(new Blob([JSON.stringify({...game,predictions:match.log},null,2)],{type:"application/json"}));
  document.querySelectorAll("a[download='ChessLab.pgn']").forEach(a=>a.href=pg);
  $("json").href=jsfile;
}
function failure(){
  ready=false;busy=true;clearTimeout(timer);
  if(pending){pending.reject(Error("Model"));pending=null;}
  $("progress").hidden=true;
  $("turn").textContent="Ошибка модели";
  document.body.classList.remove("loading");
  document.querySelectorAll(".active-side").forEach(tag=>tag.remove());
  $("retry").hidden=false;
  $("flip").disabled=$("new").disabled=$("resign").disabled=$("undo").disabled=true;
  announce("Не удалось запустить модель. Проверьте соединение и повторите загрузку.");
}
$("retry").onclick=()=>location.reload();
worker.onerror=failure;
worker.onmessage=({data})=>{
  if(data.failure){failure();return;}
  if(data.progress!==undefined){
    $("progress").value=data.progress;
    $("turn").textContent=data.progress===100?"Проверка модели…":"Загрузка модели · "+data.progress+"%";
    const tag=document.querySelector(".active-side");
    if(tag)tag.textContent=$("turn").textContent;
    return;
  }
  if(data.ready){
    ready=true;busy=false;document.body.classList.remove("loading");
    $("flip").disabled=false;
    $("turn").setAttribute("aria-live","polite");
    $("progress").hidden=true;
    $("notice").hidden=true;
    render();links();return;
  }
  if(pending&&data.choice){pending.resolve(data.choice);pending=null;}
};
function start(){
  game=match.view();busy=true;
  render();links();
  document.body.classList.add("loading");
  $("flip").disabled=true;
  $("turn").setAttribute("aria-live","off");
  document.querySelector(".active-side").textContent="Загрузка модели…";
  $("turn").textContent="Загрузка модели…";
  $("side").textContent="Размер модели · 46 МБ";
  worker.postMessage({load:true});
}
async function act(action,extra={}){
  if(!ready||busy)return;
  clearTimeout(timer);selected="";busy=true;drawPanel();
  try{
    if(action==="new"){
      match=new Match(descriptor,extra.side,extra.mode);flipped=false;tab(false);
    }else if(action==="undo"){
      match.undo();
    }else if(action==="resign"){
      match.resign();
    }else if(action==="play"&&match.human){
      match.step(extra.move);
    }else if(action==="bot"&&!match.human){
      const choice=await new Promise((resolve,reject)=>{
        pending={resolve,reject};
        worker.postMessage({moves:game.moves.map(m=>m.uci),legal:match.legal()});
      });
      match.answer(choice);
    }
    game=match.view();busy=false;
    $("notice").hidden=true;render();links();
  }catch{failure();}
}

function pick(sq){
 if(!canPlay()||!sq)return;
 const candidates=selected?game.legal.filter(m=>m.startsWith(selected+sq)):[];
 if(candidates.length>1){
   const promos=$('promos');promos.replaceChildren();
   for(const u of candidates){
    const b=document.createElement('button');b.value=u;b.setAttribute('aria-label',names[u[4]]);
    b.innerHTML=piece(game.side==='white'?u[4].toUpperCase():u[4]);promos.append(b)
   }
   show('promotion');return
 }
 if(candidates.length){act('play',{move:candidates[0]});return}
 selected=selected!==sq&&playerPiece(sq)?sq:'';drawBoard();
}
const at=(x,y)=>document.elementFromPoint(x,y)?.closest('.sq');
$('board').addEventListener('pointerdown',e=>{
 const el=e.target.closest('.sq');
 if(!canPlay()||!el||e.button!==0||!e.isPrimary)return;
 e.preventDefault();drag={el,sq:el.dataset.sq,x:e.clientX,y:e.clientY,id:e.pointerId};
 $('board').setPointerCapture(e.pointerId)
});
$('board').addEventListener('pointermove',e=>{
 if(!drag||drag.id!==e.pointerId||!playerPiece(drag.sq))return;
 if(!drag.ghost&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>6){
  const g=document.createElement('div');g.className='ghost';g.innerHTML=piece(game.pieces[drag.sq]);
  g.style.width=g.style.height=drag.el.offsetWidth+'px';document.body.append(g);drag.ghost=g;
  selected=drag.sq;drawBoard();drag.el=document.querySelector('[data-sq="'+selected+'"]');drag.el.classList.add('dragging')
 }
 if(drag.ghost){
  drag.ghost.style.left=e.clientX+'px';drag.ghost.style.top=e.clientY+'px';
  document.querySelector('.sq.target')?.classList.remove('target');
  at(e.clientX,e.clientY)?.classList.add('target');
 }
});
$('board').addEventListener('pointerup',e=>{
 if(!drag||drag.id!==e.pointerId)return;
 const dest=at(e.clientX,e.clientY)?.dataset.sq,origin=drag.sq,held=!!drag.ghost;
 cancelDrag();if(dest&&(held||dest===origin))pick(dest);else drawBoard()
});
$('board').addEventListener('pointercancel',cancelDrag);
$('board').addEventListener('click',e=>{if(e.detail===0)pick(e.target.closest('.sq')?.dataset.sq)});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!document.querySelector('dialog[open]')){selected='';cancelDrag();drawBoard()}});
function show(id){$(id).returnValue='';$(id).showModal()}
function tab(scores){
 $('tabScores').classList.toggle('active',scores);$('tabMoves').classList.toggle('active',!scores);
 $('scores').hidden=!scores;$('history').hidden=scores;
 if(!scores)$('history').scrollTop=$('history').scrollHeight;
}
$('tabScores').onclick=()=>tab(true);$('tabMoves').onclick=()=>tab(false);
$('flip').onclick=()=>{flipped=!flipped;selected='';drawBoard()};
$('undo').onclick=()=>act('undo');$('resign').onclick=()=>show('giveup');
$('about').onclick=()=>show('info');
$('new').onclick=()=>{
 const f=$('settings').querySelector('form');
 f.elements.color.value=game.side;f.elements.mode.value=game.mode;
 $('replace').hidden=!game.moves.length;show('settings')
};
$('settings').onclose=()=>{
 if($('settings').returnValue!=='start')return;
 const f=new FormData($('settings').querySelector('form'));
 let side=f.get('color');if(side==='random')side=Math.random()<.5?'white':'black';
 act('new',{side,mode:f.get('mode')})
};
$('giveup').onclose=()=>{if($('giveup').returnValue==='resign')act('resign')};
$('promotion').onclose=()=>{const move=$('promotion').returnValue;if(move.length===5)act('play',{move})};
start();
