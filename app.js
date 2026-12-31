(() => {
  "use strict";

  const QUESTIONS = window.ISG_QUESTIONS || [];
  const STORAGE_KEY = "isg1_1000_quiz_state_v1";
  const THEME_KEY = "isg1_1000_theme_v1";

  // DOM References
  const el = {
    metaSummary: document.getElementById("metaSummary"),
    statCorrect: document.getElementById("statCorrect"),
    statWrong: document.getElementById("statWrong"),
    streakBadge: document.getElementById("streakBadge"),
    statStreak: document.getElementById("statStreak"),

    themeToggleBtn: document.getElementById("themeToggleBtn"),
    themeIcon: document.getElementById("themeIcon"),
    themeLabel: document.getElementById("themeLabel"),

    chkAlwaysShow: document.getElementById("chkAlwaysShow"),
    chkChallenge: document.getElementById("chkChallenge"),
    chkShuffle: document.getElementById("chkShuffle"),
    chkShuffleOpts: document.getElementById("chkShuffleOpts"),

    inputStart: document.getElementById("inputStart"),
    inputEnd: document.getElementById("inputEnd"),
    btnApplyRange: document.getElementById("btnApplyRange"),
    btnShuffleNow: document.getElementById("btnShuffleNow"),
    inputJump: document.getElementById("inputJump"),
    btnJump: document.getElementById("btnJump"),
    btnResetProgress: document.getElementById("btnResetProgress"),

    btnFilterWrong: document.getElementById("btnFilterWrong"),
    btnFilterFav: document.getElementById("btnFilterFav"),
    wrongCount: document.getElementById("wrongCount"),
    favCount: document.getElementById("favCount"),

    challengeStrip: document.getElementById("challengeStrip"),
    challengeTimer: document.getElementById("challengeTimer"),
    challengeStreakVal: document.getElementById("challengeStreakVal"),
    challengeBestStreak: document.getElementById("challengeBestStreak"),
    challengeAccuracy: document.getElementById("challengeAccuracy"),

    progressText: document.getElementById("progressText"),
    questionTestBadge: document.getElementById("questionTestBadge"),
    btnToggleFav: document.getElementById("btnToggleFav"),
    progressBarFill: document.getElementById("progressBarFill"),

    emptyState: document.getElementById("emptyState"),
    emptyStateMsg: document.getElementById("emptyStateMsg"),
    btnClearFilter: document.getElementById("btnClearFilter"),
    questionContainer: document.getElementById("questionContainer"),
    questionText: document.getElementById("questionText"),
    optionsList: document.getElementById("optionsList"),
    questionFeedback: document.getElementById("questionFeedback"),
    questionNote: document.getElementById("questionNote"),

    btnPrev: document.getElementById("btnPrev"),
    btnReveal: document.getElementById("btnReveal"),
    btnNext: document.getElementById("btnNext"),

    drawerToggleBtn: document.getElementById("drawerToggleBtn"),
    drawerCloseBtn: document.getElementById("drawerCloseBtn"),
    drawerBackdrop: document.getElementById("drawerBackdrop"),
    questionDrawer: document.getElementById("questionDrawer"),
    drawerSearchInput: document.getElementById("drawerSearchInput"),
    drawerSearchMeta: document.getElementById("drawerSearchMeta"),
    drawerContent: document.getElementById("drawerContent"),
  };

  // Persistent State
  const state = {
    start: 1,
    end: 1000,
    filterMode: "range", // "range" | "wrong" | "fav"
    alwaysShow: false,
    challengeMode: false,
    shuffleMode: false,
    shuffleOpts: false,
    deck: [], // array of question objects in active order
    index: 0,
    answers: {}, // { [uid]: { wrongChoices: string[], solved: boolean, chosen: string, correct: boolean } }
    revealed: {}, // { [uid]: true } (session only)
    optionOrders: {}, // { [uid]: ["A","B","C","D"] }
    favorites: {}, // { [uid]: true }
    challengeStreak: 0,
    bestStreak: 0,
    challengeSeconds: 0,
    challengeTimerId: null,
  };

  // ---- Storage ----
  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (typeof saved.start === "number") state.start = clamp(saved.start, 1, 1000);
      if (typeof saved.end === "number") state.end = clamp(saved.end, 1, 1000);
      if (typeof saved.alwaysShow === "boolean") state.alwaysShow = saved.alwaysShow;
      if (typeof saved.challengeMode === "boolean") state.challengeMode = saved.challengeMode;
      if (typeof saved.shuffleMode === "boolean") state.shuffleMode = saved.shuffleMode;
      if (typeof saved.shuffleOpts === "boolean") state.shuffleOpts = saved.shuffleOpts;
      if (saved.answers && typeof saved.answers === "object") {
        // Normalize older saved format for backward compatibility
        const normalized = {};
        Object.keys(saved.answers).forEach((uid) => {
          const rec = saved.answers[uid];
          if (!rec || typeof rec !== "object") return;
          if (Array.isArray(rec.wrongChoices) && typeof rec.solved === "boolean") {
            normalized[uid] = rec;
          } else {
            const wasCorrect = !!rec.correct;
            normalized[uid] = {
              wrongChoices: !wasCorrect && rec.chosen ? [rec.chosen] : [],
              solved: wasCorrect,
              chosen: rec.chosen || "",
              correct: wasCorrect,
            };
          }
        });
        state.answers = normalized;
      }
      if (saved.favorites && typeof saved.favorites === "object") state.favorites = saved.favorites;
      if (typeof saved.bestStreak === "number") state.bestStreak = saved.bestStreak;
      if (typeof saved.lastUid === "number") state._restoreUid = saved.lastUid;
    } catch {
      // Ignore corrupt storage
    }
  }

  function saveState() {
    try {
      const currentQ = state.deck[state.index];
      const payload = {
        start: state.start,
        end: state.end,
        alwaysShow: state.alwaysShow,
        challengeMode: state.challengeMode,
        shuffleMode: state.shuffleMode,
        shuffleOpts: state.shuffleOpts,
        answers: state.answers,
        favorites: state.favorites,
        bestStreak: state.bestStreak,
        lastUid: currentQ ? currentQ.uid : null,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore quota errors
    }
  }

  // ---- Theme ----
  function applyTheme(theme) {
    const isDark = theme === "dark";
    document.documentElement.setAttribute("data-theme", isDark ? "dark" : "light");
    el.themeIcon.textContent = isDark ? "☀️" : "🌙";
    el.themeLabel.textContent = isDark ? "Aydınlık" : "Karanlık";
    try {
      localStorage.setItem(THEME_KEY, isDark ? "dark" : "light");
    } catch {
      // ignore
    }
  }

  function initTheme() {
    let theme = "light";
    try {
      const saved = localStorage.getItem(THEME_KEY);
      if (saved === "dark" || saved === "light") {
        theme = saved;
      } else if (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches) {
        theme = "dark";
      }
    } catch {
      // default light
    }
    applyTheme(theme);
  }

  function toggleTheme() {
    const current = document.documentElement.getAttribute("data-theme");
    applyTheme(current === "dark" ? "light" : "dark");
  }

  // ---- Helpers ----
  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  function shuffleArray(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function formatTime(totalSec) {
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }

  function getOptionOrder(q) {
    const keys = Object.keys(q.o);
    if (!state.shuffleOpts) return keys;
    if (!state.optionOrders[q.uid]) {
      state.optionOrders[q.uid] = shuffleArray(keys);
    }
    return state.optionOrders[q.uid];
  }

  // ---- Deck Management ----
  function rebuildDeck(preserveUid = null, forceShuffle = false) {
    let list = [];
    if (state.filterMode === "wrong") {
      list = QUESTIONS.filter((q) => state.answers[q.uid] && !state.answers[q.uid].correct);
    } else if (state.filterMode === "fav") {
      list = QUESTIONS.filter((q) => !!state.favorites[q.uid]);
    } else {
      const s = Math.min(state.start, state.end);
      const e = Math.max(state.start, state.end);
      list = QUESTIONS.filter((q) => q.no >= s && q.no <= e);
    }

    if (state.shuffleMode || forceShuffle) {
      list = shuffleArray(list);
    }

    state.deck = list;

    if (preserveUid != null) {
      const found = state.deck.findIndex((q) => q.uid === preserveUid);
      state.index = found >= 0 ? found : 0;
    } else {
      state.index = 0;
    }

    updatePresetHighlights();
    render();
    saveState();
  }

  // ---- Challenge Mode Timer ----
  function syncChallengeTimer() {
    if (state.challengeMode) {
      el.challengeStrip.classList.remove("hidden");
      el.streakBadge.classList.remove("hidden");
      if (!state.challengeTimerId) {
        state.challengeTimerId = setInterval(() => {
          state.challengeSeconds += 1;
          el.challengeTimer.textContent = formatTime(state.challengeSeconds);
        }, 1000);
      }
    } else {
      el.challengeStrip.classList.add("hidden");
      el.streakBadge.classList.add("hidden");
      if (state.challengeTimerId) {
        clearInterval(state.challengeTimerId);
        state.challengeTimerId = null;
      }
    }
  }

  // ---- Stats & Highlights ----
  function updateStats() {
    let correct = 0;
    let wrong = 0;
    const ansVals = Object.values(state.answers);
    for (let i = 0; i < ansVals.length; i++) {
      if (ansVals[i].correct) correct++;
      else wrong++;
    }
    const favs = Object.keys(state.favorites).filter((k) => state.favorites[k]).length;

    el.statCorrect.textContent = String(correct);
    el.statWrong.textContent = String(wrong);
    el.wrongCount.textContent = String(wrong);
    el.favCount.textContent = String(favs);

    el.statStreak.textContent = String(state.challengeStreak);
    el.challengeStreakVal.textContent = String(state.challengeStreak);
    el.challengeBestStreak.textContent = String(state.bestStreak);

    const total = correct + wrong;
    const acc = total > 0 ? Math.round((correct / total) * 100) : 0;
    el.challengeAccuracy.textContent = `%${acc}`;
    el.challengeTimer.textContent = formatTime(state.challengeSeconds);
  }

  function updatePresetHighlights() {
    document.querySelectorAll(".preset-btn").forEach((btn) => {
      const s = Number(btn.dataset.start);
      const e = Number(btn.dataset.end);
      const active = state.filterMode === "range" && state.start === s && state.end === e;
      btn.classList.toggle("active", active);
    });
    el.btnFilterWrong.classList.toggle("active", state.filterMode === "wrong");
    el.btnFilterFav.classList.toggle("active", state.filterMode === "fav");
  }

  // ---- Render Active Question ----
  function render() {
    updateStats();

    const total = state.deck.length;
    if (total === 0) {
      el.emptyState.classList.remove("hidden");
      el.questionContainer.classList.add("hidden");
      if (state.filterMode === "wrong") {
        el.emptyStateMsg.textContent = "Henüz yanlış cevapladığınız soru yok.";
      } else if (state.filterMode === "fav") {
        el.emptyStateMsg.textContent = "Henüz favorilere eklediğiniz soru yok.";
      } else {
        el.emptyStateMsg.textContent = `${state.start}–${state.end} aralığında soru bulunamadı.`;
      }
      el.progressText.textContent = "Soru 0 / 0";
      el.progressBarFill.style.width = "0%";
      el.questionTestBadge.textContent = "—";
      el.btnPrev.disabled = true;
      el.btnNext.disabled = true;
      el.btnReveal.disabled = true;
      return;
    }

    el.emptyState.classList.add("hidden");
    el.questionContainer.classList.remove("hidden");

    const q = state.deck[state.index];
    const ansRecord = state.answers[q.uid] || null;
    const wrongChoices = ansRecord ? ansRecord.wrongChoices || [] : [];
    const isSolved = !!(ansRecord && ansRecord.solved);
    const isRevealed = !!state.revealed[q.uid];
    const isChallengeLocked = state.challengeMode && !!ansRecord;
    const isLocked = isSolved || isRevealed || isChallengeLocked;
    const showCorrectNow =
      (state.alwaysShow && !state.challengeMode) || isSolved || isRevealed || isChallengeLocked;

    // Progress & meta
    el.progressText.textContent = `Soru ${state.index + 1} / ${total}`;
    el.questionTestBadge.textContent = `TEST ${q.test} · #${q.label}`;
    el.progressBarFill.style.width = `${((state.index + 1) / total) * 100}%`;

    const isFav = !!state.favorites[q.uid];
    el.btnToggleFav.classList.toggle("is-fav", isFav);
    el.btnToggleFav.textContent = isFav ? "★ Favori" : "☆ Favori";
    el.btnToggleFav.setAttribute("aria-pressed", String(isFav));

    // Question stem (cleanly prefixed with official number like screenshot)
    el.questionText.textContent = `${q.label}. ${q.q}`;

    // Options
    el.optionsList.innerHTML = "";
    const optKeys = getOptionOrder(q);
    const displayLetters = ["A", "B", "C", "D"];

    if (optKeys.length === 0) {
      // Special case: Q921 has no options in source docx
      const placeholder = document.createElement("div");
      placeholder.className = "option-btn is-correct";
      placeholder.innerHTML = `<span class="option-letter">${q.a})</span><span class="option-text">Kaynak belgede bu sorunun şıkları yazılmamış — Resmi Cevap Anahtarı: <strong>${q.a}</strong></span>`;
      el.optionsList.appendChild(placeholder);
    } else {
      optKeys.forEach((origKey, idx) => {
        const displayLetter = state.shuffleOpts ? displayLetters[idx] : origKey;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "option-btn";
        btn.dataset.origKey = origKey;
        btn.dataset.displayIndex = String(idx);

        const isCorrectKey = origKey === q.a;
        const isWrongTried = wrongChoices.includes(origKey);

        let statusMark = "";
        if (isWrongTried) {
          btn.classList.add("is-wrong");
          statusMark = "✕";
        }

        if (showCorrectNow) {
          if (isCorrectKey) {
            btn.classList.add("is-correct");
            statusMark = "✓";
          } else if (!isWrongTried && isLocked) {
            btn.classList.add("is-dimmed");
          }
        }

        // Lock entire question once solved/revealed/challenge-answered,
        // and disable already-tried wrong options so user can try remaining choices
        if (isLocked || isWrongTried) {
          btn.disabled = true;
        }

        const spanLetter = document.createElement("span");
        spanLetter.className = "option-letter";
        spanLetter.textContent = `${displayLetter})`;

        const spanText = document.createElement("span");
        spanText.className = "option-text";
        spanText.textContent = q.o[origKey];

        btn.appendChild(spanLetter);
        btn.appendChild(spanText);

        if (statusMark) {
          const spanStatus = document.createElement("span");
          spanStatus.className = "option-status";
          spanStatus.textContent = statusMark;
          btn.appendChild(spanStatus);
        }

        btn.addEventListener("click", () => handleAnswer(q, origKey));
        el.optionsList.appendChild(btn);
      });
    }

    // Feedback line
    if (isSolved) {
      el.questionFeedback.classList.remove("hidden", "fb-correct", "fb-wrong");
      el.questionFeedback.classList.add("fb-correct");
      el.questionFeedback.textContent =
        wrongChoices.length > 0
          ? `Doğru cevap! (${wrongChoices.length + 1}. denemede)`
          : "Doğru cevap!";
    } else if (isChallengeLocked) {
      el.questionFeedback.classList.remove("hidden", "fb-correct", "fb-wrong");
      el.questionFeedback.classList.add("fb-wrong");
      const correctIdx = optKeys.indexOf(q.a);
      const shownLetter =
        state.shuffleOpts && correctIdx >= 0 ? displayLetters[correctIdx] : q.a;
      const correctText = q.o[q.a] ? `${shownLetter}) ${q.o[q.a]}` : q.a;
      el.questionFeedback.textContent = `Yanlış. Doğru cevap: ${correctText}`;
    } else if (wrongChoices.length > 0 && !isRevealed) {
      el.questionFeedback.classList.remove("hidden", "fb-correct", "fb-wrong");
      el.questionFeedback.classList.add("fb-wrong");
      el.questionFeedback.textContent = "Yanlış şık, başka bir şık deneyebilirsiniz.";
    } else {
      el.questionFeedback.classList.add("hidden");
    }

    // Source note (if any)
    if (q.n) {
      el.questionNote.textContent = `Not: ${q.n}`;
      el.questionNote.classList.remove("hidden");
    } else {
      el.questionNote.classList.add("hidden");
    }

    // Nav buttons
    el.btnPrev.disabled = state.index <= 0;
    el.btnNext.disabled = state.index >= total - 1;
    el.btnReveal.disabled = state.challengeMode || showCorrectNow || optKeys.length === 0;
    el.btnReveal.classList.toggle("hidden", state.challengeMode || state.alwaysShow);
  }

  function handleAnswer(q, chosenKey) {
    const prevRecord = state.answers[q.uid] || null;

    // Ignore clicks if question is already locked
    if (prevRecord && prevRecord.solved) return;
    if (state.revealed[q.uid]) return;
    if (state.challengeMode && prevRecord) return;

    const isCorrect = chosenKey === q.a;
    const prevWrong = prevRecord ? (prevRecord.wrongChoices || []).slice() : [];

    // Ignore duplicate click on an already-tried wrong choice
    if (!isCorrect && prevWrong.includes(chosenKey)) return;

    if (isCorrect) {
      state.answers[q.uid] = {
        wrongChoices: prevWrong,
        solved: true,
        chosen: chosenKey,
        correct: prevWrong.length === 0,
      };
    } else {
      prevWrong.push(chosenKey);
      state.answers[q.uid] = {
        wrongChoices: prevWrong,
        solved: false,
        chosen: chosenKey,
        correct: false,
      };
    }

    if (state.challengeMode && !prevRecord) {
      if (isCorrect) {
        state.challengeStreak += 1;
        if (state.challengeStreak > state.bestStreak) {
          state.bestStreak = state.challengeStreak;
        }
      } else {
        state.challengeStreak = 0;
      }
    }

    saveState();
    render();
  }

  // ---- Navigation ----
  function goPrev() {
    if (state.index > 0) {
      state.index -= 1;
      render();
      saveState();
    }
  }

  function goNext() {
    if (state.index < state.deck.length - 1) {
      state.index += 1;
      render();
      saveState();
    }
  }

  function jumpToDocNumber(num) {
    const targetNo = clamp(num, 1, 1000);
    // Find inside current deck first
    let idx = state.deck.findIndex((q) => q.no === targetNo);
    if (idx >= 0) {
      state.index = idx;
      render();
      saveState();
      return;
    }
    // Otherwise switch to full 1-1000 range and jump there
    const qMatch = QUESTIONS.find((q) => q.no === targetNo) || QUESTIONS.find((q) => q.no >= targetNo);
    if (!qMatch) return;
    state.filterMode = "range";
    state.start = 1;
    state.end = 1000;
    el.inputStart.value = "1";
    el.inputEnd.value = "1000";
    rebuildDeck(qMatch.uid, false);
  }

  // ---- Drawer (Navigator & Full-Text Search) ----
  function openDrawer() {
    el.drawerBackdrop.classList.remove("hidden");
    el.questionDrawer.classList.remove("hidden");
    renderDrawerContent();
    setTimeout(() => el.drawerSearchInput.focus(), 40);
  }

  function closeDrawer() {
    el.drawerBackdrop.classList.add("hidden");
    el.questionDrawer.classList.add("hidden");
  }

  function normalizeTr(str) {
    return str
      .toLocaleLowerCase("tr-TR")
      .replace(/\s+/g, " ")
      .trim();
  }

  function renderDrawerContent() {
    const query = normalizeTr(el.drawerSearchInput.value);
    el.drawerContent.innerHTML = "";

    if (query.length > 0) {
      // Search across ALL 999 questions
      const matches = [];
      for (let i = 0; i < QUESTIONS.length; i++) {
        const q = QUESTIONS[i];
        const hay = normalizeTr(
          `${q.label} ${q.q} ${Object.values(q.o).join(" ")}`
        );
        if (hay.includes(query)) {
          matches.push(q);
          if (matches.length >= 120) break;
        }
      }
      el.drawerSearchMeta.textContent =
        matches.length >= 120
          ? "İlk 120 eşleşme gösteriliyor..."
          : `${matches.length} soru bulundu.`;

      const listEl = document.createElement("div");
      listEl.className = "search-results-list";

      if (matches.length === 0) {
        listEl.innerHTML = `<p style="color:var(--text-muted);font-size:0.9rem;">Eşleşen soru bulunamadı.</p>`;
      } else {
        matches.forEach((q) => {
          const item = document.createElement("button");
          item.type = "button";
          item.className = "search-result-item";
          const ans = state.answers[q.uid];
          const status = ans ? (ans.correct ? "✓ Doğru" : "✕ Yanlış") : "";
          item.innerHTML = `
            <div class="search-result-top">
              <span><strong>#${q.label}</strong> · TEST ${q.test}</span>
              <span>${status}</span>
            </div>
            <div class="search-result-q"></div>
          `;
          item.querySelector(".search-result-q").textContent = q.q;
          item.addEventListener("click", () => {
            const idx = state.deck.findIndex((d) => d.uid === q.uid);
            if (idx >= 0) {
              state.index = idx;
              render();
              saveState();
            } else {
              state.filterMode = "range";
              state.start = 1;
              state.end = 1000;
              el.inputStart.value = "1";
              el.inputEnd.value = "1000";
              rebuildDeck(q.uid, false);
            }
            closeDrawer();
          });
          listEl.appendChild(item);
        });
      }
      el.drawerContent.appendChild(listEl);
      return;
    }

    // Default grid view for active deck
    el.drawerSearchMeta.textContent = `Aktif sette ${state.deck.length} soru var. Tıklayarak atlayabilirsiniz.`;
    const grid = document.createElement("div");
    grid.className = "drawer-grid";
    const frag = document.createDocumentFragment();
    const activeUid = state.deck[state.index] ? state.deck[state.index].uid : null;

    state.deck.forEach((q, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "grid-q-btn";
      btn.textContent = q.label;
      if (q.uid === activeUid) btn.classList.add("is-current");
      const ans = state.answers[q.uid];
      if (ans) btn.classList.add(ans.correct ? "is-correct" : "is-wrong");
      if (state.favorites[q.uid]) btn.classList.add("is-fav");
      btn.addEventListener("click", () => {
        state.index = idx;
        render();
        saveState();
        closeDrawer();
      });
      frag.appendChild(btn);
    });

    grid.appendChild(frag);
    el.drawerContent.appendChild(grid);

    const activeBtn = grid.querySelector(".is-current");
    if (activeBtn) {
      activeBtn.scrollIntoView({ block: "center" });
    }
  }

  // ---- Event Listeners ----
  function bindEvents() {
    el.themeToggleBtn.addEventListener("click", toggleTheme);

    el.chkAlwaysShow.addEventListener("change", () => {
      state.alwaysShow = el.chkAlwaysShow.checked;
      if (state.alwaysShow && state.challengeMode) {
        state.challengeMode = false;
        el.chkChallenge.checked = false;
        syncChallengeTimer();
      }
      render();
      saveState();
    });

    el.chkChallenge.addEventListener("change", () => {
      state.challengeMode = el.chkChallenge.checked;
      if (state.challengeMode) {
        state.alwaysShow = false;
        el.chkAlwaysShow.checked = false;
        state.challengeStreak = 0;
        state.challengeSeconds = 0;
      }
      syncChallengeTimer();
      render();
      saveState();
    });

    el.chkShuffle.addEventListener("change", () => {
      state.shuffleMode = el.chkShuffle.checked;
      rebuildDeck(null, false);
    });

    el.chkShuffleOpts.addEventListener("change", () => {
      state.shuffleOpts = el.chkShuffleOpts.checked;
      state.optionOrders = {};
      render();
      saveState();
    });

    [el.inputStart, el.inputEnd].forEach((inp) => {
      inp.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter") {
          ev.preventDefault();
          el.btnApplyRange.click();
        }
      });
    });

    el.btnApplyRange.addEventListener("click", () => {
      const s = clamp(parseInt(el.inputStart.value, 10) || 1, 1, 1000);
      const e = clamp(parseInt(el.inputEnd.value, 10) || 1000, 1, 1000);
      state.start = Math.min(s, e);
      state.end = Math.max(s, e);
      el.inputStart.value = String(state.start);
      el.inputEnd.value = String(state.end);
      state.filterMode = "range";
      rebuildDeck(null, false);
    });

    el.btnShuffleNow.addEventListener("click", () => {
      const s = clamp(parseInt(el.inputStart.value, 10) || 1, 1, 1000);
      const e = clamp(parseInt(el.inputEnd.value, 10) || 1000, 1, 1000);
      state.start = Math.min(s, e);
      state.end = Math.max(s, e);
      el.inputStart.value = String(state.start);
      el.inputEnd.value = String(state.end);
      state.filterMode = "range";
      state.shuffleMode = true;
      el.chkShuffle.checked = true;
      rebuildDeck(null, true);
    });

    document.querySelectorAll(".preset-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const s = Number(btn.dataset.start);
        const e = Number(btn.dataset.end);
        state.start = s;
        state.end = e;
        el.inputStart.value = String(s);
        el.inputEnd.value = String(e);
        state.filterMode = "range";
        rebuildDeck(null, false);
      });
    });

    el.btnFilterWrong.addEventListener("click", () => {
      state.filterMode = state.filterMode === "wrong" ? "range" : "wrong";
      rebuildDeck(null, false);
    });

    el.btnFilterFav.addEventListener("click", () => {
      state.filterMode = state.filterMode === "fav" ? "range" : "fav";
      rebuildDeck(null, false);
    });

    el.btnClearFilter.addEventListener("click", () => {
      state.filterMode = "range";
      state.start = 1;
      state.end = 1000;
      el.inputStart.value = "1";
      el.inputEnd.value = "1000";
      rebuildDeck(null, false);
    });

    el.btnJump.addEventListener("click", () => {
      const n = parseInt(el.inputJump.value, 10);
      if (!isNaN(n)) {
        jumpToDocNumber(n);
        el.inputJump.value = "";
      }
    });

    el.inputJump.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") {
        ev.preventDefault();
        el.btnJump.click();
      }
    });

    el.btnResetProgress.addEventListener("click", () => {
      const answeredCount = Object.keys(state.answers).length;
      if (answeredCount === 0 && Object.keys(state.revealed).length === 0) return;
      if (confirm("Tüm çözülmüş soru geçmişini ve doğru/yanlış sayaçlarını sıfırlamak istiyor musunuz?")) {
        state.answers = {};
        state.revealed = {};
        state.challengeStreak = 0;
        state.challengeSeconds = 0;
        if (state.filterMode === "wrong") state.filterMode = "range";
        rebuildDeck(null, false);
      }
    });

    el.btnToggleFav.addEventListener("click", () => {
      const q = state.deck[state.index];
      if (!q) return;
      if (state.favorites[q.uid]) delete state.favorites[q.uid];
      else state.favorites[q.uid] = true;
      saveState();
      render();
    });

    el.btnPrev.addEventListener("click", goPrev);
    el.btnNext.addEventListener("click", goNext);
    el.btnReveal.addEventListener("click", () => {
      const q = state.deck[state.index];
      if (!q || state.challengeMode) return;
      state.revealed[q.uid] = true;
      render();
    });

    // Drawer events
    el.drawerToggleBtn.addEventListener("click", openDrawer);
    el.drawerCloseBtn.addEventListener("click", closeDrawer);
    el.drawerBackdrop.addEventListener("click", closeDrawer);
    el.drawerSearchInput.addEventListener("input", renderDrawerContent);

    // Keyboard shortcuts
    document.addEventListener("keydown", (ev) => {
      const tag = (ev.target && ev.target.tagName) || "";
      const isInputFocused = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";

      if (ev.key === "Escape" && !el.questionDrawer.classList.contains("hidden")) {
        closeDrawer();
        return;
      }

      if (isInputFocused) return;
      if (!el.questionDrawer.classList.contains("hidden")) return;

      const key = ev.key.toLowerCase();
      if (ev.key === "ArrowRight" || ev.key === "Enter") {
        ev.preventDefault();
        goNext();
      } else if (ev.key === "ArrowLeft") {
        ev.preventDefault();
        goPrev();
      } else if (key === "t") {
        ev.preventDefault();
        toggleTheme();
      } else if (key === "f") {
        ev.preventDefault();
        el.btnToggleFav.click();
      } else if (key === "g") {
        ev.preventDefault();
        openDrawer();
      } else if (["a", "b", "c", "d", "1", "2", "3", "4"].includes(key)) {
        const idxMap = { a: 0, b: 1, c: 2, d: 3, "1": 0, "2": 1, "3": 2, "4": 3 };
        const idx = idxMap[key];
        const btn = el.optionsList.querySelector(`.option-btn[data-display-index="${idx}"]`);
        if (btn && !btn.disabled) {
          ev.preventDefault();
          btn.click();
        }
      }
    });
  }

  // ---- Init ----
  function init() {
    initTheme();
    loadState();

    el.metaSummary.textContent = `${QUESTIONS.length} soru · TEST 1–10`;
    el.inputStart.value = String(state.start);
    el.inputEnd.value = String(state.end);
    el.chkAlwaysShow.checked = state.alwaysShow;
    el.chkChallenge.checked = state.challengeMode;
    el.chkShuffle.checked = state.shuffleMode;
    el.chkShuffleOpts.checked = state.shuffleOpts;

    bindEvents();
    syncChallengeTimer();
    rebuildDeck(state._restoreUid || null, false);
  }

  init();
})();
