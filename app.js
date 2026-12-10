const STORAGE_KEYS = {
  bots: 'bot_studio_bots_v1',
  apiKey: 'bot_studio_ai_key_v1',
  provider: 'bot_studio_ai_provider_v1',
  model: 'bot_studio_ai_model_v1'
};

const dialog = document.querySelector('#botDialog');
const codeModal = document.querySelector('#codeModal');
const form = document.querySelector('#botForm');
const list = document.querySelector('#botList');
const aiFixForm = document.querySelector('#aiFixForm');
const aiResultBox = document.querySelector('#aiResultBox');
const aiOutput = document.querySelector('#aiOutput');
const fixCodeBtn = document.querySelector('#fixCodeBtn');
const settingsForm = document.querySelector('#settingsForm');

let bots = loadBots();
let activeEditIndex = null;

function loadBots() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.bots);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveBots() {
  localStorage.setItem(STORAGE_KEYS.bots, JSON.stringify(bots));
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[c]));
}

function switchTab(tabName) {
  const validTabs = ['dashboard', 'ai', 'settings'];
  const target = validTabs.includes(tabName) ? tabName : 'dashboard';

  document.querySelectorAll('.view').forEach(view => {
    view.classList.toggle('active', view.id === `view-${target}`);
  });

  document.querySelectorAll('.bottom-nav a').forEach(link => {
    link.classList.toggle('active', link.dataset.tab === target);
  });
}

document.querySelectorAll('.bottom-nav a').forEach(link => {
  link.addEventListener('click', e => {
    e.preventDefault();
    switchTab(link.dataset.tab);
  });
});

document.querySelector('#quickAiBtn').addEventListener('click', () => switchTab('ai'));

function render() {
  const onlineCount = bots.filter(b => b.online).length;
  document.querySelector('#projectCount').textContent = bots.length;
  document.querySelector('#onlineCount').textContent = onlineCount;

  const hasKey = Boolean(localStorage.getItem(STORAGE_KEYS.apiKey)?.trim());
  const pill = document.querySelector('#aiStatusPill');
  pill.innerHTML = hasKey
    ? '<i></i> IA connectée'
    : '<i></i> Mode démo IA';

  if (!bots.length) {
    list.innerHTML = `
      <div class="empty">
        <div class="empty-icon">⌘</div>
        <b>Aucun bot pour le moment</b>
        <p>Crée ton premier projet pour commencer à organiser ton code Discord.</p>
      </div>`;
    return;
  }

  list.innerHTML = bots.map((bot, idx) => `
    <article class="bot-card">
      <div class="bot-symbol">⌘</div>
      <div class="bot-info">
        <b>${escapeHtml(bot.name)}</b>
        <small>${escapeHtml(bot.language)} · ${bot.code ? 'Code enregistré' : 'Projet local'}</small>
      </div>
      <div class="bot-actions">
        <button type="button" class="code-btn" data-edit="${idx}">Code</button>
        <button type="button" class="bot-state ${bot.online ? 'online' : ''}" data-toggle="${idx}">
          ${bot.online ? 'Actif' : 'Non déployé'}
        </button>
        <button type="button" class="del-btn" data-delete="${idx}" aria-label="Supprimer">✕</button>
      </div>
    </article>`).join('');
}

list.addEventListener('click', e => {
  const toggleIdx = e.target.closest('[data-toggle]')?.dataset.toggle;
  const deleteIdx = e.target.closest('[data-delete]')?.dataset.delete;
  const editIdx = e.target.closest('[data-edit]')?.dataset.edit;

  if (toggleIdx !== undefined) {
    const i = Number(toggleIdx);
    bots[i].online = !bots[i].online;
    saveBots();
    render();
  } else if (deleteIdx !== undefined) {
    const i = Number(deleteIdx);
    bots.splice(i, 1);
    saveBots();
    render();
  } else if (editIdx !== undefined) {
    activeEditIndex = Number(editIdx);
    const bot = bots[activeEditIndex];
    document.querySelector('#modalBotTitle').textContent = bot.name;
    document.querySelector('#botScriptEditor').value = bot.code || getStarterCode(bot.language);
    codeModal.showModal();
  }
});

function getStarterCode(language) {
  if (language === 'Python') {
    return `import os
import discord
from discord.ext import commands

intents = discord.Intents.default()
intents.message_content = True
bot = commands.Bot(command_prefix="!", intents=intents)

@bot.event
async def on_ready():
    print(f"Connecté en tant que {bot.user}")

@bot.command()
async def ping(ctx):
    await ctx.send("Pong!")

bot.run(os.getenv("DISCORD_TOKEN"))`;
  }
  return `const { Client, GatewayIntentBits } = require('discord.js');

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent
  ]
});

client.once('clientReady', () => {
  console.log(\`Connecté en tant que \${client.user.tag}\`);
});

client.on('messageCreate', (message) => {
  if (message.author.bot) return;
  if (message.content === '!ping') {
    message.reply('Pong!');
  }
});

client.login(process.env.DISCORD_TOKEN);`;
}

