// main.js - PEARN MAIN - PAGE.HTML LOCATE + REAL FOLLOW/LIKE + LOGOUT
import { db, auth, onUser, ensureUserDoc, logout, loadBlogCover, collection, doc, getDoc, getDocs, addDoc, setDoc, deleteDoc, updateDoc, query, where, orderBy, onSnapshot, serverTimestamp, increment } from "./firebase.js";

let currentUser = null;
let authChecked = false;
let myFollowing = new Set();
let myLiked = new Set();
let mySaved = new Set();

// ===== YOUTUBE HEADER - SAFE, NO CRASH =====
function setHeaderHeight(){
  const h = document.getElementById('home-header');
  const f = document.getElementById('home-feed');
  if(h && f && h.offsetHeight > 0){
    f.style.setProperty('--header-h', h.offsetHeight + 'px');
  }
}
window.addEventListener('resize', setHeaderHeight);

async function loadMyFollowLike(){
  if(!currentUser) return;
  try{
    const [fSnap,lSnap,sSnap] = await Promise.all([
      getDocs(collection(db,"users",currentUser.uid,"following")),
      getDocs(collection(db,"users",currentUser.uid,"liked")),
      getDocs(collection(db,"users",currentUser.uid,"saved"))
    ]);
    myFollowing = new Set(fSnap.docs.map(d=>d.id));
    myLiked = new Set(lSnap.docs.map(d=>d.id));
    mySaved = new Set(sSnap.docs.map(d=>d.id));
  }catch(e){ console.error("loadMyFollowLike",e); }
}

onUser(async (user) => {
  if (!user) {
    if (!authChecked) { authChecked = true; location.href = "login-site.html"; }
    return;
  }
  currentUser = user;
  console.log("User dey:", user.email);
  await ensureUserDoc(user);
  await loadMyFollowLike();
  document.querySelector(".loadpage")?.classList.add("non-active");
  document.querySelector(".app")?.classList.remove("non-active");
  setHeaderHeight();
  setTimeout(setHeaderHeight, 300);
  loadFeed();
  loadBloggers();
});

setTimeout(() => {
  if (currentUser) {
    document.querySelector(".loadpage")?.classList.add("non-active");
    document.querySelector(".app")?.classList.remove("non-active");
    setHeaderHeight();
  }
}, 3000);

const searchBtn = document.getElementById('search-box');
const overlay = document.getElementById('search-overlay');
const closeBtn = document.getElementById('close-search');
const clearBtn = document.getElementById('clear-search');
const searchInput = document.getElementById('search-input');
const mainFilter = document.getElementById('main-filter');
const subFilter = document.getElementById('sub-filter');
let isSearchOpen = false;

const filterData = {
  education: ["Biology", "Maths", "Physics", "Chemistry", "English", "JAMB / WAEC", "University Life"],
  sports: ["Football", "Basketball", "Tennis", "Boxing", "Athletics", "Transfer News"],
  tech: ["AI", "Coding", "Phones", "Apps", "Gadgets", "Crypto"],
  music: ["Afrobeats", "Gospel", "Hip Hop", "New Songs", "Music News", "Lyrics"],
  entertainment: ["Movies", "Nollywood", "Celebrity", "Comedy", "Series"],
  lifestyle: ["Fashion", "Health", "Food", "Travel", "Relationships"],
  business: ["Make Money", "Side Hustle", "Business Ideas", "Investing", "Marketing"],
  news: ["Nigeria News", "World News", "Politics", "Breaking News"],
  religion: ["Christianity", "Islam", "Prayer", "Motivation", "Bible Study"],
};

mainFilter?.addEventListener('change', () => {
  const main = mainFilter.value;
  subFilter.innerHTML = '<option value="all">All Topics</option>';
  if (main !== 'all' && filterData[main]) {
    filterData[main].forEach(topic => {
      const opt = document.createElement('option');
      opt.value = topic.toLowerCase().replace(/\s+/g, '-');
      opt.textContent = topic;
      subFilter.appendChild(opt);
    });
  }
  loadFeed(main, "all", searchInput?.value || "");
});
subFilter?.addEventListener('change', () => loadFeed(mainFilter.value, subFilter.value, searchInput?.value || ""));

