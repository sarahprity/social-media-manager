import fs from "node:fs";
import path from "node:path";
const dir = path.join(process.cwd(), ".tmp", "fb-fixture");
const html = String.raw`<!doctype html><html><head><meta charset="utf-8"><title>FB Fixture</title>
<style>body{font-family:Arial,sans-serif;background:#f0f2f5;margin:0;padding:20px}.card{background:#fff;border-radius:8px;padding:12px;max-width:680px;margin:0 auto}.trigger{padding:12px;border:1px solid #ddd;border-radius:20px;color:#65676b;cursor:pointer}.dialog{display:none;position:fixed;top:10%;left:50%;transform:translateX(-50%);width:500px;background:#fff;border-radius:8px;box-shadow:0 12px 28px rgba(0,0,0,.2);padding:12px;z-index:10}.dialog.show{display:block}.editor-wrap{position:relative}.placeholder{position:absolute;left:14px;top:14px;color:#65676b;pointer-events:none}.editor{min-height:120px;border:1px solid #ccd0d5;border-radius:8px;padding:12px;outline:none;white-space:pre-wrap}.toolbar{margin-top:10px;display:flex;gap:8px;align-items:center}.btn{padding:8px 12px;border:1px solid #ccd0d5;background:#e4e6eb;border-radius:6px;cursor:pointer}.post{margin-left:auto;background:#1b74e4;color:#fff}.preview img,.preview video{max-width:120px;max-height:120px;margin-top:8px;margin-right:8px}#status{margin-top:10px;font-size:12px;white-space:pre-wrap}.hidden-file{display:none}</style></head>
<body>
<div class="card"><div id="composer-trigger" role="button" aria-label="What's on your mind, Sarah?" class="trigger"><span>What's on your mind, Sarah?</span></div></div>
<div id="dialog" class="dialog" role="dialog" aria-label="Create post">
  <h3>Create post</h3>
  <div class="editor-wrap"><div id="placeholder" class="placeholder">What's on your mind, Sarah?</div>
  <div id="editor" class="editor" role="textbox" contenteditable="true" aria-label="What's on your mind, Sarah?" data-lexical-editor="true" spellcheck="true"><p><br></p></div></div>
  <div class="toolbar"><div id="photo-btn" role="button" aria-label="Photo/video" class="btn">Photo/video</div><input id="file-input" class="hidden-file" type="file" multiple accept="image/*,video/*" /><div id="post-btn" role="button" aria-label="Post" class="btn post">Post</div></div>
  <div id="preview" class="preview"></div><div id="status"></div>
</div>
<script>
  var dialog=document.getElementById('dialog');
  var editor=document.getElementById('editor');
  var placeholder=document.getElementById('placeholder');
  var fileInput=document.getElementById('file-input');
  var preview=document.getElementById('preview');
  var status=document.getElementById('status');
  window.__fixture={posted:null, files:[], opened:false, textSeen:''};
  function syncPlaceholder(){ var t=(editor.innerText||'').replace(/\s/g,'').trim(); placeholder.style.display = t ? 'none' : 'block'; window.__fixture.textSeen=(editor.innerText||'').trim(); }
  document.getElementById('composer-trigger').addEventListener('click', function(){ dialog.style.display='block'; dialog.className='dialog show'; window.__fixture.opened=true; status.textContent='dialog opened'; setTimeout(syncPlaceholder,0); });
  document.getElementById('photo-btn').addEventListener('click', function(){ fileInput.click(); });
  editor.addEventListener('input', syncPlaceholder);
  editor.addEventListener('keyup', syncPlaceholder);
  fileInput.addEventListener('change', function(){
    var files = Array.prototype.slice.call(fileInput.files||[]);
    window.__fixture.files = files.map(function(f){ return {name:f.name,type:f.type,size:f.size}; });
    preview.innerHTML='';
    files.forEach(function(f){
      var url=URL.createObjectURL(f);
      if(f.type.indexOf('image/')===0){ var img=document.createElement('img'); img.src=url; img.alt='preview'; img.setAttribute('aria-label','Remove photo'); preview.appendChild(img); }
      else { var v=document.createElement('video'); v.src=url; v.controls=true; v.setAttribute('data-testid','preview-video'); preview.appendChild(v); var rm=document.createElement('button'); rm.setAttribute('aria-label','Remove video'); rm.textContent='x'; preview.appendChild(rm); }
    });
    status.textContent='files selected: '+window.__fixture.files.length;
  });
  document.getElementById('post-btn').addEventListener('click', function(){
    var text=(editor.innerText||'').trim();
    window.__fixture.posted={text:text, files:window.__fixture.files, url: location.href + '?posted=1&story_fbid=123'};
    status.textContent='POSTED\n'+text;
    history.pushState({},'', location.pathname + '?story_fbid=123');
    var link=document.createElement('a'); link.href='/posts/123'; link.textContent='View post'; link.setAttribute('aria-label','View post'); document.body.appendChild(link);
  });
</script></body></html>`;
fs.writeFileSync(path.join(dir, 'composer.html'), html, 'utf8'); console.log('ok');
