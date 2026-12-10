const STORAGE_KEY = 'bot_studio_full_v2_3';
const DAY_MS = 24 * 60 * 60 * 1000;
const STANDARD_MAX_COMMANDS = 5;

function createInitialState() {
  const now = Date.now();
  return {
    activeUserId: 'u_creator',
    botConfig: {
      name: 'PurpleBot',
      prefix: '+',
      welcomeMessage: 'Bienvenue sur le serveur ! Pense à lire le règlement.',
      ticketTitle: '🎫 Support & Tickets',
      v2AccentColor: '#f59e0b'
    },
    vipModules: {
      automod: true,
      advancedLogs: true,
      giveaways: true,
      priorityTickets: true
    },
    scheduledMessages: [
      {
        id: 'sched_1',
        channel: '#annonces',
        interval: '24h',
        content: 'Pensez à ouvrir un ticket si vous avez besoin d’aide !'
      }
    ],
    commands: [
      { id: 'cmd_1', name: 'ping', reply: 'Pong ! Latence : 18ms.', vipOnly: false },
      { id: 'cmd_2', name: 'help', reply: 'Commandes : +ping, +help, +ticket, +premium, +giveaway', vipOnly: false },
      { id: 'cmd_3', name: 'ticket', reply: 'Panneau de création de ticket envoyé !', vipOnly: false },
      { id: 'cmd_4', name: 'giveaway', reply: '🎉 Giveaway VIP lancé pour 24h !', vipOnly: true }
    ],
    chatMessages: [
      { author: 'Système', text: 'Simulateur prêt. Essaie +ping, +help, +ticket, +premium ou +giveaway.' }
    ],
    users: [
      {
        id: 'u_creator',
        name: 'Hayden',
        role: 'creator',
        premium: {
          active: true,
          expiresAt: null,
          giftedBy: 'Système',
          message: 'Créateur officiel',
          seenBanner: true
        },
        prefs: { theme: 'default', badge: '👑', token: 'VIP-HAYD-CREATOR' }
      },
      {
        id: 'u_flora',
        name: 'Flora',
        role: 'member',
        premium: {
          active: true,
          expiresAt: now + 30 * DAY_MS,
          giftedBy: 'Hayden',
          message: 'Bienvenue dans la team !',
          seenBanner: false
        },
        prefs: { theme: 'default', badge: '💎', token: 'VIP-FLOR-8841' }
      },
      {
        id: 'u_jakjak',
        name: 'Jakjak',
        role: 'member',
        premium: { active: false, expiresAt: null, giftedBy: null, message: '', seenBanner: true },
        prefs: { theme: 'default', badge: '🔥', token: '' }
      },
      {
        id: 'u_ines',
        name: 'Inès',
        role: 'member',
        premium: { active: false, expiresAt: null, giftedBy: null, message: '', seenBanner: true },
        prefs: { theme: 'default', badge: '🚀', token: '' }
      }
    ],
    history: [
      {
        id: 'h_init_1',
        date: new Date(now).toLocaleString('fr-FR'),
        text: 'Hayden (Créateur) a offert 30 jours de Premium à Flora — « Bienvenue dans la team ! »'
      }
    ]
  };
}

function escapeHtml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialState();
    const parsed = JSON.parse(raw);
    const base = createInitialState();
    if (!parsed || !Array.isArray(parsed.users) || parsed.users.length === 0) {
      return base;
    }
    return {
      ...base,
      ...parsed,
      botConfig: { ...base.botConfig, ...(parsed.botConfig || {}) },
      vipModules: { ...base.vipModules, ...(parsed.vipModules || {}) }
    };
  } catch {
    return createInitialState();
  }
}

let state = loadState();

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage errors
  }
}