function openSearch() {
  overlay.classList.add('active');
  isSearchOpen = true;
  document.body.style.overflow = 'hidden';
  history.pushState({ searchOpen: true }, '', '#search');
  setTimeout(() => searchInput.focus(), 100);
}
function closeSearch() {
  if (!isSearchOpen) return;
  overlay.classList.remove('active');
  isSearchOpen = false;
  document.body.style.overflow = '';
}
searchBtn?.addEventListener('click', openSearch);
closeBtn?.addEventListener('click', () => history.back());
window.addEventListener('popstate', () => { if (isSearchOpen) closeSearch(); });
clearBtn?.addEventListener('click', () => { searchInput.value = ''; searchInput.focus(); loadFeed(mainFilter.value, subFilter.value, ""); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && isSearchOpen) history.back(); });
searchInput?.addEventListener('input', () => loadFeed(mainFilter.value, subFilter.value, searchInput.value));

document.getElementById("join-bloggers-btn")?.addEventListener("click", (e) => {
  e.preventDefault();
  location.href = currentUser ? "blogger-dashboard.html" : "login-site.html";
});

// ===== LOGOUT / EXIT =====
async function doLogout(){
  if(!confirm("Logout from Pearn?")) return;
  try{
    if(unsubFeed) unsubFeed();
    await logout();
    currentUser = null;
    location.href = "login-site.html";
  }catch(e){ alert("Logout failed: " + e.message); }
}
document.getElementById("logout-btn")?.addEventListener("click", doLogout);

const BAR_MAP = { "home-key": "home-bar", "blogger-key": "blogger-bar" };
function switchBar(keyId) {
  Object.values(BAR_MAP).forEach(barId => {
    const bar = document.getElementById(barId);
    if (!bar) return;
    if (barId === BAR_MAP[keyId]) { bar.classList.remove("non-active"); bar.style.display = ""; }
    else { bar.classList.add("non-active"); bar.style.display = "none"; }
  });
  Object.keys(BAR_MAP).forEach(kid => document.getElementById(kid)?.classList.toggle("active-key", kid === keyId));
  if (keyId === "blogger-key" && currentUser) loadBloggers();
  if (keyId === "home-key") setTimeout(setHeaderHeight, 50);
}
Object.keys(BAR_MAP).forEach(keyId => {
  const btn = document.getElementById(keyId);
  if (!btn) return console.warn("Key not found:", keyId);
  btn.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); switchBar(keyId); });
});
switchBar("home-key");

// ===== YOUTUBE SCROLL =====
const homeHeader = document.getElementById('home-header');
const homeFeed = document.getElementById('home-feed');
setHeaderHeight();
setTimeout(setHeaderHeight, 500);

let lastScroll = 0;
let scrollAccum = 0;
let scrollTicking = false;

if (homeFeed && homeHeader) {
  homeFeed.addEventListener('scroll', () => {
    if (scrollTicking) return;
    scrollTicking = true;
    requestAnimationFrame(() => {
      const y = homeFeed.scrollTop;
      const diff = y - lastScroll;
      lastScroll = y;
      if (y < 60) {
        homeHeader.classList.remove('header-hidden');
        scrollAccum = 0;
      } else {
        if ((diff > 0 && scrollAccum < 0) || (diff < 0 && scrollAccum > 0)) scrollAccum = 0;
        scrollAccum += diff;
        if (scrollAccum > 70) {
          homeHeader.classList.add('header-hidden');
          scrollAccum = 0;
        } else if (scrollAccum < -40) {
          homeHeader.classList.remove('header-hidden');
          scrollAccum = 0;
        }
      }
      scrollTicking = false;
    });
  }, { passive: true });
}

const feed = document.getElementById('home-feed');
let unsubFeed = null;

function blogUrl(b){ return `page.html?pageId=${b.pageId}#${b.id}`; }

