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

  if (chartsWrapper) {
    chartsWrapper.style.position = 'relative';
    chartsWrapper.style.overflow = 'hidden';
  }
  let vlineOverlayCanvas = document.getElementById('vline-sub-overlay');
  if (!vlineOverlayCanvas && chartsWrapper) {
    vlineOverlayCanvas = document.createElement('canvas');
    vlineOverlayCanvas.id = 'vline-sub-overlay';
    Object.assign(vlineOverlayCanvas.style, {
      position: 'absolute',
      inset: '0',
      width: '100%',
      height: '100%',
      zIndex: '12',
      pointerEvents: 'none'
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
        display: flex;
        align-items: center;
        gap: 6px;
        padding: 6px 10px;
        background: #171c28;
        border-bottom: 1px solid #2a2e39;
        font-size: 12px;
        z-index: 20;
        flex-wrap: nowrap;
        overflow-x: auto;
        overflow-y: hidden;
        scrollbar-width: thin;
        scrollbar-color: #4b556e #171c28;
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

  if (lineWidthSelect) {
    [1, 2, 3, 4, 5, 6].forEach(w => {
      if (![...lineWidthSelect.options].some(o => Number(o.value) === w)) {
        const opt = document.createElement('option');
        opt.value = String(w);
        opt.textContent = `${w}px`;
        lineWidthSelect.appendChild(opt);
      }
    });
  }

  let resetViewBtn = document.getElementById('reset-view-btn');
  const restoreLabelsBtn = document.getElementById('restore-labels-btn');
  if (!resetViewBtn && chartsWrapper) {
    resetViewBtn = document.createElement('button');
    resetViewBtn.id = 'reset-view-btn';
    resetViewBtn.type = 'button';
    resetViewBtn.textContent = '↺ 標準視角';
    resetViewBtn.title = '一鍵回到標準位置與大小';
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
    zoomInBtn = document.createElement('button');
    zoomInBtn.id = 'zoom-in-btn'; zoomInBtn.type = 'button'; zoomInBtn.textContent = '+'; zoomInBtn.title = '放大視角（顯示較少 K 棒）';
    Object.assign(zoomInBtn.style, zoomBtnStyle);
    zoomOutBtn = document.createElement('button');
    zoomOutBtn.id = 'zoom-out-btn'; zoomOutBtn.type = 'button'; zoomOutBtn.textContent = '-'; zoomOutBtn.title = '縮小視角（顯示較多 K 棒）';
    Object.assign(zoomOutBtn.style, zoomBtnStyle);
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
    prevStockBtn = document.createElement('button');
    prevStockBtn.id = 'mobile-prev-stock-btn'; prevStockBtn.type = 'button'; prevStockBtn.textContent = '↑ 上一檔';
    Object.assign(prevStockBtn.style, cycleBtnStyle);
    nextStockBtn = document.createElement('button');
    nextStockBtn.id = 'mobile-next-stock-btn'; nextStockBtn.type = 'button'; nextStockBtn.textContent = '↓ 下一檔';
    Object.assign(nextStockBtn.style, cycleBtnStyle);
    mobileCycleBar.append(prevStockBtn, nextStockBtn);
    document.body.appendChild(mobileCycleBar);
  }

  const COLOR_UP = '#ef5350';
  const COLOR_DOWN = '#26a69a';
  const COLOR_FLAT = '#ffffff';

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

  function toUnixSec(t) {
    if (t == null) return null;
    if (typeof t === 'number' && Number.isFinite(t)) {
      return t > 1e12 ? Math.floor(t / 1000) : t;
    }
    if (typeof t === 'string') {
      const asNum = Number(t);
      if (Number.isFinite(asNum) && t.trim() !== '') return asNum > 1e12 ? Math.floor(asNum / 1000) : asNum;
      const parsed = Date.parse(t);
      if (!Number.isNaN(parsed)) return Math.floor(parsed / 1000);
      return null;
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
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}/${mm}/${dd}`;
  }

  function formatMmDd(timestampSec) {
    const sec = toUnixSec(timestampSec);
    if (sec == null) return '';
    const d = new Date(sec * 1000);
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${mm}/${dd}`;
  }

  function formatAxisTick(time) {
    const sec = toUnixSec(time);
    if (sec != null) {
      if (currentInterval === '1mo') {
        const d = new Date(sec * 1000);
        return `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, '0')}`;
      }
      return formatYmd(sec);
    }
    return String(time ?? '');
  }

  const TF_ORDER = ['1mo', '1wk', '1d', '60m'];
  const TF_NAMES = { '1mo': '月線', '1wk': '週線', '1d': '日線', '60m': '60分線' };
  const LAST_VIEWED_LOCAL_KEY = 'last_viewed_chart_v1';

  function saveLastViewedState(sym = currentSymbol, intv = currentInterval) {
    try {
      const cleanSym = normalizeSymbolCode(sym || '');
      const cleanIntv = TF_ORDER.includes(intv) ? intv : '1d';
      if (!cleanSym) return;
      localStorage.setItem(LAST_VIEWED_LOCAL_KEY, JSON.stringify({
        symbol: cleanSym,
        interval: cleanIntv,
        updatedAt: Date.now()
      }));
    } catch (e) {}
  }

  function loadLastViewedState() {
    try {
      const raw = JSON.parse(localStorage.getItem(LAST_VIEWED_LOCAL_KEY) || 'null');
      if (!raw || typeof raw !== 'object') return null;
      const sym = normalizeSymbolCode(raw.symbol || '');
      const intv = TF_ORDER.includes(raw.interval) ? raw.interval : null;
      if (!sym) return null;
      return { symbol: sym, interval: intv };
    } catch (e) {
      return null;
    }
  }

  const getDrawDocRef = (sym = currentSymbol, intv = currentInterval) =>
    db.collection('chart_drawings').doc(`${encodeURIComponent(normalizeSymbolCode(sym))}__${intv}`);

  const normalizeRawDrawings = (data, intv) => {
    const rawLines = Array.isArray(data?.lines) ? data.lines : [];
    const rawShapes = Array.isArray(data?.shapes) ? data.shapes : [];
    const lines = rawLines.filter(item => !item.interval || item.interval === intv);
    const shapes = rawShapes.filter(item => !item.interval || item.interval === intv).map(s => {
      if (s?.type === 'box') {
        return { ...s, showMidLine: s.showMidLine !== false, showMidPrice: Boolean(s.showMidPrice) };
      }
      if (s?.type === 'rect') {
        const ratios = Array.isArray(s.ratios) && s.ratios.length ? s.ratios : getRatios();
        const cfgs = Array.isArray(s.ratioConfigs) ? s.ratioConfigs : [];
        return {
          ...s,
          p1LabelHidden: s.p1LabelHidden !== undefined ? Boolean(s.p1LabelHidden) : true,
          p2LabelHidden: s.p2LabelHidden !== undefined ? Boolean(s.p2LabelHidden) : true,
          ratioConfigs: ratios.map((_, idx) => ({
            showLine: cfgs[idx]?.showLine !== false,
            showLabel: Boolean(cfgs[idx]?.showLabel),
            labelPos: cfgs[idx]?.labelPos ? { ...cfgs[idx].labelPos } : null
          }))
        };
      }
      if (s?.type === 'trend' || s?.type === 'ray') {
        return {
          ...s,
          p1LabelHidden: s.p1LabelHidden !== undefined ? Boolean(s.p1LabelHidden) : true,
          p2LabelHidden: s.p2LabelHidden !== undefined ? Boolean(s.p2LabelHidden) : true
        };
      }
      if (s?.type === 'measure') {
        return {
          ...s,
          p1LabelHidden: s.p1LabelHidden !== undefined ? Boolean(s.p1LabelHidden) : true,
          p2LabelHidden: s.p2LabelHidden !== undefined ? Boolean(s.p2LabelHidden) : true,
          labelHidden: Boolean(s.labelHidden)
        };
      }
      return s;
    });
    const markerLabels = (data?.markerLabels && typeof data.markerLabels === 'object')
      ? JSON.parse(JSON.stringify(data.markerLabels))
      : {};
    return { lines, shapes, markerLabels };
  };

  function createSolidPriceLine(item, isHighlighted = false) {
    const baseWidth = Math.max(1, Math.min(6, Number(item.lineWidth) || 2));
    return candleSeries.createPriceLine({
      price: item.price,
      color: item.color || '#2962ff',
      lineWidth: isHighlighted ? Math.min(6, baseWidth + 1.5) : baseWidth,
      lineStyle: LightweightCharts.LineStyle.Solid,
      axisLabelVisible: true,
      title: isHighlighted ? '★已選取' : '雲端線'
    });
  }

  let undoStack = [];
  let markerLabelsState = {};
  let lastRenderedMarkerRects = { high: null, low: null, current: null };
  let drawRafId = null;

  function scheduleRenderDrawings() {
    if (drawRafId !== null) return;
    drawRafId = requestAnimationFrame(() => {
      drawRafId = null;
      renderDrawings();
    });
  }

  function getDefaultMarkerLabels() {
    return {
      high: { hidden: false, pos: null },
      low: { hidden: false, pos: null },
      current: { hidden: false, pos: null }
    };
  }

  function getMarkerCfg(key) {
    const def = getDefaultMarkerLabels()[key];
    const cur = markerLabelsState?.[key] || {};
    return {
      hidden: Boolean(cur.hidden),
      pos: cur.pos && cur.pos.price != null ? { ...cur.pos } : null,
      ...def,
      ...(cur.hidden !== undefined ? { hidden: Boolean(cur.hidden) } : {}),
      ...(cur.pos && cur.pos.price != null ? { pos: { ...cur.pos } } : {})
    };
  }

  async function restoreSingleMarkerLabel(markerKey) {
    if (!['high', 'low', 'current'].includes(markerKey)) return;
    pushUndoSnapshot();
    markerLabelsState[markerKey] = {
      ...(markerLabelsState[markerKey] || {}),
      hidden: false,
      pos: null
    };
    setSelectedTarget({ kind: 'marker', markerKey });
    renderDrawings();
    renderDrawingsList();
    updateStatusText();
    await persistCurrentDrawingsAndLabels();
    statusBadge.style.color = '#ffeb3b';
    statusBadge.textContent = `🏷️ 已呼叫恢復：${MARKER_LABELS[markerKey] || markerKey}`;
  }

  function captureSnapshot() {
    return {
      lines: JSON.parse(JSON.stringify(cloudLines)),
      shapes: JSON.parse(JSON.stringify(cloudShapes)),
      markerLabels: JSON.parse(JSON.stringify(markerLabelsState || {}))
    };
  }

  function pushUndoSnapshot() {
    undoStack.push(captureSnapshot());
    if (undoStack.length > 30) undoStack.shift();
  }

  async function persistCurrentDrawingsAndLabels() {
    const docRef = getDrawDocRef(currentSymbol, currentInterval);
    await docRef.set({
      interval: currentInterval,
      lines: cloudLines,
      shapes: cloudShapes,
      markerLabels: markerLabelsState
    }, { merge: true });
  }

  async function undoLastAction() {
    if (!undoStack.length) {
      statusBadge.style.color = '#90caf9';
      statusBadge.textContent = 'ℹ️ 目前沒有可回復的操作紀錄';
      return;
    }
    const snap = undoStack.pop();
    cloudLines = JSON.parse(JSON.stringify(snap.lines || []));
    cloudShapes = JSON.parse(JSON.stringify(snap.shapes || []));
    markerLabelsState = JSON.parse(JSON.stringify(snap.markerLabels || {}));
    selectedTarget = null;
    hoveredTarget = null;
    mobileArmedTarget = null;
    deleteSelectedBtn.disabled = true;

    priceLines.forEach(l => candleSeries.removePriceLine(l));
    priceLines = [];
    cloudLines.forEach(item => priceLines.push(createSolidPriceLine(item, false)));
    syncPriceLinesStyle();
    syncPointsWithCandles();
    renderDrawings();
    renderDrawingsList();
    updateStatusText();
    await persistCurrentDrawingsAndLabels();
    statusBadge.style.color = '#90caf9';
    statusBadge.textContent = '↩️ 已回復上一步操作';
  }

  async function restoreAllPriceLabelsAndParts() {
    pushUndoSnapshot();
    markerLabelsState = getDefaultMarkerLabels();
    cloudShapes = cloudShapes.map(s => {
      const copy = JSON.parse(JSON.stringify(s));
      copy.interval = currentInterval;
      delete copy.p1LabelPos;
      delete copy.p2LabelPos;
      delete copy.p1LabelHidden;
      delete copy.p2LabelHidden;
      delete copy.labelPos;
      copy.labelHidden = false;
      delete copy.midPricePos;
      if (copy.type === 'box') {
        copy.showMidLine = true;
        copy.showMidPrice = true;
      }
      if (copy.type === 'rect') {
        ensureRectRatioConfigs(copy);
        copy.ratioConfigs.forEach(cfg => {
          cfg.showLine = true;
          cfg.showLabel = true;
          cfg.labelPos = null;
        });
      }
      return copy;
    });
    selectedTarget = null;
    hoveredTarget = null;
    mobileArmedTarget = null;
    deleteSelectedBtn.disabled = true;
    renderDrawings();
    renderDrawingsList();
    updateStatusText();
    await persistCurrentDrawingsAndLabels();
    statusBadge.style.color = '#ffeb3b';
    statusBadge.textContent = '🏷️ 已回復所有主圖價格標籤位置與顯示';
  }

  async function recallValueAtDesktopDoubleClick(shapeIndex, mx, my) {
    if (isMobile() || isDrawMode) return;
    const shape = cloudShapes[shapeIndex];
    if (!shape || shape.type === 'vline') return;
    const clickPt = pixelToPoint(mx, my);
    if (!clickPt) return;

    pushUndoSnapshot();
    const copy = JSON.parse(JSON.stringify(shape));
    copy.interval = currentInterval;
    let calledDesc = '';

    if (copy.type === 'trend' || copy.type === 'ray') {
      const p1 = pointToPixel(copy.p1);
      const p2 = pointToPixel(copy.p2);
      const d1 = p1 ? Math.hypot(mx - p1.x, my - p1.y) : Infinity;
      const d2 = p2 ? Math.hypot(mx - p2.x, my - p2.y) : Infinity;
      if (d1 <= d2) {
        copy.p1LabelHidden = false;
        copy.p1LabelPos = { logical: clickPt.logical, time: clickPt.time, price: clickPt.price };
        calledDesc = `起點價格 ${copy.p1.price}`;
      } else {
        copy.p2LabelHidden = false;
        copy.p2LabelPos = { logical: clickPt.logical, time: clickPt.time, price: clickPt.price };
        calledDesc = `終點價格 ${copy.p2.price}`;
      }
    } else if (copy.type === 'measure') {
      copy.labelHidden = false;
      copy.labelPos = { logical: clickPt.logical, time: clickPt.time, price: clickPt.price };
      const st = calcStartToTargetStats(copy.p1, copy.p2);
      calledDesc = `量測標籤 ${st.pctDisplay} | 差 ${st.diffStr}`;
    } else if (copy.type === 'box') {
      copy.showMidPrice = true;
      copy.midPricePos = { logical: clickPt.logical, time: clickPt.time, price: clickPt.price };
      const geo = getBoxMidGeometry(copy);
      calledDesc = `1/2 價格 ${geo?.midPrice ?? clickPt.price}`;
    } else if (copy.type === 'rect') {
      ensureRectRatioConfigs(copy);
      const items = getRectRatioItems(copy);
      let bestRatioItem = null;
      let bestDist = Infinity;
      items.forEach(it => {
        if (it.py !== null) {
          const dist = Math.abs(my - it.py);
          if (dist < bestDist) {
            bestDist = dist;
            bestRatioItem = it;
          }
        }
      });
      const p1 = pointToPixel(copy.p1);
      const p2 = pointToPixel(copy.p2);
      const epDist = Math.min(
        p1 ? Math.hypot(mx - p1.x, my - p1.y) : Infinity,
        p2 ? Math.hypot(mx - p2.x, my - p2.y) : Infinity
      );
      if (bestRatioItem && bestDist <= epDist + 10) {
        const cfg = copy.ratioConfigs[bestRatioItem.ratioIdx];
        if (cfg) {
          cfg.showLabel = true;
          cfg.labelPos = { logical: clickPt.logical, time: clickPt.time, price: clickPt.price };
          calledDesc = `${bestRatioItem.ratio}x : ${bestRatioItem.targetPrice}`;
        }
      } else {
        const d1 = p1 ? Math.hypot(mx - p1.x, my - p1.y) : Infinity;
        const d2 = p2 ? Math.hypot(mx - p2.x, my - p2.y) : Infinity;
        if (d1 <= d2) {
          copy.p1LabelHidden = false;
          copy.p1LabelPos = { logical: clickPt.logical, time: clickPt.time, price: clickPt.price };
          calledDesc = `起點價格 ${copy.p1.price}`;
        } else {
          copy.p2LabelHidden = false;
          copy.p2LabelPos = { logical: clickPt.logical, time: clickPt.time, price: clickPt.price };
          calledDesc = `終點價格 ${copy.p2.price}`;
        }
      }
    } else {
      undoStack.pop();
      return;
    }

    cloudShapes = cloudShapes.map((s, i) => i === shapeIndex ? copy : s);
    setSelectedTarget({ kind: 'shape', index: shapeIndex });
    renderDrawings();
    renderDrawingsList();
    updateStatusText();
    await persistCurrentDrawingsAndLabels();
    if (calledDesc) {
      statusBadge.style.color = '#ffeb3b';
      statusBadge.textContent = `🔢 已呼叫數值：${calledDesc}`;
    }
  }

  const BUILTIN_GROUP_PREFIX = 'grp_builtin_';
  const UNIFIED_ORDER_LOCAL_KEY = 'unified_group_order_v1';
  const BUILTIN_ORDER_LOCAL_KEY = 'builtin_group_order_v1';
  const DEFAULT_WATCHLIST_GROUPS = [
    {
      id: 'grp_us_giants',
      name: '🇺🇸 美國巨頭',
      items: [
        { symbol: 'MSFT', label: '微軟 Microsoft' },
        { symbol: 'AAPL', label: '蘋果 Apple' },
        { symbol: 'NVDA', label: '輝達 NVIDIA' },
        { symbol: 'GOOGL', label: 'Google Alphabet' },
        { symbol: 'AMZN', label: '亞馬遜 Amazon' },
        { symbol: 'META', label: 'Meta Platforms' },
        { symbol: 'ORCL', label: '甲骨文 Oracle' },
        { symbol: 'INTC', label: '英特爾 Intel' },
        { symbol: 'TSLA', label: '特斯拉 Tesla' },
        { symbol: 'SPCX', label: 'SpaceX' },
        { symbol: 'TSM', label: '台積電 ADR' },
        { symbol: 'MU', label: '美光 Micron' },
        { symbol: 'AMD', label: '超微 AMD' },
        { symbol: 'ANT', label: 'Anthropic' }
      ]
    }
  ];
  const WL_LOCAL_KEY = 'market_watchlist_groups_v1';
  let watchlistGroups = [];
  let builtinMarketGroups = [];
  let unifiedGroupOrder = [];
  let activeGroupId = null;
  let watchlistInitialized = false;
  let lookupSeq = 0;

  const cloneDefaultWatchlist = () => JSON.parse(JSON.stringify(DEFAULT_WATCHLIST_GROUPS));
  const normalizeSymbolCode = raw => {
    let s = String(raw || '').trim().toUpperCase();
    if (!s) return '';
    if (s.endsWith('.TWO') || s.endsWith('.TW')) return s;
    if (/^\d{4,6}$/.test(s)) {
      const resolved = resolveKnownSymbolSuffix(s, false);
      return resolved || `${s}.TW`;
    }
    return s;
  };

  function resolveKnownSymbolSuffix(rawSym, preferTwo = false) {
    const clean = String(rawSym || '').trim().toUpperCase();
    if (!clean) return '';
    if (clean.endsWith('.TWO') || clean.endsWith('.TW')) return clean;

    const codeOnly = clean.replace(/\.(TWO|TW)$/i, '');
    if (/^\d{4,6}$/.test(codeOnly)) {
      for (const grp of watchlistGroups) {
        for (const it of (grp.items || [])) {
          const itSym = String(it.symbol || '').trim().toUpperCase();
          if (itSym === `${codeOnly}.TWO`) return `${codeOnly}.TWO`;
          if (itSym === `${codeOnly}.TW`) return `${codeOnly}.TW`;
        }
      }
      for (const grp of builtinMarketGroups) {
        for (const it of (grp.items || [])) {
          const itSym = String(it.symbol || '').trim().toUpperCase();
          if (itSym === `${codeOnly}.TWO`) return `${codeOnly}.TWO`;
          if (itSym === `${codeOnly}.TW`) return `${codeOnly}.TW`;
        }
      }
      if (symbolSelect) {
        const opts = [...symbolSelect.querySelectorAll('option')];
        const twoOpt = opts.find(o => String(o.value || '').trim().toUpperCase() === `${codeOnly}.TWO`);
        if (twoOpt) return `${codeOnly}.TWO`;
        const twOpt = opts.find(o => String(o.value || '').trim().toUpperCase() === `${codeOnly}.TW`);
        if (twOpt) return `${codeOnly}.TW`;
      }
      return preferTwo ? `${codeOnly}.TWO` : `${codeOnly}.TW`;
    }
    return clean;
  }

  async function resolveVerifiedSymbolCode(rawSym, intv = currentInterval) {
    const clean = String(rawSym || '').trim().toUpperCase();
    if (!clean) return '';
    const codeOnly = clean.replace(/\.(TWO|TW)$/i, '');
    if (/^\d{4,6}$/.test(codeOnly)) {
      const explicitInGroups = [...watchlistGroups, ...builtinMarketGroups]
        .flatMap(g => g.items || [])
        .map(it => String(it.symbol || '').trim().toUpperCase())
        .find(s => s === `${codeOnly}.TWO` || s === `${codeOnly}.TW`);
      if (explicitInGroups) return explicitInGroups;
    }
    try {
      if (window.MarketAPI?.resolveActiveSymbol) {
        const resolved = await window.MarketAPI.resolveActiveSymbol(clean, intv || '1d');
        if (resolved) return String(resolved).trim().toUpperCase();
      }
      const res = await window.MarketAPI?.fetchCandles?.(clean, intv || '1d', true);
      if (res?.sym) return String(res.sym).trim().toUpperCase();
    } catch (e) {}
    return resolveKnownSymbolSuffix(clean, false);
  }

  function slugifyBuiltinGroupId(label) {
    const clean = String(label || 'market')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9\u4e00-\u9fff]+/g, '_')
      .replace(/^_+|_+$/g, '');
    return `${BUILTIN_GROUP_PREFIX}${clean || 'default'}`;
  }

  function loadLocalUnifiedOrder() {
    try {
      const raw = JSON.parse(localStorage.getItem(UNIFIED_ORDER_LOCAL_KEY) || 'null');
      if (Array.isArray(raw) && raw.length) return raw.filter(Boolean);
      const legacy = JSON.parse(localStorage.getItem(BUILTIN_ORDER_LOCAL_KEY) || 'null');
      return Array.isArray(legacy) ? legacy.filter(Boolean) : [];
    } catch (e) {
      return [];
    }
  }

  function saveLocalUnifiedOrder() {
    try { localStorage.setItem(UNIFIED_ORDER_LOCAL_KEY, JSON.stringify(unifiedGroupOrder)); } catch (e) {}
  }

  function getOrderedAllGroups() {
    const rawAll = [
      ...builtinMarketGroups.map((g, idx) => ({ ...g, isBuiltin: true, _defaultRank: idx })),
      ...watchlistGroups.map((g, idx) => ({ ...g, isBuiltin: false, _defaultRank: builtinMarketGroups.length + idx }))
    ];
    if (!unifiedGroupOrder.length) {
      unifiedGroupOrder = rawAll.map(g => g.id);
      saveLocalUnifiedOrder();
    }
    const rankMap = new Map(unifiedGroupOrder.map((id, idx) => [id, idx]));
    rawAll.sort((a, b) => {
      const ra = rankMap.has(a.id) ? rankMap.get(a.id) : 10000 + a._defaultRank;
      const rb = rankMap.has(b.id) ? rankMap.get(b.id) : 10000 + b._defaultRank;
      if (ra !== rb) return ra - rb;
      return a._defaultRank - b._defaultRank;
    });
    return rawAll;
  }

  function syncGroupArraysFromUnifiedList(orderedList) {
    unifiedGroupOrder = orderedList.map(g => g.id);
    saveLocalUnifiedOrder();

    const builtinMap = new Map(builtinMarketGroups.map(g => [g.id, g]));
    const wlMap = new Map(watchlistGroups.map(g => [g.id, g]));

    const nextBuiltin = [];
    const nextWl = [];

    orderedList.forEach(entry => {
      if (builtinMap.has(entry.id)) nextBuiltin.push(builtinMap.get(entry.id));
      else if (wlMap.has(entry.id)) nextWl.push(wlMap.get(entry.id));
    });

    builtinMarketGroups.forEach(g => { if (!nextBuiltin.some(x => x.id === g.id)) nextBuiltin.push(g); });
    watchlistGroups.forEach(g => { if (!nextWl.some(x => x.id === g.id)) nextWl.push(g); });

    builtinMarketGroups = nextBuiltin;
    watchlistGroups = nextWl;
  }

  async function saveUnifiedGroupOrder(orderedList = null) {
    const list = orderedList || getOrderedAllGroups();
    syncGroupArraysFromUnifiedList(list);
    favMap = getFlatFavMap();
    saveLocalWatchlist();
    renderWatchlistDropdown();
    renderGroupSwitcherBar();
    if (watchlistBackdrop?.classList.contains('open')) renderWatchlistManagerModal();
    try {
      await db.collection('user_settings').doc('unified_group_order_v1').set({ order: unifiedGroupOrder, updatedAt: Date.now() }, { merge: true });
    } catch (e) {
      console.warn('同步群組交叉排序失敗:', e);
    }
  }

  function buildBuiltinMarketGroups() {
    const groupsById = new Map();
    const orderedIds = [];
    const seenInGroup = new Map();

    const ensureGroup = rawLabel => {
      const catLabel = String(rawLabel || '內建市場標的').trim() || '內建市場標的';
      const id = slugifyBuiltinGroupId(catLabel);
      if (!groupsById.has(id)) {
        groupsById.set(id, { id, name: catLabel, isBuiltin: true, items: [], _origIdx: orderedIds.length });
        seenInGroup.set(id, new Set());
        orderedIds.push(id);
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
          seen.add(sym);
          grp.items.push({ symbol: sym, label: opt.textContent || sym, category: grp.name });
        });
      });

      symbolSelect.querySelectorAll('option').forEach(opt => {
        if (!opt.value) return;
        const parentOg = opt.parentElement?.tagName === 'OPTGROUP' ? opt.parentElement : null;
        if (parentOg?.dataset.customWl === '1' || parentOg?.id === 'fav-group') return;
        const grp = ensureGroup(parentOg?.label || '內建市場標的');
        const seen = seenInGroup.get(grp.id);
        const sym = normalizeSymbolCode(opt.value);
        if (!sym || seen.has(sym)) return;
        seen.add(sym);
        grp.items.push({ symbol: sym, label: opt.textContent || sym, category: grp.name });
      });
    }

    if (!orderedIds.length) {
      const fallback = ensureGroup('內建市場標的');
      groupsById.set(fallback.id, fallback);
    }

    builtinMarketGroups = orderedIds.map(id => groupsById.get(id));
    if (unifiedGroupOrder.length) syncGroupArraysFromUnifiedList(getOrderedAllGroups());
  }

  function sanitizeWatchlistGroups(groups) {
    if (!Array.isArray(groups)) return [];
    return groups.map(grp => ({
      ...grp,
      items: (grp.items || []).map(it => {
        const clean = String(it.symbol || '').trim().toUpperCase();
        const resolvedSym = (clean.endsWith('.TWO') || clean.endsWith('.TW'))
          ? clean
          : resolveKnownSymbolSuffix(clean, false);
        return {
          ...it,
          symbol: resolvedSym || clean
        };
      })
    }));
  }

  function getAllGroupsIncludingBuiltin() { return getOrderedAllGroups(); }
  function getFallbackBuiltinGroupId() { return builtinMarketGroups[0]?.id || `${BUILTIN_GROUP_PREFIX}default`; }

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
    const titleSpan = document.createElement('span');
    titleSpan.className = 'gs-label';
    titleSpan.textContent = '群組畫面：';
    groupSwitcherBar.appendChild(titleSpan);

    allGroups.forEach(grp => {
      const isActive = grp.id === activeGroupId;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'gs-btn';
      btn.textContent = `${grp.name} (${(grp.items || []).length})`;
      btn.title = `切換到「${grp.name}」並跳至第 1 檔股票`;
      Object.assign(btn.style, {
        background: isActive ? '#2962ff' : '#222838',
        color: isActive ? '#ffffff' : '#d1d4dc',
        border: isActive ? '1px solid #4d7cff' : '1px solid #363c4e',
        fontWeight: isActive ? '700' : '500'
      });
      btn.onclick = () => switchToGroupFirstStock(grp.id);
      groupSwitcherBar.appendChild(btn);
    });
  }

  function switchToGroupFirstStock(groupId) {
    const allGroups = getAllGroupsIncludingBuiltin();
    const targetGrp = allGroups.find(g => g.id === groupId);
    if (!targetGrp) return;
    activeGroupId = targetGrp.id;
    renderGroupSwitcherBar();
    const firstItem = (targetGrp.items || [])[0];
    if (!firstItem || !firstItem.symbol) {
      statusBadge.style.color = '#ffeb3b';
      statusBadge.textContent = `⚠️ 群組「${targetGrp.name}」目前沒有任何股票`;
      return;
    }
    const firstSym = normalizeSymbolCode(firstItem.symbol);
    statusBadge.style.color = '#90caf9';
    statusBadge.textContent = `📂 群組「${targetGrp.name}」→ 第 1 檔 ${firstItem.label || firstSym} (${firstSym})`;
    switchSymbol(firstSym);
  }

  function syncInsertControls() {
    if (!wlTargetGroupSelect) return;
    const grp = watchlistGroups.find(g => g.id === wlTargetGroupSelect.value) || watchlistGroups[0];
    const items = grp?.items || [];
    if (pendingInsertAfterIndex !== null && (pendingInsertAfterIndex < 0 || pendingInsertAfterIndex >= items.length)) pendingInsertAfterIndex = null;
    if (wlInsertAfterSelect) {
      wlInsertAfterSelect.innerHTML = '';
      const endOpt = document.createElement('option');
      endOpt.value = '';
      endOpt.textContent = `位置：加在最後面（共 ${items.length} 檔）`;
      wlInsertAfterSelect.appendChild(endOpt);
      items.forEach((it, idx) => {
        const opt = document.createElement('option');
        opt.value = String(idx);
        opt.textContent = `插在第 ${idx + 1} 檔「${it.label || it.symbol}」下方`;
        wlInsertAfterSelect.appendChild(opt);
      });
      wlInsertAfterSelect.value = pendingInsertAfterIndex !== null ? String(pendingInsertAfterIndex) : '';
    }
    if (wlCancelInsertBtn) wlCancelInsertBtn.style.display = pendingInsertAfterIndex !== null ? 'inline-block' : 'none';
    if (wlAddItemBtn) {
      if (pendingInsertAfterIndex !== null && items[pendingInsertAfterIndex]) {
        const anchor = items[pendingInsertAfterIndex];
        wlAddItemBtn.textContent = `📥 確認插入「${anchor.label || anchor.symbol}」下方`;
      } else {
        wlAddItemBtn.textContent = '加入自選';
      }
    }
  }

  function startInsertAfterStock(groupId, afterIndex) {
    const grp = watchlistGroups.find(g => g.id === groupId);
    if (!grp || !Array.isArray(grp.items) || !grp.items[afterIndex]) return;
    if (wlTargetGroupSelect) wlTargetGroupSelect.value = grp.id;
    pendingInsertAfterIndex = afterIndex;
    syncInsertControls();
    renderWatchlistManagerModal();
    if (wlLookupHint) {
      const anchor = grp.items[afterIndex];
      wlLookupHint.textContent = `📍 插入模式：將在「${grp.name}」第 ${afterIndex + 1} 檔「${anchor.label || anchor.symbol} (${anchor.symbol})」下方插入股票`;
    }
    if (wlAddSymInput) { wlAddSymInput.focus(); wlAddSymInput.select(); }
    if (watchlistModal) watchlistModal.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function autoPreviewSymbolName(forceRefresh = false) {
    if (!wlAddSymInput || !wlAddNameInput) return '';
    const raw = wlAddSymInput.value.trim();
    if (!raw) {
      if (wlLookupHint) wlLookupHint.textContent = '';
      return '';
    }
    const seq = ++lookupSeq;
    if (forceRefresh) {
      const codeOnly = raw.toUpperCase().replace(/\.(TWO|TW)$/i, '');
      delete window.MarketAPI.nameCache[raw.toUpperCase()];
      delete window.MarketAPI.nameCache[`${codeOnly}.TW`];
      delete window.MarketAPI.nameCache[`${codeOnly}.TWO`];
    }
    if (wlLookupHint) wlLookupHint.textContent = `⏳ 正在查詢 ${raw.toUpperCase()} 市場與名稱...`;

    const resolvedSym = await resolveVerifiedSymbolCode(raw, currentInterval);
    if (seq !== lookupSeq) return '';
    const foundName = await window.MarketAPI.lookupSymbolName(resolvedSym || raw, symbolSelect, favMap);
    if (seq !== lookupSeq) return foundName;

    const displaySym = resolvedSym || raw.toUpperCase();
    if (foundName) {
      wlAddNameInput.value = foundName;
      if (wlLookupHint) wlLookupHint.textContent = `✅ 查詢結果：${foundName}（${displaySym}）— 不改名可直接按「${wlAddItemBtn?.textContent || '加入自選'}」，或自行修改上方名稱後再加入`;
    } else {
      if (wlLookupHint) wlLookupHint.textContent = `⚠️ 查無「${displaySym}」名稱，可手動輸入顯示名稱後再按「${wlAddItemBtn?.textContent || '加入自選'}」`;
    }
    return foundName;
  }

  function getFlatFavMap() {
    const map = {};
    watchlistGroups.forEach(g => {
      (g.items || []).forEach(it => {
        if (it.symbol && !map[it.symbol]) map[it.symbol] = it.label || it.symbol;
      });
    });
    return map;
  }

  function getCurrentGroupCycleSymbols() {
    ensureActiveGroupValid();
    const allGroups = getAllGroupsIncludingBuiltin();
    const activeGrp = allGroups.find(g => g.id === activeGroupId) || builtinMarketGroups[0] || { name: '內建市場標的', items: [] };
    const list = [];
    const seen = new Set();
    (activeGrp.items || []).forEach(it => {
      const sym = normalizeSymbolCode(it.symbol);
      if (!sym || seen.has(sym)) return;
      seen.add(sym);
      list.push({ symbol: sym, label: it.label || sym, category: it.category || activeGrp.name });
    });
    return { group: activeGrp, list };
  }

  function cycleTimeframe(delta) {
    let idx = TF_ORDER.indexOf(currentInterval);
    if (idx === -1) idx = 2;
    const nextIdx = Math.max(0, Math.min(TF_ORDER.length - 1, idx + delta));
    const nextTf = TF_ORDER[nextIdx];
    if (nextTf === currentInterval) return;
    currentInterval = nextTf;
    if (intervalSelect) intervalSelect.value = nextTf;
    saveLastViewedState(currentSymbol, currentInterval);
    statusBadge.style.color = '#90caf9';
    statusBadge.textContent = `⏱️ ${currentName} → ${TF_NAMES[nextTf] || nextTf}`;
    switchSymbol(currentSymbol, { preserveTimeRange: false });
  }

  function cycleWatchlistSymbol(delta) {
    const { group: activeGrp, list: cycleList } = getCurrentGroupCycleSymbols();
    if (!cycleList.length) {
      statusBadge.style.color = '#ffeb3b';
      statusBadge.textContent = `⚠️ 群組「${activeGrp.name}」目前沒有可循環切換的股票`;
      return;
    }
    const curNorm = normalizeSymbolCode(currentSymbol);
    let idx = cycleList.findIndex(item => item.symbol === curNorm);
    if (idx === -1) idx = 0;
    const nextIdx = (idx + delta + cycleList.length) % cycleList.length;
    const nextItem = cycleList[nextIdx];
    const dirLabel = delta > 0 ? '下一檔' : '上一檔';
    statusBadge.style.color = '#90caf9';
    statusBadge.textContent = `[${activeGrp.name}] ${dirLabel} [${nextIdx + 1}/${cycleList.length}] ${nextItem.label} (${TF_NAMES[currentInterval] || currentInterval})`;
    switchSymbol(nextItem.symbol);
  }

  if (prevStockBtn) prevStockBtn.onclick = e => { e.preventDefault(); e.stopPropagation(); cycleWatchlistSymbol(-1); };
  if (nextStockBtn) nextStockBtn.onclick = e => { e.preventDefault(); e.stopPropagation(); cycleWatchlistSymbol(1); };

  function findWatchlistItem(symbol, groupId = null) {
    const target = String(symbol || '').trim().toUpperCase();
    const targetCode = target.replace(/\.(TWO|TW)$/i, '');
    for (let gIdx = 0; gIdx < watchlistGroups.length; gIdx++) {
      const grp = watchlistGroups[gIdx];
      if (groupId && grp.id !== groupId) continue;
      const items = grp.items || [];
      let iIdx = items.findIndex(it => String(it.symbol || '').trim().toUpperCase() === target);
      if (iIdx === -1 && /^\d{4,6}$/.test(targetCode)) {
        iIdx = items.findIndex(it => String(it.symbol || '').trim().toUpperCase().replace(/\.(TWO|TW)$/i, '') === targetCode);
      }
      if (iIdx !== -1) return { gIdx, iIdx, group: grp, item: items[iIdx] };
    }
    return null;
  }

  function findBuiltinWatchlistItem(symbol) {
    const target = String(symbol || '').trim().toUpperCase();
    const targetCode = target.replace(/\.(TWO|TW)$/i, '');
    for (let gIdx = 0; gIdx < builtinMarketGroups.length; gIdx++) {
      const grp = builtinMarketGroups[gIdx];
      const items = grp.items || [];
      let iIdx = items.findIndex(it => String(it.symbol || '').trim().toUpperCase() === target);
      if (iIdx === -1 && /^\d{4,6}$/.test(targetCode)) {
        iIdx = items.findIndex(it => String(it.symbol || '').trim().toUpperCase().replace(/\.(TWO|TW)$/i, '') === targetCode);
      }
      if (iIdx !== -1) return { gIdx, iIdx, group: grp, item: items[iIdx] };
    }
    return null;
  }

  function saveLocalWatchlist() {
    try { localStorage.setItem(WL_LOCAL_KEY, JSON.stringify(watchlistGroups)); } catch (e) {}
  }

  async function saveWatchlistGroups() {
    watchlistGroups = sanitizeWatchlistGroups(watchlistGroups);
    favMap = getFlatFavMap();
    saveLocalWatchlist();
    renderWatchlistDropdown();
    renderGroupSwitcherBar();
    if (watchlistBackdrop?.classList.contains('open')) renderWatchlistManagerModal();
    try {
      await db.collection('user_settings').doc('watchlist_groups_v1').set({ groups: watchlistGroups, updatedAt: Date.now() }, { merge: true });
      await db.collection('user_settings').doc('unified_group_order_v1').set({ order: getOrderedAllGroups().map(g => g.id), updatedAt: Date.now() }, { merge: true });
    } catch (e) {
      console.warn('同步自選分類失敗:', e);
    }
  }

  function updateFavButtonState() {
    if (!favBtn) return;
    const found = findWatchlistItem(currentSymbol);
    if (found) { favBtn.classList.add('active'); favBtn.textContent = '★ 已自選'; }
    else { favBtn.classList.remove('active'); favBtn.textContent = '⭐ 自選'; }
  }

  function renderWatchlistDropdown() {
    const prevVal = symbolSelect.value;
    const legacyFavGroup = document.getElementById('fav-group');
    if (legacyFavGroup) legacyFavGroup.remove();
    symbolSelect.querySelectorAll('optgroup[data-custom-wl="1"]').forEach(el => el.remove());
    const firstGroup = symbolSelect.querySelector('optgroup');
    watchlistGroups.forEach(grp => {
      const og = document.createElement('optgroup');
      og.label = `⭐ ${grp.name}`;
      og.dataset.customWl = '1';
      (grp.items || []).forEach(it => {
        const opt = document.createElement('option');
        opt.value = it.symbol;
        opt.textContent = it.label ? `${it.label} (${it.symbol})` : it.symbol;
        og.appendChild(opt);
      });
      if (firstGroup) symbolSelect.insertBefore(og, firstGroup);
      else symbolSelect.appendChild(og);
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
      const opt = document.createElement('option');
      opt.value = grp.id;
      opt.textContent = grp.name;
      wlTargetGroupSelect.appendChild(opt);
    });
    if (prevTarget && watchlistGroups.some(g => g.id === prevTarget)) wlTargetGroupSelect.value = prevTarget;
    syncInsertControls();
    wlGroupsContainer.innerHTML = '';
    const orderedGroups = getOrderedAllGroups();

    orderedGroups.forEach((grp, allIdx) => {
      if (grp.isBuiltin) {
        const bGrp = builtinMarketGroups.find(g => g.id === grp.id) || grp;
        const builtinCard = document.createElement('div'); builtinCard.className = 'wl-group-card';
        const bHead = document.createElement('div'); bHead.className = 'wl-group-head';
        const bTitle = document.createElement('div'); bTitle.className = 'wl-group-title'; bTitle.textContent = `${bGrp.name}（固定內建 · ${(bGrp.items || []).length}）`;
        const bActions = document.createElement('div'); bActions.className = 'wl-group-actions';

        const bUpBtn = document.createElement('button'); bUpBtn.className = 'wl-mini-btn'; bUpBtn.textContent = '↑ 群組前移'; bUpBtn.disabled = allIdx === 0;
        bUpBtn.onclick = async () => { const next = [...orderedGroups]; [next[allIdx - 1], next[allIdx]] = [next[allIdx], next[allIdx - 1]]; await saveUnifiedGroupOrder(next); };

        const bDownBtn = document.createElement('button'); bDownBtn.className = 'wl-mini-btn'; bDownBtn.textContent = '↓ 群組後移'; bDownBtn.disabled = allIdx === orderedGroups.length - 1;
        bDownBtn.onclick = async () => { const next = [...orderedGroups]; [next[allIdx + 1], next[allIdx]] = [next[allIdx], next[allIdx + 1]]; await saveUnifiedGroupOrder(next); };

        const bSwitchBtn = document.createElement('button'); bSwitchBtn.className = 'wl-mini-btn'; bSwitchBtn.textContent = '▶ 切至此群組第1檔';
        bSwitchBtn.onclick = () => { watchlistBackdrop.classList.remove('open'); switchToGroupFirstStock(bGrp.id); };

        bActions.append(bUpBtn, bDownBtn, bSwitchBtn); bHead.append(bTitle, bActions); builtinCard.appendChild(bHead);
        const bItemsWrap = document.createElement('div'); bItemsWrap.className = 'wl-items';
        (bGrp.items || []).forEach((it, iIdx) => {
          const row = document.createElement('div'); row.className = 'wl-item-row';
          const left = document.createElement('div'); left.className = 'wl-item-left';
          const badge = document.createElement('span'); badge.className = 'wl-sym-badge'; badge.textContent = `${iIdx + 1}. ${it.symbol}`;
          badge.onclick = () => { activeGroupId = bGrp.id; renderGroupSwitcherBar(); watchlistBackdrop.classList.remove('open'); switchSymbol(it.symbol); };
          const nameSpan = document.createElement('span'); nameSpan.className = 'wl-name-text'; nameSpan.textContent = it.label || it.symbol;
          left.append(badge, nameSpan); row.appendChild(left); bItemsWrap.appendChild(row);
        });
        builtinCard.appendChild(bItemsWrap); wlGroupsContainer.appendChild(builtinCard);
        return;
      }

      const wGrp = watchlistGroups.find(g => g.id === grp.id) || grp;
      const gIdx = watchlistGroups.findIndex(g => g.id === wGrp.id);
      const card = document.createElement('div'); card.className = 'wl-group-card';
      const head = document.createElement('div'); head.className = 'wl-group-head';
      const titleBox = document.createElement('div'); titleBox.className = 'wl-group-title'; titleBox.textContent = `${wGrp.name}（${(wGrp.items || []).length}）`;
      const actions = document.createElement('div'); actions.className = 'wl-group-actions';

      const btnSwitchGrp = document.createElement('button'); btnSwitchGrp.className = 'wl-mini-btn'; btnSwitchGrp.textContent = '▶ 切至此群組第1檔';
      btnSwitchGrp.onclick = () => { watchlistBackdrop.classList.remove('open'); switchToGroupFirstStock(wGrp.id); };

      const btnUpGrp = document.createElement('button'); btnUpGrp.className = 'wl-mini-btn'; btnUpGrp.textContent = '↑ 族群上移'; btnUpGrp.disabled = allIdx === 0;
      btnUpGrp.onclick = async () => { const next = [...orderedGroups]; [next[allIdx - 1], next[allIdx]] = [next[allIdx], next[allIdx - 1]]; await saveUnifiedGroupOrder(next); };

      const btnDownGrp = document.createElement('button'); btnDownGrp.className = 'wl-mini-btn'; btnDownGrp.textContent = '↓ 族群下移'; btnDownGrp.disabled = allIdx === orderedGroups.length - 1;
      btnDownGrp.onclick = async () => { const next = [...orderedGroups]; [next[allIdx + 1], next[allIdx]] = [next[allIdx], next[allIdx + 1]]; await saveUnifiedGroupOrder(next); };

      const btnRenameGrp = document.createElement('button'); btnRenameGrp.className = 'wl-mini-btn'; btnRenameGrp.textContent = '✏️ 改族群名';
      btnRenameGrp.onclick = async () => { const nextName = prompt('請輸入新的族群名稱：', wGrp.name); if (!nextName || !nextName.trim()) return; wGrp.name = nextName.trim(); await saveWatchlistGroups(); };

      const btnDelGrp = document.createElement('button'); btnDelGrp.className = 'wl-mini-btn danger'; btnDelGrp.textContent = '🗑️ 刪族群';
      btnDelGrp.onclick = async () => {
        if (!confirm(`確定要刪除整個「${wGrp.name}」族群及其內部清單嗎？`)) return;
        if (gIdx !== -1) watchlistGroups.splice(gIdx, 1);
        unifiedGroupOrder = unifiedGroupOrder.filter(id => id !== wGrp.id); saveLocalUnifiedOrder();
        if (watchlistGroups.length === 0) {
          const fallbackGrp = { id: 'grp_' + Date.now(), name: '預設自選', items: [] };
          watchlistGroups.push(fallbackGrp); unifiedGroupOrder.push(fallbackGrp.id); saveLocalUnifiedOrder();
        }
        if (activeGroupId === wGrp.id) activeGroupId = getFallbackBuiltinGroupId();
        pendingInsertAfterIndex = null; await saveWatchlistGroups();
      };

      actions.append(btnSwitchGrp, btnUpGrp, btnDownGrp, btnRenameGrp, btnDelGrp);
      head.append(titleBox, actions); card.appendChild(head);

      const itemsWrap = document.createElement('div'); itemsWrap.className = 'wl-items';
      if (!wGrp.items || wGrp.items.length === 0) {
        const empty = document.createElement('div'); empty.className = 'wl-empty-tip';
        empty.textContent = '此族群目前尚無股票，可從上方輸入代號查詢後加入，或由其他族群移動過來。';
        itemsWrap.appendChild(empty);
      } else {
        wGrp.items.forEach((it, iIdx) => {
          const isAnchor = wlTargetGroupSelect.value === wGrp.id && pendingInsertAfterIndex === iIdx;
          const row = document.createElement('div'); row.className = 'wl-item-row';
          if (isAnchor) { row.style.outline = '1px solid #ffeb3b'; row.style.background = 'rgba(255, 235, 59, 0.08)'; }

          const left = document.createElement('div'); left.className = 'wl-item-left';
          const badge = document.createElement('span'); badge.className = 'wl-sym-badge'; badge.textContent = `${iIdx + 1}. ${it.symbol}`;
          badge.onclick = () => { activeGroupId = wGrp.id; renderGroupSwitcherBar(); watchlistBackdrop.classList.remove('open'); switchSymbol(it.symbol); };

          const nameSpan = document.createElement('span'); nameSpan.className = 'wl-name-text'; nameSpan.textContent = it.label || it.symbol;
          nameSpan.onclick = async () => {
            const nextLabel = prompt(`修改 ${it.symbol} 的顯示名稱：`, it.label || it.symbol);
            if (nextLabel === null) return;
            it.label = nextLabel.trim() || it.symbol;
            if (normalizeSymbolCode(currentSymbol) === normalizeSymbolCode(it.symbol)) {
              currentName = it.label; if (lastCandles.length) updateLegends(lastCandles.at(-1)); updateStatusText();
            }
            await saveWatchlistGroups();
          };
          left.append(badge, nameSpan);

          const btns = document.createElement('div'); btns.className = 'wl-item-btns';
          const btnInsertBelow = document.createElement('button'); btnInsertBelow.className = 'wl-mini-btn';
          btnInsertBelow.textContent = isAnchor ? '📍 插入此處下方中' : '＋往下插入';
          if (isAnchor) { btnInsertBelow.style.borderColor = '#ffeb3b'; btnInsertBelow.style.color = '#ffeb3b'; }
          btnInsertBelow.onclick = () => startInsertAfterStock(wGrp.id, iIdx);

          const btnUp = document.createElement('button'); btnUp.className = 'wl-mini-btn'; btnUp.textContent = '↑'; btnUp.disabled = iIdx === 0;
          btnUp.onclick = async () => {
            [wGrp.items[iIdx - 1], wGrp.items[iIdx]] = [wGrp.items[iIdx], wGrp.items[iIdx - 1]];
            if (wlTargetGroupSelect.value === wGrp.id && pendingInsertAfterIndex !== null) {
              if (pendingInsertAfterIndex === iIdx) pendingInsertAfterIndex = iIdx - 1;
              else if (pendingInsertAfterIndex === iIdx - 1) pendingInsertAfterIndex = iIdx;
            }
            await saveWatchlistGroups();
          };

          const btnDown = document.createElement('button'); btnDown.className = 'wl-mini-btn'; btnDown.textContent = '↓'; btnDown.disabled = iIdx === wGrp.items.length - 1;
          btnDown.onclick = async () => {
            [wGrp.items[iIdx + 1], wGrp.items[iIdx]] = [wGrp.items[iIdx], wGrp.items[iIdx + 1]];
            if (wlTargetGroupSelect.value === wGrp.id && pendingInsertAfterIndex !== null) {
              if (pendingInsertAfterIndex === iIdx) pendingInsertAfterIndex = iIdx + 1;
              else if (pendingInsertAfterIndex === iIdx + 1) pendingInsertAfterIndex = iIdx;
            }
            await saveWatchlistGroups();
          };

          const btnRename = document.createElement('button'); btnRename.className = 'wl-mini-btn'; btnRename.textContent = '改名';
          btnRename.onclick = async () => {
            const nextLabel = prompt(`修改 ${it.symbol} 的顯示名稱：`, it.label || it.symbol);
            if (nextLabel === null) return;
            it.label = nextLabel.trim() || it.symbol;
            if (normalizeSymbolCode(currentSymbol) === normalizeSymbolCode(it.symbol)) {
              currentName = it.label; if (lastCandles.length) updateLegends(lastCandles.at(-1)); updateStatusText();
            }
            await saveWatchlistGroups();
          };

          if (watchlistGroups.length > 1) {
            const moveSelect = document.createElement('select'); moveSelect.className = 'wl-mini-btn';
            watchlistGroups.forEach(targetG => {
              const opt = document.createElement('option'); opt.value = targetG.id; opt.textContent = `移至: ${targetG.name}`;
              if (targetG.id === wGrp.id) opt.selected = true;
              moveSelect.appendChild(opt);
            });
            moveSelect.onchange = async () => {
              const dest = watchlistGroups.find(g => g.id === moveSelect.value);
              if (!dest || dest.id === wGrp.id) return;
              const [moved] = wGrp.items.splice(iIdx, 1); dest.items.push(moved);
              pendingInsertAfterIndex = null; await saveWatchlistGroups();
            };
            btns.appendChild(moveSelect);
          }

          const btnDel = document.createElement('button'); btnDel.className = 'wl-mini-btn danger'; btnDel.textContent = '移除';
          btnDel.onclick = async () => {
            wGrp.items.splice(iIdx, 1);
            if (wlTargetGroupSelect.value === wGrp.id && pendingInsertAfterIndex !== null) {
              if (pendingInsertAfterIndex === iIdx) pendingInsertAfterIndex = null;
              else if (pendingInsertAfterIndex > iIdx) pendingInsertAfterIndex -= 1;
            }
            await saveWatchlistGroups();
          };

          btns.append(btnInsertBelow, btnUp, btnDown, btnRename, btnDel);
          row.append(left, btns); itemsWrap.appendChild(row);
        });
      }
      card.appendChild(itemsWrap); wlGroupsContainer.appendChild(card);
    });
    if (watchlistModal) watchlistModal.scrollTop = prevScrollTop;
  }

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

  const lastViewedInit = loadLastViewedState();
  let currentSymbol = lastViewedInit?.symbol || symbolSelect.value;
  let currentName = '台積電';
  let currentInterval = lastViewedInit?.interval || intervalSelect.value;
  if (intervalSelect && TF_ORDER.includes(currentInterval)) intervalSelect.value = currentInterval;
  if (symbolSelect && currentSymbol && symbolSelect.querySelector(`option[value="${currentSymbol}"]`)) {
    symbolSelect.value = currentSymbol;
  }

  let unsub = null, liveTimer = null, favMap = {}, lastCandles = [], syncingCross = false, indicators = null;
  let subDataMap = new Map();
  let keyboardBarIndex = -1;
  let isPaneResizing = false;
  let customPaneHeights = null;
  let activeSnapLabel = '';
  let mobileVerticalPanState = null;
  let desktopVerticalPanState = null;
  let mainScaleMargins = { top: 0.14, bottom: 0.08 };
  let preservedTimeRange = null;

  try {
    const cached = JSON.parse(localStorage.getItem(WL_LOCAL_KEY) || 'null');
    watchlistGroups = (Array.isArray(cached) && cached.length) ? sanitizeWatchlistGroups(cached) : cloneDefaultWatchlist();
  } catch (e) {
    watchlistGroups = cloneDefaultWatchlist();
  }
  unifiedGroupOrder = loadLocalUnifiedOrder();
  buildBuiltinMarketGroups();
  watchlistGroups = sanitizeWatchlistGroups(watchlistGroups);
  favMap = getFlatFavMap();
  renderWatchlistDropdown();
  renderGroupSwitcherBar();

  const isMobile = () => window.innerWidth <= 768;
  const getPriceScaleWidth = () => (isMobile() ? 58 : 80);

  function syncMobileCycleControls() {
    if (!mobileCycleBar) return;
    mobileCycleBar.style.display = isMobile() ? 'flex' : 'none';
  }

  function getActiveLineWidth() {
    const w = Number(lineWidthSelect?.value);
    return (!Number.isNaN(w) && w >= 1 && w <= 6) ? w : 2;
  }

  function syncToolbarWithTarget(target) {
    if (!target) return;
    if (target.kind === 'line') {
      const l = cloudLines[target.index];
      if (!l) return;
      const w = Math.max(1, Math.min(6, Number(l.lineWidth) || 2));
      if (lineWidthSelect) lineWidthSelect.value = String(w);
      if (l.color) {
        if (customColorInput) customColorInput.value = l.color;
        if (colorSelect && [...colorSelect.options].some(o => o.value.toLowerCase() === String(l.color).toLowerCase())) {
          colorSelect.value = [...colorSelect.options].find(o => o.value.toLowerCase() === String(l.color).toLowerCase()).value;
        }
      }
      if (drawToolSelect && [...drawToolSelect.options].some(o => o.value === 'hline')) drawToolSelect.value = 'hline';
    } else if (target.kind === 'shape') {
      const s = cloudShapes[target.index];
      if (!s) return;
      const w = Math.max(1, Math.min(6, Number(s.lineWidth) || 2));
      if (lineWidthSelect) lineWidthSelect.value = String(w);
      if (s.color) {
        if (customColorInput) customColorInput.value = s.color;
        if (colorSelect && [...colorSelect.options].some(o => o.value.toLowerCase() === String(s.color).toLowerCase())) {
          colorSelect.value = [...colorSelect.options].find(o => o.value.toLowerCase() === String(s.color).toLowerCase()).value;
        }
      }
      if (s.type && drawToolSelect && [...drawToolSelect.options].some(o => o.value === s.type)) drawToolSelect.value = s.type;
      if (s.type === 'rect' && Array.isArray(s.ratios)) rectRatiosInput.value = s.ratios.join(', ');
    }
  }

  function makeBoxRect(centerX, centerY, text, isBadge = false) {
    drawCtx.save();
    drawCtx.font = isMobile() ? 'bold 10px sans-serif' : 'bold 11px sans-serif';
    const padX = isBadge ? 6 : 5;
    const h = isBadge ? 17 : 15;
    const w = drawCtx.measureText(text).width + padX * 2;
    drawCtx.restore();
    return { x: centerX - w / 2, y: centerY - h / 2, w, h, centerX, centerY, text };
  }

  function getShapePriceLabelBoxes(shape) {
    const boxes = [];
    if (!shape) return boxes;
    if (shape.type === 'trend' || shape.type === 'ray') {
      const p1 = pointToPixel(shape.p1);
      const p2 = pointToPixel(shape.p2);
      if (p1 && !shape.p1LabelHidden) {
        const t1 = `${shape.p1.price}`;
        let cx1 = p1.x + 30, cy1 = p1.y - 10;
        if (shape.p1LabelPos && shape.p1LabelPos.price != null) {
          const customPx = pointToPixel(shape.p1LabelPos);
          if (customPx) { cx1 = customPx.x; cy1 = customPx.y; }
        }
        boxes.push({ subPart: 'p1Label', rect: makeBoxRect(cx1, cy1, t1, true), text: t1 });
      }
      if (p2 && !shape.p2LabelHidden) {
        const t2 = `${shape.p2.price}`;
        let cx2 = p2.x + 30, cy2 = p2.y - 10;
        if (shape.p2LabelPos && shape.p2LabelPos.price != null) {
          const customPx = pointToPixel(shape.p2LabelPos);
          if (customPx) { cx2 = customPx.x; cy2 = customPx.y; }
        }
        boxes.push({ subPart: 'p2Label', rect: makeBoxRect(cx2, cy2, t2, true), text: t2 });
      }
      return boxes;
    }
    if (shape.type === 'rect') {
      const p1 = pointToPixel(shape.p1);
      const p2 = pointToPixel(shape.p2);
      if (p1 && p2) {
        const left = Math.min(p1.x, p2.x);
        if (!shape.p1LabelHidden) {
          const t1 = `起 ${shape.p1.price}`;
          let cx1 = left + 36, cy1 = p1.y - 9;
          if (shape.p1LabelPos && shape.p1LabelPos.price != null) {
            const customPx = pointToPixel(shape.p1LabelPos);
            if (customPx) { cx1 = customPx.x; cy1 = customPx.y; }
          }
          boxes.push({ subPart: 'p1Label', rect: makeBoxRect(cx1, cy1, t1, true), text: t1 });
        }
        if (!shape.p2LabelHidden) {
          const t2 = `終 ${shape.p2.price}`;
          let cx2 = left + 36, cy2 = p2.y + 9;
          if (shape.p2LabelPos && shape.p2LabelPos.price != null) {
            const customPx = pointToPixel(shape.p2LabelPos);
            if (customPx) { cx2 = customPx.x; cy2 = customPx.y; }
          }
          boxes.push({ subPart: 'p2Label', rect: makeBoxRect(cx2, cy2, t2, true), text: t2 });
        }
      }
      return boxes;
    }
    if (shape.type === 'measure') {
      const p1 = pointToPixel(shape.p1);
      const p2 = pointToPixel(shape.p2);
      if (p1 && !shape.p1LabelHidden) {
        const t1 = `起 ${shape.p1.price}`;
        let cx1 = p1.x + 38, cy1 = p1.y + 11;
        if (shape.p1LabelPos && shape.p1LabelPos.price != null) {
          const customPx = pointToPixel(shape.p1LabelPos);
          if (customPx) { cx1 = customPx.x; cy1 = customPx.y; }
        }
        boxes.push({ subPart: 'p1Label', rect: makeBoxRect(cx1, cy1, t1, true), text: t1 });
      }
      if (p2 && !shape.p2LabelHidden) {
        const t2 = `終 ${shape.p2.price}`;
        let cx2 = p2.x + 38, cy2 = p2.y + 11;
        if (shape.p2LabelPos && shape.p2LabelPos.price != null) {
          const customPx = pointToPixel(shape.p2LabelPos);
          if (customPx) { cx2 = customPx.x; cy2 = customPx.y; }
        }
        boxes.push({ subPart: 'p2Label', rect: makeBoxRect(cx2, cy2, t2, true), text: t2 });
      }
      return boxes;
    }
    return boxes;
  }

  const RECT_RATIO_PALETTE = ['#ffeb3b', '#00e5ff', '#ff9800', '#e040fb', '#69f0ae', '#ff5252'];
  function getRectRatioColor(boxColor, ratioIndex) {
    const normBox = String(boxColor || '#2962ff').trim().toLowerCase();
    const filtered = RECT_RATIO_PALETTE.filter(c => c.toLowerCase() !== normBox);
    const pool = filtered.length ? filtered : RECT_RATIO_PALETTE;
    return pool[ratioIndex % pool.length];
  }

  function getRectRatioItems(shape) {
    if (shape?.type !== 'rect') return [];
    const p1 = pointToPixel(shape.p1);
    const p2 = pointToPixel(shape.p2);
    if (!p1 || !p2) return [];

    const left = Math.min(p1.x, p2.x);
    const right = Math.max(p1.x, p2.x);
    const ratios = Array.isArray(shape.ratios) && shape.ratios.length ? shape.ratios : getRatios();
    const configs = Array.isArray(shape.ratioConfigs) ? shape.ratioConfigs : [];
    const diffFromEndToStart = shape.p1.price - shape.p2.price;
    const baseColor = shape.color || '#2962ff';

    drawCtx.save();
    drawCtx.font = isMobile() ? 'bold 10px sans-serif' : 'bold 11px sans-serif';
    const padX = 6, h = 17;

    const result = ratios.map((r, rIdx) => {
      const cfg = configs[rIdx] || {};
      const showLine = cfg.showLine !== false;
      const showLabel = Boolean(cfg.showLabel);
      const targetPrice = Number((shape.p2.price + diffFromEndToStart * r).toFixed(2));
      const py = candleSeries.priceToCoordinate(targetPrice);
      const lineClr = getRectRatioColor(baseColor, rIdx);
      const labelText = `${r}x : ${targetPrice}`;

      let labelRect = null;
      if (showLabel && py !== null) {
        const w = drawCtx.measureText(labelText).width + padX * 2;
        let centerX = right - 4 - w / 2;
        let centerY = py;
        if (cfg.labelPos && cfg.labelPos.price != null) {
          const customPx = pointToPixel(cfg.labelPos);
          if (customPx) { centerX = customPx.x; centerY = customPx.y; }
        }
        labelRect = { x: centerX - w / 2, y: centerY - h / 2, w, h, centerX, centerY, text: labelText };
      }

      return { ratioIdx: rIdx, ratio: r, targetPrice, py, color: lineClr, left, right, showLine, showLabel, labelText, labelRect };
    });

    drawCtx.restore();
    return result;
  }

  function hasBoxMidLine(shape) { return shape?.type === 'box' && shape.showMidLine !== false; }
  function hasBoxMidPrice(shape) { return shape?.type === 'box' && Boolean(shape.showMidPrice); }

  function getBoxMidLineColor(shape) {
    if (shape?.midLineColor) return shape.midLineColor;
    const base = String(shape?.color || '#2962ff').toLowerCase();
    return (base === '#ffeb3b' || base === '#ffd54f') ? '#00e5ff' : '#ffeb3b';
  }

  function getBoxMidGeometry(shape) {
    if (shape?.type !== 'box') return null;
    const showLine = hasBoxMidLine(shape);
    const showPrice = hasBoxMidPrice(shape);
    if (!showLine && !showPrice) return null;

    const p1 = pointToPixel(shape.p1);
    const p2 = pointToPixel(shape.p2);
    if (!p1 || !p2) return null;
    const left = Math.min(p1.x, p2.x);
    const right = Math.max(p1.x, p2.x);
    const top = Math.min(p1.y, p2.y);
    const bottom = Math.max(p1.y, p2.y);
    const midY = (top + bottom) / 2;
    const midPriceRaw = candleSeries.coordinateToPrice(midY);
    const midPrice = midPriceRaw !== null && midPriceRaw !== undefined ? Number(Number(midPriceRaw).toFixed(2)) : null;

    let labelX = (left + right) / 2;
    let labelY = midY;
    if (shape.midPricePos && shape.midPricePos.price != null) {
      const customPx = pointToPixel(shape.midPricePos);
      if (customPx) { labelX = customPx.x; labelY = customPx.y; }
    }

    const displayPrice = midPrice;
    const labelText = (showPrice && displayPrice != null) ? `${displayPrice}` : '';

    drawCtx.save();
    drawCtx.font = isMobile() ? 'bold 10px sans-serif' : 'bold 11px sans-serif';
    const padX = 6, h = 17;
    const w = drawCtx.measureText(labelText).width + padX * 2;
    drawCtx.restore();

    return {
      left, right, top, bottom, midY, midPrice, displayPrice, showLine, showPrice, labelText,
      labelRect: labelText ? { x: labelX - w / 2, y: labelY - h / 2, w, h, centerX: labelX, centerY: labelY } : null
    };
  }

  function calcStartToTargetStats(p1, p2) {
    const startVal = Number(p1?.price);
    const targetVal = Number(p2?.price);
    const diff = Number((startVal - targetVal).toFixed(4));
    const diffDisplay = Number(diff.toFixed(2));
    const pct = startVal !== 0 ? ((startVal - targetVal) / startVal) * 100 : null;
    const pctDisplay = pct !== null ? `${pct >= 0 ? '+' : ''}${Number(pct.toFixed(2))}%` : 'X';
    return { diff: diffDisplay, diffStr: `${diffDisplay >= 0 ? '+' : ''}${diffDisplay}`, pctDisplay };
  }

  function getMeasureLabelBoxRect(shape) {
    if (shape?.labelHidden) return null;
    const p1Px = pointToPixel(shape?.p1);
    const p2Px = pointToPixel(shape?.p2);
    if (!p1Px || !p2Px) return null;

    const stats = calcStartToTargetStats(shape.p1, shape.p2);
    const summaryLabel = `${stats.pctDisplay} | 差 ${stats.diffStr}`;
    drawCtx.save();
    drawCtx.font = isMobile() ? 'bold 10px sans-serif' : 'bold 11px sans-serif';
    const padX = 6, h = 17;
    const w = drawCtx.measureText(summaryLabel).width + padX * 2;
    const plotW = Math.max(20, chartContainer.clientWidth - getPriceScaleWidth());
    const plotH = Math.max(20, chartContainer.clientHeight);

    let rawX = (p1Px.x + p2Px.x) / 2;
    let rawY = (p1Px.y + p2Px.y) / 2;
    if (shape?.labelPos && shape.labelPos.price != null) {
      const customPx = pointToPixel(shape.labelPos);
      if (customPx && customPx.x >= 0 && customPx.x <= plotW && customPx.y >= 0 && customPx.y <= plotH) {
        rawX = customPx.x;
        rawY = customPx.y;
      }
    }

    const centerX = Math.max(w / 2 + 4, Math.min(plotW - w / 2 - 4, rawX));
    const centerY = Math.max(h / 2 + 4, Math.min(plotH - h / 2 - 4, rawY));
    drawCtx.restore();
    return { x: centerX - w / 2, y: centerY - h / 2, w, h, centerX, centerY, text: summaryLabel };
  }

  function openCreateNoteModal(p1, p2) {
    noteModalState = { mode: 'create', p1, p2 };
    textModalTitle.textContent = '💬 新增文字 / 數字註記';
    noteConfirmBtn.textContent = '確定加入';
    noteTextarea.value = '';
    textModalBackdrop.classList.add('open');
    setTimeout(() => noteTextarea.focus(), 20);
  }

  function openEditNoteModal(shapeIndex) {
    const shape = cloudShapes[shapeIndex];
    if (!shape || shape.type !== 'textBox') return;
    noteModalState = { mode: 'edit', shapeIndex };
    textModalTitle.textContent = '✏️ 編輯文字 / 數字註記';
    noteConfirmBtn.textContent = '儲存修改';
    noteTextarea.value = shape.text ?? '';
    textModalBackdrop.classList.add('open');
    setTimeout(() => { noteTextarea.focus(); noteTextarea.select(); }, 20);
  }

  function closeNoteModal() {
    textModalBackdrop.classList.remove('open');
    noteModalState = null;
  }

  noteCancelBtn.onclick = () => closeNoteModal();

  noteConfirmBtn.onclick = async () => {
    if (!noteModalState) return;
    const text = noteTextarea.value.trim();
    const state = { ...noteModalState };
    closeNoteModal();
    pushUndoSnapshot();
    const docRef = getDrawDocRef(currentSymbol, currentInterval);

    if (state.mode === 'create') {
      if (!text) return;
      const color = getActiveColor();
      const lineWidth = getActiveLineWidth();
      await docRef.set({
        interval: currentInterval,
        shapes: firebase.firestore.FieldValue.arrayUnion({
          id: Date.now(), interval: currentInterval, type: 'textBox', p1: state.p1, p2: state.p2, text, color, lineWidth
        })
      }, { merge: true });
      updateStatusText();
    } else if (state.mode === 'edit') {
      const targetShape = cloudShapes[state.shapeIndex];
      if (!targetShape) return;
      if (!text) {
        const nextShapes = cloudShapes.filter((_, i) => i !== state.shapeIndex);
        if (selectedTarget?.kind === 'shape' && selectedTarget.index === state.shapeIndex) {
          selectedTarget = null; deleteSelectedBtn.disabled = true;
        }
        await docRef.set({ interval: currentInterval, shapes: nextShapes }, { merge: true });
      } else {
        const nextShapes = cloudShapes.map((s, i) => i === state.shapeIndex ? { ...s, interval: currentInterval, text } : s);
        cloudShapes = nextShapes;
        renderDrawings(); renderDrawingsList();
        await docRef.set({ interval: currentInterval, shapes: nextShapes }, { merge: true });
      }
      updateStatusText();
    }
  };

  noteTextarea.addEventListener('keydown', e => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); noteConfirmBtn.click(); }
    else if (e.key === 'Escape') { e.preventDefault(); closeNoteModal(); }
  });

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
  const volChart = LightweightCharts.createChart(volumeContainer, {
    ...baseOpts,
    timeScale: { visible: false, tickMarkFormatter: formatAxisTick }
  });
  const subChart = LightweightCharts.createChart(subIndicatorContainer, {
    ...baseOpts,
    timeScale: { borderColor: '#2a2e39', timeVisible: false, tickMarkFormatter: formatAxisTick }
  });

  function estimateBarsForDuration(candles, durationSec, fallbackBars) {
    if (!candles || candles.length < 2) return fallbackBars;
    const lastSec = toUnixSec(candles[candles.length - 1].time);
    const firstSec = toUnixSec(candles[0].time);
    if (lastSec == null || firstSec == null) return fallbackBars;
    const targetStartTime = lastSec - durationSec;
    let foundIdx = 0;
    for (let i = candles.length - 1; i >= 0; i--) {
      const tSec = toUnixSec(candles[i].time);
      if (tSec != null && tSec <= targetStartTime) { foundIdx = i; break; }
    }
    const spanBars = candles.length - 1 - foundIdx;
    return spanBars > 0 ? Math.max(15, spanBars) : fallbackBars;
  }

  function captureCurrentTimeRangeSnapshot() {
    if (!lastCandles || !lastCandles.length) return null;
    const logicalRange = chart.timeScale().getVisibleLogicalRange();
    if (!logicalRange) return null;
    const lastIdx = lastCandles.length - 1;
    const clampedFromIdx = Math.max(0, Math.min(lastIdx, Math.round(logicalRange.from)));
    const clampedToIdx = Math.max(0, Math.min(lastIdx, Math.round(logicalRange.to)));
    return {
      interval: currentInterval,
      fromTime: lastCandles[clampedFromIdx].time,
      toTime: lastCandles[clampedToIdx].time,
      rightOffsetBars: Math.max(-lastIdx, logicalRange.to - lastIdx),
      leftOffsetBars: logicalRange.from,
      spanBars: Math.max(8, logicalRange.to - logicalRange.from)
    };
  }

  function findClosestBarIndexByTime(candles, targetTime) {
    if (!candles || !candles.length) return 0;
    const targetSec = toUnixSec(targetTime);
    if (targetSec == null) return 0;
    let lo = 0, hi = candles.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      const midSec = toUnixSec(candles[mid].time);
      if (midSec == null || midSec < targetSec) lo = mid + 1;
      else hi = mid;
    }
    if (lo > 0) {
      const prevSec = toUnixSec(candles[lo - 1].time);
      const curSec = toUnixSec(candles[lo].time);
      if (prevSec != null && curSec != null && Math.abs(prevSec - targetSec) <= Math.abs(curSec - targetSec)) {
        return lo - 1;
      }
    }
    return lo;
  }

  function applyLogicalRangeToAllCharts(range) {
    chart.timeScale().setVisibleLogicalRange(range);
    volChart.timeScale().setVisibleLogicalRange(range);
    if (subIndicatorContainer.style.display !== 'none') subChart.timeScale().setVisibleLogicalRange(range);
  }

  function applyPreservedTimeRange(candles, snap) {
    if (!candles || !candles.length || !snap) return false;
    const total = candles.length, lastIdx = total - 1;
    const fromIdx = findClosestBarIndexByTime(candles, snap.fromTime);
    const toIdx = findClosestBarIndexByTime(candles, snap.toTime);
    let from = snap.leftOffsetBars < 0 ? snap.leftOffsetBars : fromIdx;
    let to = snap.rightOffsetBars > 0 ? lastIdx + snap.rightOffsetBars : toIdx;
    if (to - from < 8) {
      const span = Math.max(8, snap.spanBars || 30);
      to = snap.rightOffsetBars > 0 ? lastIdx + snap.rightOffsetBars : Math.max(toIdx, fromIdx + span);
      from = to - span;
    }
    applyLogicalRangeToAllCharts({ from, to });
    return true;
  }

  function applyDefaultVisibleRange(candles) {
    if (!candles || !candles.length) return;
    if (preservedTimeRange && preservedTimeRange.interval === currentInterval) {
      if (applyPreservedTimeRange(candles, preservedTimeRange)) return;
    }
    const total = candles.length;
    const mobileDefaultBarsMap = { '1mo': 120, '1wk': 130, '1d': 150, '60m': 160 };
    let showBars = mobileDefaultBarsMap[currentInterval] || 140;
    if (!isMobile()) {
      if (currentInterval === '60m') showBars = estimateBarsForDuration(candles, Math.round(6.5 * 30.4375 * 86400), 320);
      else if (currentInterval === '1wk') showBars = estimateBarsForDuration(candles, Math.round(2.5 * 365.25 * 86400), 130);
      else if (currentInterval === '1d') showBars = estimateBarsForDuration(candles, Math.round(11 * 30.4375 * 86400), 225);
      else if (currentInterval === '1mo') showBars = 120;
    }
    if (total > showBars) {
      applyLogicalRangeToAllCharts({ from: total - showBars, to: total + 2 });
    } else {
      chart.timeScale().fitContent();
      volChart.timeScale().fitContent();
      if (subIndicatorContainer.style.display !== 'none') subChart.timeScale().fitContent();
    }
  }

  function zoomVisibleRange(factor) {
    const range = chart.timeScale().getVisibleLogicalRange();
    if (!range) return;
    const currentSpan = Math.max(8, range.to - range.from);
    const minSpan = 10, maxSpan = Math.max(minSpan + 5, (lastCandles.length || 200) + 20);
    const nextSpan = Math.max(minSpan, Math.min(maxSpan, currentSpan * factor));
    const delta = nextSpan - currentSpan;
    const nextRange = { from: range.from - delta * 0.35, to: range.to + delta * 0.65 };
    chart.timeScale().setVisibleLogicalRange(nextRange);
    volChart.timeScale().setVisibleLogicalRange(nextRange);
    if (subIndicatorContainer.style.display !== 'none') subChart.timeScale().setVisibleLogicalRange(nextRange);
    scheduleRenderDrawings();
  }

  if (zoomInBtn) zoomInBtn.onclick = e => { e.preventDefault(); e.stopPropagation(); zoomVisibleRange(0.75); };
  if (zoomOutBtn) zoomOutBtn.onclick = e => { e.preventDefault(); e.stopPropagation(); zoomVisibleRange(1.3333); };

  function resetToStandardView() {
    preservedTimeRange = null;
    customPaneHeights = null;
    mobileVerticalPanState = null;
    desktopVerticalPanState = null;
    mainScaleMargins = { top: 0.14, bottom: 0.08 };
    chart.priceScale('right').applyOptions({ autoScale: true, scaleMargins: { ...mainScaleMargins } });
    volChart.priceScale('right').applyOptions({ autoScale: true });
    if (subIndicatorContainer.style.display !== 'none') subChart.priceScale('right').applyOptions({ autoScale: true });
    syncAllChartSizes();
    if (lastCandles.length) {
      applyDefaultVisibleRange(lastCandles);
      keyboardBarIndex = lastCandles.length - 1;
      activeSnapLabel = '';
      updateLegends(lastCandles.at(-1));
      updateSubLegend(lastCandles.at(-1).time);
    }
    scheduleRenderDrawings();
    statusBadge.style.color = '#90caf9';
    statusBadge.textContent = `↺ 已恢復 ${currentName} [${TF_NAMES[currentInterval] || currentInterval}] 標準視角`;
  }

  if (resetViewBtn) resetViewBtn.onclick = () => resetToStandardView();
  if (restoreLabelsBtn) restoreLabelsBtn.onclick = () => restoreAllPriceLabelsAndParts();

  chartContainer.addEventListener('mousedown', e => {
    if (isMobile() || e.button !== 0 || isDrawMode || dragState || isPaneResizing) return;
    if (e.target && e.target.closest('#main-zoom-controls, #drawings-panel')) return;
    const rect = chartContainer.getBoundingClientRect();
    const mx = e.clientX - rect.left, my = e.clientY - rect.top;
    const plotW = chartContainer.clientWidth - getPriceScaleWidth();
    if (mx < 0 || mx > plotW) return;
    if (hitTestWithDragMode(mx, my)) return;
    desktopVerticalPanState = { startY: e.clientY, baseTop: mainScaleMargins.top, baseBottom: mainScaleMargins.bottom, moved: false };
  }, true);

  window.addEventListener('mousemove', e => {
    if (!desktopVerticalPanState || dragState) return;
    const dy = e.clientY - desktopVerticalPanState.startY;
    if (Math.abs(dy) < 4 && !desktopVerticalPanState.moved) return;
    desktopVerticalPanState.moved = true;
    const h = Math.max(120, chartContainer.clientHeight);
    const deltaRatio = (dy / h) * 0.9;
    mainScaleMargins = {
      top: Math.max(-0.65, Math.min(0.8, Number((desktopVerticalPanState.baseTop + deltaRatio).toFixed(4)))),
      bottom: Math.max(-0.65, Math.min(0.8, Number((desktopVerticalPanState.baseBottom - deltaRatio).toFixed(4))))
    };
    chart.priceScale('right').applyOptions({ autoScale: false, scaleMargins: { ...mainScaleMargins } });
    renderDrawings();
  });

  window.addEventListener('mouseup', () => {
    if (!desktopVerticalPanState) return;
    const didMove = desktopVerticalPanState.moved;
    desktopVerticalPanState = null;
    if (didMove) {
      suppressNextClick = true;
      setTimeout(() => { suppressNextClick = false; }, 60);
    }
  });

  chartContainer.addEventListener('touchstart', e => {
    if (!isMobile() || isDrawMode || dragState || isPaneResizing) return;
    if (e.touches.length === 1) {
      const t = e.touches[0];
      const rect = chartContainer.getBoundingClientRect();
      const hit = hitTestWithDragMode(t.clientX - rect.left, t.clientY - rect.top);
      if (hit && isTargetUnlockedForMobile(hit.target)) return;
      mobileVerticalPanState = { startY: t.clientY, baseTop: mainScaleMargins.top, baseBottom: mainScaleMargins.bottom, movedVertical: false };
    } else {
      mobileVerticalPanState = null;
    }
  }, { passive: true });

  chartContainer.addEventListener('touchmove', e => {
    if (!mobileVerticalPanState || e.touches.length !== 1) return;
    const t = e.touches[0];
    const dy = t.clientY - mobileVerticalPanState.startY;
    if (Math.abs(dy) < 6 && !mobileVerticalPanState.movedVertical) return;
    mobileVerticalPanState.movedVertical = true;
    const h = Math.max(120, chartContainer.clientHeight);
    const deltaRatio = (dy / h) * 0.85;
    mainScaleMargins = {
      top: Math.max(-0.6, Math.min(0.75, Number((mobileVerticalPanState.baseTop + deltaRatio).toFixed(4)))),
      bottom: Math.max(-0.6, Math.min(0.75, Number((mobileVerticalPanState.baseBottom - deltaRatio).toFixed(4))))
    };
    chart.priceScale('right').applyOptions({ autoScale: false, scaleMargins: { ...mainScaleMargins } });
    renderDrawings();
  }, { passive: true });

  chartContainer.addEventListener('touchend', () => { mobileVerticalPanState = null; }, { passive: true });

  function syncAllChartSizes() {
    const w = Math.max(1, chartsWrapper.clientWidth);
    const hasSub = subIndicatorContainer.style.display !== 'none';

    if (customPaneHeights) {
      const mH = Math.max(70, Math.round(customPaneHeights.main));
      const vH = Math.max(45, Math.round(customPaneHeights.vol));
      const sH = hasSub ? Math.max(45, Math.round(customPaneHeights.sub)) : 0;
      chartContainer.style.flex = `0 0 ${mH}px`; chartContainer.style.height = `${mH}px`;
      volumeContainer.style.flex = `0 0 ${vH}px`; volumeContainer.style.height = `${vH}px`;
      if (hasSub) { subIndicatorContainer.style.flex = `0 0 ${sH}px`; subIndicatorContainer.style.height = `${sH}px`; }
      else { subIndicatorContainer.style.flex = '0 0 0px'; subIndicatorContainer.style.height = '0px'; }
      chart.resize(w, mH); volChart.resize(w, vH);
      if (hasSub) subChart.resize(w, sH);
      resizeCanvas();
    } else {
      chartContainer.style.flex = '3.4 1 0'; chartContainer.style.height = '';
      volumeContainer.style.flex = '1 1 0'; volumeContainer.style.height = '';
      if (hasSub) { subIndicatorContainer.style.flex = '1.25 1 0'; subIndicatorContainer.style.height = ''; }
      else { subIndicatorContainer.style.flex = '0 0 0px'; subIndicatorContainer.style.height = '0px'; }
      requestAnimationFrame(() => {
        const mH = Math.max(70, Math.floor(chartContainer.clientHeight));
        const vH = Math.max(45, Math.floor(volumeContainer.clientHeight));
        const sH = hasSub ? Math.max(45, Math.floor(subIndicatorContainer.clientHeight)) : 0;
        chart.resize(w, mH); volChart.resize(w, vH);
        if (hasSub) subChart.resize(w, sH);
        resizeCanvas();
      });
    }
  }

  function setupPaneResizer(resizerEl, topPane, bottomPane) {
    let active = false, startY = 0, startTopH = 0, startBottomH = 0;
    const getPaneKey = el => el === chartContainer ? 'main' : (el === volumeContainer ? 'vol' : 'sub');

    const onStart = clientY => {
      if (bottomPane.style.display === 'none') return;
      const hasSub = subIndicatorContainer.style.display !== 'none';
      customPaneHeights = {
        main: Math.max(70, chartContainer.getBoundingClientRect().height),
        vol: Math.max(45, volumeContainer.getBoundingClientRect().height),
        sub: hasSub ? Math.max(45, subIndicatorContainer.getBoundingClientRect().height) : 0
      };
      active = true; isPaneResizing = true; startY = clientY;
      startTopH = customPaneHeights[getPaneKey(topPane)];
      startBottomH = customPaneHeights[getPaneKey(bottomPane)];
      resizerEl.classList.add('dragging');
      document.body.style.userSelect = 'none'; document.body.style.cursor = 'ns-resize';
      [chart, volChart, subChart].forEach(c => c.applyOptions({ handleScroll: false, handleScale: false }));
    };

    const onMove = clientY => {
      if (!active || !customPaneHeights) return;
      const dy = clientY - startY;
      const minTop = getPaneKey(topPane) === 'main' ? 70 : 45;
      const minBottom = getPaneKey(bottomPane) === 'main' ? 70 : 45;
      const totalH = startTopH + startBottomH;
      const newTopH = Math.max(minTop, Math.min(totalH - minBottom, startTopH + dy));
      customPaneHeights[getPaneKey(topPane)] = newTopH;
      customPaneHeights[getPaneKey(bottomPane)] = totalH - newTopH;
      syncAllChartSizes();
    };

    const onEnd = () => {
      if (!active) return;
      active = false; isPaneResizing = false;
      resizerEl.classList.remove('dragging');
      document.body.style.userSelect = ''; document.body.style.cursor = '';
      [chart, volChart, subChart].forEach(c => c.applyOptions({ handleScroll: true, handleScale: true }));
      syncAllChartSizes();
    };

    resizerEl.addEventListener('mousedown', e => { if (e.button === 0) { e.preventDefault(); onStart(e.clientY); } });
    window.addEventListener('mousemove', e => onMove(e.clientY));
    window.addEventListener('mouseup', onEnd);
    resizerEl.addEventListener('touchstart', e => { if (e.touches.length === 1) { e.preventDefault(); onStart(e.touches[0].clientY); } }, { passive: false });
    window.addEventListener('touchmove', e => { if (active && e.touches.length === 1) { e.preventDefault(); onMove(e.touches[0].clientY); } }, { passive: false });
    window.addEventListener('touchend', onEnd);
  }

  setupPaneResizer(resizerMainVol, chartContainer, volumeContainer);
  setupPaneResizer(resizerVolSub, volumeContainer, subIndicatorContainer);

  function applyResponsiveChartOpts() {
    const mw = getPriceScaleWidth();
    const fs = isMobile() ? 10 : 12;
    syncMobileCycleControls();
    [chart, volChart, subChart].forEach(c => c.applyOptions({ layout: { fontSize: fs }, rightPriceScale: { minimumWidth: mw } }));
    syncAllChartSizes();
  }
  window.addEventListener('resize', applyResponsiveChartOpts);
  syncMobileCycleControls();

  const candleSeries = chart.addCandlestickSeries({
    upColor: COLOR_UP, downColor: COLOR_DOWN, borderUpColor: COLOR_UP, borderDownColor: COLOR_DOWN,
    borderColor: COLOR_FLAT, wickUpColor: COLOR_UP, wickDownColor: COLOR_DOWN, wickColor: COLOR_FLAT,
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
  const zeroRefSeries = subChart.addLineSeries({
    color: 'rgba(149, 152, 161, 0.45)', lineWidth: 1, lineStyle: LightweightCharts.LineStyle.Dashed,
    priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false
  });
  const deductSeries = chart.addLineSeries({
    priceScaleId: 'deduct-scale', color: 'rgba(0,0,0,0)', lineWidth: 0,
    priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false
  });
  chart.priceScale('deduct-scale').applyOptions({ visible: false, scaleMargins: { top: 0.94, bottom: 0 } });

  const MA_CONFIG = [
    { period: 3, color: '#ffffff', label: 'MA3' }, { period: 6, color: '#ffeb3b', label: 'MA6' },
    { period: 18, color: '#00e5ff', label: 'MA18' }, { period: 60, color: '#69f0ae', label: 'MA60' },
    { period: 120, color: '#ff9800', label: 'MA120' }, { period: 240, color: '#e040fb', label: 'MA240' }
  ];
  const maLineSeries = {};
  MA_CONFIG.forEach(cfg => {
    maLineSeries[cfg.period] = chart.addLineSeries({
      color: cfg.color, lineWidth: 1.5, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false
    });
  });

  const bbOpts = {
    color: '#2962ff', lineWidth: 1.5, lineStyle: LightweightCharts.LineStyle.Solid,
    priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false
  };
  const bbUpperSeries = chart.addLineSeries(bbOpts);
  const bbMidSeries = chart.addLineSeries({ ...bbOpts, color: '#ef5350', lineWidth: 1.5 });
  const bbLowerSeries = chart.addLineSeries(bbOpts);

  const VOL_MA_CONFIG = [{ period: 5, color: '#ffeb3b', label: 'MA5' }, { period: 10, color: '#e040fb', label: 'MA10' }];
  const volMaLineSeries = {};
  VOL_MA_CONFIG.forEach(cfg => {
    volMaLineSeries[cfg.period] = volChart.addLineSeries({
      color: cfg.color, lineWidth: 1.5, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false
    });
  });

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

    let snappedPrice = Number(Number(rawPrice).toFixed(2));
    let snapLabel = '';

    if (idx >= 0 && idx < lastCandles.length) {
      const bar = lastCandles[idx];
      const candidates = [
        { key: '開盤', val: bar.open }, { key: '最高', val: bar.high },
        { key: '最低', val: bar.low }, { key: '收盤', val: bar.close }
      ];
      const snapPxTol = isMobile() ? 14 : 9;
      let best = null, bestDist = Infinity;
      candidates.forEach(cand => {
        const cy = candleSeries.priceToCoordinate(cand.val);
        if (cy !== null && cy !== undefined) {
          const dist = Math.abs(point.y - cy);
          if (dist <= snapPxTol && dist < bestDist) { bestDist = dist; best = cand; }
        }
      });
      if (best) { snappedPrice = Number(Number(best.val).toFixed(2)); snapLabel = best.key; }
    }

    const rawLogical = point.x != null ? ts.coordinateToLogical(point.x) : null;
    const logical = (rawLogical !== null && !Number.isNaN(rawLogical))
      ? Number(Number(rawLogical).toFixed(3))
      : (idx >= 0 ? idx : (lastCandles.length - 1));
    const resolvedTime = idx >= 0 ? lastCandles[idx].time : (time ?? logicalToTime(logical) ?? lastCandles.at(-1)?.time ?? null);

    return { logical, time: resolvedTime, price: snappedPrice, snapLabel };
  }

  function snapPriceToCandleOhlc(rawPrice, barIdx = -1, mx = null) {
    const fallback = Number(Number(rawPrice).toFixed(2));
    if (!lastCandles.length || rawPrice == null || Number.isNaN(Number(rawPrice))) {
      return { price: fallback, label: '' };
    }
    const py = candleSeries.priceToCoordinate(Number(rawPrice));
    if (py === null || py === undefined || Number.isNaN(py)) {
      return { price: fallback, label: '' };
    }

    const snapPxTol = isMobile() ? 14 : 9;
    let best = null;
    let bestDist = Infinity;

    const addBarCandidates = bar => {
      if (!bar) return;
      const cands = [
        { key: '開盤', val: bar.open },
        { key: '最高', val: bar.high },
        { key: '最低', val: bar.low },
        { key: '收盤', val: bar.close }
      ];
      cands.forEach(cand => {
        const cy = candleSeries.priceToCoordinate(cand.val);
        if (cy !== null && cy !== undefined && !Number.isNaN(cy)) {
          const dist = Math.abs(py - cy);
          if (dist <= snapPxTol && dist < bestDist) {
            bestDist = dist;
            best = cand;
          }
        }
      });
    };

    if (barIdx >= 0 && barIdx < lastCandles.length) {
      addBarCandidates(lastCandles[barIdx]);
    } else if (mx != null && !Number.isNaN(mx)) {
      const log = chart.timeScale().coordinateToLogical(mx);
      if (log !== null && !Number.isNaN(log)) {
        const approxIdx = Math.max(0, Math.min(lastCandles.length - 1, Math.round(log)));
        addBarCandidates(lastCandles[approxIdx]);
      }
    } else {
      const range = chart.timeScale().getVisibleLogicalRange();
      const start = range ? Math.max(0, Math.floor(range.from)) : 0;
      const end = range ? Math.min(lastCandles.length - 1, Math.ceil(range.to)) : lastCandles.length - 1;
      for (let i = start; i <= end; i++) {
        addBarCandidates(lastCandles[i]);
      }
    }

    if (best) {
      return { price: Number(Number(best.val).toFixed(2)), label: best.key };
    }
    return { price: fallback, label: '' };
  }

  function calcCandleMetrics(bar) {
    const o = Number(bar.open), h = Number(bar.high), l = Number(bar.low), c = Number(bar.close);
    const fmtDec = (n, digits) => Number(n.toFixed(digits)).toFixed(digits);
    const fmtPct = n => `${Number((n * 100).toFixed(2))}%`;
    const bodyPct = o !== 0 ? fmtPct((c - o) / o) : 'X';
    let shadowRatio = 'X';
    const diffCO = c - o, rangeHL = h - l;
    if (diffCO > 0 && rangeHL !== 0) shadowRatio = fmtDec(((h - c) + (o - l)) / rangeHL, 2);
    else if (diffCO < 0 && rangeHL !== 0) shadowRatio = fmtDec(((h - o) + (c - l)) / rangeHL, 2);
    const rangePct = o !== 0 ? fmtPct((h - l) / o) : 'X';
    let upperLowerShadowRatio = 'X';
    if (diffCO > 0) {
      const a = h - c, b = o - l;
      upperLowerShadowRatio = a > b ? (b !== 0 ? fmtDec(a / b, 1) : 'X') : (a !== 0 ? fmtDec(b / a, 1) : 'X');
    } else {
      const a = h - o, b = c - l;
      upperLowerShadowRatio = a > b ? (b !== 0 ? fmtDec(a / b, 1) : 'X') : (a !== 0 ? fmtDec(b / a, 1) : 'X');
    }
    return { bodyPct, shadowRatio, rangePct, upperLowerShadowRatio };
  }

  function calcEMA(values, period) {
    const k = 2 / (period + 1);
    const out = new Array(values.length).fill(null);
    let ema = null;
    for (let i = 0; i < values.length; i++) {
      const v = values[i];
      if (v == null || Number.isNaN(v)) continue;
      ema = ema === null ? v : v * k + ema * (1 - k);
      out[i] = ema;
    }
    return out;
  }

  function calcSMA(values, period) {
    const out = new Array(values.length).fill(null);
    let sum = 0;
    for (let i = 0; i < values.length; i++) {
      sum += values[i];
      if (i >= period) sum -= values[i - period];
      if (i >= period - 1) out[i] = sum / period;
    }
    return out;
  }

  function computeSubIndicators(candles, interval) {
    subDataMap = new Map();
    const isMonth = interval === '1mo', isWeek = interval === '1wk', isMacdPeriod = interval === '1d' || interval === '60m';
    const showTimeOnAxis = interval === '60m';
    kdKSeries.setData([]); kdDSeries.setData([]); bias18Series.setData([]); bias6Series.setData([]);
    macdDifSeries.setData([]); macdDeaSeries.setData([]); macdHistSeries.setData([]); zeroRefSeries.setData([]);

    if (!isMonth && !isWeek && !isMacdPeriod) {
      subIndicatorContainer.style.display = 'none'; resizerVolSub.style.display = 'none';
      volChart.applyOptions({ timeScale: { visible: true, borderColor: '#2a2e39', timeVisible: showTimeOnAxis, tickMarkFormatter: formatAxisTick } });
      syncAllChartSizes(); return;
    }

    subIndicatorContainer.style.display = 'block'; resizerVolSub.style.display = 'block';
    volChart.applyOptions({ timeScale: { visible: false } });
    subChart.applyOptions({ timeScale: { visible: true, borderColor: '#2a2e39', timeVisible: showTimeOnAxis, tickMarkFormatter: formatAxisTick } });
    syncAllChartSizes();
    if (!candles.length) { subLegend.textContent = '附圖指標：無資料'; return; }

    const r2 = n => Number(n.toFixed(2));
    if (isMonth) {
      const kData = [], dData = [];
      let prevK = 50, prevD = 50;
      for (let i = 0; i < candles.length; i++) {
        const start = Math.max(0, i - 8);
        let lowMin = Infinity, highMax = -Infinity;
        for (let j = start; j <= i; j++) {
          if (candles[j].low < lowMin) lowMin = candles[j].low;
          if (candles[j].high > highMax) highMax = candles[j].high;
        }
        const range = highMax - lowMin;
        const rsv = range === 0 ? 50 : ((candles[i].close - lowMin) / range) * 100;
        const kVal = (2 / 3) * prevK + (1 / 3) * rsv;
        const dVal = (2 / 3) * prevD + (1 / 3) * kVal;
        prevK = kVal; prevD = dVal;
        const t = candles[i].time;
        kData.push({ time: t, value: r2(kVal) }); dData.push({ time: t, value: r2(dVal) });
        subDataMap.set(t, { mode: 'kd', k: r2(kVal), d: r2(dVal), anchor: r2(kVal) });
      }
      kdKSeries.setData(kData); kdDSeries.setData(dData);
    } else if (isWeek) {
      const closes = candles.map(c => c.close);
      const ma18 = calcSMA(closes, 18), ma6 = calcSMA(closes, 6);
      const b18Data = [], b6Data = [], zeroData = [];
      for (let i = 0; i < candles.length; i++) {
        const t = candles[i].time, c = closes[i];
        const v18 = ma18[i] ? r2(((c - ma18[i]) / ma18[i]) * 100) : null;
        const v6 = ma6[i] ? r2(((c - ma6[i]) / ma6[i]) * 100) : null;
        if (v18 !== null) b18Data.push({ time: t, value: v18 });
        if (v6 !== null) b6Data.push({ time: t, value: v6 });
        zeroData.push({ time: t, value: 0 });
        subDataMap.set(t, { mode: 'bias', bias18: v18, bias6: v6, anchor: v6 ?? v18 ?? 0 });
      }
      bias18Series.setData(b18Data); bias6Series.setData(b6Data); zeroRefSeries.setData(zeroData);
    } else if (isMacdPeriod) {
      const closes = candles.map(c => c.close);
      const ema12 = calcEMA(closes, 12), ema26 = calcEMA(closes, 26);
      const difArr = closes.map((_, i) => (ema12[i] !== null && ema26[i] !== null) ? ema12[i] - ema26[i] : null);
      const deaArr = calcEMA(difArr, 9);
      const difData = [], deaData = [], histData = [], zeroData = [];
      for (let i = 0; i < candles.length; i++) {
        const t = candles[i].time, dif = difArr[i], dea = deaArr[i];
        const osc = (dif !== null && dea !== null) ? (dif - dea) : null;
        if (dif !== null) difData.push({ time: t, value: r2(dif) });
        if (dea !== null) deaData.push({ time: t, value: r2(dea) });
        if (osc !== null) histData.push({ time: t, value: r2(osc), color: osc >= 0 ? 'rgba(38, 166, 154, 0.75)' : 'rgba(239, 83, 80, 0.75)' });
        zeroData.push({ time: t, value: 0 });
        subDataMap.set(t, { mode: 'macd', dif: dif !== null ? r2(dif) : null, dea: dea !== null ? r2(dea) : null, osc: osc !== null ? r2(osc) : null, anchor: dif !== null ? r2(dif) : 0 });
      }
      macdDifSeries.setData(difData); macdDeaSeries.setData(deaData); macdHistSeries.setData(histData); zeroRefSeries.setData(zeroData);
    }
    if (candles.length) updateSubLegend(candles.at(-1).time);
  }

  function updateSubLegend(time) {
    const info = subDataMap.get(time);
    if (!info) { subLegend.textContent = '附圖指標'; return; }
    if (info.mode === 'kd') {
      subLegend.innerHTML = `<strong style="color:#fff">KD(9,3,3)</strong>  <span style="color:#ffeb3b">K:${info.k}</span>  <span style="color:#00e5ff">D:${info.d}</span>`;
    } else if (info.mode === 'bias') {
      subLegend.innerHTML = `<strong style="color:#fff">18-6乖離(18,6)</strong>  <span style="color:#ff9800">乖離18:${info.bias18 !== null ? info.bias18 + '%' : '--'}</span>  <span style="color:#69f0ae">乖離6:${info.bias6 !== null ? info.bias6 + '%' : '--'}</span>`;
    } else if (info.mode === 'macd') {
      const oscColor = (info.osc ?? 0) >= 0 ? '#26a69a' : '#ef5350';
      subLegend.innerHTML = `<strong style="color:#fff">MACD(12,26,9)</strong>  <span style="color:#ffffff">DIF:${info.dif ?? '--'}</span>  <span style="color:#ffeb3b">MACD:${info.dea ?? '--'}</span>  <span style="color:${oscColor}">OSC:${info.osc ?? '--'}</span>`;
    }
  }

  function moveCrosshairToBarClose(idx) {
    if (!lastCandles.length) return;
    const clamped = Math.max(0, Math.min(lastCandles.length - 1, idx));
    keyboardBarIndex = clamped;
    const bar = lastCandles[clamped];
    const logicalRange = chart.timeScale().getVisibleLogicalRange();
    if (logicalRange) {
      if (clamped < logicalRange.from + 1) {
        const span = logicalRange.to - logicalRange.from;
        const newFrom = Math.max(0, clamped - 1);
        chart.timeScale().setVisibleLogicalRange({ from: newFrom, to: newFrom + span });
      } else if (clamped > logicalRange.to - 1) {
        const span = logicalRange.to - logicalRange.from;
        const newTo = Math.min(lastCandles.length - 1, clamped + 1);
        chart.timeScale().setVisibleLogicalRange({ from: Math.max(0, newTo - span), to: newTo });
      }
    }
    syncingCross = true;
    chart.setCrosshairPosition(bar.close, bar.time, candleSeries);
    volChart.setCrosshairPosition(bar.volume, bar.time, volumeSeries);
    if (subIndicatorContainer.style.display !== 'none') {
      const subInfo = subDataMap.get(bar.time);
      const anchorSeries = currentInterval === '1mo' ? kdKSeries : (currentInterval === '1wk' ? bias6Series : macdDifSeries);
      subChart.setCrosshairPosition(subInfo ? subInfo.anchor : 0, bar.time, anchorSeries);
    }
    syncingCross = false;
    activeSnapLabel = '收盤';
    updateLegends(bar); updateSubLegend(bar.time);
    if (isDrawMode && pendingPoint) {
      hoverPoint = { logical: clamped, time: bar.time, price: bar.close };
      renderDrawings();
    }
  }

  function getActiveColor() { return customColorInput.value || colorSelect.value || '#2962ff'; }
  function getRatios() {
    const parsed = rectRatiosInput.value.split(/[,，\s]+/).map(s => Number(s.trim())).filter(n => !isNaN(n));
    return parsed.length ? parsed : [0.333, 0.5, 0.6667];
  }

  function resizeCanvas() {
    const rect = chartContainer.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const w = Math.max(1, Math.floor(rect.width));
    const h = Math.max(1, Math.floor(rect.height));
    if (drawCanvas.width !== w * dpr || drawCanvas.height !== h * dpr) {
      drawCanvas.width = w * dpr; drawCanvas.height = h * dpr;
    }
    drawCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (vlineOverlayCanvas && vlineOverlayCtx && chartsWrapper) {
      const wrapRect = chartsWrapper.getBoundingClientRect();
      const vw = Math.max(1, Math.floor(wrapRect.width));
      const vh = Math.max(1, Math.floor(wrapRect.height));
      if (vlineOverlayCanvas.width !== vw * dpr || vlineOverlayCanvas.height !== vh * dpr) {
        vlineOverlayCanvas.width = vw * dpr; vlineOverlayCanvas.height = vh * dpr;
      }
      vlineOverlayCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    scheduleRenderDrawings();
  }

  new ResizeObserver(() => {
    if (!isPaneResizing) syncAllChartSizes();
  }).observe(chartsWrapper);

  function findCandleIndexByTime(time) {
    if (!lastCandles.length || time == null) return -1;
    const exactIdx = lastCandles.findIndex(c => c.time === time);
    if (exactIdx !== -1) return exactIdx;
    const targetSec = toUnixSec(time);
    if (targetSec == null) return -1;
    const exactSecIdx = lastCandles.findIndex(c => toUnixSec(c.time) === targetSec);
    if (exactSecIdx !== -1) return exactSecIdx;
    return findClosestBarIndexByTime(lastCandles, targetSec);
  }

  function logicalToTime(logical) {
    if (!lastCandles.length || logical == null || Number.isNaN(Number(logical))) return null;
    const idx = Math.max(0, Math.min(lastCandles.length - 1, Math.round(Number(logical))));
    return lastCandles[idx]?.time ?? null;
  }

  function resolveEffectiveLogical(pt) {
    if (!pt) return null;
    if (pt.time != null && lastCandles.length) {
      const idx = findCandleIndexByTime(pt.time);
      if (idx !== -1) {
        const ptSec = toUnixSec(pt.time);
        const baseSec = toUnixSec(lastCandles[idx]?.time);
        const nextSec = toUnixSec(lastCandles[idx + 1]?.time);
        if (ptSec != null && baseSec != null && nextSec != null && nextSec > baseSec && ptSec > baseSec && ptSec < nextSec) {
          const frac = (ptSec - baseSec) / (nextSec - baseSec);
          return Number((idx + frac).toFixed(3));
        }
        return idx;
      }
    }
    if (pt.logical != null && !Number.isNaN(Number(pt.logical))) {
      return Number(Number(pt.logical).toFixed(3));
    }
    return null;
  }

  function syncPointsWithCandles() {
    if (!lastCandles.length) return;
    const syncPt = pt => {
      if (!pt) return pt;
      if (pt.time != null) {
        const idx = findCandleIndexByTime(pt.time);
        if (idx !== -1) {
          const eff = resolveEffectiveLogical(pt);
          return { ...pt, logical: eff !== null ? eff : idx };
        }
      }
      if (pt.logical != null && !Number.isNaN(Number(pt.logical))) {
        const clampedIdx = Math.max(0, Math.min(lastCandles.length - 1, Math.round(Number(pt.logical))));
        return { ...pt, time: lastCandles[clampedIdx]?.time ?? pt.time };
      }
      return pt;
    };
    cloudShapes.forEach(s => {
      if (s.p1) s.p1 = syncPt(s.p1);
      if (s.p2) s.p2 = syncPt(s.p2);
      if (s.labelPos) s.labelPos = syncPt(s.labelPos);
      if (s.p1LabelPos) s.p1LabelPos = syncPt(s.p1LabelPos);
      if (s.p2LabelPos) s.p2LabelPos = syncPt(s.p2LabelPos);
      if (s.midPricePos) s.midPricePos = syncPt(s.midPricePos);
      if (Array.isArray(s.ratioConfigs)) {
        s.ratioConfigs.forEach(cfg => {
          if (cfg?.labelPos) cfg.labelPos = syncPt(cfg.labelPos);
        });
      }
    });
    ['high', 'low', 'current'].forEach(k => {
      if (markerLabelsState?.[k]?.pos) {
        markerLabelsState[k].pos = syncPt(markerLabelsState[k].pos);
      }
    });
  }

  function pointToPixel(pt) {
    if (!pt || !lastCandles.length) return null;
    const ts = chart.timeScale();
    const effLogical = resolveEffectiveLogical(pt);
    let x = null;
    if (effLogical !== null && !Number.isNaN(effLogical)) {
      x = ts.logicalToCoordinate(effLogical);
    }
    const y = candleSeries.priceToCoordinate(Number(pt.price));
    if (x === null || x === undefined || Number.isNaN(x) || y === null || y === undefined || Number.isNaN(y)) return null;
    return { x, y };
  }

  function pixelToPoint(x, y) {
    const ts = chart.timeScale();
    const logical = ts.coordinateToLogical(x);
    const price = candleSeries.coordinateToPrice(y);
    if (logical === null || logical === undefined || Number.isNaN(logical) || price === null || price === undefined || Number.isNaN(price)) return null;
    const roundedIdx = Math.round(logical);
    const bar = (roundedIdx >= 0 && roundedIdx < lastCandles.length) ? lastCandles[roundedIdx] : null;
    return {
      logical: Number(Number(logical).toFixed(3)),
      time: bar ? bar.time : logicalToTime(logical),
      price: Number(Number(price).toFixed(2))
    };
  }

  function distToSegment(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1, dy = y2 - y1, lenSq = dx * dx + dy * dy;
    if (lenSq === 0) return Math.hypot(px - x1, py - y1);
    let t = ((px - x1) * dx + (py - y1) * dy) / lenSq;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  }

  function hitTestWithDragMode(mx, my) {
    const handleTol = isMobile() ? 14 : 9;
    const lineTol = isMobile() ? 12 : 8;
    const plotW = chartContainer.clientWidth - getPriceScaleWidth();
    if (mx < 0 || mx > plotW) return null;

    for (let k = lastRenderedVlineDateRects.length - 1; k >= 0; k--) {
      const vr = lastRenderedVlineDateRects[k];
      if (vr && mx >= vr.x - 4 && mx <= vr.x + vr.w + 4 && my >= vr.y - 4 && my <= vr.y + vr.h + 4) {
        return { target: { kind: 'shape', index: vr.shapeIndex }, mode: 'move' };
      }
    }

    for (let i = cloudShapes.length - 1; i >= 0; i--) {
      const s = cloudShapes[i];
      if (s.type === 'rect') {
        const items = getRectRatioItems(s);
        for (let k = items.length - 1; k >= 0; k--) {
          const it = items[k]; const lr = it.labelRect;
          if (it.showLabel && lr && mx >= lr.x - 4 && mx <= lr.x + lr.w + 4 && my >= lr.y - 4 && my <= lr.y + lr.h + 4) {
            return { target: { kind: 'shape', index: i, subPart: 'ratioLabel', ratioIdx: it.ratioIdx }, mode: 'ratioLabel' };
          }
        }
      }
      if (s.type === 'box' && hasBoxMidPrice(s)) {
        const geo = getBoxMidGeometry(s); const lr = geo?.labelRect;
        if (lr && mx >= lr.x - 4 && mx <= lr.x + lr.w + 4 && my >= lr.y - 4 && my <= lr.y + lr.h + 4) {
          return { target: { kind: 'shape', index: i, subPart: 'midPrice' }, mode: 'midPrice' };
        }
      }
      if (s.type === 'measure') {
        const box = getMeasureLabelBoxRect(s);
        if (box && mx >= box.x - 4 && mx <= box.x + box.w + 4 && my >= box.y - 4 && my <= box.y + box.h + 4) {
          return { target: { kind: 'shape', index: i, subPart: 'measureLabel' }, mode: 'label' };
        }
      }
      const priceBoxes = getShapePriceLabelBoxes(s);
      for (let b = priceBoxes.length - 1; b >= 0; b--) {
        const sb = priceBoxes[b]; const r = sb.rect;
        if (r && mx >= r.x - 4 && mx <= r.x + r.w + 4 && my >= r.y - 4 && my <= r.y + r.h + 4) {
          return { target: { kind: 'shape', index: i, subPart: sb.subPart }, mode: sb.subPart };
        }
      }
    }

    for (const mKey of ['current', 'high', 'low']) {
      const mr = lastRenderedMarkerRects[mKey];
      if (mr && mx >= mr.x - 4 && mx <= mr.x + mr.w + 4 && my >= mr.y - 4 && my <= mr.y + mr.h + 4) {
        return { target: { kind: 'marker', markerKey: mKey }, mode: `marker_${mKey}` };
      }
    }

    for (let i = cloudShapes.length - 1; i >= 0; i--) {
      const s = cloudShapes[i];
      if (s.type === 'box' && hasBoxMidLine(s)) {
        const geo = getBoxMidGeometry(s);
        if (geo && Math.abs(my - geo.midY) <= lineTol && mx >= geo.left && mx <= geo.right) {
          return { target: { kind: 'shape', index: i, subPart: 'midLine' }, mode: 'midLine' };
        }
      }
      if (s.type === 'rect') {
        const items = getRectRatioItems(s);
        for (let k = items.length - 1; k >= 0; k--) {
          const it = items[k];
          if (it.showLine && it.py !== null && Math.abs(my - it.py) <= lineTol && mx >= it.left && mx <= it.right) {
            return { target: { kind: 'shape', index: i, subPart: 'ratioLine', ratioIdx: it.ratioIdx }, mode: 'ratioLine' };
          }
        }
      }
    }

    if (selectedTarget?.kind === 'shape' && !selectedTarget.subPart) {
      const idx = selectedTarget.index; const s = cloudShapes[idx];
      if (s) {
        if (s.type === 'trend' || s.type === 'ray' || s.type === 'ellipse' || s.type === 'measure') {
          const p1 = pointToPixel(s.p1), p2 = pointToPixel(s.p2);
          if (p1 && Math.hypot(mx - p1.x, my - p1.y) <= handleTol) return { target: { kind: 'shape', index: idx }, mode: 'p1' };
          if (p2 && Math.hypot(mx - p2.x, my - p2.y) <= handleTol) return { target: { kind: 'shape', index: idx }, mode: 'p2' };
        }
        if (s.type === 'rect' || s.type === 'box' || s.type === 'textBox') {
          const p1 = pointToPixel(s.p1), p2 = pointToPixel(s.p2);
          if (p1 && Math.hypot(mx - p1.x, my - p1.y) <= handleTol) return { target: { kind: 'shape', index: idx }, mode: 'p1' };
          if (p2 && Math.hypot(mx - p2.x, my - p2.y) <= handleTol) return { target: { kind: 'shape', index: idx }, mode: 'p2' };
          if (p1 && p2) {
            const left = Math.min(p1.x, p2.x), right = Math.max(p1.x, p2.x);
            const top = Math.min(p1.y, p2.y), bottom = Math.max(p1.y, p2.y);
            if (Math.abs(my - top) <= lineTol && mx >= left && mx <= right) return { target: { kind: 'shape', index: idx }, mode: 'top' };
            if (Math.abs(my - bottom) <= lineTol && mx >= left && mx <= right) return { target: { kind: 'shape', index: idx }, mode: 'bottom' };
            if (Math.abs(mx - left) <= lineTol && my >= top && my <= bottom) return { target: { kind: 'shape', index: idx }, mode: 'left' };
            if (Math.abs(mx - right) <= lineTol && my >= top && my <= bottom) return { target: { kind: 'shape', index: idx }, mode: 'right' };
          }
        }
      }
    }

    for (let i = cloudShapes.length - 1; i >= 0; i--) {
      const s = cloudShapes[i];
      if (s.type === 'vline') {
        const p1 = pointToPixel(s.p1);
        if (p1 && Math.abs(mx - p1.x) <= lineTol) return { target: { kind: 'shape', index: i }, mode: 'move' };
      } else if (s.type === 'trend' || s.type === 'ray' || s.type === 'measure') {
        const p1 = pointToPixel(s.p1), p2 = pointToPixel(s.p2);
        if (p1 && p2) {
          let segStartX = p1.x, segStartY = p1.y, segEndX = p2.x, segEndY = p2.y;
          if (s.type === 'ray' && (Math.abs(p2.x - p1.x) > 0.5 || Math.abs(p2.y - p1.y) > 0.5)) {
            if (Math.abs(p2.x - p1.x) > 0.5) {
              const slope = (p2.y - p1.y) / (p2.x - p1.x);
              segStartX = 0; segStartY = p1.y + slope * (0 - p1.x);
              segEndX = plotW; segEndY = p1.y + slope * (plotW - p1.x);
            } else {
              const h = chartContainer.clientHeight;
              segStartX = p1.x; segStartY = 0; segEndX = p1.x; segEndY = h;
            }
          }
          if (distToSegment(mx, my, segStartX, segStartY, segEndX, segEndY) <= lineTol) return { target: { kind: 'shape', index: i }, mode: 'move' };
        }
      } else if (s.type === 'ellipse') {
        const p1 = pointToPixel(s.p1), p2 = pointToPixel(s.p2);
        if (p1 && p2) {
          const cx = (p1.x + p2.x) / 2, cy = (p1.y + p2.y) / 2;
          const rx = Math.max(4, Math.abs(p2.x - p1.x) / 2), ry = Math.max(4, Math.abs(p2.y - p1.y) / 2);
          if (((mx - cx) ** 2) / (rx ** 2) + ((my - cy) ** 2) / (ry ** 2) <= 1.25) return { target: { kind: 'shape', index: i }, mode: 'move' };
        }
      } else if (s.type === 'rect' || s.type === 'box' || s.type === 'textBox') {
        const p1 = pointToPixel(s.p1), p2 = pointToPixel(s.p2);
        if (p1 && p2) {
          const left = Math.min(p1.x, p2.x), right = Math.max(p1.x, p2.x), top = Math.min(p1.y, p2.y), bottom = Math.max(p1.y, p2.y);
          if (mx >= left - lineTol && mx <= right + lineTol && my >= top - lineTol && my <= bottom + lineTol) return { target: { kind: 'shape', index: i }, mode: 'move' };
        }
      }
    }

    for (let i = cloudLines.length - 1; i >= 0; i--) {
      const ly = candleSeries.priceToCoordinate(cloudLines[i].price);
      if (ly !== null && Math.abs(my - ly) <= lineTol) return { target: { kind: 'line', index: i }, mode: 'move' };
    }
    return null;
  }

  function getTargetKey(target) {
    if (!target) return '';
    if (target.kind === 'marker') return `marker:${target.markerKey}`;
    return `${target.kind}:${target.index}:${target.subPart || ''}:${target.ratioIdx ?? ''}`;
  }

  function isTargetUnlockedForMobile(target) {
    if (!isMobile()) return true;
    return Boolean(target && mobileArmedTarget && getTargetKey(target) === getTargetKey(mobileArmedTarget));
  }

  function isSameTarget(a, b) {
    if (!a || !b || a.kind !== b.kind) return false;
    if (a.kind === 'marker') return a.markerKey === b.markerKey;
    if (a.index !== b.index) return false;
    return (a.subPart || null) === (b.subPart || null) && (a.ratioIdx ?? null) === (b.ratioIdx ?? null);
  }

  function isSameShapeOrLine(a, b) {
    return a && b && a.kind === b.kind && a.kind !== 'marker' && a.index === b.index;
  }

  function drawTag(text, x, y, color, align = 'left', isMovableBadge = false, isHighlighted = false, ctx = drawCtx, bgAlpha = null) {
    ctx.save();
    ctx.font = isMobile() ? 'bold 10px sans-serif' : 'bold 11px sans-serif';
    const padX = isMovableBadge ? 6 : 5;
    const h = isMovableBadge ? 17 : 15;
    const w = ctx.measureText(text).width + padX * 2;
    const rawDrawX = align === 'right' ? x - w : (align === 'center' ? x - w / 2 : x);
    const plotW = Math.max(20, (ctx === drawCtx ? (chartContainer.clientWidth - getPriceScaleWidth()) : (chartsWrapper ? chartsWrapper.clientWidth - getPriceScaleWidth() : chartContainer.clientWidth)));
    const minDrawX = 2;
    const maxDrawX = Math.max(minDrawX, plotW - w - 2);
    const drawX = isMovableBadge ? Math.max(minDrawX, Math.min(maxDrawX, rawDrawX)) : rawDrawX;
    const fillAlpha = bgAlpha !== null ? bgAlpha : 1;
    ctx.fillStyle = `rgba(24, 30, 46, ${fillAlpha})`;
    ctx.fillRect(drawX, y - h / 2, w, h);
    ctx.strokeStyle = color;
    ctx.lineWidth = isHighlighted ? 1.8 : 1;
    ctx.strokeRect(drawX, y - h / 2, w, h);
    ctx.fillStyle = isMovableBadge ? '#ffffff' : color;
    ctx.textBaseline = 'middle';
    ctx.fillText(text, drawX + padX, y);
    ctx.restore();
    return { x: drawX, y: y - h / 2, w, h, centerX: drawX + w / 2, centerY: y };
  }

  function drawHandle(pt, color) {
    if (!pt) return;
    drawCtx.save();
    drawCtx.beginPath();
    drawCtx.arc(pt.x, pt.y, isMobile() ? 6.5 : 5.5, 0, Math.PI * 2);
    drawCtx.fillStyle = '#ffffff'; drawCtx.fill();
    drawCtx.lineWidth = 2.2; drawCtx.strokeStyle = color; drawCtx.stroke();
    drawCtx.restore();
  }

  function renderVerticalLinesOverlay() {
    lastRenderedVlineDateRects = [];
    if (!vlineOverlayCanvas || !vlineOverlayCtx || !chartsWrapper || !chartContainer) return;
    const wrapRect = chartsWrapper.getBoundingClientRect();
    const mainRect = chartContainer.getBoundingClientRect();
    const totalW = wrapRect.width, totalH = wrapRect.height;
    const plotW = Math.max(0, totalW - getPriceScaleWidth());

    vlineOverlayCtx.clearRect(0, 0, totalW, totalH);
    if (!lastCandles.length || totalH <= 0) return;

    const mainTopInWrap = Math.max(0, mainRect.top - wrapRect.top);
    const mainOffsetY = mainRect.top - wrapRect.top;

    let legendBox = null;
    if (ohlcLegend) {
      const lr = ohlcLegend.getBoundingClientRect();
      if (lr.width > 4 && lr.height > 4) {
        legendBox = {
          left: lr.left - wrapRect.left,
          right: lr.right - wrapRect.left,
          bottom: lr.bottom - wrapRect.top
        };
      }
    }

    const hasSub = subIndicatorContainer.style.display !== 'none';
    const bottomChartEl = hasSub ? subIndicatorContainer : volumeContainer;
    const bottomChartApi = hasSub ? subChart : volChart;
    const bottomRect = bottomChartEl.getBoundingClientRect();
    const timeAxisH = Math.max(20, Math.round(bottomChartApi.timeScale().height?.() || 26));
    const bottomPanePlotBottom = Math.max(mainTopInWrap + 20, Math.min(totalH - 4, (bottomRect.bottom - wrapRect.top) - timeAxisH));
    const tagH = 17, dateLabelCenterY = bottomPanePlotBottom - tagH / 2 + 4;

    vlineOverlayCtx.save();
    vlineOverlayCtx.beginPath();
    vlineOverlayCtx.rect(0, mainTopInWrap, plotW, Math.max(0, bottomPanePlotBottom + 6 - mainTopInWrap));
    vlineOverlayCtx.clip();

    const drawVlineItem = (shape, shapeIndex, isPreview, isHighlighted) => {
      const p1 = pointToPixel(shape.p1);
      if (!p1) return;
      const color = shape.color || '#2962ff';
      const baseWidth = Math.max(1, Math.min(6, Number(shape.lineWidth) || 2));

      let lineStartY = mainTopInWrap;
      if (legendBox && p1.x >= legendBox.left && p1.x <= legendBox.right) {
        lineStartY = Math.max(mainTopInWrap, legendBox.bottom);
      }

      vlineOverlayCtx.save();
      vlineOverlayCtx.strokeStyle = color;
      vlineOverlayCtx.lineWidth = isHighlighted ? Math.min(7.5, baseWidth + 1.5) : baseWidth;
      vlineOverlayCtx.setLineDash(isPreview ? [5, 4] : []);
      if (isHighlighted) { vlineOverlayCtx.shadowColor = color; vlineOverlayCtx.shadowBlur = 8; }
      vlineOverlayCtx.beginPath();
      vlineOverlayCtx.moveTo(p1.x, lineStartY);
      vlineOverlayCtx.lineTo(p1.x, bottomPanePlotBottom);
      vlineOverlayCtx.stroke();
      vlineOverlayCtx.restore();

      const resolvedTime = shape.p1?.time ?? logicalToTime(shape.p1?.logical);
      const dateText = resolvedTime ? formatMmDd(resolvedTime) : `idx:${Math.round(shape.p1?.logical ?? 0)}`;
      const rect = drawTag(dateText, p1.x, dateLabelCenterY, color, 'center', true, isHighlighted, vlineOverlayCtx, 1);
      if (!isPreview && shapeIndex != null) {
        lastRenderedVlineDateRects.push({ ...rect, y: rect.y - mainOffsetY, centerY: rect.centerY - mainOffsetY, shapeIndex });
      }
    };

    cloudShapes.forEach((s, idx) => {
      if (s.type !== 'vline') return;
      const selMatch = selectedTarget && selectedTarget.kind === 'shape' && selectedTarget.index === idx;
      const hovMatch = hoveredTarget && hoveredTarget.kind === 'shape' && hoveredTarget.index === idx;
      drawVlineItem(s, idx, false, Boolean(selMatch || hovMatch));
    });

    if (isDrawMode && pendingPoint && hoverPoint && drawToolSelect.value === 'vline') {
      drawVlineItem({ type: 'vline', p1: hoverPoint, color: getActiveColor(), lineWidth: getActiveLineWidth() }, null, true, false);
    }
    vlineOverlayCtx.restore();
  }

  function drawSingleShape(shape, isPreview = false, highlightState = {}) {
    if (shape.type === 'vline') return;
    const isShapeHighlighted = Boolean(highlightState.shape);
    const isMidPriceHighlighted = Boolean(highlightState.midPrice);
    const isMidLineHighlighted = Boolean(highlightState.midLine);
    const hlSubParts = highlightState.subParts || new Set();
    const hlRatioLineSet = highlightState.ratioLines || new Set();
    const hlRatioLabelSet = highlightState.ratioLabels || new Set();
    const color = shape.color || '#2962ff';
    const baseWidth = Math.max(1, Math.min(6, Number(shape.lineWidth) || 2));
    const w = chartContainer.clientWidth - getPriceScaleWidth();
    const h = chartContainer.clientHeight;
    drawCtx.save();
    drawCtx.beginPath();
    drawCtx.rect(0, 0, Math.max(0, w), h);
    drawCtx.clip();

    drawCtx.strokeStyle = color;
    drawCtx.lineWidth = isShapeHighlighted ? Math.min(7.5, baseWidth + 1.5) : baseWidth;
    if (isShapeHighlighted) { drawCtx.shadowColor = color; drawCtx.shadowBlur = 8; }
    drawCtx.setLineDash(isPreview ? [5, 4] : []);

    if (shape.type === 'trend' || shape.type === 'ray') {
      const p1 = pointToPixel(shape.p1), p2 = pointToPixel(shape.p2);
      if (p1 && p2) {
        let startX = p1.x, startY = p1.y, endX = p2.x, endY = p2.y;
        if (shape.type === 'ray' && (Math.abs(p2.x - p1.x) > 0.5 || Math.abs(p2.y - p1.y) > 0.5)) {
          if (Math.abs(p2.x - p1.x) > 0.5) {
            const slope = (p2.y - p1.y) / (p2.x - p1.x);
            startX = 0; startY = p1.y + slope * (0 - p1.x);
            endX = w; endY = p1.y + slope * (w - p1.x);
          } else {
            startX = p1.x; startY = 0; endX = p1.x; endY = h;
          }
        }
        drawCtx.beginPath(); drawCtx.moveTo(startX, startY); drawCtx.lineTo(endX, endY); drawCtx.stroke();
        drawCtx.setLineDash([]); drawCtx.shadowBlur = 0;
        [p1, p2].forEach(pt => {
          drawCtx.beginPath(); drawCtx.arc(pt.x, pt.y, isShapeHighlighted ? 5.5 : Math.max(3.5, baseWidth + 1.5), 0, Math.PI * 2);
          drawCtx.fillStyle = isShapeHighlighted ? '#fff' : color; drawCtx.fill();
          if (isShapeHighlighted) { drawCtx.strokeStyle = color; drawCtx.lineWidth = 2.2; drawCtx.stroke(); }
        });
        getShapePriceLabelBoxes(shape).forEach(b => {
          drawTag(b.text, b.rect.centerX, b.rect.centerY, color, 'center', true, isShapeHighlighted || hlSubParts.has(b.subPart));
        });
      }
    } else if (shape.type === 'measure') {
      const p1 = pointToPixel(shape.p1), p2 = pointToPixel(shape.p2);
      if (p1 && p2) {
        drawCtx.save(); drawCtx.setLineDash(isPreview ? [5, 4] : [6, 3]);
        drawCtx.beginPath(); drawCtx.moveTo(p1.x, p1.y); drawCtx.lineTo(p2.x, p2.y); drawCtx.stroke(); drawCtx.restore();
        drawCtx.setLineDash([]); drawCtx.shadowBlur = 0;
        [p1, p2].forEach(pt => {
          drawCtx.beginPath(); drawCtx.arc(pt.x, pt.y, isShapeHighlighted ? 5.5 : Math.max(3.5, baseWidth + 1.5), 0, Math.PI * 2);
          drawCtx.fillStyle = isShapeHighlighted ? '#fff' : color; drawCtx.fill();
          if (isShapeHighlighted) { drawCtx.strokeStyle = color; drawCtx.lineWidth = 2.2; drawCtx.stroke(); }
        });
        const stats = calcStartToTargetStats(shape.p1, shape.p2);
        const summaryLabel = `${stats.pctDisplay} | 差 ${stats.diffStr}`;
        const labelBox = getMeasureLabelBoxRect(shape);
        if (labelBox) {
          drawTag(summaryLabel, labelBox.centerX, labelBox.centerY, color, 'center', true, isShapeHighlighted || hlSubParts.has('measureLabel'));
        }
        getShapePriceLabelBoxes(shape).forEach(b => {
          drawTag(b.text, b.rect.centerX, b.rect.centerY, color, 'center', true, isShapeHighlighted || hlSubParts.has(b.subPart));
        });
        if (isShapeHighlighted) { drawHandle(p1, color); drawHandle(p2, color); }
      }
    } else if (shape.type === 'ellipse') {
      const p1 = pointToPixel(shape.p1), p2 = pointToPixel(shape.p2);
      if (p1 && p2) {
        const cx = (p1.x + p2.x) / 2, cy = (p1.y + p2.y) / 2;
        const rx = Math.max(1, Math.abs(p2.x - p1.x) / 2), ry = Math.max(1, Math.abs(p2.y - p1.y) / 2);
        drawCtx.beginPath(); drawCtx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        drawCtx.fillStyle = color + (isShapeHighlighted ? '38' : '22'); drawCtx.fill(); drawCtx.stroke();
        drawCtx.shadowBlur = 0;
        if (isShapeHighlighted) { drawHandle(p1, color); drawHandle(p2, color); }
      }
    } else if (shape.type === 'box') {
      const p1 = pointToPixel(shape.p1), p2 = pointToPixel(shape.p2);
      if (p1 && p2) {
        const left = Math.min(p1.x, p2.x), right = Math.max(p1.x, p2.x), top = Math.min(p1.y, p2.y), bottom = Math.max(p1.y, p2.y);
        const midY = (top + bottom) / 2;
        drawCtx.fillStyle = color + (isShapeHighlighted ? '2e' : '16');
        drawCtx.fillRect(left, top, right - left, bottom - top);
        drawCtx.strokeRect(left, top, right - left, bottom - top);
        drawCtx.setLineDash([]); drawCtx.shadowBlur = 0;
        const dotR = isShapeHighlighted ? 4.8 : Math.max(3.5, baseWidth + 1.5);
        [{ x: left, y: midY }, { x: right, y: midY }].forEach(pt => {
          drawCtx.beginPath(); drawCtx.arc(pt.x, pt.y, dotR, 0, Math.PI * 2);
          drawCtx.fillStyle = isShapeHighlighted ? '#ffffff' : color; drawCtx.fill();
          if (isShapeHighlighted) { drawCtx.strokeStyle = color; drawCtx.lineWidth = 2; drawCtx.stroke(); }
        });
        const geo = getBoxMidGeometry(shape);
        if (geo) {
          const midColor = getBoxMidLineColor(shape);
          if (geo.showLine) {
            drawCtx.save(); drawCtx.beginPath(); drawCtx.setLineDash([]); drawCtx.strokeStyle = midColor;
            drawCtx.lineWidth = (isShapeHighlighted || isMidLineHighlighted) ? Math.min(7, Math.max(2.2, baseWidth + 0.5)) : Math.max(1.5, baseWidth - 0.5);
            if (isMidLineHighlighted) { drawCtx.shadowColor = midColor; drawCtx.shadowBlur = 6; }
            drawCtx.moveTo(left, midY); drawCtx.lineTo(right, midY); drawCtx.stroke(); drawCtx.restore();
          }
          if (geo.showPrice && geo.labelRect && geo.labelText) {
            drawTag(geo.labelText, geo.labelRect.centerX, geo.labelRect.centerY, midColor, 'center', true, isMidPriceHighlighted || isShapeHighlighted);
          }
        }
      }
    } else if (shape.type === 'rect') {
      const p1 = pointToPixel(shape.p1), p2 = pointToPixel(shape.p2);
      if (p1 && p2) {
        const left = Math.min(p1.x, p2.x), right = Math.max(p1.x, p2.x), top = Math.min(p1.y, p2.y), bottom = Math.max(p1.y, p2.y);
        drawCtx.fillStyle = color + (isShapeHighlighted ? '30' : '18');
        drawCtx.fillRect(left, top, right - left, bottom - top);
        drawCtx.strokeRect(left, top, right - left, bottom - top);
        drawCtx.setLineDash([]); drawCtx.shadowBlur = 0;
        getShapePriceLabelBoxes(shape).forEach(b => {
          drawTag(b.text, b.rect.centerX, b.rect.centerY, color, 'center', true, isShapeHighlighted || hlSubParts.has(b.subPart));
        });
        getRectRatioItems(shape).forEach(it => {
          const isLineHl = isShapeHighlighted || hlRatioLineSet.has(it.ratioIdx);
          const isLabelHl = isShapeHighlighted || hlRatioLabelSet.has(it.ratioIdx);
          if (it.showLine && it.py !== null) {
            drawCtx.save(); drawCtx.beginPath(); drawCtx.setLineDash([4, 3]); drawCtx.strokeStyle = it.color;
            drawCtx.lineWidth = isLineHl ? 2.4 : 1.4;
            if (isLineHl) { drawCtx.shadowColor = it.color; drawCtx.shadowBlur = 6; }
            drawCtx.moveTo(left, it.py); drawCtx.lineTo(right, it.py); drawCtx.stroke(); drawCtx.restore();
          }
          if (it.showLabel && it.labelRect) {
            drawTag(it.labelText, it.labelRect.centerX, it.labelRect.centerY, it.color, 'center', true, isLabelHl);
          }
        });
        if (isShapeHighlighted) { drawHandle(p1, color); drawHandle(p2, color); }
      }
    } else if (shape.type === 'textBox') {
      const p1 = pointToPixel(shape.p1), p2 = pointToPixel(shape.p2);
      if (p1 && p2) {
        const left = Math.min(p1.x, p2.x), right = Math.max(p1.x, p2.x), top = Math.min(p1.y, p2.y), bottom = Math.max(p1.y, p2.y);
        const boxW = Math.max(24, right - left), boxH = Math.max(20, bottom - top);
        drawCtx.fillStyle = '#131722';
        drawCtx.fillRect(left, top, boxW, boxH);
        drawCtx.strokeRect(left, top, boxW, boxH);
        drawCtx.setLineDash([]); drawCtx.shadowBlur = 0;

        const rawText = shape.text ?? (isPreview ? '文字 / 數字註記' : '');
        if (rawText) {
          const fontSize = isMobile() ? 12 : 13, lineHeight = fontSize * 1.35;
          drawCtx.font = `bold ${fontSize}px "Microsoft JhengHei", "PingFang TC", sans-serif`;
          drawCtx.fillStyle = '#ffffff'; drawCtx.textBaseline = 'top';
          const pad = 7, maxTextW = Math.max(12, boxW - pad * 2), wrappedLines = [];
          rawText.split('\n').forEach(para => {
            let currentLine = '';
            for (const ch of para) {
              const testLine = currentLine + ch;
              if (drawCtx.measureText(testLine).width > maxTextW && currentLine.length > 0) { wrappedLines.push(currentLine); currentLine = ch; }
              else currentLine = testLine;
            }
            wrappedLines.push(currentLine);
          });
          const maxLines = Math.max(1, Math.floor((boxH - pad * 2) / lineHeight));
          wrappedLines.slice(0, maxLines).forEach((line, idx) => { drawCtx.fillText(line, left + pad, top + pad + idx * lineHeight); });
        }
        if (isShapeHighlighted) { drawHandle(p1, color); drawHandle(p2, color); }
      }
    }
    drawCtx.restore();
  }

  function drawCandlePriceMarkers() {
    lastRenderedMarkerRects = { high: null, low: null, current: null };
    if (!lastCandles.length) return;
    const plotW = chartContainer.clientWidth - getPriceScaleWidth();
    const plotH = chartContainer.clientHeight;
    if (plotW <= 20 || plotH <= 20) return;

    const ts = chart.timeScale();
    const range = ts.getVisibleLogicalRange();
    let startIdx = 0, endIdx = lastCandles.length - 1;
    if (range) {
      startIdx = Math.max(0, Math.floor(range.from));
      endIdx = Math.min(lastCandles.length - 1, Math.ceil(range.to));
    }
    if (startIdx > endIdx) { startIdx = 0; endIdx = lastCandles.length - 1; }

    let maxBar = null, maxIdx = -1, minBar = null, minIdx = -1;
    for (let i = startIdx; i <= endIdx; i++) {
      const b = lastCandles[i];
      if (!b) continue;
      if (!maxBar || b.high > maxBar.high) { maxBar = b; maxIdx = i; }
      if (!minBar || b.low < minBar.low) { minBar = b; minIdx = i; }
    }

    drawCtx.save();
    drawCtx.beginPath();
    drawCtx.rect(0, 0, plotW, plotH);
    drawCtx.clip();

    const highCfg = getMarkerCfg('high');
    if (!highCfg.hidden && maxBar && maxIdx >= 0) {
      const hx = ts.logicalToCoordinate(maxIdx);
      const hy = candleSeries.priceToCoordinate(maxBar.high);
      if (hx !== null && hx !== undefined && hy !== null && hy !== undefined && hx >= -40 && hx <= plotW + 40) {
        let cx = Math.max(46, Math.min(plotW - 46, hx));
        let cy = Math.max(14, Math.min(plotH - 14, hy - 14));
        if (highCfg.pos) {
          const customPx = pointToPixel(highCfg.pos);
          if (customPx) { cx = customPx.x; cy = customPx.y; }
        }
        const isSel = selectedTarget?.kind === 'marker' && selectedTarget.markerKey === 'high';
        const isHov = hoveredTarget?.kind === 'marker' && hoveredTarget.markerKey === 'high';
        lastRenderedMarkerRects.high = drawTag(`▲ ${maxBar.high}`, cx, cy, COLOR_UP, 'center', true, isSel || isHov);
      }
    }

    const lowCfg = getMarkerCfg('low');
    if (!lowCfg.hidden && minBar && minIdx >= 0) {
      const lx = ts.logicalToCoordinate(minIdx);
      const ly = candleSeries.priceToCoordinate(minBar.low);
      if (lx !== null && lx !== undefined && ly !== null && ly !== undefined && lx >= -40 && lx <= plotW + 40) {
        let cx = Math.max(46, Math.min(plotW - 46, lx));
        let cy = Math.max(14, Math.min(plotH - 14, ly + 14));
        if (lowCfg.pos) {
          const customPx = pointToPixel(lowCfg.pos);
          if (customPx) { cx = customPx.x; cy = customPx.y; }
        }
        const isSel = selectedTarget?.kind === 'marker' && selectedTarget.markerKey === 'low';
        const isHov = hoveredTarget?.kind === 'marker' && hoveredTarget.markerKey === 'low';
        lastRenderedMarkerRects.low = drawTag(`▼ ${minBar.low}`, cx, cy, COLOR_DOWN, 'center', true, isSel || isHov);
      }
    }

    const curCfg = getMarkerCfg('current');
    const lastIdx = lastCandles.length - 1;
    const lastBar = lastCandles[lastIdx];
    const cx0 = ts.logicalToCoordinate(lastIdx);
    const cy0 = candleSeries.priceToCoordinate(lastBar.close);
    if (cx0 !== null && cx0 !== undefined && cy0 !== null && cy0 !== undefined && !curCfg.hidden) {
      const clr = getCandleColor(lastBar);
      const nearRightEdge = cx0 > plotW - 95;
      let tagX = nearRightEdge ? Math.max(55, cx0 - 8) : Math.min(plotW - 8, cx0 + 8);
      let tagY = Math.max(14, Math.min(plotH - 14, cy0));
      let align = nearRightEdge ? 'right' : 'left';
      if (curCfg.pos) {
        const customPx = pointToPixel(curCfg.pos);
        if (customPx) { tagX = customPx.x; tagY = customPx.y; align = 'center'; }
      }
      const isSel = selectedTarget?.kind === 'marker' && selectedTarget.markerKey === 'current';
      const isHov = hoveredTarget?.kind === 'marker' && hoveredTarget.markerKey === 'current';
      lastRenderedMarkerRects.current = drawTag(`今:${lastBar.close}`, tagX, tagY, clr, align, true, isSel || isHov);
    }

    drawCtx.restore();
  }

  function renderDrawings() {
    const w = chartContainer.clientWidth;
    const h = chartContainer.clientHeight;
    drawCtx.clearRect(0, 0, w, h);
    drawCandlePriceMarkers();

    cloudShapes.forEach((s, idx) => {
      const selMatch = selectedTarget && selectedTarget.kind === 'shape' && selectedTarget.index === idx;
      const hovMatch = hoveredTarget && hoveredTarget.kind === 'shape' && hoveredTarget.index === idx;
      const isShapeHl = Boolean((selMatch && !selectedTarget.subPart) || (hovMatch && !hoveredTarget.subPart));
      const isMidPriceHl = Boolean((selMatch && selectedTarget.subPart === 'midPrice') || (hovMatch && hoveredTarget.subPart === 'midPrice'));
      const isMidLineHl = Boolean((selMatch && selectedTarget.subPart === 'midLine') || (hovMatch && hoveredTarget.subPart === 'midLine'));

      const subParts = new Set();
      if (selMatch && selectedTarget.subPart) subParts.add(selectedTarget.subPart);
      if (hovMatch && hoveredTarget.subPart) subParts.add(hoveredTarget.subPart);

      const ratioLines = new Set();
      const ratioLabels = new Set();
      if (selMatch && selectedTarget.subPart === 'ratioLine' && selectedTarget.ratioIdx != null) ratioLines.add(selectedTarget.ratioIdx);
      if (hovMatch && hoveredTarget.subPart === 'ratioLine' && hoveredTarget.ratioIdx != null) ratioLines.add(hoveredTarget.ratioIdx);
      if (selMatch && selectedTarget.subPart === 'ratioLabel' && selectedTarget.ratioIdx != null) ratioLabels.add(selectedTarget.ratioIdx);
      if (hovMatch && hoveredTarget.subPart === 'ratioLabel' && hoveredTarget.ratioIdx != null) ratioLabels.add(hoveredTarget.ratioIdx);

      drawSingleShape(s, false, { shape: isShapeHl, midPrice: isMidPriceHl, midLine: isMidLineHl, subParts, ratioLines, ratioLabels });
    });

    if (isDrawMode && pendingPoint && hoverPoint) {
      const tool = drawToolSelect.value;
      if (tool !== 'hline' && tool !== 'vline') {
        drawSingleShape({
          type: tool, p1: pendingPoint, p2: hoverPoint,
          color: getActiveColor(), lineWidth: getActiveLineWidth(), ratios: getRatios(),
          p1LabelHidden: true, p2LabelHidden: true, labelHidden: false, showMidPrice: false
        }, true, {});
      }
    }

    renderVerticalLinesOverlay();
  }

  function syncPriceLinesStyle() {
    priceLines.forEach((pl, idx) => {
      const item = cloudLines[idx];
      if (!item) return;
      const target = { kind: 'line', index: idx };
      const isHighlighted = isSameShapeOrLine(selectedTarget, target) || isSameShapeOrLine(hoveredTarget, target);
      const baseWidth = Math.max(1, Math.min(6, Number(item.lineWidth) || 2));
      pl.applyOptions({
        price: item.price, color: item.color || '#2962ff',
        lineWidth: isHighlighted ? Math.min(6, baseWidth + 1.5) : baseWidth,
        lineStyle: LightweightCharts.LineStyle.Solid,
        title: isHighlighted ? '★已選取' : '雲端線'
      });
    });
  }

  function setSelectedTarget(target) {
    selectedTarget = target;
    deleteSelectedBtn.disabled = !selectedTarget;
    syncToolbarWithTarget(selectedTarget);
    syncPriceLinesStyle();
    renderDrawings();
    renderDrawingsList();
    updateStatusText();
  }

  function ensureRectRatioConfigs(s) {
    const ratios = Array.isArray(s.ratios) && s.ratios.length ? s.ratios : getRatios();
    const existing = Array.isArray(s.ratioConfigs) ? s.ratioConfigs : [];
    s.ratioConfigs = ratios.map((_, idx) => ({
      showLine: existing[idx]?.showLine !== false,
      showLabel: Boolean(existing[idx]?.showLabel),
      labelPos: existing[idx]?.labelPos ? { ...existing[idx].labelPos } : null
    }));
  }

  function applyDragAtPixel(mx, my, disableSnap = false) {
    if (!dragState) return;
    const pt = pixelToPoint(mx, my);
    if (!pt) return;
    const { target, mode, startPt, origItem, origMarkerLabels } = dragState;
    const dLogical = pt.logical - startPt.logical;
    const dPrice = pt.price - startPt.price;
    let snappedLabel = '';

    if (target.kind === 'marker') {
      const key = target.markerKey;
      const basePos = origMarkerLabels?.[key]?.pos || (() => {
        const rect = lastRenderedMarkerRects[key];
        if (!rect) return pt;
        return pixelToPoint(rect.centerX, rect.centerY) || pt;
      })();
      markerLabelsState[key] = {
        ...(origMarkerLabels?.[key] || {}),
        hidden: false,
        pos: {
          logical: Number((basePos.logical + dLogical).toFixed(3)),
          time: logicalToTime(basePos.logical + dLogical),
          price: Number((basePos.price + dPrice).toFixed(2))
        }
      };
      renderDrawings();
      return;
    }

    if (target.kind === 'line') {
      const rawNextPrice = origItem.price + dPrice;
      const snapped = disableSnap ? { price: Number(rawNextPrice.toFixed(2)), label: '' } : snapPriceToCandleOhlc(rawNextPrice, -1, mx);
      snappedLabel = snapped.label;
      cloudLines[target.index] = { ...origItem, price: snapped.price };
      syncPriceLinesStyle();
    } else if (target.kind === 'shape') {
      if (mode === 'ratioLine' || mode === 'midLine') return;
      const s = JSON.parse(JSON.stringify(origItem));
      if (mode === 'ratioLabel') {
        ensureRectRatioConfigs(s);
        if (s.ratioConfigs[target.ratioIdx]) s.ratioConfigs[target.ratioIdx].labelPos = { logical: pt.logical, time: pt.time, price: pt.price };
      } else if (mode === 'midPrice') {
        s.midPricePos = { logical: pt.logical, time: pt.time, price: pt.price };
      } else if (mode === 'label' || mode === 'measureLabel') {
        s.labelPos = { logical: pt.logical, time: pt.time, price: pt.price };
      } else if (mode === 'p1Label') {
        s.p1LabelPos = { logical: pt.logical, time: pt.time, price: pt.price };
      } else if (mode === 'p2Label') {
        s.p2LabelPos = { logical: pt.logical, time: pt.time, price: pt.price };
      } else if (mode === 'move') {
        const nextP1Logical = s.p1 ? Number((s.p1.logical + dLogical).toFixed(3)) : null;
        const nextP2Logical = s.p2 ? Number((s.p2.logical + dLogical).toFixed(3)) : null;
        let p1Price = s.p1 ? s.p1.price + dPrice : null;
        let p2Price = s.p2 ? s.p2.price + dPrice : null;
        let priceDeltaApplied = dPrice;

        if (!disableSnap && s.p1 && s.p2) {
          const idx1 = Math.max(0, Math.min(lastCandles.length - 1, Math.round(nextP1Logical)));
          const idx2 = Math.max(0, Math.min(lastCandles.length - 1, Math.round(nextP2Logical)));
          const snap1 = snapPriceToCandleOhlc(p1Price, idx1, null);
          const snap2 = snapPriceToCandleOhlc(p2Price, idx2, null);
          if (snap1.label) {
            const diffFromSnap1 = snap1.price - p1Price;
            p1Price = snap1.price;
            p2Price = Number((p2Price + diffFromSnap1).toFixed(2));
            priceDeltaApplied = p1Price - s.p1.price;
            snappedLabel = snap1.label;
          } else if (snap2.label) {
            const diffFromSnap2 = snap2.price - p2Price;
            p2Price = snap2.price;
            p1Price = Number((p1Price + diffFromSnap2).toFixed(2));
            priceDeltaApplied = p2Price - s.p2.price;
            snappedLabel = snap2.label;
          } else {
            p1Price = Number(p1Price.toFixed(2));
            p2Price = Number(p2Price.toFixed(2));
          }
        } else if (!disableSnap && s.p1 && !s.p2) {
          const idx1 = Math.max(0, Math.min(lastCandles.length - 1, Math.round(nextP1Logical)));
          const snap1 = snapPriceToCandleOhlc(p1Price, idx1, null);
          p1Price = snap1.price;
          priceDeltaApplied = p1Price - s.p1.price;
          snappedLabel = snap1.label;
        } else {
          if (p1Price != null) p1Price = Number(p1Price.toFixed(2));
          if (p2Price != null) p2Price = Number(p2Price.toFixed(2));
        }

        if (s.p1) s.p1 = { ...s.p1, logical: nextP1Logical, time: logicalToTime(nextP1Logical), price: p1Price };
        if (s.p2) s.p2 = { ...s.p2, logical: nextP2Logical, time: logicalToTime(nextP2Logical), price: p2Price };
        if (s.labelPos) { const nl3 = Number((s.labelPos.logical + dLogical).toFixed(3)); s.labelPos = { ...s.labelPos, logical: nl3, time: logicalToTime(nl3), price: Number((s.labelPos.price + priceDeltaApplied).toFixed(2)) }; }
        if (s.p1LabelPos) { const nl = Number((s.p1LabelPos.logical + dLogical).toFixed(3)); s.p1LabelPos = { ...s.p1LabelPos, logical: nl, time: logicalToTime(nl), price: Number((s.p1LabelPos.price + priceDeltaApplied).toFixed(2)) }; }
        if (s.p2LabelPos) { const nl = Number((s.p2LabelPos.logical + dLogical).toFixed(3)); s.p2LabelPos = { ...s.p2LabelPos, logical: nl, time: logicalToTime(nl), price: Number((s.p2LabelPos.price + priceDeltaApplied).toFixed(2)) }; }
        if (s.midPricePos) { const nl4 = Number((s.midPricePos.logical + dLogical).toFixed(3)); s.midPricePos = { ...s.midPricePos, logical: nl4, time: logicalToTime(nl4), price: Number((s.midPricePos.price + priceDeltaApplied).toFixed(2)) }; }
        if (Array.isArray(s.ratioConfigs)) {
          s.ratioConfigs.forEach(cfg => {
            if (cfg?.labelPos && cfg.labelPos.price != null) {
              const nlR = Number((cfg.labelPos.logical + dLogical).toFixed(3));
              cfg.labelPos = { ...cfg.labelPos, logical: nlR, time: logicalToTime(nlR), price: Number((cfg.labelPos.price + priceDeltaApplied).toFixed(2)) };
            }
          });
        }
      } else if (mode === 'p1') {
        const idx1 = Math.max(0, Math.min(lastCandles.length - 1, Math.round(pt.logical)));
        const snap1 = disableSnap ? { price: pt.price, label: '' } : snapPriceToCandleOhlc(pt.price, idx1, mx);
        snappedLabel = snap1.label;
        s.p1 = { logical: pt.logical, time: pt.time, price: snap1.price };
      } else if (mode === 'p2') {
        const idx2 = Math.max(0, Math.min(lastCandles.length - 1, Math.round(pt.logical)));
        const snap2 = disableSnap ? { price: pt.price, label: '' } : snapPriceToCandleOhlc(pt.price, idx2, mx);
        snappedLabel = snap2.label;
        s.p2 = { logical: pt.logical, time: pt.time, price: snap2.price };
      } else if (mode === 'top') {
        const snapTop = disableSnap ? { price: pt.price, label: '' } : snapPriceToCandleOhlc(pt.price, -1, mx);
        snappedLabel = snapTop.label;
        if (s.p1.price >= s.p2.price) s.p1.price = snapTop.price; else s.p2.price = snapTop.price;
      } else if (mode === 'bottom') {
        const snapBot = disableSnap ? { price: pt.price, label: '' } : snapPriceToCandleOhlc(pt.price, -1, mx);
        snappedLabel = snapBot.label;
        if (s.p1.price < s.p2.price) s.p1.price = snapBot.price; else s.p2.price = snapBot.price;
      } else if (mode === 'left') {
        if (s.p1.logical <= s.p2.logical) { s.p1.logical = pt.logical; s.p1.time = pt.time; }
        else { s.p2.logical = pt.logical; s.p2.time = pt.time; }
      } else if (mode === 'right') {
        if (s.p1.logical > s.p2.logical) { s.p1.logical = pt.logical; s.p1.time = pt.time; }
        else { s.p2.logical = pt.logical; s.p2.time = pt.time; }
      }
      cloudShapes[target.index] = s;
      renderDrawings();
    }

    if (snappedLabel !== activeSnapLabel) {
      activeSnapLabel = snappedLabel;
      const bar = lastCandles[keyboardBarIndex >= 0 ? keyboardBarIndex : lastCandles.length - 1];
      if (bar) updateLegends(bar);
    }
  }

  chartContainer.addEventListener('mousedown', e => {
    if (e.button !== 0 || isDrawMode) return;
    if (e.target && e.target.closest('#main-zoom-controls, #drawings-panel')) return;
    const rect = chartContainer.getBoundingClientRect();
    const mx = e.clientX - rect.left, my = e.clientY - rect.top;
    const hit = hitTestWithDragMode(mx, my);
    if (!hit) return;
    const startPt = pixelToPoint(mx, my);
    if (!startPt) return;

    desktopVerticalPanState = null;
    setSelectedTarget(hit.target);
    if (hit.mode === 'ratioLine' || hit.mode === 'midLine') { e.preventDefault(); return; }

    const origSnapshot = captureSnapshot();
    const origItem = hit.target.kind === 'line' ? { ...cloudLines[hit.target.index] } : (hit.target.kind === 'shape' ? JSON.parse(JSON.stringify(cloudShapes[hit.target.index])) : null);

    dragState = {
      target: hit.target, mode: hit.mode, startPt, origItem,
      origMarkerLabels: origSnapshot.markerLabels, origSnapshot, moved: false
    };
    [chart, volChart, subChart].forEach(c => c.applyOptions({ handleScroll: false, handleScale: false }));
    e.preventDefault();
  });

  window.addEventListener('mousemove', e => {
    if (!dragState) return;
    const rect = chartContainer.getBoundingClientRect();
    dragState.moved = true;
    applyDragAtPixel(e.clientX - rect.left, e.clientY - rect.top, Boolean(e.shiftKey));
  });

  window.addEventListener('mouseup', async () => {
    if (!dragState) return;
    const finishedDrag = dragState;
    dragState = null;
    if (activeSnapLabel) {
      activeSnapLabel = '';
      const bar = lastCandles[keyboardBarIndex >= 0 ? keyboardBarIndex : lastCandles.length - 1];
      if (bar) updateLegends(bar);
    }
    [chart, volChart, subChart].forEach(c => c.applyOptions({ handleScroll: true, handleScale: true }));

    if (finishedDrag.moved) {
      if (finishedDrag.origSnapshot) { undoStack.push(finishedDrag.origSnapshot); if (undoStack.length > 30) undoStack.shift(); }
      suppressNextClick = true;
      setTimeout(() => { suppressNextClick = false; }, 60);
      renderDrawingsList(); updateStatusText();
      await persistCurrentDrawingsAndLabels();
    }
  });

  chartContainer.addEventListener('touchstart', e => {
    if (isDrawMode || isPaneResizing || e.touches.length !== 1) return;
    if (e.target && e.target.closest('#main-zoom-controls, #drawings-panel')) return;
    const t = e.touches[0];
    const rect = chartContainer.getBoundingClientRect();
    const mx = t.clientX - rect.left, my = t.clientY - rect.top;
    const hit = hitTestWithDragMode(mx, my);

    if (!hit) {
      if (isMobile() && mobileArmedTarget) {
        mobileArmedTarget = null; mobileLastArmTap = { time: 0, key: '' }; setSelectedTarget(null);
      }
      return;
    }

    if (isMobile() && !isTargetUnlockedForMobile(hit.target)) {
      const now = Date.now(), hitKey = getTargetKey(hit.target);
      const isSecondTap = mobileLastArmTap.key === hitKey && (now - mobileLastArmTap.time) <= 450;
      if (!isSecondTap) { mobileLastArmTap = { time: now, key: hitKey }; mobileVerticalPanState = null; return; }
      mobileArmedTarget = { ...hit.target }; mobileLastArmTap = { time: 0, key: '' }; setSelectedTarget(hit.target);
    }

    const startPt = pixelToPoint(mx, my);
    if (!startPt) return;
    mobileVerticalPanState = null;
    setSelectedTarget(hit.target);
    if (hit.mode === 'ratioLine' || hit.mode === 'midLine') { e.preventDefault(); return; }

    const origSnapshot = captureSnapshot();
    const origItem = hit.target.kind === 'line' ? { ...cloudLines[hit.target.index] } : (hit.target.kind === 'shape' ? JSON.parse(JSON.stringify(cloudShapes[hit.target.index])) : null);
    dragState = { target: hit.target, mode: hit.mode, startPt, origItem, origMarkerLabels: origSnapshot.markerLabels, origSnapshot, moved: false };
    [chart, volChart, subChart].forEach(c => c.applyOptions({ handleScroll: false, handleScale: false }));
    e.preventDefault();
  }, { passive: false });

  chartContainer.addEventListener('touchmove', e => {
    if (!dragState || e.touches.length !== 1) return;
    const t = e.touches[0];
    const rect = chartContainer.getBoundingClientRect();
    dragState.moved = true;
    applyDragAtPixel(t.clientX - rect.left, t.clientY - rect.top, false);
    e.preventDefault();
  }, { passive: false });

  chartContainer.addEventListener('touchend', async e => {
    if (!dragState) return;
    const finishedDrag = dragState;
    dragState = null;
    if (activeSnapLabel) {
      activeSnapLabel = '';
      const bar = lastCandles[keyboardBarIndex >= 0 ? keyboardBarIndex : lastCandles.length - 1];
      if (bar) updateLegends(bar);
    }
    [chart, volChart, subChart].forEach(c => c.applyOptions({ handleScroll: true, handleScale: true }));

    if (finishedDrag.moved) {
      if (finishedDrag.origSnapshot) { undoStack.push(finishedDrag.origSnapshot); if (undoStack.length > 30) undoStack.shift(); }
      suppressNextClick = true;
      setTimeout(() => { suppressNextClick = false; }, 120);
      renderDrawingsList(); updateStatusText();
      await persistCurrentDrawingsAndLabels();
      return;
    }

    const now = Date.now();
    const sameAsPrevTap = lastTapInfo.target && isSameTarget(lastTapInfo.target, finishedDrag.target) && now - lastTapInfo.time < 350;
    lastTapInfo = { time: now, target: finishedDrag.target };
    if (sameAsPrevTap && finishedDrag.target.kind === 'shape' && cloudShapes[finishedDrag.target.index]?.type === 'textBox') {
      e.preventDefault(); openEditNoteModal(finishedDrag.target.index);
    }
  }, { passive: false });

  chartContainer.addEventListener('dblclick', async e => {
    if (isMobile() || isDrawMode) return;
    if (e.target && e.target.closest('#main-zoom-controls, #drawings-panel')) return;
    const rect = chartContainer.getBoundingClientRect();
    const mx = e.clientX - rect.left, my = e.clientY - rect.top;
    const hit = hitTestWithDragMode(mx, my);
    if (hit?.target?.kind === 'shape') {
      const shape = cloudShapes[hit.target.index];
      if (!shape || shape.type === 'vline') return;
      if (shape.type === 'textBox') {
        e.preventDefault(); e.stopPropagation(); setSelectedTarget(hit.target); openEditNoteModal(hit.target.index); return;
      }
      e.preventDefault(); e.stopPropagation();
      await recallValueAtDesktopDoubleClick(hit.target.index, mx, my);
    }
  }, true);

  chartContainer.addEventListener('click', e => {
    if (suppressNextClick || isDrawMode || dragState) return;
    if (e.target && e.target.closest('#main-zoom-controls, #drawings-panel')) return;
    const rect = chartContainer.getBoundingClientRect();
    const mx = e.clientX - rect.left, my = e.clientY - rect.top;
    const hit = hitTestWithDragMode(mx, my);
    if (!hit) {
      if (!isMobile() || !mobileArmedTarget) setSelectedTarget(null);
      if (isMobile()) { mobileArmedTarget = null; mobileLastArmTap = { time: 0, key: '' }; }
    }
  });

  function getShapeSummary(s) {
    if (s.type === 'vline') return `垂直線 (${formatYmd(s.p1?.time ?? logicalToTime(s.p1?.logical)) || Math.round(s.p1?.logical ?? 0)})`;
    if (s.type === 'textBox') return `註記: ${(s.text || '').replace(/\n/g, ' ')}`;
    if (s.type === 'rect') return `四方形(倍數) ${s.p1?.price}→${s.p2?.price} [${(s.ratios || getRatios()).join(',')}]`;
    if (s.type === 'box') return `四方形(1/2價) ${s.p1?.price}→${s.p2?.price}`;
    if (s.type === 'measure') {
      const st = calcStartToTargetStats(s.p1, s.p2);
      return `量測 ${s.p1?.price}→${s.p2?.price} (${st.pctDisplay}, 差${st.diffStr})`;
    }
    const typeName = { trend: '兩點切線', ray: '雙向延長切線', ellipse: '橢圓形' }[s.type] || s.type;
    return `${typeName} ${s.p1?.price}→${s.p2?.price}`;
  }

  const MARKER_LABELS = { high: '區間最高價標籤', low: '區間最低價標籤', current: '最新收盤價標籤' };

  function renderDrawingsList() {
    drawingsListEl.innerHTML = '';
    const totalCount = cloudLines.length + cloudShapes.length;
    if (!totalCount) {
      drawingsListEl.innerHTML = '<div style="color:#9598a1; font-size:12px; padding:8px; text-align:center;">目前沒有雲端繪圖</div>';
      return;
    }

    cloudLines.forEach((l, idx) => {
      const target = { kind: 'line', index: idx };
      const isSel = isSameShapeOrLine(selectedTarget, target);
      const row = document.createElement('div');
      row.className = 'draw-item' + (isSel ? ' selected' : '');
      row.innerHTML = `<label style="display:flex;align-items:center;gap:4px;cursor:pointer;"><input type="checkbox" class="draw-chk" data-kind="line" data-index="${idx}" /></label><div class="draw-item-info"><span class="color-dot" style="background:${l.color || '#2962ff'}"></span><span>水平線 @ ${l.price}</span></div><button class="item-del-btn" title="刪除此筆">刪除</button>`;
      row.querySelector('.draw-item-info').onclick = () => setSelectedTarget(target);
      row.querySelector('.item-del-btn').onclick = async ev => { ev.stopPropagation(); await deleteTarget(target); };
      drawingsListEl.appendChild(row);
    });

    cloudShapes.forEach((s, idx) => {
      const target = { kind: 'shape', index: idx };
      const isSel = isSameShapeOrLine(selectedTarget, target);
      const row = document.createElement('div');
      row.className = 'draw-item' + (isSel ? ' selected' : '');
      row.innerHTML = `<label style="display:flex;align-items:center;gap:4px;cursor:pointer;"><input type="checkbox" class="draw-chk" data-kind="shape" data-index="${idx}" /></label><div class="draw-item-info"><span class="color-dot" style="background:${s.color || '#2962ff'}"></span><span>${getShapeSummary(s)}</span></div><button class="item-del-btn" title="刪除此筆">刪除</button>`;
      row.querySelector('.draw-item-info').onclick = () => {
        setSelectedTarget(target);
        if (s.type === 'textBox') openEditNoteModal(idx);
      };
      row.querySelector('.item-del-btn').onclick = async ev => { ev.stopPropagation(); await deleteTarget(target); };
      drawingsListEl.appendChild(row);
    });
  }

  async function deleteTarget(target) {
    if (!target) return;
    pushUndoSnapshot();
    const docRef = getDrawDocRef(currentSymbol, currentInterval);

    if (target.kind === 'marker') {
      const mKey = target.markerKey;
      if (!mKey) return;
      markerLabelsState[mKey] = { ...(markerLabelsState[mKey] || {}), hidden: true };
      selectedTarget = null; hoveredTarget = null; mobileArmedTarget = null;
      deleteSelectedBtn.disabled = true;
      renderDrawings(); renderDrawingsList(); updateStatusText();
      await persistCurrentDrawingsAndLabels();
      return;
    }

    if (target.kind === 'line') {
      const s = cloudShapes[target.index];
      if (target.subPart === 'p1Label' || target.subPart === 'p2Label') {
        const nextShapes = cloudShapes.map((item, i) => {
          if (i !== target.index) return item;
          const copy = JSON.parse(JSON.stringify(item));
          if (target.subPart === 'p1Label') { copy.p1LabelHidden = true; delete copy.p1LabelPos; }
          else { copy.p2LabelHidden = true; delete copy.p2LabelPos; }
          return copy;
        });
        cloudShapes = nextShapes; selectedTarget = null; deleteSelectedBtn.disabled = true;
        renderDrawings(); renderDrawingsList(); updateStatusText();
        await docRef.set({ interval: currentInterval, shapes: nextShapes }, { merge: true });
        return;
      }
      if (target.subPart === 'measureLabel') {
        const nextShapes = cloudShapes.map((item, i) => {
          if (i !== target.index) return item;
          const copy = JSON.parse(JSON.stringify(item));
          copy.labelHidden = true; delete copy.labelPos; return copy;
        });
        cloudShapes = nextShapes; selectedTarget = null; deleteSelectedBtn.disabled = true;
        renderDrawings(); renderDrawingsList(); updateStatusText();
        await docRef.set({ interval: currentInterval, shapes: nextShapes }, { merge: true });
        return;
      }
      if (s?.type === 'box' && (target.subPart === 'midPrice' || target.subPart === 'midLine')) {
        const nextShapes = cloudShapes.map((item, i) => {
          if (i !== target.index) return item;
          const copy = JSON.parse(JSON.stringify(item));
          if (target.subPart === 'midPrice') { copy.showMidPrice = false; delete copy.midPricePos; }
          else if (target.subPart === 'midLine') copy.showMidLine = false;
          return copy;
        });
        cloudShapes = nextShapes; selectedTarget = null; deleteSelectedBtn.disabled = true;
        renderDrawings(); renderDrawingsList(); updateStatusText();
        await docRef.set({ interval: currentInterval, shapes: nextShapes }, { merge: true });
        return;
      }
      if (s?.type === 'rect' && (target.subPart === 'ratioLine' || target.subPart === 'ratioLabel') && target.ratioIdx != null) {
        const nextShapes = cloudShapes.map((item, i) => {
          if (i !== target.index) return item;
          const copy = JSON.parse(JSON.stringify(item));
          ensureRectRatioConfigs(copy);
          const cfg = copy.ratioConfigs[target.ratioIdx];
          if (cfg) {
            if (target.subPart === 'ratioLabel') { cfg.showLabel = false; cfg.labelPos = null; }
            else if (target.subPart === 'ratioLine') { cfg.showLine = false; cfg.showLabel = false; cfg.labelPos = null; }
          }
          return copy;
        });
        cloudShapes = nextShapes; selectedTarget = null; deleteSelectedBtn.disabled = true;
        renderDrawings(); renderDrawingsList(); updateStatusText();
        await docRef.set({ interval: currentInterval, shapes: nextShapes }, { merge: true });
        return;
      }

      const nextLines = cloudLines.filter((_, i) => i !== target.index);
      cloudLines = nextLines; selectedTarget = null; hoveredTarget = null; mobileArmedTarget = null; deleteSelectedBtn.disabled = true;
      priceLines.forEach(l => candleSeries.removePriceLine(l));
      priceLines = cloudLines.map(item => createSolidPriceLine(item, false));
      renderDrawings(); renderDrawingsList(); updateStatusText();
      await docRef.set({ interval: currentInterval, lines: nextLines }, { merge: true });
    } else if (target.kind === 'shape') {
      const s = cloudShapes[target.index];
      if (target.subPart === 'p1Label' || target.subPart === 'p2Label') {
        const nextShapes = cloudShapes.map((item, i) => {
          if (i !== target.index) return item;
          const copy = JSON.parse(JSON.stringify(item));
          if (target.subPart === 'p1Label') { copy.p1LabelHidden = true; delete copy.p1LabelPos; }
          else { copy.p2LabelHidden = true; delete copy.p2LabelPos; }
          return copy;
        });
        cloudShapes = nextShapes; selectedTarget = null; deleteSelectedBtn.disabled = true;
        renderDrawings(); renderDrawingsList(); updateStatusText();
        await docRef.set({ interval: currentInterval, shapes: nextShapes }, { merge: true });
        return;
      }
      if (target.subPart === 'measureLabel') {
        const nextShapes = cloudShapes.map((item, i) => {
          if (i !== target.index) return item;
          const copy = JSON.parse(JSON.stringify(item));
          copy.labelHidden = true; delete copy.labelPos; return copy;
        });
        cloudShapes = nextShapes; selectedTarget = null; deleteSelectedBtn.disabled = true;
        renderDrawings(); renderDrawingsList(); updateStatusText();
        await docRef.set({ interval: currentInterval, shapes: nextShapes }, { merge: true });
        return;
      }
      if (s?.type === 'box' && (target.subPart === 'midPrice' || target.subPart === 'midLine')) {
        const nextShapes = cloudShapes.map((item, i) => {
          if (i !== target.index) return item;
          const copy = JSON.parse(JSON.stringify(item));
          if (target.subPart === 'midPrice') { copy.showMidPrice = false; delete copy.midPricePos; }
          else if (target.subPart === 'midLine') copy.showMidLine = false;
          return copy;
        });
        cloudShapes = nextShapes; selectedTarget = null; deleteSelectedBtn.disabled = true;
        renderDrawings(); renderDrawingsList(); updateStatusText();
        await docRef.set({ interval: currentInterval, shapes: nextShapes }, { merge: true });
        return;
      }
      if (s?.type === 'rect' && (target.subPart === 'ratioLine' || target.subPart === 'ratioLabel') && target.ratioIdx != null) {
        const nextShapes = cloudShapes.map((item, i) => {
          if (i !== target.index) return item;
          const copy = JSON.parse(JSON.stringify(item));
          ensureRectRatioConfigs(copy);
          const cfg = copy.ratioConfigs[target.ratioIdx];
          if (cfg) {
            if (target.subPart === 'ratioLabel') { cfg.showLabel = false; cfg.labelPos = null; }
            else if (target.subPart === 'ratioLine') { cfg.showLine = false; cfg.showLabel = false; cfg.labelPos = null; }
          }
          return copy;
        });
        cloudShapes = nextShapes; selectedTarget = null; deleteSelectedBtn.disabled = true;
        renderDrawings(); renderDrawingsList(); updateStatusText();
        await docRef.set({ interval: currentInterval, shapes: nextShapes }, { merge: true });
        return;
      }

      const nextShapes = cloudShapes.filter((_, i) => i !== target.index);
      cloudShapes = nextShapes; selectedTarget = null; hoveredTarget = null; mobileArmedTarget = null; deleteSelectedBtn.disabled = true;
      renderDrawings(); renderDrawingsList(); updateStatusText();
      await docRef.set({ interval: currentInterval, shapes: nextShapes }, { merge: true });
    }
  }

  deleteSelectedBtn.onclick = async () => { if (selectedTarget) await deleteTarget(selectedTarget); };
  manageListBtn.onclick = () => { drawingsPanel.classList.toggle('open'); renderDrawingsList(); };
  closePanelBtn.onclick = () => drawingsPanel.classList.remove('open');

  delCheckedBtn.onclick = async () => {
    const checked = [...drawingsListEl.querySelectorAll('.draw-chk:checked')];
    if (!checked.length) return;
    pushUndoSnapshot();
    const lineDelSet = new Set(), shapeDelSet = new Set();
    checked.forEach(ch => {
      const idx = Number(ch.dataset.index);
      if (ch.dataset.kind === 'line') lineDelSet.add(idx);
      else if (ch.dataset.kind === 'shape') shapeDelSet.add(idx);
    });
    const nextLines = cloudLines.filter((_, i) => !lineDelSet.has(i));
    const nextShapes = cloudShapes.filter((_, i) => !shapeDelSet.has(i));
    cloudLines = nextLines; cloudShapes = nextShapes;
    selectedTarget = null; hoveredTarget = null; mobileArmedTarget = null; deleteSelectedBtn.disabled = true;
    priceLines.forEach(l => candleSeries.removePriceLine(l));
    priceLines = cloudLines.map(item => createSolidPriceLine(item, false));
    renderDrawings(); renderDrawingsList(); updateStatusText();
    await getDrawDocRef(currentSymbol, currentInterval).set({ interval: currentInterval, lines: nextLines, shapes: nextShapes }, { merge: true });
  };

  function updateStatusText() {
    if (isDrawMode) {
      const tool = drawToolSelect.value;
      if (tool === 'hline') statusBadge.textContent = '✏️ 點擊圖表放置水平線';
      else if (tool === 'vline') statusBadge.textContent = '✏️ 點擊圖表放置垂直線';
      else statusBadge.textContent = pendingPoint ? '✏️ 請點選第 2 點完成' : '✏️ 請點選第 1 點起點';
      return;
    }
    if (selectedTarget) {
      if (selectedTarget.kind === 'marker') {
        statusBadge.textContent = `🎯 已選取 ${MARKER_LABELS[selectedTarget.markerKey] || selectedTarget.markerKey}（可拖曳或按 Delete 隱藏）`;
      } else if (selectedTarget.subPart === 'midPrice') {
        statusBadge.textContent = '🎯 已選取 1/2 價格標籤（可拖曳或按 Delete 隱藏）';
      } else if (selectedTarget.subPart === 'midLine') {
        statusBadge.textContent = '🎯 已選取 1/2 價格線（按 Delete 隱藏）';
      } else if (selectedTarget.subPart === 'ratioLabel') {
        statusBadge.textContent = '🎯 已選取倍數價格標籤（可拖曳或按 Delete 隱藏）';
      } else if (selectedTarget.subPart === 'ratioLine') {
        statusBadge.textContent = '🎯 已選取倍數線（按 Delete 隱藏）';
      } else if (selectedTarget.subPart === 'p1Label' || selectedTarget.subPart === 'p2Label' || selectedTarget.subPart === 'measureLabel') {
        statusBadge.textContent = '🎯 已選取數值標籤（可拖曳或按 Delete 隱藏）';
      } else {
        const isShape = selectedTarget.kind === 'shape';
        const curItem = isShape ? cloudShapes[selectedTarget.index] : cloudLines[selectedTarget.index];
        const curW = Math.max(1, Math.min(6, Number(curItem?.lineWidth) || 2));
        statusBadge.textContent = `🎯 已選取（${curW}px · 改顏色/粗細即時套用 · Delete 刪除）`;
      }
      return;
    }
    statusBadge.textContent = `✅ 雲端已連線 (${cloudLines.length + cloudShapes.length} 筆)`;
  }

  function exitDrawMode() {
    isDrawMode = false; pendingPoint = null; hoverPoint = null;
    drawBtn.classList.remove('active'); drawBtn.textContent = '➕ 畫圖';
    drawCanvas.style.pointerEvents = 'none'; drawCanvas.style.cursor = 'default';
    [chart, volChart, subChart].forEach(c => c.applyOptions({ handleScroll: true, handleScale: true }));
    renderDrawings(); updateStatusText();
  }

  drawBtn.onclick = () => {
    if (isDrawMode) exitDrawMode();
    else {
      isDrawMode = true; pendingPoint = null; hoverPoint = null;
      drawBtn.classList.add('active'); drawBtn.textContent = '✖ 取消';
      drawCanvas.style.pointerEvents = 'auto'; drawCanvas.style.cursor = 'crosshair';
      [chart, volChart, subChart].forEach(c => c.applyOptions({ handleScroll: false, handleScale: false }));
      updateStatusText();
    }
  };

  async function applyStyleChangeToSelectedTarget() {
    if (!selectedTarget) return;
    const nextColor = getActiveColor();
    const nextWidth = getActiveLineWidth();
    const docRef = getDrawDocRef(currentSymbol, currentInterval);

    if (selectedTarget.kind === 'line') {
      const targetLine = cloudLines[selectedTarget.index];
      if (!targetLine) return;
      pushUndoSnapshot();
      const nextLines = cloudLines.map((item, idx) => idx === selectedTarget.index ? { ...item, interval: currentInterval, color: nextColor, lineWidth: nextWidth } : item);
      cloudLines = nextLines; syncPriceLinesStyle(); renderDrawings(); renderDrawingsList(); updateStatusText();
      await docRef.set({ interval: currentInterval, lines: nextLines }, { merge: true });
    } else if (selectedTarget.kind === 'shape') {
      const targetShape = cloudShapes[selectedTarget.index];
      if (!targetShape) return;
      pushUndoSnapshot();
      const nextShapes = cloudShapes.map((item, idx) => idx === selectedTarget.index ? { ...item, interval: currentInterval, color: nextColor, lineWidth: nextWidth } : item);
      cloudShapes = nextShapes; renderDrawings(); renderDrawingsList(); updateStatusText();
      await docRef.set({ interval: currentInterval, shapes: nextShapes }, { merge: true });
    }
  }

  colorSelect.onchange = async () => { customColorInput.value = colorSelect.value; await applyStyleChangeToSelectedTarget(); };
  customColorInput.oninput = async () => { await applyStyleChangeToSelectedTarget(); };
  lineWidthSelect.onchange = async () => { await applyStyleChangeToSelectedTarget(); };

  rectRatiosInput.addEventListener('keydown', async e => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const nextRatios = getRatios();
    if (selectedTarget?.kind === 'shape' && cloudShapes[selectedTarget.index]?.type === 'rect') {
      pushUndoSnapshot();
      const nextShapes = cloudShapes.map((item, idx) => {
        if (idx !== selectedTarget.index) return item;
        const copy = { ...item, interval: currentInterval, ratios: nextRatios };
        ensureRectRatioConfigs(copy);
        return copy;
      });
      cloudShapes = nextShapes; renderDrawings(); renderDrawingsList();
      await getDrawDocRef(currentSymbol, currentInterval).set({ interval: currentInterval, shapes: nextShapes }, { merge: true });
      statusBadge.style.color = '#4caf50'; statusBadge.textContent = `✅ 已更新倍數: ${nextRatios.join(', ')}`;
    } else {
      renderDrawings();
      statusBadge.style.color = '#90caf9'; statusBadge.textContent = `📐 預設倍數: ${nextRatios.join(', ')}`;
    }
  });

  function getCanvasPos(e) { const r = drawCanvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }

  drawCanvas.addEventListener('mousemove', e => {
    if (!isDrawMode) return;
    const pos = getCanvasPos(e), tool = drawToolSelect.value;
    if (tool === 'hline' || tool === 'vline') { hoverPoint = null; renderDrawings(); return; }
    if (!pendingPoint) return;
    hoverPoint = resolveSnappedPoint(pos, null); renderDrawings();
  });

  drawCanvas.addEventListener('click', async e => {
    if (!isDrawMode) return;
    const pos = getCanvasPos(e), tool = drawToolSelect.value, color = getActiveColor(), lineWidth = getActiveLineWidth();
    const docRef = getDrawDocRef(currentSymbol, currentInterval);

    if (tool === 'hline') {
      const snapped = resolveSnappedPoint(pos, null); if (!snapped) return;
      pushUndoSnapshot();
      await docRef.set({ interval: currentInterval, lines: firebase.firestore.FieldValue.arrayUnion({ price: snapped.price, color, lineWidth, interval: currentInterval }) }, { merge: true });
      exitDrawMode(); updateStatusText(); return;
    }

    if (tool === 'vline') {
      const snapped = resolveSnappedPoint(pos, null); if (!snapped) return;
      pushUndoSnapshot();
      await docRef.set({ interval: currentInterval, shapes: firebase.firestore.FieldValue.arrayUnion({ id: Date.now(), interval: currentInterval, type: 'vline', p1: { logical: snapped.logical, time: snapped.time, price: snapped.price }, color, lineWidth }) }, { merge: true });
      exitDrawMode(); updateStatusText(); return;
    }

    const pt = resolveSnappedPoint(pos, null); if (!pt) return;
    if (!pendingPoint) { pendingPoint = pt; hoverPoint = pt; updateStatusText(); renderDrawings(); }
    else {
      const p1 = pendingPoint, p2 = pt; exitDrawMode();
      if (tool === 'textBox') { openCreateNoteModal(p1, p2); return; }
      pushUndoSnapshot();
      const shapeObj = { id: Date.now(), interval: currentInterval, type: tool, p1, p2, color, lineWidth };
      if (tool === 'rect') {
        shapeObj.ratios = getRatios(); shapeObj.p1LabelHidden = true; shapeObj.p2LabelHidden = true;
        shapeObj.ratioConfigs = shapeObj.ratios.map(() => ({ showLine: true, showLabel: false, labelPos: null }));
      } else if (tool === 'box') { shapeObj.showMidLine = true; shapeObj.showMidPrice = false; }
      else if (tool === 'trend' || tool === 'ray') { shapeObj.p1LabelHidden = true; shapeObj.p2LabelHidden = true; }
      else if (tool === 'measure') { shapeObj.p1LabelHidden = true; shapeObj.p2LabelHidden = true; shapeObj.labelHidden = false; }
      await docRef.set({ interval: currentInterval, shapes: firebase.firestore.FieldValue.arrayUnion(shapeObj) }, { merge: true });
      updateStatusText();
    }
  });

  clearBtn.onclick = async () => {
    if (!confirm(`確定清除 ${currentName} (${currentSymbol}) [${TF_NAMES[currentInterval] || currentInterval}] 全部雲端繪圖？`)) return;
    pushUndoSnapshot();
    selectedTarget = null; hoveredTarget = null; mobileArmedTarget = null; deleteSelectedBtn.disabled = true;
    await getDrawDocRef(currentSymbol, currentInterval).set({ interval: currentInterval, lines: [], shapes: [] }, { merge: true });
    updateStatusText();
  };

  function fmtTime(t) {
    const sec = toUnixSec(t);
    if (sec != null) {
      const d = new Date(sec * 1000);
      if (currentInterval === '60m') {
        return `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
      }
      return `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`;
    }
    return String(t);
  }

  function updateLegends(bar) {
    if (!bar) return;
    const c = getCandleColor(bar);
    const m = calcCandleMetrics(bar);
    const snapBadge = activeSnapLabel ? ` <span style="color:#ffeb3b;font-weight:700;">[吸附:${activeSnapLabel}]</span>` : '';
    const tfLabel = TF_NAMES[currentInterval] || currentInterval;

    const fmtVol = v => {
      const num = Number(v || 0);
      if (num >= 1e8) return `${(num / 1e8).toFixed(2)}億`;
      if (num >= 1e4) return `${(num / 1e4).toFixed(1)}萬`;
      return String(Math.round(num));
    };

    const barIdx = findCandleIndexByTime(bar.time);
    const prevBar = barIdx > 0 ? lastCandles[barIdx - 1] : null;
    let chgHtml = '';
    if (prevBar && prevBar.close) {
      const diff = Number((bar.close - prevBar.close).toFixed(2));
      const pct = ((diff / prevBar.close) * 100).toFixed(2);
      const sign = diff > 0 ? '+' : '';
      const clr = diff > 0 ? COLOR_UP : (diff < 0 ? COLOR_DOWN : COLOR_FLAT);
      chgHtml = ` <span style="color:${clr};font-weight:700;">${sign}${diff} (${sign}${pct}%)</span>`;
    }

    ohlcLegend.innerHTML =
      `<strong style="color:#fff">${currentName} (${currentSymbol}) [${tfLabel}]</strong>  ` +
      `<span style="color:#9598a1">${fmtTime(bar.time)}</span>${snapBadge}<br/>` +
      `開<span style="color:${c}">${bar.open}</span> 高<span style="color:${c}">${bar.high}</span> 低<span style="color:${c}">${bar.low}</span> 收<span style="color:${c}">${bar.close}</span>${chgHtml}` +
      ` <span style="color:#ffd54f;">量:${fmtVol(bar.volume)}</span>` +
      ` <span style="color:#90caf9;">實體:${m.bodyPct}</span>` +
      ` <span style="color:#ffb74d;">影線比:${m.shadowRatio}</span>` +
      ` <span style="color:#a5d6a7;">振幅:${m.rangePct}</span>` +
      ` <span style="color:#ce93d8;">上下影:${m.upperLowerShadowRatio}</span>`;

    const info = indicators?.byTime.get(bar.time);
    const volParts = [`<strong style="color:#fff">量</strong> <span style="color:${getVolColor(bar)}">${fmtVol(bar.volume)}</span>`];
    if (toggleMa.checked && info?.volMa) {
      VOL_MA_CONFIG.forEach(cfg => {
        if (info.volMa[cfg.period] != null) volParts.push(`<span style="color:${cfg.color}">${cfg.label}:${fmtVol(info.volMa[cfg.period])}</span>`);
      });
    }
    volLegend.innerHTML = volParts.join('  ');
  }

  function applyIndicatorVisibility() {
    const showMa = toggleMa.checked, showBb = toggleBb.checked, showDeduct = toggleDeduct.checked;
    MA_CONFIG.forEach(cfg => maLineSeries[cfg.period].setData(showMa && indicators ? indicators.maSeries[cfg.period] : []));
    VOL_MA_CONFIG.forEach(cfg => volMaLineSeries[cfg.period].setData(showMa && indicators ? indicators.volMaSeries[cfg.period] : []));
    bbUpperSeries.setData(showBb && indicators ? indicators.bbUpper : []);
    bbMidSeries.setData(showBb && indicators ? indicators.bbMid : []);
    bbLowerSeries.setData(showBb && indicators ? indicators.bbLower : []);

    if (showDeduct && lastCandles.length) {
      const deductMarkers = [];
      [6, 18, 60, 120, 240].forEach(p => {
        if (lastCandles.length > p) {
          const targetIdx = lastCandles.length - 1 - p, targetBar = lastCandles[targetIdx], cfg = MA_CONFIG.find(m => m.period === p);
          if (targetBar && cfg) deductMarkers.push({ time: targetBar.time, position: 'belowBar', color: cfg.color, shape: 'arrowUp', text: `扣${p}` });
        }
      });
      deductMarkers.sort((a, b) => (toUnixSec(a.time) ?? 0) - (toUnixSec(b.time) ?? 0));
      deductSeries.setData(lastCandles.map(c => ({ time: c.time, value: c.low })));
      deductSeries.setMarkers(deductMarkers);
    } else {
      deductSeries.setData([]); deductSeries.setMarkers([]);
    }
    if (lastCandles.length) updateLegends(lastCandles[keyboardBarIndex >= 0 ? keyboardBarIndex : lastCandles.length - 1]);
  }

  toggleMa.onchange = applyIndicatorVisibility;
  toggleBb.onchange = applyIndicatorVisibility;
  toggleDeduct.onchange = applyIndicatorVisibility;

  function subscribeCloud(sym, intv) {
    if (unsub) unsub();
    const docRef = getDrawDocRef(sym, intv);
    unsub = docRef.onSnapshot(async doc => {
      if (dragState) return;
      const rawData = doc.exists ? doc.data() : {};
      const normalized = normalizeRawDrawings(rawData, intv);
      cloudLines = normalized.lines; cloudShapes = normalized.shapes; markerLabelsState = normalized.markerLabels;
      priceLines.forEach(l => candleSeries.removePriceLine(l));
      priceLines = [];
      cloudLines.forEach(item => priceLines.push(createSolidPriceLine(item, false)));

      if (selectedTarget?.kind === 'line' && !cloudLines[selectedTarget.index]) { selectedTarget = null; deleteSelectedBtn.disabled = true; }
      else if (selectedTarget?.kind === 'shape' && !cloudShapes[selectedTarget.index]) { selectedTarget = null; deleteSelectedBtn.disabled = true; }

      syncPriceLinesStyle(); syncPointsWithCandles(); renderDrawings(); renderDrawingsList(); updateStatusText();
    }, err => {
      statusBadge.style.color = '#ef5350'; statusBadge.textContent = `⚠️ 雲端同步錯誤: ${err.message}`;
    });
  }

  function startLiveRefresh(sym, intv) {
    if (liveTimer) clearInterval(liveTimer);
    const isIntraday = intv === '60m';
    const intervalMs = sym.endsWith('USDT') ? 5000 : (isIntraday ? 15000 : 30000);

    liveTimer = setInterval(async () => {
      if (!lastCandles.length || dragState) return;
      try {
        const res = await window.MarketAPI.fetchCandles(sym, intv, true);
        if (!res?.data?.length) return;
        const mergedMap = new Map(lastCandles.map(c => [c.time, c]));
        res.data.forEach(c => mergedMap.set(c.time, c));
        const mergedCandles = Array.from(mergedMap.values()).sort((a, b) => a.time - b.time);
        lastCandles = mergedCandles;
        candleSeries.setData(lastCandles);
        volumeSeries.setData(lastCandles.map(c => ({ time: c.time, value: c.volume || 0, color: getVolColor(c) })));
        indicators = window.MarketAPI.computeIndicators(lastCandles);
        applyIndicatorVisibility(); computeSubIndicators(lastCandles, currentInterval);
        syncPointsWithCandles(); renderDrawings();
        const activeIdx = keyboardBarIndex >= 0 ? Math.min(keyboardBarIndex, lastCandles.length - 1) : lastCandles.length - 1;
        keyboardBarIndex = activeIdx;
        updateLegends(lastCandles[activeIdx]); updateSubLegend(lastCandles[activeIdx].time);
      } catch (e) {}
    }, intervalMs);
  }

  async function switchSymbol(sym, opts = {}) {
    const { preserveTimeRange = false } = opts;
    if (preserveTimeRange && lastCandles.length) {
      preservedTimeRange = captureCurrentTimeRangeSnapshot();
    } else {
      preservedTimeRange = null;
    }

    const rawTrimmed = String(sym || '').trim().toUpperCase();
    const initialSym = resolveKnownSymbolSuffix(rawTrimmed, false);
    if (!initialSym) return;
    currentSymbol = initialSym;
    saveLastViewedState(currentSymbol, currentInterval);

    const matchedCustom = findWatchlistItem(currentSymbol);
    const matchedBuiltin = findBuiltinWatchlistItem(currentSymbol);
    if (matchedCustom) activeGroupId = matchedCustom.group.id;
    else if (matchedBuiltin) activeGroupId = matchedBuiltin.group.id;
    renderGroupSwitcherBar();

    if ([...symbolSelect.options].some(o => o.value === currentSymbol)) symbolSelect.value = currentSymbol;
    updateFavButtonState();
    selectedTarget = null; hoveredTarget = null; mobileArmedTarget = null; deleteSelectedBtn.disabled = true;
    statusBadge.style.color = '#ffeb3b'; statusBadge.textContent = `⏳ 載入 ${currentSymbol}...`;

    const cachedName = matchedCustom?.item?.label || window.MarketAPI.nameCache[currentSymbol] || favMap[currentSymbol];
    currentName = cachedName || currentSymbol;

    try {
      const res = await window.MarketAPI.fetchCandles(rawTrimmed || currentSymbol, currentInterval, false);
      if (res?.sym && res.sym.toUpperCase() !== currentSymbol.toUpperCase()) {
        currentSymbol = res.sym.toUpperCase();
        saveLastViewedState(currentSymbol, currentInterval);
        if ([...symbolSelect.options].some(o => o.value === currentSymbol)) symbolSelect.value = currentSymbol;
        updateFavButtonState();
      }
      lastCandles = res.data;
      candleSeries.setData(lastCandles);
      volumeSeries.setData(lastCandles.map(c => ({ time: c.time, value: c.volume || 0, color: getVolColor(c) })));
      indicators = window.MarketAPI.computeIndicators(lastCandles);
      applyIndicatorVisibility(); computeSubIndicators(lastCandles, currentInterval);
      applyDefaultVisibleRange(lastCandles);

      keyboardBarIndex = lastCandles.length - 1; activeSnapLabel = '';
      if (lastCandles.length) { updateLegends(lastCandles.at(-1)); updateSubLegend(lastCandles.at(-1).time); }

      subscribeCloud(currentSymbol, currentInterval);
      startLiveRefresh(currentSymbol, currentInterval);
      statusBadge.style.color = '#4caf50'; updateStatusText();

      const requestedSym = currentSymbol;
      const freshName = await window.MarketAPI.fetchChineseName(requestedSym, symbolSelect, favMap);
      if (currentSymbol !== requestedSym) return;

      const latestMatchedCustom = findWatchlistItem(currentSymbol);
      currentName = latestMatchedCustom?.item?.label || freshName || currentSymbol;
      if (lastCandles.length) updateLegends(lastCandles[keyboardBarIndex >= 0 ? keyboardBarIndex : lastCandles.length - 1]);
    } catch (err) {
      statusBadge.style.color = '#ef5350'; statusBadge.textContent = `❌ ${err.message}`;
    }
  }

  function syncCrosshair(srcChart, targetSeriesList, param) {
    if (syncingCross || isDrawMode || dragState) return;
    syncingCross = true;
    try {
      if (!param || param.time === undefined || param.point === undefined || param.point.x < 0) {
        targetSeriesList.forEach(s => s.clearCrosshairPosition());
        activeSnapLabel = '';
        if (lastCandles.length) {
          const fallbackBar = lastCandles[keyboardBarIndex >= 0 ? Math.min(keyboardBarIndex, lastCandles.length - 1) : lastCandles.length - 1];
          updateLegends(fallbackBar); updateSubLegend(fallbackBar.time);
        }
        return;
      }
      const idx = findCandleIndexByTime(param.time);
      if (idx !== -1) keyboardBarIndex = idx;
      const bar = idx !== -1 ? lastCandles[idx] : param.seriesData?.get(candleSeries);
      if (bar) {
        if (srcChart === chart && param.point) {
          const snapped = resolveSnappedPoint(param.point, param.time);
          activeSnapLabel = snapped?.snapLabel || '';
        } else activeSnapLabel = '';
        updateLegends(bar); updateSubLegend(bar.time);
      }

      targetSeriesList.forEach(targetSeries => {
        if (targetSeries === volumeSeries) {
          const vBar = idx !== -1 ? lastCandles[idx] : null;
          if (vBar) volChart.setCrosshairPosition(vBar.volume, param.time, volumeSeries);
        } else if (targetSeries === kdKSeries || targetSeries === bias6Series || targetSeries === macdDifSeries) {
          const subInfo = subDataMap.get(param.time);
          if (subInfo) subChart.setCrosshairPosition(subInfo.anchor, param.time, targetSeries);
        }
      });
    } finally { syncingCross = false; }
  }

  chart.subscribeCrosshairMove(p => syncCrosshair(chart, [volumeSeries, kdKSeries, bias6Series, macdDifSeries], p));
  volChart.subscribeCrosshairMove(p => syncCrosshair(volChart, [candleSeries, kdKSeries, bias6Series, macdDifSeries], p));
  subChart.subscribeCrosshairMove(p => syncCrosshair(subChart, [candleSeries, volumeSeries], p));

  function syncVisibleRange(src, targets) {
    src.timeScale().subscribeVisibleLogicalRangeChange(r => {
      if (!r) return;
      targets.forEach(t => {
        if (t === subChart && subIndicatorContainer.style.display === 'none') return;
        t.timeScale().setVisibleLogicalRange(r);
      });
      scheduleRenderDrawings();
    });
  }
  syncVisibleRange(chart, [volChart, subChart]);
  syncVisibleRange(volChart, [chart, subChart]);
  syncVisibleRange(subChart, [chart, volChart]);

  symbolSelect.onchange = () => {
    const sel = symbolSelect.value;
    const matchedCustom = findWatchlistItem(sel);
    const matchedBuiltin = findBuiltinWatchlistItem(sel);
    if (matchedCustom) activeGroupId = matchedCustom.group.id;
    else if (matchedBuiltin) activeGroupId = matchedBuiltin.group.id;
    renderGroupSwitcherBar();
    switchSymbol(sel);
  };
  intervalSelect.onchange = () => { currentInterval = intervalSelect.value; saveLastViewedState(currentSymbol, currentInterval); switchSymbol(currentSymbol); };
  searchBtn.onclick = () => { const v = customInput.value.trim(); if (v) switchSymbol(v); };
  customInput.onkeydown = e => { if (e.key === 'Enter') searchBtn.click(); };

  favBtn.onclick = async () => {
    const normSym = await resolveVerifiedSymbolCode(currentSymbol, currentInterval);
    const existing = findWatchlistItem(normSym);
    if (existing) {
      existing.group.items.splice(existing.iIdx, 1);
      await saveWatchlistGroups();
      statusBadge.style.color = '#ffeb3b'; statusBadge.textContent = `☆ 已從「${existing.group.name}」移除 ${normSym}`;
    } else {
      const targetGrp = watchlistGroups.find(g => g.id === activeGroupId) || watchlistGroups[0] || { id: 'grp_' + Date.now(), name: '預設自選', items: [] };
      if (!watchlistGroups.includes(targetGrp)) watchlistGroups.push(targetGrp);
      const label = currentName && currentName !== normSym ? currentName : await window.MarketAPI.fetchChineseName(normSym, symbolSelect, favMap);
      targetGrp.items.push({ symbol: normSym, label: label || normSym });
      await saveWatchlistGroups();
      statusBadge.style.color = '#4caf50'; statusBadge.textContent = `★ 已加入「${targetGrp.name}」: ${label || normSym}`;
    }
  };

  manageFavBtn.onclick = () => {
    renderWatchlistManagerModal();
    watchlistBackdrop.classList.add('open');
    if (watchlistModal) watchlistModal.scrollTop = 0;
    if (wlAddSymInput && !wlAddSymInput.value.trim()) {
      wlAddSymInput.value = currentSymbol;
      autoPreviewSymbolName(false);
    }
  };
  closeWlBtn.onclick = () => { pendingInsertAfterIndex = null; syncInsertControls(); watchlistBackdrop.classList.remove('open'); };
  watchlistBackdrop.onclick = e => { if (e.target === watchlistBackdrop) { pendingInsertAfterIndex = null; syncInsertControls(); watchlistBackdrop.classList.remove('open'); } };

  wlAddGroupBtn.onclick = async () => {
    const name = wlNewGroupInput.value.trim();
    if (!name) { alert('請先輸入新族群名稱'); wlNewGroupInput.focus(); return; }
    const newGrp = { id: 'grp_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6), name, items: [] };
    watchlistGroups.push(newGrp); unifiedGroupOrder.push(newGrp.id); saveLocalUnifiedOrder();
    wlNewGroupInput.value = '';
    if (wlTargetGroupSelect) { renderWatchlistManagerModal(); wlTargetGroupSelect.value = newGrp.id; syncInsertControls(); }
    await saveWatchlistGroups();
  };
  wlNewGroupInput.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); wlAddGroupBtn.click(); } };

  if (wlTargetGroupSelect) wlTargetGroupSelect.onchange = () => { pendingInsertAfterIndex = null; syncInsertControls(); renderWatchlistManagerModal(); };
  if (wlInsertAfterSelect) wlInsertAfterSelect.onchange = () => { pendingInsertAfterIndex = wlInsertAfterSelect.value === '' ? null : Number(wlInsertAfterSelect.value); syncInsertControls(); renderWatchlistManagerModal(); };
  if (wlCancelInsertBtn) wlCancelInsertBtn.onclick = () => { pendingInsertAfterIndex = null; syncInsertControls(); renderWatchlistManagerModal(); if (wlLookupHint) wlLookupHint.textContent = '已取消插入位置，改為加在最後面'; };

  let symPreviewTimer = null;
  if (wlLookupNameBtn) wlLookupNameBtn.onclick = async () => { await autoPreviewSymbolName(true); };
  if (wlAddSymInput) {
    wlAddSymInput.addEventListener('input', () => { clearTimeout(symPreviewTimer); symPreviewTimer = setTimeout(() => autoPreviewSymbolName(false), 320); });
    wlAddSymInput.addEventListener('change', () => autoPreviewSymbolName(false));
    wlAddSymInput.onkeydown = async e => {
      if (e.key === 'Enter') {
        e.preventDefault();
        if (wlAddSymInput.value.trim() && !wlAddNameInput.value.trim()) await autoPreviewSymbolName(false);
        wlAddItemBtn.click();
      }
    };
  }

  wlAddItemBtn.onclick = async () => {
    const rawSym = wlAddSymInput.value.trim();
    if (!rawSym) { alert('請先輸入股票代號'); wlAddSymInput.focus(); return; }
    const normSym = await resolveVerifiedSymbolCode(rawSym, currentInterval);
    let customLabel = wlAddNameInput.value.trim();
    if (!customLabel) {
      if (wlLookupHint) wlLookupHint.textContent = `⏳ 正在自動查詢 ${normSym} 名稱...`;
      customLabel = await window.MarketAPI.lookupSymbolName(normSym, symbolSelect, favMap);
    }
    const finalLabel = customLabel || normSym;
    const targetGroupId = wlTargetGroupSelect.value || watchlistGroups[0]?.id;
    let grp = watchlistGroups.find(g => g.id === targetGroupId);
    if (!grp) {
      grp = { id: 'grp_' + Date.now(), name: '預設自選', items: [] };
      watchlistGroups.push(grp); unifiedGroupOrder.push(grp.id); saveLocalUnifiedOrder();
    }
    if (!Array.isArray(grp.items)) grp.items = [];

    const existingInTarget = findWatchlistItem(normSym, grp.id);
    if (existingInTarget) {
      existingInTarget.item.symbol = normSym;
      existingInTarget.item.label = finalLabel;
      pendingInsertAfterIndex = null;
      await saveWatchlistGroups();
      if (wlLookupHint) wlLookupHint.textContent = `✅ 已更新「${grp.name}」中的 ${finalLabel} (${normSym})`;
    } else {
      const newItem = { symbol: normSym, label: finalLabel };
      if (pendingInsertAfterIndex !== null && pendingInsertAfterIndex >= 0 && pendingInsertAfterIndex < grp.items.length) {
        grp.items.splice(pendingInsertAfterIndex + 1, 0, newItem);
        if (wlLookupHint) wlLookupHint.textContent = `✅ 已於「${grp.name}」第 ${pendingInsertAfterIndex + 1} 檔下方插入 ${finalLabel} (${normSym})`;
        pendingInsertAfterIndex = null;
      } else {
        grp.items.push(newItem);
        if (wlLookupHint) wlLookupHint.textContent = `✅ 已加入「${grp.name}」：${finalLabel} (${normSym})`;
      }
      await saveWatchlistGroups();
    }
    wlAddSymInput.value = ''; wlAddNameInput.value = ''; syncInsertControls();
  };

  async function initWatchlistSync() {
    try {
      const [wlDoc, orderDoc] = await Promise.all([
        db.collection('user_settings').doc('watchlist_groups_v1').get(),
        db.collection('user_settings').doc('unified_group_order_v1').get()
      ]);

      if (orderDoc.exists && Array.isArray(orderDoc.data()?.order) && orderDoc.data().order.length) {
        unifiedGroupOrder = orderDoc.data().order.filter(Boolean);
        saveLocalUnifiedOrder();
      } else if (!unifiedGroupOrder.length) {
        const legacyOrderDoc = await db.collection('user_settings').doc('builtin_group_order_v1').get();
        if (legacyOrderDoc.exists && Array.isArray(legacyOrderDoc.data()?.order) && legacyOrderDoc.data().order.length) {
          unifiedGroupOrder = legacyOrderDoc.data().order.filter(Boolean);
          saveLocalUnifiedOrder();
        }
      }

      if (wlDoc.exists && Array.isArray(wlDoc.data()?.groups)) {
        watchlistGroups = sanitizeWatchlistGroups(wlDoc.data().groups);
        if (!watchlistGroups.length) watchlistGroups = cloneDefaultWatchlist();
        saveLocalWatchlist();
      } else {
        const legacyDoc = await db.collection('user_settings').doc('favorites').get();
        const legacyList = Array.isArray(legacyDoc.data()?.list) ? legacyDoc.data().list : [];
        if (legacyList.length) {
          watchlistGroups = [{
            id: 'grp_default',
            name: '我的自選',
            items: legacyList.map(s => ({ symbol: normalizeSymbolCode(s), label: favMap[normalizeSymbolCode(s)] || normalizeSymbolCode(s) }))
          }];
          saveLocalWatchlist();
        }
        await db.collection('user_settings').doc('watchlist_groups_v1').set({ groups: watchlistGroups, updatedAt: Date.now() }, { merge: true });
      }

      buildBuiltinMarketGroups();
      favMap = getFlatFavMap();
      renderWatchlistDropdown(); renderGroupSwitcherBar();
      if (watchlistBackdrop?.classList.contains('open')) renderWatchlistManagerModal();
      watchlistInitialized = true;
    } catch (e) { console.warn('初始化自選分類失敗:', e); }
  }

  document.addEventListener('keydown', async e => {
    const activeTag = document.activeElement?.tagName;
    const isTyping = activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT';
    if (textModalBackdrop.classList.contains('open')) return;

    if (watchlistBackdrop?.classList.contains('open')) {
      if (e.key === 'Escape') { e.preventDefault(); pendingInsertAfterIndex = null; syncInsertControls(); watchlistBackdrop.classList.remove('open'); }
      return;
    }

    if ((e.key === 'z' || e.key === 'Z') && (e.ctrlKey || e.metaKey) && !e.shiftKey) {
      if (!isTyping) { e.preventDefault(); await undoLastAction(); }
      return;
    }

    if (e.key === 'Escape' && isDrawMode) { exitDrawMode(); return; }

    if (!isTyping && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      if (!lastCandles.length) return;
      e.preventDefault();
      const baseIdx = keyboardBarIndex >= 0 ? Math.min(keyboardBarIndex, lastCandles.length - 1) : lastCandles.length - 1;
      moveCrosshairToBarClose(baseIdx + (e.key === 'ArrowRight' ? 1 : -1));
      return;
    }

    if (!isTyping && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      e.preventDefault();
      cycleWatchlistSymbol(e.key === 'ArrowDown' ? 1 : -1);
      return;
    }

    if (!isTyping && (e.key === 'PageUp' || e.key === 'PageDown')) {
      e.preventDefault();
      cycleTimeframe(e.key === 'PageUp' ? -1 : 1);
      return;
    }

    if (!isTyping && (e.key === 'Delete' || e.key === 'Backspace') && selectedTarget) {
      e.preventDefault(); await deleteTarget(selectedTarget);
    }
  });

  (async () => {
    syncAllChartSizes();
    await initWatchlistSync();
    await switchSymbol(currentSymbol);
  })();
}