document.querySelector('#closeCodeModalBtn').addEventListener('click', () => codeModal.close());

document.querySelector('#saveBotCodeBtn').addEventListener('click', () => {
  if (activeEditIndex === null) return;
  bots[activeEditIndex].code = document.querySelector('#botScriptEditor').value;
  saveBots();
  codeModal.close();
  render();
});

document.querySelector('#sendToAiBtn').addEventListener('click', () => {
  if (activeEditIndex === null) return;
  const bot = bots[activeEditIndex];
  const currentCode = document.querySelector('#botScriptEditor').value;
  bot.code = currentCode;
  saveBots();
  codeModal.close();
  document.querySelector('#codeLang').value = bot.language === 'Python' ? 'Python (discord.py)' : 'JavaScript (Discord.js v14)';
  document.querySelector('#codeInput').value = currentCode;
  switchTab('ai');
});

document.querySelector('#newBotBtn').addEventListener('click', () => {
  form.reset();
  dialog.showModal();
});

document.querySelector('#closeDialogBtn').addEventListener('click', () => dialog.close());

form.addEventListener('submit', e => {
  e.preventDefault();
  const name = document.querySelector('#botName').value.trim();
  const language = document.querySelector('#botLanguage').value;
  if (!name) return;
  bots.push({ name, language, online: false, code: getStarterCode(language) });
  saveBots();
  dialog.close();
  render();
});

function loadSettings() {
  document.querySelector('#apiKeyInput').value = localStorage.getItem(STORAGE_KEYS.apiKey) || '';
  document.querySelector('#aiProvider').value = localStorage.getItem(STORAGE_KEYS.provider) || 'openrouter';
  document.querySelector('#modelInput').value = localStorage.getItem(STORAGE_KEYS.model) || '';
}

settingsForm.addEventListener('submit', e => {
  e.preventDefault();
  const key = document.querySelector('#apiKeyInput').value.trim();
  const provider = document.querySelector('#aiProvider').value;
  const model = document.querySelector('#modelInput').value.trim();

  if (key) localStorage.setItem(STORAGE_KEYS.apiKey, key);
  else localStorage.removeItem(STORAGE_KEYS.apiKey);

  localStorage.setItem(STORAGE_KEYS.provider, provider);
  localStorage.setItem(STORAGE_KEYS.model, model);

  document.querySelector('#settingsFeedback').textContent = 'Réglages enregistrés en local.';
  render();
});

document.querySelector('#resetDataBtn').addEventListener('click', () => {
  localStorage.removeItem(STORAGE_KEYS.bots);
  localStorage.removeItem(STORAGE_KEYS.apiKey);
  localStorage.removeItem(STORAGE_KEYS.model);
  bots = [];
  loadSettings();
  render();
  document.querySelector('#settingsFeedback').textContent = 'Données locales réinitialisées.';
});

document.querySelector('#loadSampleBtn').addEventListener('click', () => {
  document.querySelector('#aiMode').value = 'fix';
  document.querySelector('#codeLang').value = 'JavaScript (Discord.js v14)';
  document.querySelector('#errorLog').value = 'ReferenceError: client is not defined';
  document.querySelector('#codeInput').value = `const { Client, GatewayIntentBits } = require('discord.js');

client.on('messageCreate', (message) => {
  if (message.content === '!ping') {
    message.reply('Pong!');
  }
});

login(process.env.DISCORD_TOKEN);`;
});

document.querySelector('#clearAiBtn').addEventListener('click', () => {
  document.querySelector('#codeInput').value = '';
  document.querySelector('#errorLog').value = '';
  aiResultBox.classList.add('hidden');
  aiOutput.textContent = '';
});