function renderPost(b) {
  const el = document.createElement('div');
  el.className = 'feed-card google-post';
  const liked = myLiked.has(b.id);
  const following = myFollowing.has(b.pageId);
  const saved = mySaved.has(b.id);
  const hasCover = !!(b.cover || b.coverChunks);
  el.innerHTML = `
    <div class="gp-top">
      <div class="gp-avatar">${(b.pageName || "P").charAt(0).toUpperCase()}</div>
      <div class="gp-author"><b>${b.pageName || "Pearn Blogger"}</b><span>${b.ownerName || "@padis"} • ${b.category || ""} • ${b.postTypeLabel || b.postType || ""}</span></div>
      <button class="gp-follow ${following?'following':''}" data-pageid="${b.pageId}">${following?'Following ✓':'Follow'}</button>
    </div>
    <h3 class="gp-title">${b.title}</h3>
    <p class="gp-text">${(b.content||"").slice(0,180)}${(b.content||"").length>180?"...":""}</p>
    ${hasCover ? `<img class="gp-img" data-cover="${b.id}" src="${b.cover || ''}" alt="" loading="lazy">` : ""}
    <div class="gp-meta"><span>${b.category || ""}</span><span>${b.postTypeLabel || b.postType || ""}</span><span>👁️ ${b.views || 0}</span></div>
    <div class="gp-actions">
      <button class="gp-btn like-btn ${liked ? 'liked' : ''}">❤️ <span>${b.likes || 0}</span></button>
      <button class="gp-btn comment-btn">💬 <span>${b.commentCount || 0}</span></button>
      <button class="gp-btn share-btn">↗️ Share</button>
      <button class="gp-btn save-btn">${saved?'✅ Saved':'🔖 Save'}</button>
    </div>
    <button class="gp-read">Read Full Post →</button>
  `;
  const goPost = () => {
    if(!b.pageId) return alert("This blog no get pageId, owner need re-publish");
    location.href = blogUrl(b);
  };
  el.querySelector('.gp-title').onclick = goPost;
  el.querySelector('.gp-text').onclick = goPost;
  el.querySelector('.gp-read').onclick = goPost;
  if (el.querySelector('.gp-img')) el.querySelector('.gp-img').onclick = goPost;

  if (hasCover && !b.cover) {
    loadBlogCover(b).then(src => {
      const img = el.querySelector('.gp-img');
      if (img && src) img.src = src;
      else if (img) img.remove();
    }).catch(e => console.error("Cover load failed", b.id, e));
  }

  el.querySelector('.like-btn').onclick = async (e) => {
    e.stopPropagation();
    const btn = e.currentTarget, span = btn.querySelector('span');
    if(btn.disabled) return; btn.disabled = true;
    try{
      if(myLiked.has(b.id)){
        await deleteDoc(doc(db,"users",currentUser.uid,"liked",b.id));
        await setDoc(doc(db,"blogs",b.id),{likes:increment(-1)},{merge:true});
        myLiked.delete(b.id); btn.classList.remove('liked');
        span.textContent = Math.max(0, parseInt(span.textContent||0)-1);
      } else {
        await setDoc(doc(db,"users",currentUser.uid,"liked",b.id),{createdAt:serverTimestamp()});
        await setDoc(doc(db,"blogs",b.id),{likes:increment(1)},{merge:true});
        myLiked.add(b.id); btn.classList.add('liked');
        span.textContent = parseInt(span.textContent||0)+1;
      }
    }catch(err){ alert("Like failed: "+err.message); }
    btn.disabled = false;
  };

  el.querySelector('.gp-follow').onclick = async (e) => {
    e.stopPropagation();
    if(!b.pageId) return alert("This blog no get pageId");
    const btn = e.currentTarget;
    if(btn.disabled) return; btn.disabled = true;
    try{
      if(myFollowing.has(b.pageId)){
        await deleteDoc(doc(db,"users",currentUser.uid,"following",b.pageId));
        await setDoc(doc(db,"pages",b.pageId),{followers:increment(-1)},{merge:true});
        myFollowing.delete(b.pageId);
      } else {
        await setDoc(doc(db,"users",currentUser.uid,"following",b.pageId),{createdAt:serverTimestamp()});
        await setDoc(doc(db,"pages",b.pageId),{followers:increment(1)},{merge:true});
        myFollowing.add(b.pageId);
      }
      document.querySelectorAll(`.gp-follow[data-pageid="${b.pageId}"]`).forEach(x=>{
        x.textContent = myFollowing.has(b.pageId) ? "Following ✓" : "Follow";
        x.classList.toggle('following', myFollowing.has(b.pageId));
      });
    }catch(err){ alert("Follow failed: "+err.message); }
    btn.disabled = false;
  };

  el.querySelector('.comment-btn').onclick = () => openComments(b.id, b);
  el.querySelector('.share-btn').onclick = async () => {
    const url = location.origin + "/" + blogUrl(b);
    if (navigator.share) { try { await navigator.share({ title: b.title, text: (b.content||"").slice(0, 80), url }); } catch (_) {} }
    else { await navigator.clipboard.writeText(url); alert("Link copied! 📋\n" + url); }
  };
  el.querySelector('.save-btn').onclick = async (e) => {
    const btn = e.currentTarget;
    try{
      if(mySaved.has(b.id)){
        await deleteDoc(doc(db,"users",currentUser.uid,"saved",b.id));
        mySaved.delete(b.id); btn.textContent = "🔖 Save";
      } else {
        await setDoc(doc(db,"users",currentUser.uid,"saved",b.id),{pageId:b.pageId||"",createdAt:serverTimestamp()});
        mySaved.add(b.id); btn.textContent = "✅ Saved";
      }
    }catch(err){ alert(err.message); }
  };
  return el;
}