function addHistory(text) {
  state.history.unshift({
    id: `h_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    date: new Date().toLocaleString('fr-FR'),
    text
  });
}

function checkExpirations() {
  let changed = false;
  const now = Date.now();
  for (const user of state.users) {
    if (
      user.role !== 'creator' &&
      user.premium.active &&
      user.premium.expiresAt !== null &&
      now > user.premium.expiresAt
    ) {
      user.premium.active = false;
      user.premium.expiresAt = null;
      user.prefs.theme = 'default';
      addHistory(`Expiration automatique du Premium de ${user.name}.`);
      changed = true;
    }
  }
  if (changed) saveState();
}

function getActiveUser() {
  const found = state.users.find((u) => u.id === state.activeUserId);
  if (found) return found;
  state.activeUserId = state.users[0].id;
  return state.users[0];
}

function isUserPremium(user) {
  if (!user) return false;
  if (user.role === 'creator') return true;
  if (!user.premium.active) return false;
  if (user.premium.expiresAt !== null && Date.now() > user.premium.expiresAt) return false;
  return true;
}

function formatExpiry(user) {
  if (user.role === 'creator') return 'Permanent (Créateur)';
  if (!isUserPremium(user)) return '—';
  if (user.premium.expiresAt === null) return 'Permanent (À vie)';
  const diffDays = Math.max(1, Math.ceil((user.premium.expiresAt - Date.now()) / DAY_MS));
  return `${diffDays} jour(s) restant(s)`;
}

function renderStudioBase() {
  const activeUser = getActiveUser();
  const premiumActive = isUserPremium(activeUser);
  const cfg = state.botConfig;

  document.getElementById('botNameInput').value = cfg.name;
  document.getElementById('botPrefixInput').value = cfg.prefix;
  document.getElementById('welcomeMsgInput').value = cfg.welcomeMessage;
  document.getElementById('ticketTitleInput').value = cfg.ticketTitle;

  // Quota de commandes : 5 max en Standard, Illimité en Premium
  const quotaBadge = document.getElementById('cmdQuotaBadge');
  if (premiumActive) {
    quotaBadge.className = 'status-pill premium';
    quotaBadge.textContent = 'Illimité (Premium)';
  } else {
    quotaBadge.className = 'status-pill standard';
    quotaBadge.textContent = `${state.commands.length}/${STANDARD_MAX_COMMANDS} (Standard)`;
  }

  document.getElementById('cmdCountLabel').textContent = String(state.commands.length);
  const cmdList = document.getElementById('commandsList');
  cmdList.innerHTML = state.commands
    .map(
      (cmd) => `
      <div class="quick-item" data-cmd-id="${escapeHtml(cmd.id)}">
        <div>
          <strong>${escapeHtml(cfg.prefix)}${escapeHtml(cmd.name)}</strong>
          ${cmd.vipOnly ? '<span class="status-pill premium" style="margin-left:6px;">VIP</span>' : ''}<br>
          <small style="color:var(--text-muted)">${escapeHtml(cmd.reply)}</small>
        </div>
        <button type="button" class="btn btn-danger-outline btn-sm delete-cmd">Supprimer</button>
      </div>
    `
    )
    .join('');

  const chatLog = document.getElementById('chatLog');
  chatLog.innerHTML = state.chatMessages
    .map(
      (m) => `
      <div class="chat-msg">
        <strong>${escapeHtml(m.author)} :</strong> ${escapeHtml(m.text)}
      </div>
    `
    )
    .join('');
  chatLog.scrollTop = chatLog.scrollHeight;

  // Aperçu Components V2 avec couleur accentuation Premium si actif
  const v2Box = document.getElementById('v2PreviewBox');
  const v2StyleBadge = document.getElementById('v2StyleBadge');
  const activeColor = premiumActive ? (cfg.v2AccentColor || '#f59e0b') : '#6366f1';
  v2Box.style.borderLeftColor = activeColor;

  if (premiumActive) {
    v2StyleBadge.className = 'status-pill premium';
    v2StyleBadge.textContent = 'Accentuation VIP';
  } else {
    v2StyleBadge.className = 'status-pill standard';
    v2StyleBadge.textContent = 'Style Standard';
  }

  v2Box.innerHTML = `
    <strong>${escapeHtml(cfg.ticketTitle)}</strong>
    <p style="color:var(--text-muted); font-size:0.9rem;">${escapeHtml(cfg.welcomeMessage)}</p>
    <div class="v2-divider"></div>
    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
      <small style="color:var(--text-muted)">Bot : <strong>${escapeHtml(cfg.name)}</strong> • Préfixe : <code>${escapeHtml(cfg.prefix)}</code></small>
      <button type="button" class="btn btn-primary btn-sm" id="btnSimulateTicket">📩 Ouvrir un ticket</button>
    </div>
  `;

  const simTicketBtn = document.getElementById('btnSimulateTicket');
  if (simTicketBtn) {
    simTicketBtn.onclick = () => {
      const user = getActiveUser();
      const priority = isUserPremium(user) && state.vipModules.priorityTickets
        ? 'File Prioritaire VIP ⚡'
        : 'File Standard';
      state.chatMessages.push({
        author: cfg.name,
        text: `Ticket créé pour ${user.name} (${priority}).`
      });
      saveState();
      renderStudioBase();
    };
  }
}

function renderVipTools() {
  const activeUser = getActiveUser();
  const premiumActive = isUserPremium(activeUser);

  document.getElementById('vipToolsLockedNotice').classList.toggle('hidden', premiumActive);
  document.getElementById('vipToolsWorkspace').classList.toggle('hidden', !premiumActive);

  document.getElementById('v2AccentColorInput').value = state.botConfig.v2AccentColor || '#f59e0b';

  const moduleLabels = {
    automod: { title: '🛡️ Auto-Modération IA', desc: 'Filtrage automatique des liens et du spam.' },
    advancedLogs: { title: '📋 Logs Serveur Détaillés', desc: 'Journalise les messages supprimés et rôles modifiés.' },
    giveaways: { title: '🎉 Système de Giveaways', desc: 'Débloque la commande +giveaway avec tirage au sort.' },
    priorityTickets: { title: '⚡ Tickets Prioritaires VIP', desc: 'Place automatiquement les membres Premium en tête de file.' }
  };

  const modulesList = document.getElementById('vipModulesList');
  modulesList.innerHTML = Object.entries(moduleLabels)
    .map(([key, info]) => {
      const enabled = Boolean(state.vipModules[key]);
      return `
        <div class="quick-item" data-module-key="${key}">
          <div>
            <strong>${info.title}</strong><br>
            <small style="color:var(--text-muted)">${info.desc}</small>
          </div>
          <button type="button" class="btn ${enabled ? 'btn-gold' : 'btn-secondary'} btn-sm toggle-vip-module">
            ${enabled ? 'Activé' : 'Désactivé'}
          </button>
        </div>
      `;
    })
    .join('');

  const schedList = document.getElementById('scheduledList');
  if (state.scheduledMessages.length === 0) {
    schedList.innerHTML = `<p style="color:var(--text-muted); font-size:0.9rem;">Aucune annonce programmée.</p>`;
  } else {
    schedList.innerHTML = state.scheduledMessages
      .map(
        (item) => `
        <div class="quick-item" data-sched-id="${escapeHtml(item.id)}">
          <div>
            <strong>${escapeHtml(item.channel)}</strong> • <span class="status-pill premium">${escapeHtml(item.interval)}</span><br>
            <small style="color:var(--text-muted)">${escapeHtml(item.content)}</small>
          </div>
          <button type="button" class="btn btn-danger-outline btn-sm delete-sched">Retirer</button>
        </div>
      `
      )
      .join('');
  }
}

function renderAll() {
  checkExpirations();
  const activeUser = getActiveUser();
  const premiumActive = isUserPremium(activeUser);

  // Thème dynamique (VIP uniquement)
  const theme = premiumActive ? (activeUser.prefs.theme || 'default') : 'default';
  document.documentElement.setAttribute('data-theme', theme);

  // Sélecteur de compte actif
  const accountSelect = document.getElementById('activeUserSelect');
  accountSelect.innerHTML = state.users
    .map((u) => {
      const isPrem = isUserPremium(u);
      const icon = u.role === 'creator' ? '👑' : (isPrem ? u.prefs.badge : '👤');
      const tag = u.role === 'creator' ? 'Créateur' : (isPrem ? 'Premium' : 'Standard');
      return `<option value="${escapeHtml(u.id)}" ${u.id === activeUser.id ? 'selected' : ''}>${escapeHtml(icon)} ${escapeHtml(u.name)} (${tag})</option>`;
    })
    .join('');

  // Bannière de cadeau reçu
  const banner = document.getElementById('giftBanner');
  if (activeUser.role !== 'creator' && premiumActive && !activeUser.premium.seenBanner) {
    banner.classList.remove('hidden');
    const safeName = escapeHtml(activeUser.name);
    const safeGifter = escapeHtml(activeUser.premium.giftedBy || 'Le Créateur');
    const safeExpiry = escapeHtml(formatExpiry(activeUser));
    const safeMsg = activeUser.premium.message
      ? `<br><em>« ${escapeHtml(activeUser.premium.message)} »</em>`
      : '';

    banner.innerHTML = `
      <div>
        <strong>🎁 Félicitations ${safeName} !</strong> ${safeGifter} t'a offert le statut <strong>Premium</strong> (${safeExpiry}).${safeMsg}
      </div>
      <button type="button" class="btn btn-gold btn-sm" id="btnDismissBanner">Super !</button>
    `;

    const dismissBtn = document.getElementById('btnDismissBanner');
    if (dismissBtn) {
      dismissBtn.onclick = () => {
        activeUser.premium.seenBanner = true;
        saveState();
        renderAll();
      };
    }
  } else {
    banner.classList.add('hidden');
    banner.innerHTML = '';
  }

  renderStudioBase();
  renderVipTools();

  // Profil actif
  const badgeEl = document.getElementById('profileStatusBadge');
  const safeBadge = escapeHtml(activeUser.prefs.badge || '⭐');
  const safeActiveName = escapeHtml(activeUser.name);

  if (activeUser.role === 'creator') {
    badgeEl.className = 'status-pill creator';
    badgeEl.textContent = 'Créateur';
  } else if (premiumActive) {
    badgeEl.className = 'status-pill premium';
    badgeEl.textContent = `${activeUser.prefs.badge} Premium Actif`;
  } else {
    badgeEl.className = 'status-pill standard';
    badgeEl.textContent = 'Standard';
  }

  document.getElementById('profileDetails').innerHTML = `
    <p><strong>Pseudo :</strong> ${premiumActive ? `${safeBadge} ` : ''}${safeActiveName}</p>
    <p><strong>Expiration :</strong> ${escapeHtml(formatExpiry(activeUser))}</p>
    <p><strong>Origine :</strong> ${escapeHtml(activeUser.premium.giftedBy || 'Aucune')}</p>
    ${activeUser.premium.message ? `<p><strong>Note :</strong> « ${escapeHtml(activeUser.premium.message)} »</p>` : ''}
  `;

  // Statistiques globales
  const totalMembers = state.users.length;
  const totalPremium = state.users.filter((u) => isUserPremium(u)).length;
  document.getElementById('globalStats').innerHTML = `
    <div class="stat-box"><div class="num">${totalMembers}</div><div class="lbl">Comptes</div></div>
    <div class="stat-box"><div class="num">${totalPremium}</div><div class="lbl">Premium actifs</div></div>
    <div class="stat-box"><div class="num">${state.commands.length}</div><div class="lbl">Commandes</div></div>
  `;

  // Tableau des membres
  document.getElementById('membersTableBody').innerHTML = state.users
    .map((u) => {
      const prem = isUserPremium(u);
      const pillClass = u.role === 'creator' ? 'creator' : (prem ? 'premium' : 'standard');
      const pillText = u.role === 'creator' ? 'Créateur' : (prem ? 'Premium' : 'Standard');
      return `
        <tr>
          <td><strong>${prem ? `${escapeHtml(u.prefs.badge)} ` : ''}${escapeHtml(u.name)}</strong></td>
          <td>${u.role === 'creator' ? 'Créateur' : 'Membre'}</td>
          <td><span class="status-pill ${pillClass}">${pillText}</span></td>
          <td>${escapeHtml(formatExpiry(u))}</td>
          <td>${escapeHtml(u.premium.giftedBy || '—')}</td>
        </tr>
      `;
    })
    .join('');

  // Espace Créateur
  const isCreator = activeUser.role === 'creator';
  document.getElementById('creatorLockedNotice').classList.toggle('hidden', isCreator);
  document.getElementById('creatorWorkspace').classList.toggle('hidden', !isCreator);

  const membersOnly = state.users.filter((u) => u.role !== 'creator');
  const targetSelect = document.getElementById('targetMemberSelect');
  const quickList = document.getElementById('creatorQuickActions');

  if (membersOnly.length === 0) {
    targetSelect.innerHTML = `<option value="">Aucun membre disponible — clique sur + Membre</option>`;
    targetSelect.disabled = true;
    quickList.innerHTML = `<p style="color:var(--text-muted)">Aucun membre enregistré pour le moment.</p>`;
  } else {
    targetSelect.disabled = false;
    const prevSelected = targetSelect.value;
    targetSelect.innerHTML = membersOnly
      .map((u) => {
        const statusLabel = isUserPremium(u) ? 'Déjà Premium' : 'Standard';
        return `<option value="${escapeHtml(u.id)}">${escapeHtml(u.name)} (${statusLabel})</option>`;
      })
      .join('');
    if (membersOnly.some((m) => m.id === prevSelected)) {
      targetSelect.value = prevSelected;
    }

    quickList.innerHTML = membersOnly
      .map((u) => {
        const prem = isUserPremium(u);
        return `
          <div class="quick-item" data-user-id="${escapeHtml(u.id)}">
            <div>
              <strong>${escapeHtml(u.name)}</strong><br>
              <small style="color:var(--text-muted)">${escapeHtml(prem ? formatExpiry(u) : 'Compte Standard')}</small>
            </div>
            <div class="quick-actions">
              <button type="button" class="btn btn-primary btn-sm action-extend">+30j</button>
              ${prem ? '<button type="button" class="btn btn-danger-outline btn-sm action-revoke">Révoquer</button>' : ''}
            </div>
          </div>
        `;
      })
      .join('');
  }

  // Avantages VIP
  document.getElementById('perksLockedOverlay').classList.toggle('hidden', premiumActive);
  document.getElementById('perksUnlockedContent').classList.toggle('hidden', !premiumActive);
  document.getElementById('vipTokenDisplay').textContent = activeUser.prefs.token || 'Aucun jeton généré';

  document.querySelectorAll('.badge-opt').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.badge === activeUser.prefs.badge);
  });

  // Historique
  const historyList = document.getElementById('historyList');
  if (state.history.length === 0) {
    historyList.innerHTML = `<li>Aucun événement enregistré pour le moment.</li>`;
  } else {
    historyList.innerHTML = state.history
      .map((h) => `<li><strong>[${escapeHtml(h.date)}]</strong> ${escapeHtml(h.text)}</li>`)
      .join('');
  }
}

// Configuration du bot (Standard)
document.getElementById('botConfigForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const user = getActiveUser();
  state.botConfig.name = document.getElementById('botNameInput').value.trim() || 'PurpleBot';
  state.botConfig.prefix = document.getElementById('botPrefixInput').value.trim() || '+';
  state.botConfig.welcomeMessage = document.getElementById('welcomeMsgInput').value.trim();
  state.botConfig.ticketTitle = document.getElementById('ticketTitleInput').value.trim() || 'Tickets';

  addHistory(`${user.name} a mis à jour la configuration du bot (${state.botConfig.name}).`);
  saveState();
  renderAll();
});

// Ajout / suppression de commandes avec quota Standard (5 max) vs Premium (illimité)
document.getElementById('addCommandForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const user = getActiveUser();
  const prem = isUserPremium(user);
  const alertBox = document.getElementById('cmdQuotaAlert');

  if (!prem && state.commands.length >= STANDARD_MAX_COMMANDS) {
    alertBox.classList.remove('hidden');
    alertBox.textContent = `Limite Standard atteinte (${STANDARD_MAX_COMMANDS} commandes). Passe en Premium pour créer des commandes illimitées !`;
    return;
  }
  alertBox.classList.add('hidden');

  const rawName = document.getElementById('newCmdName').value.trim().replace(/^[+!$/]+/, '').toLowerCase();
  const reply = document.getElementById('newCmdReply').value.trim();
  if (!rawName || !reply) return;

  state.commands.push({
    id: `cmd_${Date.now()}`,
    name: rawName,
    reply,
    vipOnly: false
  });

  document.getElementById('newCmdName').value = '';
  document.getElementById('newCmdReply').value = '';
  addHistory(`${user.name} a ajouté la commande ${state.botConfig.prefix}${rawName}.`);
  saveState();
  renderAll();
});

document.getElementById('commandsList').addEventListener('click', (e) => {
  const btn = e.target.closest('.delete-cmd');
  if (!btn) return;
  const item = btn.closest('.quick-item');
  const cmdId = item?.dataset.cmdId;
  state.commands = state.commands.filter((c) => c.id !== cmdId);
  document.getElementById('cmdQuotaAlert').classList.add('hidden');
  saveState();
  renderAll();
});

// Simulateur de commandes
document.getElementById('chatSimForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const input = document.getElementById('chatInput');
  const raw = input.value.trim();
  if (!raw) return;

  const user = getActiveUser();
  const prem = isUserPremium(user);
  const prefix = state.botConfig.prefix;
  state.chatMessages.push({ author: user.name, text: raw });

  if (raw.startsWith(prefix)) {
    const cmdName = raw.slice(prefix.length).trim().split(/\s+/)[0].toLowerCase();
    if (cmdName === 'premium') {
      state.chatMessages.push({
        author: state.botConfig.name,
        text: prem
          ? `Statut Premium ACTIF pour ${user.name} (${formatExpiry(user)}).`
          : `Statut Standard pour ${user.name}. Demande au créateur pour obtenir le Premium.`
      });
    } else {
      const found = state.commands.find((c) => c.name === cmdName);
      if (!found) {
        state.chatMessages.push({
          author: state.botConfig.name,
          text: `Commande inconnue : ${prefix}${cmdName}`
        });
      } else if (found.vipOnly && !prem) {
        state.chatMessages.push({
          author: state.botConfig.name,
          text: `🔒 La commande ${prefix}${found.name} est réservée aux membres Premium.`
        });
      } else {
        state.chatMessages.push({
          author: state.botConfig.name,
          text: found.reply
        });
      }
    }
  }

  input.value = '';
  saveState();
  renderStudioBase();
});

// Actions Outils Bot Premium
document.getElementById('btnSaveAccentColor').addEventListener('click', () => {
  const user = getActiveUser();
  if (!isUserPremium(user)) return;
  state.botConfig.v2AccentColor = document.getElementById('v2AccentColorInput').value;
  addHistory(`${user.name} a modifié la couleur Components V2 (${state.botConfig.v2AccentColor}).`);
  saveState();
  renderAll();
});

document.getElementById('vipModulesList').addEventListener('click', (e) => {
  const btn = e.target.closest('.toggle-vip-module');
  if (!btn) return;
  const user = getActiveUser();
  if (!isUserPremium(user)) return;
  const item = btn.closest('.quick-item');
  const key = item?.dataset.moduleKey;
  if (!key || !(key in state.vipModules)) return;

  state.vipModules[key] = !state.vipModules[key];
  saveState();
  renderVipTools();
});

document.getElementById('scheduledMsgForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const user = getActiveUser();
  if (!isUserPremium(user)) return;

  const channel = document.getElementById('schedChannelInput').value.trim();
  const interval = document.getElementById('schedIntervalSelect').value;
  const content = document.getElementById('schedContentInput').value.trim();
  if (!channel || !content) return;

  state.scheduledMessages.push({
    id: `sched_${Date.now()}`,
    channel: channel.startsWith('#') ? channel : `#${channel}`,
    interval,
    content
  });

  document.getElementById('schedChannelInput').value = '';
  document.getElementById('schedContentInput').value = '';
  addHistory(`${user.name} a programmé une annonce automatique (${interval}).`);
  saveState();
  renderAll();
});

