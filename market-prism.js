import * as THREE from 'three';
import { OrbitControls } from 'https://cdn.jsdelivr.net/npm/three@0.180.0/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'https://cdn.jsdelivr.net/npm/three@0.180.0/examples/jsm/environments/RoomEnvironment.js';

let disposeCurrent = null;

function isSoftwareRenderer() {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|software|basic render/i.test(renderer);
  } catch { return true; }
}

function makeDialTexture(anisotropy) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const c = 256;
    ctx.fillStyle = '#090f1d'; ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = 'rgba(148,163,184,.22)'; ctx.lineWidth = 1.5;
    [90, 155, 215, 240].forEach(r => { ctx.beginPath(); ctx.arc(c, c, r, 0, Math.PI * 2); ctx.stroke(); });
    for (let i = 0; i < 72; i++) {
      const a = i / 72 * Math.PI * 2, major = i % 6 === 0;
      ctx.strokeStyle = major ? 'rgba(245,158,11,.72)' : 'rgba(148,163,184,.35)';
      ctx.lineWidth = major ? 2.2 : 1;
      ctx.beginPath(); ctx.moveTo(c + Math.cos(a) * (major ? 216 : 226), c + Math.sin(a) * (major ? 216 : 226));
      ctx.lineTo(c + Math.cos(a) * 238, c + Math.sin(a) * 238); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(245,158,11,.28)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(41, 256); ctx.lineTo(471, 256); ctx.moveTo(256, 41); ctx.lineTo(256, 471); ctx.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(8, anisotropy);
  return texture;
}

function makeShadowTexture() {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(128,128,12,128,128,128);
    grad.addColorStop(0,'rgba(0,0,0,.78)'); grad.addColorStop(.55,'rgba(0,0,0,.32)'); grad.addColorStop(1,'rgba(0,0,0,0)');
    ctx.fillStyle=grad; ctx.fillRect(0,0,256,256);
  }
  return new THREE.CanvasTexture(canvas);
}

