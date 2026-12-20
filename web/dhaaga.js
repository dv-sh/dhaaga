// Preview-only delivery state, shared with the existing concept switcher.
const delivered = new Set();
const collected = new Set();
let journal = false;
const brand = document.querySelector('.brand');
brand.hidden = false;
brand.insertAdjacentHTML('afterbegin', `<svg viewBox="0 0 60 50" aria-hidden="true">
 <g fill="none" stroke="#df4824" stroke-width="4" stroke-linecap="round">
 <circle cx="23" cy="24" r="19"/><path d="M5 24Q19 11 38 13M7 32Q20 18 42 20M12 38Q22 26 41 27M19 42Q28 32 40 34M14 8l7 6M24 6l6 7M37 37Q43 48 57 37"/></g></svg>`);
document.querySelector('#journal').onclick=()=>{
  journal=true;
  render();
};

function patch(r){
  return `<span class="swatch fabric${r.id%4}">${garment(r.id)}</span>`;
}

function threadPath(){
  return `<svg viewBox="0 0 84 32" aria-hidden="true" class="cord">
    <path pathLength="100" fill="none" d="M5 16C17 6 32 30 45 18C62 2 34 1 38 13S61 28 78 16" stroke="#d84420" stroke-width="3" stroke-linecap="round"/>
    <circle cx="5" cy="16" r="4" fill="#d84420"/><circle cx="78" cy="16" r="4" fill="#d84420"/></svg>`;
}

function renderDhaaga(all,shown,urgent){
  const waiting=delivered.size-shownPieces;
  $('#journal').textContent='Community quilt'+(!journal&&waiting?' ('+waiting+')':'');
  $('#journal').ariaPressed=journal;
  if(journal){
    $('#find').ariaPressed=$('#mine').ariaPressed=false;
    $('#filters').hidden=true;
  }
  if(journal){paintWinter();return showQuilt()}
  $('h1').innerHTML=mine?'My pickups':urgent?
    urgent+' shelter'+(urgent===1?' needs':'s need')+'<br>help today.':'Winter pickups';
  $('#hero p').textContent='Starting from '+area.value+', New Delhi';
  paintWinter();
  $('h2').textContent=shown.length+(mine?' claimed':' available')+(shown.length===1?' pickup':' pickups');
  const list=$('#list');
    list.innerHTML=shown.map(r=>`<button class="trip" data-id="${r.id}">
      ${patch(r)}
      <span class="route"><b>${r.from}<span class="sr"> to </span>${threadPath()}${r.to}</b>
        <span>${r.items} &nbsp; / &nbsp; ${r.kg} kg</span></span>
      <span class="urgency">${collected.has(r.id)?'In transit':r.today?'<em>Needed today</em>':'Flexible'}</span>
      <span class="time"><b>${r.minutes} min</b>${!mine && r===all[0]?'<u title="Shortest estimated total trip from your area">Fastest for you</u>':'Total trip'}</span>
      <span class="action">${mine?'Continue':'View pickup'}</span></button>`).join('') ||
      (mine?'<p>You have no active pickups.</p>':'<p>No matching pickups.</p>')+'<button id="reset">'+(mine?'Find pickups':'Clear filters')+'</button>';
  if(!all.length&&delivered.size===routes.length){
    list.innerHTML='<p>All three Delhi quilts are complete.</p><button id="reset">See the collection</button>';
    $('#reset').onclick=()=>$('#journal').click();
  }else if(!mine&&!all.length){
    list.innerHTML='<p>All remaining pickups are in your itinerary.</p><button id="reset">View my pickups</button>';
    $('#reset').onclick=()=>switchTab(true);
  }else if($('#reset')) $('#reset').onclick=()=>switchTab(false);
}

