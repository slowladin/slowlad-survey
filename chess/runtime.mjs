// Incremental FP32 SlowKnight forward pass. No move search or evaluation engine.
const HEAD=64, N=1971, LIMIT=272;
const vec=n=>new Float32Array(n);

function mul(a, x, out) {
  let k=0;
  for(let i=0;i<out.length;i++){
    let p=0,q=0,r=0,s=0;
    for(let j=0;j<x.length;j+=4){
      p+=a[k++]*x[j]; q+=a[k++]*x[j+1];
      r+=a[k++]*x[j+2]; s+=a[k++]*x[j+3];
    }
    out[i]=p+q+r+s;
  }
}

function norm(x,w,b,y){
  const D=x.length;
  let mu=0, ss=0;
  for(let i=0;i<D;i++)mu+=x[i];
  mu/=D;
  for(let i=0;i<D;i++)ss+=(x[i]-mu)**2;
  const scale=1/Math.sqrt(ss/D+1e-5);
  for(let i=0;i<D;i++)y[i]=(x[i]-mu)*scale*w[i]+b[i];
}

function gelu(x) {
  // Error-function approximation, maximum absolute erf error below 2e-7.
  const a=Math.abs(x)*Math.SQRT1_2, t=1/(1+.3275911*a);
  const c=((((1.061405429*t-1.453152027)*t+1.421413741)*t-.284496736)*t+.254829592)*t;
  const neg=.5*c*Math.exp(-a*a);
  return x*(x<0?neg:1-neg);
}

function tensors(bytes,model){
  const headerSize=Number(new DataView(bytes).getBigUint64(0,true));
  if(headerSize<=0||headerSize>65536||headerSize%8)throw Error("Header");
  const header=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,8,headerSize)));
  const at=8+headerSize;
  const meta=header.__metadata__;
  if(model.identity){
    if(!meta||Object.entries(model.identity).some(([k,v])=>meta[k]!==v)||
       meta.format!=="slowknight-ru-1"||meta.role!==model.branch||meta.tokens!==model.tokens||
       (meta.size==="L"?640:384)!==model.width||(meta.size==="L"?8:6)!==model.layers)
      throw Error("Version");
  }else if(meta?.run!=="personal-v1"||meta?.tokens!==model.tokens||meta?.format!=="cbl-chess-s-v1"||
    (meta.stage??null)!==model.stage||meta.arm!=="A")throw Error("Version");
  return function(name,n) {
    const item=header[name], [lo,hi]=item.data_offsets;
    if(item.dtype!=="F32"||hi-lo!==n*4||lo<0||at+hi>bytes.byteLength)throw Error(name);
    return new Float32Array(bytes,at+lo,n);
  };
}

export class Decoder {
  constructor(bytes,model){
    const D=this.D=model.width||384;
    const read=tensors(bytes,model);
    this.table=read("wte.weight",N*D);
    this.g=read("ln_f.weight",D);
    this.b=read("ln_f.bias",D);
    this.layers=Array.from({length:model.layers||6},(_,i)=>{
      const weight=(key,n=D)=>read("blocks."+i+"."+key,n);
      return {
        g1:weight("ln1.weight"), b1:weight("ln1.bias"), g2:weight("ln2.weight"), b2:weight("ln2.bias"),
        qkv:weight("attn.qkv.weight",3*D*D), o:weight("attn.proj.weight",D*D),
        up:weight("fc.weight",4*D*D), down:weight("proj.weight",4*D*D),
        k:vec(LIMIT*D), v:vec(LIMIT*D)
      };
    });
    this.prefix=[];
  }

  forward(ids){
    const D=this.D;
    if(!ids.length||ids.length>LIMIT||ids[0]!==1||ids.some(i=>!Number.isInteger(i)||i<0||i>=N))throw Error("History");
    let i=0;
    while(i<ids.length-1 && ids[i]===this.prefix[i])i++;
    for(;i<ids.length;i++)this.step(ids[i],i);
    this.prefix=ids.slice();
    const out=vec(N), z=vec(D);
    norm(this.last,this.g,this.b,z);
    mul(this.table,z,out);
    if(!out.every(Number.isFinite))throw Error("Logits");
    return out;
  }

