import fs from "node:fs";
import path from "node:path";
const dir = path.join(process.cwd(), ".tmp", "fb-fixture");
const html = String.raw`<!doctype html><html><head><meta charset="utf-8"><title>FB Fixture Hidden Editor</title>
<style>body{font-family:Arial,sans-serif}.trigger{padding:12px;border:1px solid #ddd;border-radius:20px;cursor:pointer;width:400px}.dialog{display:none;position:fixed;top:10%;left:50%;transform:translateX(-50%);width:500px;background:#fff;border:1px solid #ccc;padding:12px}.dialog.show{display:block}.editor{min-height:120px;border:1px solid #ccd0d5;padding:12px;outline:none}.hidden-editor{display:none}.toolbar{margin-top:10px;display:flex;gap:8px}.btn{padding:8px 12px;border:1px solid #ccd0d5;background:#e4e6eb;border-radius:6px;cursor:pointer}.post{margin-left:auto;background:#1b74e4;color:#fff}.preview img{max-width:120px;max-height:120px;margin-top:8px}</style></head>
<body>
<div class="hidden-editor" role="textbox" contenteditable="true" aria-label="Hidden"></div>
<div class="card"><div id="composer-trigger" role="button" aria-label="What's on your mind, Sarah?" class="trigger"><span>What's on your mind, Sarah?</span></div></div>
<div id="dialog" class="dialog" role="dialog" aria-label="Create post">
  <h3>Create post</h3>
  <div id="editor" class="editor" role="textbox" contenteditable="true" aria-label="What's on your mind, Sarah?" data-lexical-editor="true" spellcheck="true"><p><br></p></div>
  <div class="toolbar"><div id="photo-btn" role="button" aria-label="Photo/video" class="btn">Photo/video</div><input id="file-input" style="display:none" type="file" multiple accept="image/*,video/*" /><div id="post-btn" role="button" aria-label="Post" class="btn post">Post</div></div>
  <div id="preview" class="preview"></div><div id="status"></div>
</div>
<script>
  var dialog=document.getElementById('dialog'); var editor=document.getElementById('editor'); var fileInput=document.getElementById('file-input'); var preview=document.getElementById('preview'); var status=document.getElementById('status');
  window.__fixture={posted:null, files:[], opened:false, textSeen:'', hiddenText:''};
  document.getElementById('composer-trigger').addEventListener('click', function(){ dialog.style.display='block'; dialog.className='dialog show'; window.__fixture.opened=true; status.textContent='dialog opened'; });
  document.getElementById('photo-btn').addEventListener('click', function(){ fileInput.click(); });
  editor.addEventListener('input', function(){ window.__fixture.textSeen=(editor.innerText||'').trim(); });
  document.querySelector('.hidden-editor').addEventListener('input', function(e){ window.__fixture.hiddenText=(e.target.innerText||'').trim(); });
  fileInput.addEventListener('change', function(){ var files = Array.prototype.slice.call(fileInput.files||[]); window.__fixture.files = files.map(function(f){ return {name:f.name,type:f.type,size:f.size}; }); preview.innerHTML=''; files.forEach(function(f){ if(f.type.indexOf('image/')===0){ var img=document.createElement('img'); img.src=URL.createObjectURL(f); img.alt='preview'; img.setAttribute('aria-label','Remove photo'); preview.appendChild(img);} }); status.textContent='files selected: '+window.__fixture.files.length; });
  document.getElementById('post-btn').addEventListener('click', function(){ var text=(editor.innerText||'').trim(); window.__fixture.posted={text:text, files:window.__fixture.files}; status.textContent='POSTED\n'+text; });
</script></body></html>`;
fs.writeFileSync(path.join(dir, 'hidden-editor.html'), html, 'utf8'); console.log('ok');