document.getElementById('scheduledList').addEventListener('click', (e) => {
  const btn = e.target.closest('.delete-sched');
  if (!btn) return;
  const user = getActiveUser();
  if (!isUserPremium(user)) return;
  const item = btn.closest('.quick-item');
  const id = item?.dataset.schedId;
  state.scheduledMessages = state.scheduledMessages.filter((s) => s.id !== id);
  saveState();
  renderVipTools();
});

document.getElementById('btnGenerateExport').addEventListener('click', () => {
  const user = getActiveUser();
  if (!isUserPremium(user)) return;
  const payload = {
    exportedBy: user.name,
    exportedAt: new Date().toISOString(),
    botConfig: state.botConfig,
    vipModules: state.vipModules,
    commands: state.commands,
    scheduledMessages: state.scheduledMessages
  };
  document.getElementById('exportJsonPreview').textContent = JSON.stringify(payload, null, 2);
});

// Gestion Créateur (Cadeaux, prolongations, révocations)
function extendMember(userId, days) {
  const creator = getActiveUser();
  if (creator.role !== 'creator') return;
  const target = state.users.find((u) => u.id === userId);
  if (!target) return;

  const base = (isUserPremium(target) && target.premium.expiresAt) ? target.premium.expiresAt : Date.now();
  target.premium.active = true;
  target.premium.expiresAt = base + days * DAY_MS;
  target.premium.giftedBy = creator.name;
  target.premium.seenBanner = false;

  addHistory(`${creator.name} a prolongé le Premium de ${target.name} de +${days} jours.`);
  saveState();
  renderAll();
}

