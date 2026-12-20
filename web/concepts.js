const $ = selector => document.querySelector(selector);
const area = $('#area');
const routes = [
  ['Saket', 'Malviya Nagar', '5 jackets, 4 caps', 3.2, [3,13,24], 13, true, ['Jackets — 2 medium, 2 large, 1 XL','Caps — 4 one size']],
  ['Green Park', 'Hauz Khas', '6 blankets', 5.7, [14,8,15], 9, true],
  ['CR Park', 'Kalkaji', '12 pairs of socks, 6 caps', 1.8, [14,20,14], 12, false, ['Socks — 7 pairs medium, 5 pairs large','Caps — 6 one size']],
  ['IIT Delhi', 'Lodhi Colony', '20 blankets', 19, [18,4,19], 22, false],
  ['Hauz Khas','Mehrauli','4 jackets',2.4,[17,3,17],16,true,['Jackets — 2 medium, 2 large']],
  ['Saket','Khanpur','8 blankets',7.6,[3,13,24],14,true],
  ['Lajpat Nagar','Jangpura','10 woollen caps',.9,[22,15,3],11,false],
  ['Green Park','Safdarjung','3 blankets',2.85,[14,8,15],10,false],
  ['CR Park','Nehru Place','6 jackets',3.6,[14,20,14],9,true,['Jackets — 3 large, 3 XL']],
  ['IIT Delhi','Munirka','5 blankets',4.75,[18,4,19],9,true],
  ['Saket','Chhatarpur','8 woollen caps',.72,[3,13,24],16,false],
  ['Lajpat Nagar','Defence Colony','4 blankets',3.8,[22,15,3],12,false],
].map(([from,to,items,kg,approach,ride,today,sizes],id) => ({
  from,to,items,kg,approach,ride,today,sizes,id,
  get start(){ return approach[area.selectedIndex] },
  get minutes(){ return this.start + 8 + ride }
}));
const claimed = new Set();
// Each quilt opens the next set of four demo routes, even if the volunteer skips the gallery.
function activeRoutes(){
  return routes.slice(0,4*(1+Math.floor(delivered.size/4)));
}
const filters = [...document.querySelectorAll('#filters button')];
const tests = [r=>r.minutes<30,r=>r.kg<=5,r=>r.today];
let mine = false;
const dialog = $('dialog');

function garment(id){
  id%=4;
  const shapes = [
    '<path d="M38 19 23 25 8 66l14 6 9-23-3 35h45l-4-35 10 23 14-6-16-41-15-6-3-8H41Z" fill="#df4929"/><path d="M38 19 50 29 62 19M50 29v55M31 45h38M30 59h40M34 74l8-8m24 8-8-8" stroke="#8c3026"/><path d="M22 33 13 58m65-25 9 25" stroke="#ffac62" stroke-width="5"/>',
    '<path d="M12 37 56 17l34 20v33L46 89 12 68Z" fill="#ee862f"/><path d="M12 40 46 60l44-20v14L46 74 12 54" fill="#983c49"/><path d="M12 32 56 12l34 20-44 21Z" fill="#f7bf46"/><path d="M25 27 59 47m-20-27 34 21M46 53v35" stroke="#fff0ba" stroke-width="4"/>',
    '<circle cx="50" cy="16" r="10" fill="#fcad34"/><path d="M18 71Q16 24 50 20 84 24 82 71Z" fill="#167360"/><path d="M27 65Q29 35 46 24M73 65Q71 35 54 24M50 23v43" stroke="#76b889"/><rect x="13" y="61" width="74" height="22" rx="5" fill="#f9b731"/><path d="M18 70l8 6 8-6 8 6 8-6 8 6 8-6 8 6 8-6" stroke="#af4921"/>'
  ];
  return `<svg class="garment" aria-hidden="true" viewBox="0 0 100 100"><g transform="rotate(-9 50 50)" fill="none" stroke-width="2.5" stroke-linejoin="round">${shapes[id===3?1:id]}</g></svg>`;
}

