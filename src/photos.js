import { friendlyError, isCloud, signedUrls, toast, uploadPhoto } from "./cloud.js";
import { uid } from "./lib/util.js";
import { render } from "./render.js";
import { load, state } from "./store.js";

export const ImageDB = {
  _db: null,
  open(){
    if(this._db) return Promise.resolve(this._db);
    if(!("indexedDB" in window)) return Promise.reject(new Error("no idb"));
    return new Promise((res,rej)=>{
      const rq = indexedDB.open("pegasus_images",1);
      rq.onupgradeneeded = ()=>{ if(!rq.result.objectStoreNames.contains("img")) rq.result.createObjectStore("img"); };
      rq.onsuccess = ()=>{ this._db = rq.result; res(this._db); };
      rq.onerror = ()=>rej(rq.error);
    });
  },
  put(key,blob){ return this.open().then(db=>new Promise((res,rej)=>{ const tx=db.transaction("img","readwrite"); tx.objectStore("img").put(blob,key); tx.oncomplete=()=>res(); tx.onerror=()=>rej(tx.error); })); },
  get(key){ return this.open().then(db=>new Promise((res,rej)=>{ const tx=db.transaction("img","readonly"); const rq=tx.objectStore("img").get(key); rq.onsuccess=()=>res(rq.result); rq.onerror=()=>rej(rq.error); })); },
  del(key){ return this.open().then(db=>new Promise((res,rej)=>{ const tx=db.transaction("img","readwrite"); tx.objectStore("img").delete(key); tx.oncomplete=()=>res(); tx.onerror=()=>rej(tx.error); })); }
};

export function fileToBlob(file,maxDim,quality){
  return new Promise((res,rej)=>{
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = ()=>{
      let w = img.width, h = img.height;
      const s = Math.min(1, maxDim/Math.max(w,h));
      w = Math.max(1,Math.round(w*s)); h = Math.max(1,Math.round(h*s));
      const c = document.createElement("canvas"); c.width = w; c.height = h;
      c.getContext("2d").drawImage(img,0,0,w,h);
      URL.revokeObjectURL(url);
      c.toBlob(b => b ? res(b) : rej(new Error("encode")), "image/jpeg", quality);
    };
    img.onerror = ()=>{ URL.revokeObjectURL(url); rej(new Error("load")); };
    img.src = url;
  });
}

export function hydrateAreaPhotos(){
  const cloudImgs = [...document.querySelectorAll("img[data-path]")].filter(i=>!i.dataset.loaded);
  if(cloudImgs.length){
    signedUrls(cloudImgs.map(i=>i.dataset.path)).then(urls=>{
      for(const img of cloudImgs){ const u = urls[img.dataset.path]; if(u){ img.src = u; img.dataset.loaded = "1"; } }
    }).catch(()=>{});
  }
  document.querySelectorAll("img[data-photo]:not([data-path])").forEach(img=>{
    if(img.dataset.loaded) return;
    const key = img.getAttribute("data-photo");
    ImageDB.get(key).then(blob=>{
      if(!blob) return;
      img.src = URL.createObjectURL(blob);
      img.dataset.loaded = "1";
    }).catch(()=>{});
  });
}

export async function addAreaPhoto(areaId,file){
  const a = state.areas.find(x=>x.id===areaId); if(!a) return;
  if(isCloud()){
    try{
      toast("Uploading photo…");
      const blob = await fileToBlob(file,1600,0.75);
      const p = await uploadPhoto(blob, { yachtId: a.yachtId, areaId: a.id, kind: "reference" });
      a.photos = a.photos || []; a.photos.push(p); toast("Photo added."); render();
    }catch(e){ toast("Couldn't add the photo: "+friendlyError(e), "error"); }
    return;
  }
  try{
    const blob = await fileToBlob(file,1280,0.72);
    const pid = uid("ph");
    await ImageDB.put(pid,blob);
    a.photos = a.photos || [];
    a.photos.push({id:pid});
    render();
  }catch(e){ alert("Could not add that image."); }
}