function openDhaaga(r,source){
  const hasLoad=collected.has(r.id);
  const action=mine?'Confirm collection':'Claim pickup';
  const slider=`<button class="guard slide" aria-label="Slide right to deliver, or hold Space for two seconds">
    <span class="slideText">Slide to deliver</span>
    <span class="handle"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12H20M13 5l7 7-7 7"/></svg></span>
    </button><button class="guard alternate"><span>Or hold to deliver for 2 seconds</span></button>`;
  dialog.innerHTML=`<form method="dialog"><button aria-label="Close">×</button></form>
    ${patch(r)}<h2 id="destination">${r.to} Night Shelter</h2>
    <p>${r.items} weighing ${r.kg} kg</p>
    ${r.sizes ? `<div class="packing">${r.sizes.map(line=>`<div>${line}</div>`).join('')}</div>` : ''}
    <div class="journey ${hasLoad?'loaded':''}">
      <svg viewBox="0 0 40 150" preserveAspectRatio="none" aria-hidden="true">
        <path pathLength="100" d="M18 25C54 45 -16 49 18 75S-12 103 18 125"/>
      </svg>
      <ol><li>Start in ${area.value}<b>${r.start} min</b></li>
      <li>${hasLoad?'Collected at':'Collect at'} ${r.from}<b>8 min</b></li>
      <li>Deliver to ${r.to}<b>${r.ride} min</b></li>
    </ol></div>
    <p>Full trip estimate &nbsp; <b>${r.minutes} min</b></p>
    ${hasLoad?slider:`<button class="action">${action} (preview)</button>`}
    ${mine&&!hasLoad?'<button class="guard" id="release"><span>Hold to cancel</span></button>':''}`;
  if($('#release'))guardPickup($('#release'),()=>{
    claimed.delete(r.id);
    dialog.close();
    switchTab(false);


    announcePickup(r.from+' pickup cancelled. It’s available again.');
  });
  function advance(){
    if(!dialog.open)return;
    if(!mine)claimed.add(r.id);
    else if(!hasLoad)collected.add(r.id);
    else {
      collected.delete(r.id);
      claimed.delete(r.id);
      delivered.add(r.id);
      dialog.close();
      render();
      announcePickup('Delivered to '+r.to+' Night Shelter. Thank you!');
      return;
    }
    dialog.close();
    render();
    announcePickup(mine?'Collected. Next stop is '+r.to+' Night Shelter.':r.from+' pickup claimed',mine?null:r);
  }
  if(hasLoad){
    guardPickup(dialog.querySelector('.slide'),advance,true);
    guardPickup(dialog.querySelector('.alternate'),advance);
  }else dialog.querySelector('.action').onclick=advance;
  dialog.showModal();expandFrom(source,dialog);
}

function paintWinter(){
  const hour=Number(new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',hour:'2-digit',hourCycle:'h23'}).format(new Date()));
  const time=$('#light').value;
  const phase=time==='auto'?(hour>=18||hour<6?'night':hour>=16?'dusk':'mist'):time;
  document.body.dataset.phase=phase;
  if(!journal) drawScene(phase);
}

document.querySelector('#light').onchange=paintWinter;
setInterval(()=>{
  if(document.body.classList.contains('dhaaga') && $('#light').value==='auto') paintWinter();
},60000);
function announcePickup(message,route=null){
  const receipt=document.createElement('div');
  receipt.id='receipt';
  receipt.tabIndex=-1;
  receipt.setAttribute('role','status');
  if(route){
    receipt.className='claimTicket';
    receipt.innerHTML=`<svg class="seal" viewBox="0 0 64 64" aria-hidden="true">
      <circle cx="32" cy="32" r="30" fill="#ffd483"/>
      <circle cx="32" cy="32" r="25" fill="none" stroke="#643b26" stroke-dasharray="4 3"/>
      <path d="M17 32l10 10 20-21" fill="none" stroke="#234335" stroke-width="5" stroke-linejoin="round" stroke-linecap="round" pathLength="1"/>
    </svg>
    <div><b>${message}</b><span>${route.to} Night Shelter &nbsp; / &nbsp; ${route.minutes} min estimated trip</span></div>
    <a href="#mine">View my pickups <svg width="21" height="20" viewBox="0 0 21 20" aria-hidden="true"><path d="M2 10h16m-6-6 6 6-6 6" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="2"/></svg></a>
    <button aria-label="Dismiss confirmation">×</button>`;
    receipt.querySelector('a').onclick=e=>{
      e.preventDefault();
      switchTab(true);
      const job=document.querySelector(`.trip[data-id="${route.id}"]`);
      job.focus();
      job.scrollIntoView({block:'nearest'});
    };
    receipt.querySelector('button').onclick=()=>{
      receipt.remove();
      $('#mine').focus({preventScroll:true});
    };
  }else receipt.textContent=message;
  $('#list').before(receipt);
  confirmMotion(receipt);
  receipt.focus({preventScroll:true});
  receipt.scrollIntoView({block:'nearest'});
}