function render(){
  const theme = ['dispatch','quilt','dhaaga'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'thread';
  document.body.className = theme;
  const fourth = theme==='dhaaga';
  document.title = (fourth?'Dhaaga':'Blanket Run')+' | Volunteer design previews';
  $('#journal').hidden = !fourth;
  $('#light').hidden=!fourth;
  motionButton.hidden=!fourth;
  if(!fourth) journal = false;
  document.body.classList.toggle('journal',journal);
  $('#quiltProgress').hidden=!journal;
  if(!journal) document.querySelector('#quiltProgress').replaceChildren();
  document.querySelector('#receipt')?.remove();
  document.querySelectorAll('nav a').forEach(a=>a.setAttribute('aria-current',a.hash==='#'+theme));
  $('#find').setAttribute('aria-pressed',!mine);
  $('#mine').setAttribute('aria-pressed',mine);
  $('#mine').textContent = 'My pickups'+(claimed.size?' ('+claimed.size+')':'');
  $('#filters').hidden = mine;
  const all = activeRoutes().filter(r=>claimed.has(r.id)===mine && !delivered.has(r.id)).sort((a,b)=>a.minutes-b.minutes);
  const shown = all.filter(r=>mine || tests.every((test,i)=>filters[i].ariaPressed!=='true'||test(r)));
  const urgent = all.filter(r=>r.today).length;
  if(fourth) return renderDhaaga(all,shown,urgent);
  const heading = {
    thread: urgent ? urgent+' shelter'+(urgent===1?' needs':'s need')+'<br>help today.' : 'Delhi pickups',
    dispatch: 'From '+area.value,
    quilt: 'What can you carry?'
  };
  $('h1').innerHTML = mine?'My pickups':heading[theme];
  $('#hero p').textContent = mine?'Your claimed routes from '+area.value+'.':theme==='dispatch'?'Estimated trip times include 8 minutes for collection.':'Starting from '+area.value+', New Delhi';
  $('#art').innerHTML = {
    thread:'<img src="delhi.svg" alt="">',
    dispatch:'<svg viewBox="0 0 440 110" aria-hidden="true"><path d="M0 78H148Q168 78 186 60L210 36Q225 21 245 21H438M100 78H270Q285 78 300 92L314 106" fill="none" stroke="#ff703a" stroke-width="10"/><g fill="#fff" stroke="#222" stroke-width="5"><circle cx="47" cy="78" r="10"/><circle cx="195" cy="51" r="10"/><circle cx="341" cy="21" r="10"/></g></svg>',
    quilt:''
  }[theme];
  $('h2').textContent = shown.length+(mine?' claimed':' available')+(shown.length===1?' pickup':' pickups');
  $('#list').innerHTML = shown.map(r=>`<button class="trip" data-id="${r.id}">
    <span class="picture">${garment(r.id)}</span>
    <span class="route"><b>${r.from} <span class="line" aria-label="to">→</span> ${r.to}</b>
    <span>${r.items} &nbsp; / &nbsp; ${r.kg} kg</span></span>
    <span class="urgency">${r.today?'<em>Needed today</em>':'Flexible'}</span>
    <span class="time"><b>${r.minutes} min</b>${!mine && r.minutes===all[0].minutes?'<u title="Shortest estimated total trip from your starting area">Fastest for you</u>':'Total time'}</span>
    <span class="action">View pickup</span></button>`).join('') || '<p>No pickups here yet.</p><button id="reset">'+(mine?'Find pickups':'Clear filters')+'</button>';
  if($('#reset')) $('#reset').onclick=()=>switchTab(false);
}

function switchTab(value){
  journal=false; mine=value;
  filters.forEach(b=>b.ariaPressed='false');
  render();
}
filters.forEach(b=>b.onclick=()=>{b.ariaPressed=b.ariaPressed!=='true';render()});
$('#find').onclick=()=>switchTab(false);
$('#mine').onclick=()=>switchTab(true);
area.onchange=render;
window.onhashchange=()=>{dialog.close();render()};
$('#list').onclick=e=>{
  const button = e.target.closest('.trip');
  if(!button)return;
  const r = routes[button.dataset.id];
  if(document.body.classList.contains('dhaaga')) return openDhaaga(r,button);
  dialog.innerHTML=`<form method="dialog"><button aria-label="Close">×</button></form>
    ${garment(r.id)}<h2 id="destination">${r.to} Night Shelter</h2>
    <p>${r.items} weighing ${r.kg} kg</p>
    <ol><li>From ${area.value} to ${r.from} collection desk <b>${r.start} min</b></li>
    <li>Collect supplies <b>8 min</b></li><li>Deliver to ${r.to} <b>${r.ride} min</b></li></ol>
    <p>Estimated total <b>${r.minutes} min</b></p>
    <button class="action">${mine?'Release':'Claim'} pickup (preview)</button>`;
  dialog.querySelector('.action').onclick=()=>{
    if(mine){claimed.delete(r.id);collected.delete(r.id)}else claimed.add(r.id);
    dialog.close();switchTab(!mine);
    $(mine?'#mine':'#find').focus();
  };
  dialog.showModal();
};
switchTab(false);
if(location.hash==='#dhaaga' && new URLSearchParams(location.search).has('community')) $('#journal').click();
pickupSelectors();
