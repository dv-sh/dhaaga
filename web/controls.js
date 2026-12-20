// Scoped to one open pickup. No click handler commits a guarded action.
function guardPickup(button, complete, slide=false){
  const inDialog=!!button.closest('dialog');
  const duration=2000;
  const lifetime=new AbortController();
  const listen=(node,type,fn)=>node.addEventListener(type,fn,{signal:lifetime.signal});
  let active=null, frame=0, progress=0;
  function paint(value){
    progress=Math.max(0,Math.min(value,1));
    button.style.setProperty('--amount',progress);
    button.classList.toggle('ready',active?.drag ? active.ready : progress===1);
  }
  function reset(){
    clearTimeout(active?.idle);
    active=null;
    button.classList.remove('coasting');
    cancelAnimationFrame(frame);
    button.classList.remove('engaged');
    paint(0);
  }
  function commit(){
    if(!active||inDialog!==dialog.open||!button.isConnected||document.hidden)return reset();
    lifetime.abort();
    reset();
    complete();
  }
  function start(gesture){
    active=gesture;
    button.classList.add('engaged');
    if(gesture.drag)return;
    const begin=performance.now();
    function fill(){
      if(!active)return;
      paint((performance.now()-begin)/duration);
      if(progress===1)commit();
      else frame=requestAnimationFrame(fill);
    }
    fill();
  }
  listen(button,'pointerdown',e=>{
    if(active||!e.isPrimary||e.button!==0)return;
    const drag=slide && !!e.target.closest('.handle');
    if(slide&&!drag)return;
    button.setPointerCapture(e.pointerId);
    start({pointer:e.pointerId,drag,x:e.clientX,samples:[[e.timeStamp,e.clientX]],peak:0});
  });
  function move(e){
    if(active?.pointer!==e.pointerId)return;
    const box=button.getBoundingClientRect();
    if(e.clientY<box.top-6||e.clientY>box.bottom+6||
       (!active.drag&&(e.clientX<box.left||e.clientX>box.right)))return reset();
    if(!active.drag)return;
    const width=button.clientWidth-56;
    const position=(e.clientX-active.x)/width;
    // Project the most recent 90ms of movement. A pause or reversal withdraws momentum.
    const samples=active.samples;
    samples.push([e.timeStamp,e.clientX]);
    while(samples.length>1 && samples[0][0]<e.timeStamp-90)samples.shift();
    const [time,x]=samples[0];
    const speed=(e.clientX-x)/Math.max(16,e.timeStamp-time);
    active.peak=Math.max(active.peak,position);
    const projected=position+Math.min(.38,Math.max(0,speed)*135/width);
    active.ready=position>=.97 || (position>=.62 && projected>=1 && active.peak-position<.02);
    paint(position);
    clearTimeout(active.idle);
    if(active.ready && position<.97){
      active.idle=setTimeout(()=>{
        if(active?.samples!==samples)return;
        active.ready=false;
        paint(position);
      },90);
    }
  }
  listen(button,'pointermove',move);
  listen(button,'pointerup',e=>{
    if(active?.pointer!==e.pointerId)return;
    move(e);
    if(active?.drag&&active.ready){
      if(paused||progress>=.99)return commit();
      // Let the thumb finish the last few pixels before dismissing the dialog.
      active.pointer=null;
      button.classList.add('coasting');
      paint(1);
      const gesture=active;
      setTimeout(()=>{if(active===gesture)commit()},125);
    }
    else reset();
  });
  for(const event of ['pointercancel','lostpointercapture'])listen(button,event,e=>{
    if(active?.pointer===e.pointerId)reset();
  });
  listen(button,'contextmenu',e=>e.preventDefault());
  listen(button,'keydown',e=>{
    if(![' ','Enter'].includes(e.key))return;
    e.preventDefault();
    if(!active&&!e.repeat)start({key:e.key});
  });
  listen(button,'keyup',e=>{if(active?.key===e.key)reset()});
  listen(button,'blur',reset);
  listen(window,'blur',reset);
  listen(document,'visibilitychange',reset);
  listen(dialog,'cancel',reset);
  if(inDialog)listen(dialog,'close',()=>{reset();lifetime.abort()});
  return ()=>{reset();lifetime.abort()};
}

function pickupSelectors(){
  const controls=document.createElement('div');
  controls.className='selectors';
  document.querySelector('header').append(controls);
  const pin=document.querySelector('header label svg').outerHTML;
  const sky='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M2 17h20M5 21h14M6 15a6 6 0 0 1 12 0M12 2v4M3 6l3 3m15-3-3 3"/></svg>';
  const scenes=['Follows local time','Morning fog','Evening light','Snow and moonlight'];
  for(const select of [area,$('#light')]){
    const place=select===area;
    const title=place?'Starting area':'Winter scene';
    const group=document.createElement('div');
    group.className='chooser';
    group.innerHTML=`<button class="current" aria-expanded="false" aria-controls="${select.id}Menu">
      ${place?pin:sky}<span></span><svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M2 5l5 5 5-5" fill="none" stroke="currentColor" stroke-width="1.7"/></svg>
      </button><div class="choices" id="${select.id}Menu" hidden><strong>${title}</strong></div>`;
    controls.append(group);
    const toggle=group.querySelector('.current'),panel=group.querySelector('.choices');
    const options=[...select.options].map((option,i)=>{
      const button=document.createElement('button');
      button.innerHTML=`<span>${option.text}</span><small>${place?'New Delhi':scenes[i]}</small>`;
      panel.append(button);
      button.onclick=()=>{
        close(true);
        if(select.selectedIndex===i)return;
        select.selectedIndex=i;
        select.dispatchEvent(new Event('change',{bubbles:true}));
      };
      return button;
    });
    function sync(){
      const name=select.selectedOptions[0].text;
      toggle.querySelector('span').textContent=name;
      toggle.setAttribute('aria-label',title+', '+name);
      options.forEach((b,i)=>b.ariaPressed=i===select.selectedIndex);
    }
    function close(focus=false){
      panel.hidden=true;
      toggle.ariaExpanded='false';
      if(focus)toggle.focus();
    }
    function open(){
      if(place){
        const available=activeRoutes().filter(r=>!claimed.has(r.id)&&!delivered.has(r.id));
        options.forEach((button,i)=>{
          const minutes=Math.min(...available.map(r=>r.approach[i]));
          button.querySelector('small').textContent=available.length?
            `Nearest open pickup in ${minutes} min`:'No open pickups';
        });
      }
      panel.hidden=false;
      toggle.ariaExpanded='true';
      options[select.selectedIndex].focus();
    }
    toggle.onclick=()=>panel.hidden?open():close();
    group.onkeydown=e=>{
      if(e.key==='Escape'){close(true);return}
      if(!['ArrowUp','ArrowDown','Home','End'].includes(e.key))return;
      e.preventDefault();
      if(panel.hidden)return open();
      const i=options.indexOf(document.activeElement);
      const next=e.key==='Home'?0:e.key==='End'?options.length-1:i+(e.key==='ArrowUp'?-1:1);
      options[(next+options.length)%options.length].focus();
    };
    document.addEventListener('pointerdown',e=>{if(!group.contains(e.target))close()});
    group.onfocusout=e=>{if(!group.contains(e.relatedTarget))close()};
    select.addEventListener('change',sync);
    sync();
  }
}