function loadFeed(cat = "all", postType = "all", search = "") {
  if (!feed || !currentUser) return;
  if (unsubFeed) unsubFeed();
  feed.innerHTML = `<p style="text-align:center;padding:20px">Loading blogs...</p>`;
  let q = query(collection(db, "blogs"));
  if (cat !== "all") q = query(collection(db, "blogs"), where("category", "==", cat));
  unsubFeed = onSnapshot(q, snap => {
    let blogs = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    blogs.sort((a,b) => (b.createdAt?.seconds||0) - (a.createdAt?.seconds||0));
    if (postType !== "all") blogs = blogs.filter(b => b.postType === postType);
    if (search) blogs = blogs.filter(b => (b.title + " " + b.content).toLowerCase().includes(search.toLowerCase()));
    feed.innerHTML = "";
    if (!blogs.length) feed.innerHTML = `<div class="feed-card"><h3 style="text-align:center">No blogs yet for this filter</h3><p style="text-align:center">Try another category or be first to publish!</p><button class="gp-read" onclick="location.href='blogger-dashboard.html'">Publish Blog →</button></div>`;
    blogs.forEach((b, i) => {
      feed.appendChild(renderPost(b));
      if ((i + 1) % 5 === 0) {
        const ad = document.createElement("div");
        ad.className = "feed-card ad-slot";
        ad.innerHTML = `<small>ADVERTISEMENT</small><div class="ad-box">Ad Space</div>`;
        feed.appendChild(ad);
      }
    });
  }, (err) => {
    feed.innerHTML = `<div class="feed-card"><h3 style="text-align:center">Error loading blogs</h3><p style="text-align:center;color:red">${err.message}</p></div>`;
  });
}

let currentPostId = null;
const sheet = document.getElementById('comment-sheet');
async function openComments(postId, blog) {
  currentPostId = postId;
  if (!sheet) { if(blog) location.href = blogUrl(blog); return; }
  sheet.classList.add('open');
  const snap = await getDocs(query(collection(db, "comments"), where("postId", "==", postId)));
  const comments = snap.docs.map(d => d.data()).sort((a,b) => (a.createdAt?.seconds||0) - (b.createdAt?.seconds||0));
  const list = document.getElementById('comment-list');
  list.innerHTML = !comments.length ? "<p style='text-align:center;color:#888'>No comments yet. Be first! 💬</p>" : comments.map(c => `<div class="comment-item"><b>@${c.name || "guest"}</b>${c.text}</div>`).join("");
}
document.getElementById('close-comment')?.addEventListener('click', () => sheet.classList.remove('open'));
document.getElementById('send-comment')?.addEventListener('click', async () => {
  const input = document.getElementById('comment-input');
  if (!input.value.trim() || !currentPostId) return;
  await addDoc(collection(db, "comments"), { postId: currentPostId, text: input.value, name: currentUser?.email?.split("@")[0] || "padis", createdAt: serverTimestamp() });
  await setDoc(doc(db, "blogs", currentPostId), { commentCount: increment(1) }, {merge:true});
  input.value = ""; openComments(currentPostId);
});

