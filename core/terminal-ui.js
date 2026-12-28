(()=>{'use strict';
const $=id=>document.getElementById(id);
const layers=()=>window.FooladbanLayers;
function init(){
 const api=layers(),nav=$('fbLayerNav'),dashboard=api?.node('dashboard'),products=api?.node('products');
 if(!api||!nav||!dashboard||!products||document.body.classList.contains('fb-terminal'))return false;
 document.body.classList.add('fb-terminal');
 const dashboardNavLabel=nav.querySelector('[data-layer-target="dashboard"] span:last-child');if(dashboardNavLabel)dashboardNavLabel.textContent='میز معامله‌گری';
 const moduleHub=document.createElement('button');moduleHub.type='button';moduleHub.className='fb-module-hub-link';moduleHub.setAttribute('aria-label','دسترسی به ماژول‌های هوشمند');moduleHub.innerHTML='<span class="fb-nav-icon" aria-hidden="true">▦</span><span>ماژول‌های هوشمند</span>';moduleHub.addEventListener('click',()=>{window.location.href='./react/#/modules'});nav.append(moduleHub);
 const style=document.createElement('style');
 style.id='fb-terminal-design-v1';
 style.textContent=`
 :root{--terminal-accent:var(--gold);--terminal-shadow:0 14px 36px #00000018}
 body.fb-terminal{background:radial-gradient(ellipse at 75% -15%,color-mix(in srgb,var(--gold) 13%,transparent),transparent 42%),var(--bg)}
 body.fb-terminal #fbLayerNav{position:fixed;z-index:30;inset:0 0 0 auto;width:112px;height:100dvh;max-height:100dvh;overflow-y:auto;overflow-x:hidden;display:flex;flex-direction:column;justify-content:flex-start;align-items:stretch;gap:7px;padding:22px 10px;border:0;border-left:1px solid var(--line);border-radius:0;background:color-mix(in srgb,var(--panel) 96%,transparent);backdrop-filter:blur(18px);box-shadow:-8px 0 30px #0000000c;white-space:normal}
 body.fb-terminal #fbLayerNav:before{content:'FB';display:grid;place-items:center;width:48px;height:48px;margin:0 auto 18px;border:1px solid color-mix(in srgb,var(--gold) 55%,var(--line));border-radius:16px;background:linear-gradient(145deg,var(--panel2),var(--panel));color:var(--gold);font-size:1.05rem;font-weight:900;letter-spacing:.08em}
 body.fb-terminal #fbLayerNav button{width:100%;min-width:0;min-height:74px;flex:0 0 auto;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:7px;padding:8px 4px;border:1px solid transparent;border-radius:14px;background:transparent;color:var(--muted);font-size:.68rem;font-weight:700;line-height:1.35;white-space:normal}
 body.fb-terminal #fbLayerNav button.active{border-color:color-mix(in srgb,var(--gold) 28%,var(--line));background:linear-gradient(145deg,color-mix(in srgb,var(--gold) 13%,var(--panel2)),var(--panel));color:var(--gold);box-shadow:inset -3px 0 var(--gold)}
 body.fb-terminal #fbLayerNav .fb-nav-icon{width:38px;height:38px;min-height:38px;flex:0 0 38px;display:grid;place-items:center;border:1px solid var(--line);border-radius:12px;background:var(--panel2);box-shadow:none;font-size:1.15rem;color:var(--icon-color,var(--gold))}
 body.fb-terminal #fbLayerNav button.active .fb-nav-icon{border-color:color-mix(in srgb,var(--gold) 55%,var(--line));background:color-mix(in srgb,var(--gold) 13%,var(--panel2))}
 body.fb-terminal #fooladbanTop{position:sticky;top:0;margin-right:112px;border-bottom:1px solid var(--line);background:color-mix(in srgb,var(--bg) 88%,transparent);backdrop-filter:blur(18px)}
 body.fb-terminal #fooladbanTop .fb-top-main{max-width:none;min-height:62px;padding:7px clamp(18px,3vw,40px);grid-template-columns:1fr auto auto;gap:14px}
 body.fb-terminal #fooladbanTop .fb-top-brand{grid-column:1;justify-self:start}
 body.fb-terminal #fooladbanTop .fb-top-theme{grid-column:2;width:40px;height:40px}
 body.fb-terminal #fooladbanTop .fb-top-lang{grid-column:3;width:40px;height:40px}
 body.fb-terminal #fooladbanTop .fb-top-time{max-width:none;padding:0 clamp(18px,3vw,40px) 8px;text-align:right}
 body.fb-terminal #fooladbanTop .fb-clock-line{justify-content:flex-start;gap:12px}
 body.fb-terminal #fooladbanTop .fb-clock-line strong{font-size:1.35rem}
 body.fb-terminal #fooladbanTop .fb-date-line{font-size:.68rem}
 body.fb-terminal main.wrap{width:calc(100% - 112px);max-width:1480px;margin:0 112px 0 0;padding:24px clamp(16px,3vw,42px) 70px}
 body.fb-terminal .fb-layer-intro{margin:0 0 18px;padding:16px 18px;border-radius:16px;background:linear-gradient(110deg,var(--panel2),var(--panel));box-shadow:var(--terminal-shadow)}
 body.fb-terminal .fb-layer-intro h1{font-size:1.18rem}
 body.fb-terminal .fb-layer-intro p{font-size:.76rem}
 body.fb-terminal .fb-layer>.panel,body.fb-terminal .fb-layer>.market-config-panel{margin-bottom:16px}
 body.fb-terminal .panel,body.fb-terminal .fb-settings-card,body.fb-terminal .stat,body.fb-terminal .product{border-radius:16px;box-shadow:var(--terminal-shadow)}
 body.fb-terminal .panel{padding:18px}
 body.fb-terminal .panel-head{margin-bottom:15px}
 body.fb-terminal .panel h2{font-size:.98rem}
 body.fb-terminal .btn{min-height:40px;border-radius:11px}
 body.fb-terminal #fbTerminalHero{display:flex;align-items:center;justify-content:space-between;gap:18px;flex-wrap:wrap;margin:0 0 16px;padding:20px 22px;border:1px solid var(--line);border-radius:19px;background:linear-gradient(112deg,color-mix(in srgb,var(--gold) 12%,var(--panel)),var(--panel) 60%,var(--panel2));box-shadow:var(--terminal-shadow)}
 body.fb-terminal .fb-terminal-eyebrow{margin:0 0 7px;color:var(--gold);font-size:.66rem;font-weight:800;letter-spacing:.11em}
 body.fb-terminal .fb-terminal-title{margin:0;font-size:clamp(1.25rem,2.4vw,1.8rem);font-weight:850;line-height:1.5}
 body.fb-terminal .fb-terminal-subtitle{margin:5px 0 0;color:var(--muted);font-size:.78rem;line-height:1.8}
 body.fb-terminal .fb-terminal-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
 body.fb-terminal .fb-terminal-actions .btn{min-width:110px}
 body.fb-terminal #fbDashboardRefresh{width:auto;min-width:145px;margin:0;background:var(--gold);border:1px solid var(--gold);color:#142333;font-size:.82rem;box-shadow:none}
 body.fb-terminal #fbDashboardRefresh.is-loading{color:#142333}
 body.fb-terminal #fbTerminalMetrics{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin:0 0 16px}
 body.fb-terminal .fb-terminal-metric{min-width:0;padding:14px 16px;border:1px solid var(--line);border-radius:15px;background:linear-gradient(145deg,var(--panel),var(--panel2))}
 body.fb-terminal .fb-terminal-metric small{display:block;color:var(--muted);font-size:.7rem}
 body.fb-terminal .fb-terminal-metric strong{display:block;margin-top:5px;font-size:1.35rem;font-variant-numeric:tabular-nums}
 body.fb-terminal .fb-terminal-metric em{display:block;margin-top:3px;color:var(--muted);font-size:.65rem;font-style:normal}
 body.fb-terminal #fbOpportunityRadar{margin-bottom:16px;padding:18px;border-radius:18px;box-shadow:var(--terminal-shadow)}
 body.fb-terminal #fbOpportunityRadar h2{font-size:1.05rem}
 body.fb-terminal #fbOpportunityRadar .fb-radar-list{grid-template-columns:repeat(2,minmax(0,1fr))}
 body.fb-terminal #fbOpportunityRadar .fb-radar-card{padding:14px;border-radius:14px}
 body.fb-terminal #fbOpportunityRadar .fb-radar-counts{gap:10px}
 body.fb-terminal #fbOpportunityRadar .fb-radar-metric{padding:12px;border-radius:12px}
 body.fb-terminal #mcDashboardPicks{margin-top:16px}
 body.fb-terminal #layer-products #addPanel{margin-top:16px}
 body.fb-terminal .fb-layer.active{animation:fb-terminal-in .2s ease-out}
 @keyframes fb-terminal-in{from{opacity:.55;transform:translateY(5px)}to{opacity:1;transform:none}}
 html[data-theme="light"] body.fb-terminal #fbLayerNav{background:#f8fafdf5}
 html[data-theme="light"] body.fb-terminal #fooladbanTop{background:#f6f9fcf2}
 @media(max-width:820px){
  body.fb-terminal #fbLayerNav{inset:auto 0 0 0;width:auto;height:auto;max-height:none;min-height:72px;flex-direction:row;align-items:stretch;justify-content:space-around;gap:2px;padding:6px 6px calc(6px + env(safe-area-inset-bottom));border:0;border-top:1px solid var(--line);box-shadow:0 -8px 26px #00000012}
  body.fb-terminal #fbLayerNav:before{display:none}
  body.fb-terminal #fbLayerNav button{min-width:0;min-height:54px;flex:1 1 0;gap:3px;padding:5px 2px;border-radius:10px;font-size:.6rem}
  body.fb-terminal #fbLayerNav button.active{box-shadow:inset 0 -2px var(--gold)}
  body.fb-terminal #fbLayerNav .fb-nav-icon{width:31px;height:31px;min-height:31px;flex-basis:31px;border-radius:10px;font-size:1rem}
  body.fb-terminal #fooladbanTop{margin-right:0}
  body.fb-terminal #fooladbanTop .fb-top-main{min-height:56px;padding:6px 13px;gap:7px}
  body.fb-terminal #fooladbanTop .fb-top-theme,body.fb-terminal #fooladbanTop .fb-top-lang{width:36px;height:36px}
  body.fb-terminal #fooladbanTop .fb-top-time{padding:0 16px 7px}
  body.fb-terminal #fooladbanTop .fb-clock-line strong{font-size:1.25rem}
  body.fb-terminal main.wrap{width:100%;margin:0;padding:16px 13px calc(100px + env(safe-area-inset-bottom))}
  body.fb-terminal #fbTerminalHero{padding:16px}
  body.fb-terminal #fbTerminalMetrics{gap:7px}
  body.fb-terminal .fb-terminal-metric{padding:10px}
  body.fb-terminal .fb-terminal-metric strong{font-size:1.12rem}
  body.fb-terminal #fbOpportunityRadar{padding:13px}
 }
 @media(max-width:560px){
  body.fb-terminal #fbOpportunityRadar .fb-radar-list{grid-template-columns:1fr}
  body.fb-terminal #fbTerminalMetrics{grid-template-columns:repeat(3,minmax(0,1fr))}
  body.fb-terminal .fb-terminal-metric small{font-size:.62rem}
  body.fb-terminal .fb-terminal-metric em{font-size:.58rem}
  body.fb-terminal .fb-terminal-title{font-size:1.22rem}
  body.fb-terminal .fb-terminal-actions{width:100%}
  body.fb-terminal .fb-terminal-actions .btn{flex:1}
 }
 @media(prefers-reduced-motion:reduce){body.fb-terminal .fb-layer.active{animation:none}}
 `;
 document.head.append(style);
 const lightGuard=document.createElement('style');lightGuard.id='fb-final-light-surface-guard';lightGuard.textContent="/* Final light surface guard, appended after every runtime widget stylesheet. */\n:root,html,body{color-scheme:light!important;--bg:#f3f6f8!important;--panel:#fff!important;--panel2:#f5f8fa!important;--line:#d8e1e8!important;--text:#263746!important;--muted:#6b7e8d!important;--gold:#1769aa!important;--brand:#1769aa!important;--blue:#2589d8!important}\nbody.fb-terminal,body.fb-terminal main.wrap{background:#f3f6f8!important;color:#263746!important}\nbody.fb-terminal #fbLayerNav,body.fb-terminal #fooladbanTop{background:rgba(255,255,255,.98)!important;color:#263746!important}\nbody.fb-terminal #fbLayerNav .fb-nav-icon,body.fb-terminal #fbLayerNav button.active .fb-nav-icon{background:#eaf4fc!important;color:#1769aa!important;border-color:#d8e1e8!important;box-shadow:none!important}\nbody.fb-terminal #fbLayerNav button.active{background:#eaf4fc!important;color:#1769aa!important}\nbody.fb-terminal .fb-layer-intro,body.fb-terminal #fbTerminalHero,body.fb-terminal .fb-terminal-metric,body.fb-terminal .panel,body.fb-terminal .stat,body.fb-terminal .product,body.fb-terminal .fb-settings-card,body.fb-terminal .fb-assistant,body.fb-terminal .fb-assistant-result,body.fb-terminal .fb-guide-item,body.fb-terminal .health-row,body.fb-terminal .metric,body.fb-terminal .product-monitor-item,body.fb-terminal .fbk-card,body.fb-terminal .fbk-pop,body.fb-terminal .fbk-drawer{background:#fff!important;color:#263746!important;border-color:#d8e1e8!important;box-shadow:0 5px 18px rgba(31,57,75,.065)!important}\nbody.fb-terminal .fb-layer-intro{background:linear-gradient(110deg,#fff,#f2f6f8)!important}\nbody.fb-terminal #fbOpportunityRadar{background:#fff!important;color:#263746!important;border-color:#d8e1e8!important}\nbody.fb-terminal #fbOpportunityRadar .fb-radar-card,body.fb-terminal .fb-radar-card,body.fb-terminal #fbAgentNetworkPanel,body.fb-terminal #fbAgentNetworkPanel [class*=\"card\"],body.fb-terminal #fbAgentNetworkPanel [class*=\"agent\"],body.fb-terminal #fbAgentNetworkPanel [class*=\"trace\"],body.fb-terminal #fbAgentNetworkPanel [class*=\"result\"],body.fb-terminal #fbAgentNetworkPanel [class*=\"metric\"]{background:#f5f8fa!important;color:#263746!important;border-color:#d8e1e8!important;box-shadow:0 2px 8px rgba(31,57,75,.045)!important}\nbody.fb-terminal .fb-radar-card h3,body.fb-terminal .fb-radar-reason,body.fb-terminal #fbAgentNetworkPanel h2,body.fb-terminal #fbAgentNetworkPanel h3{color:#263746!important}\nbody.fb-terminal .fb-radar-meta,body.fb-terminal .fb-radar-card small,body.fb-terminal #fbAgentNetworkPanel small{color:#6b7e8d!important}\nbody.fb-terminal .fbk-tag,body.fb-terminal .fbk-meter,body.fb-terminal .fbk-pt th,body.fb-terminal .fbk-pt tbody tr:hover,body.fb-terminal .fbk-pt tr[aria-selected=true],body.fb-terminal #fbSider button.item:hover,body.fb-terminal #fbSider button.item[aria-current=page],body.fb-terminal .fbk-tip,body.fb-terminal .fbk-pop,body.fb-terminal .fbk-drawer{background:#edf3f6!important;color:#536c7d!important;border-color:#d8e1e8!important}\nbody.fb-terminal input,body.fb-terminal select,body.fb-terminal textarea,body.fb-terminal .fb-assistant-field input,body.fb-terminal .fb-assistant-field select{background:#fbfcfd!important;color:#263746!important;border-color:#d4dfe6!important}\nbody.fb-terminal .fb-guide-item p,body.fb-terminal .fb-settings-card small,body.fb-terminal .muted,body.fb-terminal .fb-assistant-help{color:#6b7e8d!important}\nbody.fb-terminal .market-config-panel,body.fb-terminal #mcDashboardPicks,body.fb-terminal #mcProductCatalog,body.fb-terminal #mcSourceRegistry,body.fb-terminal #mcAddSourcePanel{background:#fff!important;color:#263746!important;border-color:#d8e1e8!important;box-shadow:0 5px 18px rgba(31,57,75,.065)!important}\nbody.fb-terminal .mc-dashboard-card,body.fb-terminal .mc-dashboard-watch,body.fb-terminal .mc-dashboard-record,body.fb-terminal .mc-group,body.fb-terminal .mc-source,body.fb-terminal .mc-item,body.fb-terminal .mc-tools,body.fb-terminal .mc-form,body.fb-terminal .mc-dashboard-empty,body.fb-terminal .mc-dashboard-no-price{background:#f5f8fa!important;color:#263746!important;border-color:#d8e1e8!important;box-shadow:none!important}\nbody.fb-terminal .mc-dashboard-card-head,body.fb-terminal .mc-dashboard-record,body.fb-terminal .mc-dashboard-watch{border-color:#d8e1e8!important}\nbody.fb-terminal .mc-dashboard-card-head b,body.fb-terminal .mc-dashboard-price-line strong,body.fb-terminal .mc-dashboard-watch-title,body.fb-terminal .mc-dashboard-record-meta,body.fb-terminal .mc-dashboard-record-foot{color:#263746!important}\nbody.fb-terminal .mc-dashboard-record-meta small,body.fb-terminal .mc-dashboard-record-foot small,body.fb-terminal .mc-dashboard-no-price,body.fb-terminal .mc-dashboard-empty,body.fb-terminal .mc-muted{color:#6b7e8d!important}\nbody.fb-terminal .mc-dashboard-watch-toggle,body.fb-terminal .mc-dashboard-watch-action,body.fb-terminal .mc-dashboard-icon-action,body.fb-terminal .mc-dashboard-action,body.fb-terminal .mc-dashboard-check,body.fb-terminal .mc-tools button{background:#eaf4fc!important;color:#1769aa!important;border-color:#cfe1ef!important;box-shadow:none!important}\nbody.fb-terminal .mc-dashboard-icon-action.danger,body.fb-terminal .mc-dashboard-watch-action.danger{color:#b54747!important}\nbody.fb-terminal .mc-dashboard-card.is-watch-open{border-color:#1769aa!important;background:#fff!important}\nbody.fb-terminal .mc-pill{background:#eaf4fc!important;color:#1769aa!important;border-color:#cfe1ef!important}\nbody.fb-terminal .mc-form input,body.fb-terminal .mc-form select{background:#fbfcfd!important;color:#263746!important;border-color:#d4dfe6!important}\nbody.fb-terminal .toast{background:#263f50!important;color:#fff!important}";lightGuard.textContent += `
/* Comprehensive light-surface normalization and soft-blue primary actions. */
:root,html,body{color-scheme:light!important;--bg:#f4f7fa!important;--panel:#fff!important;--panel2:#f5f8fa!important;--line:#dce4eb!important;--text:#252f3a!important;--muted:#687987!important;--gold:#1769aa!important;--brand:#1769aa!important;--blue:#8bbde0!important}
html[data-theme="light"]{--bg:#f4f7fa!important;--panel:#fff!important;--panel2:#f5f8fa!important;--line:#dce4eb!important;--text:#252f3a!important;--muted:#687987!important}
body.fb-terminal,body.fb-terminal main.wrap{background:#f4f7fa!important;color:#252f3a!important}
body.fb-terminal .panel,body.fb-terminal .stat,body.fb-terminal .product,body.fb-terminal .fb-settings-card,body.fb-terminal .fb-settings-body,body.fb-terminal .fb-guide-item,body.fb-terminal .fb-about,body.fb-terminal .health-row,body.fb-terminal .metric,body.fb-terminal .alert,body.fb-terminal .fb-terminal-metric,body.fb-terminal .fb-layer-intro,body.fb-terminal #fbTerminalHero,body.fb-terminal #fbOpportunityRadar,body.fb-terminal #mcDashboardPicks,body.fb-terminal #mcProductCatalog,body.fb-terminal #mcSourceRegistry,body.fb-terminal #mcAddSourcePanel,body.fb-terminal .market-config-panel,body.fb-terminal [class*="card"],body.fb-terminal [class*="panel"],body.fb-terminal [class*="drawer"],body.fb-terminal [class*="popover"]{background:#fff!important;color:#252f3a!important;border-color:#dce4eb!important;box-shadow:0 5px 18px rgba(31,57,75,.065)!important}
body.fb-terminal .fb-radar-card,body.fb-terminal .fb-terminal-metric,body.fb-terminal .metric,body.fb-terminal .health-row,body.fb-terminal .alert,body.fb-terminal .fb-guide-item,body.fb-terminal .fb-settings-body,body.fb-terminal .mc-dashboard-card,body.fb-terminal .mc-dashboard-watch,body.fb-terminal .mc-dashboard-record,body.fb-terminal .mc-group,body.fb-terminal .mc-source,body.fb-terminal .mc-item,body.fb-terminal .mc-tools,body.fb-terminal .mc-form,body.fb-terminal .mc-dashboard-empty,body.fb-terminal .mc-dashboard-no-price{background:#f5f8fa!important;color:#334454!important;border-color:#dce4eb!important}
body.fb-terminal #fbLayerNav,body.fb-terminal #fooladbanTop,body.fb-terminal .fb-topbar{background:rgba(255,255,255,.98)!important;color:#252f3a!important}
body.fb-terminal #fbLayerNav button.active,body.fb-terminal #fbLayerNav .fb-nav-icon,body.fb-terminal .fb-layer-nav button.active,body.fb-terminal .fb-nav-icon{background:#eaf4fc!important;color:#1769aa!important;border-color:#cfe1ef!important;box-shadow:none!important}
body.fb-terminal .fb-settings-card>summary,body.fb-terminal .fb-settings-card[open]>summary{background:#fff!important;color:#252f3a!important}
body.fb-terminal input,body.fb-terminal select,body.fb-terminal textarea,body.fb-terminal .mc-form input,body.fb-terminal .mc-form select{background:#fbfcfd!important;color:#252f3a!important;border-color:#d4dfe6!important}
body.fb-terminal .btn.primary,body.fb-terminal button.primary,body.fb-terminal #fbDashboardRefresh,body.fb-terminal .fb-dashboard-refresh{background:#dceeff!important;border:1px solid #b9d9f0!important;color:#145a8a!important;box-shadow:none!important}
body.fb-terminal .btn.primary:hover,body.fb-terminal button.primary:hover,body.fb-terminal #fbDashboardRefresh:hover,body.fb-terminal .fb-dashboard-refresh:hover{background:#cfe6fa!important;border-color:#a9cfea!important;color:#104c76!important}
body.fb-terminal .fb-dashboard-refresh.is-loading,body.fb-terminal #fbDashboardRefresh.is-loading{background:#cfe6fa!important;color:#145a8a!important;animation:none!important}
body.fb-terminal .btn:not(.primary):not(.danger){background:#f5f9fc!important;color:#315b78!important;border-color:#d7e5ef!important}
body.fb-terminal .toast{background:#fff!important;color:#252f3a!important;border-color:#dce4eb!important;box-shadow:0 8px 24px rgba(31,57,75,.12)!important}
body.fb-terminal .fb-layer-intro h1,body.fb-terminal .panel h2,body.fb-terminal .fb-settings-card summary,body.fb-terminal .fb-guide-item b{color:#252f3a!important}
body.fb-terminal .fb-layer-intro p,body.fb-terminal .muted,body.fb-terminal .fb-guide-item p,body.fb-terminal .fb-setting-copy small,body.fb-terminal .hint,body.fb-terminal .fb-about p,body.fb-terminal .fb-about small{color:#687987!important}
body.fb-terminal table,body.fb-terminal th,body.fb-terminal td{background:#fff!important;color:#334454!important;border-color:#dce4eb!important}
body.fb-terminal tr:nth-child(even){background:#f7f9fb!important}
body.fb-terminal .fbk-tag,body.fb-terminal .tag{background:#edf4f9!important;color:#536c7d!important;border-color:#dce4eb!important}
`;
lightGuard.textContent += "\n/* Deep light theme for remaining runtime-generated market and selection cards. */\nbody.fb-terminal main.wrap [class*=\"option\"]:not(button),body.fb-terminal main.wrap [class*=\"choice\"]:not(button),body.fb-terminal main.wrap [class*=\"source\"]:not(button),body.fb-terminal main.wrap [class*=\"product\"]:not(button),body.fb-terminal main.wrap [class*=\"tile\"]:not(button),body.fb-terminal #fbToolkit,body.fb-terminal #fbIme,body.fb-terminal #fbSpread,body.fb-terminal .fb-tool-panel,body.fb-terminal .fb-recommendation,body.fb-terminal .tk-out,body.fb-terminal .im-card,body.fb-terminal #fbOpportunityRadar .fb-radar-card{background:#f5f8fa!important;background-image:none!important;color:#334454!important;border-color:#dce4eb!important;box-shadow:0 2px 9px rgba(31,57,75,.045)!important}\nbody.fb-terminal main.wrap [class*=\"option\"]:not(button) *,body.fb-terminal main.wrap [class*=\"choice\"]:not(button) *,body.fb-terminal main.wrap [class*=\"source\"]:not(button) *,body.fb-terminal main.wrap [class*=\"product\"]:not(button) *,body.fb-terminal main.wrap [class*=\"tile\"]:not(button){color:inherit}\nbody.fb-terminal main.wrap [class*=\"option\"] small,body.fb-terminal main.wrap [class*=\"choice\"] small,body.fb-terminal main.wrap [class*=\"source\"] small,body.fb-terminal main.wrap [class*=\"product\"] small,body.fb-terminal main.wrap [class*=\"tile\"] small{color:#687987!important}\nbody.fb-terminal #fbToolkit,body.fb-terminal #fbIme,body.fb-terminal #fbSpread,body.fb-terminal .fb-tool-panel{background:#fff!important;color:#252f3a!important}\nbody.fb-terminal #fbToolkit input,body.fb-terminal #fbToolkit select,body.fb-terminal #fbIme input,body.fb-terminal #fbSpread input,body.fb-terminal .fb-tool-panel input,body.fb-terminal .fb-tool-panel select,body.fb-terminal .fb-compare-controls select,body.fb-terminal .fb-assistant-form input,body.fb-terminal .fb-assistant-form select,body.fb-terminal .fb-assistant-form textarea{background:#fff!important;color:#252f3a!important;border-color:#d4dfe6!important}\nbody.fb-terminal .fb-module-hub-link{background:#eaf4fc!important;color:#1769aa!important;border:1px solid #cfe1ef!important}\n";
 document.head.append(lightGuard);
 // The product-registration workflow belongs in Products, not on the trader landing page.
 const add=$('addPanel');
 if(add&&!products.contains(add))products.append(add);
 const hero=document.createElement('section');hero.id='fbTerminalHero';hero.setAttribute('aria-label','میز معامله‌گری فولادبان');
 const copy=document.createElement('div'),eyebrow=document.createElement('p'),title=document.createElement('h1'),subtitle=document.createElement('p');
 eyebrow.className='fb-terminal-eyebrow';eyebrow.textContent='FOOLADBAN / STEEL MARKET INTELLIGENCE';
 title.className='fb-terminal-title';title.textContent='میز معامله‌گری فولاد';
 subtitle.className='fb-terminal-subtitle';subtitle.textContent='کشف فرصت‌های خرید و فروش بر پایه قیمت، کیفیت داده و شواهد بازار';
 copy.append(eyebrow,title,subtitle);
 const actions=document.createElement('div');actions.className='fb-terminal-actions';
 const refresh=$('fbDashboardRefresh');if(refresh)actions.append(refresh);
 const modulesButton=document.createElement('button');modulesButton.type='button';modulesButton.className='btn';modulesButton.textContent='ورود به ماژول‌های هوشمند';modulesButton.addEventListener('click',()=>{window.location.href='./react/#/modules'});actions.append(modulesButton);
 const productsButton=document.createElement('button');productsButton.type='button';productsButton.className='btn';productsButton.textContent='مدیریت محصولات';productsButton.addEventListener('click',()=>api.activate('products'));actions.append(productsButton);
 const analysisButton=document.createElement('button');analysisButton.type='button';analysisButton.className='btn';analysisButton.textContent='تحلیل بازار';analysisButton.addEventListener('click',()=>api.activate('analysis'));actions.append(analysisButton);
 hero.append(copy,actions);dashboard.prepend(hero);
 const metrics=document.createElement('section');metrics.id='fbTerminalMetrics';metrics.setAttribute('aria-label','خلاصه وضعیت داده‌ها');
 function metric(label,value,note){const box=document.createElement('div');box.className='fb-terminal-metric';const small=document.createElement('small'),strong=document.createElement('strong'),em=document.createElement('em');small.textContent=label;strong.textContent=String(value);em.textContent=note;box.append(small,strong,em);return box}
 function renderMetrics(){
  let list=[];try{list=window.FooladbanApp?.products?.()||[]}catch{}
  const now=Date.now(),withHistory=list.filter(p=>Array.isArray(p.history)&&p.history.some(h=>Number(h.irrPerKg)>0));
  const fresh=list.filter(p=>{const t=Number(p.lastSuccessAt||p.checkedAt||p.history?.at(-1)?.time||0);return t>0&&now-t<24*60*60*1000});
  metrics.replaceChildren(metric('محصولات پایش‌شده',list.length,'سبد فعال محصولات'),metric('دارای سابقه قیمت',withHistory.length,'دارای حداقل یک مشاهده ثبت‌شده'),metric('به‌روزرسانی ۲۴ ساعت اخیر',fresh.length,'بر اساس زمان دریافت ثبت‌شده'));
 }
 dashboard.insertBefore(metrics,hero.nextSibling);
 // Move the opportunity radar directly below the summary metrics after its own initializer runs.
 const radar=$('fbOpportunityRadar');if(radar)metrics.after(radar);
 const picks=$('mcDashboardPicks');if(picks)picks.classList.add('fb-terminal-picks');
 renderMetrics();
 window.addEventListener('fooladban:product-updated',renderMetrics);
 window.addEventListener('fooladban:refresh-complete',renderMetrics);
 window.addEventListener('storage',renderMetrics);
 const observer=new MutationObserver(()=>{const panel=$('fbOpportunityRadar');if(panel&&panel.previousElementSibling!==metrics)metrics.after(panel);});
 observer.observe(dashboard,{childList:true});
 document.documentElement.classList.remove('fb-booting');
 return true;
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();