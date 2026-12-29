import {Decoder} from "./decoder.mjs";
import {provenance,stages} from "./models.mjs";
let net;
async function load(model){
  const res=await fetch("./"+model.name);
  if(!res.ok)throw Error("Download");
  const reader=res.body.getReader(),bytes=new Uint8Array(model.size);
  let at=0,reported=-1;
  for(;;){
    const {value,done}=await reader.read();
    if(done)break;
    bytes.set(value,at); at+=value.length;
    const percent=Math.floor(at*100/bytes.length);
    if(reported!==percent)postMessage({percent});
    reported=percent;
  }
  if(at!==model.size)throw Error("Download");
  const digest=new Uint8Array(await crypto.subtle.digest("SHA-256",bytes));
  if([...digest].map(n=>n.toString(16).padStart(2,"0")).join("")!==model.sha)throw Error("Integrity");
  net=new Decoder(bytes.buffer,{...model,...provenance});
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
