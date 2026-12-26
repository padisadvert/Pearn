// firebase.js - PEARN - NO STORAGE, CHUNKED BASE64 - USER DOC FIXED
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import { getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import { getFirestore, collection, doc, setDoc, getDoc, getDocs, addDoc, updateDoc, deleteDoc, query, where, orderBy, onSnapshot, serverTimestamp, increment } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyAeeTMGN2odYV-1xlik02KxndHZTcgvLNU",
  authDomain: "pearn-b1db4.firebaseapp.com",
  projectId: "pearn-b1db4",
  storageBucket: "pearn-b1db4.firebasestorage.app",
  messagingSenderId: "349899751728",
  appId: "1:349899751728:web:3bdef2afc6bef6eb3948f5",
  measurementId: "G-T6R54LVHKL"
};
const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
export { collection, doc, setDoc, getDoc, getDocs, addDoc, updateDoc, deleteDoc, query, where, orderBy, onSnapshot, serverTimestamp, increment };
export function onUser(cb){ onAuthStateChanged(auth, cb); }

export async function signup(email,password,extra){
  const cred = await createUserWithEmailAndPassword(auth,email,password);
  await setDoc(doc(db,"users",cred.user.uid),{email,username:extra.username||"@padis",firstName:extra.firstName||"",lastName:extra.lastName||"",role:"blogger",balance:0,totalViews:0,totalBlogs:0,createdAt:serverTimestamp()});
  return cred.user;
}
export async function login(email,password){ return (await signInWithEmailAndPassword(auth,email,password)).user; }
export async function logout(){ await signOut(auth); }
export async function getUserData(uid){ const s=await getDoc(doc(db,"users",uid)); return s.exists()?s.data():null; }

// ✅ NEW: if users/{uid} no dey, create am - na this fix your error
export async function ensureUserDoc(user){
  if(!user) return null;
  const ref = doc(db,"users",user.uid);
  const snap = await getDoc(ref);
  if(!snap.exists()){
    await setDoc(ref,{
      email: user.email || "",
      username: "@" + (user.email?.split("@")[0] || "padis"),
      firstName: user.displayName?.split(" ")[0] || "",
      lastName: user.displayName?.split(" ").slice(1).join(" ") || "",
      role:"blogger", balance:0, totalViews:0, totalBlogs:0,
      createdAt: serverTimestamp()
    });
    console.log("Created missing user doc:", user.uid);
  }
  return ref;
}

export async function createPage(uid,page){
  const r=await addDoc(collection(db,"pages"),{...page,ownerId:uid,createdAt:serverTimestamp()});
  return r.id;
}

export async function publishBlog(uid,blog){
  const user=await getUserData(uid);
  const r=await addDoc(collection(db,"blogs"),{...blog,ownerId:uid,ownerName:user?.username||"@padis",views:0,likes:0,commentCount:0,earnings:0,createdAt:serverTimestamp()});
  // ✅ FIXED: setDoc merge, no crash if user doc no dey
  await setDoc(doc(db,"users",uid),{totalBlogs:increment(1)},{merge:true})
    .catch(e=>console.error("totalBlogs update failed",e));
  return r.id;
}

export async function getMyBlogs(uid){
  const snap=await getDocs(query(collection(db,"blogs"),where("ownerId","==",uid)));
  return snap.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0));
}
export async function requestWithdrawal(uid,data){ return await addDoc(collection(db,"withdrawals"),{...data,ownerId:uid,status:"pending",createdAt:serverTimestamp()}); }
export async function getMyWithdrawals(uid){
  const snap=await getDocs(query(collection(db,"withdrawals"),where("ownerId","==",uid)));
  return snap.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0));
}

// ===== CHUNKED BASE64 - CUT AM, SEND AS TEXT =====
export const CHUNK_SIZE = 700*1024;
export function fileToBase64(file){
  return new Promise((res,rej)=>{ const r=new FileReader(); r.onload=()=>res(r.result); r.onerror=rej; r.readAsDataURL(file); });
}
export function chunkString(str,size=CHUNK_SIZE){
  const c=[]; for(let i=0;i<str.length;i+=size) c.push(str.slice(i,i+size)); return c;
}
export async function saveFileChunks(parentCollection,parentId,subName,file){
  const base64 = await fileToBase64(file);
  const chunks = chunkString(base64);
  for(let i=0;i<chunks.length;i++){
    await setDoc(doc(db,parentCollection,parentId,subName,String(i).padStart(4,"0")),{index:i,data:chunks[i]});
  }
  return { totalChunks:chunks.length, totalSizeKB:Math.round(base64.length/1024), fileName:file.name, fileType:file.type };
}
export async function loadFileChunks(parentCollection,parentId,subName){
  const snap = await getDocs(collection(db,parentCollection,parentId,subName));
  if(snap.empty) return "";
  return snap.docs.map(d=>d.data()).sort((a,b)=>a.index-b.index).map(x=>x.data).join("");
}
export async function saveBlogCover(blogId,file){
  const meta = await saveFileChunks("blogs",blogId,"coverChunks",file);
  await setDoc(doc(db,"blogs",blogId),{cover:"",coverChunks:meta.totalChunks,coverType:meta.fileType},{merge:true});
  return meta;
}
export async function loadBlogCover(blog){
  if(blog.cover) return blog.cover;
  if(!blog.coverChunks) return "";
  return await loadFileChunks("blogs",blog.id,"coverChunks");
}