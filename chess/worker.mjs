import {Decoder} from "./decoder.mjs?v=3";
import {MODELS,TOKENS} from "./weights.mjs?v=3";

const ids=new Map(TOKENS.map((v,i)=>[v,i]));
let net;

async function load(id){
  const MODEL=MODELS.find(item=>item.id===id);
  if(!MODEL)throw Error("Unknown model");
  const res=await fetch("./"+MODEL.name);
  if(!res.ok)throw Error("Download");
  const bytes=new Uint8Array(MODEL.size), reader=res.body.getReader();
  let at=0, shown=-1;
  for(;;){
    const {value,done}=await reader.read();
    if(done)break;
    bytes.set(value,at);
    at+=value.length;
    const progress=Math.floor(at/MODEL.size*100);
    if(progress!==shown)postMessage({progress});
    shown=progress;
  }
  if(at!==MODEL.size)throw Error("Incomplete download");
  const hash=new Uint8Array(await crypto.subtle.digest("SHA-256",bytes));
  if([...hash].map(i=>i.toString(16).padStart(2,"0")).join("")!==MODEL.sha)throw Error("Integrity");
  net=new Decoder(bytes.buffer,MODEL);
  postMessage({ready:true,id,sha:MODEL.sha});
}
onmessage=async({data})=>{
  try{
    if(data.load){await load(data.id);return;}
    const v=net.forward([1,...data.moves.map(m=>ids.get(m))]);
    const order=Array.from(v.keys()).sort((i,j)=>v[j]-v[i]);
    const max=v[order[0]], z=v.reduce((s,n)=>s+Math.exp(n-max),0);
    const best=order.findIndex(i=>Object.hasOwn(data.legal,TOKENS[i]));
    if(best<0)throw Error("No legal move");
    const options=order.slice(0,3).map(i=>({
      uci:TOKENS[i],legal:Object.hasOwn(data.legal,TOKENS[i]),
      san:data.legal[TOKENS[i]]||null,probability:Math.exp(v[i]-max)/z
    }));
    postMessage({choice:{options,raw:options[0].uci,raw_legal:best===0,
      played:TOKENS[order[best]],played_rank:best+1,ply:data.moves.length+1}});
  }catch(e){postMessage({failure:e.message});}
};