function revokeMember(userId) {
  const creator = getActiveUser();
  if (creator.role !== 'creator') return;
  const target = state.users.find((u) => u.id === userId);
  if (!target) return;

  target.premium.active = false;
  target.premium.expiresAt = null;
  target.prefs.theme = 'default';

  addHistory(`${creator.name} a révoqué le Premium de ${target.name}.`);
  saveState();
  renderAll();
}

document.getElementById('creatorQuickActions').addEventListener('click', (e) => {
  const item = e.target.closest('.quick-item');
  if (!item) return;
  const userId = item.dataset.userId;
  if (e.target.closest('.action-extend')) {
    extendMember(userId, 30);
  } else if (e.target.closest('.action-revoke')) {
    revokeMember(userId);
  }
});

document.getElementById('activeUserSelect').addEventListener('change', (e) => {
  state.activeUserId = e.target.value;
  document.getElementById('cmdQuotaAlert').classList.add('hidden');
  saveState();
  renderAll();
});

document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
    document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
    btn.classList.add('active');
    const panel = document.getElementById(`tab-${btn.dataset.tab}`);
    if (panel) panel.classList.add('active');
  });
});

document.getElementById('giftForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const creator = getActiveUser();
  if (creator.role !== 'creator') return;

  const targetId = document.getElementById('targetMemberSelect').value;
  const durationVal = document.getElementById('durationSelect').value;
  const message = document.getElementById('giftMessageInput').value.trim();
  const target = state.users.find((u) => u.id === targetId);
  if (!target) return;

  const expiresAt = durationVal === 'perm' ? null : Date.now() + Number(durationVal) * DAY_MS;
  const label = durationVal === 'perm' ? 'Permanent' : `${durationVal} jours`;

  target.premium = {
    active: true,
    expiresAt,
    giftedBy: creator.name,
    message,
    seenBanner: false
  };

  addHistory(`${creator.name} a offert le Premium (${label}) à ${target.name}${message ? ` — « ${message} »` : ''}.`);
  document.getElementById('giftMessageInput').value = '';
  saveState();
  renderAll();
});

