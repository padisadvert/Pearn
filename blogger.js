// blogger.js - PEARN BLOGGER - CHUNKED BASE64 + USER DOC FIXED
import { db, auth, onUser, createPage, publishBlog, getMyBlogs, getMyWithdrawals, requestWithdrawal, saveBlogCover, getUserData, ensureUserDoc } from "./firebase.js";
import { collection, doc, getDocs, query, where, updateDoc, setDoc, increment } from "./firebase.js";

export const POST_TYPES = {
  education: ["Biology", "Maths", "Physics", "Chemistry", "English", "JAMB / WAEC", "University Life"],
  sports: ["Football", "Basketball", "Tennis", "Boxing", "Athletics", "Transfer News"],
  tech: ["AI", "Coding", "Phones", "Apps", "Gadgets", "Crypto"],
  music: ["Afrobeats", "Gospel", "Hip Hop", "New Songs", "Music News", "Lyrics"],
  entertainment: ["Movies", "Nollywood", "Celebrity", "Comedy", "Series"],
  lifestyle: ["Fashion", "Health", "Food", "Travel", "Relationships"],
  business: ["Make Money", "Side Hustle", "Business Ideas", "Investing", "Marketing"],
  news: ["Nigeria News", "World News", "Politics", "Breaking News"],
  religion: ["Christianity", "Islam", "Prayer", "Motivation", "Bible Study"]
};

const $ = (id) => document.getElementById(id);
const setText = (id, txt) => { const el = $(id); if (el) el.textContent = txt; };
let currentUser = null;
let myPages = [];
let myBlogsCache = [];
let myWithdrawsCache = [];

onUser(async (user) => {
  if (!user) {
    alert("Please login first to access Blogger Dashboard");
    location.href = "login-site.html";
    return;
  }
  currentUser = user;
  try {
    await ensureUserDoc(user); // ✅ create users/{uid} if e no dey
    const data = await getUserData(user.uid);
    if (data) {
      setText("b-username", data.username || "@padis");
      setText("dash-name", data.firstName ? data.firstName + " " + (data.lastName || "") : (data.username || "Padis"));
      setText("dash-avatar", (data.username || "P").replace("@", "").charAt(0).toUpperCase());
      setText("dash-email", user.email);
      setText("stat-bal", "₦" + (data.balance || 0).toLocaleString());
      setText("withdraw-bal", "₦" + (data.balance || 0).toLocaleString());
      setText("banner-bal", "₦" + (data.balance || 0).toLocaleString());
      setText("stat-views", data.totalViews || 0);
      setText("stat-blogs", data.totalBlogs || 0);
      const earn = (data.totalViews || 0) * 5;
      setText("stat-earn", "₦" + earn.toLocaleString());
      setText("banner-earn", "Total Earnings: ₦" + earn.toLocaleString());
    }
  } catch(e){ console.error("getUserData error", e); }
  await loadMyPages();
  await loadMyBlogs();
  await loadWithdraws();
  await loadStats();
});

// ===== SWITCH - force display =====
const map = { "create-key": "create-bar", "stats-key": "stats-bar", "withdraw-key": "withdraw-bar" };
Object.keys(map).forEach(kid => {
  $(kid)?.addEventListener("click", () => {
    document.querySelectorAll(".b-bars").forEach(b => { b.classList.add("non-active"); b.style.display = "none"; });
    const bar = $(map[kid]);
    if (bar) { bar.classList.remove("non-active"); bar.style.display = ""; }
    document.querySelectorAll(".b-key").forEach(k => k.classList.remove("active-key"));
    $(kid)?.classList.add("active-key");
  });
});

