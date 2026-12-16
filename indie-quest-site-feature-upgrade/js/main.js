const $ = id => document.getElementById(id);
const searchInput = $('searchInput');
const searchForm = $('searchForm');
const gameGrid = $('gameGrid');
const resultCount = $('resultCount');
const emptyState = $('emptyState');
const searchStatus = $('searchStatus');
const loadMoreButton = $('loadMore');
const rawgCredit = $('rawgCredit');
const genreFilter = $('genreFilter');
const sortOrder = $('sortOrder');
const favoritesToggle = $('favoritesToggle');

let currentQuery = '';
let currentPage = 1;
let currentGenre = '';
let currentOrdering = '-added';
let currentResults = [];
let requestController = null;
let debounceTimer = null;
let showingFavorites = false;
let activeGuideKey = '';
let activeGuideTitle = '';

const FAVORITES_KEY = 'indieQuestFavoritesV1';
const NOTES_KEY = 'indieQuestGuideNotesV1';
const readStore = key => { try { return JSON.parse(localStorage.getItem(key) || '{}'); } catch { return {}; } };
const writeStore = (key, value) => localStorage.setItem(key, JSON.stringify(value));
const favorites = () => readStore(FAVORITES_KEY);
const guideNotes = () => readStore(NOTES_KEY);

const guides = {
  cup: { category: 'SIMULATION GUIDE / 01', title: 'Cup and Counter', lead: 'カフェ運営を楽しむシミュレーションゲーム。', sections: [['最初に確認したいこと', 'チュートリアルや画面内の案内を確認し、注文受付・商品準備・会計の基本操作を試しましょう。'], ['初心者向けの進め方', '序盤は一度に多くの作業を抱えず、注文をひとつずつ処理して流れを覚えるのがおすすめです。'], ['攻略メモ', '設備やメニューの解放条件など、実際のプレイで確認できた情報を追記してください。']] },
  shipping: { category: 'SIMULATION GUIDE / 02', title: 'Shipping Store Simulator 2037', lead: '配送ショップの運営をテーマにしたシミュレーション。', sections: [['最初に確認したいこと', '受付から荷物の処理、受け渡しまで、ゲーム内で示される基本フローを順番に確認します。'], ['初心者向けの進め方', '依頼内容や荷物の種類を見落とさないようにし、作業スペースを整理して進めましょう。'], ['攻略メモ', '収益につながる設備投資や作業時間を短縮する方法を、プレイ検証後に記録します。']] },
  dig: { category: 'ADVENTURE GUIDE / 03', title: '超大発掘', lead: '地中を探索して発掘を進めるゲーム。', sections: [['最初に確認したいこと', '操作方法、発掘できる範囲、道具の使い方を確認しましょう。'], ['初心者向けの進め方', '新しいエリアに進む前に、現在のエリアで見つけられるものや必要な条件を整理します。'], ['攻略メモ', 'レアアイテムの場所や効率的な掘り進め方など、確認できた情報を追記してください。']] }
};

function escapeHTML(value = '') {
  return String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}