export function mountMarketPrism() {
  disposeCurrent?.(); disposeCurrent = null;
  const mount = document.getElementById('market-prism');
  if (!mount) return;
  const software = isSoftwareRenderer();
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || false;
  let renderer, controls, observer, frame = 0, disposed = false;
  const geometries = [], materials = [], textures = [];
  try {
    renderer = new THREE.WebGLRenderer({ antialias: !software, alpha: true, powerPreference: 'high-performance' });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(software ? 1 : Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.shadowMap.enabled = !software;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.setAttribute('aria-label', 'Interactive 3D market depth design');
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#070b14');
    scene.fog = new THREE.FogExp2('#070b14', .042);
    const pmrem = new THREE.PMREMGenerator(renderer);
    const env = pmrem.fromScene(new RoomEnvironment(), .04).texture;
    scene.environment = env;

    const camera = new THREE.PerspectiveCamera(36, 1, .1, 100);
    camera.position.set(6.8, 4.9, 7.6);
    controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, .85, 0); controls.enablePan = false;
    controls.minDistance = 5.2; controls.maxDistance = 13.5;
    controls.maxPolarAngle = Math.PI * .46; controls.minPolarAngle = Math.PI * .15;
    controls.enableDamping = !software; controls.dampingFactor = .06;
    controls.autoRotate = !software && !reduced; controls.autoRotateSpeed = .55;

    scene.add(new THREE.HemisphereLight('#94a3b8','#090d18',.85));
    const key = new THREE.DirectionalLight('#fff1d6',2.1);
    key.position.set(7,11,6); key.castShadow = !software; key.shadow.mapSize.set(1024,1024);
    key.shadow.camera.left=-5.5;key.shadow.camera.right=5.5;key.shadow.camera.top=5.5;key.shadow.camera.bottom=-5.5;
    key.shadow.bias=-.0005;key.shadow.normalBias=.02;scene.add(key);
    const rim = new THREE.DirectionalLight('#38bdf8',1.25);rim.position.set(-7,6,-6);scene.add(rim);

    const sculpture = new THREE.Group(); scene.add(sculpture);
    const shadow = makeShadowTexture();textures.push(shadow);
    const shadowGeo = new THREE.PlaneGeometry(8.5,8.5); geometries.push(shadowGeo);
    const shadowMat = new THREE.MeshBasicMaterial({map:shadow,transparent:true,depthWrite:false,opacity:.55});materials.push(shadowMat);
    const shadowPlane = new THREE.Mesh(shadowGeo,shadowMat);shadowPlane.rotation.x=-Math.PI/2;shadowPlane.position.y=.005;sculpture.add(shadowPlane);

    const shape = new THREE.Shape(), radius=3.05;
    for(let i=0;i<8;i++){const a=i/8*Math.PI*2+Math.PI/8,x=Math.cos(a)*radius,y=Math.sin(a)*radius;i===0?shape.moveTo(x,y):shape.lineTo(x,y);} shape.closePath();
    const plinthGeo=new THREE.ExtrudeGeometry(shape,{depth:.34,bevelEnabled:true,bevelThickness:.06,bevelSize:.06,bevelSegments:3});plinthGeo.rotateX(-Math.PI/2);geometries.push(plinthGeo);
    const plinthMat=new THREE.MeshStandardMaterial({color:'#0f172a',roughness:.44,metalness:.32});materials.push(plinthMat);
    const plinth=new THREE.Mesh(plinthGeo,plinthMat);plinth.position.y=.06;plinth.receiveShadow=true;plinth.castShadow=true;sculpture.add(plinth);

    const dialTexture=makeDialTexture(renderer.capabilities.getMaxAnisotropy());textures.push(dialTexture);
    const dialGeo=new THREE.CylinderGeometry(2.55,2.55,.03,64);geometries.push(dialGeo);
    const dialMat=new THREE.MeshStandardMaterial({map:dialTexture,roughness:.28,metalness:.52,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});materials.push(dialMat);
    const dial=new THREE.Mesh(dialGeo,dialMat);dial.position.y=.47;dial.receiveShadow=true;sculpture.add(dial);

    const goldGeo=new THREE.TorusGeometry(2.62,.055,20,80);goldGeo.rotateX(Math.PI/2);geometries.push(goldGeo);
    const gold=new THREE.MeshPhysicalMaterial({color:'#f59e0b',roughness:.18,metalness:.94,clearcoat:.4});materials.push(gold);
    const bezel=new THREE.Mesh(goldGeo,gold);bezel.position.y=.48;sculpture.add(bezel);

    const ceMat=new THREE.MeshStandardMaterial({color:'#e11d48',roughness:.26,metalness:.68,emissive:'#4c0519',emissiveIntensity:.32});
    const peMat=new THREE.MeshStandardMaterial({color:'#10b981',roughness:.26,metalness:.68,emissive:'#064e3b',emissiveIntensity:.32});
    const capMat=new THREE.MeshStandardMaterial({color:'#cbd5e1',roughness:.16,metalness:.88});materials.push(ceMat,peMat,capMat);
    const offsets=[-4,-3,-2,-1,0,1,2,3,4], ceH=[.42,.68,.95,1.32,1.75,2.28,2.65,1.88,1.05], peH=[1.18,1.92,2.55,2.15,1.78,1.24,.84,.56,.36];
    const columns=[], colGeo=new THREE.BoxGeometry(.32,1,.46),capGeo=new THREE.BoxGeometry(.34,.05,.48);geometries.push(colGeo,capGeo);
    offsets.forEach((offset,i)=>{const x=offset*.48;[[ceH[i],-.44,ceMat,i*.55],[peH[i],.44,peMat,i*.55+1.4]].forEach(([h,z,mat,phase])=>{const mesh=new THREE.Mesh(colGeo,mat);mesh.scale.set(1,h,1);mesh.position.set(x,.49+h/2,z);mesh.castShadow=true;mesh.receiveShadow=true;sculpture.add(mesh);const cap=new THREE.Mesh(capGeo,capMat);cap.position.set(x,.49+h+.025,z);sculpture.add(cap);columns.push({mesh,cap,h,phase});});});

    const glassGeo=new THREE.BoxGeometry(.05,2.75,2.25);geometries.push(glassGeo);
    const glassMat=new THREE.MeshPhysicalMaterial({color:'#fde68a',roughness:.08,metalness:.1,transmission:software?0:.72,transparent:true,opacity:software?.28:.75,depthWrite:false,ior:1.5});materials.push(glassMat);
    const glass=new THREE.Mesh(glassGeo,glassMat);glass.position.set(0,1.88,0);glass.renderOrder=3;sculpture.add(glass);
    const points=[];for(let i=0;i<=16;i++){const t=i/16,x=(t-.5)*4.2,y=1.95+Math.pow((t-.5)*2,2)*.92+(t<.5?.18*(.5-t):0),z=Math.sin((t-.5)*Math.PI)*.28;points.push(new THREE.Vector3(x,y,z));}
    const smileGeo=new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),48,.036,12,false);geometries.push(smileGeo);sculpture.add(new THREE.Mesh(smileGeo,gold));
    const orbitGeo=new THREE.TorusGeometry(3.25,.018,12,96);geometries.push(orbitGeo);
    const orbitMat=new THREE.MeshStandardMaterial({color:'#38bdf8',roughness:.22,metalness:.85,emissive:'#0284c7',emissiveIntensity:.35});materials.push(orbitMat);
    const orbit=new THREE.Mesh(orbitGeo,orbitMat);orbit.position.y=1.55;orbit.rotation.x=Math.PI*.42;orbit.rotation.y=.22;sculpture.add(orbit);

    const resize=()=>{if(disposed)return;const w=mount.clientWidth||640,h=mount.clientHeight||460;camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h);renderer.render(scene,camera);};
    observer=new ResizeObserver(resize);observer.observe(mount);resize();controls.update();
    let start=0;
    const tick=now=>{if(disposed)return;const t=now/1000; if(!reduced){orbit.rotation.z=t*.14;columns.forEach(c=>{const h=c.h+Math.sin(t*1.15+c.phase)*.08;c.mesh.scale.y=h;c.mesh.position.y=.49+h/2;c.cap.position.y=.49+h+.025;});}controls.update();renderer.render(scene,camera);if(!software&&!reduced)frame=requestAnimationFrame(tick);};
    if(!software&&!reduced)frame=requestAnimationFrame(tick);
    renderer.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();mount.classList.add('webgl-lost');});
    disposeCurrent=()=>{disposed=true;cancelAnimationFrame(frame);observer?.disconnect();controls?.dispose();geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());textures.forEach(t=>t.dispose());env.dispose();pmrem.dispose();renderer.dispose();renderer.domElement.remove();};
  } catch (error) {
    console.warn('3D market illustration unavailable; showing the built-in fallback.',error);
    disposeCurrent=()=>{disposed=true;observer?.disconnect();controls?.dispose();geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());textures.forEach(t=>t.dispose());renderer?.dispose();renderer?.domElement?.remove();};
  }
}
export function disposeMarketPrism(){disposeCurrent?.();disposeCurrent=null;}
