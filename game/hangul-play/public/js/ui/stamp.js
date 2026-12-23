/* 도안 SVG와 편집기. setupDesigner가 반환한 저장소는 기록 복원에도 필요합니다. 예전 사용자 도안의 해석 코드는 유지합니다. */
const sealTraceSize=96;
const sealTraceBytes=sealTraceSize**2/8;
const sealTraceLength=sealTraceBytes/3*4;
const sealPortraitRanges=[[67,86],[193,209],[24,36],[-5,5],[222,239],[253,274],[20,35],[0,3],[300,318]];
function sealPortraitValues(trace){
  if(typeof trace!=='string'||!/^portrait:\d+(?:\.-?\d+){8}$/.test(trace)||trace.length>52)return null;
  const values=trace.slice(9).split('.').map(Number);
  return values.every((value,i)=>value>=sealPortraitRanges[i][0]&&value<=sealPortraitRanges[i][1])?values:null;
}

// Face-line에서 생성한 검증된 경로를 직접 쓰고, 이전 픽셀 형식도 계속 읽는다.
const faceLinePrefix='face-line-192:';
const faceLineSize=192;
const faceLineVectorType='face-line-vector-v1';
const faceLineVectorPathPattern=new RegExp('^(?:M(?:\\d+(?:\\.\\d+)?) (?:\\d+(?:\\.\\d+)?)(?:L(?:\\d+(?:\\.\\d+)?) (?:\\d+(?:\\.\\d+)?)){2,}Z)+$');
function isFaceLineTrace(value){
  if(typeof value!=='string'||!value.startsWith(faceLinePrefix))return false;
  const data=value.slice(faceLinePrefix.length);
  return data.length===faceLineSize**2/6 && /^[A-Za-z0-9+/]+$/.test(data) && /[^A]/.test(data);
}