document.querySelectorAll('.theme-choice').forEach((btn) => {
  btn.addEventListener('click', () => {
    const user = getActiveUser();
    if (!isUserPremium(user)) return;
    user.prefs.theme = btn.dataset.setTheme;
    saveState();
    renderAll();
  });
});

document.querySelectorAll('.badge-opt').forEach((btn) => {
  btn.addEventListener('click', () => {
    const user = getActiveUser();
    if (!isUserPremium(user)) return;
    user.prefs.badge = btn.dataset.badge;
    saveState();
    renderAll();
  });
});

document.getElementById('btnGenerateToken').addEventListener('click', () => {
  const user = getActiveUser();
  if (!isUserPremium(user)) return;
  const rand = () => Math.random().toString(36).substring(2, 6).toUpperCase();
  const cleanPrefix = (user.name.replace(/[^a-zA-Z]/g, '').toUpperCase() || 'VIP').slice(0, 4).padEnd(4, 'X');
  user.prefs.token = `VIP-${cleanPrefix}-${rand()}-${rand()}`;
  saveState();
  renderAll();
});

// Modale ajout membre
const modal = document.getElementById('addMemberModal');
const newMemberInput = document.getElementById('newMemberName');

function openMemberModal() {
  modal.classList.remove('hidden');
  newMemberInput.focus();
}

function closeMemberModal() {
  modal.classList.add('hidden');
  newMemberInput.value = '';
}

document.getElementById('btnOpenAddMember').addEventListener('click', openMemberModal);
document.getElementById('btnCloseModal').addEventListener('click', closeMemberModal);

modal.addEventListener('click', (e) => {
  if (e.target === modal) closeMemberModal();
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !modal.classList.contains('hidden')) {
    closeMemberModal();
  }
});

document.getElementById('addMemberForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const name = newMemberInput.value.trim();
  if (!name) return;

  const newUser = {
    id: `u_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
    name,
    role: 'member',
    premium: { active: false, expiresAt: null, giftedBy: null, message: '', seenBanner: true },
    prefs: { theme: 'default', badge: '⭐', token: '' }
  };

  state.users.push(newUser);
  state.activeUserId = newUser.id;
  addHistory(`Nouveau membre créé : ${name}.`);
  closeMemberModal();
  saveState();
  renderAll();
});

document.getElementById('btnResetDemo').addEventListener('click', () => {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore
  }
  state = createInitialState();
  saveState();
  renderAll();
});

renderAll();
