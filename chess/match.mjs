import {Chess} from "./rules.mjs";
const win=color=>color==="w"?"1-0":"0-1";
const uci=m=>m.from+m.to+(m.promotion||"");

export class Match {
  constructor(model,side="white",mode="filtered"){
    this.board=new Chess();
    this.side=side;
    this.mode=mode;
    this.model=model;
    this.log=[];
    this.stop=null;
    this.board.header("Event","Chess Lab","Site","slowlad.in/chess/","White",side==="white"?"Player":model.name,
      "Black",side==="white"?model.name:"Player","Date",new Date().toISOString().slice(0,10).replaceAll("-","."));
  }
  get human(){return this.board.turn()===this.side[0];}
  get history(){return this.board.history({verbose:true}).map(m=>({san:m.san,uci:uci(m)}));}
  legal(){
    return Object.fromEntries(this.board.moves({verbose:true}).map(m=>[uci(m),m.san]));
  }
  outcome(){
    const b=this.board;
    if(this.stop)return this.stop;
    if(b.isCheckmate())return [win(b.turn()==="w"?"b":"w"),"checkmate"];
    const reason=b.isStalemate()?"stalemate":b.isInsufficientMaterial()?"insufficient_material":
       b.isThreefoldRepetition()?"threefold":b.isDrawByFiftyMoves()?"fifty":b.history().length>=272?"context":null;
    return reason?["1/2-1/2",reason]:["*",null];
  }
  view(){
    const [result,reason]=this.outcome(), pieces={};
    let check="";
    for(const p of this.board.board().flat()){
      if(!p)continue;
      pieces[p.square]=p.color==="b"?p.type:p.type.toUpperCase();
      if(this.board.inCheck()&&p.type==="k"&&p.color===this.board.turn())check=p.square;
    }
    const moves=this.history;
    this.board.setHeader("Result",result);
    return {side:this.side,mode:this.mode,model:this.model,humanTurn:this.human,check,moves,
      result,reason,pieces,legal:result==="*"?Object.keys(this.legal()):[],last:this.log.at(-1),
      calls:this.log.length,invalid:this.log.filter(m=>!m.raw_legal).length};
  }
  step(move){
    if(this.outcome()[0]!=="*"||!Object.hasOwn(this.legal(),move))throw Error("Invalid move");
    this.board.move({from:move.slice(0,2),to:move.slice(2,4),promotion:move[4]});
  }
  answer(prediction){
    if(this.human||this.outcome()[0]!=="*")throw Error("Turn");
    if(this.mode==="strict"&&!prediction.raw_legal){
      this.stop=[win(this.side[0]),"illegal"];
      prediction.played=null;prediction.played_rank=null;
    }else{
      this.step(prediction.played);
      if(!prediction.raw_legal)this.board.setComment("Raw "+prediction.raw+" / played rank "+prediction.played_rank);
    }
    this.log.push(prediction);
  }
  resign(){this.stop=[win(this.side==="white"?"b":"w"),"resignation"];}
  undo(){
    this.stop=null;
    if(!this.board.undo())return;
    if(!this.human)this.board.undo();
    const length=this.board.history().length;
    this.log=this.log.filter(p=>p.ply<=length);
  }
}
