// Embroidered keepsakes for the desktop design study.
const stamps = [
  ['First stitch','Complete your first delivery',rs=>rs.length>0,'#ffa68a','#772f22',
    'M60 5A55 55 0 1 0 60 115A55 55 0 1 0 60 5',
    '<path d="M60 90 30 60C10 35 44 17 60 40 77 17 110 35 90 60Z" fill="#bd3828"/><path d="M28 52H53L45 66H74L66 80H82" stroke="#ffdc91" stroke-width="5"/>'],
  ['Snug as a bug','Deliver blankets',rs=>rs.some(r=>r.items.includes('blankets')),'#d3c2ff','#423166',
    'M14 16Q60 -4 106 16V69Q104 98 60 116Q16 98 14 69Z',
    '<path d="M28 49 60 31 93 49V75L60 93 28 75Z" fill="#ec833c"/><path d="M28 60 60 78 93 60V70L60 88 28 70Z" fill="#953e43"/><path d="M25 46 60 26 95 46 60 66Z" fill="#ffcf63"/><path d="M36 41 72 60M50 34 85 52" stroke="#fff5cf" stroke-width="5"/>'],
  ['Double knit','Deliver two kinds of clothing together',rs=>rs.some(r=>r.items.includes(',')),'#ffcf59','#764321',
    'M60 4 109 32V88L60 116 11 88V32Z',
    '<path d="M29 81V56Q29 31 58 31T88 56V81Z" fill="#28755e"/><circle cx="58" cy="26" r="9" fill="#fff5c8"/><path d="M48 66Q48 42 55 33M68 66Q68 42 61 33" stroke="#7cc19b" stroke-width="5"/><rect x="24" y="65" width="70" height="20" rx="5" fill="#f1613c"/><path d="M30 72l7 6 7-6 7 6 7-6 7 6 7-6 7 6 6-6" stroke="#fff5c8"/>'],
  ['Across town','Reach three different shelters',rs=>new Set(rs.map(r=>r.to)).size>=3,'#a5d7b0','#194840',
    'M6 105V58A54 54 0 0 1 114 58V105Q60 120 6 105Z',
    '<circle cx="60" cy="56" r="33" fill="#ffb43b"/><path d="M37 90V45H31V36H45V28H75V36H89V45H83V90H71V65A11 11 0 0 0 49 65V90Z" fill="#d9643e"/><path d="M22 90H98M37 45H83" stroke-width="5"/>']
];

function embroidery([name,rule,test,color,edge,outline,icon],rows){
  const earned=test(rows);
  return `<figure class="${earned?'earned':'pattern'}">
    <svg viewBox="0 0 120 120" aria-hidden="true" stroke="${edge}" stroke-width="3" fill="none" stroke-linejoin="round">
      <path d="${outline}" fill="${color}" stroke-width="6"/>
      <path d="${outline}" transform="translate(6 6) scale(.9)" stroke-width="1.6" stroke-dasharray="4 3"/>
      ${icon}
    </svg>
    <figcaption><b>${name}</b><span>${earned?'✓ Earned':'To earn'}</span>${rule}</figcaption>
  </figure>`;
}

function renderKeepsakes(rows){
  const earned=stamps.filter(s=>s[2](rows));
  // Only recommend badges achievable with one remaining pickup.
  const close=stamps.filter(s=>!s[2](rows)&&routes.some(r=>!rows.includes(r)&&s[2]([...rows,r]))).slice(0,2);
  $('h2').textContent='Your badges';
  const icons=earned.map(s=>embroidery(s,rows)).join('');
  $('#list').innerHTML=`<div class="shelf">
    <div><h3>Earned (${earned.length})</h3><div class="pins">${icons||'Your earned badges will appear here.'}</div></div>
    <div><h3>${close.length?'One delivery away':'Your progress'}</h3>
      ${close.map(s=>`<div><strong>${s[0]}</strong> &nbsp; ${s[1]}</div>`).join('')||'All four badges earned.'}</div>
    <button id="catalog">Browse all badges</button></div>
    <h2>My deliveries</h2>
    ${rows.map((r,i)=>`<button class="record" data-index="${i}">${patch(r)}<span><b>${r.from} ${threadPath()} ${r.to} Night Shelter</b><br>${r.items}</span><u>Read note</u></button>`).join('')||'<p>No deliveries yet.</p>'}`;
  document.querySelectorAll('.record').forEach(b=>b.onclick=()=>{
    const tile=document.querySelectorAll('.personal')[b.dataset.index];
    tile.click();tile.focus();$('#badges').scrollIntoView({block:'center'});
  });
  $('#catalog').onclick=()=>{
    dialog.classList.add('drawer');
    dialog.innerHTML=`<form method="dialog"><button aria-label="Close">×</button></form>
    <h2 id="destination">Badge collection</h2><p>${earned.length} of ${stamps.length} earned</p>
    <div class="catalog" tabindex="0">${stamps.map(s=>embroidery(s,rows)).join('')}</div>`;
    dialog.addEventListener('close',()=>dialog.classList.remove('drawer'),{once:true});
    dialog.showModal();
  };
}