async function loadMyPages() {
  if (!currentUser) return;
  try {
    setText("page-status", "⏳ Loading your pages...");
    const snap = await getDocs(query(collection(db, "pages"), where("ownerId", "==", currentUser.uid)));
    myPages = snap.docs.map(d => ({ id: d.id, ...d.data() }))
      .sort((a,b) => (b.createdAt?.seconds||0) - (a.createdAt?.seconds||0));
    console.log("My pages:", myPages.length, myPages);

    const sel = $("select-page");
    if (sel) sel.innerHTML = `<option value="">-- Select Page First --</option>` + myPages.map(p => `<option value="${p.id}" data-cat="${p.category}">${p.name} (${p.category})</option>`).join("");

    setText("my-pages-count", myPages.length + " Pages");
    const listEl = $("my-pages-list");
    if (listEl) {
      listEl.innerHTML = myPages.length ? myPages.map(p => `
        <div class="my-page-item" onclick="location.href='page.html?pageId=${p.id}'">
          <div class="mini-avatar">${(p.name || "P").charAt(0).toUpperCase()}</div>
          <div><b>${p.name}</b><small>${p.category} • ID: ${p.id} • Tap to view →</small></div>
          <span>→</span>
        </div>`).join("") : "<p class='muted'>No page yet. Create your first Page below 👇</p>";
    }
    setText("page-status", myPages.length ? `✅ You have ${myPages.length} Page(s)` : "No page yet");
  } catch (e) {
    console.error("loadMyPages error", e);
    setText("page-status", "Error: " + e.message);
  }
}

$("select-page")?.addEventListener("change", (e) => {
  const opt = e.target.selectedOptions[0];
  const cat = opt?.dataset?.cat;
  const postSel = $("post-type");
  if (!cat || !POST_TYPES[cat]) { if (postSel) postSel.innerHTML = `<option value="">-- Select Page First --</option>`; return; }
  if (postSel) postSel.innerHTML = POST_TYPES[cat].map(t => `<option value="${t.toLowerCase().replace(/\s+/g, '-')}">${t}</option>`).join("");
  setText("post-type-hint", `Page Type: ${cat} — Post Type go be filter for main page.`);
});

async function loadMyBlogs() {
  if (!currentUser) return;
  try {
    const blogs = await getMyBlogs(currentUser.uid);
    myBlogsCache = blogs;
    setText("my-blogs-count", blogs.length + " Blogs");
    const el = $("my-blogs"); if (!el) return;
    el.innerHTML = blogs.length ? blogs.map(b => `
      <div class="blog-item" onclick="location.href='page.html?id=${b.id}'" style="cursor:pointer">
        <b>${b.title}</b><p>${(b.content||"").slice(0, 90)}...</p>
        <small>📄 ${b.pageName || ""} • 🏷️ ${b.postTypeLabel || b.postType || ""} • 👁️ ${b.views || 0} views • ₦${(b.earnings || 0).toLocaleString()}</small>
        <br><small style="color:#7a00ff">Tap to view → post.html?id=${b.id}</small>
      </div>`).join("") : "<p class='muted'>No blogs yet</p>";
  } catch (e) {
    console.error(e);
    const el = $("my-blogs"); if (el) el.innerHTML = `<p style="color:red">Error: ${e.message}</p>`;
  }
}

async function loadStats() {
  if (!currentUser) return;
  const views = myBlogsCache.reduce((s, b) => s + (b.views || 0), 0);
  const earn = views * 5;
  setText("stat-views", views);
  setText("stat-blogs", myBlogsCache.length);
  setText("stat-earn", "₦" + earn.toLocaleString());
  setText("banner-earn", "Total Earnings: ₦" + earn.toLocaleString());

  const earnEl = $("earn-list");
  if (earnEl) earnEl.innerHTML = myBlogsCache.length ? myBlogsCache.slice(0, 5).map(b => `<div class="blog-item" style="margin:0 0 8px"><b>${b.title}</b><p>👁️ ${b.views || 0} views × ₦5 = <b>₦${((b.views || 0) * 5).toLocaleString()}</b></p></div>`).join("") : "<p class='muted'>No earnings yet. Publish to earn from views.</p>";

  const top = [...myBlogsCache].sort((a, b) => (b.views || 0) - (a.views || 0)).slice(0, 3);
  const topEl = $("top-blogs");
  if (topEl) topEl.innerHTML = top.length ? top.map((b, i) => `<div class="blog-item" style="margin:0 0 8px"><b>${i + 1}. ${b.title}</b><p>👁️ ${b.views || 0} views • ₦${((b.views || 0) * 5).toLocaleString()}</p></div>`).join("") : "<p class='muted'>No data yet.</p>";

  // ✅ FIXED: setDoc merge, no crash if user doc no dey
  try { await setDoc(doc(db, "users", currentUser.uid), { totalViews: views, totalBlogs: myBlogsCache.length }, { merge:true }); } catch (_) {}
}

