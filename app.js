const APP_VERSION = 'v3.4.0';

const STORAGE_KEYS = {
  users: 'bot_studio_users_v2',
  session: 'bot_studio_session_v2',
  mail: 'bot_studio_mail_v2',
  readMail: 'bot_studio_read_mail_v2',
  globalStatus: 'bot_studio_global_status_v2',
  apiKey: 'bot_studio_ai_key_v1',
  provider: 'bot_studio_ai_provider_v1',
  model: 'bot_studio_ai_model_v1',
  sbUrl: 'bot_studio_sb_url_v1',
  sbKey: 'bot_studio_sb_key_v1'
};

// Identifiants réservés au compte Créateur (Hayden)
const CREATOR_EMAILS = ['haydenprince@botstudio.app', 'hayden@botstudio.app'];
const CREATOR_SECRET_CODE = 'HAYDEN-CREATOR-2026';

let authMode = 'login';
let currentUser = null;
let activeEditIndex = null;
const liveBotSessions = {}; // botKey -> { socket, heartbeat }
const memoryStore = {}; // Repli mémoire si localStorage est bloqué

const authGate = document.querySelector('#authGate');
const appShell = document.querySelector('#appShell');
const authForm = document.querySelector('#authForm');
const authError = document.querySelector('#authError');

function applyVersionLabels() {
  document.title = `Bot Studio · ${APP_VERSION}`;
  document.querySelectorAll('.version-inline').forEach(el => {
    el.textContent = APP_VERSION;
  });
  const badge = document.querySelector('#headerVersionBadge');
  if (badge) badge.textContent = APP_VERSION;
  const heroTag = document.querySelector('#heroVersionTag');
  if (heroTag) heroTag.textContent = APP_VERSION;
  const footerVer = document.querySelector('#footerVersionText');
  if (footerVer) footerVer.textContent = `Bot Studio · Version ${APP_VERSION}`;
}

function readStorage(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return Object.prototype.hasOwnProperty.call(memoryStore, key) ? memoryStore[key] : null;
  }
}

function writeStorage(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    memoryStore[key] = value;
  }
}

function removeStorage(key) {
  try {
    localStorage.removeItem(key);
  } catch {
    delete memoryStore[key];
  }
}

