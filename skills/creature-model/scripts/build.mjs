// Usage: node build.mjs <spec.json> [outDir] [heightStuds=1.14]
// Writes <slug>_3d.html (offline viewer) and <slug>.glb (merged per group+colour, scaled, facing -Z),
// then prints the rig data for rig.luau.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, basename, resolve } from "node:path";
import { homedir } from "node:os";
import { pathToFileURL } from "node:url";

const [specPath, outArg, h] = process.argv.slice(2);
if (!specPath) { console.error("usage: node build.mjs <spec.json> [outDir] [heightStuds]"); process.exit(2); }
const spec = JSON.parse(readFileSync(specPath, "utf8"));
for (const j of ["Body", "Head"]) if (!spec.joints?.[j]) { console.error(`spec.joints.${j} missing`); process.exit(2); }
const out = outArg ?? dirname(resolve(specPath));
const slug = basename(out), rig = spec.name.replace(/[^A-Za-z0-9]/g, ""), height = Number(h ?? 1.14), T = spec.tailCm;

// three.js comes from the creature-sheet skill (set CREATURE_SHEET_DIR if it lives elsewhere)
const SHEET = process.env.CREATURE_SHEET_DIR ?? join(homedir(), ".claude", "skills", "creature-sheet");
const LIB = pathToFileURL(join(SHEET, "node_modules", "three") + "/");
const THREE = await import(new URL("build/three.module.js", LIB));
const { GLTFExporter } = await import(new URL("examples/jsm/exporters/GLTFExporter.js", LIB));
const { mergeGeometries } = await import(new URL("examples/jsm/utils/BufferGeometryUtils.js", LIB));
globalThis.FileReader = class { readAsArrayBuffer(b) { b.arrayBuffer().then((r) => { this.result = r; this.onloadend?.(); }); } };

const url = (s) => "data:text/javascript;base64," + Buffer.from(s).toString("base64");
const read = (f) => readFileSync(new URL(f, LIB), "utf8");
const imports = {
  "three-core": url(read("build/three.core.js")),
  three: url(read("build/three.module.js").replaceAll("./three.core.js", "three-core")),
  orbit: url(read("examples/jsm/controls/OrbitControls.js")),
};

