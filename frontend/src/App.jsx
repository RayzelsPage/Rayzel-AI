
function fakeAIResponse(input){
  // Simple pattern/randomized replies
  const responses = [
    "Fascinating… tell me more.",
    "I see, let's explore that further.",
    "Hmm… intriguing question.",
    "Absolutely! Here's what I think…",
    "Interesting, can you clarify a bit?",
    "Let's dive deeper into this topic."
  ];
  const index = Math.floor(Math.random()*responses.length);
  return responses[index];
}


function initThreeEnhanced() {
  const canvas = document.getElementById('splashParticles');
  if (!canvas) return;
  const renderer = new THREE.WebGLRenderer({canvas, antialias:true, alpha:true});
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(window.devicePixelRatio||1);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(75, window.innerWidth/window.innerHeight, 0.1, 2000);
  camera.position.z = 200;

  const count = 1200;
  const geometry = new THREE.BufferGeometry();
  const positions = new Float32Array(count*3);
  for(let i=0;i<count;i++){
    positions[i*3] = (Math.random()-0.5)*800;
    positions[i*3+1] = (Math.random()-0.5)*600;
    positions[i*3+2] = (Math.random()-0.5)*800;
  }
  geometry.setAttribute('position', new THREE.BufferAttribute(positions,3));
  const material = new THREE.PointsMaterial({size:2.5,color:0x99ccff,transparent:true,opacity:0.9});
  const points = new THREE.Points(geometry, material);
  scene.add(points);

  // bloom + composer
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloomPass = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight),1.5,0.4,0.85);
  composer.addPass(bloomPass);

  // pointer interaction
  const mouse = new THREE.Vector2(0,0);
  window.addEventListener('mousemove', e=>{
    mouse.x = (e.clientX/window.innerWidth)*2-1;
    mouse.y = -(e.clientY/window.innerHeight)*2+1;
  });

  let t=0;
  function animate(){
    t+=0.005;
    const pos = geometry.attributes.position.array;
    for(let i=0;i<count;i++){
      pos[3*i] += 0.3*Math.sin(t+i+mouse.x*2);
      pos[3*i+1] += 0.2*Math.cos(t+i*0.7+mouse.y*2);
    }
    geometry.attributes.position.needsUpdate=true;
    points.rotation.y += 0.001;
    composer.render();
    requestAnimationFrame(animate);
  }
  animate();
  window.addEventListener('resize', ()=>{
    const w=window.innerWidth,h=window.innerHeight;
    renderer.setSize(w,h);
    camera.aspect = w/h; camera.updateProjectionMatrix();
  });
}

import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass';

const ambientAudio = new Audio('/static/ambient_loop_long.wav');
ambientAudio.loop = true;
ambientAudio.volume = 0;
function fadeInAudio(duration = 3000){
  let start = Date.now();
  function tick(){
    let elapsed = Date.now() - start;
    ambientAudio.volume = Math.min(1, elapsed/duration);
    if(elapsed<duration) requestAnimationFrame(tick);
  }
  ambientAudio.play().then(()=>tick()).catch(e=>console.warn('Audio play failed', e));
}

function initThree() {
  const canvas = document.getElementById('splashParticles');
  if (!canvas) return;
  const width = window.innerWidth, height = window.innerHeight;
  const renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true });
  renderer.setSize(width, height);
  renderer.setPixelRatio(window.devicePixelRatio || 1);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(75, width/height, 0.1, 2000);
  camera.position.z = 200;
  // particles
  const count = 1200;
  const geometry = new THREE.BufferGeometry();
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    positions[i*3] = (Math.random() - 0.5) * 800;
    positions[i*3+1] = (Math.random() - 0.5) * 600;
    positions[i*3+2] = (Math.random() - 0.5) * 800;
  }
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const material = new THREE.PointsMaterial({ size: 2.4, vertexColors: false, color: 0x99ccff, transparent: true, opacity: 0.9 });
  const points = new THREE.Points(geometry, material);
  scene.add(points);
  // animate
  let t = 0;
  function animate(){
    t += 0.005;
    const pos = geometry.attributes.position.array;
    for (let i=0;i<count;i++){
      pos[3*i] += 0.2 * Math.sin(t + i);
      pos[3*i+1] += 0.15 * Math.cos(t + i*0.7);
    }
    geometry.attributes.position.needsUpdate = true;
    points.rotation.y += 0.0008;
    renderer.render(scene, camera);
    requestAnimationFrame(animate);
  }
  animate();
  window.addEventListener('resize', ()=> {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w,h);
    camera.aspect = w/h; camera.updateProjectionMatrix();
  });
}