async function loadWithdraws() {
  if (!currentUser) return;
  const el = $("withdraw-history"); if (!el) return;
  try {
    const list = await getMyWithdrawals(currentUser.uid);
    myWithdrawsCache = list;
    el.innerHTML = list.length ? list.map(w => `<div class="blog-item"><b>₦${w.amount} - ${w.bank}</b><p>${w.accountNumber} • ${w.status} • ${w.accountName || ""}</p></div>`).join("") : "<p class='muted'>No withdrawals yet.</p>";
  } catch (e) { el.innerHTML = `<p style="color:red">${e.message}</p>`; }
}

if ($("create-page-btn")) $("create-page-btn").onclick = async () => {
  const n = $("page-name").value.trim();
  const cat = $("page-cat").value;
  const about = $("page-about")?.value.trim() || "";
  if (!n) return alert("Enter page name");
  if (!currentUser) return alert("Login first");
  try {
    setText("page-status", "⏳ Creating Page...");
    const pageId = await createPage(currentUser.uid, {
      name: n, category: cat, about,
      ownerName: $("b-username")?.textContent || "@padis",
      pageSlug: n.toLowerCase().replace(/\s+/g, '-'),
      followers: 0
    });
    setText("page-status", `✅ Page created: ${n} — ID: ${pageId}`);
    $("page-name").value = "";
    if ($("page-about")) $("page-about").value = "";
    await loadMyPages();
    if ($("select-page")) { $("select-page").value = pageId; $("select-page").dispatchEvent(new Event("change")); }
  } catch (e) { alert("Create Page failed: " + e.message); setText("page-status", "Error: " + e.message); }
};

if ($("publish-btn")) $("publish-btn").onclick = async () => {
  const pageSel = $("select-page");
  const pageId = pageSel.value;
  const pageName = pageSel.selectedOptions[0]?.textContent?.split(" (")[0] || "";
  const pageCat = pageSel.selectedOptions[0]?.dataset?.cat || "";
  const t = $("blog-title").value.trim();
  const c = $("blog-content").value.trim();
  const postType = $("post-type").value;
  const postTypeLabel = $("post-type").selectedOptions[0]?.textContent || "";
  if (!pageId) return alert("Select your Page first");
  if (!t || !c) return alert("Title + content needed");
  if (!postType) return alert("Select Post Type");
  try {
    $("publish-btn").textContent = "Publishing... ⏳";
    const file = $("blog-img")?.files[0];
    const blogId = await publishBlog(currentUser.uid, {
      title: t, content: c, category: pageCat,
      postType, postTypeLabel, pageId, pageName,
      cover: "", coverChunks: 0,
      likes: 0, commentCount: 0, views: 0, earnings: 0
    });
    if (file) {
      $("publish-btn").textContent = "Uploading image chunks... ⏳";
      await saveBlogCover(blogId, file);
    }
    alert("Blog published! 🎉\nID: " + blogId);
    $("blog-title").value = ""; $("blog-content").value = ""; if ($("blog-img")) $("blog-img").value = "";
    await loadMyBlogs(); await loadStats();
  } catch (e) { alert("Publish failed: " + e.message); console.error(e); }
  finally { $("publish-btn").textContent = "Publish Blog 🚀"; }
};

if ($("withdraw-btn")) $("withdraw-btn").onclick = async () => {
  const amt = parseInt($("withdraw-amt").value);
  const bank = $("bank-name").value.trim();
  const acct = $("acct-num").value.trim();
  const acctName = $("acct-name").value.trim();
  if (!bank || !acct || !amt) return alert("Fill all fields");
  if (amt < 1000) return alert("Minimum is ₦1000");
  if (acct.length !== 10) return alert("Account number must be 10 digits");
  if (!currentUser) return alert("Login first");
  try {
    setText("withdraw-msg", "⏳ Sending request...");
    await requestWithdrawal(currentUser.uid, { amount: amt, bank, accountNumber: acct, accountName: acctName });
    setText("withdraw-msg", "✅ Withdrawal request sent!");
    $("withdraw-amt").value = "";
    await loadWithdraws();
  } catch (e) { alert("Withdraw failed: " + e.message); setText("withdraw-msg", "Error: " + e.message); }
};

window.addView = async (blogId) => {
  try { await updateDoc(doc(db, "blogs", blogId), { views: increment(1) }); await loadMyBlogs(); await loadStats(); }
  catch (e) { alert(e.message); }
};