  step(token,pos){
    const D=this.D;
    const x=this.table.slice(token*D,(token+1)*D), z=vec(D), qkv=vec(3*D), temp=vec(D);
    const wide=vec(4*D), score=vec(pos+1), sin=vec(32), cos=vec(32);
    for(let j=0;j<32;j++){
      const a=Math.fround(pos/Math.fround(10000**(j/32)));
      sin[j]=Math.sin(a); cos[j]=Math.cos(a);
    }
    for(const l of this.layers){
      norm(x,l.g1,l.b1,z);
      mul(l.qkv,z,qkv);
      for(let j=0;j<2*D;j+=2){
        const a=qkv[j], b=qkv[j+1], c=cos[(j%64)>>1], s=sin[(j%64)>>1];
        qkv[j]=a*c-b*s; qkv[j+1]=a*s+b*c;
      }
      l.k.set(qkv.subarray(D,2*D),pos*D);
      l.v.set(qkv.subarray(2*D),pos*D);
      temp.fill(0);
      for(let h=0;h<D;h+=HEAD){
        let max=-Infinity, total=0;
        for(let t=0;t<=pos;t++){
          let dot=0;
          for(let j=h;j<h+HEAD;j++)dot+=l.k[t*D+j]*qkv[j];
          score[t]=dot*.125;
          max=Math.max(max,score[t]);
        }
        for(let t=0;t<=pos;t++)total+=(score[t]=Math.exp(score[t]-max));
        for(let t=0;t<=pos;t++){
          const a=score[t]/total;
          for(let j=h;j<h+HEAD;j++)temp[j]+=l.v[t*D+j]*a;
        }
      }
      mul(l.o,temp,z);
      for(let j=0;j<D;j++)x[j]+=z[j];
      norm(x,l.g2,l.b2,z);
      mul(l.up,z,wide);
      for(let j=0;j<wide.length;j++)wide[j]=gelu(wide[j]);
      mul(l.down,wide,z);
      for(let j=0;j<D;j++)x[j]+=z[j];
    }
    this.last=x;
  }
}

// Only known model files enter this cache. Recheck the original SHA even on a hit.
export async function fetchDecoder(model,notify){
  const bytes=new Uint8Array(model.size);
  const urls=(model.parts||[model.name]).map(name=>new URL(name,self.location.href).href);
  let at=0, shown=-1, cache;
  try{cache=await self.caches.open("slowknight-public-weights-v1");}catch{}
  async function append(res,local){
    if(!res)throw Error("Missing");
    if(!res.ok||!res.body)throw Error("Download");
    const reader=res.body.getReader();
    for(;;){
      const {value,done}=await reader.read();
      if(done)break;
      if(at+value.length>bytes.length)throw Error("Oversized download");
      bytes.set(value,at);
      at+=value.length;
      const percent=Math.floor(at*100/bytes.length);
      if(shown!==percent)notify(percent,local);
      shown=percent;
    }
  }
  async function verify(){
    if(at!==model.size)throw Error("Incomplete download");
    const digest=new Uint8Array(await crypto.subtle.digest("SHA-256",bytes));
    if([...digest].map(n=>n.toString(16).padStart(2,"0")).join("")!==model.sha)throw Error("Integrity");
    return new Decoder(bytes.buffer,model);
  }
  if(cache){
    try{
      for(const url of urls)await append(await cache.match(url),true);
      return await verify();
    }catch{
      at=0;shown=-1;
    }
  }
  const ends=[0];
  for(const url of urls){
    await append(await fetch(url),false);
    ends.push(at);
  }
  const net=await verify();
  // Storage is optional. Saving can finish in the background while play starts.
  if(cache){
    (async()=>{
      for(const [i,url] of urls.entries()){
        await cache.put(url,new Response(bytes.subarray(ends[i],ends[i+1])));
      }
    })().catch(()=>{});
  }
  return net;
}
