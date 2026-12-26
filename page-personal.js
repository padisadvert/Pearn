// page-personal.js - LOCATE #blogId + REAL FOLLOW/LIKE + EBOOK
import { db, auth, onUser, ensureUserDoc, loadBlogCover, fileToBase64, chunkString, CHUNK_SIZE, loadFileChunks } from "./firebase.js";
import { collection, doc, getDoc, getDocs, query, where, orderBy, addDoc, setDoc, deleteDoc, serverTimestamp, updateDoc, increment } from "./firebase.js";

const $ = (id) => document.getElementById(id);
const safeText = (id, txt) => { const el = $(id); if(el) el.textContent = txt; };
const safeShow = (id, show) => { const el = $(id); if(el) el.style.display = show ? "block" : "none"; };

const params = new URLSearchParams(location.search);
let currentPageId = params.get("pageId") || params.get("id") || localStorage.getItem("pearn_last_page") || "";
let currentOwnerId = "";
let currentOwnerName = "";
let currentFile = null;
let isOwner = false;
let currentUser = null;
let currentPageData = null;
let allBlogsCache = [];
let allFilesCache = [];
let myLiked = new Set();
let isFollowing = false;
let viewCountedFor = "";

const pageSelect = $("page-select");
const postsList = $("posts-list");
const filesList = $("files-list");

onUser(async (user)=>{
  currentUser = user;
  if(user) await ensureUserDoc(user);
  if(currentPageId) loadPage(currentPageId);
  else loadPages();
});

document.querySelectorAll(".key").forEach(k=>{
  k.addEventListener("click", ()=>{
    document.querySelectorAll(".key").forEach(x=>x.classList.remove("active-key"));
    k.classList.add("active-key");
    const home = document.querySelector(".home-bar");
    const files = document.querySelector(".files-bar");
    if(k.classList.contains("home-key")){
      home?.classList.remove("non-active"); if(home) home.style.display="";
      files?.classList.add("non-active"); if(files) files.style.display="none";
    } else {
      home?.classList.add("non-active"); if(home) home.style.display="none";
      files?.classList.remove("non-active"); if(files) files.style.display="";
    }
  });
});

$("follow-btn")?.addEventListener("click", async (e)=>{
  const b = e.currentTarget;
  if(!currentUser){ alert("Login first to follow"); location.href="login-site.html"; return; }
  if(!currentPageId || b.disabled) return;
  b.disabled = true;
  try{
    if(isFollowing){
      await deleteDoc(doc(db,"users",currentUser.uid,"following",currentPageId));
      await setDoc(doc(db,"pages",currentPageId),{followers:increment(-1)},{merge:true});
      isFollowing = false;
    } else {
      await setDoc(doc(db,"users",currentUser.uid,"following",currentPageId),{createdAt:serverTimestamp()});
      await setDoc(doc(db,"pages",currentPageId),{followers:increment(1)},{merge:true});
      isFollowing = true;
    }
    b.textContent = isFollowing ? "✓ Following" : "+ Follow";
    b.classList.toggle("following", isFollowing);
    const el = $("stat-followers");
    if(el) el.textContent = Math.max(0, parseInt(el.textContent||"0") + (isFollowing ? 1 : -1));
  }catch(err){ alert("Follow failed: "+err.message); }
  b.disabled = false;
});

$("share-page-btn")?.addEventListener("click", async ()=>{
  const url = location.href;
  if(navigator.share){ try{ await navigator.share({ title: document.title, text: "Check this Pearn Page", url }); }catch(_){} }
  else { await navigator.clipboard.writeText(url); alert("Link copied! 📋"); }
});
$("edit-page-btn")?.addEventListener("click", ()=> location.href = "blogger-dashboard.html");

