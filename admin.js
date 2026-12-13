(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const state = { client: null, user: null, places: [], categories: [], users: [], assignments: [], reviews: [], trustScores: [], verifications: [], events: [], recommendations: [], prices: [], complaints: [], currentView: "overview" };
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));
  const slugify = (v) => String(v || "").toLowerCase().trim().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
  const msg = (id, text, bad=false) => { const el=$(id); if(el){el.textContent=text||"";el.style.color=bad?"#bd5547":"#167a65";} };
  const notify = (text) => { const el=$("globalMessage"); el.textContent=text; el.classList.add("show"); setTimeout(()=>el.classList.remove("show"),3000); };
  const fail = (err) => { console.error(err); return err?.message || "Something went wrong. Check the Supabase setup and try again."; };
  const ensureClient = () => {
    const url = window.RWANDASPHERE_SUPABASE_URL;
    const key = window.RWANDASPHERE_SUPABASE_ANON_KEY;
    if (!url || !key || url.includes("YOUR_") || key.includes("YOUR_")) throw new Error("Add your Supabase project URL and public anon key in supabase-config.js.");
    if (!window.supabase?.createClient) throw new Error("Supabase JavaScript library did not load. Check your internet connection.");
    state.client = window.supabase.createClient(url, key, { auth: { persistSession:true, autoRefreshToken:true, detectSessionInUrl:true } });
  };
  const db = () => state.client;
  async function adminCheck() {
    const { data, error } = await db().rpc("is_admin");
    if (error) throw error;
    if (data !== true) throw new Error("This account is not listed as a platform administrator.");
  }
  async function loadCore() {
    const [places,cats,users,assignments,reviews,trust,verifications,events,recommendations,prices,complaints] = await Promise.all([
      db().from("places").select("id,name,slug,category_id,description,city,district,address,phone,website,email,cover_photo_path,status,opening_hours,services,last_info_confirmed_at,created_at").order("created_at",{ascending:false}),
      db().from("categories").select("id,name,slug").order("name"),
      db().rpc("admin_list_users"),
      db().from("place_managers").select("id,place_id,manager_id,permission,status,created_at").order("created_at",{ascending:false}),
      db().from("reviews").select("id,place_id,reviewer_id,rating,title,comment,status,created_at").order("created_at",{ascending:false}).limit(150),
      db().from("place_trust_scores").select("place_id,trust_score,is_verified,review_count,average_rating"),
      db().from("place_verifications").select("id,place_id,status,verification_note,reviewed_at"),
      db().from("place_page_events").select("place_id,event_type,created_at").order("created_at",{ascending:false}).limit(1000),
      db().from("place_recommendations").select("id,place_id,title,body,status,created_at").order("created_at",{ascending:false}).limit(100),
      db().from("place_prices").select("id,place_id,item_name,amount,currency,status,last_confirmed_at").order("created_at",{ascending:false}).limit(100),
      db().from("place_complaints").select("id,place_id,user_id,subject,description,status,business_response,created_at").order("created_at",{ascending:false}).limit(100)
    ]);
    for (const r of [places,cats,users,assignments,reviews,trust,verifications,events,recommendations,prices,complaints]) if (r.error) throw r.error;
    state.places=places.data||[];state.categories=cats.data||[];state.users=users.data||[];state.assignments=assignments.data||[];state.reviews=reviews.data||[];
    state.trustScores=trust.data||[];state.verifications=verifications.data||[];state.events=events.data||[];state.recommendations=recommendations.data||[];state.prices=prices.data||[];state.complaints=complaints.data||[];
    renderAll();
  }
  function switchView(view) {
    state.currentView=view;
    document.querySelectorAll(".view").forEach(v=>v.classList.add("hidden"));
    $("view-"+view)?.classList.remove("hidden");
    document.querySelectorAll(".nav-item").forEach(b=>b.classList.toggle("active",b.dataset.view===view));
    const titles={overview:["YOUR PLATFORM AT A GLANCE","Overview"],places:["DIRECTORY MANAGEMENT","Institutions"],managers:["ACCESS CONTROL","Managers"],photos:["VISUAL STORYTELLING","Photos"],reviews:["COMMUNITY TRUST","Reviews"],trust:["VERIFICATION & INSIGHTS","Trust & analytics"]};
    $("pageEyebrow").textContent=titles[view][0]; $("pageTitle").textContent=titles[view][1];
    $("sidebar").classList.remove("open");
    if(view==="photos") loadPhotoGallery();
  }
  function categoryName(id){return state.categories.find(c=>c.id===id)?.name||"Uncategorised";}
  function statusPill(status){const s=status||"pending";return `<span class="pill ${esc(s)}">${esc(s)}</span>`;}
  function renderStats(){
    $("statPlaces").textContent=state.places.length;
    $("statUsers").textContent=state.users.length;
    $("statReviews").textContent=state.reviews.filter(r=>r.status==="pending").length;
    $("statManagers").textContent=state.assignments.filter(a=>a.status==="active").length;
    $("pendingBadge").textContent=state.reviews.filter(r=>r.status==="pending").length;
  }
  function renderRecent(){
    const rows=state.places.slice(0,5);
    $("recentPlaces").innerHTML=rows.length?tableMarkup(rows,false):`<div class="empty-state">No institutions yet. Add your first place to get started.</div>`;
  }
  function tableMarkup(rows,actions=true){
    return `<table class="data-table"><thead><tr><th>INSTITUTION</th><th>CATEGORY</th><th>LOCATION</th><th>STATUS</th>${actions?"<th>ACTIONS</th>":""}</tr></thead><tbody>${rows.map(p=>`<tr><td><span class="place-name">${esc(p.name)}</span><span class="subline">${esc(p.slug)}</span></td><td>${esc(categoryName(p.category_id))}</td><td>${esc([p.city,p.district].filter(Boolean).join(", ")||"—")}</td><td>${statusPill(p.status)}</td>${actions?`<td><div class="table-actions"><button class="mini-btn" data-edit-place="${p.id}">Edit</button><button class="mini-btn" data-place-photos="${p.id}">Photos</button></div></td>`:""}</tr>`).join("")}</tbody></table>`;
  }
  function renderPlaces(){
    const q=($("placeSearch").value||"").toLowerCase(), status=$("placeStatusFilter").value;
    const rows=state.places.filter(p=>(!status||p.status===status)&&[p.name,p.city,p.district,p.address,p.slug].some(v=>String(v||"").toLowerCase().includes(q)));
    $("placesTable").innerHTML=rows.length?tableMarkup(rows):`<div class="empty-state">No matching institutions found.</div>`;
  }
  function fillSelect(id,items,labelFn){
    const el=$(id), old=el.value;
    el.innerHTML=`<option value="">Choose ${id==="assignPlace"||id==="photoPlace"?"an institution":"a category"}</option>`+items.map(x=>`<option value="${esc(x.id)}">${esc(labelFn(x))}</option>`).join("");
    if(items.some(x=>x.id===old))el.value=old;
  }
  function renderManagers(){
    fillSelect("assignPlace",state.places,p=>p.name);
    fillSelect("photoPlace",state.places,p=>p.name);
    $("assignUser").innerHTML='<option value="">Choose a user</option>'+state.users.map(u=>`<option value="${esc(u.user_id)}">${esc(u.display_name||"Unnamed user")} — ${esc(u.email||"no email")}</option>`).join("");
    const rows=state.assignments.filter(a=>a.status==="active");
    $("assignmentsList").innerHTML=rows.length?rows.map(a=>`<div class="assignment-row"><div><strong>${esc(state.places.find(p=>p.id===a.place_id)?.name||"Institution")}</strong><small>${esc(state.users.find(u=>u.user_id===a.manager_id)?.display_name||"Unnamed user")} · ${esc(a.permission)}</small><small>${esc(state.users.find(u=>u.user_id===a.manager_id)?.email||"")}</small></div><button class="revoke-btn" data-revoke="${esc(a.id)}">Revoke</button></div>`).join(""):`<div class="empty-state">No active manager assignments yet.</div>`;
  }
  function renderReviews(){
    const filter=$("reviewFilter").value;
    const rows=state.reviews.filter(r=>!filter||r.status===filter);
    $("reviewsList").innerHTML=rows.length?rows.map(r=>`<article class="review-card"><div class="review-top"><div><strong>${esc(state.places.find(p=>p.id===r.place_id)?.name||"Institution")}</strong><div class="subline">By ${esc(state.users.find(u=>u.user_id===r.reviewer_id)?.display_name||"RwandaSphere user")} · ${new Date(r.created_at).toLocaleDateString()}</div></div>${statusPill(r.status)}</div><div class="stars">${"★".repeat(Math.max(0,Math.min(5,Number(r.rating)||0)))}<span class="subline">${Number(r.rating)||0}/5</span></div><h3>${esc(r.title||"Visitor review")}</h3><p>${esc(r.comment)}</p>${r.status==="pending"?`<div class="review-actions"><button class="btn btn-primary" data-review-status="${r.id}" data-status="approved">Approve</button><button class="btn btn-quiet" data-review-status="${r.id}" data-status="rejected">Reject</button></div>`:""}</article>`).join(""):`<div class="empty-state">No reviews in this view.</div>`;
  }
  function renderAll(){renderStats();renderRecent();renderPlaces();renderManagers();renderReviews();renderTrustAnalytics();fillSelect("placeCategory",state.categories,c=>c.name);}
  function openPlace(p=null){
    $("placeForm").reset(); $("editPlaceId").value=p?.id||"";
    $("placeDialogTitle").textContent=p?"Edit institution":"Add institution";
    $("placeName").value=p?.name||""; $("placeCategory").value=p?.category_id||"";
    $("placeDescription").value=p?.description||""; $("placeCity").value=p?.city||"";
    $("placeDistrict").value=p?.district||""; $("placeAddress").value=p?.address||"";
    $("placePhone").value=p?.phone||""; $("placeEmail").value=p?.email||"";
    $("placeWebsite").value=p?.website||""; $("placeHours").value=p?.opening_hours||""; $("placeServices").value=p?.services||""; $("placeStatus").value=p?.status||"approved";
    msg("placeFormMessage",""); $("placeDialog").showModal();
  }
  async function savePlace(e){
    e.preventDefault(); msg("placeFormMessage","Saving…");
    const id=$("editPlaceId").value, name=$("placeName").value.trim();
    const payload={name,slug:slugify(name),category_id:$("placeCategory").value||null,description:$("placeDescription").value.trim()||null,city:$("placeCity").value.trim()||null,district:$("placeDistrict").value.trim()||null,address:$("placeAddress").value.trim()||null,phone:$("placePhone").value.trim()||null,email:$("placeEmail").value.trim()||null,website:$("placeWebsite").value.trim()||null,opening_hours:$("placeHours").value.trim()||null,services:$("placeServices").value.trim()||null,last_info_confirmed_at:new Date().toISOString(),status:$("placeStatus").value,updated_at:new Date().toISOString()};
    try{
      const result=id?await db().from("places").update(payload).eq("id",id):await db().from("places").insert({...payload,created_by:state.user.id});
      if(result.error)throw result.error;
      $("placeDialog").close();await loadCore();notify(id?"Institution updated.":"Institution created.");
    }catch(err){msg("placeFormMessage",fail(err),true);}
  }
  async function assignManager(e){
    e.preventDefault();msg("assignMessage","Creating assignment…");
    try{
      const {data,error}=await db().rpc("assign_place_manager",{target_place_id:$("assignPlace").value,target_manager_id:$("assignUser").value,target_permission:$("assignPermission").value});
      if(error)throw error;
      msg("assignMessage","Assignment created successfully.");
      $("assignForm").reset();await loadCore();notify("Manager assignment created.");
    }catch(err){msg("assignMessage",fail(err),true);}
  }
  async function revokeManager(id){
    if(!confirm("Revoke this manager's access to the institution?"))return;
    const {error}=await db().from("place_managers").update({status:"revoked"}).eq("id",id);
    if(error){notify(fail(error));return;}await loadCore();notify("Manager access revoked.");
  }
  async function uploadPhoto(e){
    e.preventDefault();
    const placeId=$("photoPlace").value;
    const files=Array.from($("photoFile").files||[]);
    const caption=$("photoCaption").value.trim();
    const asCover=$("photoAsCover").checked;
    if(!placeId||!files.length){msg("photoMessage","Choose an institution and at least one image.",true);return;}
    if(files.length>20){msg("photoMessage","Choose no more than 20 images in one batch.",true);return;}
    const invalid=files.find(file=>!["image/jpeg","image/png","image/webp"].includes(file.type));
    if(invalid){msg("photoMessage","All selected files must be JPG, PNG or WebP.",true);return;}
    const {data:existingPhotos,error:orderErr}=await db().from("place_photos").select("display_order").eq("place_id",placeId);
    if(orderErr){msg("photoMessage",fail(orderErr),true);return;}
    let nextOrder=(existingPhotos||[]).reduce((max,row)=>Math.max(max,Number(row.display_order)||0),0)+1;
    let uploaded=0, firstCoverPath=null;
    $("uploadProgress").textContent="Preparing "+files.length+" photos…";
    msg("photoMessage","Uploading photos. Please keep this page open…");
    const button=$("photoForm").querySelector('button[type="submit"]');
    button.disabled=true;
    try{
      for(let i=0;i<files.length;i++){
        const file=files[i];
        const safeName=file.name.toLowerCase().replace(/[^a-z0-9._-]+/g,"-");
        const path=`places/${placeId}/${Date.now()}-${crypto.randomUUID()}-${safeName}`;
        const {error:upErr}=await db().storage.from("place-photos").upload(path,file,{cacheControl:"3600",upsert:false,contentType:file.type});
        if(upErr)throw new Error(file.name+": "+upErr.message);
        const makeCover=asCover&&i===0;
        const {data:photoRow,error:rowErr}=await db().from("place_photos").insert({
          place_id:placeId,storage_path:path,caption:caption||null,is_cover:makeCover,display_order:nextOrder++,uploaded_by:state.user.id
        }).select("id").single();
        if(rowErr){
          await db().storage.from("place-photos").remove([path]);
          throw new Error(file.name+": "+rowErr.message);
        }
        if(makeCover){
          const {error:clearErr}=await db().from("place_photos").update({is_cover:false}).eq("place_id",placeId).neq("id",photoRow.id);
          if(clearErr)throw clearErr;
          const {error:coverErr}=await db().from("places").update({cover_photo_path:path,updated_at:new Date().toISOString()}).eq("id",placeId);
          if(coverErr)throw coverErr;
          firstCoverPath=path;
        }
        uploaded++;
        $("uploadProgress").textContent=`Uploaded ${uploaded} of ${files.length} photos…`;
      }
      $("photoForm").reset();
      $("uploadProgress").textContent=`Successfully uploaded ${uploaded} photo${uploaded===1?"":"s"}.`;
      msg("photoMessage","All selected photos were uploaded successfully.");
      await loadCore();$("photoPlace").value=placeId;await loadPhotoGallery();
      notify(uploaded+" photos uploaded.");
    }catch(err){
      $("uploadProgress").textContent=`Uploaded ${uploaded} of ${files.length} photos before the error.`;
      msg("photoMessage",fail(err),true);
      if(uploaded){await loadCore();$("photoPlace").value=placeId;await loadPhotoGallery();}
    }finally{button.disabled=false;}
  }
  async function loadPhotoGallery(){
    const placeId=$("photoPlace").value;
    if(!placeId){$("photoGallery").innerHTML='<div class="empty-state">Choose an institution to view its photos.</div>';return;}
    const {data,error}=await db().from("place_photos").select("id,storage_path,caption,is_cover,display_order").eq("place_id",placeId).order("display_order",{ascending:true});
    if(error){$("photoGallery").innerHTML=`<div class="empty-state">${esc(fail(error))}</div>`;return;}
    $("photoGallery").innerHTML=data.length?data.map(p=>{
      const imageUrl=/^https?:\/\//i.test(p.storage_path)?p.storage_path:db().storage.from("place-photos").getPublicUrl(p.storage_path).data.publicUrl;
      return `<article class="photo-card"><img src="${esc(imageUrl)}" alt="${esc(p.caption||"Institution photo")}" loading="lazy"><div class="photo-card-body"><strong>${p.is_cover?"★ Cover photo":"Gallery photo"}</strong><small>${esc(p.caption||"No caption")}</small><button class="mini-btn" data-delete-photo="${esc(p.id)}" data-storage-path="${esc(p.storage_path)}">Delete photo</button></div></article>`;
    }).join(""):`<div class="empty-state">No photos uploaded for this institution yet.</div>`;
  }
  async function deletePhoto(id,path){
    if(!confirm("Delete this photo?"))return;
    const {error:rowErr}=await db().from("place_photos").delete().eq("id",id);
    if(rowErr){notify(fail(rowErr));return;}
    if(!/^https?:\/\//i.test(path)){
      const {error:storageErr}=await db().storage.from("place-photos").remove([path]);
      if(storageErr){notify("Photo record removed, but storage cleanup failed: "+fail(storageErr));return;}
    }
    const place=state.places.find(p=>p.id===$("photoPlace").value);
    if(place?.cover_photo_path===path){await db().from("places").update({cover_photo_path:null}).eq("id",place.id);}
    await loadCore();await loadPhotoGallery();notify("Photo deleted.");
  }

  function renderTrustAnalytics(){
    const byPlace={};state.events.forEach(e=>{byPlace[e.place_id]=(byPlace[e.place_id]||0)+1;});
    $("analyticsTotal").textContent=state.events.length;
    $("verifiedTotal").textContent=state.verifications.filter(v=>v.status==="verified").length;
    $("recommendPending").textContent=state.recommendations.filter(v=>v.status==="pending").length;
    $("pricePending").textContent=state.prices.filter(v=>v.status==="pending").length;
    $("verificationList").innerHTML=state.places.map(p=>{const v=state.verifications.find(x=>x.place_id===p.id);const t=state.trustScores.find(x=>x.place_id===p.id);return '<div class="assignment-row"><div><strong>'+esc(p.name)+'</strong><small>Trust score: '+(t?.trust_score??"—")+'/100 · '+esc(v?.status||"not submitted")+'</small></div><div class="table-actions"><button class="mini-btn" data-verify-place="'+esc(p.id)+'" data-verify-status="verified">Verify</button><button class="mini-btn" data-verify-place="'+esc(p.id)+'" data-verify-status="rejected">Reject</button></div></div>';}).join("");
    const top=Object.entries(byPlace).sort((a,b)=>b[1]-a[1]).slice(0,8);
    $("analyticsList").innerHTML=top.length?top.map(([id,n])=>'<div class="assignment-row"><div><strong>'+esc(state.places.find(p=>p.id===id)?.name||"Institution")+'</strong><small>'+n+' anonymous events</small></div></div>').join(""):"No place activity recorded yet.";
    const placeName=id=>state.places.find(p=>p.id===id)?.name||"Institution";
    $("recommendationQueue").innerHTML=state.recommendations.filter(x=>x.status==="pending").map(x=>'<article class="review-card"><strong>'+esc(placeName(x.place_id))+' · '+esc(x.title)+'</strong><p>'+esc(x.body)+'</p><div class="review-actions"><button class="mini-btn" data-feature-table="place_recommendations" data-feature-id="'+x.id+'" data-feature-status="approved">Approve</button><button class="mini-btn" data-feature-table="place_recommendations" data-feature-id="'+x.id+'" data-feature-status="rejected">Reject</button></div></article>').join("")||'<div class="empty-state">No pending recommendations.</div>';
    $("priceQueue").innerHTML=state.prices.filter(x=>x.status==="pending").map(x=>'<article class="review-card"><strong>'+esc(placeName(x.place_id))+' · '+esc(x.item_name)+'</strong><p>'+Number(x.amount).toLocaleString()+' '+esc(x.currency)+'</p><small>Submitted price — verify before publishing.</small><div class="review-actions"><button class="mini-btn" data-feature-table="place_prices" data-feature-id="'+x.id+'" data-feature-status="approved">Approve</button><button class="mini-btn" data-feature-table="place_prices" data-feature-id="'+x.id+'" data-feature-status="rejected">Reject</button></div></article>').join("")||'<div class="empty-state">No pending prices.</div>';
    $("complaintQueue").innerHTML=state.complaints.map(x=>'<article class="review-card"><strong>'+esc(placeName(x.place_id))+' · '+esc(x.subject)+'</strong><p>'+esc(x.description)+'</p><small>Status: '+esc(x.status)+'</small>'+(x.business_response?'<p>Response: '+esc(x.business_response)+'</p>':'')+'<div class="review-actions"><button class="mini-btn" data-complaint-respond="'+x.id+'">Add response</button><button class="mini-btn" data-complaint-status="'+x.id+'" data-status="resolved">Mark resolved</button></div></article>').join("")||'<div class="empty-state">No private reports have been submitted.</div>';
  }
  async function setVerification(placeId,status){
    const {error}=await db().from("place_verifications").upsert({place_id:placeId,status,reviewed_by:state.user.id,reviewed_at:new Date().toISOString()},{onConflict:"place_id"});
    if(error){notify(fail(error));return;}await loadCore();notify("Verification status updated.");
  }
  async function moderateFeature(table,id,status){
    if(!["place_recommendations","place_prices"].includes(table))return;
    const payload=table==="place_prices"&&status==="approved"?{status,last_confirmed_at:new Date().toISOString()}:{status};\n    const {error}=await db().from(table).update(payload).eq("id",id);
    if(error){notify(fail(error));return;}await loadCore();notify("Submission "+status+".");
  }
  async function respondToComplaint(id){
    const response=prompt("Write a private response for this report:");
    if(!response?.trim())return;
    const {error}=await db().from("place_complaints").update({business_response:response.trim(),status:"responded",updated_at:new Date().toISOString()}).eq("id",id);
    if(error){notify(fail(error));return;}await loadCore();notify("Response saved.");
  }
  async function setComplaintStatus(id,status){
    const {error}=await db().from("place_complaints").update({status,updated_at:new Date().toISOString()}).eq("id",id);
    if(error){notify(fail(error));return;}await loadCore();notify("Report status updated.");
  }

  async function updateReview(id,status){
    const {error}=await db().from("reviews").update({status,updated_at:new Date().toISOString()}).eq("id",id);
    if(error){notify(fail(error));return;}await loadCore();notify(`Review ${status}.`);
  }
  async function requestPasswordReset(){
    const email=$("loginEmail").value.trim();
    if(!email){msg("loginMessage","Enter your administrator email address first.",true);$("loginEmail").focus();return;}
    msg("loginMessage","Sending password-reset email…");
    try{
      const redirectTo=window.location.origin+window.location.pathname;
      const {error}=await db().auth.resetPasswordForEmail(email,{redirectTo});
      if(error)throw error;
      msg("loginMessage","If this email belongs to an account, a reset link has been sent. Check your inbox and spam folder.");
    }catch(err){msg("loginMessage",fail(err),true);}
  }
  async function saveRecoveredPassword(e){
    e.preventDefault();
    const password=$("newPassword").value, confirmation=$("confirmNewPassword").value;
    if(password.length<8){msg("recoveryMessage","Use at least 8 characters.",true);return;}
    if(password!==confirmation){msg("recoveryMessage","The passwords do not match.",true);return;}
    msg("recoveryMessage","Updating password…");
    try{
      const {error}=await db().auth.updateUser({password});
      if(error)throw error;
      await db().auth.signOut();
      $("recoveryForm").classList.add("hidden");
      $("loginForm").classList.remove("hidden");
      $("forgotPasswordBtn").classList.remove("hidden");
      $("loginPassword").value="";
      msg("loginMessage","Password updated. Sign in using your new password.");
    }catch(err){msg("recoveryMessage",fail(err),true);}
  }
  async function signIn(e){
    e.preventDefault();msg("loginMessage","Signing in…");
    try{
      const {data,error}=await db().auth.signInWithPassword({email:$("loginEmail").value.trim(),password:$("loginPassword").value});
      if(error)throw error;
      state.user=data.user;await startDashboard();
    }catch(err){msg("loginMessage",fail(err),true);}
  }
  async function startDashboard(){
    try{
      await adminCheck();
      $("loginScreen").classList.add("hidden");$("appShell").classList.remove("hidden");
      $("userEmail").textContent=state.user.email||"Administrator";$("userAvatar").textContent=(state.user.email||"A").slice(0,1).toUpperCase();
      await loadCore();switchView("overview");
    }catch(err){
      await db().auth.signOut();
      $("appShell").classList.add("hidden");$("loginScreen").classList.remove("hidden");
      msg("loginMessage",fail(err),true);
    }
  }
  async function init(){
    try{ensureClient();}catch(err){msg("loginMessage",fail(err),true);return;}
    $("loginForm").addEventListener("submit",signIn);
    $("forgotPasswordBtn").addEventListener("click",requestPasswordReset);
    $("recoveryForm").addEventListener("submit",saveRecoveredPassword);
    $("placeForm").addEventListener("submit",savePlace);
    $("assignForm").addEventListener("submit",assignManager);
    $("photoForm").addEventListener("submit",uploadPhoto);
    $("photoPlace").addEventListener("change",loadPhotoGallery);
    $("reviewFilter").addEventListener("change",renderReviews);
    $("placeSearch").addEventListener("input",renderPlaces);
    $("placeStatusFilter").addEventListener("change",renderPlaces);
    $("addPlaceBtn").addEventListener("click",()=>openPlace());
    $("closePlaceDialog").addEventListener("click",()=>$("placeDialog").close());
    $("cancelPlace").addEventListener("click",()=>$("placeDialog").close());
    $("signOutBtn").addEventListener("click",async()=>{await db().auth.signOut();location.reload();});
    $("menuToggle").addEventListener("click",()=>$("sidebar").classList.toggle("open"));
    document.querySelectorAll("[data-view]").forEach(b=>b.addEventListener("click",()=>switchView(b.dataset.view)));
    document.querySelectorAll("[data-go]").forEach(b=>b.addEventListener("click",()=>switchView(b.dataset.go)));
    document.addEventListener("click",e=>{
      const edit=e.target.closest("[data-edit-place]");if(edit){openPlace(state.places.find(p=>p.id===edit.dataset.editPlace));return;}
      const photos=e.target.closest("[data-place-photos]");if(photos){switchView("photos");$("photoPlace").value=photos.dataset.placePhotos;loadPhotoGallery();return;}
      const revoke=e.target.closest("[data-revoke]");if(revoke){revokeManager(revoke.dataset.revoke);return;}
      const review=e.target.closest("[data-review-status]");if(review){updateReview(review.dataset.reviewStatus,review.dataset.status);return;}
      const del=e.target.closest("[data-delete-photo]");if(del){deletePhoto(del.dataset.deletePhoto,del.dataset.storagePath);return;}
      const verify=e.target.closest("[data-verify-place]");if(verify){setVerification(verify.dataset.verifyPlace,verify.dataset.verifyStatus);return;}
      const feature=e.target.closest("[data-feature-table]");if(feature){moderateFeature(feature.dataset.featureTable,feature.dataset.featureId,feature.dataset.featureStatus);return;}
      const respond=e.target.closest("[data-complaint-respond]");if(respond){respondToComplaint(respond.dataset.complaintRespond);return;}
      const complaintStatus=e.target.closest("[data-complaint-status]");if(complaintStatus){setComplaintStatus(complaintStatus.dataset.complaintStatus,complaintStatus.dataset.status);return;}
    });
    const {data:{session}}=await db().auth.getSession();
    if(session?.user){state.user=session.user;await startDashboard();}
    db().auth.onAuthStateChange((event,session)=>{
      if(event==="PASSWORD_RECOVERY"){
        $("loginForm").classList.add("hidden");
        $("forgotPasswordBtn").classList.add("hidden");
        $("recoveryForm").classList.remove("hidden");
        msg("loginMessage","");
        msg("recoveryMessage","Enter and confirm your new password.");
      }else if(session?.user){state.user=session.user;}
    });
  }
  document.addEventListener("DOMContentLoaded",init);
})();