function rawgUrl(game) { return `https://rawg.io/games/${encodeURIComponent(game.slug || game.id)}`; }
function showLocalGames() {
  currentResults = [];
  gameGrid.innerHTML = `
    <article class="game-card"><div class="game-visual visual-cup"><span class="visual-tag">SIMULATION</span><div class="cup-icon">☕</div><span class="visual-number">01</span></div><div class="game-info"><div class="meta"><span>SIMULATION</span><span>GUIDE 01</span></div><h3>Cup and Counter</h3><p>小さなカフェを切り盛りする、カジュアル経営シミュレーション。</p><button class="text-link guide-open" data-guide="cup">攻略ガイドを見る ↗</button></div></article>
    <article class="game-card"><div class="game-visual visual-shipping"><span class="visual-tag">SIMULATION</span><div class="shipping-icon">▣</div><span class="visual-number">02</span></div><div class="game-info"><div class="meta"><span>SIMULATION</span><span>GUIDE 02</span></div><h3>Shipping Store Simulator 2037</h3><p>配送ショップを運営し、注文と店舗を管理するシミュレーター。</p><button class="text-link guide-open" data-guide="shipping">攻略ガイドを見る ↗</button></div></article>
    <article class="game-card"><div class="game-visual visual-dig"><span class="visual-tag">ADVENTURE</span><div class="dig-icon">✧</div><span class="visual-number">03</span></div><div class="game-info"><div class="meta"><span>ADVENTURE</span><span>GUIDE 03</span></div><h3>超大発掘</h3><p>地中に眠るものを掘り当てる、探索・発掘系ゲーム。</p><button class="text-link guide-open" data-guide="dig">攻略ガイドを見る ↗</button></div></article>`;
  resultCount.textContent = '03 TITLES'; searchStatus.textContent = '掲載中のピックアップゲーム';
  emptyState.hidden = true; loadMoreButton.hidden = true; rawgCredit.hidden = true;
  document.querySelectorAll('.guide-open').forEach(button => button.addEventListener('click', () => openSampleGuide(button.dataset.guide)));
}
function openSampleGuide(key) {
  const guide = guides[key]; activeGuideKey = `sample-${key}`; activeGuideTitle = guide.title;
  $('dialogCategory').textContent = guide.category; $('dialogTitle').textContent = guide.title; $('dialogLead').textContent = guide.lead;
  $('dialogContent').innerHTML = guide.sections.map(([h, b]) => `<section><h3>${escapeHTML(h)}</h3><p>${escapeHTML(b)}</p></section>`).join('');
  $('guideNotes').value = guideNotes()[activeGuideKey] || ''; $('guideSaveStatus').textContent = 'メモはこのブラウザ内に保存されます。';
  $('guideDialog').showModal();
}
function isFavorite(id) { return Boolean(favorites()[String(id)]); }
function toggleFavorite(game) {
  const saved = favorites(); const id = String(game.id);
  if (saved[id]) delete saved[id]; else saved[id] = game;
  writeStore(FAVORITES_KEY, saved);
  if (showingFavorites) renderFavorites(); else refreshFavoriteButtons();
}
function refreshFavoriteButtons() {
  document.querySelectorAll('[data-favorite-id]').forEach(button => {
    const active = isFavorite(button.dataset.favoriteId);
    button.classList.toggle('is-favorite', active); button.textContent = active ? '♥ 保存済み' : '♡ お気に入り';
    button.setAttribute('aria-pressed', String(active));
  });
}
function gameCard(game) {
  const safeImage = typeof game.background_image === 'string' && game.background_image.startsWith('https://') ? game.background_image : '';
  const image = safeImage ? `<img class="api-game-image" src="${escapeHTML(safeImage)}" alt="${escapeHTML(game.name)}" loading="lazy">` : '<div class="api-game-placeholder">INDIE<br>QUEST</div>';
  const genres = (game.genres || []).map(item => typeof item === 'string' ? item : item.name).slice(0, 3).join(' / ') || 'ジャンル情報なし';
  const platforms = (game.platforms || []).map(item => typeof item === 'string' ? item : item.platform?.name).filter(Boolean).slice(0, 4).join('・');
  const rating = game.rating ? `★ ${Number(game.rating).toFixed(1)} / 5` : '評価情報なし';
  const saved = isFavorite(game.id);
  return `<article class="game-card api-game-card">
    <div class="api-game-visual">${image}<span class="api-game-rating">${escapeHTML(rating)}</span></div>
    <div class="game-info"><div class="meta"><span>${escapeHTML(genres)}</span><span>${game.metacritic ? `MC ${escapeHTML(game.metacritic)}` : 'RAWG DATABASE'}</span></div>
      <h3>${escapeHTML(game.name)}</h3><p>発売日：${escapeHTML(game.released ? game.released.replaceAll('-', '/') : '情報なし')}<br>${escapeHTML(platforms || '対応機種情報なし')}</p>
      <div class="card-actions"><button class="text-link detail-open" data-game-id="${escapeHTML(game.id)}">詳細を見る ↗</button><button class="favorite-button ${saved ? 'is-favorite' : ''}" data-favorite-id="${escapeHTML(game.id)}" aria-pressed="${saved}">${saved ? '♥ 保存済み' : '♡ お気に入り'}</button><button class="text-link guide-open-api" data-game-id="${escapeHTML(game.id)}" data-game-title="${escapeHTML(game.name)}">攻略メモ ↗</button></div>
    </div></article>`;
}
function renderApiGames(games, append = false) {
  const cards = games.map(gameCard).join('');
  if (!append) gameGrid.innerHTML = cards; else gameGrid.insertAdjacentHTML('beforeend', cards);
  bindCardActions();
}
function bindCardActions() {
  document.querySelectorAll('[data-favorite-id]').forEach(button => button.addEventListener('click', () => {
    const game = currentResults.find(item => String(item.id) === button.dataset.favoriteId) || favorites()[button.dataset.favoriteId];
    if (game) toggleFavorite(game);
  }));
  document.querySelectorAll('.detail-open').forEach(button => button.addEventListener('click', () => openGameDetails(button.dataset.gameId)));
  document.querySelectorAll('.guide-open-api').forEach(button => button.addEventListener('click', () => openGameGuide(button.dataset.gameId, button.dataset.gameTitle)));
}
async function openGameDetails(id) {
  $('detailTitle').textContent = '読み込み中...'; $('detailBody').innerHTML = '<p>ゲームの詳細情報を取得しています。</p>';
  $('detailRawgLink').href = `https://rawg.io/games/${encodeURIComponent(id)}`; $('detailDialog').showModal();
  try {
    const response = await fetch(`/api/game?id=${encodeURIComponent(id)}`); const game = await response.json();
    if (!response.ok) throw new Error(game.error || '詳細情報を取得できませんでした。');
    $('detailTitle').textContent = game.name;
    const description = game.description || '説明文はRAWGに登録されていません。';
    const rows = [ ['発売日', game.released || '情報なし'], ['ジャンル', (game.genres || []).join('・') || '情報なし'], ['対応機種', (game.platforms || []).join('・') || '情報なし'], ['開発会社', (game.developers || []).join('・') || '情報なし'], ['販売会社', (game.publishers || []).join('・') || '情報なし'], ['評価', game.rating ? `${game.rating} / 5` : '情報なし'], ['Metacritic', game.metacritic ?? '情報なし'], ['平均プレイ時間', game.playtime ? `${game.playtime}時間` : '情報なし'] ];
    $('detailBody').innerHTML = `<p class="detail-description">${escapeHTML(description).replaceAll('\n', '<br>')}</p><dl>${rows.map(([k,v]) => `<div><dt>${escapeHTML(k)}</dt><dd>${escapeHTML(v)}</dd></div>`).join('')}</dl>${game.website ? `<p><a href="${escapeHTML(game.website)}" target="_blank" rel="noopener noreferrer">公式サイト ↗</a></p>` : ''}`;
    if (game.slug) $('detailRawgLink').href = `https://rawg.io/games/${encodeURIComponent(game.slug)}`;
  } catch (error) { $('detailBody').textContent = error.message; }
}
function openGameGuide(id, title) {
  activeGuideKey = `rawg-${id}`; activeGuideTitle = title;
  $('dialogCategory').textContent = 'PLAYER GUIDE / PERSONAL NOTES'; $('dialogTitle').textContent = title;
  $('dialogLead').textContent = 'このゲームについて、自分で確認した攻略情報を記録できます。';
  $('dialogContent').innerHTML = `<section><h3>攻略メモのヒント</h3><ul><li>序盤に優先したい操作・設定</li><li>効率のよい進行方法やアイテムの場所</li><li>難所の突破方法、注意点、アップデートによる変更</li></ul></section>`;
  $('guideNotes').value = guideNotes()[activeGuideKey] || ''; $('guideSaveStatus').textContent = 'メモはこのブラウザ内に保存されます。';
  $('guideDialog').showModal();
}
$('saveGuideNotes').addEventListener('click', () => {
  if (!activeGuideKey) return;
  const notes = guideNotes(); notes[activeGuideKey] = $('guideNotes').value; writeStore(NOTES_KEY, notes);
  $('guideSaveStatus').textContent = '保存しました！このブラウザで次回も確認できます。';
});
async function searchGames(query = searchInput.value, page = 1, forceCatalog = false) {
  const cleanQuery = query.trim(); currentQuery = cleanQuery; currentGenre = genreFilter.value; currentOrdering = sortOrder.value; showingFavorites = false;
  favoritesToggle.classList.remove('active'); favoritesToggle.setAttribute('aria-pressed', 'false');
  if (!cleanQuery && !currentGenre && !forceCatalog && currentOrdering === '-added') { showLocalGames(); return; }
  if (requestController) requestController.abort(); requestController = new AbortController(); currentPage = page;
  searchStatus.textContent = '世界中のゲームを検索しています...'; emptyState.hidden = true; loadMoreButton.hidden = true;
  if (page === 1) gameGrid.innerHTML = '<div class="search-loading">世界中のゲームを検索中...</div>';
  const params = new URLSearchParams({ q: cleanQuery, page: String(page), genre: currentGenre, ordering: currentOrdering });
  try {
    const response = await fetch(`/api/search?${params}`, { signal: requestController.signal }); const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'ゲーム検索に失敗しました。');
    const results = data.results || []; currentResults = page === 1 ? results : currentResults.concat(results);
    renderApiGames(results, page > 1); resultCount.textContent = `${Number(data.count || 0).toLocaleString()} RESULTS`;
    const label = cleanQuery ? `「${cleanQuery}」` : '選択したジャンル';
    searchStatus.textContent = `${label}：${Number(data.count || 0).toLocaleString()}件 / ${currentOrdering === '-rating' ? '高評価順' : currentOrdering === '-released' ? '新作順' : currentOrdering === 'name' ? '名前順' : '人気・追加順'}`;
    emptyState.hidden = results.length > 0 || page > 1; emptyState.textContent = '該当するゲームが見つかりませんでした。条件を変えて試してください。';
    rawgCredit.hidden = false; loadMoreButton.hidden = !data.next;
  } catch (error) {
    if (error.name === 'AbortError') return;
    gameGrid.innerHTML = ''; searchStatus.textContent = '検索を完了できませんでした。'; emptyState.hidden = false;
    emptyState.textContent = error.message.includes('API key') ? '検索APIの設定がまだ完了していません。サイト管理者がVercelにRAWG_API_KEYを設定してください。' : error.message;
    rawgCredit.hidden = true;
  }
}
function renderFavorites() {
  showingFavorites = true; const saved = Object.values(favorites());
  favoritesToggle.classList.add('active'); favoritesToggle.setAttribute('aria-pressed', 'true');
  gameGrid.innerHTML = saved.map(gameCard).join(''); bindCardActions();
  resultCount.textContent = `${saved.length} SAVED`; searchStatus.textContent = 'このブラウザに保存したお気に入りゲーム';
  emptyState.hidden = saved.length > 0; emptyState.textContent = 'お気に入りはまだありません。ゲームカードの「♡ お気に入り」から保存できます。';
  loadMoreButton.hidden = true; rawgCredit.hidden = saved.length === 0;
}
searchForm.addEventListener('submit', event => { event.preventDefault(); clearTimeout(debounceTimer); searchGames(searchInput.value, 1); });
searchInput.addEventListener('input', () => { clearTimeout(debounceTimer); debounceTimer = setTimeout(() => { if (searchInput.value.trim().length >= 2 || genreFilter.value) searchGames(searchInput.value, 1); else if (!searchInput.value.trim()) showLocalGames(); }, 500); });
genreFilter.addEventListener('change', () => searchGames(searchInput.value, 1, true));
sortOrder.addEventListener('change', () => searchGames(searchInput.value, 1, true));
$('rankingButton').addEventListener('click', () => { sortOrder.value = '-added'; genreFilter.value = ''; searchGames('', 1, true); });
favoritesToggle.addEventListener('click', () => showingFavorites ? searchGames(searchInput.value, 1) : renderFavorites());
loadMoreButton.addEventListener('click', () => searchGames(currentQuery, currentPage + 1));
$('dialogClose').addEventListener('click', () => $('guideDialog').close());
document.querySelectorAll('[data-close]').forEach(button => button.addEventListener('click', () => $(button.dataset.close).close()));
$('guideDialog').addEventListener('click', event => { if (event.target === $('guideDialog')) $('guideDialog').close(); });
$('detailDialog').addEventListener('click', event => { if (event.target === $('detailDialog')) $('detailDialog').close(); });
const menuToggle = $('menuToggle'); const mainNav = $('mainNav');
menuToggle.addEventListener('click', () => { const open = mainNav.classList.toggle('open'); menuToggle.setAttribute('aria-expanded', String(open)); });
mainNav.querySelectorAll('a').forEach(link => link.addEventListener('click', () => { mainNav.classList.remove('open'); menuToggle.setAttribute('aria-expanded', 'false'); }));
showLocalGames();