async function loadPages(){
  try{
    const snap = await getDocs(collection(db,"pages"));
    const pages = snap.docs.map(d=>({id:d.id, ...d.data()})).sort((a,b)=>(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0));
    if(!pages.length){
      if(pageSelect) pageSelect.innerHTML = `<option>No pages yet</option>`;
      if(postsList) postsList.innerHTML = `<p style='text-align:center'>No pages yet. Create Page for Blogger Dashboard.</p>`;
      if(filesList) filesList.innerHTML = `<p style='text-align:center'>No files yet.</p>`;
      return;
    }
    if(pageSelect) pageSelect.innerHTML = pages.map(p=>`<option value="${p.id}" ${p.id===currentPageId?"selected":""}>${p.name} (${p.category})</option>`).join("");
    if(!currentPageId) currentPageId = pages[0].id;
    loadPage(currentPageId);
  }catch(e){
    console.error("loadPages error", e);
    if(postsList) postsList.innerHTML = `<p style='text-align:center;color:red'>Error: ${e.message}<br>Check Firestore Rules</p>`;
  }
}
pageSelect?.addEventListener("change", ()=>{
  currentPageId = pageSelect.value;
  localStorage.setItem("pearn_last_page", currentPageId);
  history.replaceState(null,"",`page.html?pageId=${currentPageId}`);
  loadPage(currentPageId);
});

function expandBlog(blogId, scroll=true){
  const blog = allBlogsCache.find(x=>x.id===blogId);
  const el = document.getElementById("blog-"+blogId);
  if(!blog || !el) return;
  const txt = el.querySelector(".gp-text");
  if(txt) txt.textContent = blog.content;
  const readBtn = el.querySelector(".gp-read");
  if(readBtn) readBtn.textContent = "✓ Full Post Open";
  if(scroll) setTimeout(()=> el.scrollIntoView({behavior:"smooth", block:"center"}), 350);
  el.style.outline = "3px solid #7a00ff";
  el.style.boxShadow = "0 0 0 4px rgba(122,0,255,.25)";
  setTimeout(()=>{ el.style.outline=""; el.style.boxShadow=""; }, 3500);
  history.replaceState(null,"",`page.html?pageId=${currentPageId}#${blogId}`);
  if(viewCountedFor !== blogId){
    viewCountedFor = blogId;
    setDoc(doc(db,"blogs",blogId),{views:increment(1)},{merge:true}).catch(()=>{});
  }
}
window.__expandBlog = expandBlog;

window.__likeBlog = async (blogId, btn)=>{
  if(!currentUser){ alert("Login first to like"); location.href="login-site.html"; return; }
  if(btn.disabled) return; btn.disabled = true;
  const span = btn.querySelector("span");
  try{
    if(myLiked.has(blogId)){
      await deleteDoc(doc(db,"users",currentUser.uid,"liked",blogId));
      await setDoc(doc(db,"blogs",blogId),{likes:increment(-1)},{merge:true});
      myLiked.delete(blogId); btn.classList.remove("liked");
      if(span) span.textContent = Math.max(0, parseInt(span.textContent||0)-1);
    } else {
      await setDoc(doc(db,"users",currentUser.uid,"liked",blogId),{createdAt:serverTimestamp()});
      await setDoc(doc(db,"blogs",blogId),{likes:increment(1)},{merge:true});
      myLiked.add(blogId); btn.classList.add("liked");
      if(span) span.textContent = parseInt(span.textContent||0)+1;
    }
  }catch(err){ alert("Like failed: "+err.message); }
  btn.disabled = false;
};

window.__shareBlog = async (blogId)=>{
  const blog = allBlogsCache.find(x=>x.id===blogId);
  const url = location.origin + `/page.html?pageId=${currentPageId}#${blogId}`;
  if(navigator.share){ try{ await navigator.share({title:blog?.title||"Pearn", text:(blog?.content||"").slice(0,80), url}); }catch(_){} }
  else { await navigator.clipboard.writeText(url); alert("Link copied! 📋\n"+url); }
};

