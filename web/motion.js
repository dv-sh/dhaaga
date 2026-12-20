// Motion is decorative. State updates and keyboard focus never wait on animation.
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const motionButton=document.querySelector('#motion');
let paused=reduced.matches;
function setMotion(value){
  paused=value;

  document.body.toggleAttribute("data-motion-opt-in",!paused);
  document.body.toggleAttribute('data-still',paused);
  const label=paused?'Play motion':'Pause motion';
  motionButton.title=label;
  motionButton.setAttribute('aria-label',label);
  motionButton.innerHTML=`<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">
    <path d="${paused?'M6 3L21 12 6 21Z':'M5 4H10V20H5ZM14 4H19V20H14Z'}"/></svg>`;
  if(document.body.classList.contains('dhaaga')&&!journal)drawScene(document.body.dataset.phase);
}
motionButton.onclick=()=>setMotion(!paused);
reduced.addEventListener('change',()=>setMotion(reduced.matches));
setMotion(paused);

function drawScene(phase){
  const art=document.querySelector('#art');
  const key=phase+(paused?'-still':'');
  if(art.firstElementChild?.dataset.scene===key)return;
  const scene=document.createElement('div');
  scene.className='winterScene';
  scene.dataset.scene=key;
  const image=new Image();
  image.alt='';
  image.src='delhi.svg#'+key;
  scene.append(image);
  const layers={
    mist:'<path class="fog" d="M45 157H220M330 125H499M470 155H609M90 191H249" stroke="#fff" stroke-linecap="round" stroke-width="13"/><path class="fog near" d="M150 174H339M436 203H583" stroke="#fff" stroke-linecap="round" stroke-width="8"/>',
    dusk:'<g class="flight" fill="none" stroke="#512e3b" stroke-width="3" stroke-linecap="round"><path d="M10 52q11-1 15 6 3-10 13-10M50 35q10 1 13 6 3-7 12-7M72 64q8-1 11 5 3-8 10-8"/></g>',
    night:'<path class="beam" d="M383 130L552 159 551 209 383 138Z" fill="#ffe299" opacity=".35"/><g fill="#ffe79d"><circle cx="382" cy="134" r="5"/><path d="M114 176h7v10h-7zm26 17h7v10h-7zm276-36h7v10h-7zm0 18h7v10h-7z"/></g>'
  };
  scene.insertAdjacentHTML('beforeend',`<svg viewBox="0 0 660 260" aria-hidden="true">${layers[phase]}
    <g fill="none" stroke="white" stroke-width="4" stroke-linecap="round">
    <path class="breath" d="M312 81q8 4 13-2t11 0"/><path class="breath later" d="M312 83q10 3 16 0"/></g></svg>`);
  art.replaceChildren(scene);
}

// Wind-blown wool fibres at dusk, ice crystals at night, fine frost in the mist.
const air=document.createElement('div');
air.className='winterAir';
air.setAttribute('aria-hidden','true');
air.innerHTML=Array.from({length:54},(_,i)=>
  `<i style="left:${(i*37)%101}%;--delay:-${(i*17)%29}s;--speed:${12+i%12}s;--size:${2+i%4}px;--drift:${i%2?56:-44}px"></i>`
).join('');
document.body.prepend(air);

function spring(node,frames,duration){
  if(paused||!node)return;
  node.animate(frames,{duration,easing:'cubic-bezier(.23,.74,.32,1)'});
}

function expandFrom(source,panel){
  const start=source.getBoundingClientRect(),end=panel.getBoundingClientRect();
  const dx=start.left+start.width/2-end.left-end.width/2;
  const dy=start.top+start.height/2-end.top-end.height/2;
  spring(panel,[
    {opacity:.25,transform:`translate(${dx}px,${dy}px) scale(.88,.56)`},
    {opacity:1,transform:'scale(1.012,1.025)',offset:.74},
    {transform:'none'}
  ],310);
}

function confirmMotion(node){
  spring(node,[{transform:'scale(.987,.93)'},{transform:'scale(1.006,1.04)'},{transform:'none'}],330);
}

function finishStitch(count){
  const fabric=document.querySelector('.tapestry svg');
  const square=fabric.querySelector(`[data-piece="${missing[count-1]}"]`);
  if(square){
    const cover=document.createElementNS('http://www.w3.org/2000/svg','rect');
    for(const [k,v] of Object.entries({width:120,height:135,fill:'#392f50'}))cover.setAttribute(k,v);
    square.prepend(cover);
    if(paused)cover.remove();
    else {
      cover.style.transformOrigin='left top';
      const reveal=cover.animate([{transform:'scaleX(1)'},{transform:'scaleX(0)'}],{duration:580,easing:'steps(12)'});
      reveal.onfinish=()=>cover.remove();
    }
  }
  confirmMotion(document.querySelector('.tally'));
}

document.addEventListener('pointerdown',event=>{
  const button=event.target.closest('.dhaaga button');
  if(!button||paused||event.button!==0)return;
  const target=button.querySelector('.action')||button;
  const box=target.getBoundingClientRect();
  target.style.transformOrigin=Math.max(0,Math.min(box.width,event.clientX-box.left))+'px 60%';
  target.classList.add('pressed');
  const release=()=>{
    target.classList.remove('pressed');
    spring(target,[{transform:'scale(1.035,.91)'},{transform:'scale(.98,1.07)'},{transform:'scale(1.01,.98)'},{transform:'none'}],310);
    window.removeEventListener('pointerup',release);
    window.removeEventListener('pointercancel',release);
  };
  window.addEventListener('pointerup',release);
  window.addEventListener('pointercancel',release);
});