writeFileSync(join(out,slug+"_3d.html"),`<!doctype html><html lang="id"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${spec.name} 3D</title>
<style>body{margin:0;overflow:hidden;background:#1E4DB7;color:#fff;font:14px Arial}
#ui{position:fixed;left:12px;top:12px;display:flex;gap:8px;flex-wrap:wrap;align-items:center}
button{padding:6px 12px}canvas{display:block;touch-action:none}</style>
<div id="ui"><button data-p="hero">Diam</button><button data-p="pose_a">Sing</button><button data-p="pose_b">Flap hop</button>
<span>Animasi:</span><button data-a="Bingung">Bingung</button><button data-a="Sujud">Sujud</button><button data-a="Ngerol">Ngerol</button><button data-a="NGRUJI">NGRUJI*</button><button data-a="MBAGONG">MBAGONG*</button><small>* usulan, belum ada di game (juga kepak sayap saat Ngerol)</small><label><input id="loop" type="checkbox"> ulang</label>${T?`<label>Ekor <input id="cm" type="range" min="${T.min}" max="${T.max}" value="${T.ref}"> <output id="out"></output> (pratinjau)</label>`:""}</div>
<script type="importmap">${JSON.stringify({imports})}</script>
<script type="module">
import * as THREE from "three";
import { OrbitControls } from "orbit";
const S=${JSON.stringify(spec)};
const cm=document.getElementById("cm");
const G={box:new THREE.BoxGeometry(1,1,1),sphere:new THREE.SphereGeometry(1,10,7),cylinder:new THREE.CylinderGeometry(1,1,1,8),cone:new THREE.ConeGeometry(1,1,6)};
const renderer=new THREE.WebGLRenderer({antialias:true,alpha:true});document.body.append(renderer.domElement);
const scene=new THREE.Scene(),cam=new THREE.PerspectiveCamera(35,1,.1,100);
const key=new THREE.DirectionalLight(0xffffff,1.6);key.position.set(-3,5,-4);
const fill=new THREE.DirectionalLight(0xffffff,.5);fill.position.set(4,2,2);
scene.add(new THREE.AmbientLight(0xffffff,.7),key,fill,new THREE.GridHelper(12,12,0x96b9eb,0x285cc6));
const bird=new THREE.Group();bird.name="Root";bird.rotation.y=Math.PI;scene.add(bird); // rig faces -Z
let pose="hero";
// joints in the sheet's +Z space; parent order matters
const J={Legs:[0,1.1,0],...S.joints};
const ORDER=["Body","Legs","Head","Tail","Beak","WingL","WingR"];
const PARENT={Head:"Body",Tail:"Body",Beak:"Head",WingL:"Body",WingR:"Body"};
let groups={};
function build(){
  bird.clear();groups={};const k=cm?cm.value/S.tailCm.ref:1,pivot=J.Tail;
  for(const n of ORDER){const at=J[n];if(!at)continue;const par=PARENT[n],o=par?J[par]:[0,0,0];const g=new THREE.Group();g.name=n;g.position.set(at[0]-o[0],at[1]-o[1],at[2]-o[2]);(par?groups[par]:bird).add(g);groups[n]=g;}
  for(const p of S.views[pose].parts){
    const g=p.name.split("_")[0],name=/^(Leg|Toe)/.test(g)?"Legs":g;
    let pos=p.pos,size=p.size;
    if(name==="Tail"){pos=pos.map((v,i)=>i?pivot[i]+(v-pivot[i])*k:v);size=[size[0],size[1],size[2]*k];}
    for(const f of p.mirror?[1,-1]:[1]){
      const col=/^p\\d$/.test(p.color)?S.palette[p.color.slice(1)]:p.color;
      const m=new THREE.Mesh(G[p.shape],new THREE.MeshStandardMaterial({color:col,flatShading:true,roughness:.85}));
      const r=(p.rot??[0,0,0]).map(THREE.MathUtils.degToRad);
      const o=J[name];m.position.set(pos[0]*f-o[0],pos[1]-o[1],pos[2]-o[2]);m.rotation.set(r[0],r[1]*f,r[2]*f);m.scale.set(...size);m.name=p.name;
      groups[name].add(m);
    }
  }
  if(cm)document.getElementById("out").value=cm.value+" cm";
}
const ctl=new OrbitControls(cam,renderer.domElement);ctl.target.set(0,2,.8);cam.position.set(-11,5,-11);ctl.autoRotate=true;
ctl.addEventListener("start",()=>ctl.autoRotate=false);
function size(){renderer.setSize(innerWidth,innerHeight);cam.aspect=innerWidth/innerHeight;cam.zoom=Math.min(1,cam.aspect);cam.updateProjectionMatrix();}
addEventListener("resize",size);size();
ui.onclick=e=>{if(e.target.dataset.a)play(e.target.dataset.a);if(e.target.dataset.p){pose=e.target.dataset.p;build();}};
if(cm)cm.oninput=build;build();
// same states, angles and durations as BirdReactionAnimator.luau (X signs flipped for +Z space)
const DUR={Bingung:.65,Sujud:.85,Ngerol:.45,NGRUJI:4,MBAGONG:3};let state="Idle",until=0; // NGRUJI, MBAGONG and the wing flap are proposalslet state="Idle",until=0;
function play(n){state=n;until=performance.now()/1000+DUR[n];window.last=n;}
const bars=new THREE.Group();bars.visible=false;scene.add(bars);
for(let x=-2.1;x<=2.1;x+=.7){const m=new THREE.Mesh(new THREE.CylinderGeometry(.06,.06,5,8),new THREE.MeshStandardMaterial({color:"#C9A26B"}));m.position.set(x,2.5,-2.05);bars.add(m);}
function animate(now){
  if(state!=="Idle"&&now>until){if(loop.checked)until=now+DUR[state];else state="Idle";}
  let head=0,tail=0,beak=0,body=0,yaw=0,wingL=0,wingR=0,puff=1,shake=0,lunge=0,lift=0,legs=0;
  if(state==="Bingung")yaw=Math.sin(now*18)*.5;
  else if(state==="Sujud"){body=.5;head=.4;tail=.4;}
  else if(state==="Ngerol"){head=-.25+Math.sin(now*30)*.08;beak=.35*Math.abs(Math.sin(now*25));tail=.3;wingL=wingR=.35*Math.abs(Math.sin(now*18));}
  else if(state==="NGRUJI"){ // clings to the cage bars and pecks at them
    lunge=.8;lift=.45;body=-.35;legs=-.8;head=.3+.4*Math.abs(Math.sin(now*11));beak=.12*Math.abs(Math.sin(now*11));}
  else if(state==="MBAGONG"){puff=1.15;head=.35;shake=.03*Math.sin(now*40);}
  else head=Math.sin(now*2)*.05;
  bird.position.set(0,lift,-lunge);groups.Legs.rotation.x=legs;bars.visible=state==="NGRUJI";groups.Body.rotation.set(body,0,shake);groups.Body.scale.setScalar(puff);groups.Head.rotation.set(head,yaw,0,"YXZ");if(groups.Tail)groups.Tail.scale.setScalar(1/puff);if(groups.WingL)groups.WingL.rotation.z=wingL;if(groups.WingR)groups.WingR.rotation.z=-wingR;if(groups.Tail)groups.Tail.rotation.x=tail;if(groups.Beak)groups.Beak.rotation.x=beak;
}
window.play=play;
renderer.setAnimationLoop(()=>{animate(performance.now()/1000);ctl.update();renderer.render(scene,cam);});
window.bird=bird;
</script></html>`);