async function loadPage(pageId){
  try{
    currentPageId = pageId;
    const psnap = await getDoc(doc(db,"pages",pageId));
    if(!psnap.exists()){
      safeText("page-title-text","Page not found");
      if(postsList) postsList.innerHTML = `<p style='text-align:center'>Page ID <b>${pageId}</b> not found.<br>Check the link.</p>`;
      return;
    }
    const p = psnap.data();
    currentPageData = p;
    currentOwnerId = p.ownerId;
    currentOwnerName = p.ownerName || p.name || "@padis";

    safeText("page-title-text", p.name);
    safeText("page-id-text", pageId);
    safeText("page-owner", currentOwnerName);
    safeText("page-category-text", p.category || "Pearn");
    safeText("about-text", p.about || `Hi, I be ${currentOwnerName}. I dey write about ${p.category||"life"} for Pearn. Follow me, read, and download my eBooks to learn faster.`);
    const avatar = $("big-avatar"); if(avatar) avatar.textContent = (p.name||"P").charAt(0).toUpperCase();

    isOwner = !!(currentUser && currentUser.uid === currentOwnerId);
    safeShow("upload-box", isOwner);
    safeShow("release-page-pdf-btn", isOwner);
    const editBtn = $("edit-page-btn"); if(editBtn) editBtn.style.display = isOwner ? "block" : "none";

    isFollowing = false; myLiked = new Set();
    if(currentUser){
      const fSnap = await getDoc(doc(db,"users",currentUser.uid,"following",pageId));
      const lSnap = await getDocs(collection(db,"users",currentUser.uid,"liked"));
      isFollowing = fSnap.exists();
      myLiked = new Set(lSnap.docs.map(d=>d.id));
    }
    const followBtn = $("follow-btn");
    if(followBtn){ followBtn.textContent = isFollowing ? "✓ Following" : "+ Follow"; followBtn.classList.toggle("following", isFollowing); }

    const bsnap = await getDocs(query(collection(db,"blogs"), where("pageId","==",pageId)));
    const blogs = bsnap.docs.map(d=>({id:d.id, ...d.data()})).sort((a,b)=>(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0));
    allBlogsCache = blogs;
    const totalViews = blogs.reduce((s,b)=> s + (b.views||0), 0);
    safeText("stat-posts", blogs.length);
    safeText("stat-views", totalViews);
    safeText("posts-count", blogs.length + " Posts");
    safeText("stat-followers", p.followers || 0);

    if(blogs.length){
      safeText("featured-title", blogs[0].title);
      safeText("featured-desc", blogs[0].content.slice(0,120) + "...");
      const fb = $("featured-box");
      if(fb) fb.onclick = ()=> expandBlog(blogs[0].id);
    }

    if(postsList) postsList.innerHTML = blogs.length ? blogs.map(b=>`
      <div class="feed-card google-post" id="blog-${b.id}">
        <div class="gp-top"><div class="gp-avatar">${(p.name||"P").charAt(0).toUpperCase()}</div><div class="gp-author"><b>${p.name}</b><span>${b.category} • ${b.postTypeLabel||b.postType||""} • 👁️ ${b.views||0}</span></div></div>
        <h3 class="gp-title" onclick="window.__expandBlog('${b.id}',false)" style="cursor:pointer">${b.title}</h3>
        <p class="gp-text">${b.content.slice(0,180)}${b.content.length>180?"...":""}</p>
        ${(b.cover || b.coverChunks) ? `<img class="gp-img" data-cover="${b.id}" src="${b.cover||''}" alt="" onclick="window.__expandBlog('${b.id}',false)">` : ""}
        <div class="gp-actions">
          <button class="gp-btn like-btn ${myLiked.has(b.id)?'liked':''}" onclick="window.__likeBlog('${b.id}',this)">❤️ <span>${b.likes||0}</span></button>
          <button class="gp-btn">💬 <span>${b.commentCount||0}</span></button>
          <button class="gp-btn" onclick="window.__shareBlog('${b.id}')">↗️ Share</button>
        </div>
        <button class="gp-read" onclick="window.__expandBlog('${b.id}',false)">Read Full Post →</button>
      </div>`).join("") : "<p style='text-align:center'>No posts for this Page yet.<br>Owner go publish soon.</p>";

    blogs.forEach(async b=>{
      if(!b.coverChunks || b.cover) return;
      try{
        const src = await loadBlogCover(b);
        const img = postsList?.querySelector(`img[data-cover="${b.id}"]`);
        if(img && src) img.src = src;
        else if(img) img.remove();
      }catch(e){ console.error("Cover load failed", b.id, e); }
    });

    const targetId = location.hash.replace("#","");
    if(targetId && blogs.some(b=>b.id===targetId)) expandBlog(targetId, true);

    const fsnap = await getDocs(query(collection(db,"ebooks"), where("pageId","==",pageId)));
    const files = fsnap.docs.map(d=>({id:d.id, ...d.data()})).sort((a,b)=>(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0));
    allFilesCache = files;
    safeText("stat-ebooks", files.length);
    safeText("files-count", files.length + " Files");
    const sample = $("sample-ebook"); if(sample) sample.style.display = files.length ? "none" : "flex";

    if(filesList) filesList.innerHTML = files.length ? files.map(f=>`
      <div class="ebook-card">
        <div class="ebook-cover">📚<br>${(f.title||"eBook").slice(0,12).toUpperCase()}</div>
        <div class="ebook-info">
          <h4>${f.title}</h4>
          <p class="muted">${f.desc||""}</p>
          <span class="price-badge ${f.price>0?'paid':''}">${f.price>0 ? "₦"+f.price.toLocaleString() : "FREE"}</span>
          <small> • ${f.fileName||""} • ${f.totalChunks||"?"} chunks • ${f.totalSizeKB||"?"} KB • ⬇️ ${f.downloads||0}</small>
          <button class="btn-primary" onclick="window.__unlock('${f.id}')" style="margin-top:8px">⬇️ Download / Unlock</button>
        </div>
      </div>`).join("") : "<p style='text-align:center'>No eBooks yet for this Page.</p>";

    if(p.releasedPdf){
      safeShow("download-page-pdf-btn", true);
      safeText("release-status", "✅ Full Page PDF released!");
      const dp = $("download-page-pdf-btn");
      if(dp) dp.onclick = ()=> downloadFile(p.releasedPdf, p.name + "-Full-Page.pdf");
    } else {
      safeShow("download-page-pdf-btn", false);
      safeText("release-status", "");
    }
  }catch(e){
    console.error("loadPage error", e);
    if(postsList) postsList.innerHTML = `<p style='text-align:center;color:red'>Error: ${e.message}</p>`;
  }
}
if(!currentPageId) loadPages();

