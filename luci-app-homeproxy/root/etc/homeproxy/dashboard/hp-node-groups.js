/*
 * NeoHomeProxy — custom node groups for the built-in dashboard
 *
 * The dashboard shipped with HomeProxy is the prebuilt sing-box-dashboard
 * bundle (a hashed React SPA). Rather than forking and rebuilding it, this
 * small add-on module is loaded by index.html right after the bundle and
 * mounts a "Custom node groups" card on the Groups page.
 *
 * The card talks to the /cgi-bin/homeproxy-groups CGI (ucode) which reads
 * and writes the same UCI `homeproxy.group` sections that the LuCI
 * "Client Settings → Node Groups" page uses, then reloads the service.
 *
 * Everything here is plain browser JavaScript with no build step so it
 * survives dashboard updates (see .github/scripts/update-homeproxy-dashboard.sh).
 */

const API_BASE = window.HP_NODE_GROUPS_API || (location.protocol + '//' + location.hostname + '/cgi-bin/homeproxy-groups');
const SECRET_STORAGE_KEY = 'sing-box-dashboard.servers';
const STRATEGY_NAMES = { urltest: 'URLTest', fallback: 'Fallback', balancer: 'Balancer' };
const BALANCER_STRATEGIES = ['round-robin', 'lowest-delay', 'consistent-hashing', 'sticky-sessions', 'pool'];

