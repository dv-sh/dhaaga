// One illustrated panel for this drive. Only aggregate demo counts are public.
const quiltGoal=32;
const demoDeliveries=28;
let shownPieces=0;
const missing=[9,22,12,19];

function delhiQuilt(count){
  const repeat=(n,draw)=>Array.from({length:n},(_,i)=>draw(i)).join('');
  const buildings=repeat(24,i=>{
    const y=320-(i*17%7)*10;
    return `<g transform="translate(${40*i} ${y})"><path d="M0 90V0H40V90" fill="${['#764564','#9f5360','#623d61'][i%3]}"/><path d="M5 15H34M5 31H34" stroke="#fbb963" stroke-width="6" stroke-dasharray="6 5"/></g>`;
  });
  const stitches=repeat(32,i=>{
    const unfinished=missing.indexOf(i)>=count;
    return `<g data-piece="${i}" transform="translate(${i%8*120} ${Math.floor(i/8)*135})">
      ${unfinished?'<rect width="120" height="135" fill="#392f50"/><path d="M48 67h24M60 55v24" stroke="#dbc4ac" stroke-width="3"/>':''}
      <rect x="3" y="3" width="114" height="129" rx="5" fill="none" stroke="#fff4ce" stroke-dasharray="5 4" stroke-width="1.4" opacity="${unfinished?.85:.36}"/>
    </g>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540" width="1920" height="1080" role="img" aria-label="Delhi after dark, a stitched panorama with Qutub Minar, India Gate and the Lotus Temple">
  <defs>
    <pattern id="weave" width="5" height="5" patternUnits="userSpaceOnUse">
      <path d="M0 0H5M0 0V5" stroke="#fff5c6" opacity=".16"/><path d="M0 3H5M3 0V5" stroke="#250f37" opacity=".18"/>
    </pattern>
    <pattern id="hem" width="48" height="36" patternUnits="userSpaceOnUse">
      <rect width="48" height="36" fill="#1b3e47"/><path d="M0 18 24 0 48 18 24 36Z" fill="#dd633c"/><path d="M12 18 24 8 36 18 24 28Z" fill="#ffda88"/>
    </pattern>
    <g id="tree"><path d="M0 10Q-56 10-16-70Q1-105 20-60Q56 10 0 10" fill="#27615b"/><path d="M0 20V-54M0-13l16-20M0-26l-13-15" stroke="#132f40" stroke-width="4"/></g>
  </defs>
  <rect width="960" height="540" fill="#302948"/>
  <path fill="#624269" d="M0 185Q180 55 410 161T960 103V430H0Z"/>
  <path fill="#b75763" d="M0 240Q205 300 400 198T960 220V400H0Z"/>
  <path fill="#eb8052" d="M0 244Q126 177 424 258T960 217V400H0Z"/>
  <circle cx="580" cy="173" r="99" fill="#ffc85c"/>
  <path d="M0 292Q132 227 410 283T960 255V400H0Z" fill="#ffb452"/>
  ${repeat(43,i=>`<circle cx="${(149*i+41)%959}" cy="${46+(29*i)%98}" r="${i%3+1}" fill="#ffe4ab"/>`)}
  ${buildings}
  <g fill="#da7249" stroke="#632f42" stroke-width="4">
    <path d="M138 368 171 96H189L221 368Z"/>
    ${repeat(5,i=>`<path d="M${164-i*6} ${112+i*51}h${32+i*12}l-4 12h-${24+i*12}Z" fill="#ffb860"/>`)}
    <path d="M180 83v15M169 99q11-25 22 0Z"/>
  </g>
  <path fill="#26273d" d="M0 375Q250 316 500 366T960 347V540H0Z"/>
  <g stroke="#7c383d" stroke-width="5">
    <path d="M382 405V380H398V214H386V189H412V166H449V150H511V166H548V189H574V214H562V380H578V405H518V303a38 38 0 0 0-76 0v102Z" fill="#fa9c4e"/>
    <path d="M386 212H574M410 221V379M550 221V379M420 184H540M411 367H438M522 367H550"/>
    <path d="M422 330V298a58 58 0 0 1 116 0V330" stroke="#ffdc84" fill="none" stroke-dasharray="6 5"/>
  </g>
  <g transform="translate(773 365)" stroke="#823e51" stroke-width="4">
    ${[-58,-32,0,32,58].map(a=>`<path transform="rotate(${a})" d="M0 0Q-60-53 0-137Q60-53 0 0" fill="${a?'#f8ab74':'#ffe4aa'}"/>`).join('')}
    <path d="M-110 0H110" stroke="#ffce74" stroke-width="10"/>
  </g>
  ${[26,80,255,335,614,925,890].map((x,i)=>`<use href="#tree" transform="translate(${x} 386) scale(${1+i%3*.32})"/>`).join('')}
  <path d="M0 389Q160 367 410 408T960 374V540H0Z" fill="#13484b"/>
  <path d="M0 410Q314 505 521 432T960 421V540H0Z" fill="#162e3d"/>
  <g transform="translate(300 427)">
    <path d="M-300 36H660" stroke="#ce815f" stroke-width="7"/>
    <path d="M0 30V0Q0-10 12-10H343Q364-10 374 30Z" fill="#ffdd9c"/>
    ${repeat(15,i=>`<rect x="${9+23*i}" y="-3" width="17" height="15" rx="3" fill="#3c3250"/>`)}
    <path d="M0 20H369" stroke="#dc503d" stroke-width="6"/>
  </g>
  <rect width="960" height="36" fill="url(#hem)"/><rect y="504" width="960" height="36" fill="url(#hem)"/>
  ${stitches}<rect width="960" height="540" fill="url(#weave)"/></svg>`;
}

// Delhi textile studies behind the active quilt.
function futureQuilt(subject){
  const fort=subject==='Red Fort';
  const tower='<path d="M-23 0V-102H-31V-118H-19V-136Q-15-150 0-159Q15-150 19-136V-118H31V-102H23V0Z"/>';
  return `<svg viewBox="0 0 720 400" aria-hidden="true">
    <title>${subject}</title>
    <rect width="720" height="400" fill="${fort?'#923e52':'#24536a'}"/>
    <circle cx="${fort?135:530}" cy="102" r="67" fill="#ffcc73"/>
    ${fort?`<g fill="#f48d59"><rect y="214" width="720" height="186"/>
      ${[70,270,450,650].map(x=>`<g transform="translate(${x} 263)">${tower}</g>`).join('')}
      <path d="M288 294V140H432V294H389V215Q360 159 331 215V294Z"/>
      <path d="M360 140V56l65 14-65 14" stroke="#ffe4ac" stroke-width="5"/></g>`:
      `<g transform="translate(360 333)" fill="#c9ebd9" stroke="#438c8a" stroke-width="5">
       ${[-66,-44,-22,0,22,44,66].map(a=>`<path transform="rotate(${a})" d="M0 0Q-99-98 0-257Q99-98 0 0"/>`).join('')}</g>`}
    <path d="M0 25H720M0 375H720" stroke="#f6d193" stroke-width="18" stroke-dasharray="18 12"/>
  </svg>`;
}

function showQuilt(){
  const rows=[...delivered].map(id=>routes[id]);
  const total=demoDeliveries+rows.length;
  const left=quiltGoal-total;
  $('h1').textContent='Community quilt';
  $('#hero p').textContent='Delhi winter drive';
  $('#art').textContent='28 sample deliveries included';
  $('.tools h2').textContent='My deliveries';
  $('#list').innerHTML=rows.map(r=>`<div class="record">${patch(r)}
    <span><b>${r.from} ${threadPath()} ${r.to} Night Shelter</b><br>${r.items}</span>
    <span>Delivered</span></div>`).join('')||'<p>No deliveries yet.</p>';
  const art=delhiQuilt(rows.length);
  $('#quiltProgress').innerHTML=`<div class="series">
    <div class="upcoming far">${futureQuilt('Lotus Temple')}</div>
    <div class="upcoming near">${futureQuilt('Red Fort')}</div>
    <div class="tapestry">${art}</div>
  </div>
    <div class="milestone" aria-live="polite">
      <h2>Delhi after dark</h2>
      <p>${left?'Every delivery stitches a missing piece into the skyline. Finish the quilt to unlock a wallpaper for everyone.':'The skyline is complete. Everyone in the drive can now take a copy home.'}</p>
      <div class="tally"><b>${total} of ${quiltGoal}</b> deliveries</div>
      <progress max="${quiltGoal}" value="${total}" aria-label="Deliveries completed"></progress>
      <p>${left?left+' more '+(left===1?'delivery':'deliveries')+' to go.':'Goal reached.'} You added ${rows.length} ${rows.length===1?'piece':'pieces'}.</p>
      <button id="reward" class="action">${left?(claimed.size?'Continue a pickup':'Find pickups'):'Save wallpaper'}</button>
    </div>`;
  // Create all the covers before the first paint, then stitch them in delivery order.
  const unseen=rows.length-shownPieces;
  for(let i=0;i<unseen;i++)finishStitch(shownPieces+i+1,i);
  if(unseen){
    $('.tally').setAttribute('role','status');
    $('.tally').insertAdjacentText('afterbegin',unseen+' new '+(unseen===1?'piece':'pieces')+' added. ');
  }
  shownPieces=rows.length;
  $('#reward').onclick=()=>{
    if(left){switchTab(claimed.size>0);return}
    saveSkyline(art);
  };
}

async function saveSkyline(art){
  const image=new Image();
  image.src=URL.createObjectURL(new Blob([art],{type:'image/svg+xml'}));
  try{
    await image.decode();
    const canvas=document.createElement('canvas');
    canvas.width=1920;canvas.height=1080;
    canvas.getContext('2d').drawImage(image,0,0);
    const link=document.createElement('a');
    link.download='Dhaaga-Delhi-after-dark.png';
    link.href=canvas.toDataURL('image/png');
    link.click();
  }catch{
    const link=document.createElement('a');
    link.download='Dhaaga-Delhi-after-dark.svg';
    link.href=image.src;
    link.click();
  }finally{
    setTimeout(()=>URL.revokeObjectURL(image.src),10000);
  }
}
