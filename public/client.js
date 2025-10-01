// Minimal frontend wiring for Rayzel AI
let token = null;
async function api(path, opts={}) {
  const headers = opts.headers || {};
  headers['Content-Type'] = opts.body instanceof FormData ? undefined : 'application/json';
  if (token) headers['Authorization'] = 'Bearer ' + token;
  const res = await fetch(path, { ...opts, headers });
  return res.json().catch(()=>({ error: 'invalid json response' }));
}

document.addEventListener('click', (e) => {
  if (e.target.matches('.menuBtn')) {
    document.querySelectorAll('.menuBtn').forEach(b=>b.classList.remove('active'));
    e.target.classList.add('active');
    const view = e.target.dataset.view;
    document.querySelectorAll('.view').forEach(v=>v.classList.add('hidden'));
    document.getElementById('view-' + view).classList.remove('hidden');
  }
});

document.getElementById('sendBtn').addEventListener('click', async ()=>{
  const text = document.getElementById('chatInput').value.trim();
  if (!text) return alert('Type a message');
  appendChat('You', text);
  document.getElementById('chatInput').value = '';
  const res = await api('/api/chat', { method: 'POST', body: JSON.stringify({ message: text }) });
  if (res.error) appendChat('Error', res.error);
  else appendChat('Rayzel', res.reply);
});

document.getElementById('uploadBtn').addEventListener('click', async ()=>{
  const fi = document.getElementById('fileInput');
  if (!fi.files.length) return alert('Choose a file');
  const fd = new FormData();
  fd.append('file', fi.files[0]);
  const res = await fetch('/api/upload', { method: 'POST', body: fd, headers: token ? { 'Authorization': 'Bearer ' + token } : {} });
  const data = await res.json();
  document.getElementById('uploadResult').textContent = JSON.stringify(data, null, 2);
});

document.getElementById('rememberBtn').addEventListener('click', async ()=>{
  const txt = document.getElementById('memoryText').value.trim();
  if (!txt) return alert('Type something to remember');
  const res = await api('/api/remember', { method: 'POST', body: JSON.stringify({ text: txt }) });
  if (res.error) alert(res.error);
  else alert('Saved to memory: ' + res.id);
});

document.getElementById('queryMemBtn').addEventListener('click', async ()=>{
  const q = document.getElementById('memoryText').value.trim();
  if (!q) return alert('Type a query');
  const res = await api('/api/query-memory', { method: 'POST', body: JSON.stringify({ q }) });
  document.getElementById('memoryResults').textContent = JSON.stringify(res, null, 2);
});

async function publicInfo(){
  const info = await api('/api/info');
  document.getElementById('serverInfo').textContent = JSON.stringify(info, null, 2);
}
function appendChat(who, text){
  const c = document.createElement('div');
  c.innerHTML = '<strong>' + who + ':</strong> <div>' + (text || '') + '</div>';
  document.getElementById('chatStream').appendChild(c);
  document.getElementById('chatStream').scrollTop = document.getElementById('chatStream').scrollHeight;
}
publicInfo();
