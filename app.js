const dialog=document.querySelector('#botDialog');
const form=document.querySelector('#botForm');
const list=document.querySelector('#botList');
let bots=[];
function render(){
  document.querySelector('#projectCount').textContent=bots.length;
  document.querySelector('#onlineCount').textContent='0';
  if(!bots.length){list.innerHTML='<div class="empty"><div class="empty-icon">⌘</div><b>Aucun bot pour le moment</b><p>Crée ton premier projet pour commencer à organiser ton code Discord.</p></div>';return;}
  list.innerHTML=bots.map(bot=>`<article class="bot-card"><div class="bot-symbol">⌘</div><div class="bot-info"><b>${escapeHtml(bot.name)}</b><small>${escapeHtml(bot.language)} · Projet local</small></div><span class="bot-state">Non déployé</span></article>`).join('');
}
function escapeHtml(value){return value.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
document.querySelector('#newBotBtn').addEventListener('click',()=>{form.reset();dialog.showModal();});
form.addEventListener('submit',e=>{e.preventDefault();const name=document.querySelector('#botName').value.trim();const language=document.querySelector('#botLanguage').value;if(!name)return;bots.push({name,language});dialog.close();render();});
render();
if('serviceWorker' in navigator){window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));}
