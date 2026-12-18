const preview=location.protocol==='file:',manage=location.pathname==='/owner'
const categories=['Tops','Dresses','Bottoms','Outerwear','Knitwear','Accessories','Other']
let items=[],handle='',owner=false,filter='All',savedOnly=false
let saved=JSON.parse(localStorage.swashi||'[]')
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const money=x=>'₹'+x.price.toLocaleString('en-IN')
const photoHTML=x=>preview?'<div class="photo" style="background-image:url(grid.png);background-position:'+((x.id-1)%2*100)+'% '+(x.id>2?100:0)+'%"></div>':'<img class="photo" loading="lazy" src="/photo/'+x.id+'" alt="'+esc(x.name)+'">'
async function post(route,data={}){
 const res=await fetch('/'+route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
 if(!res.ok)throw Error((await res.json()).error||'Please try again.')
 modal.close();await load()
}
async function load(){
 if(preview){
 items=['Eyelet tie blouse','Vintage denim jacket','Ruby floral dress','Buttercream cardigan'].map((name,i)=>({name,id:i+1,price:[499,899,699,599][i],size:['S','L','M','M'][i],category:categories[[0,3,1,4][i]],description:'Sample listing for the storefront preview.'}))
 document.querySelector('footer').textContent='Swashi Store · Sample collection'
 }else{
 const data=await (await fetch('/api')).json()
 items=data.items;owner=data.owner;handle=data.handle.replace(/^@/,'')
 if(handle){insta.href='https://www.instagram.com/'+encodeURIComponent(handle)+'/';insta.hidden=false}
 }
 if(manage){
 front.hidden=true
 admin.innerHTML=owner?'<button onclick="edit()">+ Add piece</button><button onclick="post(\'logout\').catch(alert)">Sign out</button>':'<form id="signin"><h2>Owner login</h2><input type="password" name="password" required placeholder="Owner password"><button>Sign in</button></form>'
 if(!owner)document.querySelector('#signin').onsubmit=e=>{e.preventDefault();post('login',Object.fromEntries(new FormData(e.target))).catch(alert)}
 }
 render()
}
function render(){
 heading.textContent=savedOnly?'Saved pieces':'Latest finds'
 favorites.style.fill=savedOnly?'#912839':'none'
 favorites.firstChild.style.fill=favorites.style.fill
 filters.innerHTML=['All',...categories.filter(c=>items.some(x=>x.category===c))].map(c=>'<button class="'+(filter===c?'active':'')+'">'+c+'</button>').join('')
 const list=items.filter(x=>(!savedOnly||saved.includes(x.id))&&(filter==='All'||filter===x.category)&&[x.name,x.size,x.category,x.description].join(' ').toLowerCase().includes(query.value.toLowerCase().trim()))
 if(sort.selectedIndex)list.sort((a,b)=>(a.price-b.price)*(sort.selectedIndex===1?1:-1))
 grid.innerHTML=list.map(x=>`<div class="card"><a href="#piece-${x.id}">${photoHTML(x)}<h3>${esc(x.name)}</h3>${x.sold?'Sold':money(x)} · ${esc(x.size)}</a><button class="heart" aria-label="Toggle saved" onclick="heart(${x.id})">${saved.includes(x.id)?'♥':'♡'}</button>${manage&&owner?'<br><button class="edit" onclick="edit('+x.id+')">Edit / mark sold</button>':''}</div>`).join('')||'<p>'+(savedOnly?'No matching favourites. Tap a heart to save a piece.':items.length?'No matches. Try another category or search.':'Our next drop is on the way.')+'</p>'
}
function heart(id){saved=saved.includes(id)?saved.filter(n=>n!==id):[...saved,id];localStorage.swashi=JSON.stringify(saved);render()}
favorites.onclick=()=>{savedOnly=!savedOnly;filter='All';query.value='';render();location.hash='shop'}
filters.onclick=e=>{if(e.target.tagName==='BUTTON'){filter=e.target.textContent;render()}}
query.oninput=sort.onchange=render
function detail(){
 if(!location.hash.startsWith('#piece-')){modal.close();return}
 const x=items.find(x=>x.id===Number(location.hash.slice(7)))
 content.innerHTML=x?`${photoHTML(x)}<h3>${esc(x.name)}</h3>${money(x)} · Size ${esc(x.size)}<p>${esc(x.description)}</p>${x.sold?'Sold':handle?'<a class="cta" target="_blank" href="'+insta.href+'">Enquire on Instagram ↗</a>':preview?'Sample piece · Preview only':'Instagram inquiries unavailable'}<br><button id="copyLink">Copy piece link</button><button onclick="about.showModal()">How to buy</button>`:'This piece is no longer listed.'
 if(x)document.querySelector('#copyLink').onclick=async e=>{const b=e.target;try{await navigator.clipboard.writeText(location.href.replace('/owner#','/#'));b.textContent='Copied!'}catch{prompt('Copy link',location.href)}}
 modal.showModal()
}
modal.onclose=()=>{if(location.hash.startsWith('#piece-'))history.replaceState(null,'',location.pathname)}
window.onhashchange=detail
function edit(id){
 const x=items.find(x=>x.id===id)||{}
 content.innerHTML=`<form id="editor"><h2>${id?'Edit':'Add'} piece</h2>
 <label>Photo ${id?'(leave blank to keep)':''}<input type="file" accept="image/*" ${id?'':'required'}></label>
 <input required maxlength="90" name="name" placeholder="Piece name" value="${esc(x.name||'')}">
 <select name="category">${categories.map(c=>'<option '+(x.category===c?'selected':'')+'>'+c+'</option>').join('')}</select>
 <input required name="size" placeholder="Size" value="${esc(x.size||'')}">
 <input required name="price" type="number" min=".01" step=".01" placeholder="Price in ₹" value="${x.price||''}">
 <textarea required name="description" rows="4" maxlength="2000" placeholder="Description, measurements and condition">${esc(x.description||'')}</textarea>
 <label><input type="checkbox" name="sold" ${x.sold?'checked':''}> Sold</label>
 <button class="cta">${id?'Save changes':'Publish piece'}</button>${id?'<button type="button" id="removePiece">Delete piece</button>':''}</form>`
 modal.showModal()
 if(id)document.querySelector('#removePiece').onclick=()=>{if(confirm('Permanently delete this piece?'))post('delete',{id}).catch(alert)}
 document.querySelector('#editor').onsubmit=async e=>{
 e.preventDefault()
 const form=e.target,b=form.querySelector('.cta'),data=Object.fromEntries(new FormData(form))
 b.disabled=true
 try{
 const file=form.querySelector('[type=file]').files[0]
 if(file){
 const img=await createImageBitmap(file),scale=Math.min(1,1600/Math.max(img.width,img.height)),canvas=document.createElement('canvas')
 canvas.width=img.width*scale;canvas.height=img.height*scale
 canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height)
 data.photo=canvas.toDataURL('image/jpeg',.87).split(',')[1];img.close()
 }
 await post('save',{...data,id,price:Number(data.price)})
 }catch(err){alert(err.message)}finally{b.disabled=false}
 }
}
load().then(detail).catch(err=>grid.textContent=err.message)

if(!manage && !preview){
  async function syncCatalog(){
    if(document.hidden || modal.open) return
    try {
      const response=await fetch('/api',{cache:'no-store'})
      if(!response.ok)return
      const next=(await response.json()).items
      if(JSON.stringify(items)!==JSON.stringify(next)){
        items=next
        if(!items.some(x=>x.category===filter))filter='All'
        render()
      }
    }catch{}
  }
  window.addEventListener('focus',syncCatalog)
  document.addEventListener('visibilitychange',syncCatalog)
  setInterval(syncCatalog,15000)
}
