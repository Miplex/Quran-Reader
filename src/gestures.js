import {clamp} from './model.js';
export function bindReadingGestures(host,{zoom,setZoom,step,horizontal,limits=()=>[.8,2]}){
  let start,pinch,two=false,previousTap,swallow=0;
  const d=(a,b)=>Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY);
  const clearPreview=()=>{
    for(const block of host.querySelectorAll('.pinching')){
      block.classList.remove('pinching');block.style.removeProperty('transform');
    }
  };
  host.addEventListener('click',e=>{
    if(performance.now()<swallow && e.detail!==0){e.stopImmediatePropagation();e.preventDefault()}
  },true);
  host.addEventListener('touchstart',e=>{
    if(e.touches.length>=2){
      if(e.cancelable) e.preventDefault();
      if(!two){
        two=true; previousTap=null;
        const [a,b]=e.touches;
        const page=e.target.closest('.sheet');
        pinch={distance:Math.max(1,d(a,b)),initial:zoom(),current:zoom(),blocks:page?.querySelectorAll('.verses')??[]};
      }
      return;
    }
    const t=e.touches[0];start={x:t.clientX,y:t.clientY,at:performance.now(),
      verse:Boolean(e.target.closest('[data-id]'))};
  },{passive:false});
  host.addEventListener('touchmove',e=>{
    if(two){
      if(e.cancelable) e.preventDefault();
      if(e.touches.length!==2 || !pinch) return;
      pinch.current=clamp(pinch.initial*d(...e.touches)/pinch.distance,...limits());
      const scale=clamp(pinch.current/pinch.initial,.9,1.1);
      for(const el of pinch.blocks){el.classList.add('pinching');el.style.transform=`scale(${scale})`}
    }else if(start&&horizontal()&&e.touches.length===1){
      const t=e.touches[0], x=Math.abs(t.clientX-start.x), y=Math.abs(t.clientY-start.y);
      if(x>22&&x>y*1.5&&e.cancelable) e.preventDefault();
    }
  },{passive:false});
  host.addEventListener('touchend',e=>{
    if(two){
      if(e.cancelable) e.preventDefault();
      if(e.touches.length) return;
      if(pinch&&Math.abs(pinch.current-pinch.initial)>.025) setZoom(pinch.current);
      clearPreview();swallow=performance.now()+400;two=false;pinch=null;start=null;return;
    }
    if(!start||e.touches.length) return;
    const t=e.changedTouches[0], dx=t.clientX-start.x, dy=t.clientY-start.y;
    const now=performance.now();
    if(horizontal()&&Math.abs(dx)>56&&Math.abs(dx)>Math.abs(dy)*1.65&&now-start.at<800){
      if(e.cancelable) e.preventDefault();swallow=now+350;step(dx>0?-1:1);
    }else if(!start.verse&&Math.hypot(dx,dy)<13&&now-start.at<250){
      if(previousTap&&now-previousTap.at<320&&Math.hypot(t.clientX-previousTap.x,t.clientY-previousTap.y)<35){
        if(e.cancelable) e.preventDefault();
        setZoom(1);previousTap=null;
      }else previousTap={x:t.clientX,y:t.clientY,at:now};
    }else previousTap=null;
    start=null;
  },{passive:false});
  host.addEventListener('touchcancel',()=>{
    clearPreview();if(two) swallow=performance.now()+400;two=false;pinch=null;start=null;previousTap=null;
  },{passive:true});
}