function loadJson(key, fallback) {
  try {
    const raw = readStorage(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function saveJson(key, value) {
  writeStorage(key, JSON.stringify(value));
}

function openDialogSafe(dialogEl) {
  if (!dialogEl) return;
  try {
    if (typeof dialogEl.showModal === 'function') {
      if (!dialogEl.open) dialogEl.showModal();
      return;
    }
  } catch {}
  dialogEl.setAttribute('open', '');
  dialogEl.style.display = 'block';
}

function closeDialogSafe(dialogEl) {
  if (!dialogEl) return;
  try {
    if (typeof dialogEl.close === 'function' && dialogEl.open) {
      dialogEl.close();
    }
  } catch {}
  dialogEl.removeAttribute('open');
  dialogEl.style.display = 'none';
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

function hashPassword(pwd) {
  let h = 0;
  for (let i = 0; i < pwd.length; i++) {
    h = (Math.imul(31, h) + pwd.charCodeAt(i)) | 0;
  }
  return 'h_' + Math.abs(h).toString(16);
}

function initDefaultData() {
  const mails = loadJson(STORAGE_KEYS.mail, null);
  if (!Array.isArray(mails) || !mails.length) {
    saveJson(STORAGE_KEYS.mail, [
      {
        id: 'welcome-msg-1',
        category: 'Annonce officielle',
        subject: `Bienvenue sur Bot Studio ${APP_VERSION} 🚀`,
        body: `Salut ! Bot Studio (${APP_VERSION}) est maintenant prêt :
• Crée un bot avec modèle + préfixe
• Modifie ton code et télécharge ton fichier
• Mets ton bot en ligne (connexion réelle Discord Gateway si tu renseignes le token, ou mode actif local)`,
        author: 'Hayden · Créateur',
        date: new Date().toLocaleDateString('fr-FR')
      }
    ]);
  }
}

/* AUTHENTIFICATION OBLIGATOIRE */
document.querySelectorAll('.auth-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    authMode = tab.dataset.authMode;
    document.querySelectorAll('.auth-tab').forEach(t => t.classList.toggle('active', t === tab));
    const isReg = authMode === 'register';
    document.querySelector('#registerFields').classList.toggle('hidden', !isReg);
    document.querySelector('#creatorCodeWrap').classList.toggle('hidden', !isReg);
    document.querySelector('#authSubmitBtn').textContent = isReg ? 'Créer mon compte' : 'Se connecter';
    authError.textContent = '';
  });
});

if (authForm) {
  authForm.addEventListener('submit', e => {
    e.preventDefault();
    authError.textContent = '';

    const email = document.querySelector('#authEmail').value.trim().toLowerCase();
    const password = document.querySelector('#authPassword').value;
    const pseudo = document.querySelector('#authPseudo').value.trim();
    const creatorCode = document.querySelector('#authCreatorCode').value.trim();

    if (!email || password.length < 4) {
      authError.textContent = 'Entre un e-mail valide et un mot de passe (4 caractères minimum).';
      return;
    }

    const users = loadJson(STORAGE_KEYS.users, []);

    if (authMode === 'register') {
      if (!pseudo) {
        authError.textContent = 'Choisis un pseudo affiché.';
        return;
      }
      if (users.some(u => u.email === email)) {
        authError.textContent = 'Un compte existe déjà avec cet e-mail. Connecte-toi.';
        return;
      }
      const isCreator = CREATOR_EMAILS.includes(email) || creatorCode === CREATOR_SECRET_CODE;
      const newUser = {
        id: 'u_' + Date.now(),
        pseudo,
        email,
        passwordHash: hashPassword(password),
        role: isCreator ? 'creator' : 'member'
      };
      users.push(newUser);
      saveJson(STORAGE_KEYS.users, users);
      saveJson(STORAGE_KEYS.session, newUser.email);
      enterApp(newUser);
    } else {
      const found = users.find(u => u.email === email && u.passwordHash === hashPassword(password));
      if (!found) {
        authError.textContent = 'Identifiants incorrects ou compte inexistant. Crée un compte si besoin.';
        return;
      }
      saveJson(STORAGE_KEYS.session, found.email);
      enterApp(found);
    }
  });
}

function enterApp(user) {
  currentUser = user;
  authGate.classList.add('hidden');
  appShell.classList.remove('hidden');

  const isCreator = user.role === 'creator';
  document.querySelector('#heroUsername').textContent = user.pseudo;
  document.querySelector('#userAvatarLetter').textContent = user.pseudo.charAt(0).toUpperCase();

  const rolePill = document.querySelector('#rolePill');
  rolePill.textContent = isCreator ? '👑 CRÉATEUR' : 'MEMBRE';
  rolePill.classList.toggle('creator', isCreator);

  const settingsBadge = document.querySelector('#settingsRoleBadge');
  settingsBadge.textContent = isCreator ? '👑 CRÉATEUR' : 'MEMBRE';
  settingsBadge.classList.toggle('creator', isCreator);

  document.querySelector('#settingsAccountName').textContent = user.pseudo;
  document.querySelector('#settingsAccountEmail').textContent = user.email;
  document.querySelector('#heroRoleDesc').textContent = isCreator
    ? `Mode Créateur (${APP_VERSION}) : publie des annonces Mail et pilote le statut de Bot Studio.`
    : `Crée tes projets, modifie ton code et mets tes bots en ligne (${APP_VERSION}).`;

  document.querySelector('#creatorBanner').classList.toggle('hidden', !isCreator);
  document.querySelector('#mailNewAnnounceBtn').classList.toggle('hidden', !isCreator);

  loadSettings();
  applyGlobalStatus();
  renderAll();
}

document.querySelector('#logoutBtn').addEventListener('click', () => {
  stopAllLiveBots();
  removeStorage(STORAGE_KEYS.session);
  currentUser = null;
  appShell.classList.add('hidden');
  authGate.classList.remove('hidden');
  authForm.reset();
});

/* STATUT GLOBAL DE L'APPLICATION */
function applyGlobalStatus() {
  const status = readStorage(STORAGE_KEYS.globalStatus) || 'operational';
  const pill = document.querySelector('#globalServiceStatus');
  const text = document.querySelector('#globalStatusText');
  const select = document.querySelector('#creatorGlobalStatusSelect');
  if (select) select.value = status;

  pill.classList.remove('online', 'update', 'maintenance');
  if (status === 'update') {
    pill.classList.add('update');
    text.textContent = 'Mise à jour en cours';
  } else if (status === 'maintenance') {
    pill.classList.add('maintenance');
    text.textContent = 'Maintenance programmée';
  } else {
    pill.classList.add('online');
    text.textContent = 'Systèmes opérationnels';
  }
}

function setGlobalPlatformStatus(statusValue, showFeedback = false) {
  if (currentUser?.role !== 'creator') return;
  writeStorage(STORAGE_KEYS.globalStatus, statusValue);
  applyGlobalStatus();
  if (showFeedback) {
    const fb = document.querySelector('#creatorFeedback');
    if (fb) fb.textContent = '✅ Statut global mis à jour pour la plateforme.';
  }
}

document.querySelector('#creatorGlobalStatusSelect').addEventListener('change', e => {
  setGlobalPlatformStatus(e.target.value, true);
});

document.querySelector('#applyCreatorStatusBtn').addEventListener('click', () => {
  const val = document.querySelector('#creatorGlobalStatusSelect').value;
  setGlobalPlatformStatus(val, true);
});

document.querySelector('#allBotsOfflineBtn').addEventListener('click', () => {
  const bots = getUserBots();
  bots.forEach((b, idx) => {
    stopLiveBot(getBotSessionId(b));
    b.online = false;
    b.connecting = false;
    b.statusText = 'Hors ligne';
  });
  saveUserBots(bots);
  renderBots();
});

/* NAVIGATION ONGLETS */
function switchTab(tabName) {
  const valid = ['dashboard', 'mail', 'ai', 'settings'];
  const target = valid.includes(tabName) ? tabName : 'dashboard';

  document.querySelectorAll('.view').forEach(v => v.classList.toggle('active', v.id === `view-${target}`));
  document.querySelectorAll('.nav-btn').forEach(btn => btn.classList.toggle('active', btn.dataset.tab === target));
}

document.querySelectorAll('.nav-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    switchTab(btn.dataset.tab);
  });
});

document.querySelector('#topMailBtn').addEventListener('click', () => switchTab('mail'));
document.querySelector('#userChipBtn').addEventListener('click', () => switchTab('settings'));

/* BOTS PAR UTILISATEUR + CONNEXION DISCORD GATEWAY OU MODE ACTIF */
function userBotsKey() {
  return `bot_studio_bots_${currentUser.email}`;
}

function getBotSessionId(bot) {
  return `${currentUser.email}::${bot.id || bot.name}`;
}

function getUserBots() {
  const bots = loadJson(userBotsKey(), []);
  return bots.map((b, i) => ({
    id: b.id || `bot_${i}_${b.name}`,
    name: b.name,
    language: b.language || 'JavaScript',
    prefix: b.prefix || '!',
    template: b.template || 'basic',
    token: b.token || '',
    online: Boolean(b.online),
    connecting: false,
    discordUser: b.discordUser || '',
    statusText: b.statusText || (b.online ? 'Actif' : 'Hors ligne'),
    code: b.code || getTemplateCode(b.language || 'JavaScript', b.prefix || '!', b.template || 'basic')
  }));
}

function saveUserBots(bots) {
  saveJson(userBotsKey(), bots);
}

