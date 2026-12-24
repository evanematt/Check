export const LOGIN = `<!DOCTYPE html>
<html lang="uk"><head><meta charset="utf-8"><title>Майстерня шарфів</title>
<meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><meta name="theme-color" content="#38383a">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Onest:wght@400;500;600&display=swap">
<style>
:root{color-scheme:dark}*{box-sizing:border-box}
body{margin:0;min-height:100dvh;display:grid;place-items:center;padding:24px;font:16px/1.4 Onest,system-ui,sans-serif;color:#f3f1ed;background:radial-gradient(circle at 50% 38%,#67676a,#38383a 62%,#29292b) fixed}
form{width:100%;max-width:340px;display:grid;gap:12px}
h1{font-size:28px;font-weight:600;line-height:1.15;margin:0 0 8px}
label{font-weight:500}
input,button{font:inherit;height:52px;border:0;border-radius:12px;width:100%}
input{background:#1a1a1b;color:inherit;padding:0 16px;font-size:20px;letter-spacing:.08em;text-transform:uppercase}
button{background:#f3f1ed;color:#1a1a1b;font-weight:600;cursor:pointer}button:hover{background:#fff}button:disabled{opacity:.6;cursor:default}
:focus-visible{outline:2px solid #f3f1ed;outline-offset:2px}
p{margin:0;min-height:1.4em}
</style></head><body>
<form><h1>Майстерня шарфів</h1><label for="c">Код доступу</label>
<input id="c" name="code" autocomplete="current-password" autocapitalize="characters" spellcheck="false" maxlength="40" required autofocus aria-describedby="m">
<button>Увійти</button><p id="m" role="alert"></p></form>
<script>
const f=document.forms[0],m=document.getElementById('m'),b=f.querySelector('button');
f.onsubmit=async e=>{e.preventDefault();b.disabled=true;m.textContent='';
try{const r=await fetch('/api/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({code:f.code.value})});
if(r.ok)return location.reload();m.textContent=r.status===401?'Код не підходить. Перевір і спробуй ще раз.':'Вхід зараз не працює. Спробуй трохи пізніше.'}
catch{m.textContent='Немає зв’язку. Перевір інтернет.'}b.disabled=false;f.code.select()};
</script></body></html>`;
