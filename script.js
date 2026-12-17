(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const state = { db:null, places:[], categories:[], reviews:[], photosByPlace:{}, category:"all", expandedCategories:{}, query:"", user:null, selected:null, authMode:"signin" };
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));
  const slug = (v) => String(v||"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
  const categoryIcon = (name="") => { const n=name.toLowerCase(); if(n.includes("hotel"))return "⌂"; if(n.includes("restaurant")||n.includes("food"))return "✳"; if(n.includes("coffee")||n.includes("cafe"))return "☕"; if(n.includes("attraction")||n.includes("tour"))return "✦"; return "R"; };
  const photoUrl = (path) => { if(!path)return ""; if(/^https?:\/\//i.test(path))return path; return state.db.storage.from("place-photos").getPublicUrl(path).data.publicUrl; };
  const categoryName = (id) => state.categories.find(c=>c.id===id)?.name || "Rwanda discovery";
  const average = (id) => { const list=state.reviews.filter(r=>r.place_id===id); return list.length ? (list.reduce((s,r)=>s+Number(r.rating||0),0)/list.length) : 0; };
  const reviewCount = (id) => state.reviews.filter(r=>r.place_id===id).length;
  function photosFor(place){
    const rows=state.photosByPlace[place.id]||[];
    const photos=rows.map(row=>({path:row.storage_path,caption:row.caption||"",isCover:!!row.is_cover}));
    if(place.cover_photo_path&&!photos.some(x=>x.path===place.cover_photo_path)){
      photos.unshift({path:place.cover_photo_path,caption:"Cover photo",isCover:true});
    }
    photos.sort((a,b)=>Number(b.isCover)-Number(a.isCover));
    return photos;
  }
  function placeShareUrl(p){
    const url=new URL(window.location.href);
    url.search="";url.hash="";url.searchParams.set("place",p.id);
    return url.toString();
  }
  function shareText(p){
    const description=String(p.description||"Discover this place in Rwanda on RwandaSphere.").trim();
    return `Discover ${p.name} on RwandaSphere.\n${description}\n${placeShareUrl(p)}`;
  }
  function shareButtons(p,context="card"){
    const url=placeShareUrl(p),message=shareText(p),encodedUrl=encodeURIComponent(url),encodedMessage=encodeURIComponent(message);
    return `<section class="place-share place-share-${context}" aria-label="Share ${esc(p.name)}">
      <div class="place-share-heading"><strong>Share this place</strong><span>${esc(p.name)}</span></div>
      <div class="place-share-actions">
        <a class="place-share-btn share-whatsapp" href="https://wa.me/?text=${encodedMessage}" target="_blank" rel="noopener noreferrer" aria-label="Share ${esc(p.name)} on WhatsApp"><span aria-hidden="true">◉</span><b>WhatsApp</b></a>
        <button class="place-share-btn share-tiktok" type="button" data-share-open="tiktok" data-place-id="${esc(p.id)}" aria-label="Copy ${esc(p.name)} link and open TikTok"><span aria-hidden="true">♪</span><b>TikTok</b></button>
        <button class="place-share-btn share-instagram" type="button" data-share-open="instagram" data-place-id="${esc(p.id)}" aria-label="Copy ${esc(p.name)} link and open Instagram"><span aria-hidden="true">◎</span><b>Instagram</b></button>
        <a class="place-share-btn share-facebook" href="https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}&quote=${encodedMessage}" target="_blank" rel="noopener noreferrer" aria-label="Share ${esc(p.name)} on Facebook"><span aria-hidden="true">f</span><b>Facebook</b></a>
        <button class="place-share-btn share-copy" type="button" data-copy-place="${esc(p.id)}" aria-label="Copy ${esc(p.name)} link"><span aria-hidden="true">⧉</span><b>Copy link</b></button>
      </div><span class="place-share-note" aria-live="polite"></span>
    </section>`;
  }
  async function copyPlaceText(p,withDescription=true){
    const text=withDescription?shareText(p):placeShareUrl(p);
    try{await navigator.clipboard.writeText(text);return true;}
    catch(error){
      const field=document.createElement("textarea");field.value=text;field.style.position="fixed";field.style.opacity="0";document.body.appendChild(field);field.select();
      const copied=document.execCommand("copy");field.remove();return copied;
    }
  }
  function card(p){
    const cat=categoryName(p.category_id), photos=photosFor(p), first=photos[0], photo=first?photoUrl(first.path):"", avg=average(p.id), count=reviewCount(p.id);
    const description=String(p.description||"").trim();
    const summary=description;
    return `<article class="place-card">
      <div class="place-image">${photo?'<img loading="lazy" src="'+esc(photo)+'" alt="'+esc(p.name)+'" onerror="this.style.display=&#39;none&#39;;this.nextElementSibling.classList.remove(&#39;hidden&#39;)">':''}
        <div class="photo-placeholder ${photo?'hidden':''}"><span class="placeholder-letter">${esc(categoryIcon(cat))}</span><small>Photo coming soon</small></div>
        <span class="image-tag">${esc(cat)}</span>
        ${photos.length>1?'<span class="photo-count">▧ '+photos.length+' photos</span>':""}
      </div>
      <div class="card-body"><div class="card-top"><div><div class="card-category">${esc(cat)}</div><h3>${esc(p.name)}</h3></div></div>
      <div class="location">⌖ ${esc([p.city,p.district].filter(Boolean).join(", ")||"Rwanda")}</div>
      <div class="rating"><span class="stars">${avg? "★".repeat(Math.round(avg))+"☆".repeat(5-Math.round(avg)):"☆☆☆☆☆"}</span><b>${avg?avg.toFixed(1):"Not yet rated"}</b><small>(${count} ${count===1?"visitor review":"visitor reviews"})</small></div>
      <p class="place-summary">${esc(summary||"Discover this place in Rwanda. Explore its location, contact information and visitor details on RwandaSphere.")}</p>
      <div class="card-foot"><span>${photos.length?photos.length+" "+(photos.length===1?"photo":"photos"):"Place information"}</span><button class="text-link" data-open-place="${esc(p.id)}">View details & photos →</button></div>${shareButtons(p,"card")}</div></article>`;
  }
  function renderCategories(){
    const all=[{id:"all",name:"All places"}].concat(state.categories);
    $("categoryFilters").innerHTML=all.map(c=>`<button class="category-chip ${state.category===c.id?"active":""}" data-category="${esc(c.id)}">${esc(c.name)}</button>`).join("");
  }
  function renderPlaces(){
    const q=state.query.toLowerCase();
    const matches=state.places.filter(p=>{
      const c=categoryName(p.category_id);
      const matchCat=state.category==="all"||p.category_id===state.category;
      const searchable=[p.name,p.city,p.district,p.address,c,p.description].join(" ").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
      const terms=q.normalize("NFD").replace(/[\u0300-\u036f]/g,"").split(/\s+/).filter(Boolean);
      return matchCat&&(!terms.length||terms.every(term=>searchable.includes(term)));
    });
    $("resultsCount").textContent=q?`Showing ${matches.length} matching places`:state.category==="all"?`Explore ${state.places.length} places across ${state.categories.length} categories`:`${matches.length} places in ${categoryName(state.category)}`;
    if(!matches.length){$("placeGrid").innerHTML=`<div class="no-results"><h3>No places found</h3><p>Try another search or choose a different category.</p><button class="btn btn-outline" id="clearFilters">Clear filters</button></div>`;return;}
    const photoFirst=[...matches].sort((a,b)=>Number(photosFor(b).length>0)-Number(photosFor(a).length>0));
    const groups=state.category==="all"?state.categories.map(c=>({id:c.id,name:c.name,rows:photoFirst.filter(p=>p.category_id===c.id)})).filter(g=>g.rows.length):[{id:state.category,name:categoryName(state.category),rows:photoFirst}];
    $("placeGrid").innerHTML=groups.map(group=>{
      return `<section class="category-section"><div class="category-section-head"><div><span class="eyebrow">Explore Rwanda</span><h3>${esc(group.name)}</h3><p>Showing all ${group.rows.length} ${group.rows.length===1?"place":"places"}</p></div></div><div class="place-grid category-place-grid">${group.rows.map(card).join("")}</div></section>`;
    }).join("");
  }
  function renderUser(){
    $("authButton").textContent=state.user?"My account":"Sign in";
    $("userLabel").textContent=state.user?(state.user.email||"Signed in"):"";
    $("signOutButton").classList.toggle("hidden",!state.user);
  }
  async function load(){
    window.RwandaSphereMascot?.("Loading places…",0);
    $("placeGrid").innerHTML='<div class="no-results"><h3>Discovering Rwanda…</h3><p>Loading places from the RwandaSphere directory.</p></div>';
    const [cats,places,reviews]=await Promise.all([
      state.db.from("categories").select("id,name,slug").order("name"),
      state.db.from("places").select("id,name,slug,category_id,description,city,district,address,phone,website,email,cover_photo_path,status,opening_hours,services,last_info_confirmed_at,created_at").eq("status","approved").order("created_at",{ascending:false}).limit(1000),
      state.db.from("reviews").select("id,place_id,reviewer_id,rating,title,comment,photo_urls,status,created_at").eq("status","approved").order("created_at",{ascending:false}).limit(500)
    ]);
    if(cats.error)console.warn("Categories:",cats.error.message);
    if(places.error)throw places.error;
    if(reviews.error)console.warn("Reviews:",reviews.error.message);
    state.categories=cats.data||[];state.places=places.data||[];state.reviews=reviews.data||[];
    state.photosByPlace={};
    if(state.places.length){
      const {data:photoRows,error:photoError}=await state.db.from("place_photos").select("place_id,storage_path,caption,is_cover,display_order").in("place_id",state.places.map(p=>p.id)).order("display_order",{ascending:true});
      if(photoError)console.warn("Place photos:",photoError.message);
      else (photoRows||[]).forEach(row=>{(state.photosByPlace[row.place_id]||(state.photosByPlace[row.place_id]=[])).push(row);});
    }
    renderCategories();renderPlaces();
    window.RwandaSphereMascot?.("Ready!",700);
  }
  function openPlace(id){
    const p=state.places.find(x=>x.id===id);if(!p)return;state.selected=p;
    const detailUrl=new URL(placeShareUrl(p));window.history.replaceState({},"",detailUrl.pathname+detailUrl.search);
    const photos=photosFor(p),avg=average(p.id),count=reviewCount(p.id),cat=categoryName(p.category_id);
    const list=state.reviews.filter(r=>r.place_id===p.id).slice(0,8);
    const website=p.website&&/^https?:\/\//i.test(p.website)?p.website:"";
    $("detailTitle").textContent=p.name;
    $("detailBody").innerHTML=`
      ${photos.length?'<div class="detail-gallery">'+photos.map((item,index)=>'<figure><img loading="lazy" src="'+esc(photoUrl(item.path))+'" alt="'+esc(item.caption||p.name+' photo '+(index+1))+'">'+(item.caption?'<figcaption>'+esc(item.caption)+'</figcaption>':'')+'</figure>').join("")+'</div>':'<div class="detail-photo"><div class="photo-placeholder"><span class="placeholder-letter">'+esc(categoryIcon(cat))+'</span></div></div>'}
      <div class="eyebrow">${esc(cat)}</div><div class="detail-meta"><span>⌖ ${esc([p.address,p.city,p.district].filter(Boolean).join(", ")||"Rwanda")}</span><span>★ ${avg?avg.toFixed(1)+" / 5":"Not rated yet"} · ${count} reviews</span></div>
      <p class="detail-description">${esc(p.description||"More information about this place will be added soon.")}</p>${p.opening_hours?'<div class="live-info"><strong>Opening hours</strong><span>'+esc(p.opening_hours)+'</span></div>':""}${p.services?'<div class="live-info"><strong>Services</strong><span>'+esc(p.services)+'</span></div>':""}
      <div class="detail-actions">${website?'<a class="btn btn-dark" href="'+esc(website)+'" target="_blank" rel="noopener noreferrer">Official website ↗</a>':""}${p.phone?'<a class="btn btn-outline" href="tel:'+esc(p.phone)+'">Call institution</a>':""}</div>
      ${shareButtons(p,"detail")}
      <div class="review-block"><h3>Visitor reviews</h3>${list.length?list.map(r=>'<div class="review-item"><strong>'+esc(r.title||"Visitor review")+' · <span class="stars">'+ "★".repeat(Math.max(0,Math.min(5,Number(r.rating)||0)))+'</span></strong><p>'+esc(r.comment)+'</p>'+((r.photo_urls||[]).length?'<div class="review-photos">'+r.photo_urls.map(url=>'<img loading="lazy" src="'+esc(url)+'" alt="Visitor review photo">').join("")+'</div>':"")+'<small>'+new Date(r.created_at).toLocaleDateString()+'</small></div>').join(""):'<p class="detail-description">No approved reviews yet. You can be the first to share a helpful experience.</p>'}</div>
      <div class="review-form"><h3>Share your experience</h3>${state.user?'<form id="reviewForm"><label>Rating<select id="reviewRating" required><option value="5">5 — Excellent</option><option value="4">4 — Very good</option><option value="3">3 — Good</option><option value="2">2 — Fair</option><option value="1">1 — Poor</option></select></label><label>Review title<input id="reviewTitle" maxlength="100" placeholder="Summarise your experience"></label><label>Your review<textarea id="reviewComment" required minlength="10" maxlength="1500" placeholder="Share useful details about your visit…"></textarea></label><label>Add photos (optional)<input id="reviewPhotos" type="file" accept="image/jpeg,image/png,image/webp" multiple><small class="muted">Up to 4 photos, JPG/PNG/WebP, max 5 MB each.</small></label><button class="btn btn-green" type="submit">Submit review</button><p id="reviewMessage" class="form-message"></p></form>':'<p class="detail-description">Sign in to submit a review. Reviews are checked before appearing publicly.</p><button class="btn btn-green" id="detailSignIn">Sign in to review</button>'}</div>`;
    $("detailModal").classList.add("open");document.body.style.overflow="hidden";
    $("reviewForm")?.addEventListener("submit",submitReview);
    $("detailSignIn")?.addEventListener("click",()=>{closeModal("detailModal");openAuth("signin");});
  }
  async function submitReview(e){
    e.preventDefault();const message=$("reviewMessage");message.textContent="Checking your sign-in…";
    const {data:authData,error:authError}=await state.db.auth.getUser();
    const signedInUser=authData?.user;
    if(authError||!signedInUser){
      state.user=null;renderUser();
      message.textContent="Your sign-in session is missing or expired. Please sign in again, then submit your review.";
      return;
    }
    state.user=signedInUser;
    message.textContent="Submitting your review…";
    const files=Array.from($("reviewPhotos")?.files||[]);if(files.length>4){message.textContent="Choose no more than 4 photos.";return;}if(files.some(f=>!(["image/jpeg","image/png","image/webp"].includes(f.type))||f.size>5*1024*1024)){message.textContent="Each photo must be JPG, PNG or WebP and no larger than 5 MB.";return;}
    const photoUrls=[];try{for(const file of files){const safe=file.name.toLowerCase().replace(/[^a-z0-9._-]+/g,"-");const path=`${state.user.id}/${crypto.randomUUID()}-${safe}`;const {error:uploadError}=await state.db.storage.from("review-photos").upload(path,file,{cacheControl:"3600",upsert:false,contentType:file.type});if(uploadError)throw uploadError;photoUrls.push(state.db.storage.from("review-photos").getPublicUrl(path).data.publicUrl);}}catch(uploadError){message.textContent="Photo upload failed: "+uploadError.message;return;}
    const payload={place_id:state.selected.id,reviewer_id:signedInUser.id,rating:Number($("reviewRating").value),title:$("reviewTitle").value.trim()||null,comment:$("reviewComment").value.trim(),photo_urls:photoUrls,status:"pending",updated_at:new Date().toISOString()};
    const {error}=await state.db.from("reviews").insert(payload);
    if(error){message.textContent=error.message;return;}
    message.textContent="Thank you. Your review has been submitted for moderation.";
    $("reviewForm").reset();
  }
  function openAuth(mode="signin"){
    state.authMode=mode;
    const resetRequest=mode==="reset-request", updatePassword=mode==="update-password", signup=mode==="signup";
    $("authTitle").textContent=resetRequest?"Reset your password":updatePassword?"Choose a new password":signup?"Create your account":"Welcome back";
    $("authSubmit").textContent=resetRequest?"Send reset email":updatePassword?"Save new password":signup?"Create account":"Sign in";
    $("authPassword").autocomplete=updatePassword?"new-password":"current-password";
    $("authPassword").placeholder=updatePassword?"Enter your new password":"At least 6 characters";
    $("authNameWrap").classList.toggle("hidden",!signup);
    $("authPasswordWrap").classList.toggle("hidden",resetRequest);
    $("authPassword").required=!resetRequest;
    $("authForgot").classList.toggle("hidden",mode!=="signin");
    $("authSwitch").classList.toggle("hidden",resetRequest||updatePassword);
    $("authSwitch").textContent=signup?"Already registered? Sign in":"New to RwandaSphere? Create an account";
    $("authMessage").textContent="";
    $("authModal").classList.add("open");document.body.style.overflow="hidden";
  }
  async function authSubmit(e){
    e.preventDefault();const email=$("authEmail").value.trim(),password=$("authPassword").value;
    $("authMessage").textContent="Please wait…";
    let result;
    if(state.authMode==="reset-request"){
      result=await state.db.auth.resetPasswordForEmail(email,{redirectTo:window.location.origin+window.location.pathname});
      if(result.error){$("authMessage").textContent=result.error.message;return;}
      $("authMessage").textContent="If this email belongs to an account, a password reset link has been sent. Check your inbox and spam folder.";
      return;
    }
    if(state.authMode==="update-password"){
      result=await state.db.auth.updateUser({password});
      if(result.error){$("authMessage").textContent=result.error.message;return;}
      $("authMessage").textContent="Your password has been updated. You can now sign in with it.";
      state.authMode="signin";$("authPassword").value="";
      setTimeout(()=>closeModal("authModal"),1400);
      return;
    }
    if(state.authMode==="signin")result=await state.db.auth.signInWithPassword({email,password});
    else result=await state.db.auth.signUp({email,password,options:{data:{display_name:$("authName").value.trim()}}});
    if(result.error){$("authMessage").textContent=result.error.message;return;}
    state.user=result.data.user||null;renderUser();
    $("authMessage").textContent=state.authMode==="signin"?"Signed in successfully.":"Account created. Check your email if confirmation is required.";
    if(state.user) setTimeout(()=>closeModal("authModal"),800);
  }
  function closeModal(id){$(id).classList.remove("open");document.body.style.overflow="";}

  function initTouchMascot(){
    if(document.getElementById("rsMascot"))return;
    const mascot=document.createElement("div");
    mascot.id="rsMascot";mascot.className="rs-mascot";mascot.setAttribute("aria-live","polite");mascot.setAttribute("aria-label","RwandaSphere helper is working");
    mascot.innerHTML='<span class="mascot-ring"></span><span class="mascot-face" aria-hidden="true">🤖</span><span class="mascot-caption">Working on it…</span>';
    document.body.appendChild(mascot);
    let timer;
    window.RwandaSphereMascot=(label="Working on it…",duration=850)=>{
      mascot.querySelector(".mascot-caption").textContent=label;
      mascot.classList.add("is-active");clearTimeout(timer);
      if(duration>0)timer=setTimeout(()=>mascot.classList.remove("is-active"),duration);
    };
    document.addEventListener("pointerdown",e=>{
      if(e.target.closest("button,a,[role=button],input,select,textarea"))window.RwandaSphereMascot("One moment…",900);
    },{passive:true});
  }
  function init(){
    initTouchMascot();
    const url=window.RWANDASPHERE_SUPABASE_URL,key=window.RWANDASPHERE_SUPABASE_ANON_KEY;
    if(!url||!key||url.includes("YOUR_")||key.includes("YOUR_")){$("placeGrid").innerHTML='<div class="no-results"><h3>Directory connection not configured</h3><p>Ask the platform administrator to complete the public Supabase configuration.</p></div>';return;}
    if(!window.supabase?.createClient){$("placeGrid").innerHTML='<div class="no-results"><h3>Connection library unavailable</h3><p>Please refresh when your internet connection is available.</p></div>';return;}
    state.db=window.supabase.createClient(url,key,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
    $("searchInput").addEventListener("input",e=>{state.query=e.target.value.trim();renderPlaces();});
    $("searchForm").addEventListener("submit",e=>{e.preventDefault();state.query=$("searchInput").value.trim();renderPlaces();$("discover").scrollIntoView({behavior:"smooth"});});
    $("categoryFilters").addEventListener("click",e=>{const b=e.target.closest("[data-category]");if(!b)return;state.category=b.dataset.category;renderCategories();renderPlaces();});
    document.addEventListener("click",async e=>{const copy=e.target.closest("[data-copy-place],[data-share-open]");if(!copy)return;const place=state.places.find(x=>x.id===copy.dataset.copyPlace||x.id===copy.dataset.placeId);if(!place)return;const note=copy.closest(".place-share")?.querySelector(".place-share-note");const platformWindow=copy.dataset.shareOpen?window.open(copy.dataset.shareOpen==="tiktok"?"https://www.tiktok.com/":"https://www.instagram.com/","_blank","noopener,noreferrer"):null;const copied=await copyPlaceText(place,!!copy.dataset.shareOpen);if(note)note.textContent=copied?(copy.dataset.shareOpen?"Place name, description and link copied. Paste it into your post or message.":"Exact place link copied."):"Could not copy automatically; please copy the page URL.";});
        $("placeGrid").addEventListener("click",e=>{const p=e.target.closest("[data-open-place]");if(p){openPlace(p.dataset.openPlace);return;}const more=e.target.closest("[data-show-category]");if(more){state.expandedCategories[more.dataset.showCategory]=true;renderPlaces();return;}if(e.target.id==="clearFilters"){state.category="all";state.query="";state.expandedCategories={};$("searchInput").value="";renderCategories();renderPlaces();}});
    $("authButton").addEventListener("click",()=>openAuth());
    $("authSwitch").addEventListener("click",()=>openAuth(state.authMode==="signin"?"signup":"signin"));
    $("authForgot").addEventListener("click",()=>openAuth("reset-request"));
    $("authForm").addEventListener("submit",authSubmit);
    $("signOutButton").addEventListener("click",async()=>{await state.db.auth.signOut();state.user=null;renderUser();});
    $("closeDetail").addEventListener("click",()=>closeModal("detailModal"));
    $("closeAuth").addEventListener("click",()=>closeModal("authModal"));
    ["detailModal","authModal"].forEach(id=>$(id).addEventListener("click",e=>{if(e.target.id===id)closeModal(id);}));
    $("menuToggle").addEventListener("click",()=>$("navLinks").classList.toggle("open"));
    $("navLinks").addEventListener("click",e=>{if(e.target.closest("a"))$("navLinks").classList.remove("open");});
    state.db.auth.getSession().then(({data})=>{state.user=data.session?.user||null;renderUser();});
    state.db.auth.onAuthStateChange((event,session)=>{
      state.user=session?.user||null;renderUser();
      if(event==="PASSWORD_RECOVERY")openAuth("update-password");
    });
    $("year").textContent=new Date().getFullYear();
    load().then(()=>{const params=new URLSearchParams(window.location.search);const placeId=params.get("place");if(placeId)openPlace(placeId);}).catch(err=>{$("placeGrid").innerHTML='<div class="no-results"><h3>We could not load the directory</h3><p>'+esc(err.message||"Please try again later.")+'</p></div>';});
  }
  document.addEventListener("DOMContentLoaded",init);
})();