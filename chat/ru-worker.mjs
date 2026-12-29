import {fetchDecoder} from "../chess/runtime.mjs?v=5";
import {stages} from "./ru-models.mjs";
let net;
async function load(model){
  net=await fetchDecoder(model,percent=>postMessage({percent}));
}
function sample(z,t,u){
  z[0]=z[1]=-Infinity;
  const order=Array.from(z.keys()).sort((a,b)=>z[b]-z[a]).slice(0,40);
  if(!t)return order[0];
  const weights=order.map(i=>Math.exp((z[i]-z[order[0]])/t));
  let r=u*weights.reduce((a,b)=>a+b,0);
  for(let i=0;i<order.length;i++)if((r-=weights[i])<=0)return order[i];
  return order.at(-1);
}
self.onmessage=async({data})=>{
  try{
    if(data.load){
      await load(stages[data.step][data.role]);
      postMessage({ready:true});
      return;
    }
    const {prompt,random,temperature}=data;
    if(!net||prompt.length+random.length>256)throw Error("Context");
    const ids=[1,...prompt],generated=[];
    for(const u of random){
      const token=sample(net.forward(ids),temperature,u);
      if(token===2)break;
      ids.push(token);generated.push(token);
      if(generated.length===1||generated.length%3===0)postMessage({tokens:generated});
    }
    postMessage({done:true,tokens:generated});
  }catch(e){postMessage({failed:e.message});}
};