function getTemplateCode(language, prefix, template) {
  const p = prefix || '!';
  if (language === 'Python') {
    if (template === 'moderation') {
      return `import os, discord
from discord.ext import commands

intents = discord.Intents.default()
intents.message_content = True
intents.members = True
bot = commands.Bot(command_prefix="${p}", intents=intents)

@bot.event
async def on_ready():
    print(f"Connecté : {bot.user}")

@bot.command()
@commands.has_permissions(kick_members=True)
async def kick(ctx, member: discord.Member, *, reason="Aucune raison"):
    await member.kick(reason=reason)
    await ctx.send(f"✅ {member.mention} expulsé ({reason}).")

@bot.command()
@commands.has_permissions(manage_messages=True)
async def clear(ctx, amount: int = 5):
    await ctx.channel.purge(limit=amount + 1)
    await ctx.send(f"🧹 {amount} messages supprimés.", delete_after=4)

bot.run(os.getenv("DISCORD_TOKEN"))`;
    }
    if (template === 'ticket') {
      return `import os, discord
from discord.ext import commands

intents = discord.Intents.default()
intents.message_content = True
bot = commands.Bot(command_prefix="${p}", intents=intents)

@bot.command()
async def ticket(ctx):
    overwrites = {
        ctx.guild.default_role: discord.PermissionOverwrite(view_channel=False),
        ctx.author: discord.PermissionOverwrite(view_channel=True, send_messages=True),
        ctx.guild.me: discord.PermissionOverwrite(view_channel=True, send_messages=True)
    }
    ch = await ctx.guild.create_text_channel(f"ticket-{ctx.author.name}", overwrites=overwrites)
    await ch.send(f"🎟️ Ticket ouvert par {ctx.author.mention} ! Utilise ${p}close pour fermer.")

@bot.command()
async def close(ctx):
    if ctx.channel.name.startswith("ticket-"):
        await ctx.channel.delete()

bot.run(os.getenv("DISCORD_TOKEN"))`;
    }
    return `import os, discord
from discord.ext import commands

intents = discord.Intents.default()
intents.message_content = True
bot = commands.Bot(command_prefix="${p}", intents=intents)

@bot.event
async def on_ready():
    print(f"Connecté : {bot.user}")

@bot.command()
async def ping(ctx):
    await ctx.send(f"🏓 Pong ! ({round(bot.latency * 1000)}ms)")

@bot.command()
async def aide(ctx):
    await ctx.send("Commandes disponibles : ${p}ping, ${p}aide")

bot.run(os.getenv("DISCORD_TOKEN"))`;
  }

  // JavaScript (Discord.js v14)
  if (template === 'moderation') {
    return `const { Client, GatewayIntentBits, PermissionFlagsBits } = require('discord.js');
const PREFIX = '${p}';

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent]
});

client.once('clientReady', () => console.log(\`Connecté : \${client.user.tag}\`));

client.on('messageCreate', async (message) => {
  if (message.author.bot || !message.content.startsWith(PREFIX)) return;
  const args = message.content.slice(PREFIX.length).trim().split(/\s+/);
  const cmd = args.shift().toLowerCase();

  if (cmd === 'kick' && message.member.permissions.has(PermissionFlagsBits.KickMembers)) {
    const target = message.mentions.members.first();
    if (!target) return message.reply('Mentionne un membre à expulser.');
    await target.kick(args.join(' ') || 'Modération');
    message.reply(\`✅ \${target.user.tag} a été expulsé.\`);
  }

  if (cmd === 'clear' && message.member.permissions.has(PermissionFlagsBits.ManageMessages)) {
    const count = Math.min(Math.max(parseInt(args[0], 10) || 5, 1), 50);
    await message.channel.bulkDelete(count, true);
    const msg = await message.channel.send(\`🧹 \${count} messages supprimés.\`);
    setTimeout(() => msg.delete().catch(() => {}), 3000);
  }
});

client.login(process.env.DISCORD_TOKEN);`;
  }

  if (template === 'ticket') {
    return `const { Client, GatewayIntentBits, ChannelType, PermissionFlagsBits } = require('discord.js');
const PREFIX = '${p}';

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent]
});

client.once('clientReady', () => console.log(\`Connecté : \${client.user.tag}\`));

client.on('messageCreate', async (message) => {
  if (message.author.bot || !message.content.startsWith(PREFIX)) return;
  const cmd = message.content.slice(PREFIX.length).trim().split(/\s+/)[0].toLowerCase();

  if (cmd === 'ticket') {
    const ch = await message.guild.channels.create({
      name: \`ticket-\${message.author.username}\`,
      type: ChannelType.GuildText,
      permissionOverwrites: [
        { id: message.guild.id, deny: [PermissionFlagsBits.ViewChannel] },
        { id: message.author.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages] },
        { id: client.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages] }
      ]
    });
    ch.send(\`🎟️ Bonjour \${message.author}, ton ticket est prêt ! Tape \${PREFIX}close pour fermer.\`);
  }

  if (cmd === 'close' && message.channel.name.startsWith('ticket-')) {
    await message.channel.delete();
  }
});

client.login(process.env.DISCORD_TOKEN);`;
  }

  return `const { Client, GatewayIntentBits } = require('discord.js');
const PREFIX = '${p}';

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent]
});

client.once('clientReady', () => {
  console.log(\`Connecté : \${client.user.tag}\`);
});

client.on('messageCreate', (message) => {
  if (message.author.bot || !message.content.startsWith(PREFIX)) return;
  const cmd = message.content.slice(PREFIX.length).trim().split(/\s+/)[0].toLowerCase();

  if (cmd === 'ping') message.reply(\`🏓 Pong ! (\${Math.round(client.ws.ping)}ms)\`);
  if (cmd === 'aide') message.reply(\`Commandes : \${PREFIX}ping, \${PREFIX}aide\`);
});

client.login(process.env.DISCORD_TOKEN);`;
}

function stopLiveBot(sessionId) {
  const sess = liveBotSessions[sessionId];
  if (sess) {
    if (sess.heartbeat) clearInterval(sess.heartbeat);
    if (sess.socket && sess.socket.readyState <= 1) {
      try { sess.socket.close(1000, 'Arrêté depuis Bot Studio'); } catch {}
    }
    delete liveBotSessions[sessionId];
  }
}

