// ==UserScript==
// @name         AXUS AI
// @namespace    http://tampermonkey.net/
// @version      4.0
// @description  AXUS AI : Instagram (Abonnement) uniquement + panneau flottant futuriste + solde temps réel.
// @author       Vous & Grok
// @match        https://pr.social/tasks*
// @match        https://www.instagram.com/*
// @match        about:blank
// @grant        GM_openInTab
// @grant        GM_setValue
// @grant        GM_getValue
// @grant        GM_addValueChangeListener
// @grant        window.close
// @run-at       document-start
// ==/UserScript==

(function() {
    'use strict';

    // ═══════════════════════════════════════════════════════════════
    // SÉCURITÉ ANTI-ONGLET ABOUT:BLANK OUVERT PAR LE BOT
    // ═══════════════════════════════════════════════════════════════
    if (window.location.href === 'about:blank') {
        let openedByBot = false;
        try {
            const lastOpen = typeof GM_getValue === 'function' ? GM_getValue('bot_social_opened_at', 0) : 0;
            if (Date.now() - lastOpen < 20000) openedByBot = true;
        } catch (e) {}

        if (openedByBot || window.opener) {
            try {
                if (typeof GM_setValue === 'function') GM_setValue('bot_social_action_done', Date.now());
            } catch (e) {}
            try { window.close(); } catch (e) {}
            setInterval(() => { try { window.close(); } catch (e) {} }, 300);
        }
        return;
    }

    const randInt = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
    const sleep = (ms) => new Promise(r => setTimeout(r, ms));
    const fastText = (el) => (el && el.textContent ? el.textContent : '');

    // ═══════════════════════════════════════════════════════════════
    // PARTIE 1 : INSTAGRAM (FILTRE MÉDIA SÛR & ABONNEMENT FIABLE)
    // ═══════════════════════════════════════════════════════════════
    if (window.location.hostname.includes('instagram.com')) {
        const BLOCKED_TAGS = new Set(['IMG', 'VIDEO', 'SOURCE', 'PICTURE']);
        const HEAVY_MEDIA_ATTR = /^(src|srcset|poster|data-src|data-srcset)$/i;

        const isHeavyMediaUrl = (u) => {
            if (!u) return false;
            const s = String(u);
            if (/\/api\/|\/graphql|\/ajax\/|\/logging\/|\.js(\?|$)|\.css(\?|$)/i.test(s)) return false;
            return /^blob:/i.test(s)
                || /\.(jpe?g|png|gif|webp|avif|mp4|webm|m4v|mov|avi|mkv|mp3|wav|ogg|m3u8|mpd)(\?|$)/i.test(s);
        };

        try {
            const origSetAttribute = Element.prototype.setAttribute;
            Element.prototype.setAttribute = function(name, value) {
                if (BLOCKED_TAGS.has(this.tagName) && HEAVY_MEDIA_ATTR.test(name)) return;
                return origSetAttribute.call(this, name, value);
            };

            Object.defineProperty(HTMLImageElement.prototype, 'src', {
                set() {}, get() { return ''; }, configurable: true
            });
            Object.defineProperty(HTMLMediaElement.prototype, 'src', {
                set() {}, get() { return ''; }, configurable: true
            });
            HTMLMediaElement.prototype.play = () => Promise.resolve();
            HTMLMediaElement.prototype.load = () => {};

            if (typeof window.fetch === 'function') {
                const origFetch = window.fetch;
                window.fetch = function(input) {
                    const url = typeof input === 'string' ? input : (input && input.url);
                    if (isHeavyMediaUrl(url)) {
                        return Promise.resolve(new Response('', { status: 204, statusText: 'No Content' }));
                    }
                    return origFetch.apply(this, arguments);
                };
            }

            if (typeof XMLHttpRequest !== 'undefined') {
                const origXhrOpen = XMLHttpRequest.prototype.open;
                XMLHttpRequest.prototype.open = function(_method, url) {
                    this._blockedHeavyMedia = isHeavyMediaUrl(url);
                    return origXhrOpen.apply(this, arguments);
                };
                const origXhrSend = XMLHttpRequest.prototype.send;
                XMLHttpRequest.prototype.send = function() {
                    if (this._blockedHeavyMedia) return;
                    return origXhrSend.apply(this, arguments);
                };
            }
        } catch (e) {}

        function injectIgCss() {
            if (document.getElementById('bot-ig-block-css')) return;
            const root = document.head || document.documentElement;
            if (!root) return;
            const css = document.createElement('style');
            css.id = 'bot-ig-block-css';
            css.textContent = `
                img, video, picture, source, canvas, [style*="background-image"] {
                    display: none !important;
                    visibility: hidden !important;
                    width: 0 !important;
                    height: 0 !important;
                    background-image: none !important;
                }
            `;
            root.appendChild(css);
        }

        injectIgCss();
        document.addEventListener('DOMContentLoaded', injectIgCss, { once: true });

        let igTabClosed = false;

        function closeInstagramTab() {
            if (igTabClosed) return;
            igTabClosed = true;

            try {
                if (typeof GM_setValue === 'function') GM_setValue('bot_social_action_done', Date.now());
            } catch (e) {}

            try { window.close(); } catch (e) {}

            let retries = 0;
            const closeTimer = setInterval(() => {
                retries++;
                try { window.close(); } catch (e) {}
                if (retries >= 12) clearInterval(closeTimer);
            }, 250);
        }

        function triggerFollowClick(el) {
            if (!el) return;
            try { el.scrollIntoView({ block: 'center', inline: 'nearest' }); } catch (e) {}
            try { el.focus(); } catch (e) {}
            ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click'].forEach(type => {
                try {
                    el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, view: window }));
                } catch (e) {}
            });
            try { el.click(); } catch (e) {}
        }

        const isFollowedText = (str) => /^(abonné\(e\)|abonnée|abonné|following|requested|demandé)$/i.test((str || '').trim());
        const isFollowText = (str) => /^(suivre|follow|s'abonner)$/i.test((str || '').trim());

        function isAlreadyFollowedOrUnavailable() {
            const btns = document.querySelectorAll('main button, main div[role="button"], header button, header div[role="button"]');
            for (const b of btns) {
                if (!b.closest('[role="dialog"]') && isFollowedText(fastText(b))) return 'ALREADY_FOLLOWED';
            }
            const txt = fastText(document.body).toLowerCase();
            if (/cette page n’est malheureusement pas disponible|sorry, this page isn't available|se connecter à instagram|log in to instagram/i.test(txt)) {
                return 'UNAVAILABLE';
            }
            return null;
        }

        function findFollowTarget() {
            const candidates = document.querySelectorAll('main button, main div[role="button"], header button, header div[role="button"]');
            for (const el of candidates) {
                if (el.closest('[role="dialog"]')) continue;
                const rawText = fastText(el).trim();
                if (rawText.length > 25 || !isFollowText(rawText)) continue;
                const clickable = el.closest('button, [role="button"], a[role="button"]') || el;
                if (!clickable.disabled && clickable.getAttribute('aria-disabled') !== 'true') return clickable;
            }
            return null;
        }

        async function waitForFollowButton(maxMs = 6000) {
            const start = Date.now();
            while (Date.now() - start < maxMs) {
                const btn = findFollowTarget();
                if (btn) return btn;
                if (isAlreadyFollowedOrUnavailable()) return 'SKIP';
                await sleep(350);
            }
            return null;
        }

        async function waitUntilFollowedConfirmed(btn, maxMs = 4500) {
            const start = Date.now();
            let stableHits = 0;
            while (Date.now() - start < maxMs) {
                const btnTxt = fastText(btn).trim();
                const btnConfirmed = isFollowedText(btnTxt);
                const anyFollowed = [...document.querySelectorAll('main button, main div[role="button"], header button, header div[role="button"]')]
                    .some(el => !el.closest('[role="dialog"]') && isFollowedText(fastText(el)));
                const stillFollowBtn = findFollowTarget();

                if ((btnConfirmed || anyFollowed) && !stillFollowBtn) {
                    stableHits++;
                    if (stableHits >= 2) return true;
                } else {
                    stableHits = 0;
                }
                await sleep(350);
            }
            return false;
        }

        async function processInstagram() {
            injectIgCss();
            await sleep(randInt(800, 1300));

            const followBtn = await waitForFollowButton(6000);
            if (followBtn === 'SKIP') {
                await sleep(randInt(300, 500));
                closeInstagramTab();
                return;
            }
            if (followBtn) {
                await sleep(randInt(400, 750));
                triggerFollowClick(followBtn);
                const confirmed = await waitUntilFollowedConfirmed(followBtn, 4500);
                await sleep(confirmed ? randInt(1200, 1800) : randInt(1800, 2500));
                closeInstagramTab();
                return;
            }
            await sleep(randInt(400, 700));
            closeInstagramTab();
        }

        if (document.readyState === 'complete' || document.readyState === 'interactive') {
            processInstagram();
        } else {
            window.addEventListener('DOMContentLoaded', processInstagram, { once: true });
        }
        return;
    }

    // ═══════════════════════════════════════════════════════════════
    // PARTIE 2 : AXUS AI (INSTAGRAM UNIQUEMENT)
    // ═══════════════════════════════════════════════════════════════
    if (window.location.hostname.includes('pr.social')) {

        const START_DELAY_MS        = 3000;
        const OPEN_SUB_DELAY_MS     = 3000;
        const CLICK_START_DELAY_MS  = 3000;
        const FETCH_LINK_DELAY_MS   = 3000;
        const EXTERNAL_ACTION_MS    = 11000;
        const CLICK_VERIFY_DELAY_MS = 3000;

        const BATCH_TASKS_LIMIT     = 10;
        const BATCH_PAUSE_MS        = 300000;

        const VERIFY_WAIT_MIN       = 3000;
        const VERIFY_WAIT_MAX       = 3000;
        const FULL_PLACES_WAIT_MIN  = 2800;
        const FULL_PLACES_WAIT_MAX  = 3200;
        const STEP_MIN              = 2800;
        const STEP_MAX              = 3200;
        const STEP_WATCHDOG_MS      = 240000;
        const FAILED_TTL_MS         = 86400000;
        const MAX_EMPTY_CHECKS      = 3;

        ['botTurbo', 'botAutoRestart', 'botAutoRestartPaused'].forEach(k => localStorage.removeItem(k));

        let isRunning = false;
        let isPaused = false;
        let runSessionId = 0;
        let currentStepDetail = "En attente de démarrage";
        let currentCountdown = "";

        let tasksDone = 0;
        let currentBalance = 0;
        let sessionGained = 0;
        let failedTasks = {};
        let reusableSocialTab = null;
        let lastSocialActionDoneAt = 0;
        let gainHistory = [0]; // points for the mini chart (starts at 0)
        let currentDayKey = "";

        const isActiveSession = (sid) => isRunning && sid === runSessionId;

        // Jour AXUS = de 06:00 à 05:59 (heure Madagascar / Indian/Antananarivo)
        function getMadagascarNowParts() {
            try {
                const fmt = new Intl.DateTimeFormat('en-GB', {
                    timeZone: 'Indian/Antananarivo',
                    year: 'numeric', month: '2-digit', day: '2-digit',
                    hour: '2-digit', minute: '2-digit', hour12: false
                });
                const parts = fmt.formatToParts(new Date());
                const get = (type) => parts.find(p => p.type === type)?.value || '00';
                return {
                    year: get('year'),
                    month: get('month'),
                    day: get('day'),
                    hour: parseInt(get('hour'), 10) || 0,
                    minute: parseInt(get('minute'), 10) || 0
                };
            } catch (e) {
                const d = new Date();
                // fallback UTC+3
                const utc = d.getTime() + (d.getTimezoneOffset() * 60000);
                const mad = new Date(utc + 3 * 3600000);
                return {
                    year: String(mad.getFullYear()),
                    month: String(mad.getMonth() + 1).padStart(2, '0'),
                    day: String(mad.getDate()).padStart(2, '0'),
                    hour: mad.getHours(),
                    minute: mad.getMinutes()
                };
            }
        }

        // Clé du jour : si avant 6h → jour précédent
        function getAxusDayKey() {
            const p = getMadagascarNowParts();
            let y = parseInt(p.year, 10);
            let m = parseInt(p.month, 10);
            let d = parseInt(p.day, 10);
            if (p.hour < 6) {
                // reculer d'un jour
                const dt = new Date(Date.UTC(y, m - 1, d));
                dt.setUTCDate(dt.getUTCDate() - 1);
                y = dt.getUTCFullYear();
                m = dt.getUTCMonth() + 1;
                d = dt.getUTCDate();
            }
            return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        }

        function loadDailyStats() {
            currentDayKey = getAxusDayKey();
            try {
                const raw = localStorage.getItem('axusDailyStats');
                if (raw) {
                    const data = JSON.parse(raw);
                    if (data && data.dayKey === currentDayKey) {
                        tasksDone = Number(data.tasksDone) || 0;
                        sessionGained = Number(data.sessionGained) || 0;
                        gainHistory = Array.isArray(data.gainHistory) && data.gainHistory.length
                            ? data.gainHistory
                            : [0];
                        return;
                    }
                }
            } catch (e) {}
            // Nouveau jour → compteurs à zéro
            tasksDone = 0;
            sessionGained = 0;
            gainHistory = [0];
            saveDailyStats();
        }

        function saveDailyStats() {
            try {
                localStorage.setItem('axusDailyStats', JSON.stringify({
                    dayKey: currentDayKey || getAxusDayKey(),
                    tasksDone,
                    sessionGained,
                    gainHistory
                }));
            } catch (e) {}
        }

        function ensureCurrentDay() {
            const key = getAxusDayKey();
            if (key !== currentDayKey) {
                currentDayKey = key;
                tasksDone = 0;
                sessionGained = 0;
                gainHistory = [0];
                saveDailyStats();
                if (window.updateHUD) window.updateHUD();
            }
        }

        try {
            if (typeof GM_addValueChangeListener === 'function') {
                GM_addValueChangeListener('bot_social_action_done', (_name, _oldVal, newVal) => {
                    if (!isRunning) return;
                    if (typeof newVal === 'number' && newVal > lastSocialActionDoneAt) {
                        lastSocialActionDoneAt = newVal;
                        parkOrCloseSocialTab(false);
                        setTimeout(() => { if (isRunning) parkOrCloseSocialTab(false); }, 300);
                    }
                });
            }
        } catch (e) {}

        function detectSupportedTaskType(rawTxt) {
            const txt = (rawTxt || '').toLowerCase();
            if (/commentaire|capture|telegram|youtube|facebook|twitter|vk|tiktok/i.test(txt)) return null;

            if (/(?:abonnement|s'abonner)\s+sur\s+instagram/i.test(txt) && !/j['’']aime/i.test(txt)) {
                return { platform: 'IG', action: 'FOLLOW', label: 'Abo IG' };
            }
            return null;
        }

        function openOrReuseSocialTab(url) {
            if (reusableSocialTab && !reusableSocialTab.closed) {
                try {
                    reusableSocialTab.location.replace(url);
                    try { window.focus(); } catch (e) {}
                    return reusableSocialTab;
                } catch (e) {
                    try { reusableSocialTab.close(); } catch (_err) {}
                    reusableSocialTab = null;
                }
            }
            reusableSocialTab = GM_openInTab(url, { active: false, insert: true, setParent: true });
            try { window.focus(); } catch (e) {}
            return reusableSocialTab;
        }

        function parkOrCloseSocialTab(forceClose) {
            try { window.focus(); } catch (e) {}
            if (!reusableSocialTab) return;
            if (reusableSocialTab.closed) {
                reusableSocialTab = null;
                return;
            }
            if (forceClose) {
                const ref = reusableSocialTab;
                reusableSocialTab = null;
                try { ref.close(); } catch (e) {}
                return;
            }
            try {
                reusableSocialTab.location.replace('about:blank');
            } catch (e) {}
        }

        function readBalance() {
            // Priorité : "Aujourd'hui $X.XX" sur le dashboard pr.social
            const bodyTxt = fastText(document.body).replace(/\s+/g, ' ');
            const patterns = [
                /Aujourd['’']hui\s*[:\-]?\s*\$?\s*([\d]+[.,]\d{1,4})/i,
                /Today\s*[:\-]?\s*\$?\s*([\d]+[.,]\d{1,4})/i,
                /earned\s*today\s*[:\-]?\s*\$?\s*([\d]+[.,]\d{1,4})/i,
                /solde\s*[:\-]?\s*\$?\s*([\d]+[.,]\d{1,4})/i
            ];
            for (const re of patterns) {
                const m = bodyTxt.match(re);
                if (m) {
                    const parsed = parseFloat(m[1].replace(',', '.'));
                    if (Number.isFinite(parsed) && parsed >= 0) return parsed;
                }
            }
            // Dernier recours : premier montant $X.XX raisonnable (0.00 à 999.99)
            const all = [...bodyTxt.matchAll(/\$\s*([\d]+[.,]\d{1,4})/g)];
            for (const m of all) {
                const parsed = parseFloat(m[1].replace(',', '.'));
                if (Number.isFinite(parsed) && parsed >= 0 && parsed < 1000) return parsed;
            }
            return currentBalance;
        }

        // Extrait le paiement affiché sur une tâche / modale (ex: $0.002, 0,003 $, +$0.01)
        function parseRewardAmount(text) {
            if (!text) return 0;
            const t = String(text).replace(/\s+/g, ' ');
            const patterns = [
                /\+\s*\$\s*([\d]+[.,]\d{1,4})/,
                /\$\s*([\d]+[.,]\d{1,4})\s*(?:par|\/|each|task)?/i,
                /([\d]+[.,]\d{1,4})\s*\$/,
                /récompense\s*[:\-]?\s*\$?\s*([\d]+[.,]\d{1,4})/i,
                /reward\s*[:\-]?\s*\$?\s*([\d]+[.,]\d{1,4})/i,
                /prix\s*[:\-]?\s*\$?\s*([\d]+[.,]\d{1,4})/i
            ];
            for (const re of patterns) {
                const m = t.match(re);
                if (m) {
                    const v = parseFloat(m[1].replace(',', '.'));
                    // récompense typique pr.social : très petite
                    if (Number.isFinite(v) && v > 0 && v <= 5) return v;
                }
            }
            return 0;
        }

        function readRewardFromScope(scope) {
            const root = scope || getActiveModalScope() || document.body;
            return parseRewardAmount(fastText(root));
        }

        function saveStats() {
            saveDailyStats();
        }

        function clearBlacklistAndStats() {
            tasksDone = 0;
            sessionGained = 0;
            gainHistory = [0];
            failedTasks = {};
            localStorage.removeItem('failedTasks');
            saveDailyStats();
            currentBalance = readBalance();
            currentStepDetail = isRunning ? "Compteur & liste noire réinitialisés" : "En attente de démarrage";
            currentCountdown = "";
            if (window.updateHUD) window.updateHUD();
        }

        function resetBotDisplayOnOpen() {
            failedTasks = {};
            currentStepDetail = "En attente de démarrage";
            currentCountdown = "";
            ['botTasksDoneTotal', 'botTasksFailedTotal', 'botVerifiedGainTotal', 'botBalanceHistory', 'failedTasks']
                .forEach(k => localStorage.removeItem(k));
            loadDailyStats(); // charge le jour en cours (ou zéro si nouveau jour)
            currentBalance = readBalance();
        }

        resetBotDisplayOnOpen();

        // Vérifie le changement de jour toutes les 30 s (reset auto à 6h Madagascar)
        setInterval(() => {
            ensureCurrentDay();
        }, 30000);

        const verifyWait = () => randInt(VERIFY_WAIT_MIN, VERIFY_WAIT_MAX);
        const fullPlacesWait = () => randInt(FULL_PLACES_WAIT_MIN, FULL_PLACES_WAIT_MAX);
        const stepWait = () => randInt(STEP_MIN, STEP_MAX);

        function setStep(detailText, countdownText) {
            currentStepDetail = detailText || currentStepDetail;
            currentCountdown = countdownText || "";
            if (window.updateHUD) window.updateHUD();
        }

        function pushGainPoint(value) {
            gainHistory.push(value);
            if (gainHistory.length > 12) gainHistory.shift();
        }

        // Compte UNIQUEMENT une tâche vraiment payée / validée
        // - priorité : hausse réelle du solde "Aujourd'hui"
        // - sinon : récompense lue sur la tâche si validation claire sans erreur
        function recordPaidTask(balanceBeforeTask, expectedReward) {
            ensureCurrentDay();
            const latestBal = readBalance();
            let paidAmount = 0;

            if (Number.isFinite(latestBal) && latestBal > balanceBeforeTask + 0.00001) {
                paidAmount = latestBal - balanceBeforeTask;
            } else if (Number.isFinite(latestBal) && latestBal > currentBalance + 0.00001) {
                paidAmount = latestBal - currentBalance;
            } else if (expectedReward > 0) {
                // solde pas encore mis à jour → on prend le prix de la tâche
                paidAmount = expectedReward;
            }

            if (paidAmount <= 0) {
                if (Number.isFinite(latestBal) && latestBal > currentBalance) currentBalance = latestBal;
                return false;
            }

            // Arrondi propre (évite 0.001999…)
            paidAmount = Math.round(paidAmount * 10000) / 10000;
            sessionGained = Math.round((sessionGained + paidAmount) * 10000) / 10000;
            tasksDone++;
            if (Number.isFinite(latestBal) && latestBal >= currentBalance) {
                currentBalance = latestBal;
            } else {
                currentBalance = Math.round((currentBalance + paidAmount) * 10000) / 10000;
            }
            pushGainPoint(sessionGained);
            saveStats();
            if (window.updateHUD) window.updateHUD();
            return true;
        }

        function pruneFailedTasks(obj) {
            const now = Date.now();
            const cleaned = {};
            if (!obj || typeof obj !== 'object') return cleaned;
            for (const key of Object.keys(obj)) {
                if (key.endsWith('_time')) continue;
                const ts = obj[key + '_time'] || 0;
                if (now - ts < FAILED_TTL_MS && obj[key] > 0) {
                    cleaned[key] = obj[key];
                    cleaned[key + '_time'] = ts;
                }
            }
            return cleaned;
        }

        function markTaskAsFailed(taskName) {
            failedTasks = pruneFailedTasks(failedTasks);
            const cleanName = (taskName || 'task').replace(/[^a-zA-Z0-9]/g, '_').slice(0, 60);
            failedTasks[cleanName] = (failedTasks[cleanName] || 0) + 1;
            failedTasks[cleanName + '_time'] = Date.now();
            localStorage.setItem('failedTasks', JSON.stringify(failedTasks));
        }

        function isTaskBlacklisted(taskName) {
            const cleanName = (taskName || 'task').replace(/[^a-zA-Z0-9]/g, '_').slice(0, 60);
            return (failedTasks[cleanName] || 0) >= 2 && (Date.now() - (failedTasks[cleanName + '_time'] || 0)) < 3600000;
        }

        function detectHourlyLimitBan() {
            const bodyText = fastText(document.body).replace(/\s+/g, ' ');
            if (!/limite horaire atteinte|une pause pour protéger vos comptes|hourly limit/i.test(bodyText)) return null;

            const minMatch = bodyText.match(/(?:limite horaire atteinte[^0-9]{0,40}|protéger vos comptes[^0-9]{0,60})(\d+)\s*min/i) || bodyText.match(/(\d+)\s*min\b/i);
            const secMatch = bodyText.match(/(?:limite horaire atteinte[^0-9]{0,40}|protéger vos comptes[^0-9]{0,60})(\d+)\s*s(?:ec)?\b/i) || bodyText.match(/(\d+)\s*s(?:ec)?\b/i);

            if (minMatch) return Math.max(15000, parseInt(minMatch[1], 10) * 60000);
            if (secMatch) return Math.max(10000, parseInt(secMatch[1], 10) * 1000);
            return 60000;
        }

        async function waitOutHourlyLimit(initialMs, sid) {
            const endAt = Date.now() + initialMs;
            while (Date.now() < endAt && isActiveSession(sid)) {
                if (isPaused) {
                    setStep("En pause", "");
                    await sleep(1000);
                    continue;
                }
                const liveMs = detectHourlyLimitBan();
                const effectiveEnd = liveMs ? Date.now() + liveMs : endAt;
                const remSec = Math.max(1, Math.ceil((effectiveEnd - Date.now()) / 1000));
                const mins = Math.floor(remSec / 60);
                const secs = remSec % 60;
                const label = mins > 0 ? `${mins}m${String(secs).padStart(2,'0')}s` : `${secs}s`;
                setStep("Limite horaire", label);
                await sleep(1000);
            }
        }

        function isElementVisible(el) {
            if (!el) return false;
            const rect = el.getBoundingClientRect();
            return rect.width > 0 && rect.height > 0;
        }

        function getActiveModalScope() {
            const panels = [...document.querySelectorAll('.tk-m, [role="dialog"], div[class*="modal"], div[class*="sheet"], div[class*="drawer"], div[class*="popup"], div[class*="bottom"]')];
            for (let i = panels.length - 1; i >= 0; i--) {
                const el = panels[i];
                if (el.id === 'axus-panel' || el.closest('#axus-panel') || el.id === 'axus-mini' || el.closest('#axus-mini') || !isElementVisible(el)) continue;
                const txt = fastText(el).toLowerCase();
                if (/abonnement sur|s'abonner sur|toutes les places sont prises|tâche suivante|en vérification|commencer|vérifier mon abonnement|vérifier|capture d'écran|annuler la tâche/i.test(txt)) {
                    return el;
                }
            }
            return null;
        }

        async function waitForModalScope(maxMs, sid) {
            const start = Date.now();
            while (Date.now() - start < maxMs && isActiveSession(sid)) {
                const scope = getActiveModalScope();
                if (scope) return scope;
                await sleep(400);
            }
            return null;
        }

        function hasScreenshotRequirement() {
            const scope = getActiveModalScope() || document.body;
            const txt = fastText(scope).replace(/\s+/g, ' ').toLowerCase();
            if (/aucune capture d['’']écran n['’']est nécessaire|pas de capture d['’']écran|sans capture d['’']écran/i.test(txt)) return false;
            return /(?:ajoutez|ajouter|envoyez|envoyer|joignez|joindre|uploadez|uploader)\s+(?:une\s+)?capture d['’']écran|capture d['’']écran\s+(?:requise|obligatoire|demandée)|fausses captures d['’']écran/i.test(txt);
        }

        function clickCancelTaskLink() {
            const scope = getActiveModalScope() || document;
            for (const el of scope.querySelectorAll('a, button, div[role="button"], span')) {
                if (el.closest('#axus-panel') || el.closest('#axus-mini')) continue;
                const t = fastText(el).replace(/\s+/g, ' ').trim();
                if (/^annuler la tâche$/i.test(t)) {
                    (el.closest('a, button, [role="button"]') || el).click();
                    return true;
                }
            }
            return false;
        }

        function clickConfirmCancelButton() {
            const allButtons = [...document.querySelectorAll('button, div[role="button"], a')].filter(el => !el.closest('#axus-panel') && !el.closest('#axus-mini'));
            for (let i = allButtons.length - 1; i >= 0; i--) {
                const el = allButtons[i];
                const t = fastText(el).replace(/\s+/g, ' ').trim();
                if (/^annuler$/i.test(t)) {
                    const target = el.closest('button, [role="button"], a') || el;
                    if (!target.disabled && target.getAttribute('aria-disabled') !== 'true') {
                        target.click();
                        return true;
                    }
                }
            }
            return false;
        }

        function closeModalWithX() {
            const root = getActiveModalScope() || document;
            const closeBtn = root.querySelector('button[data-action="close"]')
                || [...root.querySelectorAll('button, div[role="button"]')].find(b => {
                    if (b.closest('#axus-panel') || b.closest('#axus-mini')) return false;
                    const t = fastText(b).trim();
                    const aria = (b.getAttribute('aria-label') || '').toLowerCase();
                    return /^(×|✕|x)$/i.test(t) || /close|fermer/.test(aria);
                });
            if (closeBtn) { closeBtn.click(); return true; }
            const overlay = document.querySelector('#app > div.ov, div[class*="overlay"]');
            if (overlay) { overlay.click(); return true; }
            return false;
        }

        async function cancelTaskAndConfirm(sid) {
            if (!hasScreenshotRequirement()) return false;
            setStep("Capture requise → Annulation", "03s");
            await sleep(stepWait());
            if (!isActiveSession(sid)) return true;
            if (!clickCancelTaskLink()) {
                closeModalWithX();
                await sleep(stepWait());
                return true;
            }
            const confirmDeadline = Date.now() + 3000;
            while (Date.now() < confirmDeadline && isActiveSession(sid)) {
                await sleep(400);
                if (clickConfirmCancelButton()) {
                    setStep("Annulation confirmée", "03s");
                    await sleep(stepWait());
                    return true;
                }
            }
            closeModalWithX();
            await sleep(stepWait());
            return true;
        }

        function isSupportedModalOpen() {
            const scope = getActiveModalScope();
            if (!scope) return false;
            for (const el of scope.querySelectorAll('h1, h2, h3, h4, div, span')) {
                if (el.closest('#axus-panel') || el.closest('#axus-mini')) continue;
                const t = fastText(el).replace(/\s+/g, ' ').trim();
                if (/^(?:(?:abonnement|s'abonner)\s+sur\s+instagram)$/i.test(t)) return true;
            }
            const fullTxt = fastText(scope).toLowerCase();
            return Boolean(detectSupportedTaskType(fullTxt));
        }

        const isPlacesFull = () => {
            const scope = getActiveModalScope();
            return Boolean(scope && /toutes les places sont prises|dernière place|no places left|places full/i.test(fastText(scope).toLowerCase()));
        };

        const isTaskInVerificationState = () => {
            const scope = getActiveModalScope();
            if (!scope) return false;
            const txt = fastText(scope).toLowerCase();
            return /en vérification|nous vérifions nous-mêmes\. aucune capture d'écran n'est nécessaire/i.test(txt)
                && !/vérifier mon abonnement|vérifier la tâche/i.test(txt);
        };

        async function handleReturnToListViaX(sid) {
            if (await cancelTaskAndConfirm(sid)) return true;
            if (!isPlacesFull() && !isTaskInVerificationState()) return false;
            setStep("Places pleines / Vérif → Fermeture", "03s");
            await sleep(stepWait());
            if (!isActiveSession(sid)) return true;
            closeModalWithX();
            await sleep(stepWait());
            return true;
        }

        function findSocialActionLink() {
            const scope = getActiveModalScope() || document;
            return scope.querySelector('a[data-go="do-open"]')
                || document.querySelector('a[data-go="do-open"]')
                || [...scope.querySelectorAll('a[href*="instagram.com"]')].find(a => !a.closest('#axus-panel') && !a.closest('#axus-mini') && isElementVisible(a));
        }

        async function waitForSocialLink(maxMs, sid) {
            const start = Date.now();
            while (Date.now() - start < maxMs && isActiveSession(sid)) {
                if (hasScreenshotRequirement() || isPlacesFull()) return null;
                const link = findSocialActionLink();
                if (link && link.href) return link;
                await sleep(400);
            }
            return null;
        }

        function cleanDOM() {
            document.querySelectorAll('div[class*="modal"]').forEach(m => {
                if (!m.closest('#axus-panel') && !m.closest('#axus-mini') && (m.style.display === 'none' || m.getAttribute('aria-hidden') === 'true')) m.remove();
            });
        }

        const getTaskScope = () => document.querySelector('#app, main, [class*="tasks"]') || document.body;

        function formatRemainingLabel(remMs) {
            const totalSec = Math.max(0, Math.ceil(remMs / 1000));
            const mins = Math.floor(totalSec / 60);
            const secs = totalSec % 60;
            return mins > 0 ? `${String(mins).padStart(2,'0')}:${String(secs).padStart(2,'0')}` : `00:${String(secs).padStart(2,'0')}`;
        }

        async function countdownWait(totalMs, detailText, sid) {
            const endAt = Date.now() + totalMs;
            let tick = 0;
            while (Date.now() < endAt && isActiveSession(sid)) {
                if (isPaused) {
                    setStep("En pause", "");
                    await sleep(1000);
                    continue;
                }
                if (tick % 3 === 0) {
                    const limitMs = detectHourlyLimitBan();
                    if (limitMs) {
                        await waitOutHourlyLimit(limitMs, sid);
                        return;
                    }
                }
                tick++;
                const remMs = Math.max(0, endAt - Date.now());
                setStep(detailText, formatRemainingLabel(remMs));
                await sleep(Math.min(1000, Math.max(250, remMs)));
            }
            setStep(detailText, "");
        }

        async function waitSocialActionOrTimeout(totalMs, openedAtTs, actionLabel, sid) {
            const endAt = Date.now() + totalMs;
            let tick = 0;
            while (Date.now() < endAt && isActiveSession(sid)) {
                if (lastSocialActionDoneAt >= openedAtTs) {
                    parkOrCloseSocialTab(false);
                    await sleep(400);
                    return;
                }
                if (isPaused) {
                    setStep("En pause", "");
                    await sleep(1000);
                    continue;
                }
                if (tick % 3 === 0) {
                    const limitMs = detectHourlyLimitBan();
                    if (limitMs) {
                        parkOrCloseSocialTab(false);
                        await waitOutHourlyLimit(limitMs, sid);
                        return;
                    }
                }
                tick++;
                const remMs = Math.max(0, endAt - Date.now());
                setStep(actionLabel, formatRemainingLabel(remMs));
                await sleep(Math.min(1000, Math.max(250, remMs)));
            }
            parkOrCloseSocialTab(false);
            setStep(actionLabel, "");
        }

        function getCountdownMs(el) {
            if (!el) return 0;
            const match = fastText(el).replace(/\s+/g, ' ').trim().match(/(?:dans|in)\s*(\d+)\s*s/i);
            const secs = match ? parseInt(match[1], 10) : 0;
            return secs > 0 ? secs * 1000 : 0;
        }

        function isElementDisabled(el) {
            if (!el || !isElementVisible(el)) return true;
            if (el.disabled || el.getAttribute('aria-disabled') === 'true') return true;
            const cls = (el.className || '').toString().toLowerCase();
            if (cls.includes('disabled') || cls.includes('loading')) return true;
            return /(?:dans|in)\s*\d+\s*s/i.test(fastText(el).replace(/\s+/g, ' ').trim());
        }

        function findStartButton() {
            const scope = getActiveModalScope() || document;
            const candidates = [
                scope.querySelector('button[data-go="start"]'),
                document.querySelector('button[data-go="start"]'),
                ...[...scope.querySelectorAll('button, div[role="button"]')].filter(b =>
                    !b.closest('#axus-panel') && !b.closest('#axus-mini') && /^commencer|start/i.test(fastText(b).trim())
                )
            ];
            return candidates.find(el => el && isElementVisible(el)) || null;
        }

        async function syncStartButtonAndClick(maxWaitMs, sid) {
            const startTime = Date.now();
            let modalDetected = false;

            while (Date.now() - startTime < maxWaitMs && isActiveSession(sid)) {
                if (isPaused) {
                    setStep("En pause", "");
                    await sleep(1000);
                    continue;
                }
                if (hasScreenshotRequirement()) return 'SCREENSHOT';
                if (isPlacesFull()) return 'FULL';

                const activeScope = getActiveModalScope();
                if (activeScope) {
                    modalDetected = true;
                    const txt = fastText(activeScope).toLowerCase();
                    if ((txt.includes('abonnement sur') || txt.includes("s'abonner sur")) && !isSupportedModalOpen()) {
                        setStep("Tâche non supportée → Fermeture", "");
                        closeModalWithX();
                        return 'WRONG_TASK';
                    }
                }

                const existingLink = findSocialActionLink();
                if (existingLink && existingLink.href) return 'LINK_READY';

                const startBtn = findStartButton();
                if (startBtn) {
                    const txt = fastText(startBtn).trim();
                    const cdMs = getCountdownMs(startBtn);
                    if (cdMs > 0) {
                        await countdownWait(Math.min(cdMs + 300, 3000), "Attente bouton Commencer", sid);
                        continue;
                    }
                    if (!isElementDisabled(startBtn) && /commencer|start/i.test(txt)) {
                        if (CLICK_START_DELAY_MS > 0) await countdownWait(CLICK_START_DELAY_MS, "Clic Commencer", sid);
                        if (!isActiveSession(sid)) return false;
                        if (hasScreenshotRequirement()) return 'SCREENSHOT';
                        if (getActiveModalScope() && !isSupportedModalOpen()) {
                            closeModalWithX();
                            return 'WRONG_TASK';
                        }
                        startBtn.click();
                        return 'CLICKED';
                    }
                }

                const elapsedSec = Math.round((Date.now() - startTime) / 1000);
                setStep(modalDetected ? `Attente bouton Commencer (${elapsedSec}s)` : `Ouverture modale (${elapsedSec}s)`, "");
                await sleep(450);
            }
            return false;
        }

        function findVerifyButton() {
            const scope = getActiveModalScope() || document;
            return scope.querySelector('button[data-go="apicheck"]')
                || document.querySelector('button[data-go="apicheck"]')
                || [...scope.querySelectorAll('button')].find(b => !b.closest('#axus-panel') && !b.closest('#axus-mini') && isElementVisible(b) && /vérifier|revérifi|verify/i.test(fastText(b).trim()));
        }

        function hasTooFastWarning() {
            const scope = getActiveModalScope() || document.body;
            return /un peu trop vite|patienter quelques secondes|too fast/i.test(fastText(scope).toLowerCase());
        }

        async function clickVerifyWhenReady(maxWaitMs, sid) {
            const startTime = Date.now();
            while (Date.now() - startTime < maxWaitMs && isActiveSession(sid)) {
                if (hasScreenshotRequirement()) return 'SCREENSHOT';
                if (isPlacesFull()) return 'FULL';
                const btn = findVerifyButton();
                if (btn) {
                    const cdMs = getCountdownMs(btn);
                    if (cdMs > 0) {
                        await countdownWait(Math.min(cdMs + 300, CLICK_VERIFY_DELAY_MS), "Attente revérification", sid);
                        continue;
                    }
                    if (!isElementDisabled(btn)) {
                        await countdownWait(CLICK_VERIFY_DELAY_MS, "Clic Vérifier", sid);
                        if (!isActiveSession(sid)) return false;
                        if (hasScreenshotRequirement()) return 'SCREENSHOT';
                        btn.click();
                        return true;
                    }
                }
                setStep("Attente bouton Vérifier", "");
                await sleep(450);
            }
            return false;
        }

        async function runBotLoop(sid) {
            if (currentBalance === 0) currentBalance = readBalance();
            await countdownWait(START_DELAY_MS, "Démarrage AXUS AI", sid);
            if (!isActiveSession(sid)) return;

            let waitingCount = 0;

            while (isActiveSession(sid)) {
                ensureHUD();
                ensureCurrentDay();
                const cycleStartedAt = Date.now();
                const balanceBeforeTask = readBalance();
                if (balanceBeforeTask > currentBalance) currentBalance = balanceBeforeTask;
                if (window.updateHUD) window.updateHUD();

                if (isPaused) {
                    setStep("En pause", "");
                    await sleep(1000);
                    continue;
                }

                if (fastText(document.body).includes('Se connecter')) {
                    isRunning = false;
                    isPaused = false;
                    setStep("Session expirée", "");
                    if (window.updateHUD) window.updateHUD();
                    return;
                }

                const limitMs = detectHourlyLimitBan();
                if (limitMs) {
                    await waitOutHourlyLimit(limitMs, sid);
                    continue;
                }

                if (await handleReturnToListViaX(sid)) {
                    await countdownWait(fullPlacesWait(), "Retour à la liste", sid);
                    continue;
                }

                setStep("Recherche tâches abonnement Instagram", "03s");
                await countdownWait(stepWait(), "Recherche tâches abonnement Instagram", sid);
                if (!isActiveSession(sid)) return;

                const allRows = [...getTaskScope().querySelectorAll('button, div[role="button"], .row, a')].filter(el => !el.closest('#axus-panel') && !el.closest('#axus-mini'));

                const validTasksList = [];
                let resumeTaskObj = null;

                for (const item of allRows) {
                    const rawTxt = fastText(item).trim();
                    const txt = rawTxt.toLowerCase();
                    if (txt.length < 10) continue;
                    const matchesCount = (txt.match(/(?:(?:abonnement|s'abonner)\s+sur\s+instagram)/g) || []).length;
                    if (matchesCount !== 1) continue;

                    const taskMeta = detectSupportedTaskType(txt);
                    if (!taskMeta) continue;

                    const lines = rawTxt.split('\n').map(l => l.trim()).filter(Boolean);
                    const taskId = lines.slice(0, 2).join('_');
                    if (isTaskBlacklisted(taskId)) continue;

                    const rewardFromRow = parseRewardAmount(rawTxt);

                    if (txt.includes('en cours') || txt.includes('continuer')) {
                        resumeTaskObj = { element: item, taskId, meta: taskMeta, reward: rewardFromRow };
                        break;
                    }
                    const placesMatch = txt.match(/(?:places?\s*:\s*|·\s*)([\d\s]+)(?:\s*restantes)?/i);
                    const places = placesMatch ? parseInt(placesMatch[1].replace(/\s/g, ''), 10) || 0 : 0;
                    validTasksList.push({ element: item, places, taskId, meta: taskMeta, reward: rewardFromRow });
                }

                if (!resumeTaskObj && validTasksList.length === 0) {
                    waitingCount++;
                    await countdownWait(stepWait(), `Aucune tâche IG (${waitingCount}/${MAX_EMPTY_CHECKS})`, sid);
                    continue;
                }

                waitingCount = 0;
                let selectedTask = null;
                const isProcessingContinue = Boolean(resumeTaskObj);

                if (resumeTaskObj) {
                    selectedTask = resumeTaskObj;
                    await countdownWait(OPEN_SUB_DELAY_MS, "Reprise tâche Instagram", sid);
                    if (!isActiveSession(sid)) return;
                    selectedTask.element.click();
                } else {
                    validTasksList.sort((a, b) => b.places - a.places);
                    selectedTask = validTasksList[0];
                    await countdownWait(OPEN_SUB_DELAY_MS, "Ouverture tâche Instagram", sid);
                    if (!isActiveSession(sid)) return;
                    selectedTask.element.click();
                }

                const currentTaskName = selectedTask.taskId;
                const taskMeta = selectedTask.meta;
                let expectedReward = selectedTask.reward || 0;

                await waitForModalScope(3000, sid);
                if (!isActiveSession(sid)) return;

                // Relit le prix dans la modale (plus fiable que la ligne de liste)
                const modalReward = readRewardFromScope(getActiveModalScope());
                if (modalReward > 0) expectedReward = modalReward;

                if (await handleReturnToListViaX(sid)) {
                    await countdownWait(fullPlacesWait(), "Retour à la liste", sid);
                    continue;
                }

                const startState = await syncStartButtonAndClick(3000, sid);
                if (!isActiveSession(sid)) return;

                if (startState === 'SCREENSHOT') {
                    await cancelTaskAndConfirm(sid);
                    await countdownWait(fullPlacesWait(), "Retour à la liste", sid);
                    continue;
                }
                if (startState === 'FULL' || startState === 'WRONG_TASK') {
                    await countdownWait(fullPlacesWait(), "Fermeture tâche", sid);
                    if (!isActiveSession(sid)) return;
                    closeModalWithX();
                    await countdownWait(fullPlacesWait(), "Retour à la liste", sid);
                    continue;
                }
                if (startState === 'CLICKED') {
                    await countdownWait(FETCH_LINK_DELAY_MS, "Recherche lien Suivre", sid);
                }

                if (!isActiveSession(sid)) return;

                if (await handleReturnToListViaX(sid)) {
                    await countdownWait(fullPlacesWait(), "Retour à la liste", sid);
                    continue;
                }

                const actionLink = await waitForSocialLink(3000, sid);
                if (!isActiveSession(sid)) return;

                if (await cancelTaskAndConfirm(sid)) {
                    await countdownWait(fullPlacesWait(), "Retour à la liste", sid);
                    continue;
                }
                if (isPlacesFull()) {
                    await countdownWait(fullPlacesWait(), "Fermeture tâche", sid);
                    if (!isActiveSession(sid)) return;
                    closeModalWithX();
                    await countdownWait(fullPlacesWait(), "Retour à la liste", sid);
                    continue;
                }

                let socialTabOpened = false;
                if (actionLink && actionLink.href) {
                    setStep("Ouverture lien Instagram", "");
                    const openedAtTs = Date.now();
                    try {
                        if (typeof GM_setValue === 'function') {
                            GM_setValue('bot_social_opened_at', openedAtTs);
                        }
                    } catch (e) {}
                    openOrReuseSocialTab(actionLink.href);
                    socialTabOpened = true;
                    await waitSocialActionOrTimeout(EXTERNAL_ACTION_MS, openedAtTs, "Recherche bouton Suivre + Action", sid);
                }

                if (!isActiveSession(sid)) return;

                if (await handleReturnToListViaX(sid)) {
                    await countdownWait(fullPlacesWait(), "Retour à la liste", sid);
                    continue;
                }

                setStep("Vérification du résultat", "03s");
                let verifyClicked = await clickVerifyWhenReady(3000, sid);
                if (!isActiveSession(sid)) return;

                if (verifyClicked === 'SCREENSHOT') {
                    await cancelTaskAndConfirm(sid);
                    await countdownWait(fullPlacesWait(), "Retour à la liste", sid);
                    continue;
                }
                if (verifyClicked === 'FULL') {
                    await countdownWait(fullPlacesWait(), "Fermeture tâche", sid);
                    if (!isActiveSession(sid)) return;
                    closeModalWithX();
                    await countdownWait(fullPlacesWait(), "Retour à la liste", sid);
                    continue;
                }

                let validated = false;
                let hardError = false;

                for (let attempt = 0; attempt < 2; attempt++) {
                    if (!verifyClicked || !isActiveSession(sid)) break;

                    for (let i = 0; i < 4; i++) {
                        await sleep(450);
                        if (!isActiveSession(sid)) break;
                        if (hasScreenshotRequirement()) { verifyClicked = 'SCREENSHOT'; break; }
                        if (isPlacesFull()) { verifyClicked = 'FULL'; break; }
                        if (isTaskInVerificationState() || readBalance() > currentBalance) { validated = true; break; }
                        const err = document.querySelector('[class*="error"], .toast');
                        if (err && /erreur|échec|fail|annul|invalid|non détect/i.test(fastText(err))) { hardError = true; break; }
                    }

                    if (!isActiveSession(sid) || verifyClicked === 'SCREENSHOT' || verifyClicked === 'FULL' || validated || hardError) break;

                    const btnAfter = findVerifyButton();
                    const cdAfter = getCountdownMs(btnAfter);
                    if (hasTooFastWarning() || cdAfter > 0 || (btnAfter && /revérifi|vérifier/i.test(fastText(btnAfter)))) {
                        await countdownWait(Math.max(cdAfter, verifyWait()), "Attente revérification", sid);
                        verifyClicked = await clickVerifyWhenReady(3000, sid);
                        if (verifyClicked === 'SCREENSHOT' || verifyClicked === 'FULL') break;
                    } else {
                        break;
                    }
                }

                if (!isActiveSession(sid)) return;

                if (verifyClicked === 'SCREENSHOT') {
                    await cancelTaskAndConfirm(sid);
                    await countdownWait(fullPlacesWait(), "Retour à la liste", sid);
                    continue;
                }
                if (verifyClicked === 'FULL') {
                    await countdownWait(fullPlacesWait(), "Fermeture tâche", sid);
                    if (!isActiveSession(sid)) return;
                    closeModalWithX();
                    await countdownWait(fullPlacesWait(), "Retour à la liste", sid);
                    continue;
                }

                const errorMsg = document.querySelector('[class*="error"], .toast');
                const isError = hardError
                    || (!validated && errorMsg && /erreur|échec|fail|annul|invalid|non détect/i.test(fastText(errorMsg)))
                    || (!verifyClicked && socialTabOpened && !isTaskInVerificationState());

                let taskApproved = false;
                if ((!socialTabOpened && !isProcessingContinue) || isError) {
                    markTaskAsFailed(currentTaskName);
                } else {
                    // Attendre un peu que le solde dashboard se mette à jour
                    setStep("Calcul du paiement", "02s");
                    await sleep(1200);
                    if (!isActiveSession(sid)) return;

                    // Si le prix n'était pas lu plus tôt, retente sur la modale
                    if (!(expectedReward > 0)) {
                        expectedReward = readRewardFromScope(getActiveModalScope()) || expectedReward;
                    }

                    // Ne compte que si vraiment payé / validé (hausse solde ou récompense + validation OK)
                    const paid = recordPaidTask(balanceBeforeTask, expectedReward);
                    const stillVerifying = isTaskInVerificationState();

                    if (paid) {
                        taskApproved = true;
                        const shown = expectedReward > 0 ? expectedReward.toFixed(3) : 'ok';
                        setStep(`Tâche validée & payée (+$${shown})`, "");
                    } else if (stillVerifying && expectedReward > 0) {
                        // Validation acceptée côté site mais solde pas encore rafraîchi → on enregistre le prix tâche
                        taskApproved = recordPaidTask(balanceBeforeTask, expectedReward);
                    } else if (stillVerifying) {
                        // En vérif sans montant ni hausse solde → on ne compte PAS encore
                        taskApproved = false;
                        setStep("En vérification (non compté)", "");
                    } else {
                        // Vérifier une dernière fois le solde après fermeture un peu plus bas
                        taskApproved = false;
                    }
                }

                setStep("Retour sur PR Social + Confirmation", "03s");
                await countdownWait(stepWait(), "Retour sur PR Social + Confirmation", sid);
                if (!isActiveSession(sid)) return;
                closeModalWithX();
                cleanDOM();

                // Dernière chance : solde mis à jour après fermeture de la modale
                if (!taskApproved && !isError && socialTabOpened) {
                    await sleep(800);
                    if (isActiveSession(sid) && recordPaidTask(balanceBeforeTask, expectedReward)) {
                        taskApproved = true;
                    }
                }

                if (Date.now() - cycleStartedAt > STEP_WATCHDOG_MS) {
                    setStep("Sécurité watchdog → liste", "");
                    await sleep(500);
                }

                if (taskApproved && tasksDone > 0 && tasksDone % BATCH_TASKS_LIMIT === 0) {
                    await countdownWait(BATCH_PAUSE_MS, "Pause 5 min après 10 tâches", sid);
                }
            }
        }

        // ═══════════════════════════════════════════════════════════════
        // INTERFACE AXUS AI — PANNEAU FLOTTANT COMPLET (OUVERT + MINI)
        // ═══════════════════════════════════════════════════════════════
        let hudInitTimer = null;
        let isMinimized = false;

        function buildUI() {
            if (!document.body || document.getElementById('axus-panel')) return;

            // Inject CSS once
            if (!document.getElementById('axus-ai-style')) {
                const style = document.createElement('style');
                style.id = 'axus-ai-style';
                style.textContent = `
                    /* ─── Main panel ─── */
                    #axus-panel {
                        position: fixed;
                        top: 70px;
                        left: 50%;
                        transform: translateX(-50%);
                        width: 96vw;
                        max-width: 520px;
                        z-index: 99999;
                        font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
                        color: #ffffff;
                        user-select: none;
                        touch-action: none;
                        box-sizing: border-box;
                    }
                    #axus-panel.dragging { transform: none; }
                    #axus-panel.hidden { display: none !important; }

                    .axus-shell {
                        background: linear-gradient(165deg, #050508 0%, #0c0c12 50%, #08080c 100%);
                        border: 1.5px solid #7b5cff;
                        border-radius: 18px;
                        padding: 10px 12px 12px;
                        box-shadow:
                            0 0 0 1px rgba(123, 92, 255, 0.25),
                            0 0 18px rgba(123, 92, 255, 0.35),
                            0 8px 28px rgba(0, 0, 0, 0.7);
                        position: relative;
                        overflow: hidden;
                    }
                    .axus-shell::before {
                        content: '';
                        position: absolute;
                        inset: 0;
                        border-radius: 18px;
                        pointer-events: none;
                        box-shadow: inset 0 0 12px rgba(123, 92, 255, 0.12);
                    }

                    /* Header */
                    .axus-header {
                        display: flex;
                        align-items: center;
                        justify-content: space-between;
                        gap: 8px;
                        margin-bottom: 8px;
                        cursor: grab;
                    }
                    .axus-brand {
                        display: flex;
                        align-items: center;
                        gap: 8px;
                    }
                    .axus-star-icon {
                        font-size: 14px;
                        color: #c4b5fd;
                        filter: drop-shadow(0 0 4px #7b5cff);
                    }
                    .axus-title {
                        font-weight: 800;
                        font-size: 15px;
                        letter-spacing: 1.2px;
                        color: #ffffff;
                    }
                    .axus-company {
                        font-weight: 700;
                        font-size: 11px;
                        letter-spacing: 1.4px;
                        color: #ffffff;
                        margin-left: 6px;
                        animation: axus-white-glow 2.4s ease-in-out infinite;
                        text-shadow: 0 0 8px rgba(255, 255, 255, 0.85);
                    }
                    @keyframes axus-white-glow {
                        0%, 100% {
                            color: #ffffff;
                            opacity: 0.75;
                            text-shadow: 0 0 6px rgba(255, 255, 255, 0.5);
                        }
                        50% {
                            color: #ffffff;
                            opacity: 1;
                            text-shadow: 0 0 14px rgba(255, 255, 255, 0.95), 0 0 24px rgba(255, 255, 255, 0.45);
                        }
                    }
                    .axus-sep {
                        width: 1px;
                        height: 14px;
                        background: #4a3a7a;
                        margin: 0 2px;
                    }
                    .axus-status {
                        display: inline-flex;
                        align-items: center;
                        gap: 5px;
                        font-size: 10px;
                        font-weight: 700;
                        padding: 3px 9px;
                        border-radius: 999px;
                        letter-spacing: 0.4px;
                        text-transform: uppercase;
                    }
                    .axus-status.offline {
                        background: rgba(30, 30, 40, 0.9);
                        border: 1px solid #3a3a4a;
                        color: #8a8a9a;
                    }
                    .axus-status.paused {
                        background: rgba(40, 30, 10, 0.9);
                        border: 1px solid #6a5a20;
                        color: #e8d080;
                    }
                    .axus-status.active {
                        background: rgba(10, 40, 20, 0.9);
                        border: 1px solid #2a8a4a;
                        color: #6dff9a;
                    }
                    .axus-status .dot {
                        width: 7px;
                        height: 7px;
                        border-radius: 50%;
                        background: currentColor;
                        box-shadow: 0 0 6px currentColor;
                    }

                    /* Stats row */
                    .axus-stats {
                        display: flex;
                        align-items: center;
                        gap: 8px;
                        margin-bottom: 8px;
                        flex-wrap: wrap;
                    }
                    .axus-stats-box {
                        display: flex;
                        align-items: center;
                        gap: 6px;
                        background: rgba(12, 12, 18, 0.85);
                        border: 1px solid rgba(255, 255, 255, 0.35);
                        border-radius: 999px;
                        padding: 5px 12px;
                        font-size: 12px;
                        font-weight: 600;
                        color: #e8e8f0;
                    }
                    .axus-stats-box .check {
                        color: #6dff9a;
                        font-size: 13px;
                    }
                    .axus-stats-box .val {
                        color: #ffffff;
                        font-weight: 700;
                    }

                    /* Middle row: action + chart + logos */
                    .axus-mid {
                        display: flex;
                        align-items: stretch;
                        gap: 8px;
                        margin-bottom: 10px;
                    }
                    .axus-action {
                        flex: 1;
                        min-width: 0;
                        background: rgba(12, 12, 20, 0.9);
                        border: 1px solid #5a4a9a;
                        border-radius: 12px;
                        padding: 7px 10px;
                        display: flex;
                        flex-direction: column;
                        justify-content: center;
                        gap: 2px;
                    }
                    .axus-action-label {
                        font-size: 11px;
                        color: #c4b5fd;
                        font-weight: 600;
                        white-space: nowrap;
                        overflow: hidden;
                        text-overflow: ellipsis;
                        display: flex;
                        align-items: center;
                        gap: 5px;
                    }
                    .axus-action-label .spin {
                        display: inline-block;
                        animation: axus-spin 1.2s linear infinite;
                    }
                    @keyframes axus-spin {
                        to { transform: rotate(360deg); }
                    }
                    .axus-action-timer {
                        font-size: 13px;
                        font-weight: 800;
                        color: #a78bfa;
                        letter-spacing: 0.5px;
                    }

                    .axus-logo-anim {
                        width: 78px;
                        flex-shrink: 0;
                        background: rgba(8, 8, 14, 0.95);
                        border: 1px solid #5a4a9a;
                        border-radius: 12px;
                        padding: 6px 4px;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        position: relative;
                        overflow: hidden;
                    }
                    .axus-logo-anim .logo-text {
                        font-size: 13px;
                        font-weight: 800;
                        letter-spacing: 0.5px;
                        font-family: system-ui, -apple-system, 'Segoe UI', Roboto, monospace;
                        animation: axus-color-cycle 3.5s linear infinite;
                        text-shadow: 0 0 8px currentColor;
                        white-space: nowrap;
                    }
                    @keyframes axus-color-cycle {
                        0%   { color: #7b5cff; text-shadow: 0 0 10px #7b5cff, 0 0 18px #7b5cff55; }
                        16%  { color: #a78bfa; text-shadow: 0 0 10px #a78bfa, 0 0 18px #a78bfa55; }
                        33%  { color: #22d3ee; text-shadow: 0 0 10px #22d3ee, 0 0 18px #22d3ee55; }
                        50%  { color: #34d399; text-shadow: 0 0 10px #34d399, 0 0 18px #34d39955; }
                        66%  { color: #fbbf24; text-shadow: 0 0 10px #fbbf24, 0 0 18px #fbbf2455; }
                        83%  { color: #f472b6; text-shadow: 0 0 10px #f472b6, 0 0 18px #f472b655; }
                        100% { color: #7b5cff; text-shadow: 0 0 10px #7b5cff, 0 0 18px #7b5cff55; }
                    }
                    .axus-logo-anim::after {
                        content: '';
                        position: absolute;
                        inset: 0;
                        border-radius: 12px;
                        pointer-events: none;
                        animation: axus-glow-pulse 3.5s ease-in-out infinite;
                    }
                    @keyframes axus-glow-pulse {
                        0%, 100% { box-shadow: inset 0 0 12px rgba(123, 92, 255, 0.25); }
                        33%      { box-shadow: inset 0 0 14px rgba(34, 211, 238, 0.25); }
                        66%      { box-shadow: inset 0 0 14px rgba(244, 114, 182, 0.25); }
                    }

                    .axus-side-btns {
                        display: flex;
                        flex-direction: column;
                        gap: 6px;
                        flex-shrink: 0;
                        justify-content: center;
                    }
                    .axus-star-btn {
                        width: 36px;
                        height: 36px;
                        border-radius: 50%;
                        border: 1.5px solid #7b5cff;
                        background: rgba(12, 12, 20, 0.95);
                        color: #e0d4ff;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        font-size: 16px;
                        font-weight: 700;
                        box-shadow: 0 0 10px rgba(123, 92, 255, 0.35);
                        cursor: pointer;
                        transition: box-shadow 0.2s, transform 0.15s;
                    }
                    .axus-star-btn:active {
                        transform: scale(0.92);
                    }

                    /* Bottom buttons */
                    .axus-controls {
                        display: flex;
                        gap: 8px;
                    }
                    .axus-btn {
                        flex: 1;
                        height: 36px;
                        border-radius: 12px;
                        border: 1.5px solid #5a4a9a;
                        background: linear-gradient(180deg, #14141c 0%, #0c0c12 100%);
                        color: #e8e8f0;
                        font-family: inherit;
                        font-size: 12px;
                        font-weight: 800;
                        letter-spacing: 0.8px;
                        text-transform: uppercase;
                        cursor: pointer;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        gap: 6px;
                        transition: border-color 0.15s, background 0.15s;
                    }
                    .axus-btn:hover {
                        border-color: #8b7cff;
                    }
                    .axus-btn.stop-active {
                        border-color: #7a3a3a;
                        color: #ff9a9a;
                        background: linear-gradient(180deg, #1a1014 0%, #12080c 100%);
                    }
                    .axus-btn.pause-active {
                        border-color: #6a5a20;
                        color: #f0d080;
                    }

                    /* ─── Mini panel ─── */
                    #axus-mini {
                        position: fixed;
                        top: 70px;
                        left: 50%;
                        transform: translateX(-50%);
                        z-index: 99999;
                        font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
                        user-select: none;
                        touch-action: none;
                        display: none;
                    }
                    #axus-mini.visible { display: block; }
                    #axus-mini.dragging { transform: none; }

                    .axus-mini-shell {
                        display: flex;
                        align-items: center;
                        gap: 10px;
                        background: linear-gradient(165deg, #050508 0%, #0c0c12 100%);
                        border: 1.5px solid #7b5cff;
                        border-radius: 999px;
                        padding: 6px 10px 6px 12px;
                        box-shadow:
                            0 0 0 1px rgba(123, 92, 255, 0.25),
                            0 0 14px rgba(123, 92, 255, 0.4),
                            0 6px 18px rgba(0, 0, 0, 0.6);
                        cursor: grab;
                        touch-action: none;
                    }
                    .axus-mini-shell:active {
                        cursor: grabbing;
                    }
                    .axus-mini-logo {
                        font-size: 12px;
                        font-weight: 700;
                        color: #e0d4ff;
                        letter-spacing: 0.5px;
                    }
                    .axus-mini-sep {
                        width: 1px;
                        height: 18px;
                        background: #5a4a9a;
                    }
                    .axus-mini-star {
                        width: 32px;
                        height: 32px;
                        border-radius: 50%;
                        border: 1.5px solid #7b5cff;
                        background: rgba(12, 12, 20, 0.95);
                        color: #c4b5fd;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        font-size: 15px;
                        cursor: pointer;
                        box-shadow: 0 0 10px rgba(123, 92, 255, 0.45);
                        animation: axus-pulse 1.8s ease-in-out infinite;
                    }
                    @keyframes axus-pulse {
                        0%, 100% { box-shadow: 0 0 8px rgba(123, 92, 255, 0.35); }
                        50% { box-shadow: 0 0 16px rgba(123, 92, 255, 0.75), 0 0 24px rgba(123, 92, 255, 0.3); }
                    }
                `;
                (document.head || document.documentElement).appendChild(style);
            }

            // ─── Main panel HTML ───
            const panel = document.createElement('div');
            panel.id = 'axus-panel';
            panel.innerHTML = `
                <div class="axus-shell">
                    <div class="axus-header" id="axus-drag">
                        <div class="axus-brand">
                            <span class="axus-star-icon">✦</span>
                            <span class="axus-title">AXUS AI</span>
                            <span class="axus-company">AcerAI</span>
                            <span class="axus-sep"></span>
                            <span class="axus-status offline" id="axus-status">
                                <span class="dot"></span>
                                <span id="axus-status-text">OFF</span>
                            </span>
                        </div>
                    </div>

                    <div class="axus-stats">
                        <div class="axus-stats-box">
                            <span class="check">✓</span>
                            <span>Tâches : <span class="val" id="axus-tasks">0</span></span>
                            <span style="opacity:0.4;margin:0 2px">|</span>
                            <span>Gagné : <span class="val" id="axus-gained">$0.000</span></span>
                        </div>
                    </div>

                    <div class="axus-mid">
                        <div class="axus-action">
                            <div class="axus-action-label">
                                <span class="spin" id="axus-spin">↻</span>
                                <span id="axus-step">En attente de démarrage</span>
                            </div>
                            <div class="axus-action-timer" id="axus-timer"></div>
                        </div>
                        <div class="axus-logo-anim" title="AXUS">
                            <span class="logo-text">•}A{•</span>
                        </div>
                        <div class="axus-side-btns">
                            <button class="axus-star-btn" id="axus-minimize" title="Réduire">✦</button>
                        </div>
                    </div>

                    <div class="axus-controls">
                        <button class="axus-btn" id="axus-stop">■ STOP</button>
                        <button class="axus-btn" id="axus-pause">⏸ PAUSE</button>
                    </div>
                </div>
            `;
            document.body.appendChild(panel);

            // ─── Mini panel HTML ───
            const mini = document.createElement('div');
            mini.id = 'axus-mini';
            mini.innerHTML = `
                <div class="axus-mini-shell" id="axus-mini-drag">
                    <span class="axus-mini-logo">•}A{•</span>
                    <span class="axus-mini-sep"></span>
                    <button class="axus-mini-star" id="axus-expand" title="Agrandir">✦</button>
                </div>
            `;
            document.body.appendChild(mini);

            if (hudInitTimer) {
                clearInterval(hudInitTimer);
                hudInitTimer = null;
            }

            // ─── Drag system (main + mini, mouse + touch) ───
            let dragTarget = null;
            let dragOx = 0;
            let dragOy = 0;

            const savedPos = localStorage.getItem('axusHudPos');
            if (savedPos) {
                try {
                    const pos = JSON.parse(savedPos);
                    panel.classList.add('dragging');
                    panel.style.left = pos.x + 'px';
                    panel.style.top = pos.y + 'px';
                    panel.style.transform = 'none';
                } catch (e) {}
            }

            const savedMiniPos = localStorage.getItem('axusMiniPos');
            if (savedMiniPos) {
                try {
                    const pos = JSON.parse(savedMiniPos);
                    mini.classList.add('dragging');
                    mini.style.left = pos.x + 'px';
                    mini.style.top = pos.y + 'px';
                    mini.style.transform = 'none';
                } catch (e) {}
            }

            function beginDrag(x, y, el) {
                dragTarget = el;
                el.classList.add('dragging');
                const rect = el.getBoundingClientRect();
                el.style.left = rect.left + 'px';
                el.style.top = rect.top + 'px';
                el.style.transform = 'none';
                dragOx = x - rect.left;
                dragOy = y - rect.top;
            }

            function moveDrag(x, y) {
                if (!dragTarget) return;
                const el = dragTarget;
                const maxX = Math.max(0, window.innerWidth - el.offsetWidth);
                const maxY = Math.max(0, window.innerHeight - el.offsetHeight);
                el.style.left = Math.max(0, Math.min(x - dragOx, maxX)) + 'px';
                el.style.top = Math.max(0, Math.min(y - dragOy, maxY)) + 'px';
            }

            function endDrag() {
                if (!dragTarget) return;
                const el = dragTarget;
                const rect = el.getBoundingClientRect();
                const key = (el.id === 'axus-mini') ? 'axusMiniPos' : 'axusHudPos';
                localStorage.setItem(key, JSON.stringify({
                    x: Math.round(rect.left),
                    y: Math.round(rect.top)
                }));
                dragTarget = null;
            }

            // Main panel drag (header only)
            const dragHeader = document.getElementById('axus-drag');
            dragHeader.addEventListener('mousedown', (e) => {
                e.preventDefault();
                beginDrag(e.clientX, e.clientY, panel);
            });
            dragHeader.addEventListener('touchstart', (e) => {
                if (e.touches.length !== 1) return;
                beginDrag(e.touches[0].clientX, e.touches[0].clientY, panel);
            }, { passive: true });

            // Mini panel drag (whole shell, except expand button)
            const miniDrag = document.getElementById('axus-mini-drag');
            miniDrag.addEventListener('mousedown', (e) => {
                if (e.target.closest('#axus-expand')) return;
                e.preventDefault();
                beginDrag(e.clientX, e.clientY, mini);
            });
            miniDrag.addEventListener('touchstart', (e) => {
                if (e.target.closest('#axus-expand')) return;
                if (e.touches.length !== 1) return;
                beginDrag(e.touches[0].clientX, e.touches[0].clientY, mini);
            }, { passive: true });

            // Global move / end (shared)
            document.addEventListener('mousemove', (e) => {
                if (!dragTarget) return;
                moveDrag(e.clientX, e.clientY);
            });
            document.addEventListener('mouseup', endDrag);

            document.addEventListener('touchmove', (e) => {
                if (!dragTarget || e.touches.length !== 1) return;
                moveDrag(e.touches[0].clientX, e.touches[0].clientY);
                e.preventDefault();
            }, { passive: false });
            document.addEventListener('touchend', endDrag);
            document.addEventListener('touchcancel', endDrag);

            // ─── Minimize / Expand ───
            function setMinimized(val) {
                isMinimized = val;
                if (val) {
                    // save main position, show mini at same place (or last mini pos)
                    const rect = panel.getBoundingClientRect();
                    panel.classList.add('hidden');
                    mini.classList.add('visible');

                    if (!localStorage.getItem('axusMiniPos') && rect.width > 0) {
                        mini.style.left = rect.left + 'px';
                        mini.style.top = rect.top + 'px';
                        mini.style.transform = 'none';
                        mini.classList.add('dragging');
                    }
                } else {
                    // restore main, hide mini
                    const miniRect = mini.getBoundingClientRect();
                    mini.classList.remove('visible');
                    panel.classList.remove('hidden');

                    // optional: put main panel near mini position
                    if (miniRect.width > 0) {
                        panel.style.left = Math.max(0, miniRect.left) + 'px';
                        panel.style.top = Math.max(0, miniRect.top) + 'px';
                        panel.style.transform = 'none';
                        panel.classList.add('dragging');
                    }
                }
            }

            document.getElementById('axus-minimize').addEventListener('click', (e) => {
                e.stopPropagation();
                setMinimized(true);
            });
            document.getElementById('axus-expand').addEventListener('click', (e) => {
                e.stopPropagation();
                setMinimized(false);
            });

            // ─── Update HUD ───
            const lastCache = {};
            function setTxt(id, val) {
                if (lastCache[id] === val) return;
                lastCache[id] = val;
                const el = document.getElementById(id);
                if (el) el.textContent = val;
            }

            window.updateHUD = function() {
                if (!document.getElementById('axus-panel')) {
                    buildUI();
                    return;
                }

                ensureCurrentDay();

                const domBal = readBalance();
                if (Number.isFinite(domBal) && domBal >= 0) currentBalance = domBal;

                setTxt('axus-tasks', String(tasksDone));
                setTxt('axus-gained', '$' + sessionGained.toFixed(3));
                setTxt('axus-step', currentStepDetail || "—");
                setTxt('axus-timer', currentCountdown || "");

                const spin = document.getElementById('axus-spin');
                if (spin) spin.style.display = (isRunning && !isPaused) ? 'inline-block' : 'none';

                const statusEl = document.getElementById('axus-status');
                const statusText = document.getElementById('axus-status-text');
                if (statusEl && statusText) {
                    let cls = 'axus-status offline';
                    let txt = 'OFF';
                    if (isPaused) { cls = 'axus-status paused'; txt = 'PAUSE'; }
                    else if (isRunning) { cls = 'axus-status active'; txt = 'ACTIF'; }
                    if (lastCache.status !== cls) {
                        statusEl.className = cls;
                        statusText.textContent = txt;
                        lastCache.status = cls;
                    }
                }

                const stopBtn = document.getElementById('axus-stop');
                const pauseBtn = document.getElementById('axus-pause');
                if (stopBtn && pauseBtn) {
                    if (isRunning) {
                        stopBtn.textContent = '■ STOP';
                        stopBtn.classList.add('stop-active');
                        pauseBtn.textContent = isPaused ? '▶ GO' : '⏸ PAUSE';
                        pauseBtn.classList.toggle('pause-active', isPaused);
                    } else {
                        stopBtn.textContent = '▶ START';
                        stopBtn.classList.remove('stop-active');
                        pauseBtn.textContent = '⏸ PAUSE';
                        pauseBtn.classList.remove('pause-active');
                    }
                }
            };

            // ─── Button events ───
            document.getElementById('axus-stop').addEventListener('click', () => {
                if (!isRunning) {
                    runSessionId++;
                    const sid = runSessionId;
                    isRunning = true;
                    isPaused = false;
                    window.updateHUD();
                    runBotLoop(sid);
                } else {
                    runSessionId++;
                    isRunning = false;
                    isPaused = false;
                    currentStepDetail = "Arrêté";
                    currentCountdown = "";
                    parkOrCloseSocialTab(true);
                    window.updateHUD();
                }
            });

            document.getElementById('axus-pause').addEventListener('click', () => {
                if (!isRunning) return;
                isPaused = !isPaused;
                window.updateHUD();
            });

            // Initial draw
            currentBalance = readBalance();
            window.updateHUD();
        }

        function ensureHUD() {
            if (!document.getElementById('axus-panel') && document.body) buildUI();
        }

        if (document.body) {
            setTimeout(ensureHUD, 400);
        } else {
            document.addEventListener('DOMContentLoaded', () => setTimeout(ensureHUD, 400), { once: true });
        }
        hudInitTimer = setInterval(ensureHUD, 2500);
    }

})();
