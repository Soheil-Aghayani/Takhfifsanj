/* ===== UI: ONE Shadow-DOM panel. Reads only from App.state. ===== */
const UI = (() => {
  const HOST_ID = 'ghafel-pro-host';
  const ICONS = SolarIcons;
  const CSS = `
:host{all:initial;direction:rtl;font-family:Vazirmatn,"Noto Sans Arabic",Tahoma,system-ui,"Segoe UI",Arial,sans-serif;font-size:13px;line-height:1.55;position:fixed;z-index:2147483646}
*{box-sizing:border-box;font-family:inherit}
.dark{--bg:#0e1014;--panel:#15181e;--card:#1d222a;--ink:#f3f4f6;--mut:#a7abb4;--acc:#d4aa45;--acc2:#f0c65a;--on-acc:#15171b;--warn:#edbd58;--bad:#ed7777;--good:#78c99a;--good-soft:rgba(120,201,154,.1);--warn-soft:rgba(237,189,88,.11);--line:#343943;--shadow:0 16px 46px rgba(0,0,0,.52);--chart-official:#9a8ef0;--chart-label:#a7abb4;--chart-local:#f0c65a;--chart-min:#78c99a;--scroll-thumb:rgba(167,171,180,.48);--scroll-hover:rgba(240,198,90,.78)}
.light{--bg:#fbf8ef;--panel:#fff;--card:#f7efd8;--ink:#201c10;--mut:#8a7a4e;--acc:#b8860b;--acc2:#8a6d00;--on-acc:#fff;--warn:#b45309;--warn-soft:rgba(180,83,9,.1);--bad:#dc2626;--good:#16804a;--good-soft:rgba(22,128,74,.1);--line:#e8dcb5;--shadow:0 12px 40px rgba(120,96,20,.22);--chart-official:#8b5cf6;--chart-label:#a9a6d6;--chart-local:#fbbf24;--chart-min:#34d399;--scroll-thumb:rgba(138,122,78,.42);--scroll-hover:rgba(184,134,11,.72)}
.wrap{color:var(--ink)}
#pill{all:unset;cursor:pointer;display:inline-flex;gap:7px;align-items:center;padding:9px 16px;border-radius:999px;background:linear-gradient(135deg,#1a1a1a,#000);border:1px solid #d4af37;color:#f1c94e;font-weight:700;box-shadow:var(--shadow);user-select:none;font-family:inherit;font-size:13px}
.icon{display:inline-block;width:16px;height:16px;flex:0 0 auto;vertical-align:middle}.icon-sm{width:14px;height:14px}
.brand-logo{display:block;object-fit:contain;border-radius:0;background:transparent}
#pill:hover{filter:brightness(1.1)}
#panel{position:relative;display:none;width:min(420px,calc(100vw - 20px));height:min(62vh,560px);max-height:min(62vh,560px);min-height:min(320px,62vh,calc(100vh - 16px));flex-direction:column;background:var(--panel);border:1px solid var(--line);border-radius:18px;box-shadow:var(--shadow);overflow:hidden}
#panel.open{display:flex}
#panel.wide{width:min(560px,calc(100vw - 20px))}
@supports (height:1dvh){#panel{height:min(62dvh,560px);max-height:min(62dvh,560px);min-height:min(320px,62dvh,calc(100dvh - 16px))}}
@media(max-width:560px){#panel.wide{width:min(420px,calc(100vw - 16px))}}
header,.hero{flex-shrink:0}
.tb{width:100%;border-collapse:collapse;font-size:12px}.tb td{padding:5px 3px;border-bottom:1px solid var(--line);vertical-align:middle}.tb th{padding:4px 3px;color:var(--mut);font-size:10px;font-weight:600;text-align:right;border-bottom:1px solid var(--line)}.tb tr.best td{background:rgba(52,211,153,.08)}.dot{width:8px;height:8px;border-radius:50%;display:inline-block;margin-left:4px}.dot.high{background:var(--acc2)}.dot.medium{background:var(--warn)}.dot.low{background:var(--bad)}
input[type=text]{min-width:0}#q{flex:1}
.tabs{position:relative;z-index:2;background:var(--panel)}
.body{min-height:0;overscroll-behavior:contain;position:relative}
#panel.compact .meta{display:none}#panel.compact .price{font-size:16px;margin:0}#panel.compact .name{-webkit-line-clamp:1;font-size:12px}#panel.compact .hero{padding:6px 14px}
#pill{touch-action:none}header{touch-action:none}
header{cursor:move;padding:12px 14px 10px;background:linear-gradient(135deg,rgba(212,175,55,.18),rgba(0,0,0,.25));border-bottom:1px solid var(--line);position:relative}
.brand{font-weight:800;font-size:15px;letter-spacing:.2px}.brand b{color:var(--acc2)}
.x{all:unset;cursor:pointer;position:absolute;left:10px;top:10px;display:flex;align-items:center;justify-content:center;width:26px;height:26px;border-radius:8px;color:var(--mut)}.x .icon{width:15px;height:15px}.x:hover{background:var(--card);color:var(--ink)}
.x2{left:40px}.x3{left:70px}
.hero{padding:10px 14px;border-bottom:1px solid var(--line)}
.hero-main{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;direction:rtl}
.name{font-weight:700;font-size:13px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.hero-main .name{flex:1 1 auto;min-width:0;overflow-wrap:anywhere}
.hero-main .price{flex:0 0 auto;max-width:44%;margin:0;text-align:left;white-space:nowrap}
.price{font-size:24px;font-weight:800;color:var(--acc2);margin:2px 0}.price small{font-size:12px;color:var(--mut);font-weight:400}
.meta{font-size:11px;color:var(--mut)}.meta s{opacity:.8}
.workspace{display:flex;flex:1 1 auto;min-height:0;flex-direction:column;overflow:hidden}
.tabs{position:relative;z-index:2;display:flex;flex:0 0 60px;flex-direction:row;width:100%;min-height:60px;align-items:center;gap:8px;padding:8px 10px;overflow:hidden;border-bottom:1px solid var(--line);background:var(--panel);isolation:isolate}
.tab-main{direction:rtl;display:grid;flex:1 1 0;grid-template-columns:repeat(5,minmax(0,1fr));align-items:center;gap:4px;min-width:0;height:44px}
.tab-indicator{position:absolute;z-index:1;left:0;top:10px;width:0;height:40px;border-radius:999px;background:linear-gradient(145deg,var(--acc2),var(--acc));box-shadow:0 4px 12px color-mix(in srgb,var(--acc) 20%,transparent);pointer-events:none;transform:translateZ(0);transform-origin:0 0;will-change:transform}
.tab{all:unset;box-sizing:border-box;position:relative;z-index:2;cursor:pointer;display:inline-flex;flex:1 1 0;align-items:center;justify-content:center;width:auto;min-width:0;height:44px;padding:4px 5px;overflow:hidden;border-radius:12px;color:var(--mut);font-size:11px;font-family:inherit;transition:color .18s ease,flex-grow .28s cubic-bezier(.22,1,.36,1)}
.tab:focus-visible{outline:2px solid var(--acc2);outline-offset:1px}
.tab-icon{position:absolute;left:50%;top:50%;display:inline-flex;align-items:center;justify-content:center;flex:0 0 22px;width:22px;height:22px;line-height:0;transform:translate(-50%,-50%);transition:opacity .18s ease,transform .28s cubic-bezier(.22,1,.36,1),visibility 0s linear 0s;}
.tab-icon .icon{display:block;width:18px;height:18px}
.tab-label{position:absolute;top:50%;left:50%;width:calc(100% - 6px);overflow:hidden;text-align:center;white-space:normal;overflow-wrap:anywhere;line-height:1.2;opacity:0;transform:translate(-50%,-50%) scale(.96);pointer-events:none;transition:opacity .16s ease,transform .24s cubic-bezier(.22,1,.36,1)}
.tab.on{flex:1 1 0;min-width:0;padding-inline:5px;background:transparent;color:var(--on-acc);font-weight:800}
.tab.on .tab-icon{visibility:hidden;opacity:0;transform:translate(-50%,-50%) scale(.72);transition-delay:0s,0s,.18s}
.tab.on .tab-label{position:static;top:auto;left:auto;width:100%;max-width:100%;flex:0 1 auto;overflow:visible;text-overflow:clip;opacity:1;transform:none}
.tab-indicator{transition:none}
.diagnostics-option{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:8px 0}
.diagnostics-option-copy{display:flex;align-items:center;gap:10px;min-width:0}
.diagnostics-option-copy>.icon{flex:0 0 20px;width:20px;height:20px;color:var(--acc2)}
.diagnostics-option-copy b,.diagnostics-option-copy small{display:block}
.diagnostics-option-copy b{font-size:11.5px}
.diagnostics-option-copy small{margin-top:3px;color:var(--mut);font-size:10px;line-height:1.5}
.diagnostics-option .btn{flex:0 0 auto}
.body{direction:rtl;min-width:0;padding:12px 14px;overflow-y:auto;flex:1 1 auto;scrollbar-width:thin;scrollbar-color:var(--scroll-thumb) var(--panel);scrollbar-gutter:stable;overscroll-behavior:contain}
.body-content{position:relative;z-index:1;min-height:100%;transform-origin:center;will-change:opacity,transform}
.tab-morph-overlay{position:absolute;z-index:4;pointer-events:none;transform-origin:0 0;border:1px solid color-mix(in srgb,var(--acc2) 70%,var(--line));background:var(--acc2);box-shadow:0 8px 28px color-mix(in srgb,var(--acc) 24%,transparent);will-change:transform,border-radius,background-color,opacity}
.body::-webkit-scrollbar{width:7px}
.body::-webkit-scrollbar-track{background:var(--panel);border-radius:999px}
.body::-webkit-scrollbar-thumb{background:var(--scroll-thumb);border:2px solid var(--panel);border-radius:999px;min-height:32px}
.body::-webkit-scrollbar-thumb:hover{background:var(--scroll-hover);border-width:1px}
.card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:10px 12px;margin-bottom:9px}
.card-title{display:flex;align-items:center;gap:7px}
details.card summary{cursor:pointer;list-style:none}details.card summary::-webkit-details-marker{display:none}details.card[open] summary{margin-bottom:5px}
.row{display:flex;align-items:center;justify-content:space-between;gap:8px}
.btn{all:unset;cursor:pointer;padding:7px 12px;border-radius:10px;background:linear-gradient(135deg,var(--acc2),var(--acc));color:#fff;font-weight:700;font-size:12px;text-align:center;font-family:inherit;box-shadow:0 2px 6px rgba(0,0,0,.12);transition:filter .14s ease,transform .14s ease,box-shadow .14s ease}
.btn:hover:not([disabled]){filter:brightness(1.07);transform:translateY(-1px);box-shadow:0 4px 10px rgba(0,0,0,.18)}.btn:active:not([disabled]){transform:translateY(0);box-shadow:none}
.btn.sec{background:var(--card);color:var(--ink);border:1px solid var(--line)}.btn.bad{background:var(--bad);color:#fff}.btn[disabled]{opacity:.5;cursor:default}
.btn.icon-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;white-space:nowrap}.btn.icon-btn .icon{width:15px;height:15px}
.btn.icon-only{width:40px;height:40px;padding:0;flex:0 0 40px}
.btns{display:flex;gap:6px;flex-wrap:wrap;margin:6px 0 10px}
.compare-actions{display:flex;align-items:center;gap:8px;margin:4px 0 10px}
.compare-actions .primary-action{display:flex;align-items:center;justify-content:center;gap:7px;flex:1;min-height:40px}
.manual-search{display:flex;align-items:center;gap:6px;margin-bottom:9px;padding:4px;border:1px solid var(--line);border-radius:12px;background:var(--card)}
.manual-search input[type=text]{flex:1;min-width:0;height:36px;padding:5px 9px;border:0;background:transparent;box-shadow:none}
.manual-search .btn{width:38px;height:38px;padding:0;flex:0 0 38px}
.page-compare-card{margin-top:10px}.page-compare-card>summary{display:flex;align-items:center;justify-content:space-between;gap:8px;font-weight:700}.page-compare-card>summary::after{content:"";width:8px;height:8px;flex:0 0 8px;border-inline-end:1.5px solid currentColor;border-bottom:1.5px solid currentColor;transform:rotate(45deg);transition:transform .18s ease}.page-compare-card[open]>summary::after{transform:rotate(225deg)}.page-compare-summary{display:flex;align-items:center;gap:7px;min-width:0}.page-compare-body{padding-top:9px}.page-compare-actions{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px}.page-compare-products{display:grid;gap:7px;max-height:190px;overflow:auto;margin:8px 0}.page-product-choice{display:grid;grid-template-columns:20px minmax(0,1fr);align-items:center;gap:8px;min-height:46px;padding:7px 9px;border:1px solid var(--line);border-radius:10px;background:var(--panel)}.page-product-choice input{width:17px;height:17px;accent-color:var(--acc);margin:0}.page-product-choice-copy{display:grid;gap:3px;min-width:0}.page-product-choice-copy b{font-size:11px;line-height:1.45;overflow-wrap:anywhere}.page-product-choice-copy small{display:flex;align-items:center;gap:5px;color:var(--mut);font-size:10px;flex-wrap:wrap}.page-product-choice-copy small .brand-logo{width:13px;height:13px;object-fit:contain}.page-compare-error{color:var(--mut);font-size:11px;line-height:1.5;margin:7px 0}.page-comparison-wrap{max-width:100%;overflow:auto;overscroll-behavior:contain;border:1px solid var(--line);border-radius:10px}.page-comparison-table{width:100%;min-width:430px;border-collapse:collapse;font-size:11px}.page-comparison-table th,.page-comparison-table td{padding:8px 7px;text-align:right;vertical-align:top;border-bottom:1px solid var(--line);min-width:84px;max-width:170px;overflow-wrap:anywhere}.page-comparison-table th:first-child,.page-comparison-table td:first-child{position:sticky;right:0;z-index:1;background:var(--card);min-width:68px;color:var(--mut)}.page-comparison-table thead th{background:var(--panel);font-weight:700}.page-comparison-table tr:last-child td{border-bottom:0}.page-comparison-table tr.compare-different td:not(:first-child){background:var(--warn-soft)}.page-comparison-table a{color:var(--ink);text-decoration:none}.page-comparison-table a:hover{text-decoration:underline}.page-compare-note{margin:7px 1px 0;color:var(--mut);font-size:10px;line-height:1.5}
.search-progress{display:flex;align-items:center;gap:8px;margin:6px 0 10px;color:var(--ink);font-size:11px}
.search-progress::before{content:"";width:12px;height:12px;border:2px solid var(--line);border-top-color:var(--accent,#efc457);border-radius:50%;animation:search-spin 1s linear infinite}
@keyframes search-spin{to{transform:rotate(360deg)}}
@media(prefers-reduced-motion:reduce){.search-progress::before{animation:none}}
.source-row{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 10px}
.source-chip{all:unset;box-sizing:border-box;display:inline-flex;align-items:center;gap:5px;padding:3px 8px;border-radius:999px;border:1px solid var(--line);color:var(--mut);font-size:10.5px;line-height:1.4;cursor:pointer;transition:color .16s ease,border-color .16s ease,background-color .16s ease,opacity .16s ease}
.source-chip .icon{width:14px;height:14px}
.source-chip-icon{display:grid;place-items:center;flex:0 0 16px;width:16px;height:16px;color:var(--acc2)}
.source-chip.good{color:var(--good)}.source-chip.warn{color:var(--warn)}.source-chip.bad{color:var(--bad)}
.source-chip:hover,.source-chip:focus-visible{border-color:var(--acc2);color:var(--ink)}
.source-chip:focus-visible,.source-filter-reset:focus-visible{outline:2px solid var(--acc2);outline-offset:2px}
.source-chip.filter-selected{border-color:var(--acc2);background:var(--warn-soft);color:var(--ink);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--acc2) 24%,transparent)}
.source-chip.filter-excluded{opacity:.48}
.source-filter-reset{all:unset;box-sizing:border-box;display:inline-flex;align-items:center;gap:4px;padding:3px 8px;border:1px solid var(--line);border-radius:999px;color:var(--mut);font-size:10px;cursor:pointer}
.source-filter-reset:hover{border-color:var(--acc2);color:var(--ink)}.source-filter-reset .icon{width:13px;height:13px}
.empty-state{display:grid;grid-template-columns:36px minmax(0,1fr);align-items:start;gap:10px;padding:12px;border:1px solid var(--line);border-radius:12px;background:var(--card);margin-block-end:10px}
.body-content > .card + .card,.body-content > .card + .empty-state,.body-content > .empty-state + .card,.body-content > .empty-state + .empty-state{margin-block-start:12px}
.empty-state-icon{display:grid;place-items:center;width:34px;height:34px;border-radius:10px;color:var(--warn);background:var(--warn-soft)}
.empty-state-copy{min-width:0}
.empty-state-copy b{display:block;margin:0 0 3px;color:var(--ink);font-size:12px}
.empty-state-copy p{margin:0;color:var(--mut);font-size:11px;line-height:1.55}
.empty-state-action{grid-column:2;justify-self:start;margin-top:2px}
.empty-state-actions{grid-column:2;display:flex;align-items:center;gap:7px;flex-wrap:wrap;margin-top:2px}
.history-toolbar{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:2px 0 10px}
.history-ranges{display:flex;align-items:center;gap:4px}
.history-ranges .btn{padding:6px 9px}
.history-status{display:flex;align-items:center;gap:10px;padding:12px;border:1px solid var(--line);border-radius:12px;background:var(--card);margin-bottom:10px}
.history-status-icon{display:grid;place-items:center;flex:0 0 36px;width:36px;height:36px;border-radius:11px;color:var(--warn);background:var(--warn-soft)}
.history-status-copy{flex:1;min-width:0}
.history-status-copy b{display:block;color:var(--ink);font-size:12px}
.history-status-copy p{margin:3px 0 0;color:var(--mut);font-size:11px;line-height:1.5}
.history-countdown{flex:0 0 auto;text-align:center;color:var(--warn);font-size:16px;font-variant-numeric:tabular-nums}
.history-countdown small{display:block;color:var(--mut);font-size:9px;font-weight:500}
.history-cache-label{margin-top:4px}
.rejected-results{margin:12px 0;padding:10px 12px}
.rejected-results summary{display:flex;align-items:center;gap:8px;list-style:none;cursor:pointer;color:var(--mut);font-size:11px}
.rejected-results summary::-webkit-details-marker{display:none}
.rejected-results summary>.icon{width:16px;height:16px;color:var(--acc2)}
.rejected-results summary b{flex:1;color:var(--ink);font-size:11.5px}
.rejected-results summary small{font-size:10px}
.variant-unverified-note{margin:8px 0;color:var(--mut);font-size:10.5px;line-height:1.55}
.rejected-results summary:after{content:"";width:7px;height:7px;border-left:1.5px solid currentColor;border-bottom:1.5px solid currentColor;transform:rotate(-45deg);transition:transform .18s ease}
.rejected-results[open] summary:after{transform:rotate(135deg)}
.rejected-provider{padding-top:9px;margin-top:9px;border-top:1px solid var(--line)}
.rejected-provider-title{display:flex;align-items:center;gap:6px;color:var(--ink);font-size:10.5px;font-weight:700}
.rejected-provider-title>.icon,.rejected-provider-title .brand-logo{width:15px;height:15px}
.rejected-provider ul{margin-top:4px;color:var(--mut);font-size:10.5px}
.watch-head{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:0;padding:11px 12px;border:1px solid var(--line);border-radius:13px;background:linear-gradient(135deg,var(--warn-soft),var(--card))}
.watch-layout{display:grid;gap:12px}
.watch-layout>*{margin:0!important}
.watch-head-copy{display:flex;align-items:center;gap:9px;min-width:0}
.watch-head-icon{display:grid;place-items:center;flex:0 0 32px;width:32px;height:32px;border-radius:10px;background:var(--warn-soft);color:var(--acc2)}
.watch-head-copy b{display:block;color:var(--ink);font-size:12px}
.watch-head-copy small{display:block;margin-top:1px;color:var(--mut);font-size:10px}
.watch-count{display:inline-flex;align-items:center;justify-content:center;min-width:24px;height:22px;padding:0 7px;border:1px solid var(--line);border-radius:999px;background:var(--card);color:var(--mut);font-size:10px;font-variant-numeric:tabular-nums}
.watch-current{padding:10px 11px;margin-bottom:10px}
.watch-current-top,.watch-item-top,.watch-item-bottom{display:flex;align-items:center;justify-content:space-between;gap:9px}
.watch-current-top .switch-row{flex:0 0 auto;min-height:38px;padding:0;border:0}
.watch-current-name{margin:7px 0 5px;font-size:11.5px;font-weight:700;line-height:1.5}
.watch-current-price{display:flex;align-items:baseline;gap:6px;color:var(--mut);font-size:10px}
.watch-current-price b{color:var(--acc2);font-size:15px;font-variant-numeric:tabular-nums}
.watch-target-row{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:8px;padding-top:8px;border-top:1px solid var(--line)}
.watch-target-row label{color:var(--mut);font-size:10.5px}
.watch-target-controls{display:flex;align-items:center;gap:6px}
.watch-target-controls input{width:122px!important;height:34px;text-align:center;direction:ltr;font-variant-numeric:tabular-nums}
.watch-target-controls button{flex:0 0 38px;width:38px;height:34px;padding:0;color:var(--on-acc)}
.watch-list-title{display:flex;align-items:center;justify-content:space-between;margin:12px 2px 7px;font-size:12px;font-weight:700}
.watch-list-title small{color:var(--mut);font-size:10px;font-weight:500}
.watch-list{display:grid;gap:12px;margin-top:0}
.watch-item{margin:0;padding:10px 11px;border-radius:12px}
.watch-item.current{border-color:color-mix(in srgb,var(--acc2) 72%,var(--line))}
.watch-item-copy{min-width:0;flex:1}
.watch-item-copy b{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12px;line-height:1.5}
.watch-item-copy span{display:block;margin-top:2px;color:var(--mut);font-size:10px}
.watch-item-actions{display:flex;align-items:center;gap:4px;flex:0 0 auto}
.watch-item-actions .btn.icon-only{width:34px;height:34px;flex-basis:34px}
.watch-item-bottom{margin-top:9px;align-items:center;justify-content:flex-start;flex-wrap:wrap;gap:7px 12px}
.watch-item-price{color:var(--acc2);font-size:15px;font-weight:800;font-variant-numeric:tabular-nums;white-space:nowrap}
.money{display:inline-flex;align-items:center;gap:3px;direction:rtl;vertical-align:middle;white-space:nowrap}
.money .currency-symbol{display:block;flex:0 0 var(--money-icon-size,16px);width:var(--money-icon-size,16px);height:var(--money-icon-size,16px);color:currentColor}
.offer-info{display:inline-block;min-width:0}
.offer-info>summary{display:inline-flex;align-items:center;gap:4px;list-style:none;cursor:pointer}
.offer-info>summary::-webkit-details-marker{display:none}
.offer-info>summary .icon{width:13px;height:13px}
.offer-info-body{display:block;margin:5px 0 2px;padding:6px 8px;border:1px solid var(--line);border-radius:8px;background:var(--panel);color:var(--mut);font-size:10px;line-height:1.55;overflow-wrap:anywhere}
.offer-info-row{display:flex;align-items:center;gap:5px;flex-wrap:wrap;margin-top:4px}
.offer-info[open]{flex:1 1 100%}
.match-score{font-variant-numeric:tabular-nums;direction:rtl}
.watch-item-target{display:inline-flex;align-items:center;gap:4px;color:var(--mut);font-size:10px;white-space:nowrap}
.watch-item-target b{color:var(--ink);font-size:11px;font-variant-numeric:tabular-nums}
.watch-item-state{display:inline-flex;align-items:center;gap:4px;margin-right:auto;padding:3px 7px;border:1px solid var(--line);border-radius:999px;font-size:9.5px;white-space:nowrap}
.watch-item-state.good{color:var(--good)}
.watch-item-state.warn{color:var(--warn)}
.watch-empty{margin-top:8px}
.collection-manager{padding:11px 12px;margin:0 0 12px;background:var(--card);border:1px solid var(--line);border-radius:12px}
.collection-manager-head{display:flex;align-items:center;justify-content:space-between;gap:8px}
.collection-manager-title{display:flex;align-items:center;gap:8px;min-width:0}
.collection-manager-title>.icon{width:18px;height:18px;color:var(--acc2)}
.collection-manager-title b{display:block;font-size:12px;font-weight:800}
.collection-pills{display:flex;flex-wrap:wrap;gap:7px;margin-top:10px;padding:0;overflow:visible}
.collection-pill{all:unset;box-sizing:border-box;display:inline-flex;align-items:center;gap:6px;flex:0 1 auto;max-width:100%;min-height:36px;padding:6px 10px;border:1px solid var(--line);border-radius:11px;background:var(--panel);color:var(--mut);font-size:10.5px;cursor:pointer;transition:color .16s ease,border-color .16s ease,background .16s ease}
.collection-pill:hover,.collection-pill[aria-pressed="true"]{color:var(--ink);border-color:var(--acc2);background:var(--warn-soft)}
.collection-pill[aria-pressed="true"]{box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--acc2) 30%,transparent)}
.collection-pill .icon{width:14px;height:14px;color:var(--acc2)}
.collection-create-form{display:grid;gap:8px;margin-top:10px;padding-top:10px;border-top:1px solid var(--line)}
.collection-create-form[hidden]{display:none!important}
.collection-name-row{display:flex;align-items:center;gap:7px}
.collection-name-row input{flex:1;min-width:0;height:38px}
.collection-icon-label{color:var(--mut);font-size:10.5px}
.collection-icon-picker{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:6px}
.collection-icon-choice{all:unset;box-sizing:border-box;display:grid;place-items:center;width:36px;height:36px;border:1px solid var(--line);border-radius:10px;background:var(--panel);color:var(--mut);cursor:pointer;transition:background-color .16s ease,color .16s ease,border-color .16s ease,transform .16s ease}
.collection-icon-choice .icon{display:block;width:18px;height:18px}
.collection-icon-choice:hover{color:var(--ink);transform:translateY(-1px)}
.collection-icon-choice[aria-pressed="true"]{color:var(--acc2);border-color:var(--acc2);background:var(--warn-soft);box-shadow:0 0 0 2px var(--warn-soft)}
.collection-create-submit{justify-self:start}
.collection-selection-actions{display:flex;align-items:center;gap:6px;margin-top:8px}
.collection-selection-actions .btn{padding:5px 8px;font-size:10px}
.collection-inline-form{display:grid;grid-template-columns:minmax(0,1fr) auto auto;align-items:center;gap:6px;margin-top:8px;padding-top:8px;border-top:1px solid var(--line)}
.collection-inline-form label{grid-column:1/-1;color:var(--mut);font-size:10px}
.collection-inline-form input{width:100%;min-width:0;height:36px}
.collection-confirm{display:flex;align-items:center;gap:7px;margin-top:8px;padding:8px 9px;border:1px solid color-mix(in srgb,var(--bad) 55%,var(--line));border-radius:10px;color:var(--ink);font-size:10.5px}
.collection-empty{padding:12px;border:1px dashed var(--line);border-radius:11px;color:var(--mut);font-size:10.5px;text-align:center}
.watch-item-collection{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:8px;padding-top:8px;border-top:1px solid var(--line);color:var(--mut);font-size:9.5px}
.watch-item-collection select{width:min(180px,62%);height:30px;padding:4px 7px;font-size:10px}
.settings-section{margin-bottom:13px}
.settings-heading{display:flex;align-items:center;gap:7px;margin:2px 3px 6px;font-size:12px;font-weight:800;color:var(--ink)}
.settings-card{padding:4px 10px}
.setting-input-row{display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:42px;padding:6px 2px;border-top:1px solid var(--line)}
.setting-input-row label{display:flex;align-items:center;gap:7px;color:var(--ink);font-size:11.5px}
.setting-input-row input{width:84px;height:34px}
.setting-note{margin:0 2px 5px}
.switch-row{position:relative;display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:44px;padding:6px 2px;border-bottom:1px solid var(--line);cursor:pointer}
.switch-row:last-child{border-bottom:0}
.switch-copy{display:flex;align-items:center;gap:8px;min-width:0;color:var(--ink);font-size:11.5px}
.switch-copy>.icon{width:16px;height:16px;color:var(--mut)}
.switch-input{position:absolute!important;width:1px!important;height:1px!important;padding:0!important;margin:0!important;opacity:0!important;overflow:hidden!important}
.switch-track{position:relative;display:block;flex:0 0 40px;width:40px;height:23px;border:1px solid var(--line);border-radius:999px;background:var(--panel);transition:background-color .18s ease,border-color .18s ease}
.switch-track:after{content:"";position:absolute;right:3px;top:3px;width:15px;height:15px;border-radius:50%;background:var(--mut);transition:transform .2s cubic-bezier(.2,.8,.2,1),background-color .18s ease;box-shadow:0 1px 3px rgba(0,0,0,.25)}
.switch-input:checked+.switch-track{border-color:var(--acc2);background:var(--acc2)}
.switch-input:checked+.switch-track:after{transform:translateX(-16px);background:var(--on-acc)}
.switch-input:focus-visible+.switch-track{outline:2px solid var(--acc2);outline-offset:2px}
.switch-input:disabled+.switch-track{opacity:.45;cursor:not-allowed}
.dark .watch-current{border-color:rgba(240,198,90,.55)}
.setting-hint{display:flex;align-items:center;gap:6px;margin-top:7px;color:var(--mut);font-size:11px}.setting-hint kbd{padding:1px 6px;border:1px solid var(--line);border-radius:5px;background:var(--panel);color:var(--ink);font:inherit;direction:ltr}
.chip{display:inline-block;padding:1px 8px;border-radius:999px;font-size:10.5px;border:1px solid var(--line);color:var(--mut)}
.chip.good{color:var(--acc2);border-color:var(--acc2)}.chip.warn{color:var(--warn);border-color:var(--warn)}.chip.bad{color:var(--bad);border-color:var(--bad)}
.muted{color:var(--mut);font-size:11.5px}.good{color:var(--acc2)}.warn{color:var(--warn)}.bad{color:var(--bad)}
.offer{display:grid;grid-template-columns:minmax(0,1fr);gap:8px}.offer.best{border-color:var(--acc2);box-shadow:0 0 0 1px var(--acc2) inset}
.offer-top-row,.offer-bottom-row{display:flex;align-items:center;justify-content:space-between;gap:8px;min-width:0;direction:rtl}
.offer-top-row{align-items:flex-start}.offer-seller-group,.offer-source-score{display:flex;align-items:center;gap:7px;flex-wrap:wrap;min-width:0}
.offer-match-evidence{position:relative;display:inline-flex;vertical-align:middle;color:var(--mut)}.offer-match-evidence>summary{display:grid;place-items:center;width:24px;height:24px;border:1px solid var(--line);border-radius:8px;cursor:pointer;list-style:none}.offer-match-evidence>summary::-webkit-details-marker{display:none}.offer-match-evidence[open]>summary{color:var(--acc2);border-color:var(--acc2)}.offer-match-evidence-body{position:absolute;z-index:5;top:calc(100% + 5px);right:0;width:min(245px,72vw);padding:9px 11px;border:1px solid var(--line);border-radius:10px;background:var(--panel);box-shadow:0 8px 22px rgba(0,0,0,.2);color:var(--ink);font-size:10.5px;line-height:1.65}.offer-match-evidence-body div+div{margin-top:3px}
.offer-seller-group{flex:1 1 auto}.offer-seller-group>b{font-size:12px}.offer-diff{font-size:10.5px;white-space:nowrap}
.offer-actions{display:flex;align-items:flex-start;gap:4px;flex:0 0 auto}.offer-link,.offer-copy{display:grid;place-items:center;box-sizing:border-box;flex:0 0 32px;width:32px;height:32px;border:1px solid var(--line);border-radius:9px;color:var(--acc2);text-decoration:none}
.offer-copy{appearance:none;padding:0;background:transparent;cursor:pointer}.offer-copy:hover:not(:disabled){background:var(--card);color:var(--ink)}.offer-copy:disabled{opacity:.55;cursor:wait}.offer-copy[data-copy-state="success"]{border-color:var(--good);color:var(--good);background:var(--good-soft)}.offer-copy[data-copy-state="error"]{border-color:var(--bad);color:var(--bad);background:color-mix(in srgb,var(--bad) 10%,transparent)}
.offer-link .icon,.offer-copy .icon{width:16px;height:16px}.offer-price{flex:0 0 auto;text-align:left;font-size:15px;font-weight:800;white-space:nowrap}
.offer-total-cost{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:7px;padding-top:6px;border-top:1px solid var(--line);color:var(--mut);font-size:10px}.offer-total-cost-label{display:inline-flex;align-items:center;gap:4px}.offer-total-cost .money{color:var(--ink);font-size:12px;font-weight:800}
.offer-source{display:inline-flex;align-items:center;gap:5px;color:var(--mut);font-size:10px}.offer-source .brand-logo{width:15px;height:15px}
.offer-source-score .match-score{font-size:10px}
.offer-feedback{display:flex;align-items:center;gap:5px;margin-top:2px;padding-top:6px;border-top:1px solid var(--line)}
.offer-top-row{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:6px 8px}
.offer-top-row>.offer-seller-group{grid-row:1 / span 2;grid-column:1}
.offer-top-row>.offer-actions{grid-column:2;grid-row:1}
.offer-top-row>.offer-feedback{grid-column:2;grid-row:2;gap:4px;padding:0;border:0;margin:0}
.offer-top-row>.offer-feedback button{width:32px;height:30px}
.offer-top-row>.offer-feedback-reason{grid-column:1 / -1;min-width:0}
.offer-top-row>.offer-feedback-label{grid-column:1 / -1}
.offer-feedback-label{flex:1 1 auto;min-width:0;color:var(--mut);font-size:10px}
.offer-feedback button{all:unset;box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;width:28px;height:26px;border:1px solid var(--line);border-radius:8px;color:var(--mut);cursor:pointer}
.offer-feedback button:hover{background:var(--card);color:var(--ink)}
.offer-feedback button[aria-pressed="true"].feedback-correct{border-color:var(--good);color:var(--good);background:var(--good-soft)}
.offer-feedback button[aria-pressed="true"].feedback-wrong{border-color:var(--bad);color:var(--bad);background:color-mix(in srgb,var(--bad) 10%,transparent)}
.offer-feedback-reason{display:flex;flex-basis:100%;align-items:center;gap:6px;margin-top:3px}
.offer-feedback-reason .select-shell{flex:1 1 auto}
.offer-feedback-reason select{width:100%;min-width:0;height:32px;padding:4px 9px;border:1px solid var(--line);border-radius:9px;background:var(--panel);color:var(--ink);font:inherit;font-size:10.5px}
.offer-feedback-reason .btn{min-height:32px;padding:5px 9px}
.user-rejected-offers{display:grid;gap:8px}
.user-rejected-row{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 0;border-top:1px solid var(--line)}
.user-rejected-copy{display:grid;gap:3px;min-width:0;overflow-wrap:anywhere}
.user-rejected-copy b{font-size:11px}
.user-rejected-copy small{color:var(--mut);font-size:10px}
.match-feedback-settings{display:flex;align-items:center;justify-content:space-between;gap:10px}
.match-feedback-actions{display:flex;align-items:center;gap:6px;flex-wrap:wrap;justify-content:flex-end}
.match-feedback-copy{display:grid;gap:4px;min-width:0}
.match-feedback-copy small{color:var(--mut);font-size:10px;line-height:1.5}
.free-search-product-title{padding-block-end:5px;border-bottom:1px solid var(--line);font-size:11px;line-height:1.55;font-weight:700;overflow-wrap:anywhere;color:var(--ink)}
.offer a{color:var(--acc);text-decoration:none;font-size:11px}
.pv{font-weight:800;font-size:15px;white-space:nowrap}
select,input[type=number],input[type=text]{background:var(--card);color:var(--ink);border:1px solid var(--line);border-radius:8px;padding:5px 8px;font-family:inherit;font-size:12px}
.select-shell{position:relative;display:inline-flex;min-width:0;align-items:center}
.select-shell:after{content:"";position:absolute;left:11px;top:calc(50% - 3px);width:7px;height:7px;border-left:1.5px solid currentColor;border-bottom:1.5px solid currentColor;transform:rotate(-45deg);pointer-events:none;color:var(--mut)}
.select-shell select{appearance:none;padding:5px 12px 5px 30px;min-width:116px}
.setting-city-select{flex:0 1 178px}.setting-city-select select{width:100%;min-width:0;height:36px}
.diagnostics-actions{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:12px}
.diagnostics-copy-group{display:flex;align-items:center;gap:8px;min-width:0;flex-wrap:wrap}
.diagnostics-copy-status{min-height:1em;color:var(--good);font-size:10.5px;line-height:1.4}
.diagnostics-copy-status:empty{display:none}.diagnostics-copy-status.bad{color:var(--bad)}
.about-copy p{margin:4px 0 8px;color:var(--mut);font-size:11px;line-height:1.6}
.about-data-layout{display:grid;gap:11px;padding:6px 2px}
.about-data-actions{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
.saved-data-section{border-top:1px solid var(--line);padding-top:10px}
.saved-data-heading{display:flex;align-items:center;gap:6px;margin:0 2px 8px;font-size:11.5px;font-weight:800}
.saved-data-heading .icon{width:16px;height:16px;color:var(--acc2)}
.saved-data-actions .btns{margin:0}
.about-repo,.contact-links{display:flex;align-items:center;gap:8px}
.about-repo a,.contact-links a{display:grid;place-items:center;width:38px;height:38px;border:1px solid var(--line);border-radius:10px;background:var(--panel);color:var(--acc2);text-decoration:none}
.about-repo a{display:inline-flex;width:auto;gap:6px;padding:0 10px;font-size:10.5px}
.contact-links a .icon,.about-repo a .icon{width:18px;height:18px}
.switch-copy .brand-logo,.source-chip-icon .brand-logo,.rejected-provider-title .brand-logo{display:block;object-fit:contain;background:transparent;border-radius:0;box-shadow:none}
input[type=number]{width:130px}
label.ck{display:flex;gap:6px;align-items:center;margin:5px 0;font-size:12px}
.grid2{display:grid;grid-template-columns:1fr 1fr;gap:8px}.m{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:7px 9px}.m span{display:block;color:var(--mut);font-size:10.5px}.m b{font-size:13px}
.banner{background:rgba(251,191,36,.12);border:1px solid var(--warn);color:var(--warn);border-radius:10px;padding:7px 10px;margin-bottom:9px;font-size:11.5px}
.verdict{border-radius:12px;padding:10px 12px;margin-bottom:9px;font-weight:700;border:1px solid}
.v-confirmed{background:rgba(52,211,153,.1);border-color:var(--acc2);color:var(--acc2)}.v-rise-signal{background:rgba(251,191,36,.1);border-color:var(--warn);color:var(--warn)}.v-insufficient{background:rgba(169,166,214,.08);border-color:var(--line);color:var(--mut)}
ul{margin:4px 0 0;padding:0 16px}li{margin:3px 0}
.log{font-family:ui-monospace,Consolas,monospace;font-size:10.5px;direction:ltr;text-align:left;white-space:pre-wrap;word-break:break-all;color:var(--mut)}.log .e{color:var(--bad)}.log .w{color:var(--warn)}
svg text{font-family:inherit}
:focus-visible{outline:2px solid var(--acc2);outline-offset:2px}
.dark #pill{background:linear-gradient(145deg,#20242c,#0c0e12);border-color:#d4aa45;color:#f0c65a}
.dark header{background:linear-gradient(135deg,rgba(240,198,90,.13),rgba(18,20,25,.12))}
.dark .tab-indicator{background:var(--acc2)}
.dark .tab.on{color:var(--on-acc)}
.dark .btn:not(.sec):not(.bad){background:var(--acc2);color:var(--on-acc)}
.dark .btn.bad{color:#231516}
.dark .good,.dark .chip.good{color:var(--good)}
.dark .chip.good{border-color:var(--good)}
.dark .tb tr.best td{background:var(--good-soft)}
.dark .v-confirmed{background:var(--good-soft);border-color:var(--good);color:var(--good)}
.dark .v-rise-signal{background:var(--warn-soft);border-color:var(--warn);color:var(--warn)}
.dark .v-insufficient{background:rgba(167,171,180,.08);border-color:var(--line);color:var(--mut)}
@media(max-width:380px){.tabs{gap:4px;padding-inline:6px}.tab-main{gap:2px}.tab{font-size:9.5px;padding-inline:1px}.tab.on{padding-inline:1px}.body{padding:10px}.history-toolbar{align-items:flex-start;flex-direction:column}.watch-target-controls input{width:108px!important}.collection-icon-choice{width:34px;height:34px}}
@media(prefers-reduced-motion:reduce){.tab,.tab-icon,.tab-label,.switch-track,.switch-track:after,.collection-pill,.collection-icon-choice{transition:none}}
`;
  let host, root, S, panelOpen = false, feedbackDraftKey = '', feedbackDraftReason = '', feedbackDraftOwner = '';
  const $ = s => root.querySelector(s);
  const ICON_VIEWBOXES = { toman: '0 0 14 16' };
  const icon = (name, size = 16, extraClass = '') => {
    const logo = ProviderLogoData[name] || ExtraProviderLogoData[name];
    const classes = `icon${extraClass ? ' ' + extraClass : ''}`;
    if (logo) return `<img class="${classes} brand-logo" width="${size}" height="${size}" src="${logo}" alt="" aria-hidden="true">`;
    return `<svg class="${classes}" width="${size}" height="${size}" viewBox="${ICON_VIEWBOXES[name] || '0 0 24 24'}" aria-hidden="true" focusable="false">${ICONS[name] || ''}</svg>`;
  };
  const money = (value, size = 16) => {
    const amount = Number(value);
    if (!Number.isFinite(amount) || amount <= 0) return '—';
    const formatted = U.fmt(amount);
    return `<span class="money" role="img" aria-label="${formatted} تومان" style="--money-icon-size:${size}px"><bdi aria-hidden="true">${formatted}</bdi>${icon('toman', size, 'currency-symbol')}</span>`;
  };
  const priceInputDigits = value => U.digits(value).replace(/\D/g, '');
  const formatPriceInputValue = value => {
    const digits = priceInputDigits(value);
    return digits ? U.toFa(digits.replace(/\B(?=(\d{3})+(?!\d))/g, '٬')) : '';
  };
  function formatPriceTargetInput(input) {
    const raw = input.value, caret = input.selectionStart ?? raw.length;
    const digitsBeforeCaret = priceInputDigits(raw.slice(0, caret)).length;
    input.value = formatPriceInputValue(raw);
    let position = 0, seen = 0;
    while (position < input.value.length && seen < digitsBeforeCaret) {
      if (/\d/.test(U.digits(input.value[position]))) seen++;
      position++;
    }
    input.setSelectionRange(position, position);
  }
  const offerInfoTag = (label, iconName, values) => {
    const items = [...new Set((Array.isArray(values) ? values : []).map(value => String(value || '').trim()).filter(Boolean))];
    return items.length ? `<details class="offer-info"><summary class="chip" title="نمایش جزئیات ${label}">${icon(iconName, 13)}${label}</summary><span class="offer-info-body">${items.map(U.esc).join('<br>')}</span></details>` : '';
  };
  const offerAvailabilityTag = offer => offer?.availabilityStatus === 'unknown'
    ? offerInfoTag('موجودی نامشخص', 'shield', ['وضعیت موجودی از منبع فروش تأیید نشده است؛ این قیمت در پیشنهاد ارزان‌ترین و مشاور خرید لحاظ نمی‌شود.'])
    : offerInfoTag('موجودی', 'check', offer?.stockInfo);
  const isOfferVariantUnverified = offer => offer?.flags?.includes('variant-unverified') === true;
  const offerVariantTag = offer => isOfferVariantUnverified(offer)
    ? offerInfoTag('واریانت نامشخص', 'tag', ['رنگ انتخاب‌شدهٔ صفحه در عنوان فروشنده تأیید نشده است؛ قیمت و این پیشنهاد برای همان رنگ رتبه‌بندی نمی‌شود.'])
    : '';
  const offerShippingCostTag = offer => {
    if (typeof offer?.shippingCost !== 'number' || !Number.isFinite(offer.shippingCost) || offer.shippingCost < 0) return '';
    const details = offer.shippingCost === 0 ? 'ارسال رایگان' : `هزینهٔ اعلام‌شده: ${money(offer.shippingCost, 12)}`;
    return `<details class="offer-info"><summary class="chip" title="نمایش هزینهٔ ارسال">${icon('bag', 13)}هزینهٔ ارسال</summary><span class="offer-info-body">${details}</span></details>`;
  };
  const matchPercent = offer => offer?.matchConfidence == null || !Number.isFinite(Number(offer.matchConfidence))
    ? ''
    : `${U.toFa(Math.round(Math.max(0, Math.min(1, Number(offer.matchConfidence))) * 100))}٪`;
  const textWithCurrency = value => U.esc(value).replace(/([\d۰-۹٠-٩][\d۰-۹٠-٩٬,،]*)\s*تومان/g, (_match, raw) => money(Number(U.digits(raw).replace(/\D/g, '')), 14));
  const iconText = (name, text) => `${icon(name)}<span>${text}</span>`;

  function comparePageSource(product) {
    const host = String(product?.host || '').toLowerCase().replace(/^www\./, ''), mapping = [
      ['digikala.com', { label: 'دیجی‌کالا', icon: '' }], ['torob.com', { id: 'torob' }], ['basalam.com', { id: 'basalam' }],
      ['snappshop.ir', { id: 'snappshop' }], ['emalls.ir', { id: 'emalls' }]
    ];
    const entry = mapping.find(([domain]) => host === domain || host.endsWith('.' + domain));
    const source = entry?.[1].id && Sources.registry[entry[1].id];
    return source ? { id: entry[1].id, label: source.label, icon: source.icon } : { id: '', label: entry?.[1].label || host || 'فروشگاه', icon: entry?.[1].icon || '' };
  }
  function pageComparisonPanel() {
    const products = S.pageComparisonProducts || [], selected = new Set(S.pageComparisonSelected || []), chosen = products.filter(product => selected.has(product.key));
    const checkboxes = products.map(product => {
      const source = comparePageSource(product);
      return `<label class="page-product-choice"><input type="checkbox" data-sel="compareProduct" value="${U.esc(product.key)}" ${selected.has(product.key) ? 'checked' : ''}><span class="page-product-choice-copy"><b>${U.esc(product.title)}</b><small>${source.icon ? icon(source.icon, 13) : ''}<span>${U.esc(source.label)}</span><span>·</span><span>${product.price ? money(product.price, 12) : 'قیمت پیدا نشد'}</span>${product.variantTitle ? `<span>· ${U.esc(product.variantTitle)}</span>` : ''}</small></span></label>`;
    }).join('');
    let body = `<div class="page-compare-actions"><button type="button" class="btn sec icon-btn" data-act="loadOpenProducts" ${S.pageComparisonLoading ? 'disabled' : ''}>${icon(S.pageComparisonLoading ? 'refresh' : 'layers')}<span>${S.pageComparisonLoading ? 'در حال خواندن…' : 'انتخاب از تب‌های باز'}</span></button>${products.length ? `<button type="button" class="btn sec icon-btn" data-act="clearPageCompare" aria-label="پاک‌کردن مقایسهٔ کالاها">${icon('close')}</button>` : ''}</div>`;
    if (S.pageComparisonError) body += `<p class="page-compare-error" role="status">${U.esc(S.pageComparisonError)}</p>`;
    if (products.length) body += `<div class="page-compare-products" role="group" aria-label="انتخاب کالاها برای مقایسه">${checkboxes}</div>`;
    if (chosen.length >= 2) {
      const specsByKey = new Map(chosen.map(product => [product.key, Match.specs(`${product.title} ${product.variantTitle || ''}`)]));
      const fields = [
        { label: 'کالا', value: product => `<a href="${U.esc(product.url)}" target="_blank" rel="noopener noreferrer">${U.esc(product.title)}</a>`, plain: product => U.normalize(product.title) },
        { label: 'قیمت فعلی', value: product => product.price ? money(product.price, 13) : '—', plain: product => product.price || '' },
        { label: 'فروشگاه', value: product => { const source = comparePageSource(product); return `${source.icon ? icon(source.icon, 14) : ''} ${U.esc(source.label)}`; }, plain: product => comparePageSource(product).label },
        { label: 'برند', value: product => Match.brandFamilies(product.title).map(Match.brandLabel).join('، ') || '—', plain: product => Match.brandFamilies(product.title).join(',') },
        { label: 'نوع کالا', value: product => Match.productTypes(product.title).map(Match.typeLabel).join('، ') || '—', plain: product => Match.productTypes(product.title).join(',') },
        { label: 'کد مدل', value: product => Match.modelCodes(product.title).join('، ') || '—', plain: product => Match.modelCodes(product.title).join(',') },
        { label: 'واریانت صفحه', value: product => U.esc(product.variantTitle || '—'), plain: product => U.normalize(product.variantTitle || '') }
      ];
      const units = [...new Set(chosen.flatMap(product => Object.keys(specsByKey.get(product.key) || {})))].sort();
      for (const unit of units) fields.push({ label: Match.specLabel(unit), value: product => { const values = specsByKey.get(product.key)?.[unit]; return values ? Match.formatSpec(unit, values) : '—'; }, plain: product => [...(specsByKey.get(product.key)?.[unit] || [])].sort((a, b) => a - b).join(',') });
      body += `<div class="page-comparison-wrap" role="region" aria-label="جدول مقایسهٔ کالاهای انتخاب‌شده" tabindex="0"><table class="page-comparison-table"><thead><tr><th>مشخصه</th>${chosen.map(product => `<th>${U.esc(comparePageSource(product).label)}</th>`).join('')}</tr></thead><tbody>${fields.map(field => {
        const values = chosen.map(field.plain), distinct = new Set(values.filter(value => value !== '')).size;
        return `<tr class="${distinct > 1 ? 'compare-different' : ''}"><td>${U.esc(field.label)}</td>${chosen.map(product => `<td>${field.value(product)}</td>`).join('')}</tr>`;
      }).join('')}</tbody></table></div><p class="page-compare-note">مشخصات از عنوان یا صفحهٔ فروشگاه خوانده شده‌اند؛ خانهٔ خالی یعنی آن منبع اطلاعاتش را اعلام نکرده است.</p>`;
    } else if (products.length) body += `<p class="page-compare-note">برای دیدن جدول، دست‌کم دو کالا را انتخاب کنید. واریانت‌های دارای شناسهٔ جدا، جدا از هم نگه داشته می‌شوند.</p>`;
    else body += '<p class="page-compare-note">صفحه‌های محصول باز را انتخاب کنید یا پیوند محصول را در کادر جست‌وجو وارد کنید.</p>';
    return `<details class="card page-compare-card" ${products.length || S.pageComparisonError ? 'open' : ''}><summary><span class="page-compare-summary">${icon('compare', 15)}<span>مقایسهٔ چند کالا</span></span></summary><div class="page-compare-body">${body}</div></details>`;
  }

  const offerFeedbackControls = offer => {
    if (S.freeSearch || !S.product) return '';
    const feedback = App.matchFeedback(offer), verdict = feedback?.verdict || '', index = S.offers.indexOf(offer), key = Model.matchFeedbackKeys(offer)[0], owner = `${S.product.key}|variant|${S.product.variantId || ''}`, editing = key === feedbackDraftKey && owner === feedbackDraftOwner;
    const reasonEditor = editing ? '<div class="offer-feedback-reason"><span class="select-shell"><select data-sel="feedbackReason" aria-label="دلیل اشتباه بودن پیشنهاد"><option value="">دلیل را انتخاب کنید…</option>' + Model.MATCH_FEEDBACK_REASONS.map(reason => '<option value="' + reason.id + '" ' + (feedbackDraftReason === reason.id ? 'selected' : '') + '>' + U.esc(reason.label) + '</option>').join('') + '</select></span><button type="button" class="btn sec icon-btn" data-act="saveMatchFeedback" title="ثبت گزارش محلی" ' + (Model.matchFeedbackReason(feedbackDraftReason) ? '' : 'disabled') + '>' + iconText('check', 'ثبت') + '</button><button type="button" class="btn sec icon-only" data-act="cancelMatchFeedback" title="انصراف" aria-label="انصراف">' + icon('close', 14) + '</button></div>' : '';
    return (verdict === 'correct' ? '<span class="offer-feedback-label">تطبیق تأییدشدهٔ شما</span>' : '') +
      '<div class="offer-feedback" role="group" aria-label="بازخورد تطبیق">' +
      '<button type="button" class="' + (verdict === 'correct' ? 'feedback-correct' : '') + '" data-act="matchFeedback" data-verdict="correct" data-offer-index="' + index + '" title="تطبیق درست" aria-label="تطبیق درست" aria-pressed="' + (verdict === 'correct') + '">' + icon('check', 14) + '</button>' +
      '<button type="button" class="' + (verdict === 'wrong' ? 'feedback-wrong' : '') + '" data-act="matchFeedback" data-verdict="wrong" data-offer-index="' + index + '" title="محصول اشتباه" aria-label="محصول اشتباه" aria-pressed="' + (verdict === 'wrong') + '">' + icon('close', 14) + '</button></div>' + reasonEditor;
  };
  function offerActionGroup(offer) {
    const index = S.offers.indexOf(offer);
    return `<span class="offer-actions">${offerSellerLink(offer)}<button type="button" class="offer-copy" data-act="copyFinanceOffer" data-offer-index="${index}" title="کپی برای برنامه مالی" aria-label="کپی پیشنهاد برای برنامه مالی" aria-live="polite">${icon('clipboardCopy')}</button></span>`;
  }
  function offerSellerLink(offer) {
    return offer.sellerUrl ? `<a class="offer-link" data-offer-link="true" href="${U.esc(offer.sellerUrl)}" target="_blank" rel="noopener noreferrer" title="بازکردن صفحهٔ فروشنده" aria-label="بازکردن صفحهٔ فروشنده">${icon('link')}</a>` : '';
  }
  const MATCH_SCORE_TONE = { high: 'good', medium: 'warn', low: 'bad' };
  const STATUS = { ok: ['فعال', 'good'], loading: ['در حال دریافت…', ''], empty: ['بدون نتیجه', 'warn'], 'no-match': ['تطبیق تأیید نشد', 'warn'], error: ['پاسخ دریافت نشد', 'bad'], unavailable: ['در دسترس نیست', ''], off: ['خاموش', ''] };

  function chart(storePts, localPts, rangeDays) {
    const W = 340, H = 150, pl = 8, pr = 8, pt = 10, pb = 22;
    const all = [...storePts, ...localPts.map(x => ({ t: x.t, price: x.p }))].filter(p => p.price > 0);
    if (all.length < 2) return '<div class="muted" style="padding:14px 0;text-align:center">نقطهٔ کافی برای رسم نمودار وجود ندارد.</div>';
    const end = Math.max(...all.map(p => p.t)), from = end - rangeDays * U.DAY;
    const sp = storePts.filter(p => p.t >= from && p.price > 0), lp = localPts.filter(p => p.t >= from);
    const vals = [...sp.map(p => p.price), ...lp.map(p => p.p)]; if (vals.length < 2) return '<div class="muted" style="padding:14px 0;text-align:center">در این بازه داده‌ای نیست.</div>';
    const mn = Math.min(...vals), mx = Math.max(...vals), pad = (mx - mn) * 0.08 || mx * 0.05;
    const x = t => pl + (t - from) / (end - from || 1) * (W - pl - pr), y = v => pt + (1 - (v - (mn - pad)) / ((mx + pad) - (mn - pad))) * (H - pt - pb);
    // break the line at gaps larger than 2 days (no interpolation across missing data)
    let d = '', prev = null; for (const p of sp) { d += (prev && p.t - prev.t <= 2.5 * U.DAY ? 'L' : 'M') + x(p.t).toFixed(1) + ' ' + y(p.price).toFixed(1) + ' '; prev = p; }
    const dots = lp.map(p => `<circle cx="${x(p.t).toFixed(1)}" cy="${y(p.p).toFixed(1)}" r="2.8" fill="var(--chart-local)"/>`).join('');
    const minP = sp.length ? sp.reduce((a, b) => b.price < a.price ? b : a) : null;
    return `<svg role="img" aria-label="نمودار تغییر قیمت در بازهٔ انتخابی" viewBox="0 0 ${W} ${H}" width="100%" style="direction:ltr"><title>نمودار تغییر قیمت در بازهٔ انتخابی</title><path d="${d}" fill="none" stroke="var(--chart-official)" stroke-width="2.2" stroke-linejoin="round"/>${dots}
      ${minP ? `<circle cx="${x(minP.t).toFixed(1)}" cy="${y(minP.price).toFixed(1)}" r="4" fill="var(--chart-min)"/>` : ''}
      <text x="${pl}" y="${H - 6}" font-size="9.5" fill="var(--chart-label)">${U.faDate(from)}</text><text x="${W - pr}" y="${H - 6}" font-size="9.5" fill="var(--chart-label)" text-anchor="end">${U.faDate(end)}</text>
      <text x="${W - pr - 12}" y="${pt + 2}" font-size="9.5" fill="var(--chart-label)" text-anchor="end">${U.fmt(mx)}</text><svg x="${W - pr - 8}" y="${pt - 7}" width="8" height="10" viewBox="0 0 14 16" style="color:var(--chart-label)" aria-hidden="true">${ICONS.toman}</svg><text x="${W - pr - 12}" y="${H - pb - 3}" font-size="9.5" fill="var(--chart-label)" text-anchor="end">${U.fmt(mn)}</text><svg x="${W - pr - 8}" y="${H - pb - 12}" width="8" height="10" viewBox="0 0 14 16" style="color:var(--chart-label)" aria-hidden="true">${ICONS.toman}</svg></svg>`;
  }

  // ----- tabs -----
  function switchRow(label, attributes, checked, iconName = '', disabled = false) {
    return `<label class="switch-row"><span class="switch-copy">${iconName ? icon(iconName) : ''}<span>${U.esc(label)}</span></span><input class="switch-input" type="checkbox" role="switch" aria-checked="${checked}" ${attributes} ${checked ? 'checked' : ''} ${disabled ? 'disabled' : ''}><span class="switch-track" aria-hidden="true"></span></label>`;
  }

  function tabCompare() {
    const p = S.product || {}, srcs = S.sources; let h = p.unavailable ? '<div class="card">این کالا در صفحهٔ مبدأ ناموجود است.</div>' : '';
    const filterIdentity = S.freeSearch ? `search:${S.searchQuery}` : `product:${S.key}`;
    if (sourceFilterIdentity !== filterIdentity) { sourceFilterIdentity = filterIdentity; sourceFilter = null; }
    h += `<div class="compare-actions"><button class="btn primary-action" data-act="compare" ${S.running ? 'disabled' : ''}>${icon('search')}<span>${S.running ? 'در حال جست‌وجو…' : 'مقایسهٔ قیمت‌ها'}</span></button><button class="btn sec icon-btn icon-only" data-act="reread" title="بازخوانی محصول" aria-label="بازخوانی محصول">${icon('refresh')}</button><button class="btn sec icon-btn icon-only" data-act="manual" title="ثبت قیمت دستی" aria-label="ثبت قیمت دستی">${icon('wallet')}</button></div>`;
    h += `<div class="manual-search"><input type="text" id="q" aria-label="جست‌وجوی آزاد یا پیوند صفحهٔ محصول" placeholder="نام کالا یا پیوند صفحهٔ محصول را وارد کنید" value="${U.esc(S.manualQuery || '')}"><button class="btn sec icon-btn" data-act="manualSearch" title="جست‌وجو یا افزودن پیوند محصول" aria-label="جست‌وجو یا افزودن پیوند محصول">${icon('search')}</button></div>`;
    h += pageComparisonPanel();
    if (S.running) {
      const current = srcs.torob?.progress || 'در حال بررسی فروشگاه‌ها';
      h += '<div class="search-progress" role="status">' + U.esc(current) + ' · ' + U.toFa(S.offers.length) + ' پیشنهاد تا این لحظه</div>';
    }
    const chips = Object.keys(Sources.registry).map(id => {
      const r = Sources.registry[id], st = srcs[id] || { status: Store.get().settings.sources[id] && r.implemented ? 'idle' : (r.implemented ? 'off' : 'unavailable') };
      const [lbl, cl] = STATUS[st.status] || ['آماده', ''];
      const included = !sourceFilter || sourceFilter.has(id), filterClass = sourceFilter ? (included ? 'filter-selected' : 'filter-excluded') : '';
      const title = [st.error || st.note || r.note, 'برای فیلتر نتیجه‌ها کلیک کنید'].filter(Boolean).join(' · ');
      return `<button type="button" class="source-chip ${cl} source-${U.esc(id)} ${filterClass}" data-source-filter="${U.esc(id)}" aria-pressed="${included}" title="${U.esc(title)}"><span class="source-chip-icon">${icon(r.icon || 'global')}</span><b>${U.esc(r.label)}</b><span>${lbl}${st.count ? ' · ' + U.toFa(st.count) : ''}</span></button>`;
    }).join('');
    h += `<div class="source-row" role="group" aria-label="وضعیت و فیلتر فروشگاه‌ها">${chips}${sourceFilter ? `<button type="button" class="source-filter-reset" data-act="resetSourceFilter" title="نمایش همهٔ فروشگاه‌ها">${iconText('refresh', 'همه')}</button>` : ''}</div>`;
    const showTorob = !sourceFilter || sourceFilter.has('torob'), tr = srcs.torob;
    if (showTorob && tr?.productUrl) h += `<div class="btns"><a class="btn sec icon-btn" href="${U.esc(tr.productUrl)}" target="_blank" rel="noopener noreferrer">${iconText('link', tr.productUrl.includes('/search/') ? 'جست‌وجوی محصول در ترب' : 'مشاهدهٔ همهٔ فروشندگان در ترب')}</a></div>`;
    if (showTorob && !S.freeSearch && tr && tr.candidates && tr.candidates.length > 1) h += `<div class="card"><div class="muted" style="margin-bottom:4px">محصول تطبیق‌یافته در ترب — اگر رنگ/مدل دیگری مدنظر است تغییر دهید</div><select data-sel="cand" style="width:100%">${tr.candidates.map(c => `<option value="${U.esc(c.key)}" ${c.key === tr.chosenKey ? 'selected' : ''}>${U.esc(c.title)}</option>`).join('')}</select></div>`;
    if (showTorob && tr && tr.tried && tr.tried.length > 1) h += `<div class="muted" style="margin-bottom:6px">جست‌وجوی چندمرحله‌ای: ${U.toFa(tr.tried.length)} عبارت امتحان شد؛ عبارت موفق: «${U.esc(tr.query)}»</div>`;
    const sourceErrors = Object.entries(srcs).filter(([id, st]) => (!sourceFilter || sourceFilter.has(id)) && st.error);
    const allOffers = S.offers.filter(offer => !sourceFilter || sourceFilter.has(offer.sourceId));
    const feedbackPartition = App.partitionMatchFeedback(allOffers);
    const rejectedOffers = feedbackPartition.rejected;
    const variantUnverifiedOffers = !S.freeSearch ? feedbackPartition.visible.filter(isOfferVariantUnverified) : [];
    const offers = S.freeSearch ? feedbackPartition.visible : feedbackPartition.visible.filter(offer => !isOfferVariantUnverified(offer));
    offers.sort((a, b) => {
      const stockOrder = Number(a.availabilityStatus !== 'available') - Number(b.availabilityStatus !== 'available');
      if (stockOrder) return stockOrder;
      return S.sort === 'name' ? a.seller.localeCompare(b.seller, 'fa') : S.sort === 'desc' ? b.price - a.price : a.price - b.price;
    });
    if (offers.length) {
      h += `<div class="row" style="margin-bottom:8px"><span class="select-shell"><select data-sel="sort" aria-label="مرتب‌سازی فروشندگان"><option value="price" ${S.sort === 'price' ? 'selected' : ''}>ارزان‌ترین</option><option value="desc" ${S.sort === 'desc' ? 'selected' : ''}>گران‌ترین</option><option value="name" ${S.sort === 'name' ? 'selected' : ''}>نام فروشنده</option></select></span><button class="btn sec icon-btn" data-act="toggleTable" title="${S.table ? 'نمای کارتی' : 'نمای جدول'}" aria-label="${S.table ? 'نمای کارتی' : 'نمای جدول'}">${icon(S.table ? 'layers' : 'compare')}</button></div>`;
      if (S.freeSearch) h += `<div class="card"><b>${icon('search', 15)} ${S.searchMode === 'related' ? 'نتایج جست‌وجوی گسترده‌تر' : `نتایج جست‌وجوی «${U.esc(S.searchQuery)}»`}</b><div class="muted" style="margin-top:5px">عنوان هر کالا در کارت خودش آمده؛ قیمت‌ها بین کالاهای متفاوت با هم مقایسه نشده‌اند.</div></div>`;
      else if (!sourceFilter && !S.running) {
        const a = App.advice();
        h += `<div class="card"><b class="${a.tone === 'good' ? 'good' : a.tone === 'warn' ? 'warn' : ''}">مشاور خرید: ${U.esc(a.headline)}</b><ul>${a.points.map(x => `<li class="${x.k === 'good' ? 'good' : x.k === 'warn' ? 'warn' : ''}">${textWithCurrency(x.text)}</li>`).join('')}</ul><div class="muted" style="margin-top:6px">${a.caveats.map(U.esc).join('<br>')}</div></div>`;
      }
      else h += `<div class="muted" style="margin:0 2px 8px">نمایش فقط برای فروشگاه‌های انتخاب‌شده</div>`;
      const availableOffers = offers.filter(o => o.availabilityStatus === 'available');
      const comparablePrices = S.freeSearch ? [] : [...new Set(availableOffers.filter(o => !isOfferVariantUnverified(o) && o.matchLevel !== 'low' && o.price > 0).map(o => o.price))];
      const comparableMedian = comparablePrices.length >= 3 ? U.median(comparablePrices) : null;
      const eligibleBestPrices = availableOffers.filter(o => !isOfferVariantUnverified(o) && o.matchLevel !== 'low').map(o => o.price);
      const bestPrice = S.freeSearch || !eligibleBestPrices.length ? null : Math.min(...eligibleBestPrices);
      const shown = S.showAll ? offers : offers.slice(0, 5);
      if (S.table) {
        if (S.freeSearch) h += '<table class="tb"><thead><tr><th>کالا</th><th>فروشنده</th><th>قیمت</th><th></th></tr></thead><tbody>' + shown.map(o => `<tr><td>${U.esc(o.matchTitle || S.searchQuery)}</td><td>${U.esc(o.seller)}</td><td><b>${money(o.price, 12)}</b></td><td>${offerActionGroup(o)}</td></tr>`).join('') + '</tbody></table>';
        else h += '<table class="tb">' + shown.map(o => { const variantUnknown = isOfferVariantUnverified(o), diff = o.availabilityStatus === 'available' && !variantUnknown && p.price ? (o.price - p.price) / p.price * 100 : null, pct = variantUnknown ? '' : matchPercent(o), tone = MATCH_SCORE_TONE[o.matchLevel] || '', stock = o.availabilityStatus === 'available' ? '' : `<span class="chip warn" title="موجودی از منبع فروش تأیید نشده">${icon('shield', 12)}نامشخص</span>`; return `<tr class="${o.price === bestPrice && o.matchLevel !== 'low' && o.availabilityStatus === 'available' && !variantUnknown ? 'best' : ''}"><td>${pct ? `<span class="chip ${tone} match-score" title="${pct}" aria-label="${pct}">${pct}</span> ` : ''}${U.esc(o.seller)} ${stock} ${offerVariantTag(o)}</td><td><b>${money(o.price, 12)}</b></td><td class="${diff != null && diff < -0.5 ? 'good' : diff > 0.5 ? 'bad' : 'muted'}">${diff == null ? '' : (diff < 0 ? '−' : diff > 0 ? '+' : '') + U.fmtPct(Math.abs(diff))}</td><td>${offerActionGroup(o)}</td></tr>`; }).join('') + '</table>';
      }
      else for (const o of shown) {
        const variantUnknown = isOfferVariantUnverified(o);
        const diff = !S.freeSearch && o.availabilityStatus === 'available' && !variantUnknown && p.price ? (o.price - p.price) / p.price * 100 : null, tone = MATCH_SCORE_TONE[o.matchLevel] || '';
        const dd = diff == null ? '' : Math.abs(diff) < 0.5 ? '<span class="muted">هم‌قیمت با این صفحه</span>' : diff < 0 ? `<span class="good">${U.fmtPct(-diff)} ارزان‌تر · صرفه‌جویی ${money(p.price - o.price, 12)}</span>` : `<span class="bad">${U.fmtPct(diff)} گران‌تر</span>`;
        const pct = variantUnknown ? '' : matchPercent(o), source = Sources.registry[o.sourceId], checked = new Date(o.ts).toLocaleTimeString('fa-IR');
        const evidence = !S.freeSearch ? Match.evidence(p.title, o.matchTitle, { brandAliases: p.brandAliases || [], variantTitle: p.variantTitle || '' }) : [];
        const evidenceDetails = evidence.length ? `<details class="offer-match-evidence"><summary title="جزئیات تطبیق" aria-label="جزئیات تطبیق">${icon('tag', 13)}</summary><div class="offer-match-evidence-body">${evidence.map(row => `<div><b>${U.esc(row.label)}:</b> ${U.esc(row.value)}</div>`).join('')}</div></details>` : '';
        const infoTags = [offerInfoTag('روش ارسال', 'bag', o.shippingInfo), offerShippingCostTag(o), offerInfoTag('گارانتی', 'shield', o.warrantyInfo), offerAvailabilityTag(o), offerInfoTag('شهر', 'pin', o.cityInfo), offerVariantTag(o)].filter(Boolean).join('');
        const deliveredTotal = typeof o.shippingCost === 'number' && Number.isFinite(o.shippingCost) && o.shippingCost >= 0
          ? `<div class="offer-total-cost"><span class="offer-total-cost-label">${icon('bag', 12)}جمع با ارسال</span><strong>${money(o.price + o.shippingCost, 12)}</strong></div>` : '';
        const lowPrice = !S.freeSearch && o.availabilityStatus === 'available' && !variantUnknown && comparableMedian && o.matchLevel !== 'low' && o.price <= comparableMedian * .65;
        const priceSignal = lowPrice ? `<span class="chip warn" title="${U.toFa(Math.round((1 - o.price / comparableMedian) * 100))}٪ پایین‌تر از میانهٔ قیمت‌های همسان؛ شرایط فروش و موجودی را بررسی کنید.">قیمت غیرمعمول</span>` : '';
        const productTitle = S.freeSearch ? `<div class="free-search-product-title">${U.esc(o.matchTitle || S.searchQuery)}</div>` : '';
        const bestBadge = !S.freeSearch && o.availabilityStatus === 'available' && !variantUnknown && o.price === bestPrice && o.matchLevel !== 'low' ? '<span class="chip good">ارزان‌ترین</span>' : '';
        h += `<article class="card offer ${bestBadge ? 'best' : ''}">${productTitle}<div class="offer-top-row"><div class="offer-seller-group"><b>${U.esc(o.seller)}</b>${bestBadge}<span class="offer-diff">${dd}</span>${priceSignal}${infoTags}</div>${offerActionGroup(o)}${offerFeedbackControls(o)}</div><div class="offer-bottom-row"><div class="offer-source-score"><span class="offer-source">${icon(source?.icon || 'global', 15)}<span>${U.esc(source?.label || o.sourceId)} · ${checked}</span></span>${pct ? `<span class="chip ${tone} match-score" title="${pct}" aria-label="${pct}">${pct}</span>` : ''}${evidenceDetails}</div><strong class="offer-price">${money(o.price, 14)}</strong></div>${deliveredTotal}</article>`;
      }
      if (offers.length > 5) h += `<div class="btns"><button class="btn sec" data-act="toggleAll">${S.showAll ? 'نمایش کمتر' : 'نمایش همهٔ ' + U.toFa(offers.length) + ' مورد'}</button></div>`;
    } else if (!S.running && sourceErrors.length) {
      const [sourceId, sourceError] = sourceErrors[0], sourceName = Sources.registry[sourceId]?.label || sourceId;
      h += `<div class="empty-state" role="status"><span class="empty-state-icon">${icon('shield', 18)}</span><div class="empty-state-copy"><b>پاسخ قیمت‌ها دریافت نشد</b><p>${U.esc(sourceName)} خطا داد: ${U.esc(sourceError.error)}. پس از رفع محدودیت سرویس، دوباره تلاش کنید.</p></div><button class="btn sec icon-btn empty-state-action" data-act="${S.freeSearch ? 'manualSearch' : 'compare'}">${iconText('refresh', 'تلاش دوباره')}</button></div>`;
    } else if (variantUnverifiedOffers.length) {
      h += '<div class="empty-state" role="status"><span class="empty-state-icon">' + icon('tag', 18) + '</span><div class="empty-state-copy"><b>رنگ انتخاب‌شده تأیید نشد</b><p>نتیجه‌هایی که مدل را دارند اما رنگشان از اطلاعات فروشنده قابل‌تأیید نیست، در بخش جداگانه نگه داشته شده‌اند و با قیمت‌های هم‌رنگ مقایسه نمی‌شوند.</p></div></div>';
    } else if (rejectedOffers.length) {
      h += '<div class="empty-state" role="status"><span class="empty-state-icon">' + icon('check', 18) + '</span><div class="empty-state-copy"><b>پیشنهادهای اشتباه کنار گذاشته شدند</b><p>بازخورد شما برای همین کالا ذخیره شده است؛ از بخش بستهٔ «ردشده با بازخورد شما» می‌توانید آن را برگردانید.</p></div></div>';
    } else if (S.offers.length && sourceFilter) {
      const selectedNames = Object.keys(Sources.registry).filter(id => sourceFilter.has(id)).map(id => Sources.registry[id].label).join('، ');
      h += `<div class="empty-state" role="status"><span class="empty-state-icon">${icon('search', 18)}</span><div class="empty-state-copy"><b>نتیجه‌ای از فروشگاه‌های انتخاب‌شده نیست</b><p>برای «${U.esc(selectedNames)}» قیمت قابل‌نمایشی پیدا نشد. همهٔ فروشگاه‌ها را ببینید یا منبع دیگری را انتخاب کنید.</p></div><button type="button" class="btn sec icon-btn empty-state-action" data-act="resetSourceFilter">${iconText('refresh', 'نمایش همه')}</button></div>`;
    } else if (!S.running && Object.keys(srcs).length) {
      const selectedNames = sourceFilter ? Object.keys(Sources.registry).filter(id => sourceFilter.has(id)).map(id => Sources.registry[id].label).join('، ') : '';
      const title = S.freeSearch ? 'نتیجه‌ای برای عبارت جست‌وجو پیدا نشد' : sourceFilter ? 'در فروشگاه‌های انتخاب‌شده نتیجه‌ای پیدا نشد' : 'فروشندهٔ مطابق پیدا نشد';
      const detail = S.freeSearch
        ? `در منابع فعال کالای مرتبطی با «${U.esc(S.searchQuery)}» و قیمت قابل‌نمایش پیدا نشد. عبارت کوتاه‌تر یا دقیق‌تری امتحان کنید.`
        : sourceFilter
          ? `در ${U.esc(selectedNames)} قیمت قابل‌اتکایی پیدا نشد. همهٔ فروشگاه‌ها را ببینید یا منبع دیگری را انتخاب کنید.`
          : 'برای این محصول نتیجهٔ قابل‌اتکایی در منابع فعال پیدا نشد. مدل یا عبارت جست‌وجو را بررسی کنید؛ قیمت حدسی نمایش داده نمی‌شود.';
      const canBroaden = !S.freeSearch && !sourceFilter && !sourceErrors.length && !!p.title && Object.values(srcs).some(st => ['no-match', 'empty'].includes(st.status));
      const action = sourceFilter
        ? `<button class="btn sec icon-btn empty-state-action" data-act="resetSourceFilter">${iconText('refresh', 'نمایش همه')}</button>`
        : S.freeSearch ? '' : `<div class="empty-state-actions">${canBroaden ? `<button class="btn sec icon-btn" data-act="relatedSearch" ${S.running ? 'disabled' : ''}>${iconText('search', 'جست‌وجوی گسترده‌تر')}</button>` : ''}<button class="btn sec icon-btn" data-act="manual">${iconText('wallet', 'ثبت قیمت دستی')}</button></div>`;
      h += `<div class="empty-state" role="status"><span class="empty-state-icon">${icon('search', 18)}</span><div class="empty-state-copy"><b>${title}</b><p>${detail}</p></div>${action}</div>`;
    }
    if (variantUnverifiedOffers.length) {
      const items = variantUnverifiedOffers.map(offer => {
        const source = Sources.registry[offer.sourceId];
        return '<div class="user-rejected-row"><div class="user-rejected-copy"><b>' + U.esc(offer.seller) + '</b><small>' + icon(source?.icon || 'global', 12) + ' ' + U.esc(source?.label || offer.sourceId) + ' · رنگ انتخاب‌شده تأیید نشده · ' + money(offer.price, 12) + '</small></div><span class="offer-actions">' + offerSellerLink(offer) + '</span></div>';
      }).join('');
      h += '<details class="card rejected-results variant-unverified-results"><summary><b>رنگ واریانت فروشنده تأیید نشده</b><small>' + U.toFa(variantUnverifiedOffers.length) + ' مورد</small></summary><p class="variant-unverified-note">این صفحهٔ فروش اطلاعات کافی برای تأیید رنگ انتخاب‌شده ندارد؛ این قیمت‌ها در ارزان‌ترین فروشنده و اختلاف قیمت لحاظ نمی‌شوند.</p><div class="user-rejected-offers">' + items + '</div></details>';
    }
    const rejectedGroups = S.freeSearch ? [] : Object.entries(srcs).filter(([id, st]) => (!sourceFilter || sourceFilter.has(id)) && st.nearMiss?.length);
    if (rejectedGroups.length) {
      const rejectedCount = rejectedGroups.reduce((sum, [, st]) => sum + st.nearMiss.length, 0);
      h += `<details class="card rejected-results"><summary><b>نتایج دیگر محصولات</b><small>${U.toFa(rejectedCount)} مورد</small></summary>${rejectedGroups.map(([id, st]) => { const source = Sources.registry[id]; return `<div class="rejected-provider"><div class="rejected-provider-title">${icon(source?.icon || 'global', 15)}<span>${U.esc(source?.label || id)}</span></div><ul>${st.nearMiss.map(item => `<li>${U.esc(item.title)} — ${U.esc(item.reason)}</li>`).join('')}</ul></div>`; }).join('')}</details>`;
    }
    if (rejectedOffers.length) {
      const items = rejectedOffers.map(offer => {
        const source = Sources.registry[offer.sourceId], index = S.offers.indexOf(offer);
        return '<div class="user-rejected-row"><div class="user-rejected-copy"><b>' + U.esc(offer.matchTitle || offer.seller) + '</b><small>' + icon(source?.icon || 'global', 12) + ' ' + U.esc(source?.label || offer.sourceId) + ' · ' + U.esc(offer.seller) + ' · ' + money(offer.price, 12) + '</small></div><button type="button" class="btn sec icon-btn user-rejected-action" data-act="restoreMatchFeedback" data-offer-index="' + index + '" title="بازگرداندن به نتایج">' + iconText('refresh', 'بازگردانی') + '</button></div>';
      }).join('');
      h += '<details class="card rejected-results"><summary><b>ردشده با بازخورد شما</b><small>' + U.toFa(rejectedOffers.length) + ' مورد</small></summary><div class="user-rejected-offers">' + items + '</div></details>';
    }
    if (!S.offers.length && !Object.keys(srcs).length) h += '<div class="card muted">برای دریافت قیمت فروشندگان «شروع مقایسه» را بزنید.</div>';
    return h;
  }

  function tabHistory() {
    let h = '';
    if (!S.product || !S.product.id) return '<div class="card muted">تاریخچهٔ رسمی فقط برای صفحات دیجی‌کالا (dkp) در دسترس است. نقاط ثبت‌شدهٔ محلی در واچ‌لیست/خروجی قابل‌مشاهده‌اند.</div>' + localOnly();
    const cooldown = Math.max(0, Math.ceil((S.historyCooldownUntil - Date.now()) / 1000));
    const loc = App.localHistoryPoints();
    const officialValid = Analysis.valid(App.historyPoints());
    const combined = App.combinedHistoryPoints();
    const rangeEnd = combined.length ? Math.max(...combined.map(p => p.t)) : Date.now();
    const stats = Analysis.stats(combined.filter(p => p.t >= rangeEnd - S.range * U.DAY));
    const rateLimited = S.historyNotice === 'rate-limit';
    h += `<div class="history-toolbar"><button class="btn sec icon-btn" data-act="reloadHistory" title="دریافت دوبارهٔ تاریخچه" ${S.chartLoading || cooldown > 0 ? 'disabled' : ''}>${icon('refresh')}<span>${S.chartLoading ? 'در حال دریافت…' : cooldown > 0 ? 'منتظر بمانید' : 'تلاش دوباره'}</span></button><div class="history-ranges" aria-label="بازهٔ تاریخچه">${[7, 30, 90].map(d => `<button class="btn ${S.range === d ? '' : 'sec'}" data-range="${d}" aria-pressed="${S.range === d}">${U.toFa(d)} روز</button>`).join('')}</div></div>`;
    if (S.chartLoading) h += `<div class="history-status" role="status"><span class="history-status-icon">${icon('refresh', 18)}</span><div class="history-status-copy"><b>در حال دریافت تاریخچه</b><p>درخواست به دیجی‌کالا فرستاده شد.</p></div></div>`;
    else if (rateLimited) h += `<div class="history-status" role="status"><span class="history-status-icon">${icon('clock', 18)}</span><div class="history-status-copy"><b>دریافت تاریخچه موقتاً محدود شده</b><p>${S.chart ? 'نمودار ذخیره‌شده نمایش داده می‌شود.' : loc.length ? 'قیمت‌های محلی حفظ شده‌اند.' : 'فعلاً دادهٔ ذخیره‌شده‌ای برای نمایش نیست.'}</p></div><strong class="history-countdown" data-history-countdown>${cooldown ? U.toFa(cooldown) : icon('check', 16)}<small>${cooldown ? 'ثانیه' : 'آماده'}</small></strong></div>`;
    else if (S.historyNotice === 'error' && S.chartError) h += `<div class="history-status" role="status"><span class="history-status-icon">${icon('shield', 18)}</span><div class="history-status-copy"><b>${S.chart ? 'تازه‌سازی ناموفق بود' : 'تاریخچه دریافت نشد'}</b><p>${S.chart ? 'دادهٔ ذخیره‌شده حفظ شده است.' : 'برای تلاش مجدد از دکمهٔ بالای صفحه استفاده کنید.'}</p></div></div>`;
    if (cooldown > 0 && !S.chartLoading) scheduleCountdownTick();
    if (S.chart) {
      const c = S.chart, v = App.selectedVariant();
      if (c.variants.length > 1) h += `<div style="margin-bottom:6px"><select data-sel="variant">${c.variants.map((x, i) => `<option value="${i}" ${i === S.variantIdx ? 'selected' : ''}>${U.esc(x.title || 'واریانت ' + (i + 1))}</option>`).join('')}</select> <span class="chip ${S.variantManual ? 'warn' : S.variantExact ? 'good' : 'warn'}">${S.variantManual ? 'انتخاب دستی؛ با رنگ صفحه تطبیق دهید' : S.variantExact ? 'مطابق رنگ صفحه' : 'رنگ دقیق مشخص نشد'}</span></div>`;
      const updated = S.chartFetchedAt ? new Date(S.chartFetchedAt).toLocaleString('fa-IR', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
      const cacheLabel = S.chartFromCache && updated ? `<div class="muted history-cache-label">${S.chartStale ? 'ذخیره‌شده · ' : 'آخرین دریافت · '}${updated}</div>` : '';
      h += `<div class="card history-chart-card">${chart(officialValid, loc, S.range)}<div class="muted">خط بنفش: تاریخچهٔ رسمی · نقطه‌های طلایی: قیمت‌های محلی · نقطهٔ سبز: کمینه</div>${cacheLabel}</div>`;
    if (stats) h += `<div class="grid2"><div class="m"><span>کمترین قیمت در بازهٔ انتخابی</span><b>${money(stats.min, 12)}</b></div><div class="m"><span>بیشترین قیمت</span><b>${money(stats.max, 12)}</b></div><div class="m"><span>میانه</span><b>${money(stats.median, 12)}</b></div><div class="m"><span>بازهٔ دارای داده</span><b>${U.toFa(stats.span)} روز · ${U.toFa(stats.count)} روز</b></div></div><div class="muted" style="margin-top:6px">نقطه‌های رسمی: ${U.toFa(officialValid.length)} · ثبت‌های محلی: ${U.toFa(loc.length)} · دادهٔ رسمی ممکن است فقط حدود یک ماه را پوشش دهد؛ سابقهٔ محلی از این پس به‌مرور کامل‌تر می‌شود. روزهای خالی درون‌یابی نمی‌شوند.</div>`;
      else h += '<div class="card muted">این واریانت نقطهٔ قابل‌فروش ندارد.</div>';
    } else {
      if (loc.length) h += `<div class="card">${chart([], loc, S.range)}<div class="muted">این‌ها قیمت‌هایی هستند که افزونه برای همین محصول/واریانت ثبت کرده است.</div></div>`;
      if (!loc.length && !S.chartError && !S.historyNotice && !S.chartLoading) h += '<div class="empty-state" role="status"><span class="empty-state-icon">' + icon('history', 18) + '</span><div class="empty-state-copy"><b>تاریخچه‌ای برای نمایش نیست</b><p>برای این محصول هنوز دادهٔ رسمی یا ثبت محلی وجود ندارد.</p></div></div>';
      else if (!loc.length && S.historyNotice === 'error' && !S.chartLoading) h += '<div class="empty-state" role="status"><span class="empty-state-icon">' + icon('history', 18) + '</span><div class="empty-state-copy"><b>نمودار فعلاً خالی است</b><p>دادهٔ رسمی در دسترس نیست و هنوز قیمت محلی برای این محصول ثبت نشده. بعداً دوباره تلاش کنید یا محصول را در واچ‌لیست بگذارید.</p></div></div>';
    }
    if (S.dk && S.dk.lowest30dOfficial) h += `<div class="card"><span class="muted">کمترین قیمت اعلامی دیجی‌کالا در ۳۰ روز اخیر</span><div class="pv">${money(S.dk.lowest30dOfficial, 14)}</div></div>`;
    return h;
  }
  const localOnly = () => { const p = Store.get().products[S.key], local = App.localHistoryPoints(); if (!p || !local.length) return ''; return `<div class="card"><b>نقاط ثبت‌شدهٔ محلی</b>${chart([], local, 365)}</div>`; };

  function tabInspector() {
    const points = App.combinedHistoryPoints();
    if (!points.length) return '<div class="card muted">هنوز نقطهٔ تاریخیِ قابل‌فروش برای بررسی نداریم. تب «تاریخچه» را باز کنید؛ اگر دریافت رسمی خطا داد، ثبت‌های محلی بعد از بازدیدهای بعدی به‌مرور جمع می‌شوند.</div>';
    const r = App.inspector(), T = {
      confirmed: 'کاهش قیمت نسبت به سابقه دیده شد',
      'rise-signal': 'نشانهٔ افزایش قیمت یا مرجع بالاتر دیده شد',
      insufficient: r.detail === 'no-drop' ? 'کاهش معناداری نسبت به سابقه دیده نشد' : 'برای نتیجه‌گیری داده کافی نیست'
    };
    const cf = { high: 'بالا', medium: 'متوسط', low: 'پایین', none: 'ندارد' }[r.confidence];
    let h = `<div class="verdict v-${r.verdict}">${T[r.verdict]}<div class="muted" style="font-weight:400">میزان اطمینان تحلیل: ${cf}</div></div>`;
    if (S.chart && S.chart.variants.length > 1) h += `<div class="card"><label class="muted">واریانت تاریخچه را با رنگ همین صفحه تطبیق دهید</label><div style="margin-top:5px"><select data-sel="variant">${S.chart.variants.map((x, i) => `<option value="${i}" ${i === S.variantIdx ? 'selected' : ''}>${U.esc(x.title || 'واریانت ' + (i + 1))}</option>`).join('')}</select> <span class="chip ${S.variantManual ? 'warn' : S.variantExact ? 'good' : 'warn'}">${S.variantManual ? 'انتخاب دستی' : S.variantExact ? 'تطبیق خودکار' : 'واریانت مبهم'}</span></div></div>`;
    const n = r.numbers;
    if (n && n.baseline) h += `<div class="grid2"><div class="m"><span>قیمت پایه · میانهٔ داده‌های پیش از ۱۴ روز اخیر</span><b>${money(n.baseline, 12)}</b></div><div class="m"><span>${S.product?.price > 0 ? 'قیمت فعلی صفحه' : 'آخرین قیمت ثبت‌شده'}</span><b>${money(n.current, 12)}</b></div><div class="m"><span>تغییر نسبت به پایه</span><b>${U.fmtPct(n.realDropPct)}</b></div><div class="m"><span>تخفیف ادعایی</span><b>${n.claimedPct == null ? '—' : U.fmtPct(n.claimedPct)}</b></div><div class="m"><span>کمترین قیمت دوره</span><b>${money(n.min, 12)}</b></div><div class="m"><span>بیشترین قیمت دوره</span><b>${money(n.max, 12)}</b></div></div><div class="muted" style="margin-top:6px">آخرین نقطه: ${U.faDate(n.latest)} · ${U.toFa(n.ageDays)} روز پیش · ${U.toFa(n.baselinePoints || 0)} نقطه برای پایه</div>`;
    if (r.signals.length) h += `<div class="card"><b class="warn">نشانه‌ها</b><ul>${r.signals.map(s => `<li>${textWithCurrency(s.text)}</li>`).join('')}</ul></div>`;
    h += `<details class="card muted"><summary class="card-title">${icon('shield')}روش و محدودیت‌ها</summary><ul><li>قیمت پایه، میانهٔ قیمت‌های قابل‌فروشِ ثبت‌شده تا ۱۴ روز پیش از آخرین داده است؛ حداقل ۱۰ نقطه در ۲۱ روز و ۵ نقطه برای پایه لازم است.</li><li>بازرس جهش بیش از ۸٪ پیش از دورهٔ اخیر و اختلاف مرجع/تخفیف ادعایی را علامت می‌زند. این‌ها نشانه‌اند، نه اثبات تخلف.</li><li>قیمت فروشنده، موجودی یا گارانتی ممکن است عوض شده باشد؛ دادهٔ قدیمی یا واریانت نامطمئن نتیجهٔ قطعی نمی‌دهد.</li></ul></details>`;
    if (r.reasons.length) h += `<div class="card muted"><ul>${r.reasons.map(x => `<li>${U.esc(x)}</li>`).join('')}</ul></div>`;
    return h;
  }

  function tabWatch() {
    const db = Store.get(), cur = S.key && db.products[S.key];
    const collections = db.collections || (db.collections = {});
    const collectionList = Object.values(collections);
    const tracked = Object.values(db.products).filter(p => p.watch).sort((a, b) => (b.lastTs || 0) - (a.lastTs || 0));
    const iconChoices = [['gift', 'هدیه'], ['heart', 'علاقه'], ['tag', 'مناسبت'], ['layers', 'دسته'], ['wallet', 'خرید'], ['pin', 'برنامه'], ['file', 'فهرست'], ['shop', 'فروشگاه'], ['bag', 'کیف خرید'], ['cart', 'سبد خرید'], ['global', 'عمومی'], ['bell', 'هشدار']];
    if (watchCollectionFilter !== 'all' && watchCollectionFilter !== 'none' && !collections[watchCollectionFilter]) watchCollectionFilter = 'all';
    const collectionSelect = p => collectionList.length ? `<label class="watch-item-collection" aria-label="مجموعهٔ ${U.esc((p.title || 'محصول').slice(0, 36))}"><span>${icon('layers', 14)}</span><select data-sel="collection" data-key="${U.esc(p.key)}" aria-label="انتقال ${U.esc((p.title || 'محصول').slice(0, 36))} به مجموعه"><option value="">بدون مجموعه</option>${collectionList.map(c => `<option value="${U.esc(c.id)}" ${p.collectionId === c.id ? 'selected' : ''}>${U.esc(c.name)}</option>`).join('')}</select></label>` : '';
    const itemCard = p => {
      const first = p.local?.[0], change = first && p.lastPrice ? (p.lastPrice - first.p) / first.p * 100 : null;
      const hit = p.target > 0 && p.lastPrice <= p.target, current = p.key === S.key;
      const priceLabel = p.lastTs ? new Date(p.lastTs).toLocaleDateString('fa-IR') : 'هنوز قیمتی ثبت نشده';
      const state = hit ? 'به قیمت هدف رسیده' : p.target ? 'در انتظار قیمت هدف' : 'قیمت هدف تنظیم نشده';
      const currentPrice = current ? Number(S.product?.price || p.lastPrice || 0) : Number(p.lastPrice || 0);
      const targetEditor = current ? `<div class="watch-target-row"><label for="tgt">قیمت هشدار</label><div class="watch-target-controls"><input type="text" id="tgt" class="watch-target-input" inputmode="numeric" autocomplete="off" spellcheck="false" dir="ltr" aria-label="قیمت هدف به تومان" value="${formatPriceInputValue(p.target)}" placeholder="تومان"><button type="button" class="btn icon-btn" data-act="setTarget" aria-label="ثبت قیمت هدف" title="ثبت قیمت هدف">${icon('check')}</button></div></div>` : '';
      return `<article class="card watch-item ${current ? 'current' : ''}">
        <div class="watch-item-top"><div class="watch-item-copy"><b title="${U.esc(p.title || p.key)}">${U.esc((p.title || p.key).slice(0, 90))}</b><span>${U.esc(p.lastSource || 'قیمت ثبت‌شده')} · ${priceLabel}</span></div><div class="watch-item-actions"><a class="btn sec icon-btn icon-only" href="${U.esc(p.url)}" target="_blank" rel="noopener noreferrer" aria-label="بازکردن محصول" title="بازکردن محصول">${icon('global')}</a><button class="btn sec icon-btn icon-only" data-rm="${U.esc(p.key)}" aria-label="حذف از واچ‌لیست" title="حذف از واچ‌لیست">${icon('trash')}</button></div></div>
        <div class="watch-item-bottom"><strong class="watch-item-price">${currentPrice ? money(currentPrice, 14) : '—'}</strong><span class="watch-item-target">${icon('target', 13)}هدف <b>${p.target ? money(p.target, 12) : 'تنظیم‌نشده'}</b></span><span class="watch-item-state ${hit ? 'good' : 'warn'}" title="${U.esc(state)}">${icon(hit ? 'check' : 'clock', 13)}${hit ? 'به هدف رسید' : p.target ? 'در انتظار هدف' : 'بدون هدف'}${change == null ? '' : ' · ' + U.fmtPct(change)}</span></div>
        ${targetEditor}${collectionSelect(p)}</article>`;
    };
    let h = `<div class="watch-head"><div class="watch-head-copy"><span class="watch-head-icon">${icon('heart', 18)}</span><div><b>واچ‌لیست</b><small>${U.toFa(tracked.length)} محصول زیرنظر</small></div></div><button class="btn sec icon-btn" data-act="checkNow" title="بررسی قیمت‌های واچ‌لیست">${iconText('refresh', 'بررسی قیمت‌ها')}</button></div>`;
    if (cur && !cur.watch) {
      const currentTitle = Extract.coreTitle(S.product?.title) || S.product?.title || cur.title || 'محصول فعلی';
      const currentPrice = Number(S.product?.price || cur.lastPrice || 0);
      h += `<section class="card watch-current"><div class="watch-current-top"><b class="card-title">${icon('tag')}<span>افزودن محصول این صفحه</span></b>${switchRow('پیگیری قیمت', 'data-ck="watch"', false, 'bell')}</div><div class="watch-current-name">${U.esc(currentTitle)}</div><div class="watch-current-price"><span>قیمت فعلی</span><b>${currentPrice ? money(currentPrice, 14) : '—'}</b></div><div class="watch-target-row"><label for="tgt">هشدار در قیمت هدف</label><div class="watch-target-controls"><input type="text" id="tgt" class="watch-target-input" inputmode="numeric" autocomplete="off" spellcheck="false" dir="ltr" aria-label="قیمت هدف به تومان" value="${formatPriceInputValue(cur.target)}" placeholder="تومان"><button type="button" class="btn icon-btn" data-act="setTarget" aria-label="ثبت قیمت هدف" title="ثبت قیمت هدف">${icon('check')}</button></div></div></section>`;
    }
    const collectionCounts = new Map();
    for (const product of tracked) {
      const id = collections[product.collectionId] ? product.collectionId : 'none';
      collectionCounts.set(id, (collectionCounts.get(id) || 0) + 1);
    }
    const filters = [
      { id: 'all', name: 'همه', icon: 'layers', count: tracked.length },
      ...collectionList.map(c => ({ id: c.id, name: c.name, icon: c.icon || 'layers', count: collectionCounts.get(c.id) || 0 })),
      ...(collectionCounts.has('none') ? [{ id: 'none', name: 'بدون مجموعه', icon: 'tag', count: collectionCounts.get('none') }] : [])
    ];
    const selectedCollection = collections[watchCollectionFilter];
    const selectionActions = selectedCollection && collectionEditId === selectedCollection.id
      ? `<div class="collection-inline-form"><label for="collectionEditName">نام مجموعه</label><input type="text" id="collectionEditName" maxlength="32" value="${U.esc(selectedCollection.name)}" aria-label="نام مجموعه" aria-describedby="collectionEditNameError"><small id="collectionEditNameError" class="collection-form-error" hidden>نام مجموعه را وارد کنید.</small><button class="btn icon-btn" data-act="saveCollection" data-collection-id="${U.esc(selectedCollection.id)}" aria-label="ذخیرهٔ نام مجموعه" title="ذخیره">${icon('check')}</button><button class="btn sec icon-btn" data-act="cancelCollectionEdit" aria-label="لغو ویرایش" title="لغو">${icon('close')}</button></div>`
      : selectedCollection && collectionDeleteId === selectedCollection.id
        ? `<div class="collection-confirm" role="status"><span>محصول‌ها حفظ می‌شوند.</span><button class="btn bad icon-btn" data-act="confirmDeleteCollection" data-collection-id="${U.esc(selectedCollection.id)}" aria-label="حذف مجموعه" title="حذف">${iconText('trash', 'حذف')}</button><button class="btn sec icon-btn" data-act="cancelCollectionDelete" aria-label="انصراف از حذف" title="انصراف">${icon('close')}</button></div>`
        : selectedCollection
          ? `<div class="collection-selection-actions"><button class="btn sec" data-act="editCollection" data-collection-id="${U.esc(selectedCollection.id)}">${iconText('pen', 'ویرایش')}</button><button class="btn sec icon-btn" data-act="requestDeleteCollection" data-collection-id="${U.esc(selectedCollection.id)}" aria-label="حذف مجموعه" title="حذف">${icon('trash')}</button></div>`
          : '';
    const collectionPills = collectionList.length || tracked.length
      ? `<div class="collection-pills" aria-label="فیلتر مجموعه‌ها">${filters.map(f => `<button type="button" class="collection-pill" data-act="toggleCollection" data-collection-id="${U.esc(f.id)}" aria-pressed="${watchCollectionFilter === f.id}">${icon(f.icon, 14)}<span>${U.esc(f.name)}</span><small>${U.toFa(f.count)}</small></button>`).join('')}</div>`
      : '<p class="muted collection-help">برای دسته‌بندی محصولات، مجموعه بسازید.</p>';
    h += `<section class="collection-manager"><div class="collection-manager-head"><div class="collection-manager-title">${icon('layers')}<b>مجموعه‌ها</b></div><button type="button" class="btn sec icon-btn" data-act="toggleCollectionForm" aria-expanded="${collectionFormOpen}" aria-controls="collectionCreateForm" aria-label="${collectionFormOpen ? 'بستن فرم ساخت مجموعه' : 'ساخت مجموعهٔ جدید'}" title="${collectionFormOpen ? 'بستن فرم' : 'ساخت مجموعه'}">${icon(collectionFormOpen ? 'close' : 'tag')}<span>${collectionFormOpen ? 'بستن' : 'مجموعهٔ جدید'}</span></button></div>${collectionPills}${selectionActions}<div class="collection-create-form" id="collectionCreateForm" ${collectionFormOpen ? '' : 'hidden'}><label for="collectionName" class="collection-icon-label">نام مجموعه</label><div class="collection-name-row"><input type="text" id="collectionName" maxlength="32" aria-describedby="collectionNameError" aria-label="نام مجموعهٔ جدید" placeholder="مثلاً تولد یا هدیه"><button type="button" class="btn collection-create-submit" data-act="createCollection">${iconText('check', 'ساخت')}</button><button type="button" class="btn sec icon-btn" data-act="toggleCollectionForm" aria-label="لغو ساخت مجموعه" title="لغو">${icon('close')}</button></div><small id="collectionNameError" class="collection-form-error" hidden>نام مجموعه را وارد کنید.</small><span class="collection-icon-label">آیکون</span><div class="collection-icon-picker" role="group" aria-label="انتخاب آیکون مجموعه">${iconChoices.map(([name, label], i) => `<button type="button" class="collection-icon-choice" data-collection-icon="${name}" aria-label="${label}" title="${label}" aria-pressed="${i === 0}">${icon(name, 18)}</button>`).join('')}</div></div></section>`;
    const visible = tracked.filter(p => watchCollectionFilter === 'all' || (watchCollectionFilter === 'none' ? !collections[p.collectionId] : p.collectionId === watchCollectionFilter));
    if (visible.length) h += `<div class="watch-list-title"><span>${U.esc(filters.find(f => f.id === watchCollectionFilter)?.name || 'محصولات زیرنظر')}</span><small>${U.toFa(visible.length)} کالا</small></div><div class="watch-list">${visible.map(itemCard).join('')}</div>`;
    else if (tracked.length) h += `<div class="collection-empty">در این مجموعه هنوز محصولی نیست.</div>`;
    else if (!cur?.watch && !S.product) h += `<div class="empty-state watch-empty" role="status"><span class="empty-state-icon">${icon('heart', 18)}</span><div class="empty-state-copy"><b>هنوز محصولی زیر نظر نیست</b><p>برای افزودن کالا، صفحهٔ محصول را باز کنید.</p></div></div>`;
    return `<div class="watch-layout">${h}</div>`;
  }

  function settingsSection(title, iconName, content) {
    return `<section class="settings-section"><h3 class="settings-heading">${icon(iconName)}<span>${U.esc(title)}</span></h3><div class="card settings-card">${content}</div></section>`;
  }

  function tabSettings() {
    const st = Store.get().settings, alerts = st.alerts || { enabled: true, intervalMin: 60 }; let h = '';
    h += settingsSection('نمایش و رفتار', 'settings',
      switchRow('تم روشن', 'data-set="theme"', st.theme === 'light', 'sun') +
      switchRow('چسبیدن پنل به لبه‌ها', 'data-set="snap"', !!st.snap, 'pin') +
      switchRow('نمایش فقط در صفحهٔ محصول', 'data-set="productPageOnly"', !!st.productPageOnly, 'search'));
    const sources = Object.values(Sources.registry).map(r => switchRow(r.label, `data-src="${r.id}"`, !!st.sources[r.id], r.icon || 'global', !r.implemented)).join('');
    const city = Sources.snappshop.cities[st.snappCity] ? st.snappCity : 'tehran';
    const citySelector = `<div class="setting-input-row"><label for="snappCity">${icon('cart')}<span>شهر قیمت‌گذاری اسنپ‌شاپ</span></label><span class="select-shell setting-city-select"><select id="snappCity" data-sel="snappCity" aria-label="شهر قیمت‌گذاری اسنپ‌شاپ">${Object.entries(Sources.snappshop.cities).map(([id, value]) => `<option value="${id}" ${id === city ? 'selected' : ''}>${U.esc(value.label)}</option>`).join('')}</select></span></div>`;
    h += settingsSection('منابع قیمت', 'global', sources + citySelector + `<div class="setting-hint" title="مجوزهای شبکه فقط: ${U.esc(Net.ALLOWED.join('، '))}"><kbd>Alt+Shift+G</kbd><span>باز/بستن پنل</span></div>`);
    const alertSettings = switchRow('فعال‌کردن هشدار قیمت', 'data-set="alertsEnabled"', !!alerts.enabled, 'bell') +
      `<div class="setting-input-row"><label for="ival">${icon('clock')}<span>فاصلهٔ بررسی (دقیقه)</span></label><input type="text" inputmode="numeric" id="ival" aria-label="فاصلهٔ بررسی هشدار به دقیقه، حداقل ۱۵" value="${U.toFa(alerts.intervalMin || 60)}"></div><div class="muted setting-note">حداقل ۱۵ دقیقه</div>`;
    h += settingsSection('هشدار قیمت', 'bell', alertSettings);
    const diagnostics = `<div class="diagnostics-option"><div class="diagnostics-option-copy">${icon('bug')}<div><b>گزارش و عیب‌یابی</b><small>نسخهٔ افزونه، رویدادها و خطاهای اخیر</small></div></div><button type="button" class="btn sec icon-btn diagnostics-open" data-tab="log" aria-controls="body" title="بازکردن گزارش و عیب‌یابی">${iconText('bug', 'بازکردن')}</button></div>`;
    h += settingsSection('عیب‌یابی', 'bug', diagnostics);
    const feedbackCount = Array.isArray(Store.get().matchFeedback) ? Store.get().matchFeedback.length : 0;
    const feedbackSettings = '<div class="match-feedback-settings"><div class="match-feedback-copy"><b>بازخوردهای تطبیق · ' + U.toFa(feedbackCount) + ' نمونه</b><small>در گزارش اشتباه، دلیل انتخاب کنید. نمونه‌ها محلی می‌مانند؛ خروجی آموزشی منبع، عنوان‌ها، شواهد و دلیل را دارد و لینک، شناسه و قیمت را حذف می‌کند. تا وقتی endpoint امن تنظیم نشود، چیزی آپلود نمی‌شود.</small></div><div class="match-feedback-actions"><button type="button" class="btn sec icon-btn" data-act="exportMatchFeedback" title="خروجی نمونه‌های آموزشی" ' + (feedbackCount ? '' : 'disabled') + '>' + iconText('download', 'خروجی نمونه‌ها') + '</button><button type="button" class="btn sec icon-btn" data-act="clearMatchFeedback" title="پاک‌کردن نمونه‌های بازخورد" ' + (feedbackCount ? '' : 'disabled') + '>' + iconText('trash', 'پاک‌کردن') + '</button></div></div>';
    h += settingsSection('یادگیری تطبیق', 'check', feedbackSettings);
    const dataActions = `<div class="btns"><button class="btn sec icon-btn" data-act="expCsv">${iconText('download', 'خروجی CSV')}</button><button class="btn sec icon-btn" data-act="expJson">${iconText('download', 'خروجی JSON')}</button><button class="btn sec icon-btn" data-act="impCsv">${iconText('upload', 'ورود CSV')}</button><button class="btn bad icon-btn" data-act="clearProd" title="پاک‌کردن تاریخچهٔ محلی این محصول">${iconText('trash', 'حذف محصول')}</button><button class="btn bad icon-btn" data-act="clearAll" title="پاک‌کردن همهٔ داده‌ها و تنظیمات">${iconText('trash', 'حذف همه')}</button></div><input type="file" id="file" accept=".csv" style="display:none">`;
    const aboutData = `<div class="about-data-layout"><div><div class="about-copy"><b>تخفیف‌سنج</b><p>ابزاری برای مقایسهٔ قیمت، بررسی سابقه و پیگیری کاهش قیمت محصولات در فروشگاه‌های پشتیبانی‌شده.</p></div><div class="about-data-actions"><div class="about-repo"><a href="https://github.com/Soheil-Aghayani/Takhfifsanj" target="_blank" rel="noopener noreferrer" aria-label="مخزن تخفیف‌سنج در گیت‌هاب" title="مخزن تخفیف‌سنج در گیت‌هاب">${icon('global')}<span>مخزن پروژه</span></a></div><div class="contact-links" aria-label="راه‌های تماس"><a href="mailto:soheyl.aghayani@gmail.com" aria-label="ارسال ایمیل" title="ایمیل">${icon('letter')}</a><a href="https://t.me/env_soh" target="_blank" rel="noopener noreferrer" aria-label="تماس در تلگرام" title="تلگرام">${icon('chat')}</a></div></div></div><section class="saved-data-section" aria-labelledby="savedDataHeading"><h4 class="saved-data-heading" id="savedDataHeading">${icon('file')}<span>داده‌های ذخیره‌شده</span></h4><div class="saved-data-actions">${dataActions}</div></section></div>`;
    h += settingsSection('درباره، تماس و داده‌ها', 'tag', aboutData);
    return h;
  }
  function diagnosticsVersion() {
    try {
      const runtime = typeof browser !== 'undefined' && browser.runtime?.getManifest
        ? browser.runtime
        : typeof chrome !== 'undefined' && chrome.runtime?.getManifest ? chrome.runtime : null;
      const value = runtime?.getManifest().version;
      if (value) return U.toFa(value);
    } catch {}
    try { if (typeof GM_info !== 'undefined' && GM_info.script?.version) return U.toFa(GM_info.script.version); } catch {}
    return '—';
  }
  function diagnosticsSummary() {
    const product = S.product || {};
    return `نسخه ${diagnosticsVersion()} · محصول: ${S.key} · منبع قیمت: ${product.priceSource || '—'}${product.priceNote ? ' · ' + product.priceNote : ''}`;
  }
  function diagnosticsLogRows() {
    return Log.all().slice(-60).reverse().map(entry => ({
      className: entry.level === 'error' ? 'e' : entry.level === 'warn' ? 'w' : '',
      text: `${new Date(entry.t).toLocaleTimeString('en-GB')} [${entry.scope}] ${entry.msg}`
    }));
  }
  async function copyTextToClipboard(text) {
    try {
      if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(text); return true; }
    } catch {}
    if (typeof document.execCommand !== 'function') return false;
    const field = document.createElement('textarea');
    field.value = text;
    field.setAttribute('readonly', '');
    Object.assign(field.style, { position: 'fixed', left: '-9999px', top: '0', opacity: '0' });
    try {
      (document.body || document.documentElement).appendChild(field);
      field.focus(); field.select(); field.setSelectionRange(0, text.length);
      return document.execCommand('copy');
    } catch { return false; }
    finally { field.remove(); }
  }
  async function copyDiagnostics() {
    const status = $('#diagnosticsCopyStatus');
    const button = $('[data-act="copyDiagnostics"]');
    if (!status || !button) return;
    const rows = diagnosticsLogRows();
    const report = [diagnosticsSummary(), ...(rows.length ? rows.map(row => row.text) : ['بدون رویداد'])].join('\n');
    button.disabled = true;
    status.classList.remove('bad');
    status.textContent = '';
    try {
      if (!await copyTextToClipboard(report)) throw new Error('Clipboard is unavailable');
      status.textContent = 'گزارش عیب‌یابی کپی شد';
    } catch {
      status.classList.add('bad');
      status.textContent = 'کپی انجام نشد؛ دوباره تلاش کنید';
    } finally {
      button.disabled = false;
    }
  }
  function tabLog() {
    const legacy = ['ghpro12-host', 'ghafel-pc-btn', 'ghafel-pc-panel'].filter(id => document.getElementById(id));
    let h = legacy.length ? `<div class="banner">نسخه‌های قدیمی هم‌زمان فعال‌اند (${legacy.join('، ')}). در Tampermonkey آن‌ها را غیرفعال کنید تا فقط یک پنل بماند.</div>` : '';
    h += `<div class="diagnostics-actions"><button type="button" class="btn sec icon-btn diagnostics-back" data-tab="settings">${iconText('settings', 'بازگشت به تنظیمات')}</button><div class="diagnostics-copy-group"><button type="button" class="btn sec icon-btn" data-act="copyDiagnostics" title="کپی گزارش عیب‌یابی">${iconText('clipboardCopy', 'کپی گزارش')}</button><span class="diagnostics-copy-status" id="diagnosticsCopyStatus" role="status" aria-live="polite"></span></div></div>`;
    h += `<div class="card muted">${U.esc(diagnosticsSummary())}</div>`;
    const rows = diagnosticsLogRows();
    h += `<div class="card log">${rows.map(row => `<div class="${row.className}">${U.esc(row.text)}</div>`).join('') || 'بدون رویداد'}</div>`;
    return h;
  }

  const TABS = [['compare', 'compare', 'مقایسه', 'مقایسهٔ قیمت'], ['history', 'history', 'تاریخچه', 'تاریخچهٔ قیمت'], ['inspect', 'search', 'بازرس', 'بازرس تخفیف'], ['watch', 'heart', 'واچ‌لیست', 'واچ‌لیست قیمت'], ['settings', 'settings', 'تنظیمات', 'تنظیمات افزونه']];
  let lastIndicatorTarget = null;
  let sourceFilter = null, sourceFilterIdentity = '';
  const tabScrollPositions = Object.create(null);
  let watchCollectionFilter = 'all';
  let collectionFormOpen = false;
  let collectionEditId = '', collectionDeleteId = '';
  let tabMorphSequence = 0, tabMorphActive = false, tabMorphAnimations = [];
  let queuedAppRender = false, appRenderFrame = 0;
  const requestFrame = callback => typeof requestAnimationFrame === 'function' ? requestAnimationFrame(callback) : setTimeout(callback, 16);
  const cancelFrame = frame => typeof cancelAnimationFrame === 'function' ? cancelAnimationFrame(frame) : clearTimeout(frame);
  function queueAppRender() {
    queuedAppRender = true;
    if (tabMorphActive || appRenderFrame) return;
    appRenderFrame = requestFrame(() => {
      appRenderFrame = 0;
      if (tabMorphActive || !queuedAppRender) return;
      queuedAppRender = false;
      render();
    });
  }
  function cancelTabMorph() {
    tabMorphSequence += 1;
    tabMorphAnimations.forEach(animation => { try { animation.cancel(); } catch {} });
    tabMorphAnimations = []; tabMorphActive = false;
    $('#panel')?.querySelectorAll('.tab-morph-overlay').forEach(node => node.remove());
  }
  function positionTabIndicator(fromRect = null) {
    const nav = $('#tabs'), indicator = nav?.querySelector('.tab-indicator'), active = nav?.querySelector('.tab.on');
    if (!nav || !indicator) return null;
    if (!active) { indicator.style.opacity = '0'; lastIndicatorTarget = null; return null; }
    indicator.style.opacity = '1';
    const navRect = nav.getBoundingClientRect(), activeRect = active.getBoundingClientRect();
    const labelWidth = active.querySelector('.tab-label')?.scrollWidth || 0;
    const width = Math.min(activeRect.width, Math.max(48, Math.ceil(labelWidth + 12))), height = 40;
    const target = {
      left: activeRect.left - navRect.left + (activeRect.width - width) / 2,
      top: (navRect.height - height) / 2,
      width,
      height
    };
    const changed = !lastIndicatorTarget || Object.keys(target).some(key => Math.abs(target[key] - lastIndicatorTarget[key]) > 0.5);
    indicator.style.left = target.left + 'px';
    indicator.style.top = target.top + 'px';
    indicator.style.width = target.width + 'px';
    indicator.style.height = target.height + 'px';
    if (fromRect) indicator.getAnimations?.().forEach(animation => animation.cancel());
    indicator.style.transform = 'none';
    const destinationRect = indicator.getBoundingClientRect();
    if (fromRect) {
      lastIndicatorTarget = target;
      if ((typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) || !indicator.animate) return destinationRect;
      const dx = fromRect.left - destinationRect.left, dy = fromRect.top - destinationRect.top;
      const sx = fromRect.width / Math.max(destinationRect.width, 1), sy = fromRect.height / Math.max(destinationRect.height, 1);
      const start = `translate3d(${dx}px, ${dy}px, 0) scale(${sx}, ${sy})`;
      const settle = `translate3d(${dx * 0.08}px, ${dy * 0.08}px, 0) scale(${1 + (sx - 1) * 0.08}, ${1 + (sy - 1) * 0.08})`;
      const duration = 500;
      const animation = indicator.animate([
        { transform: start, borderRadius: '999px' },
        { offset: 0.72, transform: settle, borderRadius: '999px' },
        { transform: 'translate3d(0,0,0) scale(1,1)', borderRadius: '999px' }
      ], { duration, easing: 'cubic-bezier(.22,1,.36,1)' });
      animation.onfinish = () => { indicator.style.transform = 'none'; };
      return destinationRect;
    }
    if (changed) {
      indicator.getAnimations?.().forEach(animation => animation.cancel());
    }
    lastIndicatorTarget = target;
    return destinationRect;
  }
  function renderTabs(fromRect = null) {
    const nav = $('#tabs'); if (!nav) return;
    if (!TABS.some(([key]) => key === S.tab) && S.tab !== 'log') S.tab = 'compare';
    const existingMain = nav.querySelector('.tab-main');
    const canonicalTabs = nav.children.length === 2
      && nav.children[0].classList.contains('tab-indicator')
      && nav.children[1] === existingMain
      && existingMain?.children.length === TABS.length
      && TABS.every(([key], index) => existingMain.children[index]?.id === 'tab-' + key);
    if (!canonicalTabs) {
      nav.replaceChildren();
      lastIndicatorTarget = null;
      const indicator = document.createElement('span'); indicator.className = 'tab-indicator'; indicator.setAttribute('aria-hidden', 'true');
      const main = document.createElement('div'); main.className = 'tab-main'; main.setAttribute('role', 'tablist'); main.setAttribute('aria-label', 'بخش‌های اصلی');
      nav.append(indicator, main);
      const appendTab = (parent, [key, ico, labelText, title]) => {
        const button = document.createElement('button'); button.type = 'button'; button.id = 'tab-' + key; button.className = 'tab'; button.dataset.tab = key;
        button.setAttribute('role', 'tab'); button.setAttribute('aria-label', title); button.setAttribute('aria-controls', 'body'); button.setAttribute('title', title);
        const iconNode = document.createElement('span'); iconNode.className = 'tab-icon'; iconNode.setAttribute('aria-hidden', 'true'); iconNode.innerHTML = icon(ico);
        const labelNode = document.createElement('span'); labelNode.className = 'tab-label'; labelNode.setAttribute('aria-hidden', 'true'); labelNode.textContent = labelText;
        button.append(iconNode, labelNode);
        parent.appendChild(button);
      };
      TABS.forEach(item => appendTab(main, item));
      if (nav.dataset.indicatorListener !== 'true') {
        nav.addEventListener('scroll', () => positionTabIndicator(), { passive: true });
        nav.dataset.indicatorListener = 'true';
      }
    }
    nav.classList.remove('diagnostics-on');
    nav.querySelectorAll('.diagnostics-dock,#tab-log').forEach(node => node.remove());
    for (const [key] of TABS) {
      const button = nav.querySelector('#tab-' + key), active = key === S.tab || (key === 'settings' && S.tab === 'log');
      button.classList.toggle('on', active); button.setAttribute('aria-selected', String(active));
    }
    return positionTabIndicator(fromRect);
  }
  let countdownTimer = null;
  function scheduleCountdownTick() {
    if (countdownTimer) return;
    countdownTimer = setTimeout(() => {
      countdownTimer = null;
      if (S.tab !== 'history') return;
      const value = Math.max(0, Math.ceil((S.historyCooldownUntil - Date.now()) / 1000));
      const counter = root?.querySelector('[data-history-countdown]');
      const retry = root?.querySelector('[data-act="reloadHistory"]');
      const statusText = root?.querySelector('.history-status-copy p');
      if (!counter || !retry) return;
      if (value) {
        counter.innerHTML = `${U.toFa(value)}<small>ثانیه</small>`;
        retry.disabled = true;
        scheduleCountdownTick();
      } else {
        counter.innerHTML = `${icon('check', 16)}<small>آماده</small>`;
        retry.disabled = !!S.chartLoading;
        if (statusText) statusText.textContent = 'اکنون می‌توانید دوباره تلاش کنید.';
      }
    }, 1000);
  }
  function animateTabContent(bodyNode, originRect = null) {
    if (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
    const entering = bodyNode.querySelector('.body-content');
    if (!entering || typeof entering.animate !== 'function') return false;
    const panel = $('#panel'), panelRect = panel?.getBoundingClientRect(), bodyRect = bodyNode.getBoundingClientRect();
    if (!panel || !panelRect || !bodyRect.width || !bodyRect.height || typeof panelRect.left !== 'number') return false;
    const source = originRect || { left: bodyRect.left + bodyRect.width / 2 - 28, top: bodyRect.top + 6, width: 56, height: 38 };
    const overlay = document.createElement('div'); overlay.className = 'tab-morph-overlay'; overlay.setAttribute('aria-hidden', 'true');
    const end = { left: bodyRect.left - panelRect.left, top: bodyRect.top - panelRect.top, width: bodyRect.width, height: bodyRect.height };
    const dx = source.left - bodyRect.left, dy = source.top - bodyRect.top;
    const sx = Math.max(.01, source.width / bodyRect.width), sy = Math.max(.01, source.height / bodyRect.height);
    const startTransform = `translate3d(${dx}px,${dy}px,0) scale(${sx},${sy})`;
    const color = getComputedStyle(bodyNode), accent = color.getPropertyValue('--acc2').trim() || '#f0c65a', panelColor = color.getPropertyValue('--panel').trim() || '#15181e';
    Object.assign(overlay.style, { left: end.left + 'px', top: end.top + 'px', width: end.width + 'px', height: end.height + 'px', borderRadius: '18px' });
    panel.appendChild(overlay);
    const cleanup = () => { if (overlay.isConnected) overlay.remove(); };
    let enteringAnimation, morphAnimation;
    try {
      enteringAnimation = entering.animate([
        { opacity: 0, transform: 'translateY(6px)' },
        { opacity: 1, transform: 'translateY(0)' }
      ], { duration: 420, delay: 80, easing: 'cubic-bezier(.2,.8,.2,1)' });
      morphAnimation = overlay.animate([
        { transform: startTransform, borderRadius: '18px', backgroundColor: accent, opacity: .96 },
        { offset: .72, transform: 'translate3d(0,0,0) scale(1.015,1.015)', borderRadius: '12px', backgroundColor: panelColor, opacity: .92 },
        { transform: 'translate3d(0,0,0) scale(1,1)', borderRadius: '0px', backgroundColor: panelColor, opacity: 0 }
      ], { duration: 500, easing: 'cubic-bezier(.22,1,.36,1)' });
    } catch {
      try { enteringAnimation?.cancel(); morphAnimation?.cancel(); } catch {}
      cleanup();
      return false;
    }
    const sequence = ++tabMorphSequence;
    tabMorphActive = true; tabMorphAnimations = [enteringAnimation, morphAnimation];
    const release = () => {
      if (sequence !== tabMorphSequence) return;
      cleanup(); tabMorphAnimations = []; tabMorphActive = false;
      if (queuedAppRender) queueAppRender();
    };
    const fallback = setTimeout(release, 540);
    Promise.allSettled([enteringAnimation.finished, morphAnimation.finished]).then(() => { clearTimeout(fallback); release(); });
    return true;
  }

  function render(transition = {}) {
    if (!root) return;
    if (appRenderFrame) { cancelFrame(appRenderFrame); appRenderFrame = 0; }
    queuedAppRender = false;
    if (tabMorphActive) cancelTabMorph();
    const st = Store.get().settings, p = S.product || {}, freeSearchView = S.freeSearch && S.tab === 'compare';
    const feedbackOwner = `${p.key || ''}|variant|${p.variantId || ''}`;
    if (feedbackDraftKey && feedbackDraftOwner !== feedbackOwner) { feedbackDraftKey = ''; feedbackDraftReason = ''; feedbackDraftOwner = ''; }
    const pn = $('#panel'); if (!pn) return;
    pn.classList.toggle('wide', !!st.wide);
    const wideLabel = st.wide ? 'باریک‌کردن پنل' : 'عریض‌کردن پنل'; $('#wide').title = wideLabel; $('#wide').setAttribute('aria-label', wideLabel);
    pn.style.width = pn.style.height = pn.style.maxHeight = '';
    $('.wrap').className = 'wrap ' + (st.theme === 'light' ? 'light' : 'dark');
    $('#name').textContent = freeSearchView ? S.searchQuery : Extract.coreTitle(p.title) || p.title || 'نام محصول شناسایی نشد';
    $('#name').setAttribute('title', freeSearchView ? S.searchQuery : p.title || '');
    $('#price').hidden = freeSearchView;
    $('#price').innerHTML = freeSearchView ? '' : p.price ? money(p.price, 20) : '<span class="warn" style="font-size:16px">قیمت شناسایی نشد — «ثبت دستی قیمت»</span>';
    $('#meta').hidden = freeSearchView;
    $('#meta').innerHTML = freeSearchView ? '' : [p.seller ? 'فروشنده: ' + U.esc(p.seller) : '', p.warranty ? 'گارانتی: ' + U.esc(p.warranty) : ''].filter(Boolean).join(' · ');
    const indicatorTargetRect = renderTabs(transition.indicatorRect || null);
    const morphOriginRect = transition.originRect || indicatorTargetRect;
    const body = { compare: tabCompare, history: tabHistory, inspect: tabInspector, watch: tabWatch, settings: tabSettings, log: tabLog }[S.tab]();
    const bodyNode = $('#body');
    bodyNode.setAttribute('aria-labelledby', `tab-${S.tab === 'log' ? 'settings' : S.tab}`);
    const keep = bodyNode.scrollTop;
    const tamper = (typeof CreditGuard !== 'undefined' && CreditGuard.isOk() === false)
      ? '<div class="banner" style="background:rgba(248,113,113,.15);border-color:var(--bad);color:var(--bad)"><b>این نسخه تغییر داده شده است.</b></div>' : '';
    bodyNode.innerHTML = `<div class="body-content">${tamper + (S.banner ? `<div class="banner">${U.esc(S.banner)}</div>` : '') + body}</div>`;
    bodyNode.scrollTop = transition.toTab ? (tabScrollPositions[transition.toTab] || 0) : keep;
    if (transition.toTab && transition.fromTab !== transition.toTab) {
      animateTabContent(bodyNode, morphOriginRect);
    }
    const th = $('[data-set="theme"]'); if (th) { th.checked = st.theme === 'light'; th.setAttribute('aria-checked', String(th.checked)); }
  }


  function applyPos() {
    if (!host) return;
    const pos = Store.get().settings.pos || { right: 16, bottom: 16 };
    const vw = innerWidth, vh = innerHeight; const r = host.getBoundingClientRect();
    let { left, top } = pos.left != null ? pos : { left: vw - (r.width || 150) - pos.right, top: vh - (r.height || 40) - pos.bottom };
    left = Math.min(Math.max(4, left), Math.max(4, vw - (r.width || 150) - 4)); top = Math.min(Math.max(4, top), Math.max(4, vh - (r.height || 40) - 4));
    host.style.left = left + 'px'; host.style.top = top + 'px'; host.style.right = 'auto'; host.style.bottom = 'auto';
  }
  function setOpen(o) {
    panelOpen = !!o;
    $('#panel').classList.toggle('open', o); $('#pill').style.display = o ? 'none' : 'inline-flex';
    $('#pill').setAttribute('aria-expanded', String(o));
    if (o) { App.refreshProduct(); } requestAnimationFrame(applyPos);
  }

  function snapToEdges() {
    if (!Store.get().settings.snap) return; const r = host.getBoundingClientRect(), M = 8, T = 24, vw = innerWidth, vh = innerHeight;
    let l = r.left, t = r.top;
    if (l < T) l = M; else if (vw - r.right < T) l = vw - r.width - M;
    if (t < T) t = M; else if (vh - r.bottom < T) t = vh - r.height - M;
    host.style.left = Math.max(0, l) + 'px'; host.style.top = Math.max(0, t) + 'px';
  }
  async function submitManualSearch() {
    const query = String($('#q')?.value || '').trim(); S.manualQuery = query;
    if (/^https?:\/\//i.test(query)) {
      await App.addProductLink(query);
      if (!S.pageComparisonError) { S.manualQuery = ''; render(); }
      return;
    }
    App.runCompare(query ? { query, freeSearch: true } : {});
  }
  function bind() {
    const hdr = $('header'), pill = $('#pill');
    function makeDraggable(el, { ignore, onTap }) {
      let drag = null, suppressClick = false;
      el.addEventListener('pointerdown', e => { if (ignore && e.target.closest(ignore)) return; suppressClick = false; const r = host.getBoundingClientRect(); drag = { dx: e.clientX - r.left, dy: e.clientY - r.top, x0: e.clientX, y0: e.clientY, moved: false }; try { el.setPointerCapture(e.pointerId); } catch {} });
      el.addEventListener('pointermove', e => {
        if (!drag) return; if (!drag.moved && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 5) return; drag.moved = true;
        const r = host.getBoundingClientRect(), w = r.width || 150, h = r.height || 40;
        host.style.left = Math.min(Math.max(0, e.clientX - drag.dx), Math.max(0, innerWidth - w)) + 'px'; host.style.top = Math.min(Math.max(0, e.clientY - drag.dy), Math.max(0, innerHeight - h)) + 'px'; host.style.right = host.style.bottom = 'auto';
      });
      el.addEventListener('pointerup', () => {
        if (!drag) return; const d = drag; drag = null;
        if (d.moved) { suppressClick = true; snapToEdges(); const r = host.getBoundingClientRect(); Store.get().settings.pos = { left: r.left, top: r.top }; Store.save(); }
      });
      el.addEventListener('pointercancel', () => { drag = null; suppressClick = false; });
      if (onTap) el.addEventListener('click', e => {
        if (suppressClick && e.detail > 0) { suppressClick = false; e.preventDefault(); return; }
        suppressClick = false; onTap();
      });
    }
    makeDraggable(hdr, { ignore: '.x' }); makeDraggable(pill, { onTap: () => setOpen(true) });
    $('#wide').onclick = () => { const st = Store.get().settings; st.wide = !st.wide; Store.save(); render(); requestAnimationFrame(applyPos); };
    $('#body').addEventListener('scroll', () => { const t = $('#body').scrollTop, pn = $('#panel'); if (t > 60) pn.classList.add('compact'); else if (t < 8) pn.classList.remove('compact'); });
    $('#min').onclick = () => setOpen(false); $('#close').onclick = () => setOpen(false);
    root.addEventListener('click', async e => {
      const offerLink = e.target.closest('a[data-offer-link]');
      if (offerLink && e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
        e.preventDefault();
        try {
          const result = await Ext.runtime.sendMessage({ type: 'ghafel:open-offer-link', url: offerLink.href });
          if (result?.opened) return;
        } catch {}
        window.open(offerLink.href, '_blank', 'noopener');
        return;
      }
      const t = e.target.closest('[data-tab],[data-act],[data-range],[data-rm],[data-collection-icon],[data-source-filter]'); if (!t) return;
      if (t.dataset.collectionIcon) {
        e.preventDefault();
        root.querySelectorAll('[data-collection-icon]').forEach(button => { const selected = button === t; button.setAttribute('aria-pressed', String(selected)); });
        return;
      }
      if (t.dataset.sourceFilter) {
        if (!sourceFilter) sourceFilter = new Set([t.dataset.sourceFilter]);
        else if (sourceFilter.has(t.dataset.sourceFilter)) {
          sourceFilter.delete(t.dataset.sourceFilter);
          if (!sourceFilter.size) sourceFilter = null;
        } else sourceFilter.add(t.dataset.sourceFilter);
        S.showAll = false;
        return render();
      }
      const db = Store.get();
      if (t.dataset.tab) {
        if (t.dataset.tab === S.tab) return;
        const fromTab = S.tab, bodyNode = $('#body'), oldScrollTop = bodyNode.scrollTop;
        tabScrollPositions[fromTab] = oldScrollTop;
        const indicator = $('#tabs').querySelector('.tab-indicator');
        const indicatorRect = indicator?.getBoundingClientRect();
        const originRect = t.getBoundingClientRect();
        S.tab = t.dataset.tab; db.settings.tab = S.tab; Store.save();
        const transition = { indicatorRect, originRect, fromTab, toTab: t.dataset.tab };
        const result = render(transition);
        if (S.tab === 'history' && !S.chart && !S.chartLoading) setTimeout(() => App.loadHistory(), 80);
        return result;
      }
      if (t.dataset.range) { S.range = +t.dataset.range; return render(); }
      if (t.dataset.rm) { const p = db.products[t.dataset.rm]; if (p) p.watch = false; Store.save(); return render(); }
      const a = t.dataset.act;
      if (a === 'copyDiagnostics') return copyDiagnostics();
      else if (a === 'copyFinanceOffer') {
        const index = Number(t.dataset.offerIndex), offer = S.offers[index];
        if (!Number.isInteger(index) || !offer) return;
        const reset = () => {
          if (!t.isConnected) return;
          t.dataset.copyState = '';
          t.title = 'کپی برای برنامه مالی';
          t.setAttribute('aria-label', 'کپی پیشنهاد برای برنامه مالی');
          t.innerHTML = icon('clipboardCopy');
        };
        t.disabled = true;
        try {
          const payload = Exporter.financeOfferJson(S.product, offer);
          if (!await copyTextToClipboard(payload)) throw new Error('Clipboard is unavailable');
          t.dataset.copyState = 'success'; t.title = 'اطلاعات پیشنهاد کپی شد';
          t.setAttribute('aria-label', 'اطلاعات پیشنهاد برای برنامه مالی کپی شد'); t.innerHTML = icon('check');
        } catch {
          t.dataset.copyState = 'error'; t.title = 'کپی انجام نشد؛ دوباره تلاش کنید';
          t.setAttribute('aria-label', 'کپی اطلاعات پیشنهاد انجام نشد'); t.innerHTML = icon('close');
        } finally {
          t.disabled = false;
          setTimeout(reset, 1800);
        }
        return;
      }
      else if (a === 'matchFeedback' || a === 'restoreMatchFeedback') {
        const index = Number(t.dataset.offerIndex), offer = S.offers[index];
        if (!Number.isInteger(index) || !offer) return;
        if (a === 'matchFeedback' && t.dataset.verdict === 'wrong') {
          feedbackDraftKey = Model.matchFeedbackKeys(offer)[0]; feedbackDraftReason = App.matchFeedback(offer)?.reason || ''; feedbackDraftOwner = `${S.product.key}|variant|${S.product.variantId || ''}`;
          render(); requestAnimationFrame(() => $('[data-sel="feedbackReason"]')?.focus()); return;
        }
        feedbackDraftKey = ''; feedbackDraftReason = ''; feedbackDraftOwner = '';
        App.setMatchFeedback(offer, a === 'restoreMatchFeedback' ? null : t.dataset.verdict);
        return;
      }
      else if (a === 'saveMatchFeedback') {
        const offer = S.offers.find(item => Model.matchFeedbackKeys(item)[0] === feedbackDraftKey), reason = Model.matchFeedbackReason(feedbackDraftReason);
        if (!offer || !reason) return;
        feedbackDraftKey = ''; feedbackDraftReason = ''; feedbackDraftOwner = ''; App.setMatchFeedback(offer, 'wrong', reason); S.banner = 'گزارش اشتباه با دلیل، فقط روی این دستگاه ذخیره شد.'; return render();
      }
      else if (a === 'cancelMatchFeedback') { feedbackDraftKey = ''; feedbackDraftReason = ''; feedbackDraftOwner = ''; return render(); }
      else if (a === 'clearMatchFeedback') {
        if (confirm('همهٔ نمونه‌های بازخورد تطبیق پاک شوند؟')) { feedbackDraftKey = ''; feedbackDraftReason = ''; feedbackDraftOwner = ''; Store.clearMatchFeedback(); render(); }
        return;
      }
      else if (a === 'exportMatchFeedback') { Exporter.download('takhfifsanj-match-feedback.json', Exporter.matchFeedbackJson(), 'application/json'); return; }
      else if (a === 'resetSourceFilter') { sourceFilter = null; S.showAll = false; return render(); }
      else if (a === 'compare') App.runCompare();
      else if (a === 'toggleTable') { S.table = !S.table; db.settings.table = S.table; Store.save(); render(); }
      else if (a === 'manualSearch') return submitManualSearch();
      else if (a === 'relatedSearch') App.runRelatedSearch();
      else if (a === 'loadOpenProducts') App.loadOpenProductTabs();
      else if (a === 'clearPageCompare') App.clearPageComparison();
      else if (a === 'toggleAll') { S.showAll = !S.showAll; render(); }
      else if (a === 'reread') App.refreshProduct();
      else if (a === 'manual') { const v = Number(U.digits(prompt('قیمت فعلی محصول (تومان):', '') || '').replace(/\D/g, '')); if (v > 0) App.setManualPrice(v); }
      else if (a === 'reloadHistory') App.loadHistory(undefined, { refresh: true });
      else if (a === 'setTarget') {
        const digits = priceInputDigits($('#tgt')?.value || ''), v = digits ? Number(digits) : 0;
        if (!Number.isSafeInteger(v)) { S.banner = 'عدد قیمت هدف معتبر نیست.'; return render(); }
        const p = Store.touchProduct(S.key);
        p.target = v > 0 ? v : null;
        if (v > 0) p.watch = true;
        Store.save();
        S.banner = v > 0 ? `هشدار قیمت ${formatPriceInputValue(digits)} تومان ثبت شد.` : 'قیمت هدف پاک شد.';
        return render();
      }
      else if (a === 'toggleCollectionForm') {
        collectionFormOpen = !collectionFormOpen;
        render();
        if (collectionFormOpen) requestFrame(() => $('#collectionName')?.focus());
        return;
      }
      else if (a === 'toggleCollection') { watchCollectionFilter = t.dataset.collectionId || 'none'; collectionEditId = collectionDeleteId = ''; return render(); }
      else if (a === 'createCollection') {
        const input = $('#collectionName'), name = input?.value.trim().slice(0, 32);
        if (!name) { input?.setAttribute('aria-invalid', 'true'); $('#collectionNameError').hidden = false; input?.focus(); return; }
        const id = 'collection-' + (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2, 8));
        const iconName = root.querySelector('[data-collection-icon][aria-pressed="true"]')?.dataset.collectionIcon || 'gift';
        (db.collections ||= {})[id] = { id, name, icon: iconName };
        collectionFormOpen = false; collectionEditId = collectionDeleteId = ''; watchCollectionFilter = id;
        Store.save(); return render();
      }
      else if (a === 'editCollection') {
        collectionEditId = t.dataset.collectionId; collectionDeleteId = ''; render(); requestFrame(() => $('#collectionEditName')?.focus()); return;
      }
      else if (a === 'saveCollection') {
        const collection = db.collections?.[t.dataset.collectionId], input = $('#collectionEditName'), name = input?.value.trim().slice(0, 32);
        if (!collection) return;
        if (!name) { input?.setAttribute('aria-invalid', 'true'); $('#collectionEditNameError').hidden = false; input?.focus(); return; }
        collection.name = name; collectionEditId = ''; Store.save(); return render();
      }
      else if (a === 'cancelCollectionEdit') { collectionEditId = ''; return render(); }
      else if (a === 'requestDeleteCollection') { collectionDeleteId = t.dataset.collectionId; collectionEditId = ''; return render(); }
      else if (a === 'cancelCollectionDelete') { collectionDeleteId = ''; return render(); }
      else if (a === 'confirmDeleteCollection') {
        const id = t.dataset.collectionId, collection = db.collections?.[id]; if (!collection) return;
        delete db.collections[id];
        for (const product of Object.values(db.products)) if (product.collectionId === id) product.collectionId = '';
        if (watchCollectionFilter === id) watchCollectionFilter = 'all';
        collectionDeleteId = collectionEditId = '';
        Store.save(); return render();
      }
      else if (a === 'checkNow') { const r = await Alerts.checkAll(true); S.banner = `بررسی انجام شد: ${U.toFa(r.checked)} محصول، ${U.toFa(r.fired)} هشدار`; render(); }
      else if (a === 'expCsv') Exporter.download(`ghafel-${S.key.replace(/[^\w.-]+/g, '_')}.csv`, Exporter.csvFor(S.key, Analysis.valid(App.historyPoints())));
      else if (a === 'expJson') Exporter.download('ghafel-pro13-export.json', Exporter.jsonAll({ chart: S.chart }), 'application/json');
      else if (a === 'impCsv') $('#file').click();
      else if (a === 'clearProd') { if (confirm('تاریخچهٔ محلی این محصول پاک شود؟')) { Store.touchProduct(S.key).local = []; Store.save(); render(); } }
      else if (a === 'clearAll') { if (confirm('همهٔ داده‌ها و تنظیمات افزونه پاک شود؟')) { Store.reset(); render(); } }
    });
    root.addEventListener('input', e => {
      if (e.target.id === 'q') S.manualQuery = e.target.value;
      else if (e.target.id === 'tgt') formatPriceTargetInput(e.target);
      else if (e.target.id === 'ival') e.target.value = U.toFa(U.digits(e.target.value).replace(/\D/g, '').slice(0, 3));
      else if (e.target.id === 'collectionName' || e.target.id === 'collectionEditName') {
        e.target.removeAttribute('aria-invalid');
        const errorId = e.target.id === 'collectionName' ? 'collectionNameError' : 'collectionEditNameError';
        const error = $('#' + errorId); if (error) error.hidden = true;
      }
    });
    root.addEventListener('keydown', e => {
      if (e.target.id === 'q' && e.key === 'Enter') { e.preventDefault(); submitManualSearch(); }
      else if (e.target.id === 'tgt' && e.key === 'Enter') { e.preventDefault(); root.querySelector('[data-act="setTarget"]')?.click(); }
      else if ((e.target.id === 'collectionName' || e.target.id === 'collectionEditName') && e.key === 'Enter') {
        e.preventDefault(); root.querySelector(`[data-act="${e.target.id === 'collectionName' ? 'createCollection' : 'saveCollection'}"]`)?.click();
      }
    });
    root.addEventListener('change', e => {
      const t = e.target, st = Store.get().settings;
      if (t.dataset.sel === 'feedbackReason') { feedbackDraftReason = Model.matchFeedbackReason(t.value); const saveButton = root.querySelector('[data-act="saveMatchFeedback"]'); if (saveButton) saveButton.disabled = !feedbackDraftReason; return; }
      else if (t.dataset.sel === 'cand') { App.pickCandidate(t.value); return; }
      else if (t.dataset.sel === 'compareProduct') { App.setPageComparisonSelection([...root.querySelectorAll('[data-sel="compareProduct"]:checked')].map(input => input.value)); return; }
      else if (t.id === 'tgt') return;
      else if (t.dataset.sel === 'collection') { const product = Store.get().products[t.dataset.key]; if (product) product.collectionId = t.value || ''; Store.save(); return render(); }
      else if (t.dataset.sel === 'snappCity') {
        st.snappCity = Sources.snappshop.cities[t.value] ? t.value : 'tehran'; Store.save();
        S.offers = S.offers.filter(offer => offer.sourceId !== 'snappshop');
        S.sources.snappshop = { status: st.sources.snappshop ? 'idle' : 'off', count: 0, note: 'برای به‌روزرسانی قیمت، دوباره مقایسه کنید' };
        S.banner = 'شهر اسنپ‌شاپ تغییر کرد؛ برای دریافت قیمت شهر جدید دوباره مقایسه را اجرا کنید.';
      }
      else if (t.dataset.sel === 'sort') S.sort = t.value; else if (t.dataset.sel === 'variant') { S.variantIdx = +t.value; S.variantManual = true; }
      else if (t.dataset.ck === 'watch') { Store.touchProduct(S.key).watch = t.checked; Store.save(); }
      else if (t.dataset.set === 'theme') { st.theme = t.checked ? 'light' : 'dark'; Store.save(); }
      else if (t.dataset.set === 'snap') { st.snap = t.checked; Store.save(); }
      else if (t.dataset.set === 'productPageOnly') { st.productPageOnly = t.checked; Store.save(); }
      else if (t.dataset.set === 'alertsEnabled') { st.alerts.enabled = t.checked; Store.save(); }
      else if (t.dataset.src) { st.sources[t.dataset.src] = t.checked; Store.save(); }
      else if (t.id === 'ival') { st.alerts.intervalMin = Math.max(15, Number(U.digits(t.value)) || 60); t.value = U.toFa(st.alerts.intervalMin); Store.save(); }
      else if (t.id === 'file' && t.files[0]) { t.files[0].text().then(tx => { try { const n = Exporter.importLocal(S.key, Exporter.parseCsv(tx)); S.banner = `${U.toFa(n)} نقطه وارد شد (به‌عنوان دادهٔ محلی)`; } catch (er) { S.banner = 'ورود CSV ناموفق: ' + er.message; } render(); }); return; }
      render();
    });
  }

  function mount() {
    if (document.getElementById(HOST_ID)) return;           // the single-panel guarantee
    removeEventListener('resize', onResize);
    S = App.state; S.tab = Store.get().settings.tab || 'compare'; S.table = !!Store.get().settings.table; host = document.createElement('div'); host.id = HOST_ID; document.documentElement.appendChild(host);
    host.style.setProperty('display', 'block', 'important');
    host.style.setProperty('position', 'fixed', 'important');
    host.style.setProperty('z-index', '2147483646', 'important');
    root = host.attachShadow({ mode: 'open' });
    root.innerHTML = `<style>${CSS}</style><div class="wrap dark"><button type="button" id="pill" aria-label="بازکردن پنل تخفیف‌سنج" aria-expanded="false" title="تخفیف‌سنج — بکشید تا جابه‌جا شود (Alt+Shift+G)">${icon('tag')}<span>تخفیف‌سنج</span></button>
      <section id="panel"><header><div class="brand">تخفیف‌سنج</div><button type="button" class="x x3" id="wide" title="عریض‌کردن پنل" aria-label="عریض‌کردن پنل">${icon('expand')}</button><button type="button" class="x x2" id="min" title="جمع‌کردن پنل" aria-label="جمع‌کردن پنل">${icon('minus')}</button><button type="button" class="x" id="close" title="بستن پنل" aria-label="بستن پنل">${icon('close')}</button></header>
      <div class="hero"><div class="hero-main"><div class="name" id="name"></div><div class="price" id="price"></div></div><div class="meta" id="meta"></div></div>
      <div class="workspace"><nav class="tabs" id="tabs" role="group" aria-label="بخش‌های اصلی"></nav><div class="body" id="body" role="tabpanel"></div></div>
      </section></div>`;
    bind(); App.on(queueAppRender); render();
    if (panelOpen) { $('#panel').classList.add('open'); $('#pill').style.display = 'none'; $('#pill').setAttribute('aria-expanded', 'true'); }
    requestAnimationFrame(applyPos);
    addEventListener('resize', onResize);
  }

  function onResize() { if (host && root) { applyPos(); positionTabIndicator(); } }
  const toggle = () => {
    if (!host) return false;
    if (host.style.display === 'none') { host.style.display = ''; setOpen(true); return true; }
    setOpen(!$('#panel').classList.contains('open')); return true;
  };
  const unmount = () => { const h = document.getElementById(HOST_ID); if (h) h.remove(); removeEventListener('resize', onResize); host = root = null; panelOpen = false; };
  return { mount, unmount, render, setOpen, toggle, HOST_ID };
})();