function stopAllLiveBots() {
  Object.keys(liveBotSessions).forEach(stopLiveBot);
}

/* Connexion réelle au Discord Gateway WebSocket si un token est fourni, sinon activation locale */
function startBotOnline(index, onStatusUpdate) {
  const bots = getUserBots();
  const bot = bots[index];
  if (!bot) return;

  const sessionId = getBotSessionId(bot);
  stopLiveBot(sessionId);

  const cleanToken = (bot.token || '').trim();
  if (!cleanToken) {
    bot.online = true;
    bot.connecting = false;
    bot.statusText = 'En ligne (mode actif local)';
    saveUserBots(bots);
    renderBots();
    if (onStatusUpdate) onStatusUpdate('🟢 Bot passé en ligne (mode actif local). Ajoute un Token pour connecter directement à Discord.');
    return;
  }

  bot.connecting = true;
  bot.statusText = 'Connexion à Discord...';
  saveUserBots(bots);
  renderBots();
  if (onStatusUpdate) onStatusUpdate('⏳ Connexion au Discord Gateway en cours...');

  try {
    const ws = new WebSocket('wss://gateway.discord.gg/?v=10&encoding=json');
    let heartbeatTimer = null;
    let seq = null;
    let settled = false;

    const failTimer = setTimeout(() => {
      if (!settled) {
        settled = true;
        stopLiveBot(sessionId);
        const current = getUserBots();
        if (current[index]) {
          current[index].online = true;
          current[index].connecting = false;
          current[index].statusText = 'En ligne (réseau bloqué — mode actif)';
          saveUserBots(current);
          renderBots();
        }
        if (onStatusUpdate) onStatusUpdate('⚠️ Gateway non joignable depuis ce réseau : bot marqué En ligne en mode actif.');
      }
    }, 6000);

    ws.onmessage = event => {
      let payload;
      try { payload = JSON.parse(event.data); } catch { return; }
      if (payload.s !== null && payload.s !== undefined) seq = payload.s;

      if (payload.op === 10) {
        const interval = payload.d?.heartbeat_interval || 41250;
        heartbeatTimer = setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ op: 1, d: seq }));
          }
        }, interval);

        ws.send(JSON.stringify({
          op: 2,
          d: {
            token: cleanToken,
            intents: 513,
            properties: { os: 'web', browser: 'bot-studio', device: 'bot-studio' }
          }
        }));
      } else if (payload.op === 0 && payload.t === 'READY') {
        settled = true;
        clearTimeout(failTimer);
        const tag = payload.d?.user ? `${payload.d.user.username}#${payload.d.user.discriminator || '0'}` : bot.name;
        const current = getUserBots();
        if (current[index]) {
          current[index].online = true;
          current[index].connecting = false;
          current[index].discordUser = tag;
          current[index].statusText = `En ligne sur Discord (${tag})`;
          saveUserBots(current);
          renderBots();
        }
        if (onStatusUpdate) onStatusUpdate(`✅ Connecté en direct sur Discord : ${tag}`);
      } else if (payload.op === 9) {
        settled = true;
        clearTimeout(failTimer);
        stopLiveBot(sessionId);
        const current = getUserBots();
        if (current[index]) {
          current[index].online = false;
          current[index].connecting = false;
          current[index].statusText = 'Token invalide ou refusé par Discord';
          saveUserBots(current);
          renderBots();
        }
        if (onStatusUpdate) onStatusUpdate('❌ Connexion refusée par Discord : vérifie le Token du bot.');
      }
    };

    ws.onclose = e => {
      clearTimeout(failTimer);
      if (heartbeatTimer) clearInterval(heartbeatTimer);
      delete liveBotSessions[sessionId];
      if (!settled && e.code === 4004) {
        settled = true;
        const current = getUserBots();
        if (current[index]) {
          current[index].online = false;
          current[index].connecting = false;
          current[index].statusText = 'Token Discord invalide (4004)';
          saveUserBots(current);
          renderBots();
        }
        if (onStatusUpdate) onStatusUpdate('❌ Token Discord invalide (code 4004).');
      }
    };

    ws.onerror = () => {
      clearTimeout(failTimer);
    };

    liveBotSessions[sessionId] = { socket: ws, heartbeat: heartbeatTimer };
  } catch {
    const current = getUserBots();
    if (current[index]) {
      current[index].online = true;
      current[index].connecting = false;
      current[index].statusText = 'En ligne (mode actif)';
      saveUserBots(current);
      renderBots();
    }
    if (onStatusUpdate) onStatusUpdate('🟢 Bot passé en ligne.');
  }
}

function stopBotProject(index, onStatusUpdate) {
  const bots = getUserBots();
  const bot = bots[index];
  if (!bot) return;
  stopLiveBot(getBotSessionId(bot));
  bot.online = false;
  bot.connecting = false;
  bot.statusText = 'Hors ligne';
  saveUserBots(bots);
  renderBots();
  if (onStatusUpdate) onStatusUpdate('⏹ Bot mis hors ligne.');
}