function isFaceLineVectorTrace(trace){
  if(!trace||typeof trace!=='object'||Array.isArray(trace)||trace.type!==faceLineVectorType||
     !Number.isInteger(trace.width)||trace.width<1||trace.width>16384||
     !Number.isInteger(trace.height)||trace.height<1||trace.height>16384||
     typeof trace.path!=='string'||trace.path.length>32000||!faceLineVectorPathPattern.test(trace.path))return false;
  if(trace.fill!==undefined&&(typeof trace.fill!=='string'||!/^#[a-f0-9]{6}$/i.test(trace.fill)))return false;
  if(trace.hasText!==undefined&&typeof trace.hasText!=='boolean')return false;
  const coordinates=trace.path.match(/\d+(?:\.\d+)?/g)?.map(Number)||[];
  if(coordinates.length<6||coordinates.length%2!==0)return false;
  for(let i=0;i<coordinates.length;i+=2){
    if(coordinates[i]>trace.width||coordinates[i+1]>trace.height)return false;
  }
  return true;
}

function readFaceLineTrace(svg){
  if(typeof svg!=='string'||!svg)throw Error('Face-line에서 SVG를 먼저 보내 주세요.');
  if(/<!|<\?/.test(svg))throw Error('Face-line에서 저장한 SVG만 사용할 수 있어요.');
  const root=new DOMParser().parseFromString(svg,'image/svg+xml').documentElement;
  const path=root.firstElementChild;
  const box=(root.getAttribute('viewBox')||'').trim().split(/\s+/).map(Number);
  const [x0,y0,w,h]=box;
  if(root.localName!=='svg'||root.childElementCount!==1||path.localName!=='path'||
     box.length!==4||x0!==0||y0!==0||![w,h].every(v=>Number.isInteger(v)&&v>0&&v<=16384)){
    throw Error('Face-line 각인용 SVG 형식을 확인해 주세요.');
  }
  const d=path.getAttribute('d')||'';
  if(!d)throw Error('빈 도안이에요. 선 추출 기준을 조절해 다시 저장해 주세요.');
  if(root.getAttribute('data-format')===faceLineVectorType){
    const fill=path.getAttribute('fill')||'';
    if(!/^#[a-f0-9]{6}$/i.test(fill))throw Error('Face-line 벡터 도안 색상 형식을 확인해 주세요.');
    const trace={type:faceLineVectorType,width:w,height:h,path:d,fill};
    if(path.getAttribute('fill-rule')!=='evenodd'||!isFaceLineVectorTrace(trace)){
      throw Error('Face-line 벡터 도안 형식을 확인해 주세요.');
    }
    return trace;
  }
  const runs=/M(\d{1,5}) (\d{1,5})h(\d{1,5})v1h-\3Z/y;
  let left=w,right=0,top=h,bottom=0;
  function scan(visit){
    runs.lastIndex=0;
    while(runs.lastIndex<d.length){
      const m=runs.exec(d);
      if(!m)throw Error('Face-line에서 저장한 각인용 SVG를 선택해 주세요.');
      const x=Number(m[1]),y=Number(m[2]),end=x+Number(m[3]);
      if(end<=x||end>w||y>=h)throw Error('도안의 좌표를 확인해 주세요.');
      visit(x,y,end);
    }
  }
  scan((x,y,end)=>{
    left=Math.min(left,x);right=Math.max(right,end);
    top=Math.min(top,y);bottom=Math.max(bottom,y+1);
  });

  // 투명 여백을 줄이고 비율을 유지한다. 얇은 선도 남기도록 각 구간이 닿는 칸을 채운다.
  // 도장과 날짜별 기록에 대형 SVG를 복제하지 않도록 고정 크기 비트 배열로 보관한다.
  const size=faceLineSize,scale=size/Math.max(right-left,bottom-top);
  const bits=new Uint8Array(size*size/8);
  scan((x,y,end)=>{
    const x1=Math.floor((x-left)*scale),x2=Math.min(size,Math.ceil((end-left)*scale));
    const y1=Math.floor((y-top)*scale),y2=Math.min(size,Math.ceil((y+1-top)*scale));
    for(let row=y1;row<y2;row++){
      for(let col=x1;col<x2;col++){
        const i=row*size+col;
        bits[i>>3]|=1<<(i&7);
      }
    }
  });
  return faceLinePrefix+btoa(String.fromCharCode(...bits));
}

function validSealTrace(trace){
  if(isFaceLineTrace(trace))return true;
  if(isFaceLineVectorTrace(trace))return true;
  if(sealPortraitLines(trace)||sealPortraitValues(trace))return true;
  return typeof trace==='string'&&[sealTraceLength,sealTraceLength*2].includes(trace.length)&&
    /^[A-Za-z0-9+/]+$/.test(trace)&&/[^A]/.test(trace.slice(0,sealTraceLength));
}

// 새 도안은 작은 좌표 격자의 윤곽과 특징선만 저장한다. 숫자만 허용해 저장 기록을 SVG에 안전하게 그린다.
const sealLinePrefix='portrait-lines:';
function sealPortraitLines(trace){
  if(typeof trace!=='string'||!trace.startsWith(sealLinePrefix)||trace.length>4096)return null;
  try{
    const lines=JSON.parse(trace.slice(sealLinePrefix.length));
    return Array.isArray(lines)&&lines.length>=3&&lines.length<=14&&lines[0]?.[0]===0&&lines.some(line=>line?.[0]>=2)&&lines.every(line=>
      Array.isArray(line)&&line.length>=7&&line.length<=97&&line.length%2===1&&(line[0]!==4||line.length===7)&&
      Number.isInteger(line[0])&&line[0]>=0&&line[0]<=5&&
      line.slice(1).every(n=>Number.isInteger(n)&&n>=0&&n<=sealTraceSize))?lines:null;
  }catch{return null}
}

function drawSealPortraitLines(lines,ink){
  const paper=lines.map(([kind,...coords])=>{
    const points=[];
    for(let i=0;i<coords.length;i+=2)points.push([coords[i],coords[i+1]]);
    const middle=(a,b)=>[(a[0]+b[0])/2,(a[1]+b[1])/2].join(' ');
    let path='M'+middle(points.at(-1),points[0]);
    if(kind===4)path='M'+points[0].join(' ')+'Q'+points[1].join(' ')+' '+points[2].join(' ');
    else if(kind===5){
      path='M'+points[0].join(' ');
      for(let i=1;i<points.length-1;i++)path+='Q'+points[i].join(' ')+' '+middle(points[i],points[i+1]);
      path+='L'+points.at(-1).join(' ');
    }else points.forEach((point,i)=>{path+='Q'+point.join(' ')+' '+middle(point,points[(i+1)%points.length])});
    const filled=kind===1||kind===3;
    return '<path d="'+path+(kind>=4?'':'Z')+'" fill="'+(filled?ink:'none')+'" stroke="'+(filled?'none':ink)+
      '" stroke-width="'+(kind===0?2.35:1.65)+'"/>';
  }).join('');
  return '<g transform="translate(91 107) scale(2.28)">'+paper+'</g>';
}

function renderSealPortrait(values,ink){
  const [w,eyeY,eyeGap,tilt,noseY,mouthY,mouthW,hair,chin]=values;
  const left=200-w,right=200+w;
  const ears=[-1,1].map(side=>{
    const x=200+side*w*.955;
    return '<path d="M'+x+' 209 C'+(x+side*30)+' 193 '+(x+side*33)+' 251 '+(x-side*4)+
      ' 257 M'+(x+side*7)+' 220 Q'+(x+side*19)+' 219 '+(x+side*9)+' 240"/>';
  }).join('');
  const head='<path d="M200 126 C'+(left-12)+' 126 '+(left-12)+' 182 '+left+
    ' 223 C'+(left+3)+' 267 162 '+(chin-3)+' 200 '+chin+
    ' C238 '+(chin-3)+' '+(right-3)+' 267 '+right+' 223 C'+(right+12)+' 182 '+(right+12)+' 126 200 126Z"/>';
  const hairline=[
    '',
    'Q242 162 226 143 Q192 173 158 169 Q144 183 ',
    'Q255 176 242 168 Q195 172 175 144 Q158 176 ',
    'Q247 166 232 174 Q214 166 204 156 Q178 179 153 172 Q142 184 '
  ][hair];
  const cap=hair?'<path fill="'+ink+'" stroke="none" d="M'+(left-2)+' 211 C'+(left-28)+' 155 134 98 190 104 C217 90 '+(right+35)+
    ' 114 '+(right+3)+' 209 '+hairline+(left-2)+' 211Z"/>':'';
  const eyes=[-1,1].map(side=>{
    const x=200+side*eyeGap,y=eyeY+side*tilt;
    return '<path d="M'+(x-13)+' '+(y-1)+' Q'+x+' '+(y-14)+' '+(x+13)+' '+(y-1)+
      '"/><ellipse cx="'+x+'" cy="'+(y+2)+'" rx="4.8" ry="6.8" fill="'+ink+'" stroke="none"/>';
  }).join('');
  const nose='<path d="M202 '+(noseY-10)+' Q190 '+(noseY+7)+' 204 '+(noseY+6)+'"/>';
  const smile='<path d="M'+(200-mouthW/2)+' '+mouthY+' Q200 '+(mouthY+18)+' '+(200+mouthW/2)+' '+mouthY+'"/>';
  return '<g stroke-width="5.5">'+ears+head+cap+eyes+nose+smile+'</g>';
}

function renderSealTrace(trace,ink){
  const lines=sealPortraitLines(trace);
  if(lines)return drawSealPortraitLines(lines,ink);
  const portrait=sealPortraitValues(trace);
  if(portrait)return renderSealPortrait(portrait,ink);
  if(isFaceLineVectorTrace(trace)){
    const scale=400/Math.max(trace.width,trace.height);
    const x=(400-trace.width*scale)/2,y=(400-trace.height*scale)/2;
    const transform='translate('+x+' '+y+') scale('+scale+')';
    return '<g transform="'+transform+'"><path d="'+trace.path+'" fill="'+(trace.fill||ink)+'" fill-rule="evenodd" stroke="none"/></g>';
  }
  if(!validSealTrace(trace))return '';
  const faceLine=isFaceLineTrace(trace);
  const layered=!faceLine&&trace.length>sealTraceLength;
  const size=faceLine?faceLineSize:sealTraceSize;
  let left=size,top=size,right=0,bottom=0;

  function scanPath(encoded,fill){
    const bits=atob(encoded);
    const filled=i=>bits.charCodeAt(i>>3)&1<<(i&7);
    let path='';
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){
      if(!filled(y*size+x))continue;
      const start=x;
      while(x+1<size&&filled(y*size+x+1))x++;
      const width=x-start+1;
      path+=fill?'M'+start+' '+y+'h'+width+'v1h-'+width+'Z':'M'+start+' '+y+'h'+(width-.9);
      left=Math.min(left,start);right=Math.max(right,x);
      top=Math.min(top,y);bottom=Math.max(bottom,y);
    }
    return path;
  }

  const outline=faceLine?'':scanPath(trace.slice(0,sealTraceLength),false);
  const hair=faceLine?scanPath(trace.slice(faceLinePrefix.length),true):layered?scanPath(trace.slice(sealTraceLength),true):'';
  const scale=216/Math.max(1,right-left+1,bottom-top+1);
  const transform='translate(200 225) scale('+scale+') translate('+(-(left+right)/2)+' '+(-(top+bottom)/2)+')';
  return '<g transform="'+transform+'">'+
    (hair?'<path d="'+hair+'" fill="'+ink+'" stroke="none"/>':'')+
    '<path d="'+outline+'" stroke-width="'+(layered?2.05:1.2)+'"/></g>';
}

/*
 * 칭찬 도장 SVG를 만든다. 도장 문구의 글자 폭을 추정해 원 둘레에 배치하고 선택한 잉크색으로 그림과 테두리를 그린다.
 * 왕자·공주·남아·여아는 헤어, 표정, 장식 조합으로 종류마다 10개 도안을 만든다. 남여 도장은 양쪽 캐릭터를 같은 SVG에 합성한다.
 * 배경 사각형을 그리지 않으므로 도장 자체의 배경은 투명하다. 달력, 과일판, 게임 이펙트, 이미지 저장에서 같은 생성기를 쓴다.
 */
function makeSeal(opts){
  const ink=/^#[0-9a-f]{6}$/i.test(opts.color)?opts.color:'#d6273c';
  const chars=Array.from(String(opts.label||'').normalize('NFC').trim()).slice(0,16);
  const solid='fill="'+ink+'" stroke="none"';
  const widths=chars.map(c=>c===' '?0.48:/[!-~]/.test(c)?.72:1.16);
  const total=widths.reduce((a,b)=>a+b,0)||1;
  const size=Math.min(51,400/total);
  let x=-total/2;
  const title=chars.map((c,i)=>{
    const rotation=(x+widths[i]/2)*size*180/(143*Math.PI);x+=widths[i];
    return `<text transform="translate(200 200) rotate(${rotation})" x="0" y="${-143+size*.37}" text-anchor="middle" font-size="${size}" font-weight="900" font-family="Malgun Gothic, Apple SD Gothic Neo, Noto Sans CJK KR, sans-serif" stroke-width="${size*.033}" fill="${ink}">${c.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')}</text>`;
  }).join('');
  function star(x,y,r){
    return `<polygon ${solid} points="${Array.from({length:10},(_,i)=>{const t=i*Math.PI/5;const d=i%2?r*.46:r;return [x+Math.sin(t)*d,y-Math.cos(t)*d].join(',')}).join(' ')}"/>`;
  }

  const royal=['pair','girl','boy'].includes(opts.kind);
  const pair=opts.kind==='pair';
  function face(girl,x,y,k,angle,n=opts.variant||0,royal=!['childBoy','childGirl'].includes(opts.kind)){
    const path=(d,w=5)=>`<path d="${d}" stroke-width="${w}"/>`;
    const fill=d=>`<path ${solid} d="${d}"/>`;
    const dot=(u,v,r)=>`<circle ${solid} cx="${u}" cy="${v}" r="${r}"/>`;
    const hair=[
      'L-37 -26 -34 -16 -9 -35 -10 -21 16 -35 17 -23 34 -30 60 0',
      'Q-55 -22 -12 -33 L-17 -22 Q12 -23 24 -43 Q32 -22 60 0',
      'Q-50 -10 -53 -27 L-27 -24 -23 -36 -21 -24 13 -24 18 -35 21 -24 49 -26 60 0',
      'Q-55 -27 -37 -21 Q-22 -15 -16 -32 Q0 -15 16 -32 Q29 -14 43 -24 L60 0',
      'Q-50 -19 -30 -22 Q-6 -26 0 -47 Q12 -24 31 -22 Q50 -20 60 0',
      'L-36 -33 -24 -20 -10 -32 1 -20 14 -35 31 -19 40 -33 60 0',
      'Q-38 -44 10 -36 Q7 -27 -8 -27 C32 -9 23 -52 60 0',
      'L-46 -32 Q-20 -16 0 -31 Q23 -16 46 -32 L60 0',
      'Q-52 -25 -24 -28 Q-4 -28 9 -41 Q28 -27 40 -32 L60 0',
      'Q-46 -34 -12 -24 Q-12 -37 2 -39 L20 -24 18 -36 Q49 -31 60 0'
    ];
    const fringe=hair[girl?[4,2,1,3,7,6,9,5,0,8][n]:n];
    const back=[
      'M-60 -15 Q-69 19 -81 35 Q-71 53 -39 48',
      'M-49 -39 C-90 -54 -87 -10 -77 0 L-87 17 Q-76 29 -58 19',
      'M-42 -45 Q-73 -59 -75 -6 Q-74 39 -70 55 L-29 53',
      'M-40 -45 C-45 -96 -99 -68 -74 -32 Q-68 -24 -55 -26',
      'M-42 -44 Q-74 -44 -68 -3 Q-84 37 -47 44',
      'M-36 45 Q-67 72 -72 41 Q-91 22 -67 23',
      'M-52 -22 Q-82 -36 -75 -5 Q-96 26 -72 38 Q-65 57 -31 54',
      'M-39 -44 C-83 -80 -98 -25 -73 -23 L-62 -17',
      'M-45 -33 Q-77 -6 -64 16 L-71 44 L-36 44',
      'M-50 -35 C-76 -33 -64 -10 -72 9 Q-84 19 -69 28 Q-85 47 -41 47'
    ];
    const twice=d=>d+'<g transform="scale(-1 1)">'+d+'</g>';
    const eyes=[path('M-34 5 Q-25 -10 -16 5'),dot(-24,1,6),path('M-34 -4 L-18 2 -34 7'),path('M-34 3 Q-25 12 -16 3'),star(-24,1,11)];
    const eyePairs=[[0,0],[1,1],[1,0],[2,2],[3,3],[4,4],[0,1],[1,1],[0,0],[1,1]];
    const [l,r]=eyePairs[n];
    const mouth=[path('M-18 22 Q0 47 18 22'),fill('M-17 21 H17 Q14 40 0 40 Q-15 40 -17 21'),path('M-12 24 Q0 34 13 22'),path('M-16 21 Q0 25 16 21 Q0 53 -16 21Z'),path('M-12 23 Q0 35 12 23')][n%5];
    const crowns=[
      'M-25 3 L-34 -29 -13 -18 0 -40 13 -18 34 -29 25 3Z',
      'M-30 3 L-38 -24 Q-13 -8 0 -39 Q13 -8 38 -24 L30 3Z',
      'M-27 2 L-35 -34 -17 -21 -11 -36 0 -20 11 -36 17 -21 35 -34 27 2Z',
      'M-26 2 Q-51 -34 -16 -28 Q0 -54 16 -28 Q51 -34 26 2Z',
      'M-33 2 L-36 -19 -22 -14 0 -40 22 -14 36 -19 33 2Z'
    ];
    const gem=girl?fill('M0 -5 C-24 -21 -6 -26 0 -18 C7 -26 23 -21 0 -5'):star(0,-12,10);
    const crown=`<g transform="translate(0 -68) rotate(${[6,-9,0,0,9,-7,5,0,-8,0][n]})">${path(crowns[n%5],5)}${gem}${n%5===0?dot(-34,-29,5)+dot(34,-29,5)+dot(0,-40,5):''}</g>`;
    const bow=fill('M0 -66 Q-48 -111 -35 -51 L0 -61 Q47 -35 34 -86 Q22 -88 0 -66Z');
    const hats=[
      path('M-4 -64 Q-19 -92 0 -91 Q14 -89 6 -79'),
      fill('M-62 -34 Q-58 -101 9 -86 Q52 -82 59 -40 L92 -34 L81 -26 L26 -34Z'),
      twice(path('M-48 -47 C-98 -55 -55 -104 -31 -66')),
      fill('M-40 -55 L-55 -86 -19 -71 -15 -96 4 -75 33 -91 33 -55Z'),
      path('M-58 -37 Q-64 -82 -23 -83 Q25 -94 58 -39 M-67 -38 H69'),
      path('M-52 -35 Q-83 -68 -35 -78 L15 -88 Q50 -90 54 -35 M-14 -85 l-6 -9'),
      path('M-59 -22 C-76 -104 73 -104 59 -22')+twice(fill('M-68 -18 Q-87 -14 -78 17 L-65 21Z')),
      fill('M-48 -48 Q-69 -74 -21 -73 L28 -85 L56 -34Z')+dot(30,-87,9),
      path('M-64 -19 L-59 -39 Q0 -57 59 -39 L64 -19',7),
      path('M-47 -43 L-28 -96 0 -65 28 -96 47 -43')
    ];
    const accessory=royal?crown:(girl?[bow,hats[1],hats[2],bow,hats[4],hats[5],hats[6],bow,hats[8],hats[9]][n]:hats[n]);
    return `<g transform="translate(${x} ${y}) rotate(${angle}) scale(${k})" stroke-width="6">
    ${girl?twice(path(back[n])):''}
    ${path('M-58 -5 C-86 -14 -80 22 -58 19 M58 -5 C86 -14 80 22 58 19')}
    ${path('M-60 -4 C-61 -44 -35 -64 0 -64 C35 -64 61 -44 60 -4 C65 34 34 58 0 58 C-34 58 -65 34 -60 -4Z',6)}
    ${fill('M-60 0 '+fringe+' C63 -89 -63 -89 -60 0Z')}
    ${eyes[l]}<g transform="scale(-1 1)">${eyes[r]}</g>
    ${n===7||n===9?twice('<circle cx="-24" cy="1" r="16" stroke-width="4"/>')+path('M-8 0 Q0 -5 8 0',4):''}
    ${mouth}${twice(path('M-43 17l-4 6M-34 17l-4 6',4))}${accessory}</g>`;
  }
  function partner(girl,left){
    const id=(girl?opts.female:opts.male)||0;
    return face(girl,left?123:277,240,.86,left?5:-5,id%10,id<10);
  }
  const traced=opts.kind==='trace';
  const faces=traced?renderSealTrace(opts.trace,ink):pair?partner(!!opts.flip,true)+partner(!opts.flip,false):face(['girl','childGirl'].includes(opts.kind),200,royal?238:225,royal?1.06:1.12,0);
  const decorations=!traced||opts.traceDecorations===true;
  const frame=decorations?'<circle cx="200" cy="200" r="190" stroke-width="12"/><circle cx="200" cy="200" r="178" stroke-width="3"/>':'';
  const visibleTitle=decorations&&(!traced||!opts.trace?.hasText)?title:'';
  const stars=opts.thumb||!decorations?'':[0,1,2,3,4].map(i=>{const t=(i-2)*.314;return star(200+145*Math.sin(t),200+145*Math.cos(t),[11,15,20,15,11][i])}).join('');
  const sideStars=opts.thumb||!decorations?'':pair?star(200,160,12):star(77,226,18)+star(323,226,18);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1200" viewBox="0 0 400 400" fill="none" stroke="${ink}" stroke-linejoin="round" stroke-linecap="round">${frame}${visibleTitle}${faces}${stars}${sideStars}</svg>`;
}
/*
 * 도장 편집기의 상태를 관리한다. ganada.stamps.v2에는 SVG 대신 문구, 색상, 도안 번호, 좌우 배치 값을 저장한다.
 * 사용자 도안은 사진에서 정리한 윤곽선과 특징 좌표를 저장한다. 이전 비율형·비트 배열 도안도 계속 읽는다.
 * 남여 도장의 각 캐릭터 번호는 0~9가 왕자 또는 공주, 10~19가 남아 또는 여아다. 마지막으로 선택한 좌우 콤보에 맞춰 도안 목록을 그린다.
 * 홈의 칭찬 도장 만들기 메뉴가 편집기를 직접 연다. 확인 시 도안을 저장 목록 맨 앞에 두고 save 콜백으로 현재 도장과 홈 아이콘에 적용한 뒤 홈으로 돌아온다. 목록에서 삭제하면 저장 목록을 갱신한다.
 * SVG 저장은 생성된 벡터를 그대로 내보내고, PNG 저장은 캔버스에 그려 래스터 이미지로 내보낸다.
 */
// 기존 도장 편집창은 닫지 않는다. 별도 화면을 닫을 때만 AI 편집기와 이벤트를 해제한다.
function setupFaceLineScreen(applyFaceLine){
  const screen=document.getElementById('faceLineScreen');
  const view=document.getElementById('faceLineView');
  document.getElementById('openFaceLine').onclick=()=>{
    if(screen.open)return;
    const frame=document.createElement('iframe');
    frame.title='Face-line 사진 및 도장 편집';
    frame.src='../../face-line/faceline.html';
    const frameOrigin=new URL(frame.src,location.href).origin;
    const requestId=Date.now()+'-'+Math.random().toString(36).slice(2);
    function onMessage(event){
      if(event.origin!==frameOrigin || event.source!==frame.contentWindow ||
         event.data?.requestId!==requestId)return;
      if(event.data?.type==='face-line:return'){
        screen.close();
        return;
      }
      if(event.data?.type==='face-line:svg-ready'&&typeof event.data.svg==='string'){
        screen.close();
        applyFaceLine(event.data.svg,event.data.stampText);
      }
    }
    frame.addEventListener('load',()=>{
      frame.contentWindow.postMessage({type:'face-line:connect',requestId,includeStampTextMetadata:true},frameOrigin);
    },{once:true});
    screen.addEventListener('close',()=>{
      window.removeEventListener('message',onMessage);
      frame.remove();
    },{once:true});
    window.addEventListener('message',onMessage);
    screen.showModal();
    view.append(frame);
  };
}

function setupDesigner(save){

  const get=id=>document.getElementById(id);
  const dialog=get('designer'),label=get('sealLabel'),color=get('sealColor'),note=get('sealNote');
  const homeMessage=get('sealHomeMessage');
  const choices=dialog.querySelectorAll('[data-kind]');
  const defaults={label:'참! 잘했어요',color:'#d6273c',kind:'pair',variant:0};
  const importedLabelDefault='참! 잘했어요^^!';
  const key='ganada.stamps.v2';
  const names={boy:'왕자',girl:'공주',childBoy:'남아',childGirl:'여아',pair:'남여',trace:'사용자 도안'};
  const safeId=id=>Number.isInteger(id)&&id>=0&&id<20?id:0;
  const pairData=o=>({male:safeId(o.male),female:safeId(o.female),flip:o.flip===true});
  function clean(o){
    if(!o || typeof o.label!=='string' ||
       (!o.label.trim()&&!(o.kind==='trace'&&o.traceDecorations!==true)) ||
       !/^#[a-f0-9]{6}$/i.test(o.color) || !Object.prototype.hasOwnProperty.call(names,o.kind))return null;
    if(o.kind==='trace'&&!validSealTrace(o.trace))return null;
    return {label:o.label.slice(0,16),color:o.color,kind:o.kind,variant:Number.isInteger(o.variant)&&o.variant>=0&&o.variant<10?o.variant:0,...(o.kind==='pair'?pairData(o):o.kind==='trace'?{trace:o.trace,traceDecorations:o.traceDecorations===true}:{})};
  }
  let saved=[];
  try{
    const data=JSON.parse(localStorage.getItem(key));
    if(Array.isArray(data))saved=data.map(clean).filter(Boolean);
    if(!Array.isArray(data)){const old=clean(JSON.parse(localStorage.getItem('ganada.stamp.v1')));if(old)saved=[old]}
  }catch{}
  let state=saved[0]||defaults,kind,variant,graphic,trace,traceDecorations=false;
  let duo=pairData(state),leftActive=true;
  const role=left=>(left===duo.flip?'female':'male');
  const faceKind=(who,id)=>who==='female'?(id<10?'girl':'childGirl'):(id<10?'boy':'childBoy');
  function remember(){
    if(kind==='pair'||kind==='trace')return;
    const female=kind==='girl'||kind==='childGirl';
    duo[female?'female':'male']=variant+(kind.startsWith('child')?10:0);
    leftActive=role(true)===(female?'female':'male');
  }
  const options=()=>({label:label.value.trim(),color:color.value,kind,variant,...(kind==='pair'?duo:kind==='trace'?{trace,traceDecorations}:{})});
  function syncPair(){
    const pair=kind==='pair';
    get('pairPanel').hidden=!pair;
    if(!pair)return;
    for(const left of [true,false]){
      const select=get(left?'leftFace':'rightFace'),who=role(left);
      // 포커스를 옮길 때 열린 목록을 다시 만들지 않는다.
      if(select.pairRole!==who){
        const categories=who==='female'?['girl','childGirl']:['boy','childBoy'];
        select.innerHTML=categories.map(c=>`<option value="${c}">${names[c]}</option>`).join('');
        select.pairRole=who;
      }
      const selected=faceKind(who,duo[who]);
      if(select.value!==selected)select.value=selected;
      select.setAttribute('data-active',String(left===leftActive));
      const activate=()=>{
        if(leftActive===left)return;
        leftActive=left;patterns();refresh();
      };
      select.onfocus=select.onpointerdown=select.onclick=activate;
      select.onchange=()=>{
        const offset=select.value.startsWith('child')?10:0;
        duo[who]=offset+duo[who]%10;
        leftActive=left;patterns();refresh();
      };
    }
  }
  get('swapFaces').onclick=()=>{duo.flip=!duo.flip;leftActive=!leftActive;patterns();refresh()};

  function refresh(){
    note.textContent='';
    const opts=options();
    graphic=makeSeal(opts);
    get('sealPreview').innerHTML=graphic;
    get('openFaceLine').setAttribute('aria-pressed',String(kind==='trace'));
    choices.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.kind===kind)));
    dialog.querySelectorAll('[data-ink]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.ink===opts.color)));
    get('patterns').querySelectorAll('button').forEach((b,i)=>b.setAttribute('aria-pressed',String(i===(kind==='pair'?duo[role(leftActive)]%10:variant))));
    get('traceDecorationOption').hidden=kind!=='trace';
    get('traceDecorations').checked=kind==='trace'&&traceDecorations;
    const traceHasText=kind==='trace'&&trace?.hasText===true;
    get('sealLabel').disabled=traceHasText;
    const needsImage=kind==='trace'&&!validSealTrace(trace);
    const needsLabel=!opts.label&&(kind!=='trace'||traceDecorations);
    for(const id of ['sealApply','savePng','saveSvg'])get(id).disabled=needsLabel||needsImage;
    if(needsLabel)note.textContent='도장에 넣을 문구를 입력해 주세요.';
    else if(traceHasText)note.textContent='Face-line 문구가 도안에 포함되어 있어 별도 문구는 표시하지 않아요.';
    else if(kind==='trace'&&!traceDecorations)note.textContent='원본 도안을 그대로 표시합니다. 문구와 장식은 체크박스를 선택하면 추가됩니다.';
  }
  function patterns(){
    syncPair();
    const who=role(leftActive);
    const category=kind==='pair'?faceKind(who,duo[who]):kind;
    const grid=get('patterns');grid.replaceChildren();
    if(kind==='trace')return;
    for(let i=0;i<10;i++){
      const button=document.createElement('button');
      button.setAttribute('aria-label',names[category]+' '+(i+1)+'번');
      const icon=makeSeal({label:'',color:'#513b83',kind:category,variant:i,thumb:true}).replace('viewBox="0 0 400 400"','viewBox="95 114 210 198"');
      button.innerHTML=icon+'<span>'+(i+1)+'</span>';
      button.onclick=()=>{
        if(kind==='pair'){duo[who]=Math.floor(duo[who]/10)*10+i;syncPair()}
        else{variant=i;remember()}
        refresh()
      };
      grid.appendChild(button);
    }
  }
  let pendingFaceLineImport=false;
  function loadSettings(o){
    pendingFaceLineImport=false;
    label.value=o.label;color.value=o.color;kind=o.kind;variant=o.variant;trace=o.trace;
    traceDecorations=o.kind==='trace'&&o.traceDecorations===true;
    if(kind==='pair'){duo=pairData(o);leftActive=true}else remember();
    patterns();refresh();
  }
  function removeSavedSeal(index){
    const removed=saved[index];
    const next=saved.filter((_,i)=>i!==index);
    try{localStorage.setItem(key,JSON.stringify(next))}
    catch{note.textContent='도장을 삭제하지 못했어요. 브라우저 저장 공간을 확인해 주세요.';return}

    const wasPreviewed=JSON.stringify(options())===JSON.stringify(removed);
    saved=next;
    if(index===0){
      state=saved[0]||defaults;
      const svg=makeSeal(state);
      save(svg,state);
    }
    if(wasPreviewed)loadSettings(state);
    shelf();
    note.textContent='목록에서 도장을 삭제했어요.';
    const buttons=get('shelf').querySelectorAll('.sealDelete');
    (buttons[Math.min(index,buttons.length-1)]||label).focus();
  }
  function shelf(){
    const list=get('shelf');list.replaceChildren();
    get('shelfTitle').textContent='내 도장 · '+saved.length+'개';
    if(!saved.length){list.textContent='저장한 도장이 여기에 표시돼요.';return}
    saved.forEach((o,i)=>{
      const card=document.createElement('div');
      card.className='sealCard';
      const b=document.createElement('button');
      b.type='button';
      b.className='sealPick';
      b.innerHTML=makeSeal(o);
      b.title=o.label+' · '+names[o.kind];
      b.setAttribute('aria-label',b.title);
      if(i===0)b.insertAdjacentHTML('beforeend','<span>사용 중</span>');
      b.onclick=()=>{loadSettings(o);note.textContent='확인을 누르면 이 도장이 저장되고 적용돼요.'};

      const remove=document.createElement('button');
      remove.type='button';
      remove.className='sealDelete';
      remove.textContent='×';
      remove.setAttribute('aria-label',b.title+' 삭제');
      remove.onclick=()=>removeSavedSeal(i);
      card.append(b,remove);
      list.appendChild(card);
    });
  }
  for(const [name,ink] of Object.entries({'빨강':'#d6273c','주황':'#e36214','초록':'#088260','파랑':'#215cbe','보라':'#7943ba','검정':'#22212c'})){
    const b=document.createElement('button');b.title=name;b.setAttribute('aria-label',name);b.dataset.ink=ink;b.style.backgroundColor=ink;
    b.onclick=()=>{color.value=ink;refresh()};color.before(b);
  }
  choices.forEach(b=>b.onclick=()=>{pendingFaceLineImport=false;kind=b.dataset.kind;variant=0;traceDecorations=false;
    if(kind!=='pair'){
      const who=kind==='girl'||kind==='childGirl'?'female':'male';
      if(faceKind(who,duo[who])===kind)variant=duo[who]%10;
      remember();
    }
    patterns();refresh()});
  label.oninput=color.oninput=refresh;
  get('traceDecorations').onchange=()=>{
    traceDecorations=get('traceDecorations').checked;
    refresh();
  };
  get('sealApply').onclick=()=>{
    const o=options();
    if((!o.label&&(o.kind!=='trace'||o.traceDecorations))||(o.kind==='trace'&&!validSealTrace(o.trace)))return;
    const next=[o,...saved.filter(v=>JSON.stringify(v)!==JSON.stringify(o))];
    let stored=true;
    try{localStorage.setItem(key,JSON.stringify(next))}
    catch{
      if(pendingFaceLineImport){
        note.textContent='도장을 저장하지 못했어요. 브라우저 저장 공간을 확인한 뒤 다시 눌러 주세요.';
        return;
      }
      stored=false;
    }
    saved=next;state=o;save(graphic,state);
    homeMessage.hidden=stored;
    homeMessage.textContent=stored?'':'브라우저에 저장하지 못해 이번 실행에만 적용했어요.';
    pendingFaceLineImport=false;
    dialog.close();
  };
  dialog.addEventListener('close',()=>{pendingFaceLineImport=false});
  function applyFaceLine(svg,stampText){
    let next;
    try{
      next=readFaceLineTrace(svg);
    }
    catch(error){
      note.textContent=error.name==='Error'?error.message:'이 브라우저에서 도안을 불러오지 못했어요.';
      return;
    }
    const importedText=typeof stampText==='string'?stampText.trim():'';
    label.value=(importedText||importedLabelDefault).slice(0,16);
    if(isFaceLineVectorTrace(next))next.hasText=Boolean(importedText);
    pendingFaceLineImport=true;
    trace=next;kind='trace';variant=0;traceDecorations=false;
    patterns();refresh();
    if(label.value.trim())note.textContent='도안을 불러왔어요. 확인을 누르면 내 도장에 저장돼요.';
  }
  setupFaceLineScreen(applyFaceLine);
  get('editSeal').onclick=()=>{
    homeMessage.hidden=true;
    homeMessage.textContent='';
    duo=pairData(state);loadSettings(state);shelf();dialog.showModal();dialog.scrollTop=0;
    const panel=dialog.querySelector?.('.settings');
    if(panel) panel.scrollTop=0;
  };
  function download(blob,ext){
    const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='칭찬도장.'+ext;
    document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  }
  const vector=()=>new Blob([graphic],{type:'image/svg+xml;charset=utf-8'});
  get('saveSvg').onclick=()=>download(vector(),'svg');
  get('savePng').onclick=async()=>{
    const url=URL.createObjectURL(vector());
    try{
      const img=new Image();img.src=url;await img.decode();
      const c=document.createElement('canvas');c.width=c.height=1200;
      c.getContext('2d').drawImage(img,0,0,1200,1200);
      const blob=await new Promise(resolve=>c.toBlob(resolve,'image/png'));
      if(!blob)throw Error();download(blob,'png');
    }catch{note.textContent='PNG 변환에 실패했어요. SVG로 저장해 주세요.'}
    finally{URL.revokeObjectURL(url)}
  };
  save(makeSeal(state),state);
  return {
    exportList:()=>saved,
    valid:o=>!!clean(o),
    restore(list){
      saved=list.map(clean);
      state=saved[0]||defaults;
      const svg=makeSeal(state);
      save(svg,state);
      try{localStorage.setItem(key,JSON.stringify(saved));localStorage.removeItem('ganada.stamp.v1')}
      catch{get('sealMessage').textContent='도장 보관함은 이번 실행에만 적용됐어요.'}
    }
  };
}
