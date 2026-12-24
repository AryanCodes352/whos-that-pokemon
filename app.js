(() => {
  'use strict';

  const DATA = window.POKEMON_DATA || [];
  const SPRITE_BASE = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/';
  const LOCAL_SPRITE = (id) => `sprites/${id}.webp`;
  const REGIONS = { 1: 'Kanto', 2: 'Johto', 3: 'Hoenn', 4: 'Sinnoh', 5: 'Unova', 6: 'Kalos', 7: 'Alola', 8: 'Galar' };

  const TYPE_COLORS = {
    normal: '#a8a878', fire: '#f08030', water: '#6890f0', electric: '#f8d030',
    grass: '#78c850', ice: '#98d8d8', fighting: '#c03028', poison: '#a040a0',
    ground: '#e0c068', flying: '#a890f0', psychic: '#f85888', bug: '#a8b820',
    rock: '#b8a038', ghost: '#705898', dragon: '#7038f8', dark: '#705848',
    steel: '#b8b8d0', fairy: '#ee99ac',
  };

  const DISPLAY_OVERRIDES = {
    'nidoran-f': 'Nidoran♀', 'nidoran-m': 'Nidoran♂',
    'mr-mime': 'Mr. Mime', 'mr-rime': 'Mr. Rime', 'mime-jr': 'Mime Jr.',
    'ho-oh': 'Ho-Oh', 'porygon-z': 'Porygon-Z', 'type-null': 'Type: Null',
    'jangmo-o': 'Jangmo-o', 'hakamo-o': 'Hakamo-o', 'kommo-o': 'Kommo-o',
    'tapu-koko': 'Tapu Koko', 'tapu-lele': 'Tapu Lele', 'tapu-bulu': 'Tapu Bulu', 'tapu-fini': 'Tapu Fini',
    farfetchd: "Farfetch'd", sirfetchd: "Sirfetch'd",
  };

  // Alternate/default forms in the dataset use suffixes; accept the plain species name too.
  const FORM_SUFFIXES = [
    'red-striped', 'single-strike', 'full-belly', 'red-meteor', 'incarnate',
    'disguised', 'ordinary', 'standard', 'altered', 'average', 'midday',
    'shield', 'baile', 'solo', 'amped', 'plant', 'land', 'normal', 'male', 'ice', '50',
  ];

  const $ = (id) => document.getElementById(id);
  const ui = {
    score: $('score'), streak: $('streak'), best: $('best'),
    genSelect: $('gen-select'), difficultySelect: $('difficulty-select'), newRound: $('new-round'),
    roundLabel: $('round-label'), caughtProgress: $('caught-progress'),
    stage: $('stage'), artwork: $('artwork'), artFallback: $('art-fallback'),
    revealBanner: $('reveal-banner'), revealName: $('reveal-name'), revealTags: $('reveal-tags'),
    hints: $('hints'), hintBtn: $('hint-btn'), hintCost: $('hint-cost'), revealBtn: $('reveal-btn'),
    guessBtn: $('guess-btn'), guessInput: $('guess-input'), feedback: $('feedback'),
    nextRow: $('next-row'), nextBtn: $('next-btn'),
    caughtGrid: $('caught-grid'), collectionEmpty: $('collection-empty'),
    searchCaught: $('search-caught'), resetBtn: $('reset-btn'),
  };

  function load(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw === null ? fallback : JSON.parse(raw);
    } catch {
      return fallback;
    }
  }

  function save(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage unavailable */ }
  }

  const state = {
    current: null,
    recent: [],
    hintsShown: [],
    hintsUsed: 0,
    wrongGuesses: 0,
    answered: false,
    caught: new Set(load('wtp-caught', [])),
    score: 0,
    streak: 0,
    bestStreak: load('wtp-best-streak', 0),
    gen: 'all',
    difficulty: 'normal',
  };

  function capitalize(word) {
    return word ? word[0].toUpperCase() + word.slice(1) : word;
  }

  function baseName(name) {
    for (const suffix of FORM_SUFFIXES) {
      if (name.endsWith('-' + suffix)) return name.slice(0, -suffix.length - 1);
    }
    return name;
  }

  function displayName(mon) {
    if (DISPLAY_OVERRIDES[mon.name]) return DISPLAY_OVERRIDES[mon.name];
    return baseName(mon.name).split('-').map(capitalize).join(' ');
  }

  function normalize(value) {
    return String(value)
      .toLowerCase()
      .replace(/♀/g, 'f').replace(/♂/g, 'm')
      .replace(/[^a-z0-9]/g, '');
  }

  // Alias table: normalized answer -> Pokémon
  const aliases = new Map();
  function addAlias(alias, mon) {
    const key = normalize(alias);
    if (key) aliases.set(key, mon);
  }
  for (const mon of DATA) {
    addAlias(mon.name, mon);
    addAlias(mon.name.replace(/-/g, ' '), mon);
    addAlias(displayName(mon), mon);
    const base = baseName(mon.name);
    if (base !== mon.name) addAlias(base, mon);
  }
  addAlias('mister mime', aliases.get('mr-mime'));
  addAlias('mister rime', aliases.get('mr-rime'));
  if (aliases.get('nidoran-f')) {
    addAlias('nidoran female', aliases.get('nidoran-f'));
    addAlias('nidoran f', aliases.get('nidoran-f'));
  }
  if (aliases.get('nidoran-m')) {
    addAlias('nidoran male', aliases.get('nidoran-m'));
    addAlias('nidoran m', aliases.get('nidoran-m'));
  }

  function levenshtein(a, b) {
    if (Math.abs(a.length - b.length) > 1) return 2;
    let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const curr = [i];
      for (let j = 1; j <= b.length; j++) {
        curr[j] = Math.min(
          prev[j] + 1,
          curr[j - 1] + 1,
          prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
        );
      }
      prev = curr;
    }
    return prev[b.length];
  }

  function matchGuess(raw) {
    const key = normalize(raw);
    if (!key) return { mon: null, typo: false };
    if (aliases.has(key)) return { mon: aliases.get(key), typo: false };
    if (key.length < 5) return { mon: null, typo: false };
    // Forgive a single-character typo only when exactly one Pokémon is a match.
    const near = [];
    for (const [alias, mon] of aliases) {
      if (Math.abs(alias.length - key.length) <= 1 && levenshtein(key, alias) <= 1) {
        if (!near.some((entry) => entry.mon === mon)) near.push({ mon, typo: true });
      }
    }
    return near.length === 1 ? near[0] : { mon: null, typo: false };
  }

  function spriteUrl(mon) {
    return LOCAL_SPRITE(mon.id);
  }

  function typeTag(type) {
    const tag = document.createElement('span');
    tag.className = 'type-tag';
    tag.textContent = type;
    tag.style.background = TYPE_COLORS[type] || '#777';
    return tag;
  }

  function hintBank(mon) {
    const name = displayName(mon);
    const hints = [
      { key: 'type', label: 'Type', value: mon.types.map(capitalize).join(' / ') },
      { key: 'region', label: 'Region', value: (REGIONS[mon.gen] || 'Unknown') + ` (Gen ${mon.gen})` },
      { key: 'color', label: 'Color', value: mon.color },
      { key: 'shape', label: 'Shape', value: mon.shape },
      { key: 'habitat', label: 'Habitat', value: mon.habitat },
      { key: 'letter', label: 'Name', value: `Starts with "${name[0]}" · ${name.length} letters` },
      { key: 'dex', label: 'Dex No.', value: '#' + String(mon.id).padStart(3, '0') },
    ];
    if (mon.legendary) hints.push({ key: 'status', label: 'Status', value: 'Legendary' });
    if (mon.mythical) hints.push({ key: 'status', label: 'Status', value: 'Mythical' });
    return hints.filter((h) => h.value);
  }

  function makeHintChip(hint) {
    const chip = document.createElement('span');
    chip.className = 'hint-chip';
    chip.append(document.createTextNode(hint.label + ': '));
    const strong = document.createElement('strong');
    strong.textContent = hint.value;
    chip.append(strong);
    return chip;
  }

  function renderHints() {
    ui.hints.replaceChildren(...state.hintsShown.map(makeHintChip));
    const remaining = state.current ? hintBank(state.current).length - state.hintsShown.length : 0;
    ui.hintBtn.disabled = state.answered || remaining <= 0;
    ui.hintCost.textContent = remaining > 0 ? '(-20 pts)' : '(no hints left)';
  }

  function setFeedback(message, tone) {
    ui.feedback.textContent = message;
    ui.feedback.className = 'feedback' + (tone ? ' ' + tone : '');
  }

  function updateStats() {
    ui.score.textContent = state.score;
    ui.streak.textContent = state.streak;
    ui.best.textContent = state.bestStreak;
    ui.caughtProgress.textContent = `Caught ${state.caught.size} / ${DATA.length}`;
  }

  function poolForFilter() {
    return state.gen === 'all' ? DATA : DATA.filter((mon) => mon.gen === Number(state.gen));
  }

  function pickPokemon() {
    let pool = poolForFilter();
    const fresh = pool.filter((mon) => !state.recent.includes(mon.id));
    if (fresh.length) pool = fresh;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  function loadArtwork(mon) {
    const img = ui.artwork;
    let attempt = 0;
    const tryLoad = (url) => {
      const onError = () => {
        img.removeEventListener('error', onError);
        if (mon !== state.current) return; // ignore errors from a previous round
        if (attempt === 0) {
          attempt = 1;
          setTimeout(() => { if (mon === state.current) tryLoad(LOCAL_SPRITE(mon.id) + '?retry=1'); }, 120);
        } else if (attempt === 1) {
          attempt = 2;
          tryLoad(SPRITE_BASE + mon.id + '.png');
        } else {
          img.hidden = true;
          ui.artFallback.hidden = false;
        }
      };
      img.addEventListener('error', onError, { once: true });
      img.src = url;
    };
    ui.artFallback.hidden = true;
    img.hidden = false;
    tryLoad(LOCAL_SPRITE(mon.id));
  }

  function startRound() {
    const mon = pickPokemon();
    if (!mon) return;
    state.current = mon;
    state.recent.push(mon.id);
    if (state.recent.length > 25) state.recent.shift();
    state.hintsShown = [];
    state.hintsUsed = 0;
    state.wrongGuesses = 0;
    state.answered = false;

    ui.roundLabel.textContent = `#${String(mon.id).padStart(3, '0')} · ???????`;
    ui.stage.classList.remove('revealed', 'flash', 'shake');
    loadArtwork(mon);
    ui.artwork.alt = 'Mystery Pokémon silhouette';
    ui.artwork.classList.add('silhouette');
    ui.artwork.classList.remove('revealed');
    ui.revealBanner.hidden = true;
    ui.nextRow.hidden = true;
    ui.revealBtn.disabled = false;
    ui.guessInput.disabled = false;
    ui.guessInput.value = '';
    setFeedback('');

    // Starter hints based on difficulty
    const bank = hintBank(mon);
    const starters = state.difficulty === 'easy'
      ? ['type', 'letter']
      : state.difficulty === 'normal' ? ['type'] : [];
    for (const key of starters) {
      const hint = bank.find((h) => h.key === key);
      if (hint) { state.hintsShown.push(hint); state.hintsUsed++; }
    }
    renderHints();
    updateStats();
    ui.guessInput.focus();
  }

  function reveal(correct) {
    if (state.answered || !state.current) return;
    const mon = state.current;
    state.answered = true;

    ui.artwork.classList.remove('silhouette');
    ui.artwork.classList.add('revealed');
    ui.artwork.alt = displayName(mon);
    ui.revealName.textContent = displayName(mon);
    ui.revealTags.replaceChildren(...mon.types.map(typeTag));
    ui.revealBanner.hidden = false;
    ui.stage.classList.remove('flash');
    void ui.stage.offsetWidth; // restart animation
    ui.stage.classList.add('flash');

    ui.roundLabel.textContent = `#${String(mon.id).padStart(3, '0')} · ${displayName(mon)}`;
    ui.guessInput.disabled = true;
    ui.revealBtn.disabled = true;
    ui.hintBtn.disabled = true;
    ui.nextRow.hidden = false;
    return mon;
  }

  function handleCorrect(typo) {
    const mon = reveal(true);
    state.streak++;
    state.bestStreak = Math.max(state.bestStreak, state.streak);
    const base = Math.max(10, 100 - state.hintsUsed * 20 - state.wrongGuesses * 10);
    const streakBonus = Math.min(state.streak - 1, 5) * 5;
    const points = base + streakBonus;
    state.score += points;
    state.caught.add(mon.id);
    save('wtp-caught', [...state.caught]);
    save('wtp-best-streak', state.bestStreak);
    updateStats();
    renderCollection();
    const bonusNote = typo ? ' (typo forgiven)' : '';
    const streakNote = state.streak >= 3 ? ` · ${state.streak} in a row!` : '';
    setFeedback(`🎉 Correct${bonusNote}! +${points} pts${streakNote}`, 'good');
    ui.guessInput.value = '';
  }

  function handleReveal() {
    const mon = reveal(false);
    if (!mon) return;
    state.streak = 0;
    updateStats();
    setFeedback(`It was ${displayName(mon)}! Streak reset.`, 'info');
  }

  function handleGuess() {
    if (state.answered) return;
    const raw = ui.guessInput.value.trim();
    if (!raw) { setFeedback('Type a Pokémon name first.', 'info'); return; }

    const { mon, typo } = matchGuess(raw);
    if (mon && mon === state.current) {
      handleCorrect(typo);
      return;
    }
    state.wrongGuesses++;
    state.streak = 0;
    updateStats();
    const label = mon ? displayName(mon) : raw;
    setFeedback(`Not quite — "${label}" isn't it. Try again! (-10 pts)`, 'bad');
    ui.stage.classList.remove('shake');
    void ui.stage.offsetWidth;
    ui.stage.classList.add('shake');
    ui.guessInput.select();
  }

  function handleHint() {
    if (state.answered || !state.current) return;
    const bank = hintBank(state.current);
    if (state.hintsShown.length >= bank.length) return;
    state.hintsShown.push(bank[state.hintsShown.length]);
    state.hintsUsed++;
    renderHints();
    setFeedback(`Hint unlocked! (-20 pts on this round)`, 'info');
  }

  function renderCollection() {
    const query = normalize(ui.searchCaught.value);
    const caught = DATA.filter((mon) => state.caught.has(mon.id))
      .filter((mon) => !query || normalize(displayName(mon)).includes(query) || String(mon.id) === query);

    ui.collectionEmpty.hidden = caught.length > 0;
    if (state.caught.size === 0) {
      ui.collectionEmpty.textContent = 'No Pokémon caught yet — make your first guess!';
    } else if (caught.length === 0) {
      ui.collectionEmpty.textContent = 'No caught Pokémon match your search.';
    }

    const fragment = document.createDocumentFragment();
    for (const mon of caught) {
      const item = document.createElement('div');
      item.className = 'caught-item';
      item.title = `#${mon.id} ${displayName(mon)} · ${mon.types.map(capitalize).join(' / ')}`;

      const img = document.createElement('img');
      img.src = spriteUrl(mon);
      img.alt = displayName(mon);
      img.loading = 'lazy';
      img.addEventListener('error', () => { img.hidden = true; });

      const name = document.createElement('span');
      name.textContent = displayName(mon);

      const num = document.createElement('small');
      num.textContent = '#' + String(mon.id).padStart(3, '0');

      item.append(img, name, num);
      fragment.append(item);
    }
    ui.caughtGrid.replaceChildren(fragment);
  }

  ui.guessBtn.addEventListener('click', handleGuess);
  ui.guessInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      handleGuess();
    }
  });
  ui.hintBtn.addEventListener('click', handleHint);
  ui.revealBtn.addEventListener('click', handleReveal);
  ui.nextBtn.addEventListener('click', startRound);
  ui.newRound.addEventListener('click', () => {
    if (!state.answered) state.streak = 0;
    startRound();
  });
  ui.searchCaught.addEventListener('input', renderCollection);
  ui.resetBtn.addEventListener('click', () => {
    if (!confirm('Reset your score, streak, and Pokédex collection?')) return;
    state.caught.clear();
    state.streak = 0;
    state.bestStreak = 0;
    state.score = 0;
    state.recent = [];
    save('wtp-caught', []);
    save('wtp-best-streak', 0);
    ui.searchCaught.value = '';
    renderCollection();
    startRound();
  });

  ui.genSelect.addEventListener('change', () => { state.gen = ui.genSelect.value; startRound(); });
  ui.difficultySelect.addEventListener('change', () => { state.difficulty = ui.difficultySelect.value; startRound(); });

  document.addEventListener('keydown', (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const tag = document.activeElement && document.activeElement.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    const key = event.key.toLowerCase();
    if (key === 'h') handleHint();
    else if (key === 'r') handleReveal();
    else if (key === 'n') startRound();
    else if (key === 'enter' && state.answered) startRound();
  });

  renderCollection();
  startRound();
})();