function renderBots() {
  const bots = getUserBots();
  const list = document.querySelector('#botList');
  document.querySelector('#projectCount').textContent = bots.length;
  document.querySelector('#onlineCount').textContent = bots.filter(b => b.online).length;

  const hasKey = Boolean(readStorage(STORAGE_KEYS.apiKey)?.trim());
  document.querySelector('#aiStatusText').textContent = hasKey ? 'IA connectée' : 'Mode démo IA';

  if (!bots.length) {
    list.innerHTML = `
      <div class="empty">
        <div class="empty-icon">⌘</div>
        <b>Aucun bot pour le moment</b>
        <p>Clique sur « ＋ Nouveau bot » pour créer ton projet, écrire ton code et le mettre en ligne.</p>
      </div>`;
    return;
  }

  list.innerHTML = bots.map((bot, idx) => {
    const stateClass = bot.connecting ? 'connecting' : (bot.online ? 'online' : '');
    const stateLabel = bot.connecting ? 'Connexion...' : (bot.online ? '● En ligne' : '○ Hors ligne');
    const tokenInfo = bot.token ? 'Token configuré' : 'Sans token';
    return `
      <article class="bot-card">
        <div class="bot-symbol">⌘</div>
        <div class="bot-info">
          <b>${escapeHtml(bot.name)}</b>
          <small>${escapeHtml(bot.language)} · Préfixe <code>${escapeHtml(bot.prefix)}</code> · ${tokenInfo}</small>
          <div class="bot-status-line">${escapeHtml(bot.statusText || (bot.online ? 'En ligne' : 'Hors ligne'))}</div>
        </div>
        <div class="bot-actions">
          <button type="button" class="code-btn" data-edit="${idx}">Code & Token</button>
          <button type="button" class="bot-state ${stateClass}" data-toggle="${idx}">${stateLabel}</button>
          <button type="button" class="del-btn" data-delete="${idx}" aria-label="Supprimer">✕</button>
        </div>
      </article>`;
  }).join('');
}

function syncModalBotState(index) {
  const bots = getUserBots();
  const bot = bots[index];
  if (!bot) return;
  document.querySelector('#modalBotTitle').textContent = bot.name;
  document.querySelector('#modalBotBadge').textContent = `${bot.language} · Préfixe ${bot.prefix}`;
  const pill = document.querySelector('#modalLivePill');
  pill.textContent = bot.online ? '● En ligne' : '○ Hors ligne';
  pill.className = `meta-pill ${bot.online ? 'status-on' : 'status-off'}`;
  document.querySelector('#modalToggleOnlineBtn').textContent = bot.online ? 'Mettre hors ligne' : 'Mettre en ligne';
}

document.querySelector('#botList').addEventListener('click', e => {
  const bots = getUserBots();
  const toggleIdx = e.target.closest('[data-toggle]')?.dataset.toggle;
  const deleteIdx = e.target.closest('[data-delete]')?.dataset.delete;
  const editIdx = e.target.closest('[data-edit]')?.dataset.edit;

  if (toggleIdx !== undefined) {
    const i = Number(toggleIdx);
    if (bots[i].online) stopBotProject(i);
    else startBotOnline(i);
  } else if (deleteIdx !== undefined) {
    const i = Number(deleteIdx);
    stopLiveBot(getBotSessionId(bots[i]));
    bots.splice(i, 1);
    saveUserBots(bots);
    renderBots();
  } else if (editIdx !== undefined) {
    activeEditIndex = Number(editIdx);
    const bot = bots[activeEditIndex];
    document.querySelector('#modalBotToken').value = bot.token || '';
    document.querySelector('#botScriptEditor').value = bot.code || getTemplateCode(bot.language, bot.prefix, bot.template);
    document.querySelector('#modalBotLog').textContent = '';
    syncModalBotState(activeEditIndex);
    openDialogSafe(document.querySelector('#codeModal'));
  }
});

document.querySelector('#newBotBtn').addEventListener('click', () => {
  document.querySelector('#botForm').reset();
  document.querySelector('#botPrefix').value = '!';
  document.querySelector('#botFormError').textContent = '';
  openDialogSafe(document.querySelector('#botDialog'));
});
document.querySelector('#closeDialogBtn').addEventListener('click', () => closeDialogSafe(document.querySelector('#botDialog')));

document.querySelector('#botForm').addEventListener('submit', e => {
  e.preventDefault();
  const errEl = document.querySelector('#botFormError');
  errEl.textContent = '';
  const name = document.querySelector('#botName').value.trim();
  const language = document.querySelector('#botLanguage').value;
  const prefix = document.querySelector('#botPrefix').value.trim() || '!';
  const template = document.querySelector('#botTemplate').value;
  const token = document.querySelector('#botTokenInput').value.trim();
  if (!name) {
    errEl.textContent = 'Entre un nom pour ton bot.';
    return;
  }

  const bots = getUserBots();
  bots.push({
    id: `bot_${Date.now()}`,
    name,
    language,
    prefix,
    template,
    token,
    online: false,
    statusText: 'Hors ligne',
    code: getTemplateCode(language, prefix, template)
  });
  saveUserBots(bots);
  closeDialogSafe(document.querySelector('#botDialog'));
  renderBots();
});

document.querySelector('#closeCodeModalBtn').addEventListener('click', () => closeDialogSafe(document.querySelector('#codeModal')));

document.querySelector('#saveBotCodeBtn').addEventListener('click', () => {
  if (activeEditIndex === null) return;
  const bots = getUserBots();
  bots[activeEditIndex].code = document.querySelector('#botScriptEditor').value;
  bots[activeEditIndex].token = document.querySelector('#modalBotToken').value.trim();
  saveUserBots(bots);
  renderBots();
  syncModalBotState(activeEditIndex);
  document.querySelector('#modalBotLog').textContent = '✅ Code et Token enregistrés.';
});

document.querySelector('#modalToggleOnlineBtn').addEventListener('click', () => {
  if (activeEditIndex === null) return;
  const bots = getUserBots();
  bots[activeEditIndex].code = document.querySelector('#botScriptEditor').value;
  bots[activeEditIndex].token = document.querySelector('#modalBotToken').value.trim();
  saveUserBots(bots);

  const logEl = document.querySelector('#modalBotLog');
  if (bots[activeEditIndex].online) {
    stopBotProject(activeEditIndex, msg => { logEl.textContent = msg; });
  } else {
    startBotOnline(activeEditIndex, msg => { logEl.textContent = msg; });
  }
  syncModalBotState(activeEditIndex);
});

document.querySelector('#downloadBotFileBtn').addEventListener('click', () => {
  if (activeEditIndex === null) return;
  const bots = getUserBots();
  const bot = bots[activeEditIndex];
  const content = document.querySelector('#botScriptEditor').value || '';
  const ext = bot.language === 'Python' ? 'py' : 'js';
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = ext === 'py' ? 'bot.py' : 'index.js';
  a.click();
  URL.revokeObjectURL(url);
  document.querySelector('#modalBotLog').textContent = `📥 Fichier ${a.download} téléchargé.`;
});

