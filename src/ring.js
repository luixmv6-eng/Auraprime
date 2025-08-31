// src/ring.js
import * as THREE from 'https://unpkg.com/three@0.168.0/build/three.module.js';

export function initRingAssistant() {
  /* ===== Estado + Persistencia ===== */
  const defaultState = { Recordatorios:[], Alarmas:[], Compras:[], Notas:[], Tareas:[], Temporizador:[] };
  let state = loadState();
  function saveState(){ try{ localStorage.setItem('ring-assistant-state', JSON.stringify(state)); }catch{} }
  function loadState(){ try{ const s = JSON.parse(localStorage.getItem('ring-assistant-state')||'null'); return s ? s : structuredClone(defaultState); }catch{ return structuredClone(defaultState); }}

  /* ===== Escena ===== */
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, innerWidth/innerHeight, 0.1, 200);
  camera.position.set(0,0,11);
  const renderer = new THREE.WebGLRenderer({ antialias:true, powerPreference:'high-performance' });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio));
  renderer.setSize(innerWidth, innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  document.body.appendChild(renderer.domElement);

  scene.add(new THREE.HemisphereLight(0x9ad9ff, 0x091020, 0.7));
  const dir = new THREE.DirectionalLight(0xcfe6ff, 1.35); dir.position.set(5,8,10); scene.add(dir);

  /* ===== Fondo neon ===== */
  const bgUniforms = { uTime:{value:0}, uAspect:{value:innerWidth/innerHeight}, uFlash:{value:0} };
  const bg = new THREE.Mesh(
    new THREE.PlaneGeometry(2,2),
    new THREE.ShaderMaterial({
      uniforms:bgUniforms, depthTest:false, depthWrite:false,
      vertexShader:`varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }`,
      fragmentShader:`
        precision highp float; varying vec2 vUv;
        uniform float uTime, uAspect, uFlash;
        float ringGrid(vec2 p){
          float r=length(p); float a=atan(p.y,p.x);
          float rings=smoothstep(0.01,0.0,abs(fract(r*12.0-uTime*0.25)-0.5)-0.46);
          float spokes=smoothstep(0.02,0.0,abs(fract((a/6.28318)*24.0)-0.5)-0.47);
          return rings*0.6+spokes*0.4;
        }
        void main(){
          vec2 uv=vUv*2.0-1.0; uv.x*=uAspect;
          float r=length(uv);
          vec3 base=mix(vec3(0.12,0.21,0.38), vec3(0.05,0.10,0.18), smoothstep(0.0,1.0,r));
          float grid=ringGrid(uv)*0.45;
          float scan=smoothstep(0.0,0.1,abs(fract(r*2.3-uTime*0.08)-0.5)-0.47)*0.35;
          vec3 neonC=vec3(0.35,0.85,1.00)*(grid+scan);
          vec3 neonM=vec3(0.95,0.38,0.85)*smoothstep(0.0,1.0,0.5+0.5*sin(uTime*0.7+uv.y*6.0))*0.15;
          vec3 flash=vec3(0.9,0.2,0.45)*uFlash;
          gl_FragColor=vec4(clamp(base+neonC+neonM+flash,0.0,1.0),1.0);
        }`
    })
  );
  bg.position.z=-20; scene.add(bg);

  /* ===== Texto nítido / helpers de UI 3D ===== */
  function makeLabelSprite(text, {font='900 180px Inter, Arial, sans-serif', color='#fff', glow='#66ccff', stroke='#000', strokeWidth=14, w=2048, h=512, scale=[6.2,1.6]}={}){
    const c=document.createElement('canvas'); c.width=w; c.height=h;
    const ctx=c.getContext('2d'); ctx.clearRect(0,0,w,h);
    ctx.font=font; ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.translate(w/2,h/2);
    ctx.lineJoin='round'; ctx.miterLimit=2; ctx.lineWidth=strokeWidth; ctx.strokeStyle=stroke; ctx.strokeText(text,0,0);
    ctx.shadowColor=glow; ctx.shadowBlur=30; ctx.fillStyle=color; ctx.fillText(text,0,0);
    const tex=new THREE.CanvasTexture(c); tex.minFilter=THREE.LinearFilter; tex.anisotropy=renderer.capabilities.getMaxAnisotropy();
    const mat=new THREE.SpriteMaterial({map:tex,transparent:true,depthTest:false,depthWrite:false});
    const s=new THREE.Sprite(mat); s.scale.set(scale[0],scale[1],1); s.renderOrder=999; return s;
  }
  function roundedPanel(width=5.0, height=3.4, radius=0.34, depth=0.12, color=0x0b1422){
    const sh=new THREE.Shape(), w=width,h=height,r=radius;
    sh.moveTo(-w/2+r,-h/2); sh.lineTo(w/2-r,-h/2); sh.quadraticCurveTo(w/2,-h/2,w/2,-h/2+r);
    sh.lineTo(w/2,h/2-r); sh.quadraticCurveTo(w/2,h/2,w/2-r,h/2);
    sh.lineTo(-w/2+r,h/2); sh.quadraticCurveTo(-w/2,h/2,-w/2,h/2-r);
    sh.lineTo(-w/2,-h/2+r); sh.quadraticCurveTo(-w/2,-h/2,-w/2+r,-h/2);
    const g=new THREE.ExtrudeGeometry(sh,{depth,bevelEnabled:false,curveSegments:36}); g.translate(0,0,-depth/2);
    const m=new THREE.MeshStandardMaterial({color,metalness:0.25,roughness:0.85});
    const mesh=new THREE.Mesh(g,m);
    const frame=new THREE.Mesh(new THREE.RingGeometry(w*0.5+0.02,w*0.5+0.10,64), new THREE.MeshBasicMaterial({color:0x60cfff,transparent:true,opacity:0.32}));
    frame.position.z=0.07; mesh.add(frame); return mesh;
  }
  function makeButton(text, w=2.6, h=0.85, base=0x142033){
    const shape=roundedPanel(w,h,0.2,0.08,base).geometry;
    const mat=new THREE.MeshStandardMaterial({ color: base, metalness:0.35, roughness:0.6, emissive:0x112244, emissiveIntensity:0.25 });
    const btn=new THREE.Mesh(shape,mat); btn.userData.isButton=true;
    const label=makeLabelSprite(text,{font:'900 134px Inter, Arial, sans-serif',w:2048,h:512,scale:[w*0.95,h*0.9]});
    label.position.set(0,0,0.06); btn.add(label); return btn;
  }

  /* ===== Escalas base + Responsivo + Zoom manual ===== */
  const BASE_SCALE_CONST  = 1.2;
  let   RING_BASE_SCALE   = BASE_SCALE_CONST;
  let   PANEL_SCALE       = 1.0;
  let   HUD_SCALE         = 1.0;
  let   userZoom          = 1.0;   // ⬅ zoom con +/−

  function computeResponsiveScale(){
    const shortest = Math.min(innerWidth, innerHeight);
    const s = THREE.MathUtils.clamp(shortest / 900, 0.78, 1.25);
    RING_BASE_SCALE = BASE_SCALE_CONST * s;
    PANEL_SCALE     = THREE.MathUtils.clamp(shortest/900, 0.82, 1.05);
    HUD_SCALE       = THREE.MathUtils.clamp(shortest/900, 0.72, 1.1);
    if (hud) hud.scale.set(HUD_SCALE, HUD_SCALE, 1);
    panelGroup.scale.set(PANEL_SCALE, PANEL_SCALE, 1);
  }
  function setZoom(z){
    userZoom = THREE.MathUtils.clamp(z, 0.70, 1.60);
    showToast(`Zoom ${Math.round(userZoom*100)}%`);
  }
  function zoomIn(){ setZoom(userZoom + 0.08); }
  function zoomOut(){ setZoom(userZoom - 0.08); }

  /* ===== Anillo (segmentos + “cuadrados”) ===== */
  const CATEGORIES = Object.keys(state);
  const SEGMENTS = CATEGORIES.length;
  const innerR = 3.35, outerR = 5.15, depth = 0.42, step = (Math.PI*2)/SEGMENTS;

  const ringGroup = new THREE.Group(); scene.add(ringGroup);
  ringGroup.scale.set(RING_BASE_SCALE*userZoom, RING_BASE_SCALE*userZoom, 1);
  ringGroup.rotation.set(0,0,0);

  // Aros luminosos
  const innerRing = new THREE.Mesh(new THREE.RingGeometry(innerR-0.05, innerR, 256), new THREE.MeshBasicMaterial({ color:0x6fd4ff, transparent:true, opacity:0.5 }));
  innerRing.position.z = depth*0.55; ringGroup.add(innerRing);
  const outerRing = new THREE.Mesh(new THREE.RingGeometry(outerR, outerR+0.08, 256), new THREE.MeshBasicMaterial({ color:0x89aaff, transparent:true, opacity:0.4 }));
  outerRing.position.z = depth*0.55; ringGroup.add(outerRing);

  // Segmentos y “cuadrados”
  const PAD = 0.08;
  const TILE_W = 0.40, TILE_H = 0.22, TILE_T = 0.07;

  const segmentMeshes=[], labels=[];
  function makeWedge(inner, outer, a0, a1, d){
    const sh=new THREE.Shape(); sh.absarc(0,0,outer,a0,a1,false); sh.lineTo(inner*Math.cos(a1),inner*Math.sin(a1)); sh.absarc(0,0,inner,a1,a0,true);
    const g=new THREE.ExtrudeGeometry(sh,{depth:d,bevelEnabled:false,curveSegments:128}); g.translate(0,0,-d/2);
    const m=new THREE.MeshStandardMaterial({ color:0x0f2c57, metalness:0.65, roughness:0.35, emissive:0x2288ff, emissiveIntensity:0.25 });
    return new THREE.Mesh(g,m);
  }
  for (let i=0;i<SEGMENTS;i++){
    const a0=i*step+PAD, a1=(i+1)*step-PAD;
    const wedge=makeWedge(innerR,outerR,a0,a1,depth); wedge.userData.index=i; ringGroup.add(wedge); segmentMeshes.push(wedge);

    const tileGeom = new THREE.BoxGeometry(TILE_W, TILE_H, TILE_T);
    const tileMat  = new THREE.MeshBasicMaterial({ color:0x9fe6ff, transparent:true, opacity:0.95 });
    const rMid = (innerR+outerR)/2;

    const t0 = new THREE.Mesh(tileGeom, tileMat);
    t0.position.set(Math.cos(a0)*rMid, Math.sin(a0)*rMid, depth*0.55);
    t0.lookAt(0,0,depth*0.55); ringGroup.add(t0);

    const t1 = new THREE.Mesh(tileGeom, tileMat);
    t1.position.set(Math.cos(a1)*rMid, Math.sin(a1)*rMid, depth*0.55);
    t1.lookAt(0,0,depth*0.55); ringGroup.add(t1);

    const mid=(a0+a1)/2;
    const label=makeLabelSprite(CATEGORIES[i],{font:'900 180px Inter, Arial, sans-serif', scale:[6.2,1.6]});
    label.position.set(Math.cos(mid)*rMid, Math.sin(mid)*rMid, depth/2+0.1);
    labels.push(label); ringGroup.add(label);
  }

  /* ===== Panel central ===== */
  const panelGroup = new THREE.Group(); panelGroup.visible=false; scene.add(panelGroup);
  const panelBase = roundedPanel(5.0, 3.4, 0.34, 0.12, 0x0b1422); panelBase.userData.isPanelBase=true; panelGroup.add(panelBase);
  let titleSprite = makeLabelSprite('—',{ font:'900 180px Inter, Arial, sans-serif', scale:[6.6,1.5] }); titleSprite.position.set(0,1.28,0.08); panelGroup.add(titleSprite);
  const listGroup = new THREE.Group(); panelGroup.add(listGroup);
  const btnAdd   = makeButton('Añadir', 2.6, 0.85, 0x173a22); btnAdd.position.set(-1.9,-1.35,0.04); btnAdd.userData.action='add'; panelGroup.add(btnAdd);
  const btnDel   = makeButton('Borrar', 2.6, 0.85, 0x3b1620); btnDel.position.set( 0.0,-1.35,0.04); btnDel.userData.action='delete'; panelGroup.add(btnDel);
  const btnClose = makeButton('Cerrar', 2.6, 0.85, 0x182338); btnClose.position.set( 1.9,-1.35,0.04); btnClose.userData.action='close'; panelGroup.add(btnClose);

  let currentCategory=null, deleteMode=false, deleteButtons=[]; // deleteMode queda sin uso, por compatibilidad

  /* ===== HUD / Toasts (esquina superior derecha) ===== */
  function makeToastSprite(text){
    const w=1600, h=280, r=56;
    const c=document.createElement('canvas'); c.width=w; c.height=h;
    const ctx=c.getContext('2d');
    ctx.fillStyle='rgba(15,30,50,0.92)';
    ctx.strokeStyle='rgba(120,220,255,0.9)';
    ctx.lineWidth=6;
    ctx.beginPath();
    ctx.moveTo(r,0); ctx.lineTo(w-r,0); ctx.quadraticCurveTo(w,0,w,r);
    ctx.lineTo(w,h-r); ctx.quadraticCurveTo(w,h,w-r,h);
    ctx.lineTo(r,h); ctx.quadraticCurveTo(0,h,0,h-r);
    ctx.lineTo(0,r); ctx.quadraticCurveTo(0,0,r,0); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.font='900 120px Inter, Arial, sans-serif';
    ctx.textAlign='center'; ctx.textBaseline='middle';
    ctx.shadowColor='#66ccff'; ctx.shadowBlur=18;
    ctx.fillStyle='#ffffff'; ctx.fillText(text, w/2, h/2);
    const tex=new THREE.CanvasTexture(c); tex.minFilter=THREE.LinearFilter; tex.anisotropy=renderer.capabilities.getMaxAnisotropy();
    return new THREE.Sprite(new THREE.SpriteMaterial({map:tex,transparent:true,depthTest:false,depthWrite:false,opacity:0}));
  }
  const hud = new THREE.Group(); camera.add(hud); scene.add(camera);
  let activeToasts=[];  // [{spr,t,duration,phase}]
  function layoutToasts(){
    const z=-5.5;
    const vHalf = Math.tan(THREE.MathUtils.degToRad(camera.fov*0.5))*Math.abs(z);
    const hHalf = vHalf*camera.aspect;
    const margin = 0.35;
    const spacing = 0.9;
    const x =  hHalf - margin;
    let   y =  vHalf - margin;
    for (let i=0;i<activeToasts.length;i++){
      activeToasts[i].spr.position.set(x, y - i*spacing, z);
    }
  }
  function showToast(msg, duration=2.4){
    const spr=makeToastSprite(msg);
    hud.add(spr);
    activeToasts.push({spr,t:0,duration,phase:'in'});
    layoutToasts();
  }

  /* ===== Modal HTML para borrar ===== */
  let modalEls = null;
  buildUI(); // crea botones +/− y modal

  function buildUI(){
    // Botones +/−
    const plus = document.createElement('button');
    plus.className='fab fab--plus'; plus.textContent='+';
    plus.addEventListener('click', zoomIn, {passive:true});

    const minus = document.createElement('button');
    minus.className='fab fab--minus'; minus.textContent='–';
    minus.addEventListener('click', zoomOut, {passive:true});

    document.body.appendChild(plus);
    document.body.appendChild(minus);

    // Modal
    const backdrop = document.createElement('div');
    backdrop.className='modal-backdrop';
    backdrop.innerHTML = `
      <div class="modal" role="dialog" aria-modal="true">
        <h3 class="modal__title">Eliminar elementos</h3>
        <p class="modal__desc">Marca lo que quieras borrar de <strong id="mCat"></strong>. Si te arrepientes, siempre puedes volver a añadirlo luego.</p>
        <div class="modal__list" id="mList"></div>
        <div class="modal__actions">
          <button class="btn btn--ghost" id="mCancel">Cancelar</button>
          <button class="btn btn--danger" id="mDelete">Eliminar seleccionados</button>
        </div>
      </div>`;
    document.body.appendChild(backdrop);

    modalEls = {
      backdrop,
      cat: backdrop.querySelector('#mCat'),
      list: backdrop.querySelector('#mList'),
      btnCancel: backdrop.querySelector('#mCancel'),
      btnDelete: backdrop.querySelector('#mDelete'),
    };
    modalEls.btnCancel.addEventListener('click', closeModal);
    modalEls.backdrop.addEventListener('click', (e)=>{ if(e.target===modalEls.backdrop) closeModal(); });
    modalEls.btnDelete.addEventListener('click', confirmDelete);
    document.addEventListener('keydown', (e)=>{ if (modalEls.backdrop.style.display==='flex' && e.key==='Escape') closeModal(); });
  }

  function openDeleteModal(){
    if (!currentCategory){ showToast('Abre una categoría para gestionar sus elementos'); return; }
    const items = state[currentCategory] || [];
    if (!items.length){ showToast('No hay nada para borrar aquí 🙂'); return; }
    modalEls.cat.textContent = currentCategory;
    modalEls.list.innerHTML = items.map((it, idx)=>{
      const label = displayItemText(currentCategory, it);
      return `<label class="chk">
        <input type="checkbox" data-idx="${idx}">
        <span>${String(idx+1).padStart(2,'0')}. ${label}</span>
      </label>`;
    }).join('');
    modalEls.backdrop.style.display='flex';
  }
  function closeModal(){ modalEls.backdrop.style.display='none'; }
  function confirmDelete(){
    const checks = Array.from(modalEls.list.querySelectorAll('input[type=checkbox]:checked'));
    if (!checks.length){ showToast('No seleccionaste nada'); return; }
    // borrar de mayor a menor índice
    const idxs = checks.map(c=>+c.dataset.idx).sort((a,b)=>b-a);
    for (const i of idxs){ state[currentCategory].splice(i,1); }
    saveState(); refreshPanel(); closeModal();
    showToast(`Borrado${idxs.length>1?'s':''}: ${idxs.length}`);
  }

  /* ===== Texto de elementos / prompts humanizados ===== */
  function fmtTimer(msLeft){ if (msLeft<=0) return '00:00'; const s=Math.floor(msLeft/1000), mm=Math.floor(s/60).toString().padStart(2,'0'), ss=(s%60).toString().padStart(2,'0'); return `${mm}:${ss}`; }
  function displayItemText(cat, item){
    if (cat==='Alarmas'){ const d=new Date(item.time); const hh=d.getHours().toString().padStart(2,'0'); const mm=d.getMinutes().toString().padStart(2,'0'); return `⏰ ${hh}:${mm}${item.text?` — ${item.text}`:''}`; }
    if (cat==='Temporizador'){ const left=Math.max(0,item.deadline-Date.now()); return `⏳ ${fmtTimer(left)}${item.text?` — ${item.text}`:''}`; }
    return `• ${item}`;
  }
  function makeLineSprite(txt){ return makeLabelSprite(txt, { font:'900 148px Inter, Arial, sans-serif', scale:[6.6,1.5] }); }
  function refreshPanel(){
    panelGroup.remove(titleSprite);
    titleSprite = makeLabelSprite(currentCategory||'—',{ font:'900 180px Inter, Arial, sans-serif', scale:[6.6,1.5] });
    titleSprite.position.set(0,1.28,0.08); panelGroup.add(titleSprite);

    for(const c of listGroup.children){ c.material?.map?.dispose(); c.material?.dispose(); c.geometry?.dispose?.(); }
    listGroup.clear();
    deleteButtons.forEach(b=>{ b.geometry?.dispose(); b.material?.dispose(); b.parent?.remove(b); }); deleteButtons=[];

    const items = state[currentCategory] || [];
    if (!items.length){
      const empty = makeLabelSprite('Aún no hay nada aquí',{ font:'900 150px Inter, Arial, sans-serif', scale:[6.2,1.45] });
      empty.position.set(0, 0.52, 0.08); listGroup.add(empty); return;
    }
    const show = items.slice(-6), start=Math.max(0, items.length - show.length);
    for (let i=0;i<show.length;i++){
      const idx=start+i, y=0.82 - i*0.54, txt=displayItemText(currentCategory, show[i]);
      const line=makeLineSprite(`${idx+1}. ${txt}`); line.position.set(-0.08, y, 0.08); listGroup.add(line);
    }
  }

  /* ===== Prompts nativos (más humanos) ===== */
  function promptText(){
    const tip = '\n\nUsa el teclado de tu dispositivo y toca “Aceptar”.';
    switch (currentCategory){
      case 'Alarmas':
        return window.prompt('⏰ ¿A qué hora quieres que suene?\nEscribe en formato HH:MM y, si quieres, añade una nota.\nEjemplos: 07:30 Gimnasio   |   21:45 Tomar medicina' + tip,'');
      case 'Temporizador':
        return window.prompt('⏳ ¿Cuánto tiempo contamos?\nPuedes poner m:ss o minutos enteros.\nEjemplos: 2:30 Reposo   |   5 Reunión' + tip,'');
      case 'Compras':
        return window.prompt('🛒 ¿Qué agregamos a la lista del súper?\nEjemplos: Tomates 1 kg   |   Leche descremada' + tip,'');
      case 'Tareas':
        return window.prompt('✅ Cuéntame la tarea y la guardo.\nEjemplos: Enviar informe   |   Terminar módulo UI' + tip,'');
      case 'Recordatorios':
        return window.prompt('🔔 ¿Qué quieres que no se te olvide?\nEjemplos: Llamar a mamá   |   Pagar la luz' + tip,'');
      case 'Notas':
        return window.prompt('📝 Escribe tu nota tal cual la piensas.\nEjemplo: Idea para el proyecto…' + tip,'');
      default:
        return window.prompt('Escribe el texto:' + tip,'');
    }
  }
  function tryCommitInput(raw){
    const cat=currentCategory, text=(raw||'').trim(); if (!text) return false;
    if (cat==='Alarmas'){
      const m=text.match(/^(\d{1,2}):(\d{2})(?:\s+(.*))?$/); if(!m){ alert('Formato esperado: HH:MM [nota opcional]'); return false; }
      let hh=+m[1], mm=+m[2]; if(hh<0||hh>23||mm<0||mm>59){ alert('Esa hora no parece válida'); return false; }
      const now=new Date(); const when=new Date(now.getFullYear(),now.getMonth(),now.getDate(),hh,mm,0,0);
      if(when.getTime()<=Date.now()) when.setDate(now.getDate()+1);
      state.Alarmas.push({ time:when.getTime(), text:(m[3]||'').trim() });
      showToast('✅ Alarma añadida');
    } else if (cat==='Temporizador'){
      let totalS=0, note=''; const mmss=text.match(/^(\d+):(\d{2})(?:\s+(.*))?$/);
      if(mmss){ totalS=+mmss[1]*60 + +mmss[2]; note=(mmss[3]||'').trim(); }
      else { const alt=text.match(/^(\d+)(?:\s+(.*))?$/); if(!alt){ alert('Usa m:ss o minutos (ej: 2:30 o 5)'); return false; } totalS=+alt[1]*60; note=(alt[2]||'').trim(); }
      if(!Number.isFinite(totalS)||totalS<=0){ alert('Duración inválida'); return false; }
      state.Temporizador.push({ deadline:Date.now()+totalS*1000, text:note });
      showToast('⏳ Temporizador en marcha');
    } else {
      state[cat].push(text);
      showToast('✅ Guardado');
    }
    saveState(); bgUniforms.uFlash.value=0.6; refreshPanel(); return true;
  }

  /* ===== Interacción: mouse + táctil (Pointer Events) ===== */
  let rotateVel=0, selectedIndex=0;

  function normalize(a){ const t=Math.PI*2; return ((a%t)+t)%t; }
  function highlightSelected(){ for(let i=0;i<segmentMeshes.length;i++){ const m=segmentMeshes[i]; if(i===selectedIndex){ m.material.emissive.setHex(0x57b5ff); m.material.emissiveIntensity=0.45; m.scale.set(1.017,1.017,1.07);} else { m.material.emissive.setHex(0x2288ff); m.material.emissiveIntensity=0.25; m.scale.set(1,1,1);} } }
  function updateSelectedByAngle(){ const angle=normalize(ringGroup.rotation.z); const idx=((Math.round((-angle)/step)%SEGMENTS)+SEGMENTS)%SEGMENTS; if(idx!==selectedIndex){ selectedIndex=idx; highlightSelected(); } }
  addEventListener('wheel',(e)=>{ rotateVel += e.deltaY*0.00045; },{passive:true});
  function snapIfNeeded(){ if (Math.abs(rotateVel)<0.0015){ const target=-selectedIndex*step; ringGroup.rotation.z += (target-ringGroup.rotation.z)*0.15; }}

  /* ===== Raycaster ===== */
  const raycaster=new THREE.Raycaster(); const mouse=new THREE.Vector2();
  function ndcFromClient(clientX, clientY){
    const r=renderer.domElement.getBoundingClientRect();
    mouse.x=((clientX - r.left)/r.width)*2-1;
    mouse.y= -((clientY - r.top)/r.height)*2+1;
  }
  function getTargets(){ return panelGroup.visible ? [btnAdd,btnDel,btnClose, ...deleteButtons] : [...segmentMeshes]; }
  function pick(clientX, clientY){
    ndcFromClient(clientX, clientY);
    raycaster.setFromCamera(mouse,camera);
    return raycaster.intersectObjects(getTargets(),true);
  }

  /* Hover cursor (desktop) */
  addEventListener('mousemove',(ev)=>{
    ndcFromClient(ev.clientX, ev.clientY);
    raycaster.setFromCamera(mouse,camera);
    const hits = raycaster.intersectObjects(getTargets(), true);
    document.body.style.cursor = hits.length ? 'pointer' : 'default';
  });

  /* Gestos pointer: arrastre para girar, tap para activar */
  let activePointer = null;
  let dragMoved = false;
  let lastX = 0, lastY = 0;
  let downTime = 0;

  function onPointerDown(e){
    if (activePointer !== null) return;
    activePointer = e.pointerId;
    lastX = e.clientX; lastY = e.clientY;
    dragMoved = false;
    downTime = performance.now();
    renderer.domElement.setPointerCapture(activePointer);
  }
  function onPointerMove(e){
    if (activePointer !== e.pointerId) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    if (Math.abs(dx) > 1 || Math.abs(dy) > 1) dragMoved = true;
    ringGroup.rotation.z += dx * 0.005;
    rotateVel = dx * 0.002;
    lastX = e.clientX; lastY = e.clientY;
  }
  function onPointerUp(e){
    if (activePointer !== e.pointerId) return;
    renderer.domElement.releasePointerCapture(activePointer);
    const tapLike = !dragMoved && (performance.now() - downTime) < 300;

    if (tapLike){
      const hits=pick(e.clientX, e.clientY);
      if (panelGroup.visible){
        // si toca el anillo con el panel abierto, bloquea
        raycaster.setFromCamera(mouse,camera);
        const ringHits = raycaster.intersectObjects(segmentMeshes, true);
        if (ringHits.length){
          showToast('Ya hay un panel abierto. Ciérralo (Esc o "Cerrar") para abrir otro.');
        } else {
          const btnHit = hits.find(h => (h.object.userData.action) || (h.object.parent?.userData?.action));
          if (btnHit){
            const action = (btnHit.object.userData.action ? btnHit.object : btnHit.object.parent).userData.action;
            if (action==='close'){ panelGroup.visible=false; refreshPanel(); showToast('Panel cerrado'); }
            else if (action==='add'){ const val=promptText(); if (val!==null) tryCommitInput(val); }
            else if (action==='delete'){ openDeleteModal(); }  // ⬅ ahora abre modal
          }
        }
      } else {
        if (hits.length){
          const seg = hits.find(h => h.object.userData.index !== undefined);
          if (seg){
            selectedIndex = seg.object.userData.index; highlightSelected();
            currentCategory = CATEGORIES[selectedIndex];
            panelGroup.visible = true; refreshPanel();
          }
        }
      }
    }
    activePointer = null;
  }

  renderer.domElement.addEventListener('pointerdown', onPointerDown, { passive: true });
  renderer.domElement.addEventListener('pointermove', onPointerMove, { passive: true });
  renderer.domElement.addEventListener('pointerup',   onPointerUp,   { passive: true });
  renderer.domElement.addEventListener('pointercancel', onPointerUp, { passive: true });

  /* ESC cierra panel (desktop) */
  addEventListener('keydown',(e)=>{ 
    if (e.key==='Escape'){
      if (modalEls?.backdrop?.style.display==='flex') closeModal();
      else if (panelGroup.visible){ panelGroup.visible=false; showToast('Panel cerrado'); }
    }
  });

  /* ===== Timers/Alarmas ===== */
  let lastSecond=0, pulse=0;
  function tickTimers(){
    let changed=false;
    for (const it of state.Temporizador){ if (!it.done && Date.now()>=it.deadline){ it.done=true; changed=true; pulse=1.0; bgUniforms.uFlash.value=1.0; showToast('⏳ ¡Tiempo!'); } }
    for (const it of state.Alarmas){ if (!it.done && Date.now()>=it.time){ it.done=true; changed=true; pulse=1.0; bgUniforms.uFlash.value=1.0; showToast('⏰ ¡Alarma!'); } }
    if (changed){ saveState(); if (panelGroup.visible) refreshPanel(); }
  }

  /* ===== Post-proceso (bloom) ===== */
  const postScene=new THREE.Scene(), postCam=new THREE.OrthographicCamera(-1,1,1,-1,0,1), postQuad=new THREE.Mesh(new THREE.PlaneGeometry(2,2),null); postScene.add(postQuad);
  let rtScene, rtPing, rtPong;
  function makeRT(w,h){ return new THREE.WebGLRenderTarget(w,h,{minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,format:THREE.RGBAFormat,depthBuffer:false,stencilBuffer:false}); }
  function allocRT(){
    rtScene?.dispose(); rtPing?.dispose(); rtPong?.dispose();
    rtScene=makeRT(innerWidth,innerHeight);
    const dw=Math.max(1,(innerWidth/2)|0), dh=Math.max(1,(innerHeight/2)|0);
    rtPing=makeRT(dw,dh); rtPong=makeRT(dw,dh);
  }
  allocRT();
  const extractMat=new THREE.ShaderMaterial({uniforms:{tInput:{value:null},threshold:{value:0.92}},vertexShader:`varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }`,fragmentShader:`precision highp float; varying vec2 vUv; uniform sampler2D tInput; uniform float threshold; void main(){ vec3 col=texture2D(tInput,vUv).rgb; float l=dot(col,vec3(0.2126,0.7152,0.0722)); float m=smoothstep(threshold,threshold+0.15,l); gl_FragColor=vec4(col*m,1.0); }`,depthTest:false,depthWrite:false});
  const blurMat=new THREE.ShaderMaterial({uniforms:{tInput:{value:null},texel:{value:new THREE.Vector2(1/innerWidth,1/innerHeight)},dir:{value:new THREE.Vector2(1,0)}},vertexShader:`varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }`,fragmentShader:`precision highp float; varying vec2 vUv; uniform sampler2D tInput; uniform vec2 texel; uniform vec2 dir; void main(){ vec2 o1=1.3846153846*texel*dir; vec2 o2=3.2307692308*texel*dir; vec3 c=texture2D(tInput,vUv).rgb*0.2270270270; c+=texture2D(tInput,vUv+o1).rgb*0.3162162162; c+=texture2D(tInput,vUv-o1).rgb*0.3162162162; c+=texture2D(tInput,vUv+o2).rgb*0.0702702703; c+=texture2D(tInput,vUv-o2).rgb*0.0702702703; gl_FragColor=vec4(c,1.0); }`,depthTest:false,depthWrite:false});
  const compositeMat=new THREE.ShaderMaterial({uniforms:{tScene:{value:null},tBloom:{value:null},strength:{value:0.6}},vertexShader:`varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }`,fragmentShader:`precision highp float; varying vec2 vUv; uniform sampler2D tScene; uniform sampler2D tBloom; uniform float strength; void main(){ vec3 base=texture2D(tScene,vUv).rgb; vec3 bloom=texture2D(tBloom,vUv).rgb; gl_FragColor=vec4(base+bloom*strength,1.0);} `,depthTest:false,depthWrite:false});

  /* ===== Animación ===== */
  computeResponsiveScale();
  let t=0;
  function animate(){
    requestAnimationFrame(animate);
    const now=performance.now()/1000, dt=now-t; t=now;
    bgUniforms.uTime.value=now; bgUniforms.uFlash.value=Math.max(0,bgUniforms.uFlash.value-dt*0.8);

    ringGroup.rotation.z += rotateVel; rotateVel*=0.92; updateSelectedByAngle(); snapIfNeeded();

    // escala responsiva * zoom manual * pulso
    if (pulse>0){
      const s=RING_BASE_SCALE*userZoom*(1+pulse*0.06);
      ringGroup.scale.set(s,s,1); pulse=Math.max(0,pulse-dt*1.5);
    } else {
      const s=RING_BASE_SCALE*userZoom;
      ringGroup.scale.set(s,s,1);
    }

    const sec=Math.floor(now); if (sec!==lastSecond){ lastSecond=sec; tickTimers(); if (panelGroup.visible) refreshPanel(); }

    // toasts
    for (let i=activeToasts.length-1;i>=0;i--){
      const T=activeToasts[i]; T.t+=dt;
      if (T.phase==='in'){ const a=Math.min(1,T.t*4); T.spr.material.opacity=a; if(a>=1){ T.phase='hold'; T.t=0; } }
      else if (T.phase==='hold'){ if (T.t>=T.duration){ T.phase='out'; T.t=0; } }
      else { const a=Math.max(0,1-T.t*3); T.spr.material.opacity=a; if(a<=0){ hud.remove(T.spr); T.spr.material.map.dispose(); T.spr.material.dispose(); activeToasts.splice(i,1); } }
    }
    layoutToasts();

    // render + bloom
    renderer.setRenderTarget(rtScene); renderer.render(scene,camera);
    postQuad.material=extractMat; extractMat.uniforms.tInput.value=rtScene.texture; renderer.setRenderTarget(rtPing); renderer.render(postScene,postCam);
    postQuad.material=blurMat; blurMat.uniforms.tInput.value=rtPing.texture; blurMat.uniforms.texel.value.set(1/rtPing.width,1/rtPing.height); blurMat.uniforms.dir.value.set(1,0); renderer.setRenderTarget(rtPong); renderer.render(postScene,postCam);
    blurMat.uniforms.tInput.value=rtPong.texture; blurMat.uniforms.dir.value.set(0,1); renderer.setRenderTarget(rtPing); renderer.render(postScene,postCam);
    postQuad.material=compositeMat; compositeMat.uniforms.tScene.value=rtScene.texture; compositeMat.uniforms.tBloom.value=rtPing.texture; renderer.setRenderTarget(null); renderer.render(postScene,postCam);
  }
  animate();

  /* ===== Resize ===== */
  addEventListener('resize', ()=>{
    camera.aspect = innerWidth/innerHeight; camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight); bgUniforms.uAspect.value = innerWidth/innerHeight;
    computeResponsiveScale();
    allocRT();
    layoutToasts();
  });
}