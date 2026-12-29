// Byte-level BPE from the exact shared tokenizer. No normalization or leading space.
const utf8=new TextEncoder();
const parts=/'s|'t|'re|'ve|'m|'ll|'d| ?\p{L}+| ?\p{N}+| ?[^\s\p{L}\p{N}]+|\s+(?!\S)|\s+/gu;
export function tokenizer(config){
  if(config.model.type!=="BPE"||config.pre_tokenizer.type!=="ByteLevel"||
    config.pre_tokenizer.add_prefix_space||config.normalizer)throw Error("Vocabulary");
  const {vocab,merges}=config.model;
  const toByte=new Map(),initial=[],pieces=[];
  let next=256;
  for(let i=0;i<256;i++){
    const c=String.fromCodePoint((i>=33&&i<=126)||(i>=161&&i!==173)?i:next++);
    initial[i]=vocab[c];toByte.set(c,i);
  }
  for(const [text,id] of Object.entries(vocab))pieces[id]=[...text].map(c=>toByte.get(c));
  const table=new Map();
  merges.forEach(([a,b],rank)=>table.set(vocab[a]*2048+vocab[b],{rank,id:vocab[a+b]}));
  if(initial.some(v=>!Number.isInteger(v))||pieces.length!==1971||table.size!==1712)throw Error("Vocabulary");
  function encode(s){
    if(/<(pad|bos|eos)>/.test(s))throw Error("В тексте есть служебный токен. Убери его и попробуй снова.");
    const result=[];
    for(const [chunk] of s.matchAll(parts)){
      const a=Array.from(utf8.encode(chunk),b=>initial[b]);
      for(;;){
        let best=Infinity,index=-1,id;
        for(let i=1;i<a.length;i++){
          const hit=table.get(a[i-1]*2048+a[i]);
          if(hit&&hit.rank<best){best=hit.rank;index=i-1;id=hit.id;}
        }
        if(index<0)break;
        a.splice(index,2,id);
      }
      result.push(...a);
    }
    return result;
  }
  function decode(ids){
    // Leave an incomplete trailing UTF-8 character buffered until the next token.
    return new TextDecoder().decode(Uint8Array.from(ids.flatMap(i=>pieces[i])),{stream:true});
  }
  return {encode,decode};
}

export async function verified(response,expected){
  if(!response.ok)throw Error("Download");
  const bytes=await response.arrayBuffer();
  const sha=new Uint8Array(await crypto.subtle.digest("SHA-256",bytes));
  if([...sha].map(x=>x.toString(16).padStart(2,"0")).join("")!==expected)throw Error("Integrity");
  return bytes;
}