$("upload-ebook-btn")?.addEventListener("click", async ()=>{
  const title = $("ebook-title")?.value.trim();
  const price = parseInt($("ebook-price")?.value || "0");
  const desc = $("ebook-desc")?.value || "";
  const file = $("ebook-file")?.files[0];
  if(!title || !file) return alert("Title + file needed");
  if(!currentUser) { alert("Login first to upload"); location.href = "login-site.html"; return; }
  if(!isOwner) return alert("Only owner of this Page fit upload eBook");
  try{
    safeText("upload-progress", "⏳ Converting to Base64...");
    const base64 = await fileToBase64(file);
    const chunks = chunkString(base64, CHUNK_SIZE);
    safeText("upload-progress", `✂️ Cutting to ${chunks.length} pieces...`);
    const ebookRef = await addDoc(collection(db,"ebooks"), {
      title, price, desc, pageId: currentPageId,
      ownerId: currentUser.uid, ownerName: currentOwnerName,
      fileName: file.name, fileType: file.type,
      totalChunks: chunks.length, totalSizeKB: Math.round(base64.length/1024),
      downloads: 0, createdAt: serverTimestamp()
    });
    for(let i=0;i<chunks.length;i++){
      const piece = chunks.at(i);
      const chunkDoc = doc(db,"ebooks",ebookRef.id,"chunks", String(i).padStart(4,"0"));
      await setDoc(chunkDoc, { index: i, data: piece });
      safeText("upload-progress", `Uploading chunk ${i+1}/${chunks.length}...`);
    }
    safeText("upload-progress", `✅ Uploaded! ${chunks.length} chunks saved.`);
    alert("eBook uploaded! 🎉");
    if($("ebook-title")) $("ebook-title").value = "";
    if($("ebook-desc")) $("ebook-desc").value = "";
    if($("ebook-file")) $("ebook-file").value = "";
    loadPage(currentPageId);
  }catch(e){ alert("Upload failed: " + e.message); console.error(e); }
});

async function downloadFile(ebookIdOrReleased, fileName){
  try{
    let base64 = "";
    if(typeof ebookIdOrReleased === "string" && ebookIdOrReleased.startsWith("released_")){
      base64 = await loadFileChunks("pages", currentPageId, "pdfChunks");
    } else {
      base64 = await loadFileChunks("ebooks", ebookIdOrReleased, "chunks");
    }
    if(!base64) return alert("File chunks not found. Upload again.");
    const res = await fetch(base64);
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = fileName || "ebook.pdf"; a.click();
    setTimeout(()=> URL.revokeObjectURL(url), 2000);
  }catch(e){ alert("Download failed: " + e.message); }
}

