(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const state = { db:null, places:[], categories:[], reviews:[], photosByPlace:{}, trustScores:{}, category:"all", query:"", district:"", user:null, selected:null, authMode:"signin" };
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
  function card(p){
    const cat=categoryName(p.category_id), photos=photosFor(p), first=photos[0], photo=first?photoUrl(first.path):"", avg=average(p.id), count=reviewCount(p.id), trust=state.trustScores[p.id];
    return `<article class="place-card">
      <div class="place-image">${photo?'<img loading="lazy" src="'+esc(photo)+'" alt="'+esc(p.name)+'" onerror="this.style.display=\'none\';this.nextElementSibling.classList.remove(\'hidden\')">':''}
        <div class="photo-placeholder ${photo?'hidden':''}"><span class="placeholder-letter">${esc(categoryIcon(cat))}</span></div>
        <span class="image-tag">${esc(cat)}</span>
        ${photos.length>1?'<span class="photo-count">▧ '+photos.length+' photos</span>':""}
      </div>
      <div class="card-body"><div class="card-top"><div><div class="card-category">${esc(cat)}</div><h3>${esc(p.name)}</h3></div></div>
      <div class="location">⌖ ${esc([p.city,p.district].filter(Boolean).join(", ")||"Rwanda")}</div><div class="trust-mini">${trust?.is_verified?'<span class="verified-pill">✓ Verified</span>':""}<span>Trust score: ${trust?.trust_score??"—"}/100</span></div>
      <div class="rating"><span class="stars">${avg? "★".repeat(Math.round(avg))+"☆".repeat(5-Math.round(avg)):"☆☆☆☆☆"}</span><b>${avg?avg.toFixed(1):"New"}</b><small>(${count} ${count===1?"review":"reviews"})</small></div>
      <div class="card-foot"><span>${photos.length?photos.length+" "+(photos.length===1?"photo":"photos"):"Photo coming soon"}</span><button class="text-link" data-open-place="${esc(p.id)}">Explore place →</button></div></div></article>`;
  }
  function renderCategories(){
    const all=[{id:"all",name:"All places"}].concat(state.categories);
    $("categoryFilters").innerHTML=all.map(c=>`<button class="category-chip ${state.category===c.id?"active":""}" data-category="${esc(c.id)}">${esc(c.name)}</button>`).join("");
  }
  function renderPlaces(){
    const q=state.query.toLowerCase();
    const rows=state.places.filter(p=>{
      const c=categoryName(p.category_id);
      const matchCat=state.category==="all"||p.category_id===state.category;
      const searchable=[p.name,p.city,p.district,p.address,c,p.description].join(" ").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
      const terms=q.normalize("NFD").replace(/[\u0300-\u036f]/g,"").split(/\s+/).filter(Boolean);
      const matchText=!terms.length||terms.every(term=>searchable.includes(term));
      const matchDistrict=!state.district||p.district===state.district;
      return matchCat&&matchText&&matchDistrict;
    });
    $("resultsCount").textContent=`Showing ${rows.length} of ${state.places.length} places`;
    $("placeGrid").innerHTML=rows.length?rows.map(card).join(""):`<div class="no-results"><h3>No places found</h3><p>Try another search or choose a different category.</p><button class="btn btn-outline" id="clearFilters">Clear filters</button></div>`;
  }
  function renderUser(){
    $("authButton").textContent=state.user?"My account":"Sign in";
    $("userLabel").textContent=state.user?(state.user.email||"Signed in"):"";
    $("signOutButton").classList.toggle("hidden",!state.user);
  }
  async function load(){
    $("placeGrid").innerHTML='<div class="no-results"><h3>Discovering Rwanda…</h3><p>Loading places from the RwandaSphere directory.</p></div>';
    const [cats,places,reviews]=await Promise.all([
      state.db.from("categories").select("id,name,slug").order("name"),
      state.db.from("places").select("id,name,slug,category_id,description,city,district,address,phone,website,email,cover_photo_path,status,opening_hours,services,last_info_confirmed_at,created_at").eq("status","approved").order("created_at",{ascending:false}).limit(150),
      state.db.from("reviews").select("id,place_id,reviewer_id,rating,title,comment,status,created_at").eq("status","approved").order("created_at",{ascending:false}).limit(500)
    ]);
    if(cats.error)console.warn("Categories:",cats.error.message);
    if(places.error)throw places.error;
    if(reviews.error)console.warn("Reviews:",reviews.error.message);
    state.categories=cats.data||[];state.places=places.data||[];state.reviews=reviews.data||[];
    const trustResult=await state.db.from("place_trust_scores").select("place_id,trust_score,is_verified,review_count,average_rating");
    state.trustScores={};(trustResult.data||[]).forEach(row=>state.trustScores[row.place_id]=row);
    state.photosByPlace={};
    if(state.places.length){
      const {data:photoRows,error:photoError}=await state.db.from("place_photos").select("place_id,storage_path,caption,is_cover,display_order").in("place_id",state.places.map(p=>p.id)).order("display_order",{ascending:true});
      if(photoError)console.warn("Place photos:",photoError.message);
      else (photoRows||[]).forEach(row=>{(state.photosByPlace[row.place_id]||(state.photosByPlace[row.place_id]=[])).push(row);});
    }
    renderCategories();renderPlaces();populateInnovationSelects();loadPassport();
  }
  function openPlace(id){
    const p=state.places.find(x=>x.id===id);if(!p)return;state.selected=p;recordPlaceEvent(p.id,"view");
    const photos=photosFor(p),avg=average(p.id),count=reviewCount(p.id),cat=categoryName(p.category_id);
    const list=state.reviews.filter(r=>r.place_id===p.id).slice(0,8);
    const website=p.website&&/^https?:\/\//i.test(p.website)?p.website:"";
    $("detailTitle").textContent=p.name;
    $("detailBody").innerHTML=`
      ${photos.length?'<div class="detail-gallery">'+photos.map((item,index)=>'<figure><img loading="lazy" src="'+esc(photoUrl(item.path))+'" alt="'+esc(item.caption||p.name+' photo '+(index+1))+'">'+(item.caption?'<figcaption>'+esc(item.caption)+'</figcaption>':'')+'</figure>').join("")+'</div>':'<div class="detail-photo"><div class="photo-placeholder"><span class="placeholder-letter">'+esc(categoryIcon(cat))+'</span></div></div>'}
      <div class="eyebrow">${esc(cat)}</div><div class="detail-meta"><span>⌖ ${esc([p.address,p.city,p.district].filter(Boolean).join(", ")||"Rwanda")}</span><span>★ ${avg?avg.toFixed(1)+" / 5":"Not rated yet"} · ${count} reviews</span></div>
      <p class="detail-description">${esc(p.description||"More information about this place will be added soon.")}</p>${p.opening_hours?'<div class="live-info"><strong>Opening hours</strong><span>'+esc(p.opening_hours)+'</span></div>':""}${p.services?'<div class="live-info"><strong>Services</strong><span>'+esc(p.services)+'</span></div>':""}${p.last_info_confirmed_at?'<p class="feature-note">Information last confirmed: '+new Date(p.last_info_confirmed_at).toLocaleDateString()+'</p>':""}<div class="trust-detail"><strong>RwandaSphere Trust Score: ${state.trustScores[p.id]?.trust_score??"—"}/100</strong> · ${state.trustScores[p.id]?.is_verified?"Verified institution":"Not yet verified"}</div><button class="btn btn-outline" id="addSelectedVisit" type="button">Add to my Experience Passport</button>
      <div class="detail-actions">${website?'<a class="btn btn-dark" href="'+esc(website)+'" target="_blank" rel="noopener noreferrer">Official website ↗</a>':""}${p.phone?'<a class="btn btn-outline" href="tel:'+esc(p.phone)+'">Call institution</a>':""}</div>
      <div class="review-block"><h3>Visitor reviews</h3>${list.length?list.map(r=>'<div class="review-item"><strong>'+esc(r.title||"Visitor review")+' · <span class="stars">'+ "★".repeat(Math.max(0,Math.min(5,Number(r.rating)||0)))+'</span></strong><p>'+esc(r.comment)+'</p><small>'+new Date(r.created_at).toLocaleDateString()+'</small></div>').join(""):'<p class="detail-description">No approved reviews yet. You can be the first to share a helpful experience.</p>'}</div>
      <div class="review-form"><h3>Share your experience</h3>${state.user?'<form id="reviewForm"><label>Rating<select id="reviewRating" required><option value="5">5 — Excellent</option><option value="4">4 — Very good</option><option value="3">3 — Good</option><option value="2">2 — Fair</option><option value="1">1 — Poor</option></select></label><label>Review title<input id="reviewTitle" maxlength="100" placeholder="Summarise your experience"></label><label>Your review<textarea id="reviewComment" required minlength="10" maxlength="1500" placeholder="Share useful details about your visit…"></textarea></label><button class="btn btn-green" type="submit">Submit review</button><p id="reviewMessage" class="form-message"></p></form>':'<p class="detail-description">Sign in to submit a review. Reviews are checked before appearing publicly.</p><button class="btn btn-green" id="detailSignIn">Sign in to review</button>'}</div>`;
    $("detailModal").classList.add("open");document.body.style.overflow="hidden";
    $("reviewForm")?.addEventListener("submit",submitReview);
    $("detailSignIn")?.addEventListener("click",()=>{closeModal("detailModal");openAuth("signin");});
  }
  async function submitReview(e){
    e.preventDefault();const message=$("reviewMessage");message.textContent="Submitting your review…";
    const payload={place_id:state.selected.id,reviewer_id:state.user.id,rating:Number($("reviewRating").value),title:$("reviewTitle").value.trim()||null,comment:$("reviewComment").value.trim(),status:"pending",updated_at:new Date().toISOString()};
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

  function populateInnovationSelects(){
    ["passportPlace","recommendPlace","pricePlace","complaintPlace"].forEach(id=>{
      const el=$(id);if(!el)return;const old=el.value;
      el.innerHTML='<option value="">Choose a place</option>'+state.places.map(p=>'<option value="'+esc(p.id)+'">'+esc(p.name)+' — '+esc(p.city||p.district||"Rwanda")+'</option>').join("");
      if(state.places.some(p=>p.id===old))el.value=old;
    });
    const districts=["Gasabo","Kicukiro","Nyarugenge","Bugesera","Gatsibo","Kayonza","Kirehe","Ngoma","Nyagatare","Rwamagana","Burera","Gakenke","Gicumbi","Musanze","Rulindo","Gisagara","Huye","Kamonyi","Muhanga","Nyamagabe","Nyanza","Nyaruguru","Ruhango","Karongi","Ngororero","Nyabihu","Nyamasheke","Rubavu","Rusizi","Rutsiro"];
    const el=$("districtSelect");if(el){const old=el.value;el.innerHTML='<option value="">Choose a district</option>'+districts.map(d=>'<option value="'+esc(d)+'">'+esc(d)+'</option>').join("");if(districts.includes(old))el.value=old;}
  }
  async function requireSignIn(messageId){
    if(state.user)return true;
    $(messageId).textContent="Please sign in first to use this feature.";
    openAuth("signin");return false;
  }
  async function loadPassport(){
    if(!state.user){if($("passportList"))$("passportList").textContent="Sign in to view your passport.";return;}
    const {data,error}=await state.db.from("experience_visits").select("id,place_id,visit_date,note").eq("user_id",state.user.id).order("visit_date",{ascending:false}).limit(30);
    if(error){$("passportList").textContent="Your passport could not be loaded.";return;}
    $("passportList").innerHTML=data.length?data.map(v=>{const p=state.places.find(x=>x.id===v.place_id);return '<div class="feature-result-row"><strong>'+esc(p?.name||"Place")+'</strong><small>'+esc(v.visit_date)+'</small></div>';}).join(""):"No visits added yet.";
    loadComplaints();
  }
  async function loadComplaints(){
    if(!state.user||!$("complaintList"))return;
    const {data,error}=await state.db.from("place_complaints").select("id,subject,status,business_response,created_at").eq("user_id",state.user.id).order("created_at",{ascending:false}).limit(10);
    if(error){$("complaintList").textContent="Unable to load your reports.";return;}
    $("complaintList").innerHTML=data.length?data.map(x=>'<div class="feature-result-row"><strong>'+esc(x.subject)+'</strong><small>Status: '+esc(x.status.replace("_"," "))+(x.business_response?' · Response: '+esc(x.business_response):"")+'</small></div>').join(""):"";
  }
  async function loadPriceComparison(){
    if(!$("priceResults"))return;
    const {data,error}=await state.db.from("place_prices").select("id,place_id,item_name,amount,currency,last_confirmed_at").eq("status","approved").order("last_confirmed_at",{ascending:false}).limit(20);
    if(error){$("priceResults").textContent="Price comparison will appear when approved prices are available.";return;}
    $("priceResults").innerHTML=data.length?data.map(x=>{const p=state.places.find(v=>v.id===x.place_id);return '<div class="feature-result-row"><strong>'+esc(x.item_name)+' · '+Number(x.amount).toLocaleString()+' '+esc(x.currency)+'</strong><small>'+esc(p?.name||"Institution")+' · checked '+new Date(x.last_confirmed_at).toLocaleDateString()+'</small></div>';}).join(""):"No approved prices yet.";
  }
  async function addPassportVisit(placeId){
    const ok=await requireSignIn("passportMessage");if(!ok)return;
    const {error}=await state.db.from("experience_visits").insert({place_id:placeId,user_id:state.user.id,visit_date:new Date().toISOString().slice(0,10)});
    if(error&&error.code!=="23505"){$("passportMessage").textContent=error.message;return;}
    $("passportMessage").textContent=error?"This visit is already in your passport.":"Visit added to your passport.";
    loadPassport();
  }
  async function recordPlaceEvent(placeId,eventType){
    try{await state.db.from("place_page_events").insert({place_id:placeId,event_type:eventType});}catch(e){console.debug("Analytics event not recorded",e);}
  }
  function setupInnovations(){
    $("assistantForm")?.addEventListener("submit",e=>{e.preventDefault();const q=$("assistantPrompt").value.trim();if(!q)return;state.query=q;$("searchInput").value=q;state.district="";$("districtSelect").value="";renderPlaces();$("assistantMessage").textContent="Matching your request against approved RwandaSphere listings."; $("discover").scrollIntoView({behavior:"smooth"});});
    $("districtApply")?.addEventListener("click",()=>{state.district=$("districtSelect").value;state.query="";$("searchInput").value="";state.category="all";renderCategories();renderPlaces();$("discover").scrollIntoView({behavior:"smooth"});});
    $("passportAdd")?.addEventListener("click",()=>{const id=$("passportPlace").value;if(!id){$("passportMessage").textContent="Choose a place first.";return;}addPassportVisit(id);});
    $("recommendationForm")?.addEventListener("submit",async e=>{e.preventDefault();if(!await requireSignIn("recommendMessage"))return;const {error}=await state.db.from("place_recommendations").insert({place_id:$("recommendPlace").value,user_id:state.user.id,title:$("recommendTitle").value.trim(),body:$("recommendBody").value.trim(),status:"pending"});$("recommendMessage").textContent=error?error.message:"Recommendation submitted for review.";if(!error)e.target.reset();});
    $("priceForm")?.addEventListener("submit",async e=>{e.preventDefault();if(!await requireSignIn("priceMessage"))return;const {error}=await state.db.from("place_prices").insert({place_id:$("pricePlace").value,item_name:$("priceItem").value.trim(),amount:Number($("priceAmount").value),currency:"RWF",details:$("priceDetails").value.trim()||null,submitted_by:state.user.id,status:"pending"});$("priceMessage").textContent=error?error.message:"Price submitted for verification. It will appear after approval.";if(!error){e.target.reset();loadPriceComparison();}});
    $("complaintForm")?.addEventListener("submit",async e=>{e.preventDefault();if(!await requireSignIn("complaintMessage"))return;const {error}=await state.db.from("place_complaints").insert({place_id:$("complaintPlace").value,user_id:state.user.id,subject:$("complaintSubject").value.trim(),description:$("complaintDescription").value.trim(),status:"received"});$("complaintMessage").textContent=error?error.message:"Private report received. You can track its status below.";if(!error){e.target.reset();loadComplaints();}});
    $("detailBody")?.addEventListener("click",e=>{const b=e.target.closest("#addSelectedVisit");if(b&&state.selected)addPassportVisit(state.selected.id);const a=e.target.closest('a[href^="tel:"]');if(a&&state.selected)recordPlaceEvent(state.selected.id,"phone_click");const w=e.target.closest('a[target="_blank"]');if(w&&state.selected)recordPlaceEvent(state.selected.id,"website_click");});
  }

  function init(){
    const url=window.RWANDASPHERE_SUPABASE_URL,key=window.RWANDASPHERE_SUPABASE_ANON_KEY;
    if(!url||!key||url.includes("YOUR_")||key.includes("YOUR_")){$("placeGrid").innerHTML='<div class="no-results"><h3>Directory connection not configured</h3><p>Ask the platform administrator to complete the public Supabase configuration.</p></div>';return;}
    if(!window.supabase?.createClient){$("placeGrid").innerHTML='<div class="no-results"><h3>Connection library unavailable</h3><p>Please refresh when your internet connection is available.</p></div>';return;}
    state.db=window.supabase.createClient(url,key,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
    setupInnovations();
    $("searchInput").addEventListener("input",e=>{state.query=e.target.value.trim();state.district="";renderPlaces();});
    $("searchForm").addEventListener("submit",e=>{e.preventDefault();state.query=$("searchInput").value.trim();renderPlaces();$("discover").scrollIntoView({behavior:"smooth"});});
    $("categoryFilters").addEventListener("click",e=>{const b=e.target.closest("[data-category]");if(!b)return;state.category=b.dataset.category;renderCategories();renderPlaces();});
    $("placeGrid").addEventListener("click",e=>{const b=e.target.closest("[data-open-place]");if(b)openPlace(b.dataset.openPlace);if(e.target.id==="clearFilters"){state.category="all";state.query="";state.district="";$("districtSelect").value="";$("searchInput").value="";renderCategories();renderPlaces();}});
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
    state.db.auth.getSession().then(({data})=>{state.user=data.session?.user||null;renderUser();loadPassport();});
    state.db.auth.onAuthStateChange((event,session)=>{
      state.user=session?.user||null;renderUser();loadPassport();
      if(event==="PASSWORD_RECOVERY")openAuth("update-password");
    });
    $("year").textContent=new Date().getFullYear();
    load().then(()=>{populateInnovationSelects();}).catch(err=>{$("placeGrid").innerHTML='<div class="no-results"><h3>We could not load the directory</h3><p>'+esc(err.message||"Please try again later.")+'</p></div>';});
  }
  document.addEventListener("DOMContentLoaded",init);
})();