const MESSAGES = {
	'zh-Hans': {
		title: '自定义节点组',
		hint: '与 HomeProxy「客户端设置 → 节点组」共用同一份配置；保存后 HomeProxy 会自动重新加载，被路由规则引用的组会作为出站生效。',
		new: '新建',
		loading: '加载中…',
		retry: '重试',
		empty: '还没有自定义节点组',
		edit: '编辑',
		delete: '删除',
		disabled: '已停用',
		nodesCount: '{0} 个节点',
		usedBy: '{0} 条规则引用',
		unused: '未被规则引用',
		dialog_new: '新建节点组',
		dialog_edit: '编辑节点组',
		name: '组名',
		namePlaceholder: '例如：AI 服务',
		nameHint: '路由规则通过 group:<组名> 引用该组；改名时会同步更新已引用它的规则。',
		enabled: '启用',
		groupType: '策略',
		type_urltest_full: 'URLTest（自动测速选择最快节点）',
		type_fallback_full: 'Fallback（优先使用靠前的可用节点）',
		type_balancer_full: 'Balancer（按策略分发连接）',
		interval: '测试间隔（秒）',
		intervalPh: '默认 120',
		tolerance: '测速容差（毫秒）',
		tolerancePh: '默认 40',
		failover: '故障转移模式（选定后尽量不切换节点）',
		interrupt: '切换节点时中断已有连接',
		blacklist: '熔断时间（秒）',
		blacklistPh: '默认 300',
		balancerStrategy: '均衡策略',
		'b_round-robin': '轮询',
		'b_lowest-delay': '最低延迟',
		'b_consistent-hashing': '一致性哈希',
		'b_sticky-sessions': '粘性会话',
		'b_pool': '连接池',
		members: '成员节点',
		picked: '已选 {0} 个',
		filterPh: '搜索节点…',
		noNodes: '还没有可用的节点，请先在 HomeProxy 的「节点」页面添加。',
		noMatch: '没有匹配的节点',
		cancel: '取消',
		save: '保存',
		saving: '保存中…',
		saved: '已保存，HomeProxy 正在重新加载配置（若面板显示连接中断，请稍候或点击重试）。',
		deleted: '已删除节点组，HomeProxy 正在重新加载配置。',
		confirmDelete: '确定删除节点组「{0}」吗？引用它的路由规则会回退到主节点。',
		errName: '请填写节点组名称。',
		errNodes: '请至少选择一个节点。',
		errInterval: '测试间隔必须是非负整数。',
		errTolerance: '测速容差必须是非负整数。',
		errBlacklist: '熔断时间必须是非负整数。',
		errLoad: '加载节点组失败',
		errSave: '保存失败',
		errDelete: '删除失败',
		errNetwork: '无法连接节点组管理接口（请确认 HomeProxy 已安装且 uhttpd 正在运行）。',
		errTimeout: '请求超时，请重试。'
	},
	'zh-Hant': {
		title: '自訂節點組',
		hint: '與 HomeProxy「用戶端設定 → 節點組」共用同一份設定；儲存後 HomeProxy 會自動重新載入，被路由規則引用的組會作為出站生效。',
		new: '新增',
		loading: '載入中…',
		retry: '重試',
		empty: '尚未建立自訂節點組',
		edit: '編輯',
		delete: '刪除',
		disabled: '已停用',
		nodesCount: '{0} 個節點',
		usedBy: '{0} 條規則引用',
		unused: '未被規則引用',
		dialog_new: '新增節點組',
		dialog_edit: '編輯節點組',
		name: '組名',
		namePlaceholder: '例如：AI 服務',
		nameHint: '路由規則以 group:<組名> 引用該組；改名時會同步更新已引用它的規則。',
		enabled: '啟用',
		groupType: '策略',
		type_urltest_full: 'URLTest（自動測速選擇最快節點）',
		type_fallback_full: 'Fallback（優先使用靠前的可用節點）',
		type_balancer_full: 'Balancer（依策略分配連線）',
		interval: '測試間隔（秒）',
		intervalPh: '預設 120',
		tolerance: '測速容差（毫秒）',
		tolerancePh: '預設 40',
		failover: '容錯移轉模式（選定後盡量不切換節點）',
		interrupt: '切換節點時中斷現有連線',
		blacklist: '熔斷時間（秒）',
		blacklistPh: '預設 300',
		balancerStrategy: '負載平衡策略',
		'b_round-robin': '輪詢',
		'b_lowest-delay': '最低延遲',
		'b_consistent-hashing': '一致性雜湊',
		'b_sticky-sessions': '黏性工作階段',
		'b_pool': '連線池',
		members: '成員節點',
		picked: '已選 {0} 個',
		filterPh: '搜尋節點…',
		noNodes: '尚無可用節點，請先在 HomeProxy 的「節點」頁面新增。',
		noMatch: '沒有符合的節點',
		cancel: '取消',
		save: '儲存',
		saving: '儲存中…',
		saved: '已儲存，HomeProxy 正在重新載入設定（若面板顯示連線中斷，請稍候或點擊重試）。',
		deleted: '已刪除節點組，HomeProxy 正在重新載入設定。',
		confirmDelete: '確定刪除節點組「{0}」嗎？引用它的路由規則會退回主節點。',
		errName: '請填寫節點組名稱。',
		errNodes: '請至少選擇一個節點。',
		errInterval: '測試間隔必須是非負整數。',
		errTolerance: '測速容差必須是非負整數。',
		errBlacklist: '熔斷時間必須是非負整數。',
		errLoad: '載入節點組失敗',
		errSave: '儲存失敗',
		errDelete: '刪除失敗',
		errNetwork: '無法連線到節點組管理介面（請確認 HomeProxy 已安裝且 uhttpd 正在運作）。',
		errTimeout: '請求逾時，請重試。'
	},
	'en': {
		title: 'Custom node groups',
		hint: 'Shares the same configuration as HomeProxy "Client Settings → Node Groups". Saving reloads HomeProxy automatically; groups referenced by routing rules are applied as outbounds.',
		new: 'New',
		loading: 'Loading…',
		retry: 'Retry',
		empty: 'No custom node groups yet',
		edit: 'Edit',
		delete: 'Delete',
		disabled: 'Disabled',
		nodesCount: '{0} nodes',
		usedBy: '{0} rules',
		unused: 'Not referenced',
		dialog_new: 'New node group',
		dialog_edit: 'Edit node group',
		name: 'Group name',
		namePlaceholder: 'e.g. AI Services',
		nameHint: 'Routing rules reference the group as group:<name>; renaming updates the rules that use it.',
		enabled: 'Enabled',
		groupType: 'Strategy',
		type_urltest_full: 'URLTest (pick the fastest node automatically)',
		type_fallback_full: 'Fallback (use the first available node)',
		type_balancer_full: 'Balancer (distribute connections by strategy)',
		interval: 'Test interval (s)',
		intervalPh: 'Default 120',
		tolerance: 'Test tolerance (ms)',
		tolerancePh: 'Default 40',
		failover: 'Failover mode (keep the node once selected)',
		interrupt: 'Interrupt existing connections on switch',
		blacklist: 'Blacklist timeout (s)',
		blacklistPh: 'Default 300',
		balancerStrategy: 'Balancing strategy',
		'b_round-robin': 'Round-robin',
		'b_lowest-delay': 'Lowest delay',
		'b_consistent-hashing': 'Consistent hashing',
		'b_sticky-sessions': 'Sticky sessions',
		'b_pool': 'Pool',
		members: 'Member nodes',
		picked: '{0} selected',
		filterPh: 'Filter nodes…',
		noNodes: 'No nodes configured yet. Add nodes in HomeProxy first.',
		noMatch: 'No matching nodes',
		cancel: 'Cancel',
		save: 'Save',
		saving: 'Saving…',
		saved: 'Saved. HomeProxy is reloading its configuration (if the dashboard reports a connection error, wait a moment or press Retry).',
		deleted: 'Node group deleted. HomeProxy is reloading its configuration.',
		confirmDelete: 'Delete node group "{0}"? Routing rules using it will fall back to the main node.',
		errName: 'Group name is required.',
		errNodes: 'Select at least one node.',
		errInterval: 'Test interval must be a non-negative integer.',
		errTolerance: 'Test tolerance must be a non-negative integer.',
		errBlacklist: 'Blacklist timeout must be a non-negative integer.',
		errLoad: 'Failed to load node groups',
		errSave: 'Failed to save',
		errDelete: 'Failed to delete',
		errNetwork: 'Cannot reach the node group API (make sure HomeProxy is installed and uhttpd is running).',
		errTimeout: 'Request timed out. Please retry.'
	}
};