document.querySelector('#sendToAiBtn').addEventListener('click', () => {
  if (activeEditIndex === null) return;
  const bots = getUserBots();
  const bot = bots[activeEditIndex];
  const currentCode = document.querySelector('#botScriptEditor').value;
  bot.code = currentCode;
  bot.token = document.querySelector('#modalBotToken').value.trim();
  saveUserBots(bots);
  closeDialogSafe(document.querySelector('#codeModal'));
  document.querySelector('#codeLang').value = bot.language === 'Python' ? 'Python (discord.py)' : 'JavaScript (Discord.js v14)';
  document.querySelector('#codeInput').value = currentCode;
  switchTab('ai');
});

/* BOÎTE MAIL & DIFFUSION CRÉATEUR */
function getReadMailIds() {
  return loadJson(`${STORAGE_KEYS.readMail}_${currentUser.email}`, []);
}

function setReadMailIds(ids) {
  saveJson(`${STORAGE_KEYS.readMail}_${currentUser.email}`, ids);
}

async function fetchAnnouncements() {
  const sbUrl = readStorage(STORAGE_KEYS.sbUrl)?.trim();
  const sbKey = readStorage(STORAGE_KEYS.sbKey)?.trim();
  if (sbUrl && sbKey) {
    try {
      const res = await fetch(`${sbUrl}/rest/v1/announcements?select=*&order=created_at.desc`, {
        headers: { apikey: sbKey, Authorization: `Bearer ${sbKey}` }
      });
      if (res.ok) {
        const rows = await res.json();
        if (Array.isArray(rows) && rows.length) {
          saveJson(STORAGE_KEYS.mail, rows);
          return rows;
        }
      }
    } catch {}
  }
  return loadJson(STORAGE_KEYS.mail, []);
}

async function renderMail() {
  const mails = await fetchAnnouncements();
  const readIds = getReadMailIds();
  const unreadCount = mails.filter(m => !readIds.includes(m.id)).length;

  document.querySelector('#mailCount').textContent = mails.length;
  document.querySelector('#mailUnreadHint').textContent = `${unreadCount} non lu${unreadCount > 1 ? 's' : ''}`;

  const topBadge = document.querySelector('#topUnreadBadge');
  const navDot = document.querySelector('#navMailDot');
  topBadge.textContent = unreadCount;
  topBadge.classList.toggle('hidden', unreadCount === 0);
  navDot.classList.toggle('hidden', unreadCount === 0);

  const mailList = document.querySelector('#mailList');
  if (!mails.length) {
    mailList.innerHTML = `<div class="empty"><div class="empty-icon">✉</div><b>Boîte Mail vide</b><p>Aucune annonce envoyée par le créateur pour le moment.</p></div>`;
    return;
  }

  const isCreator = currentUser?.role === 'creator';
  mailList.innerHTML = mails.map(m => {
    const isUnread = !readIds.includes(m.id);
    return `
      <article class="mail-card ${isUnread ? 'unread' : ''}" data-mail-id="${escapeHtml(m.id)}">
        <div class="mail-top">
          <span class="mail-cat">${escapeHtml(m.category || 'Annonce')}</span>
          <span class="mail-date">${escapeHtml(m.date || '')}</span>
        </div>
        <h3>${escapeHtml(m.subject)}</h3>
        <p>${escapeHtml(m.body)}</p>
        <div class="mail-foot">
          <span>De : <strong>${escapeHtml(m.author || 'Hayden · Créateur')}</strong></span>
          <div class="btn-row" style="margin-top:0">
            ${isUnread ? `<button type="button" class="code-btn" data-read-mail="${escapeHtml(m.id)}">Marquer lu</button>` : '<span>✓ Lu</span>'}
            ${isCreator ? `<button type="button" class="del-btn" data-del-mail="${escapeHtml(m.id)}">Supprimer</button>` : ''}
          </div>
        </div>
      </article>`;
  }).join('');
}

document.querySelector('#mailList').addEventListener('click', e => {
  const readId = e.target.closest('[data-read-mail]')?.dataset.readMail;
  const delId = e.target.closest('[data-del-mail]')?.dataset.delMail;

  if (readId) {
    const readIds = getReadMailIds();
    if (!readIds.includes(readId)) {
      readIds.push(readId);
      setReadMailIds(readIds);
      renderMail();
    }
  } else if (delId && currentUser?.role === 'creator') {
    const mails = loadJson(STORAGE_KEYS.mail, []).filter(m => m.id !== delId);
    saveJson(STORAGE_KEYS.mail, mails);
    renderMail();
  }
});

document.querySelector('#refreshMailBtn').addEventListener('click', () => {
  renderMail();
});

document.querySelector('#markAllReadBtn').addEventListener('click', () => {
  const mails = loadJson(STORAGE_KEYS.mail, []);
  setReadMailIds(mails.map(m => m.id));
  renderMail();
});

function openBroadcastModal() {
  if (currentUser?.role !== 'creator') return;
  document.querySelector('#broadcastForm').reset();
  document.querySelector('#broadcastError').textContent = '';
  openDialogSafe(document.querySelector('#broadcastDialog'));
}

document.querySelector('#openBroadcastBtn').addEventListener('click', openBroadcastModal);
document.querySelector('#mailNewAnnounceBtn').addEventListener('click', openBroadcastModal);
document.querySelector('#closeBroadcastBtn').addEventListener('click', () => closeDialogSafe(document.querySelector('#broadcastDialog')));

