// Illustrative contributions only. Volunteer deliveries fill the last four squares.
const contributors=['Meera','Kabir','Aditi','Ishaan','Zoya','Tara','Aman','Reva','Nikhil','Arjun','Noor','Maya','Vihaan','Anjali','Riya','Veer','Sana','Rohan','Aditya','Naina','Neha','Karan','Ira','Ravi','Mira','Anya','Dev','Pari'];
const letters=[
  'The jackets arrived just before we opened for the evening. Thank you for sorting them by size.',
  'We put the blankets on the beds before the night shift began. Thank you for making the trip.',
  'We tucked a pair of socks into each winter kit. The woollen caps were a lovely surprise.',
  'You brought enough blankets for the whole room. Thanks for helping us get ready for a cold night.'
];
const personalNotes=new Map();
const textiles=[
  ['#c44228','#ffbf83','#fff3c0'],['#244e3e','#aace97','#ffce6d'],
  ['#edac32','#b13f29','#fff0c9'],['#9fadc6','#37385a','#ffe9d2'],
  ['#f6c3aa','#a73728','#ffedcd'],['#793750','#f8ab87','#fff6d9'],
  ['#acd4ba','#1f5141','#fff3ca']
];
function square(i){
  const [base,ink,light]=textiles[(i*5+Math.floor(i/8)*2)%7];
  const motif=[
    '<path d="M50 9 61 39 91 50 61 61 50 91 39 61 9 50 39 39Z"/><path d="M16 16 50 31 84 16 69 50 84 84 50 69 16 84 31 50Z" fill="'+light+'"/><circle cx="50" cy="50" r="13"/>',
    '<path d="M0 0H100L50 50 100 100H0L50 50Z"/><path d="M50 18 82 50 50 82 18 50Z" fill="'+light+'"/><circle cx="50" cy="50" r="12"/>',
    '<path d="M50 86 15 50C-3 22 35 6 50 32 66 6 103 22 85 50Z"/><path d="M50 71 27 46Q20 22 50 44 81 22 73 46Z" fill="'+light+'"/>',
    '<path d="M0 0Q50 0 50 50Q50 0 100 0Q100 50 50 50Q100 50 100 100Q50 100 50 50Q50 100 0 100Q0 50 50 50Q0 50 0 0"/><circle cx="50" cy="50" r="16" fill="'+light+'"/>',
    '<path d="M50 0 100 50 50 100 0 50Z"/><path d="M50 17 83 50 50 83 17 50Z" fill="'+light+'"/><path d="M50 28 72 50 50 72 28 50Z"/>',
    '<path d="M0 0H50V50H100V100H50V50H0Z"/><path d="M0 50 50 0 100 50 50 100Z" fill="'+light+'"/><path d="M50 20V80M20 50H80" stroke="'+ink+'" stroke-width="9"/>'
  ][(i*5+Math.floor(i/8)*3)%6];
  return `<svg viewBox="0 0 100 100" fill="${ink}" aria-hidden="true"><rect width="100" height="100" fill="${base}"/>${motif}<rect x="5" y="5" width="90" height="90" fill="none" stroke="#fff9e4" stroke-dasharray="6 4" opacity=".85" stroke-width="1.5"/></svg>`;
}

function showQuilt(){
  const rows=[...delivered].map(id=>routes[id]);
  const pieces=contributors.map((name,i)=>({name,r:routes[i%4]}))
    .concat(rows.map(r=>({name:'You',r,own:true})));
  $('h1').textContent='Community quilt';
  $('#hero p').textContent=pieces.length+' deliveries across Delhi. Select a patch to read a shelter’s note.';
  $('#art').innerHTML='<span>Winter drive / Delhi</span><small>Sample community and notes</small>';
  $('#badges').innerHTML=`<div class="loom"><div id="fabric">
    ${pieces.map(({name,r,own},i)=>`<button class="${own?'personal':''}" aria-label="${name}, ${r.to}" title="${name} to ${r.to}">${square(i)}</button>`).join('')}
    ${'<span class="space" aria-hidden="true"></span>'.repeat(32-pieces.length)}
    </div><div class="legend"><span>${rows.length===1?'One of these patches is yours.':rows.length?rows.length+' of these patches are yours.':'Complete a delivery to add your patch.'}</span>
    ${rows.length?'<button id="own">Find my patches</button>':'<button id="browse">Find pickups</button>'}</div></div>
    <aside id="letter" aria-live="polite"></aside>`;
  const tiles=[...document.querySelectorAll('#fabric button')];
  let selected;
  function select(i){
    selected=i;
    const {r,name,own}=pieces[i];
    tiles.forEach((b,j)=>b.ariaPressed=i===j);
    $('#letter').innerHTML=`<div class="postmark">Delhi<br>Winter</div>
      <div class="greeting">Dear ${own?'volunteer':name},</div><blockquote></blockquote>
      <div class="signed">${r.to} Night Shelter</div>
      <div class="parcel">${r.items}</div>
      ${own?'<button id="editNote">Edit as shelter (demo)</button>':''}`;
    $('#letter blockquote').textContent=personalNotes.get(i)||letters[r.id];
    if(own) $('#editNote').onclick=()=>{
      dialog.innerHTML='<form method="dialog"><h2 id="destination">Shelter thank-you note</h2><p>Local preview for this delivery only.</p><textarea aria-label="Note" required maxlength="160" rows="5"></textarea><button class="action" value="save">Save preview</button><button value="cancel" formnovalidate>Cancel</button></form>';
      const input=dialog.querySelector('textarea');
      input.value=$('#letter blockquote').textContent;
      dialog.querySelector('form').onsubmit=e=>{
        if(e.submitter.value==='save'){
          if(!input.value.trim()){e.preventDefault();input.focus();return}
          personalNotes.set(i,input.value.trim());select(i);
        }
      };
      dialog.showModal();
    };
  }
  tiles.forEach((b,i)=>b.onclick=()=>select(i));
  if($('#own')) $('#own').onclick=()=>select(selected<contributors.length||selected===pieces.length-1?contributors.length:selected+1);
  if($('#browse')) $('#browse').onclick=()=>switchTab(false);
  select(rows.length?pieces.length-1:0);
  renderKeepsakes(rows);
}
