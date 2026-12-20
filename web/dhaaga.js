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
  return `<span class="swatch fabric${r.id}">${garment(r.id)}</span>`;
}

function threadPath(){
  return `<svg viewBox="0 0 84 32" aria-hidden="true" class="cord">
    <path pathLength="100" fill="none" d="M5 16C17 6 32 30 45 18C62 2 34 1 38 13S61 28 78 16" stroke="#d84420" stroke-width="3" stroke-linecap="round"/>
    <circle cx="5" cy="16" r="4" fill="#d84420"/><circle cx="78" cy="16" r="4" fill="#d84420"/></svg>`;
}

function renderDhaaga(all,shown,urgent){
  $('#journal').ariaPressed=journal;
  if(journal){
    $('#find').ariaPressed=$('#mine').ariaPressed=false;
    $('#filters').hidden=true;
  }
  if(journal)return showQuilt();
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
      '<p>No pickups here yet.</p><button id="reset">'+(mine?'Find pickups':'Clear filters')+'</button>';
  if($('#reset')) $('#reset').onclick=()=>switchTab(false);
}

function openDhaaga(r){
  const hasLoad=collected.has(r.id);
  const action=!mine?'Claim pickup':hasLoad?'Confirm delivery':'Confirm collection';
  dialog.innerHTML=`<form method="dialog"><button aria-label="Close">×</button></form>
    ${patch(r)}<h2 id="destination">${r.to} Night Shelter</h2>
    <p>${r.items} weighing ${r.kg} kg</p>
    <div class="journey ${hasLoad?'loaded':''}">
      <svg viewBox="0 0 40 150" preserveAspectRatio="none" aria-hidden="true">
        <path pathLength="100" d="M18 25C54 45 -16 49 18 75S-12 103 18 125"/>
      </svg>
      <ol><li>Start in ${area.value}<b>${r.start} min</b></li>
      <li>${hasLoad?'Collected at':'Collect at'} ${r.from}<b>8 min</b></li>
      <li>Deliver to ${r.to}<b>${r.ride} min</b></li>
    </ol></div>
    <p>Full trip estimate &nbsp; <b>${r.minutes} min</b></p>
    <button class="action">${action} (preview)</button>
    ${mine&&!hasLoad?'<button id="release">Release pickup</button>':''}`;
  if($('#release')) $('#release').onclick=()=>{
    claimed.delete(r.id);dialog.close();switchTab(false);$('#find').focus();
  };
  dialog.querySelector('.action').onclick=()=>{
    if(!mine)claimed.add(r.id);
    else if(!hasLoad)collected.add(r.id);
    else {
      collected.delete(r.id);
      claimed.delete(r.id);
      delivered.add(r.id);
      dialog.close();$('#journal').click();$('#journal').focus();return;
    }
    dialog.close();
    render();
    const receipt=document.createElement('div');
    receipt.id='receipt';
    receipt.tabIndex=-1;
    receipt.textContent=mine?'Collected. Next stop is '+r.to+' Night Shelter.':r.from+' pickup claimed. ';
    if(!mine){
      const link=document.createElement('button');
      link.textContent='View my pickups';
      link.onclick=()=>switchTab(true);
      receipt.append(link);
    }
    $('#list').before(receipt);
    receipt.focus({preventScroll:true});
    receipt.scrollIntoView({block:'nearest'});
  };
  if(!dialog.open)dialog.showModal();
}

let winterTime='auto';
function paintWinter(){
  const hour=Number(new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',hour:'2-digit',hourCycle:'h23'}).format(new Date()));
  const phase=winterTime==='auto'?(hour>=18||hour<6?'night':hour>=16?'dusk':'mist'):winterTime;
  $('#hero').dataset.phase=phase;
  $('#art').innerHTML=`<img src="delhi.svg#${phase}" alt="">
    <select id="light" aria-label="Delhi winter scene">
    <option value="auto">Delhi time</option><option value="mist">Winter mist</option>
    <option value="dusk">Sunset</option><option value="night">Nightfall</option></select>`;
  $('#light').value=winterTime;
  $('#light').onchange=e=>{winterTime=e.target.value;paintWinter();$('#light').focus()};
}