function language() {
	const lang = (document.documentElement.lang || 'en').toLowerCase();

	if (lang.startsWith('zh'))
		return (lang.includes('hant') || lang.includes('tw') || lang.includes('hk') || lang.includes('mo')) ? 'zh-Hant' : 'zh-Hans';

	return MESSAGES[lang] ? lang : 'en';
}

function t(key) {
	const dict = MESSAGES[language()] || MESSAGES.en;
	let text = dict[key];

	if (text === undefined)
		text = MESSAGES.en[key] !== undefined ? MESSAGES.en[key] : key;

	for (let i = 1; i < arguments.length; i++)
		text = text.replace('{' + (i - 1) + '}', String(arguments[i]));

	return text;
}

function esc(value) {
	return String(value === undefined || value === null ? '' : value)
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&#39;');
}

/* ------------------------------------------------------------------ */
/* API                                                                 */
/* ------------------------------------------------------------------ */

class ApiError extends Error {}

/* The dashboard keeps the Clash API secret of each configured server in localStorage. */
function currentSecret() {
	try {
		const raw = localStorage.getItem(SECRET_STORAGE_KEY);

		if (!raw)
			return '';

		const store = JSON.parse(raw);
		const servers = store && Array.isArray(store.servers) ? store.servers : [];
		const active = servers.find((srv) => srv && srv.id === store.activeId) || servers[0];

		return (active && typeof active.secret === 'string') ? active.secret : '';
	}
	catch (error) {
		return '';
	}
}

async function apiRequest(method, payload) {
	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), 15000);
	const headers = {};

	const auth = currentSecret();

	if (auth)
		headers.Authorization = 'Bearer ' + auth;

	if (method === 'POST')
		headers['Content-Type'] = 'application/json';

	let response;

	try {
		try {
			response = await fetch(API_BASE, {
				method: method,
				headers: headers,
				body: method === 'POST' ? JSON.stringify(payload) : undefined,
				cache: 'no-store',
				credentials: 'omit',
				signal: controller.signal
			});
		}
		catch (error) {
			throw new ApiError(error && error.name === 'AbortError' ? t('errTimeout') : t('errNetwork'));
		}

		let data = null;

		try {
			data = await response.json();
		}
		catch (error) {
			data = null;
		}

		if (!data || typeof data !== 'object' || typeof data.ok !== 'boolean')
			throw new ApiError(t('errNetwork') + (response && response.status ? ' (HTTP ' + response.status + ')' : ''));

		if (!response.ok || data.ok !== true)
			throw new ApiError(typeof data.error === 'string' && data.error ? data.error : ('HTTP ' + response.status));

		return data;
	}
	finally {
		clearTimeout(timer);
	}
}

/* ------------------------------------------------------------------ */
/* State                                                               */
/* ------------------------------------------------------------------ */

let activePage = null;
let card = null;
let state = null;
let dialogEl = null;
let editingId = null;
let dialogSaving = false;
let flashTimer = 0;
let tickTimer = 0;

