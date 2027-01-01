const statusBadge = document.getElementById('status-badge');
const loadAny = (urls, name) => new Promise(async (resolve, reject) => {
  for (const src of urls) {
    try {
      await new Promise((res, rej) => {
        const s = document.createElement('script');
        s.src = src;
        s.onload = res;
        s.onerror = rej;
        document.head.appendChild(s);
      });
      return resolve();
    } catch (e) {}
  }
  reject(new Error(`${name} 失敗`));
});

(async () => {
  try {
    const jsd = 'https://' + 'cdn.jsdelivr' + '.net', gst = 'https://' + 'www.gstatic' + '.com';
    await loadAny([jsd + '/npm/lightweight-charts@4.2.0/dist/lightweight-charts.standalone.production.js', 'https://' + 'unpkg' + '.com/lightweight-charts@4.2.0/dist/lightweight-charts.standalone.production.js'], '圖表');
    await loadAny([gst + '/firebasejs/10.12.2/firebase-app-compat.js', jsd + '/npm/firebase@10.12.2/firebase-app-compat.js'], 'Firebase');
    await loadAny([gst + '/firebasejs/10.12.2/firebase-firestore-compat.js', jsd + '/npm/firebase@10.12.2/firebase-firestore-compat.js'], 'Firestore');
    initApp();
  } catch (e) {
    statusBadge.style.color = '#ef5350';
    statusBadge.textContent = `❌ ${e.message}`;
  }
})();