const bloggersSpace = document.querySelector('.bloggers-space');
const bloggersSearch = document.getElementById('bloggers-search');
let allBloggers = [];
let openBloggerId = null;

async function loadBloggers() {
  if (!bloggersSpace || !currentUser) return;
  bloggersSpace.innerHTML = `<p style="text-align:center;padding:20px">Loading bloggers...</p>`;
  try {
    const usersSnap = await getDocs(collection(db, "users"));
    const users = usersSnap.docs.map(d => ({ uid: d.id, ...d.data() }));
    const pagesSnap = await getDocs(collection(db, "pages"));
    const allPages = pagesSnap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a,b) => (b.createdAt?.seconds||0) - (a.createdAt?.seconds||0));
    allBloggers = users.map(u => ({ ...u, pages: allPages.filter(p => p.ownerId === u.uid) })).filter(u => u.pages.length > 0 || u.role === "blogger");
    renderBloggers(bloggersSearch?.value || "");
  } catch (e) {
    bloggersSpace.innerHTML = `<p style="text-align:center;padding:20px">No bloggers yet.<br><small>${e.message}</small></p>`;
  }
}
function renderBloggers(search) {
  const list = allBloggers.filter(b => {
    const q = search.toLowerCase();
    return !q || (b.username || "").toLowerCase().includes(q) || (b.firstName || "").toLowerCase().includes(q);
  });
  if (!list.length) { bloggersSpace.innerHTML = `<p style="text-align:center;padding:20px">No blogger found for "${search}"</p>`; return; }
  bloggersSpace.innerHTML = "";
  list.forEach(b => {
    const card = document.createElement('div');
    card.className = 'blogger-card';
    const isOpen = openBloggerId === b.uid;
    const firstLetter = (b.username || b.firstName || "P").replace("@", "").charAt(0).toUpperCase();
    card.innerHTML = `
      <div class="blogger-head" style="cursor:pointer">
        <div class="gp-avatar">${firstLetter}</div>
        <div class="gp-author"><b>${b.firstName || ""} ${b.lastName || ""} ${b.firstName ? "" : b.username || "Blogger"}</b><span>${b.username || "@" + (b.firstName || "blogger").toLowerCase()} • ${b.pages.length} Page(s) • ${b.totalBlogs || 0} Blogs</span></div>
        <button class="blogger-arrow">${isOpen ? "▲" : "▼"}</button>
      </div>
      <div class="blogger-pages" style="display:${isOpen ? 'block' : 'none'}">
        ${b.pages.length ? b.pages.map(p => `<button class="page-link" data-pageid="${p.id}">📄 <b>${p.name}</b><br><small>${p.category} • ${p.followers||0} followers • Tap to visit →</small></button>`).join("") : `<p class="muted" style="padding:10px">No page yet</p>`}
      </div>
    `;
    card.querySelector('.blogger-head').onclick = () => { openBloggerId = (openBloggerId === b.uid) ? null : b.uid; renderBloggers(bloggersSearch?.value || ""); };
    card.querySelectorAll('.page-link').forEach(btn => {
      btn.onclick = (e) => { e.stopPropagation(); location.href = `page.html?pageId=${btn.dataset.pageid}`; };
    });
    bloggersSpace.appendChild(card);
  });
}
bloggersSearch?.addEventListener('input', () => renderBloggers(bloggersSearch.value));
document.getElementById('search-btn')?.addEventListener('click', () => renderBloggers(bloggersSearch.value));