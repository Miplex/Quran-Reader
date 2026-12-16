import {clamp,resolveLayout} from './preferences.js';
import {layoutAll,sheet} from './render.js';

export class ReaderNavigation {
  constructor({host,viewport,state,reader,selection,onPosition,onSave}) {
    Object.assign(this,{host,viewport,state,reader,selection,onPosition,onSave});
    this.position={page:state.savePosition?state.page:1,
      id:state.savePosition?state.lastAyah:null,word:state.word,delta:state.delta};
    this.frame=0;
    this.suppress=0;
    this.geometry='';
  }
  start(){
    this.go(this.position.page,{anchor:this.position});
    this.viewport.addEventListener('scroll',()=>this.queueScroll(),{passive:true});
    new ResizeObserver(()=>{
      const geometry=this.viewport.clientWidth+':'+this.viewport.clientHeight;
      if(geometry===this.geometry)return;
      this.geometry=geometry;
      if(!this.resizeFrame)this.resizeFrame=requestAnimationFrame(()=>{
        this.resizeFrame=0;this.reflow(this.position);
      });
    }).observe(this.viewport);
  }
  get current(){return this.position.page}
  get continuous(){return this.state.direction==='vertical'}
  getSection(page){return this.host.querySelector('.sheet[data-page="'+page+'"]')}
  get viewTop(){return this.viewport.getBoundingClientRect().top}
  get readingLine(){return this.viewTop+Math.min(65,this.viewport.clientHeight*.16)}
  freeze(){this.suppress=performance.now()+72}
  styles(){
    const l=resolveLayout(this.state,document.documentElement.clientWidth,{height:innerHeight,touch:matchMedia('(pointer: coarse)').matches});
    this.host.style.setProperty('--content-width',l.width+'%');
    this.host.style.setProperty('--content-max',Number.isFinite(l.max)?l.max+'px':'none');
    for(const [k,v] of Object.entries({ml:l.left,mr:l.right,mt:l.top,mb:l.bottom,'page-gap':l.gap})){
      this.host.style.setProperty('--'+k,v+'px');
    }
    this.host.style.setProperty('--line-align',{center:'center',left:'flex-end',right:'flex-start'}[this.state.alignment]);
    this.host.dataset.width=l.mode;
    this.renderState={...this.state,height:l.height};
  }
  mount(page){
    this.low=this.continuous?Math.max(1,page-1):page;
    this.high=this.continuous?Math.min(this.reader.pageCount,page+2):page;
    this.host.replaceChildren(...Array.from({length:this.high-this.low+1},(_,i)=>sheet(this.low+i,this.reader)));
    this.styles();layoutAll(this.host,this.renderState,this.selection);
  }
  measure(){
    const line=this.readingLine;
    const sections=[...this.host.children];
    const article=sections.find(x=>x.getBoundingClientRect().bottom>line)??sections.at(-1);
    if(!article)return this.position;
    const rows=[...article.querySelectorAll('.line')];
    const row=rows.find(x=>x.getBoundingClientRect().bottom>line)??rows.at(-1);
    const token=row?.firstElementChild;
    const top=token?.getBoundingClientRect().top;
    return {page:+article.dataset.page,id:token?.dataset.id??null,
      word:Number(token?.dataset.pos.split('@').at(-1))||0,
      delta:Number.isFinite(top)?clamp(Math.round(top-line),-110,180):0};
  }
  restore(anchor){
    const sec=this.getSection(anchor.page);
    if(!sec)return;
    const token=anchor.id==null?null:
      [...sec.querySelectorAll('[data-id="'+anchor.id+'"]')].find(el=>el.dataset.pos===anchor.id+'@'+anchor.word)
      ??sec.querySelector('[data-id="'+anchor.id+'"]');
    if(token){
      this.viewport.scrollTop+=token.getBoundingClientRect().top-this.readingLine-anchor.delta;
    }else if(anchor.page===1||!this.continuous){
      this.viewport.scrollTop=0;
    }else{
      this.viewport.scrollTop+=sec.getBoundingClientRect().top-this.viewTop-4;
    }
  }
  record(pos){
    this.position=pos;
    if(this.state.savePosition){
      const verse=this.reader.byId(pos.id)??this.reader.pageAyahs(pos.page)[0];
      Object.assign(this.state,{page:pos.page,lastSurah:verse.chapter,lastAyah:pos.id,
        word:pos.word,delta:pos.delta});
    }
    this.onPosition(pos);this.onSave();
  }
  go(value,{anchor=null,focus=false}={}){
    const page=clamp(Math.round(Number(value)||1),1,this.reader.pageCount);
    const position=anchor?.page===page?anchor:{page,id:null,word:0,delta:0};
    this.freeze();this.mount(page);this.restore(position);this.record(position);
    if(focus)this.host.focus({preventScroll:true});
  }
  step(delta){if(this.current+delta>=1&&this.current+delta<=this.reader.pageCount)this.go(this.current+delta)}
  changeMode(direction){
    if(direction===this.state.direction)return;
    const position=this.measure();
    this.state.direction=direction;
    this.go(position.page,{anchor:position});
  }
  reflow(anchor=this.measure()){
    this.freeze();this.styles();layoutAll(this.host,this.renderState,this.selection);
    this.restore(anchor);this.record(anchor);
  }
  queueScroll(){
    if(this.frame||performance.now()<this.suppress)return;
    this.frame=requestAnimationFrame(()=>{
      this.frame=0;
      if(performance.now()<this.suppress)return;
      const pos=this.measure();
      if(this.continuous)this.adjustWindow(pos.page);
      this.record(pos);
    });
  }
  adjustWindow(current){
    const top=this.viewTop,height=this.viewport.clientHeight;
    const first=this.host.firstElementChild,last=this.host.lastElementChild;
    const keep=this.getSection(current),before=keep.getBoundingClientRect().top;
    const needPrevious=this.low>1&&first.getBoundingClientRect().top>top-height*.6;
    const needNext=this.high<this.reader.pageCount&&last.getBoundingClientRect().bottom<top+height*1.60;
    let added=null;
    if(needPrevious&&current-this.low<3){
      added=sheet(--this.low,this.reader);this.host.prepend(added);
      if(this.high-this.low>7){this.host.lastElementChild.remove();this.high--}
    }else if(needNext){
      added=sheet(++this.high,this.reader);this.host.append(added);
      if(this.high-this.low>7){this.host.firstElementChild.remove();this.low++}
    }
    if(added){
      layoutAll(added,this.renderState,this.selection);
      if(keep.isConnected)this.viewport.scrollTop+=keep.getBoundingClientRect().top-before;
    }
  }
}