function initApp() {
  firebase.initializeApp({
    apiKey: "AIzaSyCuVx7WNM4P6FA38p7iWHDnY4s1lz7lnRI",
    authDomain: "my-trading-chart" + ".firebaseapp.com",
    projectId: "my-trading-chart",
    storageBucket: "my-trading-chart" + ".firebasestorage.app",
    messagingSenderId: "465125050422",
    appId: "1:465125050422:web:4c2b050ab549c675767097"
  });
  const db = firebase.firestore();
  const chartsWrapper = document.getElementById('charts-wrapper');
  const chartContainer = document.getElementById('chart-container');
  const volumeContainer = document.getElementById('volume-container');
  const subIndicatorContainer = document.getElementById('sub-indicator-container');
  const resizerMainVol = document.getElementById('resizer-main-vol');
  const resizerVolSub = document.getElementById('resizer-vol-sub');
  const drawCanvas = document.getElementById('draw-canvas');
  const drawCtx = drawCanvas.getContext('2d');
  const ohlcLegend = document.getElementById('ohlc-legend');
  const volLegend = document.getElementById('vol-legend');
  const subLegend = document.getElementById('sub-legend');

  if (ohlcLegend) {
    ohlcLegend.style.background = '#131722';
    ohlcLegend.style.display = 'inline-block';
    ohlcLegend.style.width = 'fit-content';
    ohlcLegend.style.maxWidth = 'calc(100% - 90px)';
    ohlcLegend.style.borderRadius = '4px';
  }
  if (volLegend) volLegend.style.background = '#131722';
  if (subLegend) subLegend.style.background = '#131722';

  const symbolSelect = document.getElementById('symbol-select');
  const intervalSelect = document.getElementById('interval-select'), customInput = document.getElementById('custom-symbol'), searchBtn = document.getElementById('search-btn');
  const favBtn = document.getElementById('fav-btn'), manageFavBtn = document.getElementById('manage-fav-btn');
  const layerBtnsGroup = document.getElementById('layer-btns-group');
  const layerButtons = layerBtnsGroup ? [...layerBtnsGroup.querySelectorAll('.layer-btn')] : [];
  const assignLayersGroup = document.getElementById('assign-layers-group');
  const assignLayerButtons = assignLayersGroup ? [...assignLayersGroup.querySelectorAll('.assign-layer-btn')] : [];
  const watchlistBackdrop = document.getElementById('watchlist-modal-backdrop');
  const watchlistModal = document.getElementById('watchlist-modal');
  const closeWlBtn = document.getElementById('close-wl-btn');
  const wlNewGroupInput = document.getElementById('wl-new-group-input');
  const wlAddGroupBtn = document.getElementById('wl-add-group-btn');
  const wlAddSymInput = document.getElementById('wl-add-sym-input');
  const wlLookupNameBtn = document.getElementById('wl-lookup-name-btn');
  const wlAddNameInput = document.getElementById('wl-add-name-input');
  const wlTargetGroupSelect = document.getElementById('wl-target-group-select');
  const wlAddItemBtn = document.getElementById('wl-add-item-btn');
  const wlLookupHint = document.getElementById('wl-lookup-hint');
  const wlGroupsContainer = document.getElementById('watchlist-groups-container');

  // ===== 提前宣告繪圖與選取狀態（避免 TDZ） =====
  let isDrawMode = false, pendingPoint = null, hoverPoint = null;
  let noteModalState = null;
  let priceLines = [], cloudLines = [], cloudShapes = [];
  let selectedTarget = null;
  let hoveredTarget = null;
  let dragState = null;
  let mobileArmedTarget = null;
  let mobileLastArmTap = { time: 0, key: '' };
  let suppressNextClick = false;
  let lastTapInfo = { time: 0, target: null };

  const colorSelect = document.getElementById('color-select'), customColorInput = document.getElementById('custom-color');
  const lineWidthSelect = document.getElementById('line-width-select');
  const drawToolSelect = document.getElementById('draw-tool-select'), drawBtn = document.getElementById('draw-btn');
  const rectRatiosInput = document.getElementById('rect-ratios');
  const deleteSelectedBtn = document.getElementById('delete-selected-btn'), manageListBtn = document.getElementById('manage-list-btn'), clearBtn = document.getElementById('clear-lines-btn');
  const drawingsPanel = document.getElementById('drawings-panel'), closePanelBtn = document.getElementById('close-panel-btn');
  const drawingsListEl = document.getElementById('drawings-list'), delCheckedBtn = document.getElementById('del-checked-btn');
  const toggleMa = document.getElementById('toggle-ma'), toggleBb = document.getElementById('toggle-bb'), toggleDeduct = document.getElementById('toggle-deduct');
  const textModalBackdrop = document.getElementById('text-modal-backdrop');
  const textModalTitle = document.getElementById('text-modal-title');
  const noteTextarea = document.getElementById('note-textarea');
  const noteCancelBtn = document.getElementById('note-cancel-btn');
  const noteConfirmBtn = document.getElementById('note-confirm-btn');

  const LAYER_KEYS = ['wave', 'pattern', 'structure', 'rank'];
  const LAYER_LABELS = { wave: '波', pattern: '型', structure: '結', rank: '排' };
  const SNAP_FULL_NAMES = { '開': '開盤價', '高': '最高價', '低': '最低價', '收': '收盤價' };
  const activeLayers = new Set();
  const draftAssignLayers = new Set();

  function normalizeItemLayers(item) {
    if (!item) return [];
    if (Array.isArray(item.layers)) {
      const unique = [];
      item.layers.forEach(k => {
        if (LAYER_KEYS.includes(k) && !unique.includes(k)) unique.push(k);
      });
      return unique;
    }
    if (typeof item.layer === 'string' && LAYER_KEYS.includes(item.layer)) {
      return [item.layer];
    }
    return [];
  }

  function isItemVisibleInCurrentView(item) {
    const layers = normalizeItemLayers(item);
    if (activeLayers.size === 0) return layers.length === 0;
    return layers.some(k => activeLayers.has(k));
  }

  function getActiveLayerFilterList() { return LAYER_KEYS.filter(k => activeLayers.has(k)); }
  function getSingleScreenKeyForDrawing() {
    if (activeLayers.size === 1) return getActiveLayerFilterList()[0];
    if (activeLayers.size === 0) return null;
    if (draftAssignLayers.size === 1) return LAYER_KEYS.find(k => draftAssignLayers.has(k)) || null;
    return getActiveLayerFilterList()[0] || null;
  }
  function syncDraftToSingleScreenFromActive() {
    draftAssignLayers.clear();
    if (activeLayers.size === 1) draftAssignLayers.add(getActiveLayerFilterList()[0]);
  }
  function getItemLayerBadgeText(item) {
    const layers = normalizeItemLayers(item);
    if (!layers.length) return '[預設] ';
    return `[${layers.map(k => LAYER_LABELS[k]).join('·')}] `;
  }
  function buildLayerPayloadForNewItem() {
    const key = getSingleScreenKeyForDrawing();
    const layers = key ? [key] : [];
    return { layers, layer: layers[0] || 'base' };
  }
  function getEditorLayerSet() {
    if (selectedTarget && selectedTarget.kind !== 'marker') {
      const list = selectedTarget.kind === 'line' ? cloudLines : cloudShapes;
      const item = list[selectedTarget.index];
      if (item) return new Set(normalizeItemLayers(item));
    }
    return draftAssignLayers;
  }

  function syncLayerButtonsUI() {
    layerButtons.forEach(btn => {
      const key = btn.dataset.layer;
      const isOn = activeLayers.has(key);
      btn.classList.toggle('active', isOn);
      btn.setAttribute('aria-pressed', isOn ? 'true' : 'false');
    });
    const editorSet = getEditorLayerSet();
    assignLayerButtons.forEach(btn => {
      const key = btn.dataset.layer;
      const isOn = editorSet.has(key);
      btn.classList.toggle('active', isOn);
      btn.setAttribute('aria-pressed', isOn ? 'true' : 'false');
    });
  }

  async function toggleItemLayerAssignment(kind, index, layerKey) {
    if (!LAYER_KEYS.includes(layerKey)) return;
    const list = kind === 'line' ? cloudLines : cloudShapes;
    const targetItem = list[index];
    if (!targetItem) return;
    pushUndoSnapshot();
    const nextSet = new Set(normalizeItemLayers(targetItem));
    if (nextSet.has(layerKey)) nextSet.delete(layerKey);
    else nextSet.add(layerKey);
    const nextLayers = LAYER_KEYS.filter(k => nextSet.has(k));
    const updatedItem = { ...targetItem, interval: currentInterval, layers: nextLayers, layer: nextLayers[0] || 'base' };
    if (kind === 'line') cloudLines = cloudLines.map((it, i) => i === index ? updatedItem : it);
    else cloudShapes = cloudShapes.map((it, i) => i === index ? updatedItem : it);

    if (selectedTarget && selectedTarget.kind === kind && selectedTarget.index === index && !isItemVisibleInCurrentView(updatedItem)) {
      selectedTarget = null; mobileArmedTarget = null;
      if (deleteSelectedBtn) deleteSelectedBtn.disabled = true;
    }
    syncLayerButtonsUI(); rebuildVisiblePriceLines(); renderDrawings(); renderDrawingsList(); updateStatusText();
    await persistCurrentDrawingsAndLabels();
  }

  function exitDrawMode(reasonText = '') {
    isDrawMode = false; pendingPoint = null; hoverPoint = null;
    drawBtn.classList.remove('active'); drawBtn.textContent = '➕ 畫圖';
    renderDrawings();
    if (reasonText) { statusBadge.style.color = '#90caf9'; statusBadge.textContent = reasonText; }
    else updateStatusText();
  }

  if (chartsWrapper) { chartsWrapper.style.position = 'relative'; chartsWrapper.style.overflow = 'hidden'; }
  let vlineOverlayCanvas = document.getElementById('vline-sub-overlay');
  if (!vlineOverlayCanvas && chartsWrapper) {
    vlineOverlayCanvas = document.createElement('canvas');
    vlineOverlayCanvas.id = 'vline-sub-overlay';
    Object.assign(vlineOverlayCanvas.style, {
      position: 'absolute', inset: '0', width: '100%', height: '100%', zIndex: '12', pointerEvents: 'none'
    });
    chartsWrapper.appendChild(vlineOverlayCanvas);
  }
  const vlineOverlayCtx = vlineOverlayCanvas ? vlineOverlayCanvas.getContext('2d') : null;
  let lastRenderedVlineDateRects = [];

  let groupSwitcherStyleEl = document.getElementById('group-switcher-style');
  if (!groupSwitcherStyleEl) {
    groupSwitcherStyleEl = document.createElement('style');
    groupSwitcherStyleEl.id = 'group-switcher-style';
    groupSwitcherStyleEl.textContent = `
      #group-switcher-bar {
        display: flex; align-items: center; gap: 6px; padding: 6px 10px;
        background: #171c28; border-bottom: 1px solid #2a2e39; font-size: 12px; z-index: 20;
        flex-wrap: nowrap; overflow-x: auto; overflow-y: hidden;
        scrollbar-width: thin; scrollbar-color: #4b556e #171c28;
      }
      #group-switcher-bar::-webkit-scrollbar { height: 7px; }
      #group-switcher-bar::-webkit-scrollbar-track { background: #171c28; }
      #group-switcher-bar::-webkit-scrollbar-thumb { background: #4b556e; border-radius: 4px; }
      #group-switcher-bar::-webkit-scrollbar-thumb:hover { background: #637091; }
      #group-switcher-bar .gs-label { color: #9598a1; font-weight: 600; flex: 0 0 auto; white-space: nowrap; }
      #group-switcher-bar .gs-btn {
        flex: 0 0 auto; white-space: nowrap; border-radius: 5px; padding: 4px 9px; font-size: 12px; cursor: pointer; transition: all 0.15s ease;
      }
      @media (max-width: 768px) {
        #group-switcher-bar {
          flex-wrap: nowrap; overflow-x: auto; overflow-y: hidden; padding: 5px 8px; gap: 5px; font-size: 11px;
          -webkit-overflow-scrolling: touch; scrollbar-width: none;
        }
        #group-switcher-bar::-webkit-scrollbar { display: none; height: 0; }
        #group-switcher-bar .gs-btn { flex: 0 0 auto; white-space: nowrap; padding: 4px 8px; font-size: 11px; }
      }
    `;
    document.head.appendChild(groupSwitcherStyleEl);
  }

  let groupSwitcherBar = document.getElementById('group-switcher-bar');
  if (!groupSwitcherBar && chartsWrapper) {
    groupSwitcherBar = document.createElement('div');
    groupSwitcherBar.id = 'group-switcher-bar';
    chartsWrapper.parentElement?.insertBefore(groupSwitcherBar, chartsWrapper);
  }

  let wlInsertAfterSelect = document.getElementById('wl-insert-after-select');
  let wlCancelInsertBtn = document.getElementById('wl-cancel-insert-btn');
  let pendingInsertAfterIndex = null;

  if (!wlInsertAfterSelect && wlTargetGroupSelect && wlTargetGroupSelect.parentElement) {
    wlInsertAfterSelect = document.createElement('select');
    wlInsertAfterSelect.id = 'wl-insert-after-select';
    wlInsertAfterSelect.title = '選擇插入位置';
    Object.assign(wlInsertAfterSelect.style, {
      background: '#131722', color: '#e0e3eb', border: '1px solid #363c4e', borderRadius: '6px', padding: '6px 8px', fontSize: '12px', maxWidth: '210px'
    });
    wlTargetGroupSelect.insertAdjacentElement('afterend', wlInsertAfterSelect);
  }

  if (!wlCancelInsertBtn && wlAddItemBtn && wlAddItemBtn.parentElement) {
    wlCancelInsertBtn = document.createElement('button');
    wlCancelInsertBtn.id = 'wl-cancel-insert-btn';
    wlCancelInsertBtn.type = 'button';
    wlCancelInsertBtn.textContent = '取消插入';
    wlCancelInsertBtn.style.display = 'none';
    Object.assign(wlCancelInsertBtn.style, {
      background: '#2b303c', color: '#cfd8dc', border: '1px solid #454d63', borderRadius: '6px', padding: '6px 10px', fontSize: '12px', cursor: 'pointer'
    });
    wlAddItemBtn.insertAdjacentElement('afterend', wlCancelInsertBtn);
  }

  if (lineWidthSelect) {
    [1, 2, 3, 4, 5, 6].forEach(w => {
      if (![...lineWidthSelect.options].some(o => Number(o.value) === w)) {
        const opt = document.createElement('option');
        opt.value = String(w); opt.textContent = `${w}px`; lineWidthSelect.appendChild(opt);
      }
    });
  }

  let resetViewBtn = document.getElementById('reset-view-btn');
  const restoreLabelsBtn = document.getElementById('restore-labels-btn');
  if (!resetViewBtn && chartsWrapper) {
    resetViewBtn = document.createElement('button');
    resetViewBtn.id = 'reset-view-btn'; resetViewBtn.type = 'button'; resetViewBtn.textContent = '↺ 標準視角'; resetViewBtn.title = '一鍵回到標準位置與大小';
    Object.assign(resetViewBtn.style, {
      position: 'fixed', right: '88px', bottom: '34px', zIndex: '35',
      background: 'rgba(26, 31, 46, 0.92)', color: '#e0e3eb', border: '1px solid #363c4e',
      borderRadius: '6px', padding: '5px 10px', fontSize: '12px', fontWeight: '600',
      cursor: 'pointer', boxShadow: '0 2px 8px rgba(0,0,0,0.35)'
    });
    document.body.appendChild(resetViewBtn);
  }

  let zoomControlsBar = document.getElementById('main-zoom-controls');
  let zoomInBtn = document.getElementById('zoom-in-btn');
  let zoomOutBtn = document.getElementById('zoom-out-btn');
  if (!zoomControlsBar && chartContainer) {
    zoomControlsBar = document.createElement('div');
    zoomControlsBar.id = 'main-zoom-controls';
    Object.assign(zoomControlsBar.style, {
      position: 'absolute', left: '10px', bottom: '34px', zIndex: '24',
      display: 'flex', alignItems: 'center', gap: '5px', pointerEvents: 'auto'
    });
    const zoomBtnStyle = {
      width: '28px', height: '28px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
      background: 'rgba(26, 31, 46, 0.94)', color: '#ffffff', border: '1px solid #444d66',
      borderRadius: '6px', fontSize: '15px', fontWeight: '700', lineHeight: '1', padding: '0',
      cursor: 'pointer', boxShadow: '0 2px 8px rgba(0,0,0,0.45)', touchAction: 'manipulation', userSelect: 'none'
    };
    zoomInBtn = document.createElement('button'); zoomInBtn.id = 'zoom-in-btn'; zoomInBtn.type = 'button'; zoomInBtn.textContent = '+'; zoomInBtn.title = '放大視角（顯示較少 K 棒）'; Object.assign(zoomInBtn.style, zoomBtnStyle);
    zoomOutBtn = document.createElement('button'); zoomOutBtn.id = 'zoom-out-btn'; zoomOutBtn.type = 'button'; zoomOutBtn.textContent = '-'; zoomOutBtn.title = '縮小視角（顯示較多 K 棒）'; Object.assign(zoomOutBtn.style, zoomBtnStyle);
    zoomControlsBar.append(zoomInBtn, zoomOutBtn);
    chartContainer.appendChild(zoomControlsBar);
  }

  let mobileCycleBar = document.getElementById('mobile-cycle-bar');
  let prevStockBtn = document.getElementById('mobile-prev-stock-btn');
  let nextStockBtn = document.getElementById('mobile-next-stock-btn');
  if (!mobileCycleBar) {
    mobileCycleBar = document.createElement('div');
    mobileCycleBar.id = 'mobile-cycle-bar';
    Object.assign(mobileCycleBar.style, {
      position: 'fixed', left: '12px', bottom: '34px', zIndex: '36', display: 'none', gap: '6px', alignItems: 'center'
    });
    const cycleBtnStyle = {
      background: 'rgba(26, 31, 46, 0.94)', color: '#e0e3eb', border: '1px solid #3c455c',
      borderRadius: '6px', padding: '6px 10px', fontSize: '12px', fontWeight: '700',
      cursor: 'pointer', boxShadow: '0 2px 8px rgba(0,0,0,0.4)', lineHeight: '1.2', touchAction: 'manipulation'
    };
    prevStockBtn = document.createElement('button'); prevStockBtn.id = 'mobile-prev-stock-btn'; prevStockBtn.type = 'button'; prevStockBtn.textContent = '↑ 上一檔'; Object.assign(prevStockBtn.style, cycleBtnStyle);
    nextStockBtn = document.createElement('button'); nextStockBtn.id = 'mobile-next-stock-btn'; nextStockBtn.type = 'button'; nextStockBtn.textContent = '↓ 下一檔'; Object.assign(nextStockBtn.style, cycleBtnStyle);
    mobileCycleBar.append(prevStockBtn, nextStockBtn);
    document.body.appendChild(mobileCycleBar);
  }

  layerButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.layer;
      if (!LAYER_KEYS.includes(key)) return;
      if (activeLayers.has(key)) activeLayers.delete(key); else activeLayers.add(key);
      if (isDrawMode) {
        if (activeLayers.size <= 1) syncDraftToSingleScreenFromActive();
        else { draftAssignLayers.clear(); draftAssignLayers.add(key); }
        pendingPoint = null; hoverPoint = null;
      } else syncDraftToSingleScreenFromActive();

      if (selectedTarget && selectedTarget.kind !== 'marker') {
        const list = selectedTarget.kind === 'line' ? cloudLines : cloudShapes;
        const targetItem = list[selectedTarget.index];
        if (!targetItem || !isItemVisibleInCurrentView(targetItem)) {
          selectedTarget = null; mobileArmedTarget = null;
          if (deleteSelectedBtn) deleteSelectedBtn.disabled = true;
        }
      }
      hoveredTarget = null;
      syncLayerButtonsUI(); rebuildVisiblePriceLines(); renderDrawings(); renderDrawingsList(); updateStatusText();
    });
  });

  assignLayerButtons.forEach(btn => {
    btn.addEventListener('click', async () => {
      const key = btn.dataset.layer;
      if (!LAYER_KEYS.includes(key)) return;
      if (selectedTarget && selectedTarget.kind !== 'marker') {
        await toggleItemLayerAssignment(selectedTarget.kind, selectedTarget.index, key);
        return;
      }
      const alreadyOnlyThis = draftAssignLayers.size === 1 && draftAssignLayers.has(key);
      activeLayers.clear(); draftAssignLayers.clear();
      if (!alreadyOnlyThis) { activeLayers.add(key); draftAssignLayers.add(key); }
      pendingPoint = null; hoverPoint = null;
      syncLayerButtonsUI(); rebuildVisiblePriceLines(); renderDrawings(); renderDrawingsList(); updateStatusText();
    });
  });
  syncLayerButtonsUI();

  const BUILTIN_GROUP_PREFIX = 'grp_builtin_';
  const UNIFIED_ORDER_LOCAL_KEY = 'unified_group_order_v1';
  const BUILTIN_ORDER_LOCAL_KEY = 'builtin_group_order_v1';
  const DEFAULT_WATCHLIST_GROUPS = [
    {
      id: 'grp_us_giants',
      name: '🇺🇸 美國巨頭',
      items: [
        { symbol: 'MSFT', label: '微軟 Microsoft' }, { symbol: 'AAPL', label: '蘋果 Apple' },
        { symbol: 'NVDA', label: '輝達 NVIDIA' }, { symbol: 'GOOGL', label: 'Google Alphabet' },
        { symbol: 'AMZN', label: '亞馬遜 Amazon' }, { symbol: 'META', label: 'Meta Platforms' },
        { symbol: 'ORCL', label: '甲骨文 Oracle' }, { symbol: 'INTC', label: '英特爾 Intel' },
        { symbol: 'TSLA', label: '特斯拉 Tesla' }, { symbol: 'SPCX', label: 'SpaceX' },
        { symbol: 'TSM', label: '台積電 ADR' }, { symbol: 'MU', label: '美光 Micron' },
        { symbol: 'AMD', label: '超微 AMD' }, { symbol: 'ANT', label: 'Anthropic' }
      ]
    }
  ];
  const WL_LOCAL_KEY = 'market_watchlist_groups_v1';
  let watchlistGroups = [], builtinMarketGroups = [], unifiedGroupOrder = [], activeGroupId = null, watchlistInitialized = false, lookupSeq = 0;

  const cloneDefaultWatchlist = () => JSON.parse(JSON.stringify(DEFAULT_WATCHLIST_GROUPS));
  const normalizeSymbolCode = raw => {
    let s = String(raw || '').trim().toUpperCase();
    if (/^\d{4,6}$/.test(s)) s += '.TW';
    return s;
  };
  function slugifyBuiltinGroupId(label) {
    const clean = String(label || 'market').trim().toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]+/g, '_').replace(/^_+|_+$/g, '');
    return `${BUILTIN_GROUP_PREFIX}${clean || 'default'}`;
  }
  function loadLocalUnifiedOrder() {
    try {
      const raw = JSON.parse(localStorage.getItem(UNIFIED_ORDER_LOCAL_KEY) || 'null');
      if (Array.isArray(raw) && raw.length) return raw.filter(Boolean);
      const legacy = JSON.parse(localStorage.getItem(BUILTIN_ORDER_LOCAL_KEY) || 'null');
      return Array.isArray(legacy) ? legacy.filter(Boolean) : [];
    } catch (e) { return []; }
  }
  function saveLocalUnifiedOrder() { try { localStorage.setItem(UNIFIED_ORDER_LOCAL_KEY, JSON.stringify(unifiedGroupOrder)); } catch (e) {} }
  function getOrderedAllGroups() {
    const rawAll = [
      ...builtinMarketGroups.map((g, idx) => ({ ...g, isBuiltin: true, _defaultRank: idx })),
      ...watchlistGroups.map((g, idx) => ({ ...g, isBuiltin: false, _defaultRank: builtinMarketGroups.length + idx }))
    ];
    if (!unifiedGroupOrder.length) { unifiedGroupOrder = rawAll.map(g => g.id); saveLocalUnifiedOrder(); }
    const rankMap = new Map(unifiedGroupOrder.map((id, idx) => [id, idx]));
    rawAll.sort((a, b) => (rankMap.get(a.id) ?? 10000 + a._defaultRank) - (rankMap.get(b.id) ?? 10000 + b._defaultRank));
    return rawAll;
  }
  function syncGroupArraysFromUnifiedList(orderedList) {
    unifiedGroupOrder = orderedList.map(g => g.id); saveLocalUnifiedOrder();
    const builtinMap = new Map(builtinMarketGroups.map(g => [g.id, g]));
    const wlMap = new Map(watchlistGroups.map(g => [g.id, g]));
    const nextBuiltin = [], nextWl = [];
    orderedList.forEach(entry => {
      if (builtinMap.has(entry.id)) nextBuiltin.push(builtinMap.get(entry.id));
      else if (wlMap.has(entry.id)) nextWl.push(wlMap.get(entry.id));
    });
    builtinMarketGroups.forEach(g => { if (!nextBuiltin.some(x => x.id === g.id)) nextBuiltin.push(g); });
    watchlistGroups.forEach(g => { if (!nextWl.some(x => x.id === g.id)) nextWl.push(g); });
    builtinMarketGroups = nextBuiltin; watchlistGroups = nextWl;
  }
  async function saveUnifiedGroupOrder(orderedList = null) {
    const list = orderedList || getOrderedAllGroups();
    syncGroupArraysFromUnifiedList(list);
    favMap = getFlatFavMap(); saveLocalWatchlist();
    renderWatchlistDropdown(); renderGroupSwitcherBar();
    if (watchlistBackdrop?.classList.contains('open')) renderWatchlistManagerModal();
    try { await db.collection('user_settings').doc('unified_group_order_v1').set({ order: unifiedGroupOrder, updatedAt: Date.now() }, { merge: true }); } catch (e) {}
  }
  function buildBuiltinMarketGroups() {
    const groupsById = new Map(), orderedIds = [], seenInGroup = new Map();
    const ensureGroup = rawLabel => {
      const catLabel = String(rawLabel || '內建市場標的').trim() || '內建市場標的';
      const id = slugifyBuiltinGroupId(catLabel);
      if (!groupsById.has(id)) {
        groupsById.set(id, { id, name: catLabel, isBuiltin: true, items: [], _origIdx: orderedIds.length });
        seenInGroup.set(id, new Set()); orderedIds.push(id);
      }
      return groupsById.get(id);
    };
    if (symbolSelect) {
      symbolSelect.querySelectorAll('optgroup').forEach(og => {
        if (og.dataset.customWl === '1' || og.id === 'fav-group') return;
        const grp = ensureGroup(og.label || '內建市場標的');
        const seen = seenInGroup.get(grp.id);
        og.querySelectorAll('option').forEach(opt => {
          if (!opt.value) return;
          const sym = normalizeSymbolCode(opt.value);
          if (!sym || seen.has(sym)) return;
          seen.add(sym); grp.items.push({ symbol: sym, label: opt.textContent || sym, category: grp.name });
        });
      });
    }
    if (!orderedIds.length) { const fb = ensureGroup('內建市場標的'); groupsById.set(fb.id, fb); }
    builtinMarketGroups = orderedIds.map(id => groupsById.get(id));
    if (unifiedGroupOrder.length) syncGroupArraysFromUnifiedList(getOrderedAllGroups());
  }
  const getAllGroupsIncludingBuiltin = () => getOrderedAllGroups();
  const getFallbackBuiltinGroupId = () => builtinMarketGroups[0]?.id || `${BUILTIN_GROUP_PREFIX}default`;
  function ensureActiveGroupValid() {
    const allGroups = getAllGroupsIncludingBuiltin();
    if (!activeGroupId || !allGroups.some(g => g.id === activeGroupId)) {
      const matched = findWatchlistItem(currentSymbol) || findBuiltinWatchlistItem(currentSymbol);
      activeGroupId = matched ? matched.group.id : getFallbackBuiltinGroupId();
    }
  }
  function renderGroupSwitcherBar() {
    if (!groupSwitcherBar) return;
    ensureActiveGroupValid();
    const allGroups = getAllGroupsIncludingBuiltin();
    groupSwitcherBar.innerHTML = '';
    const titleSpan = document.createElement('span'); titleSpan.className = 'gs-label'; titleSpan.textContent = '群組畫面：';
    groupSwitcherBar.appendChild(titleSpan);
    allGroups.forEach(grp => {
      const isActive = grp.id === activeGroupId;
      const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'gs-btn';
      btn.textContent = `${grp.name} (${(grp.items || []).length})`;
      Object.assign(btn.style, {
        background: isActive ? '#2962ff' : '#222838', color: isActive ? '#ffffff' : '#d1d4dc',
        border: isActive ? '1px solid #4d7cff' : '1px solid #363c4e', fontWeight: isActive ? '700' : '500'
      });
      btn.onclick = () => switchToGroupFirstStock(grp.id);
      groupSwitcherBar.appendChild(btn);
    });
  }
  function switchToGroupFirstStock(groupId) {
    const targetGrp = getAllGroupsIncludingBuiltin().find(g => g.id === groupId);
    if (!targetGrp) return;
    activeGroupId = targetGrp.id; renderGroupSwitcherBar();
    const firstItem = (targetGrp.items || [])[0];
    if (!firstItem?.symbol) return;
    switchSymbol(normalizeSymbolCode(firstItem.symbol));
  }
  function syncInsertControls() {
    if (!wlTargetGroupSelect) return;
    const grp = watchlistGroups.find(g => g.id === wlTargetGroupSelect.value) || watchlistGroups[0];
    const items = grp?.items || [];
    if (pendingInsertAfterIndex !== null && (pendingInsertAfterIndex < 0 || pendingInsertAfterIndex >= items.length)) pendingInsertAfterIndex = null;
    if (wlInsertAfterSelect) {
      wlInsertAfterSelect.innerHTML = '';
      const endOpt = document.createElement('option'); endOpt.value = ''; endOpt.textContent = `位置：加在最後面（共 ${items.length} 檔）`;
      wlInsertAfterSelect.appendChild(endOpt);
      items.forEach((it, idx) => {
        const opt = document.createElement('option'); opt.value = String(idx); opt.textContent = `插在第 ${idx + 1} 檔「${it.label || it.symbol}」下方`;
        wlInsertAfterSelect.appendChild(opt);
      });
      wlInsertAfterSelect.value = pendingInsertAfterIndex !== null ? String(pendingInsertAfterIndex) : '';
    }
    if (wlCancelInsertBtn) wlCancelInsertBtn.style.display = pendingInsertAfterIndex !== null ? 'inline-block' : 'none';
    if (wlAddItemBtn) {
      wlAddItemBtn.textContent = (pendingInsertAfterIndex !== null && items[pendingInsertAfterIndex])
        ? `📥 確認插入「${items[pendingInsertAfterIndex].label || items[pendingInsertAfterIndex].symbol}」下方`
        : '加入自選';
    }
  }
  function startInsertAfterStock(groupId, afterIndex) {
    const grp = watchlistGroups.find(g => g.id === groupId);
    if (!grp?.items?.[afterIndex]) return;
    if (wlTargetGroupSelect) wlTargetGroupSelect.value = grp.id;
    pendingInsertAfterIndex = afterIndex; syncInsertControls(); renderWatchlistManagerModal();
    if (wlAddSymInput) { wlAddSymInput.focus(); wlAddSymInput.select(); }
    if (watchlistModal) watchlistModal.scrollTo({ top: 0, behavior: 'smooth' });
  }
  async function autoPreviewSymbolName(forceRefresh = false) {
    if (!wlAddSymInput || !wlAddNameInput) return { symbol: '', name: '' };
    const raw = wlAddSymInput.value.trim();
    if (!raw) { if (wlLookupHint) wlLookupHint.textContent = ''; return { symbol: '', name: '' }; }
    const seq = ++lookupSeq;
    const upperRaw = raw.toUpperCase(), guessSym = normalizeSymbolCode(raw);
    if (forceRefresh) {
      delete window.MarketAPI.nameCache[guessSym]; delete window.MarketAPI.nameCache[`${upperRaw}.TWO`];
      delete window.MarketAPI.nameCache[`${upperRaw}.TW`]; delete window.MarketAPI.nameCache[upperRaw];
    }
    const meta = await window.MarketAPI.lookupSymbolNameWithMeta(raw, symbolSelect, favMap);
    if (seq !== lookupSeq) return meta;
    if (meta.name) wlAddNameInput.value = meta.name;
    return { symbol: meta.symbol || guessSym, name: meta.name || '' };
  }
  function getFlatFavMap() {
    const map = {};
    watchlistGroups.forEach(g => (g.items || []).forEach(it => { if (it.symbol && !map[it.symbol]) map[it.symbol] = it.label || it.symbol; }));
    return map;
  }
  function getCurrentGroupCycleSymbols() {
    ensureActiveGroupValid();
    const activeGrp = getAllGroupsIncludingBuiltin().find(g => g.id === activeGroupId) || builtinMarketGroups[0] || { name: '內建市場標的', items: [] };
    const list = [], seen = new Set();
    (activeGrp.items || []).forEach(it => {
      const sym = normalizeSymbolCode(it.symbol);
      if (!sym || seen.has(sym)) return;
      seen.add(sym); list.push({ symbol: sym, label: it.label || sym, category: it.category || activeGrp.name });
    });
    return { group: activeGrp, list };
  }
  function cycleWatchlistSymbol(delta) {
    const { group: activeGrp, list: cycleList } = getCurrentGroupCycleSymbols();
    if (!cycleList.length) return;
    const curNorm = normalizeSymbolCode(currentSymbol);
    let idx = cycleList.findIndex(item => item.symbol === curNorm);
    if (idx === -1) idx = 0;
    const nextItem = cycleList[(idx + delta + cycleList.length) % cycleList.length];
    switchSymbol(nextItem.symbol);
  }
  if (prevStockBtn) prevStockBtn.onclick = e => { e.preventDefault(); e.stopPropagation(); cycleWatchlistSymbol(-1); };
  if (nextStockBtn) nextStockBtn.onclick = e => { e.preventDefault(); e.stopPropagation(); cycleWatchlistSymbol(1); };

  function findWatchlistItem(symbol, groupId = null) {
    const target = normalizeSymbolCode(symbol);
    for (let gIdx = 0; gIdx < watchlistGroups.length; gIdx++) {
      const grp = watchlistGroups[gIdx];
      if (groupId && grp.id !== groupId) continue;
      const iIdx = (grp.items || []).findIndex(it => normalizeSymbolCode(it.symbol) === target);
      if (iIdx !== -1) return { gIdx, iIdx, group: grp, item: grp.items[iIdx] };
    }
    return null;
  }
  function findBuiltinWatchlistItem(symbol) {
    const target = normalizeSymbolCode(symbol);
    for (let gIdx = 0; gIdx < builtinMarketGroups.length; gIdx++) {
      const grp = builtinMarketGroups[gIdx];
      const iIdx = (grp.items || []).findIndex(it => normalizeSymbolCode(it.symbol) === target);
      if (iIdx !== -1) return { gIdx, iIdx, group: grp, item: grp.items[iIdx] };
    }
    return null;
  }
  function saveLocalWatchlist() { try { localStorage.setItem(WL_LOCAL_KEY, JSON.stringify(watchlistGroups)); } catch (e) {} }
  async function saveWatchlistGroups() {
    favMap = getFlatFavMap(); saveLocalWatchlist();
    renderWatchlistDropdown(); renderGroupSwitcherBar();
    if (watchlistBackdrop?.classList.contains('open')) renderWatchlistManagerModal();
    try {
      await db.collection('user_settings').doc('watchlist_groups_v1').set({ groups: watchlistGroups, updatedAt: Date.now() }, { merge: true });
      await db.collection('user_settings').doc('unified_group_order_v1').set({ order: getOrderedAllGroups().map(g => g.id), updatedAt: Date.now() }, { merge: true });
    } catch (e) {}
  }
  function updateFavButtonState() {
    if (!favBtn) return;
    const found = findWatchlistItem(currentSymbol);
    favBtn.classList.toggle('active', Boolean(found));
    favBtn.textContent = found ? '★ 已自選' : '⭐ 自選';
  }
  function renderWatchlistDropdown() {
    const prevVal = symbolSelect.value;
    document.getElementById('fav-group')?.remove();
    symbolSelect.querySelectorAll('optgroup[data-custom-wl="1"]').forEach(el => el.remove());
    const firstGroup = symbolSelect.querySelector('optgroup');
    watchlistGroups.forEach(grp => {
      const og = document.createElement('optgroup'); og.label = `⭐ ${grp.name}`; og.dataset.customWl = '1';
      (grp.items || []).forEach(it => {
        const opt = document.createElement('option'); opt.value = it.symbol; opt.textContent = it.label ? `${it.label} (${it.symbol})` : it.symbol;
        og.appendChild(opt);
      });
      if (firstGroup) symbolSelect.insertBefore(og, firstGroup); else symbolSelect.appendChild(og);
    });
    if (prevVal) symbolSelect.value = prevVal;
    updateFavButtonState();
  }
  function renderWatchlistManagerModal() {
    if (!wlGroupsContainer || !wlTargetGroupSelect) return;
    const prevScrollTop = watchlistModal ? watchlistModal.scrollTop : 0;
    const prevTarget = wlTargetGroupSelect.value;
    wlTargetGroupSelect.innerHTML = '';
    watchlistGroups.forEach(grp => {
      const opt = document.createElement('option'); opt.value = grp.id; opt.textContent = grp.name; wlTargetGroupSelect.appendChild(opt);
    });
    if (prevTarget && watchlistGroups.some(g => g.id === prevTarget)) wlTargetGroupSelect.value = prevTarget;
    syncInsertControls();
    wlGroupsContainer.innerHTML = '';
    const orderedGroups = getOrderedAllGroups();
    orderedGroups.forEach((grp, allIdx) => {
      const card = document.createElement('div'); card.className = 'wl-group-card';
      const head = document.createElement('div'); head.className = 'wl-group-head';
      const title = document.createElement('div'); title.className = 'wl-group-title';
      title.textContent = grp.isBuiltin ? `${grp.name}（固定內建 · ${(grp.items || []).length}）` : `${grp.name}（${(grp.items || []).length}）`;
      const actions = document.createElement('div'); actions.className = 'wl-group-actions';
      const upBtn = document.createElement('button'); upBtn.className = 'wl-mini-btn'; upBtn.textContent = '↑ 群組前移'; upBtn.disabled = allIdx === 0;
      upBtn.onclick = async () => { const next = [...orderedGroups]; [next[allIdx - 1], next[allIdx]] = [next[allIdx], next[allIdx - 1]]; await saveUnifiedGroupOrder(next); };
      const downBtn = document.createElement('button'); downBtn.className = 'wl-mini-btn'; downBtn.textContent = '↓ 群組後移'; downBtn.disabled = allIdx === orderedGroups.length - 1;
      downBtn.onclick = async () => { const next = [...orderedGroups]; [next[allIdx + 1], next[allIdx]] = [next[allIdx], next[allIdx + 1]]; await saveUnifiedGroupOrder(next); };
      actions.append(upBtn, downBtn); head.append(title, actions); card.appendChild(head);
      const itemsWrap = document.createElement('div'); itemsWrap.className = 'wl-items';
      const targetGrp = grp.isBuiltin ? (builtinMarketGroups.find(g => g.id === grp.id) || grp) : (watchlistGroups.find(g => g.id === grp.id) || grp);
      (targetGrp.items || []).forEach((it, iIdx) => {
        const row = document.createElement('div'); row.className = 'wl-item-row';
        const left = document.createElement('div'); left.className = 'wl-item-left';
        const badge = document.createElement('span'); badge.className = 'wl-sym-badge'; badge.textContent = `${iIdx + 1}. ${it.symbol}`;
        badge.onclick = () => { activeGroupId = targetGrp.id; renderGroupSwitcherBar(); watchlistBackdrop.classList.remove('open'); switchSymbol(it.symbol); };
        const nameSpan = document.createElement('span'); nameSpan.className = 'wl-name-text'; nameSpan.textContent = it.label || it.symbol;
        left.append(badge, nameSpan); row.appendChild(left); itemsWrap.appendChild(row);
      });
      card.appendChild(itemsWrap); wlGroupsContainer.appendChild(card);
    });
    if (watchlistModal) watchlistModal.scrollTop = prevScrollTop;
  }

  const TF_ORDER = ['1mo', '1wk', '1d', '60m'];
  const TF_NAMES = { '1mo': '月線', '1wk': '週線', '1d': '日線', '60m': '60分線' };
  const LAST_VIEWED_LOCAL_KEY = 'last_viewed_chart_v1';
  function saveLastViewedState(sym = currentSymbol, intv = currentInterval) {
    try { localStorage.setItem(LAST_VIEWED_LOCAL_KEY, JSON.stringify({ symbol: String(sym || '').toUpperCase(), interval: intv, updatedAt: Date.now() })); } catch (e) {}
  }
  function loadLastViewedState() {
    try { return JSON.parse(localStorage.getItem(LAST_VIEWED_LOCAL_KEY) || 'null'); } catch (e) { return null; }
  }
  const lastViewedInit = loadLastViewedState();
  let currentSymbol = lastViewedInit?.symbol || symbolSelect.value;
  let currentName = '台積電';
  let currentInterval = lastViewedInit?.interval || intervalSelect.value;
  if (intervalSelect && TF_ORDER.includes(currentInterval)) intervalSelect.value = currentInterval;

  let unsub = null, liveTimer = null, favMap = {}, lastCandles = [], syncingCross = false, indicators = null;
  let subDataMap = new Map(), keyboardBarIndex = -1, isPaneResizing = false, customPaneHeights = null;
  let activeSnapLabel = '', activeCursorPrice = null;
  let mobileVerticalPanState = null, desktopVerticalPanState = null, mainScaleMargins = { top: 0.14, bottom: 0.08 }, preservedTimeRange = null;

  try {
    const cached = JSON.parse(localStorage.getItem(WL_LOCAL_KEY) || 'null');
    watchlistGroups = (Array.isArray(cached) && cached.length) ? cached : cloneDefaultWatchlist();
  } catch (e) { watchlistGroups = cloneDefaultWatchlist(); }
  unifiedGroupOrder = loadLocalUnifiedOrder();
  buildBuiltinMarketGroups();
  favMap = getFlatFavMap();
  renderWatchlistDropdown(); renderGroupSwitcherBar();

  const isMobile = () => window.innerWidth <= 768;
  const getPriceScaleWidth = () => (isMobile() ? 58 : 80);
  function syncMobileCycleControls() { if (mobileCycleBar) mobileCycleBar.style.display = isMobile() ? 'flex' : 'none'; }
  function getActiveLineWidth() { const w = Number(lineWidthSelect?.value); return (!Number.isNaN(w) && w >= 1 && w <= 6) ? w : 2; }

  const COLOR_UP = '#ef5350';
  const COLOR_DOWN = '#26a69a';
  const COLOR_FLAT = '#ffffff';

  // K 棒顏色：紅漲(收>開)、綠跌(收<開)，僅開盤等於收盤才用白色（含上下引線）
  function getCandleColor(bar) {
    if (!bar) return COLOR_FLAT;
    if (bar.close > bar.open) return COLOR_UP;
    if (bar.close < bar.open) return COLOR_DOWN;
    return COLOR_FLAT;
  }
  function getVolColor(bar) {
    if (!bar) return 'rgba(255, 255, 255, 0.85)';
    if (bar.close > bar.open) return 'rgba(239, 83, 80, 0.85)';
    if (bar.close < bar.open) return 'rgba(38, 166, 154, 0.85)';
    return 'rgba(255, 255, 255, 0.85)';
  }
  function sanitizeCandlesForColor(candles) {
    return (candles || []).map(bar => {
      const copy = { ...bar };
      if (copy.close > copy.open) {
        copy.color = COLOR_UP; copy.borderColor = COLOR_UP; copy.wickColor = COLOR_UP;
      } else if (copy.close < copy.open) {
        copy.color = COLOR_DOWN; copy.borderColor = COLOR_DOWN; copy.wickColor = COLOR_DOWN;
      } else {
        copy.color = COLOR_FLAT; copy.borderColor = COLOR_FLAT; copy.wickColor = COLOR_FLAT;
      }
      return copy;
    });
  }

  function toUnixSec(t) {
    if (t == null) return null;
    if (typeof t === 'number' && Number.isFinite(t)) return t > 1e12 ? Math.floor(t / 1000) : t;
    if (typeof t === 'string') {
      const asNum = Number(t);
      if (Number.isFinite(asNum) && t.trim() !== '') return asNum > 1e12 ? Math.floor(asNum / 1000) : asNum;
      const parsed = Date.parse(t);
      return Number.isNaN(parsed) ? null : Math.floor(parsed / 1000);
    }
    if (typeof t === 'object' && 'year' in t && 'month' in t && 'day' in t) {
      return Math.floor(Date.UTC(Number(t.year), Number(t.month) - 1, Number(t.day)) / 1000);
    }
    return null;
  }
  function formatYmd(timestampSec) {
    const sec = toUnixSec(timestampSec);
    if (sec == null) return '';
    const d = new Date(sec * 1000);
    return `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`;
  }
  function formatMmDd(timestampSec) {
    const sec = toUnixSec(timestampSec);
    if (sec == null) return '';
    const d = new Date(sec * 1000);
    return `${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`;
  }
  function formatAxisTick(time) {
    const sec = toUnixSec(time);
    if (sec != null) {
      if (currentInterval === '1mo') { const d = new Date(sec * 1000); return `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, '0')}`; }
      return formatYmd(sec);
    }
    return String(time ?? '');
  }

  const baseOpts = {
    autoSize: false,
    localization: { dateFormat: 'yyyy/MM/dd', timeFormatter: t => fmtTime(t) },
    layout: { background: { color: '#131722' }, textColor: '#d1d4dc', fontSize: isMobile() ? 10 : 12 },
    grid: { vertLines: { color: '#1e222d' }, horzLines: { color: '#1e222d' } },
    rightPriceScale: { borderColor: '#2a2e39', minimumWidth: getPriceScaleWidth() },
    crosshair: { mode: 0 }
  };
  const chart = LightweightCharts.createChart(chartContainer, {
    ...baseOpts,
    rightPriceScale: { borderColor: '#2a2e39', minimumWidth: getPriceScaleWidth(), autoScale: true, scaleMargins: { ...mainScaleMargins } },
    timeScale: { visible: false, tickMarkFormatter: formatAxisTick }
  });
  const volChart = LightweightCharts.createChart(volumeContainer, { ...baseOpts, timeScale: { visible: false, tickMarkFormatter: formatAxisTick } });
  const subChart = LightweightCharts.createChart(subIndicatorContainer, { ...baseOpts, timeScale: { borderColor: '#2a2e39', timeVisible: false, tickMarkFormatter: formatAxisTick } });

  const candleSeries = chart.addCandlestickSeries({
    upColor: COLOR_UP, downColor: COLOR_DOWN,
    borderUpColor: COLOR_UP, borderDownColor: COLOR_DOWN, borderColor: COLOR_FLAT,
    wickUpColor: COLOR_UP, wickDownColor: COLOR_DOWN, wickColor: COLOR_FLAT,
    lastValueVisible: false, priceLineVisible: false
  });
  const volumeSeries = volChart.addHistogramSeries({ priceFormat: { type: 'volume' }, lastValueVisible: false, priceLineVisible: false });
  const kdKSeries = subChart.addLineSeries({ color: '#ffeb3b', lineWidth: 1.5, priceLineVisible: false, lastValueVisible: false });
  const kdDSeries = subChart.addLineSeries({ color: '#00e5ff', lineWidth: 1.5, priceLineVisible: false, lastValueVisible: false });
  const bias18Series = subChart.addLineSeries({ color: '#ff9800', lineWidth: 1.5, priceLineVisible: false, lastValueVisible: false });
  const bias6Series = subChart.addLineSeries({ color: '#69f0ae', lineWidth: 1.5, priceLineVisible: false, lastValueVisible: false });
  const macdDifSeries = subChart.addLineSeries({ color: '#ffffff', lineWidth: 1.5, priceLineVisible: false, lastValueVisible: false });
  const macdDeaSeries = subChart.addLineSeries({ color: '#ffeb3b', lineWidth: 1.5, priceLineVisible: false, lastValueVisible: false });
  const macdHistSeries = subChart.addHistogramSeries({ priceLineVisible: false, lastValueVisible: false });
  const zeroRefSeries = subChart.addLineSeries({ color: 'rgba(149, 152, 161, 0.45)', lineWidth: 1, lineStyle: LightweightCharts.LineStyle.Dashed, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false });
  const deductSeries = chart.addLineSeries({ priceScaleId: 'deduct-scale', color: 'rgba(0,0,0,0)', lineWidth: 0, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false });
  chart.priceScale('deduct-scale').applyOptions({ visible: false, scaleMargins: { top: 0.94, bottom: 0 } });

  const MA_CONFIG = [
    { period: 3, color: '#ffffff', label: 'MA3' }, { period: 6, color: '#ffeb3b', label: 'MA6' },
    { period: 18, color: '#00e5ff', label: 'MA18' }, { period: 60, color: '#69f0ae', label: 'MA60' },
    { period: 120, color: '#ff9800', label: 'MA120' }, { period: 240, color: '#e040fb', label: 'MA240' }
  ];
  const maLineSeries = {};
  MA_CONFIG.forEach(cfg => { maLineSeries[cfg.period] = chart.addLineSeries({ color: cfg.color, lineWidth: 1.5, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false }); });
  const bbOpts = { color: '#2962ff', lineWidth: 1.5, lineStyle: LightweightCharts.LineStyle.Solid, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false };
  const bbUpperSeries = chart.addLineSeries(bbOpts);
  const bbMidSeries = chart.addLineSeries({ ...bbOpts, color: '#ef5350', lineWidth: 1.5 });
  const bbLowerSeries = chart.addLineSeries(bbOpts);
  const VOL_MA_CONFIG = [{ period: 5, color: '#ffeb3b', label: 'MA5' }, { period: 10, color: '#e040fb', label: 'MA10' }];
  const volMaLineSeries = {};
  VOL_MA_CONFIG.forEach(cfg => { volMaLineSeries[cfg.period] = volChart.addLineSeries({ color: cfg.color, lineWidth: 1.5, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false }); });

  // ===== 游標靠近「開」「高」「低」「收」自動定位 =====
  function resolveSnappedPoint(point, time) {
    if (!point || !lastCandles.length) return null;
    const ts = chart.timeScale();
    let idx = -1;
    if (time != null) idx = findCandleIndexByTime(time);
    if (idx === -1 && point.x != null) {
      const log = ts.coordinateToLogical(point.x);
      if (log !== null && !Number.isNaN(log)) idx = Math.max(0, Math.min(lastCandles.length - 1, Math.round(log)));
    }

    const rawPrice = candleSeries.coordinateToPrice(point.y);
    if (rawPrice === null || rawPrice === undefined || Number.isNaN(rawPrice)) return null;

    const rawRounded = Number(Number(rawPrice).toFixed(2));
    let snappedPrice = rawRounded;
    let snapLabel = '';

    const snapPxTol = isMobile() ? 20 : 15;
    let best = null, bestDist = Infinity;
    const checkIndices = [];
    if (idx >= 0 && idx < lastCandles.length) {
      checkIndices.push(idx);
      if (idx - 1 >= 0) checkIndices.push(idx - 1);
      if (idx + 1 < lastCandles.length) checkIndices.push(idx + 1);
    }

    checkIndices.forEach(cIdx => {
      const bar = lastCandles[cIdx];
      if (!bar) return;
      const candidates = [
        { key: '開', val: bar.open },
        { key: '高', val: bar.high },
        { key: '低', val: bar.low },
        { key: '收', val: bar.close }
      ];
      candidates.forEach(cand => {
        const cy = candleSeries.priceToCoordinate(cand.val);
        if (cy !== null && cy !== undefined && !Number.isNaN(cy)) {
          const dist = Math.abs(point.y - cy);
          if (dist <= snapPxTol && dist < bestDist) { bestDist = dist; best = cand; }
        }
      });
    });

    if (best) { snappedPrice = Number(Number(best.val).toFixed(2)); snapLabel = best.key; }

    const rawLogical = point.x != null ? ts.coordinateToLogical(point.x) : null;
    const logical = (rawLogical !== null && !Number.isNaN(rawLogical)) ? Number(Number(rawLogical).toFixed(3)) : (idx >= 0 ? idx : lastCandles.length - 1);
    const resolvedTime = idx >= 0 ? lastCandles[idx].time : (time ?? logicalToTime(logical) ?? lastCandles.at(-1)?.time ?? null);

    return { logical, time: resolvedTime, price: snappedPrice, rawPrice: rawRounded, snapLabel };
  }

  function findCandleIndexByTime(time) {
    if (!lastCandles.length || time == null) return -1;
    const exactIdx = lastCandles.findIndex(c => c.time === time);
    if (exactIdx !== -1) return exactIdx;
    const targetSec = toUnixSec(time);
    if (targetSec == null) return -1;
    return lastCandles.findIndex(c => toUnixSec(c.time) === targetSec);
  }
  function logicalToTime(logical) {
    if (!lastCandles.length || logical == null || Number.isNaN(Number(logical))) return null;
    const idx = Math.max(0, Math.min(lastCandles.length - 1, Math.round(Number(logical))));
    return lastCandles[idx]?.time ?? null;
  }

  function updateLegends(bar) {
    if (!bar) return;
    const info = indicators?.byTime.get(bar.time);
    const clr = getCandleColor(bar);
    const o = Number(bar.open), h = Number(bar.high), l = Number(bar.low), c = Number(bar.close);
    const bodyPct = o !== 0 ? `${Number(((c - o) / o * 100).toFixed(2))}%` : 'X';
    const rangePct = o !== 0 ? `${Number(((h - l) / o * 100).toFixed(2))}%` : 'X';

    const cursorPriceText = activeCursorPrice != null ? `游標價:${activeCursorPrice}` : '';
    const snapText = activeSnapLabel
      ? `<strong style="color:#ffeb3b">🧲已吸附：${SNAP_FULL_NAMES[activeSnapLabel] || activeSnapLabel} (${activeCursorPrice ?? ''})</strong>`
      : (cursorPriceText ? `<span style="color:#e0e3eb">${cursorPriceText}</span>` : '');

    const maHtml = toggleMa.checked && info
      ? '<br>' + MA_CONFIG.map(cfg => info.ma[cfg.period] != null ? `<span style="color:${cfg.color}">${cfg.label}:${info.ma[cfg.period]}</span>` : '').filter(Boolean).join(' ')
      : '';
    const bbHtml = toggleBb.checked && info?.bb
      ? ` <span style="color:#2962ff">BB上:${info.bb.up}</span> <span style="color:#ef5350">中:${info.bb.mid}</span> <span style="color:#2962ff">下:${info.bb.low}</span>`
      : '';

    ohlcLegend.innerHTML =
      `<strong style="color:#fff">${currentName}</strong> (${currentSymbol}) <span style="color:#9598a1">${fmtTime(bar.time)}</span> ` +
      `${snapText ? snapText + ' ' : ''}` +
      `<span style="color:${clr}">開:${bar.open} 高:${bar.high} 低:${bar.low} 收:${bar.close}</span>${maHtml}${bbHtml}` +
      `<br><span style="color:#cfd8dc">實體:${bodyPct} 振幅:${rangePct}</span>`;

    const volClr = getVolColor(bar);
    const volMaHtml = info ? '  ' + VOL_MA_CONFIG.map(cfg => info.volMa[cfg.period] != null ? `<span style="color:${cfg.color}">${cfg.label}:${info.volMa[cfg.period]}</span>` : '').filter(Boolean).join(' ') : '';
    volLegend.innerHTML = `<span style="color:${volClr}">量:${bar.volume}</span>${volMaHtml}`;
  }

  function applyIndicators(candles) {
    indicators = window.MarketAPI.computeIndicators(candles);
    MA_CONFIG.forEach(c => maLineSeries[c.period].setData(toggleMa.checked ? indicators.maSeries[c.period] : []));
    bbUpperSeries.setData(toggleBb.checked ? indicators.bbUpper : []);
    bbMidSeries.setData(toggleBb.checked ? indicators.bbMid : []);
    bbLowerSeries.setData(toggleBb.checked ? indicators.bbLower : []);
    VOL_MA_CONFIG.forEach(c => volMaLineSeries[c.period].setData(indicators.volMaSeries[c.period]));
    computeSubIndicators(candles, currentInterval);
  }

  function computeSubIndicators(candles, interval) {
    subDataMap = new Map();
    const isMonth = interval === '1mo', isWeek = interval === '1wk', isMacdPeriod = interval === '1d' || interval === '60m';
    kdKSeries.setData([]); kdDSeries.setData([]); bias18Series.setData([]); bias6Series.setData([]);
    macdDifSeries.setData([]); macdDeaSeries.setData([]); macdHistSeries.setData([]); zeroRefSeries.setData([]);
    if (!isMonth && !isWeek && !isMacdPeriod) {
      subIndicatorContainer.style.display = 'none'; resizerVolSub.style.display = 'none';
      volChart.applyOptions({ timeScale: { visible: true, borderColor: '#2a2e39', timeVisible: interval === '60m', tickMarkFormatter: formatAxisTick } });
      syncAllChartSizes(); return;
    }
    subIndicatorContainer.style.display = 'block'; resizerVolSub.style.display = 'block';
    volChart.applyOptions({ timeScale: { visible: false } });
    subChart.applyOptions({ timeScale: { visible: true, borderColor: '#2a2e39', timeVisible: interval === '60m', tickMarkFormatter: formatAxisTick } });
    syncAllChartSizes();
    if (!candles.length) return;
    const r2 = n => Number(n.toFixed(2));
    const closes = candles.map(c => c.close);
    const ema12 = calcEMA(closes, 12), ema26 = calcEMA(closes, 26);
    const difArr = closes.map((_, i) => (ema12[i] !== null && ema26[i] !== null) ? ema12[i] - ema26[i] : null);
    const deaArr = calcEMA(difArr, 9);
    const difData = [], deaData = [], histData = [], zeroData = [];
    for (let i = 0; i < candles.length; i++) {
      const t = candles[i].time, dif = difArr[i], dea = deaArr[i];
      const osc = (dif !== null && dea !== null) ? dif - dea : null;
      if (dif !== null) difData.push({ time: t, value: r2(dif) });
      if (dea !== null) deaData.push({ time: t, value: r2(dea) });
      if (osc !== null) histData.push({ time: t, value: r2(osc), color: osc >= 0 ? 'rgba(38, 166, 154, 0.75)' : 'rgba(239, 83, 80, 0.75)' });
      zeroData.push({ time: t, value: 0 });
      subDataMap.set(t, { mode: 'macd', dif: dif !== null ? r2(dif) : null, dea: dea !== null ? r2(dea) : null, osc: osc !== null ? r2(osc) : null, anchor: dif !== null ? r2(dif) : 0 });
    }
    macdDifSeries.setData(difData); macdDeaSeries.setData(deaData); macdHistSeries.setData(histData); zeroRefSeries.setData(zeroData);
    updateSubLegend(candles.at(-1).time);
  }
  function calcEMA(values, period) {
    const k = 2 / (period + 1), out = new Array(values.length).fill(null);
    let ema = null;
    for (let i = 0; i < values.length; i++) {
      if (values[i] == null || Number.isNaN(values[i])) continue;
      ema = ema === null ? values[i] : values[i] * k + ema * (1 - k);
      out[i] = ema;
    }
    return out;
  }
  function updateSubLegend(time) {
    const info = subDataMap.get(time);
    if (!info) return;
    subLegend.innerHTML = `<strong style="color:#fff">MACD(12,26,9)</strong> DIF:${info.dif ?? '--'} MACD:${info.dea ?? '--'} OSC:${info.osc ?? '--'}`;
  }

  function syncAllChartSizes() {
    const w = Math.max(1, chartsWrapper.clientWidth);
    const hasSub = subIndicatorContainer.style.display !== 'none';
    requestAnimationFrame(() => {
      const mH = Math.max(70, Math.floor(chartContainer.clientHeight));
      const vH = Math.max(45, Math.floor(volumeContainer.clientHeight));
      const sH = hasSub ? Math.max(45, Math.floor(subIndicatorContainer.clientHeight)) : 0;
      chart.resize(w, mH); volChart.resize(w, vH);
      if (hasSub) subChart.resize(w, sH);
      resizeCanvas();
    });
  }
  function resizeCanvas() {
    const rect = chartContainer.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const w = Math.max(1, Math.floor(rect.width)), h = Math.max(1, Math.floor(rect.height));
    if (drawCanvas.width !== w * dpr || drawCanvas.height !== h * dpr) { drawCanvas.width = w * dpr; drawCanvas.height = h * dpr; }
    drawCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    scheduleRenderDrawings();
  }
  let drawRafId = null;
  function scheduleRenderDrawings() {
    if (drawRafId !== null) return;
    drawRafId = requestAnimationFrame(() => { drawRafId = null; renderDrawings(); });
  }
  function drawDeductionTriangles() {
    if (!toggleDeduct?.checked || !lastCandles.length) return;
    const plotW = chartContainer.clientWidth - getPriceScaleWidth();
    const plotH = chartContainer.clientHeight;
    const ts = chart.timeScale();
    const refIdx = lastCandles.length - 1;
    [3, 6, 18, 60, 120, 240].forEach(p => {
      const dIdx = refIdx - (p - 1);
      if (dIdx < 0) return;
      const x0 = ts.logicalToCoordinate(dIdx);
      if (x0 == null || x0 < -20 || x0 > plotW + 20) return;
      const cfg = MA_CONFIG.find(c => c.period === p);
      drawCtx.beginPath();
      drawCtx.moveTo(x0, plotH - 9); drawCtx.lineTo(x0 - 5, plotH - 3); drawCtx.lineTo(x0 + 5, plotH - 3);
      drawCtx.closePath(); drawCtx.fillStyle = cfg?.color || '#d1d4dc'; drawCtx.fill();
    });
  }
  function renderDrawings() {
    drawCtx.clearRect(0, 0, chartContainer.clientWidth, chartContainer.clientHeight);
    drawDeductionTriangles();
  }

  function rebuildVisiblePriceLines() {
    priceLines.forEach(entry => candleSeries.removePriceLine(entry.pl));
    priceLines = [];
    cloudLines.forEach((item, idx) => {
      if (!isItemVisibleInCurrentView(item)) return;
      priceLines.push({
        index: idx,
        pl: candleSeries.createPriceLine({ price: item.price, color: item.color || '#2962ff', lineWidth: item.lineWidth || 2, axisLabelVisible: true })
      });
    });
  }
  function pushUndoSnapshot() {}
  async function persistCurrentDrawingsAndLabels() {
    await getDrawDocRef(currentSymbol, currentInterval).set({ interval: currentInterval, lines: cloudLines, shapes: cloudShapes }, { merge: true });
  }
  const getDrawDocRef = (sym, intv) => db.collection('chart_drawings').doc(`${encodeURIComponent(sym)}__${intv}`);
  function renderDrawingsList() {}
  function updateStatusText() {
    statusBadge.style.color = '#4caf50';
    statusBadge.textContent = `☁️ [${TF_NAMES[currentInterval] || currentInterval}] ${currentName}`;
  }
  function fmtTime(t) {
    if (typeof t === 'number') {
      const d = new Date(t * 1000);
      const pad = n => String(n).padStart(2, '0');
      return `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())}`;
    }
    return t?.year ? `${t.year}/${t.month}/${t.day}` : String(t);
  }

  function subscribeCloudDrawings(sym, intv) {
    if (unsub) { unsub(); unsub = null; }
    unsub = getDrawDocRef(sym, intv).onSnapshot(doc => {
      const data = doc.exists ? doc.data() : {};
      cloudLines = Array.isArray(data.lines) ? data.lines : [];
      cloudShapes = Array.isArray(data.shapes) ? data.shapes : [];
      rebuildVisiblePriceLines(); renderDrawings(); updateStatusText();
    });
  }

  async function switchSymbol(rawSym) {
    const clean = rawSym.trim().toUpperCase();
    if (!clean) return;
    statusBadge.style.color = '#ffeb3b';
    statusBadge.textContent = `⏳ 載入 ${clean}...`;
    try {
      const res = await window.MarketAPI.fetchCandles(clean, currentInterval, false);
      currentSymbol = res.sym;
      saveLastViewedState(currentSymbol, currentInterval);
      const sanitized = sanitizeCandlesForColor(res.data);
      lastCandles = sanitized;
      keyboardBarIndex = sanitized.length - 1;
      activeSnapLabel = ''; activeCursorPrice = null;
      candleSeries.setData(sanitized);
      volumeSeries.setData(sanitized.map(c => ({ time: c.time, value: c.volume, color: getVolColor(c) })));
      deductSeries.setData(sanitized.map(c => ({ time: c.time, value: 0 })));
      applyIndicators(sanitized);
      updateLegends(sanitized.at(-1));
      subscribeCloudDrawings(currentSymbol, currentInterval);
      syncAllChartSizes();
    } catch (e) {
      statusBadge.style.color = '#ef5350'; statusBadge.textContent = `❌ ${e.message}`;
    }
  }

  let snappingCrosshair = false;
  function syncCrosshair(srcChart, dstCharts, param) {
    if (syncingCross || dragState) return;
    syncingCross = true;
    const t = param.time;
    const bar = t ? lastCandles.find(c => c.time === t) : null;

    if (srcChart === chart && param.point && !snappingCrosshair) {
      const snapped = resolveSnappedPoint(param.point, t);
      if (snapped) {
        activeSnapLabel = snapped.snapLabel || '';
        activeCursorPrice = snapped.snapLabel ? snapped.price : snapped.rawPrice;
        if (snapped.snapLabel && snapped.time != null) {
          snappingCrosshair = true;
          chart.setCrosshairPosition(snapped.price, snapped.time, candleSeries);
          snappingCrosshair = false;
        }
      }
    } else if (!param.point) {
      activeSnapLabel = '';
      activeCursorPrice = null;
    }

    if (bar) { updateLegends(bar); updateSubLegend(bar.time); }
    if (!t || !param.point) {
      dstCharts.forEach(c => c.clearCrosshairPosition());
      syncingCross = false; return;
    }
    dstCharts.forEach(c => {
      if (c === volChart && bar) c.setCrosshairPosition(bar.volume, t, volumeSeries);
      else if (c === subChart && subIndicatorContainer.style.display !== 'none') {
        const subInfo = subDataMap.get(t);
        c.setCrosshairPosition(subInfo ? subInfo.anchor : 0, t, macdDifSeries);
      } else if (c === chart && bar) c.setCrosshairPosition(activeCursorPrice ?? bar.close, t, candleSeries);
    });
    syncingCross = false;
  }

  chart.subscribeCrosshairMove(p => syncCrosshair(chart, [volChart, subChart], p));
  volChart.subscribeCrosshairMove(p => syncCrosshair(volChart, [chart, subChart], p));
  subChart.subscribeCrosshairMove(p => syncCrosshair(subChart, [chart, volChart], p));

  symbolSelect.onchange = () => switchSymbol(symbolSelect.value);
  intervalSelect.onchange = () => { currentInterval = intervalSelect.value; saveLastViewedState(currentSymbol, currentInterval); switchSymbol(currentSymbol); };
  searchBtn.onclick = () => { if (customInput.value.trim()) switchSymbol(customInput.value.trim()); };
  toggleMa.onchange = () => { if (lastCandles.length) applyIndicators(lastCandles); };
  toggleBb.onchange = () => { if (lastCandles.length) applyIndicators(lastCandles); };
  toggleDeduct.onchange = () => renderDrawings();

  syncMobileCycleControls();
  switchSymbol(currentSymbol);
}
