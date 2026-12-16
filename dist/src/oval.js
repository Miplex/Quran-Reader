const profiles={
  1:[.55,.82,.96,1,.96,.82,.54],
  2:[.60,.90,1,1,.91,.56],
};
function ratio(profile,row,count){
  if(count===1) return 1;
  const p=row*(profile.length-1)/(count-1),lo=Math.floor(p);
  return profile[lo]+(profile[Math.ceil(p)]-profile[lo])*(p-lo);
}
export function ovalBreaks(widths,gap,width,page, preferred=[]){
  if(!widths.length) return [];
  if(!Number.isFinite(width)||width<=0||!Number.isFinite(gap)||gap<0||
     widths.some(x=>!Number.isFinite(x)||x<0||x>width)) throw RangeError('A token does not fit');
  const n=widths.length, profile=profiles[page]??profiles[2], sums=[0];
  for(const w of widths) sums.push(sums.at(-1)+w+gap);
  const min=Math.min(n,Math.max(1,Math.ceil((sums[n]-gap)/(width+gap))));
  const desired=Math.min(n,Math.max(min,Math.round(sums[n]/(.80*(width+gap)))));
  const hints=new Set(preferred);
  const firstLine=page===1&&n>4&&(sums[4]-gap)<=width*.84 ? 4 : null;
  let best=Infinity, plan;
  for(let rows=min;rows<=n&&(!plan||rows<=desired+3);rows++){
    const costs=Array.from({length:rows+1},()=>Array(n+1).fill(Infinity));
    const next=Array.from({length:rows},()=>Array(n).fill(-1));
    costs[rows][n]=0;
    for(let r=rows-1;r>=0;r--){
      const target=width*ratio(profile,r,rows);
      for(let i=r;i<n;i++){
        for(let e=i+1;e<=n-(rows-r-1);e++){
          if(firstLine&&r===0&&i===0&&e!==firstLine)continue;
          const used=sums[e]-sums[i]-gap;
          if(used>width+1e-7) break;
          const d=(used-target)/width;
          const cost=d*d*(d>0?2.2:1)+costs[r+1][e]-(hints.has(e)&&e<n?.008:0);
          if(cost<costs[r][i]){costs[r][i]=cost;next[r][i]=e}
        }
      }
    }
    const score=costs[0][0]/rows+.016*(rows-desired)**2;
    if(score<best){
      best=score;plan=[];
      let end=0;
      for(let r=0;r<rows;r++){end=next[r][end];plan.push(end)}
    }
  }
  return plan;
}

export function flowBreaks(widths,gap,width){
  const result=[];
  let used=0;
  for(let i=0;i<widths.length;i++){
    if(i&&used+gap+widths[i]>width){result.push(i);used=0}
    used+=(used?gap:0)+widths[i];
  }
  if(widths.length) result.push(widths.length);
  return result;
}
