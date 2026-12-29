import {tokenizer,verified} from "./bpe.mjs";
import {provenance} from "./ru-models.mjs";

const $=id=>document.getElementById(id);
const stage=()=>4000;
const millions=s=>(s*.065536).toLocaleString("ru-RU",{maximumFractionDigits:1})+" млн";
const votes=["left","tie","right"];
const titles=["Шахматы → текст","Только текст"];
const flip=()=>crypto.getRandomValues(new Uint8Array(1))[0]&1;
let order=flip(),open=false,history=[],index=-1,vocab,active=null,pool=null;
const workers=[];

function note(text,error=false,percent){
  $("status").classList.toggle("error",error);
  $("status").textContent=text;
  $("progress").hidden=percent==null;
  $("progress").value=percent||0;
}
function idle(){
  if(!vocab)return;
  note(pool?.step===stage()&&pool.ready?"Обе модели готовы. Текст и оценки остаются в этой вкладке.":
    "При первом сравнении загрузится около 325 МБ. Текст остаётся в браузере.");
}
function count(){
  if(!vocab)return;
  const limit=256-Number($("length").value),m=$("meter");
  try{
    const tokens=vocab.encode($("prompt").value);
    m.textContent=tokens.length+" / "+limit+" на ввод";
    m.classList.toggle("error",tokens.length>limit);
  }catch{m.textContent="Служебный токен";m.classList.add("error");}
}
function display(){
  const item=active?.item||history[index],busy=!!active,noItems=!history.length;
  $("mode").textContent=open?"Стороны раскрыты":"Слепое сравнение";
  $("position").textContent=item?((busy?"Генерация":"Пара "+(index+1)+" / "+history.length)
    +" · "+millions(item.step)+" · seed "+item.seed+" · T "+item.temp):"Пока нет ответов";
  $("source").hidden=!item;
  $("source").textContent=item?.prompt||"";
  for(let col=0;col<2;col++){
    $("name"+col).textContent=open?titles[order^col]:"Модель "+(col?"B":"A");
    $("answer"+col).textContent=item?(item.answers[col]||(busy&&!active.done[col]?"Считаю…":"〈Конец текста〉")):"";
    $("count"+col).textContent=item?item.counts[col]+" ток.":"";
  }
  $("run").disabled=!vocab;
  $("run").firstChild.nodeValue=busy?"Остановить ":"Сравнить ";
  $("run").lastChild.textContent=busy?"■":"→";
  for(const el of ["seed","length","temp","ru","plan","prompt"].map($))el.disabled=busy;
  for(const id of ["export","again","reset"])$(id).disabled=busy||noItems;
  $("prev").disabled=busy||index<1;
  $("next").disabled=busy||index+1>=history.length;
  $("reveal").disabled=busy||open||noItems;
  $("reveal").textContent=open?"Модели раскрыты":"Раскрыть модели";
  for(const k of votes){
    const picked=item?.choice===k;
    $(k).disabled=busy||noItems||open;
    $(k).classList.toggle("picked",picked);
    $(k).setAttribute("aria-pressed",String(picked));
  }
  const tally=k=>history.filter(x=>x.choice===k).length;
  $("ask").textContent=open?"Голосование закрыто":"Какое продолжение лучше?";
  $("score").textContent=open?"Слепые оценки · A "+tally("left")+" · B "+tally("right")+" · наравне "+tally("tie"):
    "Слепых оценок "+history.filter(x=>x.choice).length+" · Стороны постоянны до новой серии.";
  count();
}
function discard(){
  for(const w of workers)w.terminate();
  workers.length=0;pool=null;
}
function fail(reason){
  if(!active)return;
  discard();active=null;display();
  note(reason,true);
}
function randoms(seed,length){
  // Identical sampling draws for the two browser decoders.
  let x=seed|0;
  return Array.from({length},()=>{
    x=(x+0x6d2b79f5)|0;
    let v=Math.imul(x^(x>>>15),1|x);
    v^=v+Math.imul(v^(v>>>7),61|v);
    return ((v^(v>>>14))>>>0)/4294967296;
  });
}
function generate(){
  const {item,ids}=active;
  const random=randoms(item.seed,item.length);
  note("Обе модели продолжают текст…",false,0);
  workers.forEach(w=>w.postMessage({prompt:ids,temperature:item.temp,random}));
}
function receive(w,col,data){
  if(workers[col]!==w||!active)return;
  if(data.failed){
    fail(data.failed==="Integrity"?"Не совпала контрольная сумма. Обнови страницу и повтори загрузку.":
      "Не удалось загрузить или запустить модель. Проверь соединение и повтори сравнение.");return;
  }
  if("percent" in data){
    pool.pct[col]=data.percent;
    const value=Math.floor((pool.pct[0]+pool.pct[1])/2);
    note(value===100?"Проверяю файлы…":"Загрузка двух моделей · "+value+"%",false,value);
  }
  if(data.ready){
    pool.loaded[col]=true;
    if(pool.loaded.every(Boolean)){pool.ready=true;generate();}
  }
  if(data.tokens){
    const {item,done}=active;
    item.counts[col]=data.tokens.length;
    item.answers[col]=vocab.decode(data.tokens);
    done[col]=!!data.done;
    $("count"+col).textContent=item.counts[col]+" ток.";
    $("answer"+col).textContent=item.answers[col]||(done[col]?"〈Конец текста〉":"Считаю…");
    const amount=item.counts.reduce((sum,n,i)=>sum+(done[i]?item.length:n),0);
    note("Обе модели продолжают текст…",false,Math.round(amount*50/item.length));
    if(done.every(Boolean)){
      history.push(item);index=history.length-1;active=null;
      display();idle();
    }
  }
}
function compare(){
  if(!vocab)return;
  if(active){discard();active=null;display();note("Остановлено. Предыдущие ответы сохранены в этой вкладке.");return;}
  const prompt=$("prompt").value;
  if(!prompt.trim()){$("prompt").focus();note("Введи начало текста или выбери пример.",true);return;}
  if(!$("seed").checkValidity()){note("Seed должен быть целым числом от 0 до 2147483647.",true);return;}
  let ids;
  try{ids=vocab.encode(prompt);}catch(e){note(e.message,true);return;}
  const item={step:stage(),prompt,seed:Number($("seed").value),temp:Number($("temp").value),
    length:Number($("length").value),answers:["",""],counts:[0,0],blind:!open,choice:null};
  if(ids.length+item.length>256){note("Сократи ввод до "+(256-item.length)+" токенов или уменьши длину продолжения.",true);return;}
  active={item,ids,done:[false,false]};display();
  if(pool?.ready&&pool.step===item.step){generate();return;}
  discard();pool={step:item.step,pct:[0,0],loaded:[false,false],ready:false};
  note("Загрузка двух моделей…",false,0);
  try{
    for(let i=0;i<2;i++){
      const w=new Worker(new URL("./ru-worker.mjs",import.meta.url),{type:"module"});
      workers.push(w);
      w.onmessage=e=>receive(w,i,e.data);
      w.onerror=()=>{if(workers[i]===w)fail("Браузер не смог запустить модель. Попробуй обновить страницу.");};
      w.postMessage({load:true,step:item.step,role:order^i});
    }
  }catch{fail("Браузер не поддерживает запуск модели.");}
}
function example(text){
  $("prompt").value=text;$("prompt").focus();count();idle();
}
$("ru").onclick=()=>example("В начале XX века исследователи заметили, что");
$("plan").onclick=()=>example("Чтобы подготовиться к турниру, я составил план тренировок.");
$("info").onclick=()=>$("about").showModal();
$("prompt").oninput=()=>{count();idle();};
$("prompt").onkeydown=e=>{if((e.ctrlKey||e.metaKey)&&e.key==="Enter"&&!active){e.preventDefault();compare();}};
$("run").onclick=compare;
$("length").onchange=count;
$("prev").onclick=()=>{index--;display();};
$("next").onclick=()=>{index++;display();};
$("again").onclick=()=>{
  const item=history[index];
  $("prompt").value=item.prompt;
  $("temp").value=item.temp;
  $("length").value=item.length;
  $("seed").value=(item.seed+1)%2147483648;
  compare();
};
votes.forEach(k=>$(k).onclick=()=>{if(!open&&!active&&history[index]){history[index].choice=k;display();}});
function confirmAction(title,message,label,onAccept){
  const box=$("decision");
  $("question").textContent=title;
  $("consequence").textContent=message;
  $("accept").textContent=label;
  box.returnValue="";
  box.onclose=()=>{if(box.returnValue==="yes")onAccept();};
  box.showModal();
}
$("reveal").onclick=()=>confirmAction("Раскрыть обе стороны?",
  "Голосование закроется до следующей серии.","Раскрыть",()=>{open=true;display();});
$("reset").onclick=()=>confirmAction("Начать новую серию?",
  "Ответы и оценки исчезнут, стороны перемешаются. Скачай серию заранее, чтобы сохранить её.",
  "Начать заново",()=>{discard();history=[];index=-1;open=false;order=flip();display();idle();});
$("export").onclick=()=>{
  const labels=open?[titles[order],titles[order^1]]:null;
  const data=new Blob([JSON.stringify({version:"slowknight-ru-1",labels,history},null,2)],{type:"application/json"});
  const link=document.createElement("a");
  link.href=URL.createObjectURL(data);link.download="SlowKnight-RU-series.json";link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),1000);
};
try{
  const bytes=await verified(await fetch("./ru-bpe.json"),provenance.tokenizer);
  vocab=tokenizer(JSON.parse(new TextDecoder().decode(bytes)));
  display();idle();
}catch{
  note("Не удалось проверить словарь. Проверь соединение и обнови страницу.",true);
}