import * as THREE from 'three'
import React from 'react'
import io from 'socket.io-client'
import axios from 'axios'
import './styles.css'


export default function App(){
  const [token, setToken] = React.useState(localStorage.getItem('r_token') || null)
  const [msg, setMsg] = React.useState('')
  const [chat, setChat] = React.useState([])
  const [streaming, setStreaming] = React.useState(false)
  const [showSplash, setShowSplash] = React.useState(true)
  const socketRef = React.useRef(null)

  React.useEffect(()=> {
    if (token) {
      socketRef.current = io('/', { auth: { token } })
      socketRef.current.on('connect_error', (err)=> console.error('socket err', err))
      socketRef.current.on('stream.token', ({ token }) => {
        setChat(c => {
          const copy = [...c]
          const last = copy[copy.length-1] || {role:'assistant', text:''}
          if (last.role !== 'assistant') copy.push({role:'assistant', text: token})
          else last.text += token
          return copy
        })
      })
      socketRef.current.on('stream.end', ()=> setStreaming(false))
      socketRef.current.on('stream.error', (e)=> console.error(e))
    React.useEffect(()=> {
  const canvas = document.getElementById('splashParticles');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  function resize(){ canvas.width = window.innerWidth; canvas.height = window.innerHeight; }
  resize(); window.addEventListener('resize', resize);
  const particles = [];
  const colors = ['#7c3aed','#06b6d4','#a78bfa','#60a5fa','#34d399'];
  for (let i=0;i<160;i++){
    particles.push({ x: Math.random()*canvas.width, y: Math.random()*canvas.height, vx:(Math.random()-0.5)*0.9, vy:(Math.random()-0.5)*0.9, r:0.6+Math.random()*2.6, col: colors[Math.floor(Math.random()*colors.length)]});
  }
  let raf;
  function draw(){
    ctx.clearRect(0,0,canvas.width,canvas.height);
    for (let p of particles){
      p.x += p.vx; p.y += p.vy;
      if (p.x<0||p.x>canvas.width) p.vx*=-1;
      if (p.y<0||p.y>canvas.height) p.vy*=-1;
      const g = ctx.createRadialGradient(p.x,p.y,0,p.x,p.y,p.r*6);
      g.addColorStop(0,p.col); g.addColorStop(1,'rgba(10,10,12,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x,p.y,p.r*4,0,Math.PI*2); ctx.fill();
    }
    for (let i=0;i<particles.length;i++){
      for (let j=i+1;j<particles.length;j++){
        const a=particles[i], b=particles[j];
        const dx=a.x-b.x, dy=a.y-b.y, d=Math.sqrt(dx*dx+dy*dy);
        if (d<120){ ctx.beginPath(); ctx.strokeStyle='rgba(130,150,255,'+(0.12 - d/120*0.08)+')'; ctx.lineWidth=0.8; ctx.moveTo(a.x,a.y); ctx.lineTo(b.x,b.y); ctx.stroke(); }
      }
    }
    raf = requestAnimationFrame(draw);
  }
  draw();
  return ()=>{ cancelAnimationFrame(raf); window.removeEventListener('resize', resize); };
}, []);

return ()=> socketRef.current.disconnect()
    }
  }, [token])

  async function send(){
    if (!msg) return
    setChat(c => [...c, {role:'user', text: msg}])
    try {
      const res = await axios.post('/api/chat', { message: msg }, { headers: token ? { Authorization: 'Bearer ' + token } : {} })
      setChat(c => [...c, {role:'assistant', text: res.data.reply || '(no reply)'}])
    } catch(e){
      setChat(c => [...c, {role:'assistant', text: 'Error: ' + (e.response?.data?.error || e.message)}])
    }
    setMsg('')
  }

  async function stream(){
    if (!msg) return
    if (!token) return alert('Sign in to use streaming')
    setChat(c => [...c, {role:'user', text: msg}])
    setStreaming(true)
    socketRef.current.emit('stream_chat', { message: msg })
    setMsg('')
  }

  async function signInDemo(){
    const email = prompt('Enter email to create/login (use your email)')
    if (!email) return
    try {
      const pw = 'password123'
      await axios.post('/api/auth/register', { email, password: pw, name: 'Demo' })
    } catch(e){ }
    const res = await axios.post('/api/auth/login', { email, password: 'password123' })
    localStorage.setItem('r_token', res.data.token)
    setToken(res.data.token)
    alert('Signed in as ' + res.data.user.email)
  }

  // Splash click handler
  function enterSite(){
    try{ const utter = new SpeechSynthesisUtterance('Welcome to the new era of alternate intelligence'); utter.rate=0.95; utter.pitch=0.9; window.speechSynthesis.cancel(); window.speechSynthesis.speak(utter);}catch(e){console.warn('speech failed',e);}
    // perform a small animation sequence then hide splash
    setShowSplash(false)
    // optionally focus input or navigate to login view
    setTimeout(()=> {
      document.getElementById('chatInput')?.focus()
    }, 400)
  }

React.useEffect(()=> {
  const canvas = document.getElementById('splashParticles');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  function resize(){ canvas.width = window.innerWidth; canvas.height = window.innerHeight; }
  resize(); window.addEventListener('resize', resize);
  const particles = [];
  const colors = ['#7c3aed','#06b6d4','#a78bfa','#60a5fa','#34d399'];
  for (let i=0;i<160;i++){
    particles.push({ x: Math.random()*canvas.width, y: Math.random()*canvas.height, vx:(Math.random()-0.5)*0.9, vy:(Math.random()-0.5)*0.9, r:0.6+Math.random()*2.6, col: colors[Math.floor(Math.random()*colors.length)]});
  }
  let raf;
  function draw(){
    ctx.clearRect(0,0,canvas.width,canvas.height);
    for (let p of particles){
      p.x += p.vx; p.y += p.vy;
      if (p.x<0||p.x>canvas.width) p.vx*=-1;
      if (p.y<0||p.y>canvas.height) p.vy*=-1;
      const g = ctx.createRadialGradient(p.x,p.y,0,p.x,p.y,p.r*6);
      g.addColorStop(0,p.col); g.addColorStop(1,'rgba(10,10,12,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x,p.y,p.r*4,0,Math.PI*2); ctx.fill();
    }
    for (let i=0;i<particles.length;i++){
      for (let j=i+1;j<particles.length;j++){
        const a=particles[i], b=particles[j];
        const dx=a.x-b.x, dy=a.y-b.y, d=Math.sqrt(dx*dx+dy*dy);
        if (d<120){ ctx.beginPath(); ctx.strokeStyle='rgba(130,150,255,'+(0.12 - d/120*0.08)+')'; ctx.lineWidth=0.8; ctx.moveTo(a.x,a.y); ctx.lineTo(b.x,b.y); ctx.stroke(); }
      }
    }
    raf = requestAnimationFrame(draw);
  }
  draw();
  return ()=>{ cancelAnimationFrame(raf); window.removeEventListener('resize', resize); };
}, []);

return (
    <div className="container">
      {/* Splash overlay */}
      {showSplash && (
        <div className="splashOverlay" onClick={enterSite}>
          <div className="splashInner"><canvas id="splashParticles" className="splashCanvas"></canvas>
            <h1 className="splashTitle">Welcome.. to the new era of alternate intelligence..</h1>
            <button className="splashBtn">Ready to Transcend?</button>
          </div>
        </div>
      )}

      <header className="hero">
        <h1>Rayzel AI</h1>
        <div>
          {token ? <button onClick={() => { localStorage.removeItem('r_token'); setToken(null); }}>Sign out</button> :
            <button onClick={signInDemo}>Quick Sign In</button>}
        </div>
      </header>

      <main className="main">
        <div className="chat">
          <div className="chatWindow" id="chatWindow">
            {chat.map((c,i)=> <div key={i} className={'line ' + c.role}><strong>{c.role}:</strong><div>{c.text}</div></div>)}
          </div>
          <textarea id="chatInput" value={msg} onChange={e=>setMsg(e.target.value)} placeholder="Ask Rayzel..." />
          <div className="row">
            <button onClick={send}>Send</button>
            <button onClick={stream} disabled={!token || streaming}>Stream</button>
          </div>
        </div>

        <aside className="side">
          <h3>Memory</h3>
          <MemoryPanel token={token} />
        </aside>
      </main>
    </div>
  )
}


function MemoryPanel({token}){
  const [txt, setTxt] = React.useState('')
  const [res, setRes] = React.useState(null)
  async function remember(){
    if (!token) return alert('Sign in to store memory')
    const r = await axios.post('/api/remember', { text: txt }, { headers: { Authorization: 'Bearer ' + token } })
    if (r.data && r.data.id) alert('Saved: ' + r.data.id)
    setTxt('')
  }
  async function query(){
    if (!token) return alert('Sign in to query')
    const r = await axios.post('/api/query-memory', { q: txt }, { headers: { Authorization: 'Bearer ' + token } })
    setRes(r.data)
  }
React.useEffect(()=> {
  const canvas = document.getElementById('splashParticles');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  function resize(){ canvas.width = window.innerWidth; canvas.height = window.innerHeight; }
  resize(); window.addEventListener('resize', resize);
  const particles = [];
  const colors = ['#7c3aed','#06b6d4','#a78bfa','#60a5fa','#34d399'];
  for (let i=0;i<160;i++){
    particles.push({ x: Math.random()*canvas.width, y: Math.random()*canvas.height, vx:(Math.random()-0.5)*0.9, vy:(Math.random()-0.5)*0.9, r:0.6+Math.random()*2.6, col: colors[Math.floor(Math.random()*colors.length)]});
  }
  let raf;
  function draw(){
    ctx.clearRect(0,0,canvas.width,canvas.height);
    for (let p of particles){
      p.x += p.vx; p.y += p.vy;
      if (p.x<0||p.x>canvas.width) p.vx*=-1;
      if (p.y<0||p.y>canvas.height) p.vy*=-1;
      const g = ctx.createRadialGradient(p.x,p.y,0,p.x,p.y,p.r*6);
      g.addColorStop(0,p.col); g.addColorStop(1,'rgba(10,10,12,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x,p.y,p.r*4,0,Math.PI*2); ctx.fill();
    }
    for (let i=0;i<particles.length;i++){
      for (let j=i+1;j<particles.length;j++){
        const a=particles[i], b=particles[j];
        const dx=a.x-b.x, dy=a.y-b.y, d=Math.sqrt(dx*dx+dy*dy);
        if (d<120){ ctx.beginPath(); ctx.strokeStyle='rgba(130,150,255,'+(0.12 - d/120*0.08)+')'; ctx.lineWidth=0.8; ctx.moveTo(a.x,a.y); ctx.lineTo(b.x,b.y); ctx.stroke(); }
      }
    }
    raf = requestAnimationFrame(draw);
  }
  draw();
  return ()=>{ cancelAnimationFrame(raf); window.removeEventListener('resize', resize); };
}, []);

return (
    <div>
      <textarea value={txt} onChange={e=>setTxt(e.target.value)} placeholder="Remember or query..." />
      <div className="row">
        <button onClick={remember}>Remember</button>
        <button className="muted" onClick={query}>Query</button>
      </div>
      <pre style={{whiteSpace:'pre-wrap'}}>{JSON.stringify(res, null, 2)}</pre>
    </div>
  )
}