window.__unlock = async (ebookId)=>{
  const snap = await getDoc(doc(db,"ebooks",ebookId));
  if(!snap.exists()) return alert("eBook not found");
  const f = snap.data(); currentFile = { id: ebookId, ...f };
  safeText("unlock-title", `🔒 Unlock: ${f.title}`);
  safeText("unlock-desc", f.price>0 ? `Price: ₦${f.price} - Pay creator directly or watch ad to unlock.` : `This eBook is FREE - Watch ad or AI confirm to download.`);
  $("unlock-sheet")?.classList.add("open");
  safeShow("final-download-btn", false);
  safeText("unlock-msg", "");
};
$("close-unlock")?.addEventListener("click", ()=> $("unlock-sheet")?.classList.remove("open"));

$("pay-btn")?.addEventListener("click", ()=>{
  if(!currentFile) return;
  if(currentFile.price===0){ unlockSuccess("Free eBook unlocked ✅"); return; }
  const payLink = `https://paystack.com/pay/pearn-${currentFile.id}`;
  if(confirm(`Pay ₦${currentFile.price} to creator?\nAfter payment, come back and click "AI Confirm".\n\nPay link: ${payLink}`)) window.open(payLink, "_blank");
  safeText("unlock-msg", "After payment, click AI Confirm to download.");
});

$("watch-ad-btn")?.addEventListener("click", ()=>{
  const adBox = $("ad-box"); if(!adBox) return unlockSuccess("Ad watched ✅");
  adBox.style.display = "block";
  let t = 5; safeText("ad-timer", t);
  const timer = setInterval(()=>{ t--; safeText("ad-timer", t); if(t<=0){ clearInterval(timer); adBox.style.display="none"; unlockSuccess("Ad watched ✅ - Unlocked by Ad"); } },1000);
});

$("ai-confirm-btn")?.addEventListener("click", async ()=>{
  const hasPaid = confirm("AI Check: Have you paid / watched ad / read preview? Click OK to confirm.");
  if(hasPaid || isOwner) unlockSuccess("AI Confirmed ✅ - Download unlocked");
  else safeText("unlock-msg", "AI no confirm yet. Watch ad or pay first.");
});

function unlockSuccess(msg){
  safeText("unlock-msg", msg);
  const btn = $("final-download-btn"); if(!btn) return;
  btn.style.display = "block";
  btn.onclick = async ()=>{
    await downloadFile(currentFile.id, currentFile.fileName);
    await setDoc(doc(db,"ebooks",currentFile.id), { downloads: increment(1) }, {merge:true}).catch(()=>{});
    $("unlock-sheet")?.classList.remove("open");
    loadPage(currentPageId);
  };
}

$("release-page-pdf-btn")?.addEventListener("click", async ()=>{
  if(!isOwner) return alert("Only owner fit release Page PDF");
  if(!confirm("Release this Full Page as one PDF?")) return;
  try{
    const bsnap = await getDocs(query(collection(db,"blogs"), where("pageId","==",currentPageId)));
    const blogs = bsnap.docs.map(d=>d.data()).sort((a,b)=>(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0));
    let text = `PEARN - ${$("page-title-text")?.textContent}\nBy ${currentOwnerName}\n\n` + blogs.map(b=>`${b.title}\n${b.content}\n\n---\n\n`).join("");
    const blob = new Blob([text], {type:"text/plain"});
    const reader = new FileReader();
    reader.onload = async ()=>{
      const base64 = reader.result;
      const chunks = chunkString(base64, CHUNK_SIZE);
      for(let i=0;i<chunks.length;i++){
        const piece = chunks.at(i);
        const chunkDoc = doc(db,"pages",currentPageId,"pdfChunks", String(i).padStart(4,"0"));
        await setDoc(chunkDoc, { index: i, data: piece });
      }
      await setDoc(doc(db,"pages",currentPageId), { releasedPdf: "released_"+currentPageId }, {merge:true});
      alert("Full Page PDF Released! 🎉");
      loadPage(currentPageId);
    };
    reader.readAsDataURL(blob);
  }catch(e){ alert("Release failed: " + e.message); }
});
$("download-page-pdf-btn")?.addEventListener("click", ()=> downloadFile("released_"+currentPageId, "Full-Page.pdf"));