function isGroupsRoute() {
	const hash = location.hash.replace(/^#\/?/, '');

	return hash.split('?')[0].split('/')[0] === 'groups';
}

/* ------------------------------------------------------------------ */
/* Card                                                                */
/* ------------------------------------------------------------------ */

function mountCard(page) {
	activePage = page;
	card = document.createElement('div');
	card.id = 'hp-node-groups-card';
	card.className = 'card hp-ng-card';
	page.appendChild(card);

	state = { groups: [], nodes: [], loaded: false, loading: false, error: '', flash: '' };

	card.addEventListener('click', (event) => {
		const target = event.target instanceof Element ? event.target.closest('[data-hp-action]') : null;

		if (!target || !card.contains(target))
			return;

		const action = target.dataset.hpAction;
		const id = target.dataset.id || '';

		if (action === 'new')
			openEditor(null);
		else if (action === 'edit') {
			const group = state ? state.groups.find((item) => item.id === id) : null;

			if (group)
				openEditor(group);
		}
		else if (action === 'delete')
			deleteGroup(id);
		else if (action === 'retry')
			loadGroups();
	});

	renderCard();
	loadGroups();
}

function rowsHtml() {
	return state.groups.map((group) => {
		const id = esc(group.id);
		const label = esc(group.label || group.id);
		const type = STRATEGY_NAMES[group.group_type] || group.group_type || 'URLTest';
		const nodes = Array.isArray(group.nodes) ? group.nodes.length : 0;
		const used = Array.isArray(group.used_by) ? group.used_by : [];
		const usedBadge = used.length
			? `<span class="badge info" title="${esc(used.join(', '))}">${esc(t('usedBy', used.length))}</span>`
			: `<span class="badge">${esc(t('unused'))}</span>`;

		return `
			<div class="hp-ng-row">
				<div class="hp-ng-row-main">
					<div class="hp-ng-row-title">${label}</div>
					<div class="hp-ng-row-meta">
						<span class="badge accent">${esc(type)}</span>
						${group.enabled === false ? `<span class="badge danger">${esc(t('disabled'))}</span>` : ''}
						<span class="badge">${esc(t('nodesCount', nodes))}</span>
						${usedBadge}
					</div>
				</div>
				<div class="hp-ng-row-actions">
					<button type="button" class="button small" data-hp-action="edit" data-id="${id}">${esc(t('edit'))}</button>
					<button type="button" class="button small danger" data-hp-action="delete" data-id="${id}">${esc(t('delete'))}</button>
				</div>
			</div>`;
	}).join('');
}

function renderCard() {
	if (!card || !state)
		return;

	let body = '';

	if (state.flash)
		body += `<div class="hp-ng-flash" role="status">${esc(state.flash)}</div>`;

	if (state.error)
		body += `<div class="hp-ng-errorbox" role="alert"><span>${esc(state.error)}</span><button type="button" class="button small" data-hp-action="retry">${esc(t('retry'))}</button></div>`;

	if (!state.loaded && state.loading)
		body += `<div class="hp-ng-empty">${esc(t('loading'))}</div>`;
	else if (state.loaded)
		body += state.groups.length
			? `<div class="hp-ng-rows">${rowsHtml()}</div>`
			: `<div class="hp-ng-empty">${esc(t('empty'))}</div>`;

	card.innerHTML = `
		<div class="card-header">
			<span>${esc(t('title'))}</span>
			<div class="actions">
				<span class="badge">${state.groups.length}</span>
				<button type="button" class="button small primary" data-hp-action="new">+ ${esc(t('new'))}</button>
			</div>
		</div>
		<p class="hint hp-ng-hint">${esc(t('hint'))}</p>
		${body}`;
}

function scheduleFlashClear() {
	clearTimeout(flashTimer);
	flashTimer = setTimeout(() => {
		if (state) {
			state.flash = '';
			renderCard();
		}
	}, 10000);
}

async function loadGroups() {
	const myCard = card;
	const myState = state;

	if (!myCard || !myState)
		return;

	myState.loading = true;
	myState.error = '';
	renderCard();

	try {
		const data = await apiRequest('GET');

		if (myCard !== card || myState !== state)
			return;

		myState.groups = Array.isArray(data.groups) ? data.groups : [];
		myState.nodes = Array.isArray(data.nodes) ? data.nodes : [];
		myState.loaded = true;
	}
	catch (error) {
		if (myCard !== card || myState !== state)
			return;

		myState.error = error && error.message ? error.message : t('errLoad');
	}
	finally {
		if (myCard === card && myState === state) {
			myState.loading = false;
			renderCard();
		}
	}
}

async function deleteGroup(id) {
	const myState = state;

	if (!myState)
		return;

	const group = myState.groups.find((item) => item.id === id);

	if (!group)
		return;

	if (!window.confirm(t('confirmDelete', group.label || group.id)))
		return;

	try {
		await apiRequest('POST', { action: 'delete', id: id });

		if (myState !== state)
			return;

		myState.flash = t('deleted');
		scheduleFlashClear();
		await loadGroups();
	}
	catch (error) {
		if (myState !== state)
			return;

		myState.error = error && error.message ? error.message : t('errDelete');
		renderCard();
	}
}

/* ------------------------------------------------------------------ */
/* Editor dialog                                                       */
/* ------------------------------------------------------------------ */

function switchHtml(id, on, label) {
	return `<button type="button" class="switch${on ? ' on' : ''}" id="${id}" role="switch" aria-checked="${on ? 'true' : 'false'}" aria-label="${esc(label)}" data-on="${on ? '1' : '0'}"></button>`;
}

function optionHtml(value, label, current) {
	return `<option value="${esc(value)}"${value === current ? ' selected' : ''}>${esc(label)}</option>`;
}

function ensureDialog() {
	if (dialogEl)
		return dialogEl;

	dialogEl = document.createElement('dialog');
	dialogEl.className = 'dialog hp-ng-dialog';
	dialogEl.id = 'hp-node-groups-dialog';
	document.body.appendChild(dialogEl);

	dialogEl.addEventListener('click', (event) => {
		const target = event.target instanceof Element ? event.target : null;

		/* Click on the backdrop closes the dialog */
		if (event.target === dialogEl) {
			dialogEl.close();
			return;
		}

		const toggle = target ? target.closest('.switch') : null;

		if (toggle && dialogEl.contains(toggle)) {
			const on = toggle.classList.toggle('on');

			toggle.dataset.on = on ? '1' : '0';
			toggle.setAttribute('aria-checked', on ? 'true' : 'false');
			return;
		}

		const action = target ? target.closest('[data-hp-action]') : null;

		if (!action || !dialogEl.contains(action))
			return;

		if (action.dataset.hpAction === 'cancel')
			dialogEl.close();
		else if (action.dataset.hpAction === 'save')
			submitEditor();
	});

	dialogEl.addEventListener('change', (event) => {
		const target = event.target;

		if (!(target instanceof Element))
			return;

		if (target.id === 'hp-ng-type')
			syncTypeBlocks();
		else if (target.matches('#hp-ng-nodes input[type="checkbox"]'))
			updatePicked();
	});

	dialogEl.addEventListener('input', (event) => {
		const target = event.target;

		if (target instanceof Element && target.id === 'hp-ng-node-filter')
			applyNodeFilter();
	});

	dialogEl.addEventListener('keydown', (event) => {
		if (event.key !== 'Enter' || !(event.target instanceof HTMLElement))
			return;

		const target = event.target;

		if (target instanceof HTMLInputElement && target.type !== 'checkbox' && target.id !== 'hp-ng-node-filter') {
			event.preventDefault();
			submitEditor();
		}
	});

	dialogEl.addEventListener('close', () => {
		editingId = null;
	});

	return dialogEl;
}

function editorHtml(group) {
	const enabled = group ? group.enabled !== false : true;
	const gtype = group && STRATEGY_NAMES[group.group_type] ? group.group_type : 'urltest';
	const interval = group ? (group.urltest_interval || '') : '';
	const tolerance = group ? (group.urltest_tolerance || '') : '';
	const failover = !!(group && group.urltest_failover);
	const urltestInterrupt = !!(group && group.urltest_interrupt_exist_connections);
	const blacklist = group ? (group.fallback_blacklist_timeout || '') : '';
	const balancerStrategy = (group && BALANCER_STRATEGIES.includes(group.balancer_strategy)) ? group.balancer_strategy : 'round-robin';
	const balancerInterrupt = !!(group && group.balancer_interrupt_exist_connections);
	const selected = new Set(group && Array.isArray(group.nodes) ? group.nodes : []);
	const nodes = state && Array.isArray(state.nodes) ? state.nodes : [];

	const nodeItems = nodes.length
		? nodes.map((node) => `
			<label class="hp-ng-node" data-name="${esc(String(node.name || '').toLowerCase())}">
				<input type="checkbox" value="${esc(node.id)}"${selected.has(node.id) ? ' checked' : ''}>
				<span class="hp-ng-node-name">${esc(node.name || node.id)}</span>
			</label>`).join('')
		: `<div class="hp-ng-empty">${esc(t('noNodes'))}</div>`;

	return `
		<h3>${esc(group ? t('dialog_edit') : t('dialog_new'))}</h3>
		<div class="field">
			<label class="field-label" for="hp-ng-label">${esc(t('name'))}</label>
			<input class="input" id="hp-ng-label" type="text" maxlength="64" autocomplete="off" spellcheck="false" placeholder="${esc(t('namePlaceholder'))}" value="${esc(group ? group.label : '')}">
			<span class="hint">${esc(t('nameHint'))}</span>
		</div>
		<div class="toggle-line">
			<span>${esc(t('enabled'))}</span>
			${switchHtml('hp-ng-enabled', enabled, t('enabled'))}
		</div>
		<div class="field">
			<label class="field-label" for="hp-ng-type">${esc(t('groupType'))}</label>
			<select class="select" id="hp-ng-type">
				${optionHtml('urltest', t('type_urltest_full'), gtype)}
				${optionHtml('fallback', t('type_fallback_full'), gtype)}
				${optionHtml('balancer', t('type_balancer_full'), gtype)}
			</select>
		</div>
		<div class="hp-ng-params" id="hp-ng-params-urltest">
			<div class="hp-ng-grid">
				<div class="field">
					<label class="field-label" for="hp-ng-interval">${esc(t('interval'))}</label>
					<input class="input" id="hp-ng-interval" type="text" inputmode="numeric" autocomplete="off" placeholder="${esc(t('intervalPh'))}" value="${esc(interval)}">
				</div>
				<div class="field">
					<label class="field-label" for="hp-ng-tolerance">${esc(t('tolerance'))}</label>
					<input class="input" id="hp-ng-tolerance" type="text" inputmode="numeric" autocomplete="off" placeholder="${esc(t('tolerancePh'))}" value="${esc(tolerance)}">
				</div>
			</div>
			<div class="toggle-line">
				<span>${esc(t('failover'))}</span>
				${switchHtml('hp-ng-failover', failover, t('failover'))}
			</div>
			<div class="toggle-line">
				<span>${esc(t('interrupt'))}</span>
				${switchHtml('hp-ng-ut-interrupt', urltestInterrupt, t('interrupt'))}
			</div>
		</div>
		<div class="hp-ng-params" id="hp-ng-params-fallback" hidden>
			<div class="field">
				<label class="field-label" for="hp-ng-blacklist">${esc(t('blacklist'))}</label>
				<input class="input" id="hp-ng-blacklist" type="text" inputmode="numeric" autocomplete="off" placeholder="${esc(t('blacklistPh'))}" value="${esc(blacklist)}">
			</div>
		</div>
		<div class="hp-ng-params" id="hp-ng-params-balancer" hidden>
			<div class="field">
				<label class="field-label" for="hp-ng-bstrategy">${esc(t('balancerStrategy'))}</label>
				<select class="select" id="hp-ng-bstrategy">
					${BALANCER_STRATEGIES.map((value) => optionHtml(value, t('b_' + value), balancerStrategy)).join('')}
				</select>
			</div>
			<div class="toggle-line">
				<span>${esc(t('interrupt'))}</span>
				${switchHtml('hp-ng-bal-interrupt', balancerInterrupt, t('interrupt'))}
			</div>
		</div>
		<div class="field">
			<div class="hp-ng-members-head">
				<span class="field-label">${esc(t('members'))}</span>
				<span class="hp-ng-picked" id="hp-ng-picked"></span>
			</div>
			${nodes.length ? `<input class="input" id="hp-ng-node-filter" type="search" autocomplete="off" placeholder="${esc(t('filterPh'))}">` : ''}
			<div class="hp-ng-nodes" id="hp-ng-nodes">${nodeItems}</div>
			<div class="hp-ng-empty hp-ng-nomatch" id="hp-ng-nomatch" style="display: none">${esc(t('noMatch'))}</div>
		</div>
		<p class="hp-ng-error" id="hp-ng-error" role="alert"></p>
		<div class="row-actions dialog-actions">
			<button type="button" class="button" data-hp-action="cancel">${esc(t('cancel'))}</button>
			<button type="button" class="button primary" id="hp-ng-save" data-hp-action="save">${esc(t('save'))}</button>
		</div>`;
}

function dialogNode(selector) {
	return dialogEl ? dialogEl.querySelector(selector) : null;
}

function syncTypeBlocks() {
	const typeSelect = dialogNode('#hp-ng-type');

	if (!typeSelect)
		return;

	for (const name of ['urltest', 'fallback', 'balancer']) {
		const block = dialogNode('#hp-ng-params-' + name);

		if (block)
			block.hidden = (name !== typeSelect.value);
	}
}

function updatePicked() {
	const picked = dialogNode('#hp-ng-picked');

	if (!picked || !dialogEl)
		return;

	const count = dialogEl.querySelectorAll('#hp-ng-nodes input[type="checkbox"]:checked').length;

	picked.textContent = t('picked', count);
}

function applyNodeFilter() {
	if (!dialogEl)
		return;

	const filter = dialogNode('#hp-ng-node-filter');
	const query = filter ? String(filter.value || '').trim().toLowerCase() : '';
	let visible = 0;

	dialogEl.querySelectorAll('#hp-ng-nodes .hp-ng-node').forEach((item) => {
		const show = !query || String(item.dataset.name || '').includes(query);

		item.style.display = show ? '' : 'none';

		if (show)
			visible++;
	});

	const noMatch = dialogNode('#hp-ng-nomatch');

	if (noMatch)
		noMatch.style.display = (visible === 0 && dialogEl.querySelectorAll('#hp-ng-nodes .hp-ng-node').length > 0) ? '' : 'none';
}

function showDialogError(message) {
	const error = dialogNode('#hp-ng-error');

	if (error)
		error.textContent = message || '';
}

function collectForm() {
	const value = (selector) => {
		const node = dialogNode(selector);
		return node ? String(node.value || '').trim() : '';
	};

	const flag = (selector) => {
		const node = dialogNode(selector);
		return !!node && node.dataset.on === '1';
	};

	const payload = {
		action: 'save',
		label: value('#hp-ng-label'),
		enabled: flag('#hp-ng-enabled'),
		group_type: value('#hp-ng-type') || 'urltest',
		nodes: Array.from(dialogEl.querySelectorAll('#hp-ng-nodes input[type="checkbox"]:checked')).map((input) => input.value),
		urltest_interval: value('#hp-ng-interval'),
		urltest_tolerance: value('#hp-ng-tolerance'),
		urltest_failover: flag('#hp-ng-failover'),
		urltest_interrupt_exist_connections: flag('#hp-ng-ut-interrupt'),
		fallback_blacklist_timeout: value('#hp-ng-blacklist'),
		balancer_strategy: value('#hp-ng-bstrategy') || 'round-robin',
		balancer_interrupt_exist_connections: flag('#hp-ng-bal-interrupt')
	};

	if (editingId)
		payload.id = editingId;

	return payload;
}

function validateForm(payload) {
	if (!payload.label)
		return t('errName');

	if (!payload.nodes.length)
		return t('errNodes');

	if (payload.urltest_interval && !/^[0-9]+$/.test(payload.urltest_interval))
		return t('errInterval');

	if (payload.urltest_tolerance && !/^[0-9]+$/.test(payload.urltest_tolerance))
		return t('errTolerance');

	if (payload.fallback_blacklist_timeout && !/^[0-9]+$/.test(payload.fallback_blacklist_timeout))
		return t('errBlacklist');

	return '';
}

function openEditor(group) {
	ensureDialog();

	editingId = group ? group.id : null;
	dialogEl.innerHTML = editorHtml(group);
	syncTypeBlocks();
	updatePicked();
	showDialogError('');
	dialogEl.showModal();

	const nameInput = dialogNode('#hp-ng-label');

	if (nameInput) {
		nameInput.focus();
		nameInput.select();
	}
}

async function submitEditor() {
	if (dialogSaving || !dialogEl)
		return;

	const payload = collectForm();
	const problem = validateForm(payload);

	if (problem) {
		showDialogError(problem);
		return;
	}

	const myState = state;
	const saveButton = dialogNode('#hp-ng-save');

	dialogSaving = true;
	showDialogError('');

	if (saveButton) {
		saveButton.disabled = true;
		saveButton.textContent = t('saving');
	}

	try {
		await apiRequest('POST', payload);

		dialogEl.close();

		if (myState && myState === state) {
			myState.flash = t('saved');
			scheduleFlashClear();
			await loadGroups();
		}
	}
	catch (error) {
		showDialogError(error && error.message ? error.message : t('errSave'));
	}
	finally {
		dialogSaving = false;

		if (saveButton) {
			saveButton.disabled = false;
			saveButton.textContent = t('save');
		}
	}
}

/* ------------------------------------------------------------------ */
/* Mounting                                                            */
/* ------------------------------------------------------------------ */

function tick() {
	tickTimer = 0;

	const page = document.querySelector('#root .page');

	if (!isGroupsRoute() || !page) {
		if (dialogEl && dialogEl.open)
			dialogEl.close();

		return;
	}

	if (!card || !page.contains(card) || activePage !== page) {
		mountCard(page);
		return;
	}

	/* Keep the card after the dynamically rendered group cards. */
	if (page.lastElementChild !== card)
		page.appendChild(card);
}

function scheduleTick() {
	if (tickTimer)
		return;

	tickTimer = setTimeout(tick, 60);
}

function injectStyles() {
	if (document.getElementById('hp-node-groups-style'))
		return;

	const style = document.createElement('style');
	style.id = 'hp-node-groups-style';
	style.textContent = `
#hp-node-groups-card { margin-top: var(--space-16, 16px); }
#hp-node-groups-card .hp-ng-hint { margin: 0 0 var(--space-12, 12px); }
#hp-node-groups-card .hp-ng-rows { display: flex; flex-direction: column; }
#hp-node-groups-card .hp-ng-row { display: flex; flex-wrap: wrap; gap: var(--space-10, 10px); align-items: center; padding: var(--space-12, 12px) 0; border-top: 1px solid var(--border, rgba(127, 127, 127, 0.25)); }
#hp-node-groups-card .hp-ng-row:first-child { padding-top: 0; border-top: 0; }
#hp-node-groups-card .hp-ng-row-main { flex: 1 1 200px; min-width: 0; }
#hp-node-groups-card .hp-ng-row-title { font-weight: var(--weight-semibold, 600); overflow-wrap: anywhere; }
#hp-node-groups-card .hp-ng-row-meta { display: flex; flex-wrap: wrap; gap: var(--space-6, 6px); align-items: center; margin-top: var(--space-6, 6px); }
#hp-node-groups-card .hp-ng-row-actions { display: flex; gap: var(--space-8, 8px); margin-inline-start: auto; }
#hp-node-groups-card .hp-ng-empty { padding: var(--space-12, 12px) 0; font-size: var(--text-sm, 13px); color: var(--text-faint, #888); text-align: center; }
#hp-node-groups-card .hp-ng-errorbox { display: flex; flex-wrap: wrap; gap: var(--space-10, 10px); align-items: center; justify-content: space-between; padding: var(--space-10, 10px) var(--space-12, 12px); margin-bottom: var(--space-12, 12px); font-size: var(--text-sm, 13px); color: var(--danger, #d33); background: var(--danger-soft, rgba(221, 51, 51, 0.12)); border-radius: var(--radius-md, 8px); }
#hp-node-groups-card .hp-ng-flash { padding: var(--space-10, 10px) var(--space-12, 12px); margin-bottom: var(--space-12, 12px); font-size: var(--text-sm, 13px); color: var(--good, #1a7f37); background: var(--good-soft, rgba(26, 127, 55, 0.12)); border-radius: var(--radius-md, 8px); }
.hp-ng-dialog .hp-ng-grid { display: grid; grid-template-columns: 1fr 1fr; gap: var(--space-10, 10px); }
.hp-ng-dialog .hp-ng-grid .field { margin-bottom: 0; }
.hp-ng-dialog .hp-ng-params[hidden] { display: none; }
.hp-ng-dialog .hp-ng-members-head { display: flex; align-items: center; justify-content: space-between; }
.hp-ng-dialog .hp-ng-picked { font-size: var(--text-sm, 13px); color: var(--text-faint, #888); }
.hp-ng-dialog .hp-ng-nodes { display: flex; flex-direction: column; gap: 2px; max-height: 220px; padding: var(--space-6, 6px); overflow-y: auto; background: var(--card, transparent); border: 1px solid var(--border, rgba(127, 127, 127, 0.25)); border-radius: var(--radius-lg, 12px); }
.hp-ng-dialog .hp-ng-node { display: flex; gap: var(--space-10, 10px); align-items: center; padding: 8px 10px; font-size: var(--text-base, 15px); cursor: pointer; border-radius: var(--radius-md, 8px); }
.hp-ng-dialog .hp-ng-node:hover { background: var(--hover, rgba(127, 127, 127, 0.12)); }
.hp-ng-dialog .hp-ng-node input { flex-shrink: 0; width: 16px; height: 16px; margin: 0; accent-color: var(--accent, #3b82f6); }
.hp-ng-dialog .hp-ng-node-name { overflow-wrap: anywhere; }
.hp-ng-dialog .hp-ng-nomatch { padding: var(--space-12, 12px) 0; }
.hp-ng-dialog .hp-ng-error { margin: var(--space-10, 10px) 0 0; font-size: var(--text-sm, 13px); color: var(--danger, #d33); }
.hp-ng-dialog .hp-ng-error:empty { display: none; }
.hp-ng-dialog .row-actions { margin-top: var(--space-14, 14px); }
`;
	document.head.appendChild(style);
}

function start() {
	injectStyles();

	const root = document.getElementById('root') || document.body;
	const observer = new MutationObserver(scheduleTick);

	observer.observe(root, { childList: true, subtree: true });
	window.addEventListener('hashchange', scheduleTick);
	scheduleTick();
}

if (document.readyState === 'loading')
	document.addEventListener('DOMContentLoaded', start);
else
	start();