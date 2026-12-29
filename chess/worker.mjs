import {fetchDecoder} from "./runtime.mjs?v=5";
import {MODELS,TOKENS} from "./weights.mjs?v=4";

const ids=new Map(TOKENS.map((v,i)=>[v,i]));
let net;

async function load(id){
  const MODEL=MODELS.find(item=>item.id===id);
  if(!MODEL)throw Error("Unknown model");
  net=await fetchDecoder(MODEL,(progress,local)=>postMessage({progress,local}));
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