const G={box:new THREE.BoxGeometry(1,1,1),sphere:new THREE.SphereGeometry(1,10,7),cylinder:new THREE.CylinderGeometry(1,1,1,8),cone:new THREE.ConeGeometry(1,1,6)};
const groups={};
for(const p of spec.views.hero.parts){
  const g=p.name.split("_")[0],name=/^(Leg|Toe)/.test(g)?"Legs":g;
  const col=(/^p\d$/.test(p.color)?spec.palette[p.color.slice(1)]:p.color).slice(1).toUpperCase();
  for(const f of p.mirror?[1,-1]:[1]){
    const r=(p.rot??[0,0,0]).map(THREE.MathUtils.degToRad),pos=p.pos;
    const m=new THREE.Matrix4().compose(new THREE.Vector3(pos[0]*f,pos[1],pos[2]),new THREE.Quaternion().setFromEuler(new THREE.Euler(r[0],r[1]*f,r[2]*f)),new THREE.Vector3(...p.size));
    const geo=G[p.shape].clone().applyMatrix4(m);
    (groups[name+"__"+col]??=[]).push(geo.toNonIndexed());
  }
}
const all=Object.values(groups).flat();
const box=new THREE.Box3();for(const g of all){g.computeBoundingBox();box.union(g.boundingBox);}
const k=height/box.max.y;
const root=new THREE.Group();root.name=rig;let tris=0;
for(const [n,list] of Object.entries(groups)){
  const geo=mergeGeometries(list);geo.rotateY(Math.PI);geo.scale(k,k,k);geo.computeVertexNormals();
  tris+=geo.attributes.position.count/3;
  const mat=new THREE.MeshStandardMaterial({color:"#"+n.split("__")[1],roughness:.85,metalness:0});mat.name=n;
  const mesh=new THREE.Mesh(geo,mat);mesh.name=n;root.add(mesh);
}
const buf=await new GLTFExporter().parseAsync(root,{binary:true});
writeFileSync(join(out,slug+".glb"),Buffer.from(buf));

// Roblox-space joints: sheet faces +Z, rig faces -Z
const joints = Object.fromEntries(Object.entries(spec.joints).map(([n, [x, y, z]]) => [n, [-x * k, y * k, -z * k].map((v) => +v.toFixed(4))]));
console.log(JSON.stringify({ rig, meshes: Object.keys(groups).length, tris, scale: +k.toFixed(4), joints }));
