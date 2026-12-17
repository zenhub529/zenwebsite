(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const db = window.supabaseClient;
  let currentUser = null;
  const mapImage = "assets/nwssu-campus-map.jpg";
  let posts = [];
  let activeFilter = "all";
  let selectedPoint = null;
  let selectedLabel = "";
  let map, markerLayer, selectedMarker;
  let pendingLocation = null;

  async function loadPosts() {
    if (!db) { toast("Supabase is not configured. Check config.js."); return; }
    const { data, error } = await db.from("posts").select("*, claims(*)").order("created_at", { ascending: false });
    if (error) { console.error(error); toast("Could not load posts: " + error.message); return; }
    posts = (data || []).map(row => ({
      id: row.id, type: row.post_type, category: row.category || "Other", name: row.item_name,
      description: row.description || "", poster: row.poster_name || "NwSSU user", contact: row.poster_contact || "Contact through FindIt",
      location: row.location || "Not specified", x: row.map_x, y: row.map_y,
      status: row.status === "returned" ? "returned" : "open", created: new Date(row.created_at).getTime(),
      userId: row.user_id, confirmedOwner: row.confirmed_owner,
      claims: (row.claims || []).map(c => ({ id:c.id, name:c.claimant_name || "User", proof:c.verification_detail || "", created:new Date(c.created_at).getTime(), status:c.status }))
    }));
    renderPosts();
  }
  async function refreshSession() {
    if (!db) return;
    const { data } = await db.auth.getSession();
    currentUser = data.session?.user || null;
    $("profileBtn").textContent = currentUser ? "Sign out" : "Sign in";
  }
  async function save() { /* Supabase is the persistent database. */ }
  function escapeHTML(value="") { return String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
  function timeAgo(ts) { const mins=Math.max(1,Math.floor((Date.now()-ts)/60000)); return mins<60?`${mins}m ago`:mins<1440?`${Math.floor(mins/60)}h ago`:`${Math.floor(mins/1440)}d ago`; }
  function toast(message) { const el=$("toast"); el.textContent=message; el.classList.add("show"); clearTimeout(toast.timer); toast.timer=setTimeout(()=>el.classList.remove("show"),2800); }
  function counts() {
    $("totalCount").textContent=posts.length;
    $("lostCount").textContent=posts.filter(p=>p.type==="lost"&&p.status!=="returned").length;
    $("returnedCount").textContent=posts.filter(p=>p.status==="returned").length;
  }
  function renderPosts() {
    const q=$("searchInput").value.toLowerCase().trim();
    const filtered=posts.filter(p=>{
      const status=p.status==="returned"?"claimed":p.type;
      return (activeFilter==="all"||activeFilter===status) &&
        [p.name,p.description,p.location,p.category,p.poster].join(" ").toLowerCase().includes(q);
    }).sort((a,b)=>b.created-a.created);
    $("postList").innerHTML=filtered.map(p=>{
      const statusLabel=p.status==="returned"?"RETURNED":p.type.toUpperCase();
      const isOwnerDemo=p.id.startsWith("demo");
      const claimCount=(p.claims||[]).length;
      let action="";
      if(p.status==="returned") action='<button class="small-btn" disabled>✓ Returned</button>';
      else if(p.type==="lost") action=`<button class="small-btn primary" data-action="claim" data-id="${p.id}">I found this item</button>`;
      else action=`<button class="small-btn primary" data-action="claim" data-id="${p.id}">Claim item</button>`;
      if(claimCount>0 && p.status!=="returned") action+=`<button class="small-btn" data-action="owner" data-id="${p.id}">Review ${claimCount} claim${claimCount===1?"":"s"}</button>`;
      if(p.status==="returned") action+=`<button class="small-btn" data-action="details" data-id="${p.id}">Details</button>`;
      return `<article class="post-card">
        <div class="post-top"><span class="tag ${p.status==="returned"?"claimed":p.type}">${statusLabel}</span><span class="post-time">${timeAgo(p.created)}</span></div>
        <h3>${escapeHTML(p.name)}</h3><p>${escapeHTML(p.description)}</p>
        <div class="post-meta"><span>⌖</span>${escapeHTML(p.location)}</div>
        <div class="post-meta"><span>◉</span>${escapeHTML(p.category)} · Posted by ${escapeHTML(p.poster)}</div>
        <div class="post-actions">${action}<button class="small-btn" data-action="map" data-id="${p.id}">View on map</button></div>
      </article>`;
    }).join("");
    $("emptyState").classList.toggle("hidden",filtered.length!==0);
    counts(); renderMapMarkers();
  }
  function openPost(type="lost") {
    $("postType").value=type;
    $("postModal").classList.remove("hidden");
    $("formLocationNote").textContent=selectedPoint?`Map point selected: ${selectedLabel}`:"No map point selected yet.";
    $("itemLocation").value=selectedPoint?selectedLabel:"";
  }
  function closePost() {$("postModal").classList.add("hidden");}
  async function addPost(e) {
    e.preventDefault();
    if (!currentUser) { toast("Please sign in before posting."); return; }
    const post={
      id:"p"+Date.now()+Math.random().toString(16).slice(2,6),
      type:$("postType").value,category:$("postCategory").value,
      name:$("itemName").value.trim(),description:$("itemDescription").value.trim(),
      poster:$("posterName").value.trim(),contact:$("posterContact").value.trim(),
      location:$("itemLocation").value.trim(),x:selectedPoint?.x??null,y:selectedPoint?.y??null,
      status:"open",created:Date.now(),claims:[]
    };
   
const photoFile = $("itemPhoto").files[0] || null;
let imageUrl = null;

if (photoFile) {
  const filePath = `${currentUser.id}/${crypto.randomUUID()}.jpg`;

  const { error: uploadError } = await db.storage
    .from("item-photos")
    .upload(filePath, photoFile);

  if (uploadError) {
    toast("Photo upload failed: " + uploadError.message);
    return;
  }

  const { data } = db.storage
    .from("item-photos")
    .getPublicUrl(filePath);

  imageUrl = data.publicUrl;
}

    const { error } = await db.from("posts").insert({
      user_id: currentUser.id, item_name: post.name, description: post.description, category: post.category,
      post_type: post.type, location: post.location, poster_name: post.poster, poster_contact: post.contact,
      map_x: post.x, 
      map_y: post.y, 
      image_url: imageUrl,
      status: "active"
    });
    if (error) { toast("Post failed: " + error.message); return; }
    await loadPosts(); closePost(); $("postForm").reset(); selectedPoint=null; selectedLabel=""; updateSelectedUI();
    toast("Your post has been published!");
  }
  function openClaim(id) {
    const p=posts.find(x=>x.id===id);if(!p)return;
    $("claimPostId").value=id;$("claimTitle").textContent=p.type==="lost"?"Report that you found it":"Request this item";
    $("claimModal").classList.remove("hidden");
  }
  async function submitClaim(e) {
    e.preventDefault(); const p=posts.find(x=>x.id===$("claimPostId").value); if(!p)return;
    if (!currentUser) { toast("Please sign in before submitting a claim."); return; }
    const { error } = await db.from("claims").insert({ post_id:p.id, claimant_id:currentUser.id,
      claimant_name:$("claimantName").value.trim(), verification_detail:$("claimProof").value.trim(), status:"pending" });
    if (error) { toast("Claim failed: " + error.message); return; }
    await loadPosts(); $("claimModal").classList.add("hidden"); $("claimForm").reset();
    toast("Claim request submitted. The poster can review it.");
  }
  async function reviewClaims(id) {
    const p=posts.find(x=>x.id===id);if(!p)return;
    if (!currentUser || p.userId !== currentUser.id) { toast("Only the original poster can review claims."); return; }
    const claims=p.claims||[];
    if(!claims.length){toast("There are no claim requests yet.");return;}
    const list=claims.map((c,i)=>`${i+1}. ${c.name}\nVerification detail: ${c.proof}\n${c.confirmed?"Confirmed":"Pending confirmation"}`).join("\n\n");
    const choice=prompt(`Claims for "${p.name}"\n\n${list}\n\nEnter the number of the rightful owner to confirm, or leave blank to cancel:`);
    if(choice===null||choice.trim()==="")return;
    const index=Number(choice)-1;
    if(!Number.isInteger(index)||index<0||index>=claims.length){toast("That claim number is not valid.");return;}
    claims.forEach((c,i)=>c.status=i===index?"approved":"rejected");
    const confirmed=claims[index];
    const ok=confirm(`Confirm ${confirmed.name} as the rightful owner?\n\nOnly confirm after checking their identifying details and arranging a safe handover.`);
    if(!ok){claims.forEach(c=>c.status="pending");return;}
    const { error: claimError } = await db.from("claims").update({status:"approved"}).eq("id", confirmed.id);
    if (claimError) { toast("Could not approve claim: " + claimError.message); return; }
    const { error: postError } = await db.from("posts").update({status:"returned", confirmed_owner:confirmed.name, confirmed_at:new Date().toISOString()}).eq("id",p.id);
    if (postError) { toast("Claim approved, but post update failed: " + postError.message); return; }
    await loadPosts(); toast("Return confirmed. The post is now marked as returned.");
  }
  function updateSelectedUI() {
    $("selectedPlace").textContent=selectedPoint?selectedLabel:"No location selected";
    $("selectedCoords").textContent=selectedPoint?"Selected point on the provided NWSSU campus map.":"Choose a point on the campus map. You can also select a location while creating a post.";
    $("useLocationBtn").disabled=!selectedPoint;
    $("formLocationNote").textContent=selectedPoint?`Map point selected: ${selectedLabel}`:"No map point selected yet.";
  }
  function choosePoint(x,y,label="Selected campus spot") {
    selectedPoint={x,y};selectedLabel=label;
    if(map&&selectedMarker){selectedMarker.setLatLng([y,x]);}
    else if(map){selectedMarker=L.marker([y,x],{icon:pinIcon("selected")}).addTo(map);}
    updateSelectedUI();
  }
  function pinIcon(type) {return L.divIcon({className:"",html:`<div class="custom-pin ${type}"></div>`,iconSize:[26,26],iconAnchor:[13,23]});}
  function renderMapMarkers() {
    if(!map||!markerLayer)return;markerLayer.clearLayers();
    posts.filter(p=>p.x!==null&&p.y!==null).forEach(p=>{
      const m=L.marker([p.y,p.x],{icon:pinIcon(p.type)}).addTo(markerLayer);
      m.bindPopup(`<b>${escapeHTML(p.name)}</b><br>${p.type==="lost"?"Lost item":"Found item"} · ${escapeHTML(p.location)}<br><small>${p.status==="returned"?"Returned":"Open post"}</small>`);
    });
  }
  function initMap() {
    const image=new Image();
    image.onload=()=>{
      const w=image.naturalWidth,h=image.naturalHeight;
      map=L.map("campusMap",{crs:L.CRS.Simple,minZoom:-2,maxZoom:2,zoomSnap:.25,zoomControl:true,attributionControl:false});
      const bounds=[[0,0],[h,w]];
      L.imageOverlay(mapImage,bounds).addTo(map);
      map.fitBounds(bounds);
      markerLayer=L.layerGroup().addTo(map);
      map.on("click",e=>{
        const x=Math.round(e.latlng.lng),y=Math.round(e.latlng.lat);
        choosePoint(x,y,`Map point (${x}, ${y})`);
      });
      renderMapMarkers();
      $("resetMap").addEventListener("click",()=>map.fitBounds(bounds));
    };
    image.onerror=()=>{$("campusMap").innerHTML='<p style="padding:25px;color:#6c7b70">Campus map image could not be loaded. Keep the assets folder beside index.html.</p>';};
    image.src=mapImage;
  }
  $("postBtn").addEventListener("click",()=>openPost());
  $("heroPostBtn").addEventListener("click",()=>openPost());
  $("foundBtn").addEventListener("click",()=>openPost("found"));
  $("closeModal").addEventListener("click",closePost);
  $("postModal").addEventListener("click",e=>{if(e.target===$("postModal"))closePost();});
  $("postForm").addEventListener("submit",addPost);
  $("closeClaim").addEventListener("click",()=>$("claimModal").classList.add("hidden"));
  $("claimModal").addEventListener("click",e=>{if(e.target===$("claimModal"))$("claimModal").classList.add("hidden");});
  $("claimForm").addEventListener("submit",submitClaim);
  $("searchInput").addEventListener("input",renderPosts);
  document.querySelectorAll(".filter").forEach(btn=>btn.addEventListener("click",()=>{
    document.querySelectorAll(".filter").forEach(b=>b.classList.remove("active"));btn.classList.add("active");activeFilter=btn.dataset.filter;renderPosts();
  }));
  $("postList").addEventListener("click",e=>{
    const btn=e.target.closest("button[data-action]");if(!btn)return;
    const p=posts.find(x=>x.id===btn.dataset.id);if(!p)return;
    if(btn.dataset.action==="claim")openClaim(p.id);
    if(btn.dataset.action==="owner")reviewClaims(p.id);
    if(btn.dataset.action==="map"){
      if(p.x===null||p.y===null){toast("This post has no map pin. See its written location.");return;}
      document.querySelector("#campus-map").scrollIntoView({behavior:"smooth"});
      setTimeout(()=>{map.setView([p.y,p.x],Math.max(map.getZoom(),-0.25));},350);
    }
    if(btn.dataset.action==="details")toast(`Confirmed owner: ${p.confirmedOwner||"Not specified"}`);
  });
  $("useLocationBtn").addEventListener("click",()=>{
    $("itemLocation").value=selectedLabel;$("formLocationNote").textContent=`Map point selected: ${selectedLabel}`;
    $("postModal").classList.remove("hidden");$("itemLocation").focus();
  });
  $("profileBtn").addEventListener("click", async ()=>{
    if (!db) { toast("Supabase is not configured. Check config.js."); return; }
    if (currentUser) { await db.auth.signOut(); currentUser=null; $("profileBtn").textContent="Sign in"; toast("Signed out."); return; }
    const email=prompt("Enter your school or personal email:"); if(!email)return;
    const password=prompt("Enter your password:"); if(!password)return;
    let result=await db.auth.signInWithPassword({email,password});
    if(result.error){
      const create=confirm("Sign in failed. Would you like to create an account with this email?");
      if(!create)return;
      result=await db.auth.signUp({email,password});
      if(result.error){toast("Account creation failed: "+result.error.message);return;}
      toast("Account created. Check your email if confirmation is required.");
    } else { toast("Signed in successfully."); }
    await refreshSession();
  });
  $("itemLocation").addEventListener("input",()=>{if(selectedPoint&&$("itemLocation").value!==selectedLabel){selectedPoint=null;selectedLabel="";updateSelectedUI();}});
  initMap(); updateSelectedUI();
  (async()=>{ await refreshSession(); await loadPosts(); })();
  if (db) db.auth.onAuthStateChange(async (_event, session)=>{ currentUser=session?.user||null; $("profileBtn").textContent=currentUser?"Sign out":"Sign in"; });
})();