document.querySelector('#broadcastForm').addEventListener('submit', async e => {
  e.preventDefault();
  if (currentUser?.role !== 'creator') return;

  const errEl = document.querySelector('#broadcastError');
  errEl.textContent = '';
  const category = document.querySelector('#mailCategory').value;
  const subject = document.querySelector('#mailSubject').value.trim();
  const body = document.querySelector('#mailBody').value.trim();
  if (!subject || !body) {
    errEl.textContent = 'Remplis le titre et le contenu de l’annonce.';
    return;
  }

  const newMsg = {
    id: 'mail_' + Date.now(),
    category,
    subject,
    body,
    author: `${currentUser.pseudo} · Créateur`,
    date: new Date().toLocaleDateString('fr-FR')
  };

  const mails = loadJson(STORAGE_KEYS.mail, []);
  mails.unshift(newMsg);
  saveJson(STORAGE_KEYS.mail, mails);

  const sbUrl = readStorage(STORAGE_KEYS.sbUrl)?.trim();
  const sbKey = readStorage(STORAGE_KEYS.sbKey)?.trim();
  if (sbUrl && sbKey) {
    try {
      await fetch(`${sbUrl}/rest/v1/announcements`, {
        method: 'POST',
        headers: {
          apikey: sbKey,
          Authorization: `Bearer ${sbKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(newMsg)
      });
    } catch {}
  }

  closeDialogSafe(document.querySelector('#broadcastDialog'));
  switchTab('mail');
  renderMail();
});

/* RÉGLAGES */
function loadSettings() {
  document.querySelector('#apiKeyInput').value = readStorage(STORAGE_KEYS.apiKey) || '';
  document.querySelector('#aiProvider').value = readStorage(STORAGE_KEYS.provider) || 'openrouter';
  document.querySelector('#modelInput').value = readStorage(STORAGE_KEYS.model) || '';
  document.querySelector('#supabaseUrlInput').value = readStorage(STORAGE_KEYS.sbUrl) || '';
  document.querySelector('#supabaseKeyInput').value = readStorage(STORAGE_KEYS.sbKey) || '';
}

document.querySelector('#settingsForm').addEventListener('submit', e => {
  e.preventDefault();
  const key = document.querySelector('#apiKeyInput').value.trim();
  const provider = document.querySelector('#aiProvider').value;
  const model = document.querySelector('#modelInput').value.trim();
  const sbUrl = document.querySelector('#supabaseUrlInput').value.trim();
  const sbKey = document.querySelector('#supabaseKeyInput').value.trim();

  if (key) writeStorage(STORAGE_KEYS.apiKey, key);
  else removeStorage(STORAGE_KEYS.apiKey);

  writeStorage(STORAGE_KEYS.provider, provider);
  writeStorage(STORAGE_KEYS.model, model);
  if (sbUrl) writeStorage(STORAGE_KEYS.sbUrl, sbUrl); else removeStorage(STORAGE_KEYS.sbUrl);
  if (sbKey) writeStorage(STORAGE_KEYS.sbKey, sbKey); else removeStorage(STORAGE_KEYS.sbKey);

  document.querySelector('#settingsFeedback').textContent = 'Configuration enregistrée.';
  renderBots();
  renderMail();
});

document.querySelector('#resetSettingsBtn').addEventListener('click', () => {
  removeStorage(STORAGE_KEYS.apiKey);
  removeStorage(STORAGE_KEYS.provider);
  removeStorage(STORAGE_KEYS.model);
  removeStorage(STORAGE_KEYS.sbUrl);
  removeStorage(STORAGE_KEYS.sbKey);
  loadSettings();
  document.querySelector('#settingsFeedback').textContent = 'Paramètres réinitialisés.';
  renderBots();
  renderMail();
});

document.querySelector('#forceRefreshAppBtn').addEventListener('click', async () => {
  try {
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map(r => r.unregister()));
    }
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map(k => caches.delete(k)));
    }
  } catch {}
  const baseUrl = `${window.location.pathname}?v=${Date.now()}`;
  window.location.replace(baseUrl);
});

/* CORRECTEUR & GÉNÉRATEUR IA */
document.querySelector('#loadSampleBtn').addEventListener('click', () => {
  document.querySelector('#aiFeedback').textContent = '';
  document.querySelector('#aiMode').value = 'fix';
  document.querySelector('#codeLang').value = 'JavaScript (Discord.js v14)';
  document.querySelector('#errorLog').value = 'ReferenceError: client is not defined';
  document.querySelector('#codeInput').value = `const { Client, GatewayIntentBits } = require('discord.js');

client.on('messageCreate', (message) => {
  if (message.content === '!ping') message.reply('Pong!');
});

login(process.env.DISCORD_TOKEN);`;
});

document.querySelector('#clearAiBtn').addEventListener('click', () => {
  document.querySelector('#codeInput').value = '';
  document.querySelector('#errorLog').value = '';
  document.querySelector('#aiFeedback').textContent = '';
  document.querySelector('#aiResultBox').classList.add('hidden');
});

function localFallbackFix(lang, code, errorLog) {
  const issues = [];
  let fixed = code;
  if (lang.includes('JavaScript') || lang.includes('Node')) {
    if (!/new\s+Client\s*\(/.test(fixed) && /client\./.test(fixed)) {
      issues.push('Initialisation de `Client` ajoutée.');
      fixed = `const { Client, GatewayIntentBits } = require('discord.js');
const client = new Client({ intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent] });

` + fixed;
    }
    if (/\blogin\s*\(/.test(fixed) && !/client\.login\s*\(/.test(fixed)) {
      issues.push('Appel `login(...)` remplacé par `client.login(...)`.');
      fixed = fixed.replace(/\blogin\s*\(/g, 'client.login(');
    }
  }
  return [
    '[Mode local — ajoute une clé API gratuite OpenRouter ou Groq dans Compte pour débloquer l’IA complète]',
    errorLog ? `Erreur / Consigne : ${errorLog}` : null,
    issues.length ? `Corrections :\n- ${issues.join('\n- ')}` : null,
    `\n\`\`\`\n${fixed}\n\`\`\``
  ].filter(Boolean).join('\n\n');
}

async function callAiFixer({ mode, lang, provider, customModel, apiKey, code, errorLog }) {
  const chosenProvider = provider || readStorage(STORAGE_KEYS.provider) || 'openrouter';
  const model = customModel || (chosenProvider === 'groq' ? 'llama-3.3-70b-versatile' : 'openrouter/free');
  const endpoint = chosenProvider === 'groq'
    ? 'https://api.groq.com/openai/v1/chat/completions'
    : 'https://openrouter.ai/api/v1/chat/completions';

  const modeInstruction = {
    fix: 'Corrige tous les bugs et erreurs, rends le code 100 % fonctionnel.',
    generate: 'Génère un code complet, propre et immédiatement exécutable.',
    optimize: 'Optimise, sécurise et modernise le code.'
  }[mode] || 'Corrige le code.';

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
        { role: 'system', content: `Tu es un expert en bots Discord (${lang}). ${modeInstruction} Explique brièvement puis donne le code complet dans un bloc de code.` },
        { role: 'user', content: `Langage : ${lang}\n${errorLog ? 'Erreur/Consigne : ' + errorLog + '\n' : ''}Code :\n\`\`\`\n${code}\n\`\`\`` }
      ]
    })
  });

  const data = await res.json();
  if (!res.ok) throw new Error(data?.error?.message || `Erreur API (${res.status})`);
  return data?.choices?.[0]?.message?.content || 'Réponse vide.';
}