function localFallbackFix(lang, code, errorLog) {
  const issues = [];
  let fixed = code;

  if (lang.includes('JavaScript') || lang.includes('Node')) {
    if (!/new\s+Client\s*\(/.test(fixed) && /client\./.test(fixed)) {
      issues.push('Initialisation de `Client` manquante avant son utilisation.');
      fixed = `const { Client, GatewayIntentBits } = require('discord.js');\nconst client = new Client({ intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent] });\n\n` + fixed;
    }
    if (/\blogin\s*\(/.test(fixed) && !/client\.login\s*\(/.test(fixed)) {
      issues.push('Appel `login(...)` remplacé par `client.login(...)`.');
      fixed = fixed.replace(/\blogin\s*\(/g, 'client.login(');
    }
  }

  if (lang.includes('Python')) {
    if (!/bot\.run\s*\(/.test(fixed) && /commands\.Bot/.test(fixed)) {
      issues.push('Pense à appeler `bot.run(os.getenv("DISCORD_TOKEN"))` en fin de fichier.');
    }
  }

  return [
    `[Mode local — aucune clé API configurée]`,
    errorLog ? `Erreur / Consigne : ${errorLog}` : null,
    issues.length
      ? `Vérifications détectées :\n- ${issues.join('\n- ')}`
      : 'Aucune erreur évidente détectée par l’analyse locale. Ajoute une clé API gratuite OpenRouter ou Groq dans Réglages pour une correction/génération IA complète.',
    `\n\`\`\`\n${fixed}\n\`\`\``
  ].filter(Boolean).join('\n\n');
}

async function callAiFixer({ mode, lang, provider, customModel, apiKey, code, errorLog }) {
  const chosenProvider = provider || localStorage.getItem(STORAGE_KEYS.provider) || 'openrouter';
  const model = customModel || (chosenProvider === 'groq' ? 'llama-3.3-70b-versatile' : 'openrouter/free');

  const endpoint = chosenProvider === 'groq'
    ? 'https://api.groq.com/openai/v1/chat/completions'
    : 'https://openrouter.ai/api/v1/chat/completions';

  const modeInstruction = {
    fix: 'Corrige tous les bugs et erreurs de syntaxe ou de logique, rends le code 100 % fonctionnel.',
    generate: 'Génère un code complet, propre et immédiatement exécutable répondant à la demande.',
    optimize: 'Optimise, sécurise et modernise le code tout en conservant ses fonctionnalités.'
  }[mode] || 'Corrige le code et rends-le fonctionnel.';

  const systemPrompt = `Tu es un développeur senior spécialisé en bots Discord (${lang}). ${modeInstruction} Explique brièvement les points clés puis donne le code complet dans un seul bloc de code.`;
  const userPrompt = [
    `Langage : ${lang}`,
    errorLog ? `Erreur / Consigne : ${errorLog}` : '',
    `Entrée :
\`\`\`
${code}
\`\`\``
  ].filter(Boolean).join('

');

  const headers = {
    'Authorization': `Bearer ${apiKey}`,
    'Content-Type': 'application/json'
  };
  if (chosenProvider === 'openrouter') {
    headers['HTTP-Referer'] = window.location.origin;
    headers['X-Title'] = 'Bot Studio';
  }

  const res = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model,
      temperature: 0.2,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt }
      ]
    })
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error?.message || `Erreur API (${res.status})`);
  }
  return data?.choices?.[0]?.message?.content || 'Réponse vide du modèle.';
}

aiFixForm.addEventListener('submit', async e => {
  e.preventDefault();
  const mode = document.querySelector('#aiMode').value;
  const lang = document.querySelector('#codeLang').value;
  const provider = document.querySelector('#aiProvider').value;
  const customModel = document.querySelector('#modelInput').value.trim();
  const errorLog = document.querySelector('#errorLog').value.trim();
  const code = document.querySelector('#codeInput').value.trim();
  if (!code) return;

  const apiKey = localStorage.getItem(STORAGE_KEYS.apiKey)?.trim();

  fixCodeBtn.disabled = true;
  fixCodeBtn.textContent = 'Traitement IA...';
  aiResultBox.classList.remove('hidden');
  aiOutput.textContent = 'Analyse en cours...';

  try {
    if (!apiKey) {
      aiOutput.textContent = localFallbackFix(lang, code, errorLog);
    } else {
      aiOutput.textContent = await callAiFixer({ mode, lang, provider, customModel, apiKey, code, errorLog });
    }
  } catch (err) {
    aiOutput.textContent = `Erreur : ${err.message}

${localFallbackFix(lang, code, errorLog)}`;
  } finally {
    fixCodeBtn.disabled = false;
    fixCodeBtn.textContent = "✦ Lancer l'IA";
  }
});

function extractCodeBlock(text) {
  const match = text.match(/```[a-zA-Z0-9_-]*
([\s\S]*?)```/);
  return match ? match[1].trim() : text.trim();
}

document.querySelector('#copyCodeOnlyBtn').addEventListener('click', async () => {
  if (!aiOutput.textContent) return;
  await navigator.clipboard.writeText(extractCodeBlock(aiOutput.textContent));
  const btn = document.querySelector('#copyCodeOnlyBtn');
  btn.textContent = 'Code copié !';
  setTimeout(() => { btn.textContent = 'Copier le code'; }, 1400);
});

document.querySelector('#copyResultBtn').addEventListener('click', async () => {
  if (!aiOutput.textContent) return;
  await navigator.clipboard.writeText(aiOutput.textContent);
  const btn = document.querySelector('#copyResultBtn');
  btn.textContent = 'Copié !';
  setTimeout(() => { btn.textContent = 'Tout copier'; }, 1400);
});

document.querySelector('#downloadResultBtn').addEventListener('click', () => {
  if (!aiOutput.textContent) return;
  const lang = document.querySelector('#codeLang').value;
  const ext = lang.includes('Python') ? 'py' : 'js';
  const content = extractCodeBlock(aiOutput.textContent);
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = ext === 'py' ? 'bot.py' : 'index.js';
  a.click();
  URL.revokeObjectURL(url);
});

loadSettings();
render();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