document.querySelector('#aiFixForm').addEventListener('submit', async e => {
  e.preventDefault();
  const feedbackEl = document.querySelector('#aiFeedback');
  feedbackEl.textContent = '';

  const mode = document.querySelector('#aiMode').value;
  const lang = document.querySelector('#codeLang').value;
  const provider = document.querySelector('#aiProvider').value;
  const customModel = document.querySelector('#modelInput').value.trim();
  const errorLog = document.querySelector('#errorLog').value.trim();
  const code = document.querySelector('#codeInput').value.trim();
  if (!code) {
    feedbackEl.textContent = 'Colle un code ou clique sur « Exemple bug » avant de lancer l’IA.';
    return;
  }

  const btn = document.querySelector('#fixCodeBtn');
  const box = document.querySelector('#aiResultBox');
  const out = document.querySelector('#aiOutput');
  const apiKey = readStorage(STORAGE_KEYS.apiKey)?.trim();

  btn.disabled = true;
  btn.textContent = 'Traitement IA...';
  box.classList.remove('hidden');
  out.textContent = 'Analyse en cours...';

  try {
    out.textContent = apiKey
      ? await callAiFixer({ mode, lang, provider, customModel, apiKey, code, errorLog })
      : localFallbackFix(lang, code, errorLog);
  } catch (err) {
    out.textContent = `Erreur : ${err.message}\n\n${localFallbackFix(lang, code, errorLog)}`;
  } finally {
    btn.disabled = false;
    btn.textContent = "✦ Lancer l'IA";
  }
});

function extractCodeBlock(text) {
  const match = text.match(/```[a-zA-Z0-9_-]*\n([\s\S]*?)```/);
  return match ? match[1].trim() : text.trim();
}

async function copyTextSafe(text) {
  if (!text) return false;
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {}
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
    return true;
  } catch {
    return false;
  }
}

document.querySelector('#copyCodeOnlyBtn').addEventListener('click', async () => {
  const txt = document.querySelector('#aiOutput').textContent;
  if (!txt) return;
  const ok = await copyTextSafe(extractCodeBlock(txt));
  const btn = document.querySelector('#copyCodeOnlyBtn');
  btn.textContent = ok ? 'Code copié !' : 'Copie impossible';
  setTimeout(() => { btn.textContent = 'Copier le code'; }, 1400);
});

document.querySelector('#copyResultBtn').addEventListener('click', async () => {
  const txt = document.querySelector('#aiOutput').textContent;
  if (!txt) return;
  const ok = await copyTextSafe(txt);
  const btn = document.querySelector('#copyResultBtn');
  btn.textContent = ok ? 'Copié !' : 'Copie impossible';
  setTimeout(() => { btn.textContent = 'Tout copier'; }, 1400);
});

document.querySelector('#downloadResultBtn').addEventListener('click', () => {
  const txt = document.querySelector('#aiOutput').textContent;
  if (!txt) return;
  const ext = document.querySelector('#codeLang').value.includes('Python') ? 'py' : 'js';
  const blob = new Blob([extractCodeBlock(txt)], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = ext === 'py' ? 'bot.py' : 'index.js';
  a.click();
  URL.revokeObjectURL(url);
});

document.querySelector('#saveAiToBotBtn').addEventListener('click', () => {
  if (!currentUser) return;
  const txt = document.querySelector('#aiOutput').textContent;
  if (!txt) return;
  const extracted = extractCodeBlock(txt);
  const isPy = document.querySelector('#codeLang').value.includes('Python');
  const bots = getUserBots();
  const targetIdx = bots.findIndex(b => (b.language === 'Python') === isPy);
  if (targetIdx >= 0) {
    bots[targetIdx].code = extracted;
    saveUserBots(bots);
    renderBots();
    document.querySelector('#aiFeedback').textContent = `✅ Code enregistré dans le bot « ${bots[targetIdx].name} ».`;
  } else {
    bots.push({
      id: `bot_${Date.now()}`,
      name: isPy ? 'Bot IA Python' : 'Bot IA JavaScript',
      language: isPy ? 'Python' : 'JavaScript',
      prefix: '!',
      template: 'basic',
      token: '',
      online: false,
      statusText: 'Hors ligne',
      code: extracted
    });
    saveUserBots(bots);
    renderBots();
    document.querySelector('#aiFeedback').textContent = '✅ Nouveau bot créé avec le code IA.';
  }
});

function renderAll() {
  renderBots();
  renderMail();
}

/* BOOT */
applyVersionLabels();
initDefaultData();
const savedSessionEmail = loadJson(STORAGE_KEYS.session, null);
if (savedSessionEmail) {
  const users = loadJson(STORAGE_KEYS.users, []);
  const found = users.find(u => u.email === savedSessionEmail);
  if (found) enterApp(found);
}

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js?v=3.4.0').catch(() => {});
  });
}
