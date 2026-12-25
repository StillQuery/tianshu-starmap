window.__ModuleLoader__.load({id:`starmap-dsh`,factory:e=>{var t={exports:{}},n=t.exports,r=Object.create,i=Object.defineProperty,a=Object.getOwnPropertyDescriptor,o=Object.getOwnPropertyNames,s=Object.getPrototypeOf,c=Object.prototype.hasOwnProperty,l=(e,t,n,r)=>{if(t&&typeof t==`object`||typeof t==`function`)for(var s=o(t),l=0,u=s.length,d;l<u;l++)d=s[l],!c.call(e,d)&&d!==n&&i(e,d,{get:(e=>t[e]).bind(null,d),enumerable:!(r=a(t,d))||r.enumerable});return e},u=(e,t,n)=>(n=e==null?{}:r(s(e)),l(t||!e||!e.__esModule?i(n,`default`,{value:e,enumerable:!0}):n,e));let d=e(`react`);d=u(d);let f=e(`react/jsx-runtime`);f=u(f);var p=class extends d.default.Component{state={error:null};static getDerivedStateFromError(e){return{error:e}}render(){return this.state.error?(0,f.jsx)(`div`,{className:`sm-root`,style:{alignItems:`center`,justifyContent:`center`,padding:32},children:(0,f.jsxs)(`div`,{className:`sm-box`,style:{maxWidth:520},children:[(0,f.jsx)(`h3`,{style:{margin:`0 0 8px`,color:`#f87171`},children:`星图界面渲染异常`}),(0,f.jsx)(`div`,{style:{fontFamily:`monospace`,fontSize:12,marginBottom:12,wordBreak:`break-all`},children:this.state.error.message}),(0,f.jsx)(`button`,{type:`button`,className:`sm-btn sm-btn-primary`,onClick:()=>this.setState({error:null}),children:`重新加载界面`})]})}):this.props.children}};let m={"x-tianshu-dsh-request":`1`};async function h(e,t){let n=await fetch(`/tianshu-dsh/api/${e}`,{...t,headers:{...m,...t?.body?{"content-type":`application/json`}:{},...t?.headers}}),r=await n.text(),i;if(r.trim())try{i=JSON.parse(r)}catch{throw Error(`接口返回非 JSON (${n.status})`)}if(!n.ok)throw Error(i?.error||`后端服务未响应 (HTTP ${n.status})`);if(!i)throw Error(`后端返回空响应 (HTTP ${n.status})`);return i}async function g(e,t,n,r){let i=await fetch(e,{method:`POST`,headers:{...m,"content-type":`application/json`},body:JSON.stringify(t),signal:r});if(!i.ok||!i.body)throw Error(`HTTP ${i.status}`);let a=i.body.getReader(),o=new TextDecoder,s=``,c=null,l=null;for(;;){let{value:e,done:t}=await a.read();if(t)break;s+=o.decode(e,{stream:!0});let r=s.split(`

`);s=r.pop()??``;for(let e of r){let t=`message`,r=[];for(let n of e.split(`
`))n.startsWith(`event:`)?t=n.slice(6).trim():n.startsWith(`data:`)&&r.push(n.slice(5).trim());let i=r.join(`
`);if(!i)continue;let a=JSON.parse(i);t===`progress`?n(a):t===`done`?c=a:t===`error`&&(l=a?.error||`任务执行失败`)}}if(l)throw Error(l);if(!c)throw Error(`数据流意外中断`);return c}let _={status:()=>h(`status`),fsPlaces:()=>h(`fs/places`),fsBrowse:e=>h(`fs/browse`,{method:`POST`,body:JSON.stringify({path:e})}),openWorkspace:e=>h(`workspace/open`,{method:`POST`,body:JSON.stringify({rootPath:e})}),openWorkspaceStream:(e,t,n)=>g(`/tianshu-dsh/api/workspace/open-stream`,{rootPath:e},t,n),openCachedArchive:e=>h(`workspace/open-cached`,{method:`POST`,body:JSON.stringify({archiveId:e})}),rebuildWorkspaceStream:(e,t,n)=>g(`/tianshu-dsh/api/workspace/rebuild-stream`,{workspaceId:e},t,n),getAiGalaxy:(e,t=``)=>h(`ai-galaxy/get`,{method:`POST`,body:JSON.stringify({workspaceId:e,branchId:t})}),planAiGalaxy:(e,t)=>h(`ai-galaxy/plan`,{method:`POST`,body:JSON.stringify({workspaceId:e,branchId:t})}),buildAiGalaxyStream:(e,t,n,r,i)=>g(`/tianshu-dsh/api/ai-galaxy/build-stream`,{workspaceId:e,branchId:t,...r?.provider&&r?.model?{provider:r.provider,model:r.model}:{}},n,i),revealBranch:(e,t,n=3e3,r)=>h(`branch/reveal`,{method:`POST`,body:JSON.stringify({workspaceId:e,branchId:t,tokenBudget:n,...r?.provider&&r?.model?{provider:r.provider,model:r.model}:{}})}),patchOverlay:e=>h(`overlay/patch`,{method:`POST`,body:JSON.stringify(e)}),pinBranch:(e,t)=>h(`overlay/pin-branch`,{method:`POST`,body:JSON.stringify({workspaceId:e,branchId:t})}),exportContext:(e,t,n)=>h(`context/export`,{method:`POST`,body:JSON.stringify({workspaceId:e,nodeIds:t,mode:n})})};function v(e){if(!e)return``;let t=new Date(e*1e3);return`${String(t.getMonth()+1).padStart(2,`0`)}-${String(t.getDate()).padStart(2,`0`)} ${String(t.getHours()).padStart(2,`0`)}:${String(t.getMinutes()).padStart(2,`0`)}`}function y({initialPath:e,activeArchiveId:t,places:n,onSelect:r,onOpenCached:i,onClose:a}){let[o,s]=(0,d.useState)(null),[c,l]=(0,d.useState)(e||``),[u,p]=(0,d.useState)(!1),[m,h]=(0,d.useState)(null),g=async e=>{p(!0),h(null);try{let t=await _.fsBrowse(e);s(t),l(t.path)}catch(e){h(e instanceof Error?e.message:String(e))}finally{p(!1)}};(0,d.useEffect)(()=>{g(e||n?.shortcuts?.[0]?.path||``)},[]);let y=o?.folders??[],b=c||o?.path||``;(0,d.useEffect)(()=>{let e=e=>{if(e.key===`Escape`){e.preventDefault(),a();return}if(e.key===`Enter`&&b&&!u){e.preventDefault(),r(b);return}if(e.key===`Backspace`&&o&&(o.parent||o.path!==``)){let t=e.target?.tagName;t!==`INPUT`&&t!==`TEXTAREA`&&(e.preventDefault(),g(o.parent||``));return}if((e.key===`ArrowDown`||e.key===`ArrowUp`)&&y.length>0){e.preventDefault();let t=y.findIndex(e=>e.path===c);l(y[e.key===`ArrowDown`?t<0?0:Math.min(y.length-1,t+1):t<=0?0:t-1].path)}};return window.addEventListener(`keydown`,e),()=>window.removeEventListener(`keydown`,e)},[a,r,b,u,o,y,c]);let x=o?.breadcrumbs??[],S=x.length>3,C=S?x.slice(-3):x;return(0,f.jsx)(`div`,{className:`sm-modal-mask`,onClick:a,children:(0,f.jsxs)(`div`,{className:`sm-picker`,onClick:e=>e.stopPropagation(),children:[(0,f.jsxs)(`header`,{className:`sm-picker-head`,children:[(0,f.jsxs)(`div`,{className:`sm-picker-title`,children:[(0,f.jsx)(`span`,{className:`sm-brand-dot`}),(0,f.jsx)(`span`,{children:`选择文件夹`})]}),(0,f.jsx)(`button`,{type:`button`,className:`sm-btn sm-btn-xs`,onClick:a,children:`✕`})]}),(0,f.jsxs)(`div`,{className:`sm-picker-body`,children:[(0,f.jsxs)(`aside`,{className:`sm-picker-side`,children:[(0,f.jsxs)(`div`,{className:`sm-picker-group`,children:[(0,f.jsx)(`div`,{className:`sm-picker-group-label`,children:`缓存存档`}),n?.recent&&n.recent.length>0?n.recent.slice(0,3).map(e=>(0,f.jsxs)(`button`,{type:`button`,className:`sm-picker-side-item ${t===e.archiveId?`is-active`:``}`,title:e.path,onClick:()=>i(e.archiveId),children:[(0,f.jsxs)(`span`,{children:[`✦ `,e.name]}),(0,f.jsx)(`small`,{children:v(e.lastOpenedAt)})]},e.archiveId||`${e.path}-${e.lastOpenedAt}`)):(0,f.jsx)(`div`,{style:{padding:`4px 8px`,fontSize:11.5,color:`var(--sm-text-dim)`},children:`暂无`})]}),n?.shortcuts&&n.shortcuts.length>0&&(0,f.jsxs)(`div`,{className:`sm-picker-group`,children:[(0,f.jsx)(`div`,{className:`sm-picker-group-label`,children:`常用位置`}),n.shortcuts.map(e=>(0,f.jsx)(`button`,{type:`button`,className:`sm-picker-side-item ${o?.path===e.path?`is-active`:``}`,onClick:()=>void g(e.path),children:(0,f.jsxs)(`span`,{children:[`▸ `,e.name]})},e.path))]}),(0,f.jsxs)(`div`,{className:`sm-picker-group`,children:[(0,f.jsx)(`div`,{className:`sm-picker-group-label`,children:`本机磁盘`}),(0,f.jsx)(`button`,{type:`button`,className:`sm-picker-side-item ${o?.path===``?`is-active`:``}`,onClick:()=>void g(``),children:(0,f.jsx)(`span`,{children:`◈ 全部盘符`})}),(n?.drives??[]).map(e=>(0,f.jsx)(`button`,{type:`button`,className:`sm-picker-side-item ${o?.path===e.path?`is-active`:``}`,onClick:()=>void g(e.path),children:(0,f.jsxs)(`span`,{children:[`◇ `,e.name]})},e.path))]})]}),(0,f.jsxs)(`div`,{className:`sm-picker-main`,children:[(0,f.jsxs)(`div`,{className:`sm-picker-nav`,children:[(0,f.jsx)(`button`,{type:`button`,className:`sm-btn`,disabled:!o||!o.parent&&o.path===``,onClick:()=>void g(o?.parent||``),title:`返回上一级 (Backspace)`,children:`↑ 上一级`}),(0,f.jsxs)(`div`,{className:`sm-scope-crumbs`,style:{flex:1},children:[(0,f.jsx)(`button`,{type:`button`,className:`sm-scope-crumb-btn`,onClick:()=>void g(``),children:`此电脑`}),S&&(0,f.jsxs)(f.Fragment,{children:[(0,f.jsx)(`span`,{className:`sm-crumb-sep`,children:`›`}),(0,f.jsx)(`button`,{type:`button`,className:`sm-scope-crumb-btn`,onClick:()=>void g(x[x.length-4].path),title:x.map(e=>e.name).join(` / `),children:`…`})]}),C.map((e,t,n)=>(0,f.jsxs)(d.default.Fragment,{children:[(0,f.jsx)(`span`,{className:`sm-crumb-sep`,children:`›`}),(0,f.jsx)(`button`,{type:`button`,className:`sm-scope-crumb-btn ${t===n.length-1?`is-current`:``}`,onClick:()=>void g(e.path),children:e.name})]},e.path))]})]}),m&&(0,f.jsx)(`div`,{className:`sm-picker-error`,children:m}),(0,f.jsx)(`div`,{className:`sm-picker-list`,children:u?(0,f.jsx)(`div`,{className:`sm-picker-empty`,children:`读取目录中…`}):y.length===0?(0,f.jsx)(`div`,{className:`sm-picker-empty`,children:`无子文件夹`}):y.map(e=>(0,f.jsx)(`div`,{className:`sm-picker-row ${c===e.path?`is-selected`:``}`,onClick:()=>l(e.path),onDoubleClick:()=>void g(e.path),children:(0,f.jsxs)(`span`,{className:`sm-picker-row-name`,children:[`▸ `,e.name]})},e.path))})]})]}),(0,f.jsxs)(`footer`,{className:`sm-picker-foot`,children:[(0,f.jsx)(`div`,{className:`sm-picker-current`,title:b,children:b||`未选择`}),(0,f.jsxs)(`div`,{style:{display:`flex`,alignItems:`center`,gap:8},children:[(0,f.jsx)(`span`,{className:`sm-picker-hint`,children:`双击进入 · Enter 打开`}),(0,f.jsx)(`button`,{type:`button`,className:`sm-btn sm-btn-primary`,disabled:!b,onClick:()=>r(b),children:`打开`})]})]})]})})}let b=``,x=null,S={gold:[255,212,118],cyan:[92,225,255],blue:[132,186,255],white:[242,248,255],violet:[194,158,255],dust:[116,136,168]},C={gold:[217,119,6],cyan:[2,132,199],blue:[59,89,245],white:[51,65,85],violet:[124,58,237],dust:[100,116,139]},w={gold:`#d97706`,cyan:`#0284c7`,blue:`#3b59f5`,white:`#334155`,violet:`#7c3aed`,dust:`#64748b`},T=[{hex:`#5ce1ff`,spectral:`cyan`},{hex:`#7ab4ff`,spectral:`blue`},{hex:`#c29dff`,spectral:`violet`},{hex:`#ffd278`,spectral:`gold`},{hex:`#5eead4`,spectral:`cyan`},{hex:`#93c5fd`,spectral:`blue`},{hex:`#d8b4fe`,spectral:`violet`},{hex:`#fde68a`,spectral:`gold`}],E={evolution:`#ffd166`,reference:`#5ce8ff`,input_for:`#c4a1ff`,companion:`#8bb8ff`,similar:`#78a6ff`},D={evolution:`#d97706`,reference:`#3b59f5`,input_for:`#7c3aed`,companion:`#0284c7`,similar:`#64748b`},O={evolution:`版本演进`,reference:`引用依赖`,input_for:`业务流转`,companion:`配套文件`,similar:`内容相关`};function k(e){let t=2166136261;for(let n=0;n<e.length;n++)t^=e.charCodeAt(n),t=Math.imul(t,16777619);return t^=t>>>16,t=Math.imul(t,2246822507),t^=t>>>13,t=Math.imul(t,3266489909),t^=t>>>16,(t>>>0)/4294967296}function A(e,t){let n=Math.max(1e-4,k(e)),r=k(t);return Math.sqrt(-2*Math.log(n))*Math.cos(2*Math.PI*r)}function j(e){if(e.starRole===`core`)return`gold`;if(e.starRole===`waste`)return`dust`;let t=(e.extension||``).toLowerCase();return[`.md`,`.markdown`,`.docx`,`.pdf`,`.txt`,`.pptx`].includes(t)?`cyan`:[`.go`,`.ts`,`.tsx`,`.js`,`.jsx`,`.py`,`.rs`,`.java`,`.c`,`.cpp`,`.sh`].includes(t)?`blue`:[`.json`,`.yaml`,`.yml`,`.toml`,`.xml`,`.sql`].includes(t)?`violet`:`white`}function M(){let e={pinpoints:{},glows:{},nebulas:{}},t={pinpoints:{},glows:{},nebulas:{}};return Object.keys(S).forEach(n=>{let[r,i,a]=S[n],o=document.createElement(`canvas`);o.width=32,o.height=32;let s=o.getContext(`2d`),c=s.createRadialGradient(16,16,0,16,16,16);c.addColorStop(0,`rgba(255,255,255,1)`),c.addColorStop(.18,`rgba(255,255,255,0.92)`),c.addColorStop(.38,`rgba(${r},${i},${a},0.55)`),c.addColorStop(.72,`rgba(${r},${i},${a},0.08)`),c.addColorStop(1,`rgba(${r},${i},${a},0)`),s.fillStyle=c,s.fillRect(0,0,32,32),e.pinpoints[n]=o;let l=document.createElement(`canvas`);l.width=64,l.height=64;let u=l.getContext(`2d`),d=u.createRadialGradient(32,32,0,32,32,32);d.addColorStop(0,`rgba(255,255,255,0.95)`),d.addColorStop(.16,`rgba(${r},${i},${a},0.65)`),d.addColorStop(.48,`rgba(${r},${i},${a},0.16)`),d.addColorStop(1,`rgba(${r},${i},${a},0)`),u.fillStyle=d,u.fillRect(0,0,64,64),e.glows[n]=l;let f=document.createElement(`canvas`);f.width=256,f.height=256;let p=f.getContext(`2d`),m=p.createRadialGradient(128,128,0,128,128,128);m.addColorStop(0,`rgba(255,255,255,0.28)`),m.addColorStop(.22,`rgba(${r},${i},${a},0.28)`),m.addColorStop(.52,`rgba(${r},${i},${a},0.12)`),m.addColorStop(.8,`rgba(${r},${i},${a},0.03)`),m.addColorStop(1,`rgba(${r},${i},${a},0)`),p.fillStyle=m,p.fillRect(0,0,256,256),e.nebulas[n]=f;let[h,g,_]=C[n],v=document.createElement(`canvas`);v.width=32,v.height=32;let y=v.getContext(`2d`),b=y.createRadialGradient(16,16,0,16,16,16);b.addColorStop(0,`rgba(${Math.max(0,h-40)},${Math.max(0,g-40)},${Math.max(0,_-30)},0.98)`),b.addColorStop(.26,`rgba(${h},${g},${_},0.88)`),b.addColorStop(.52,`rgba(${h},${g},${_},0.24)`),b.addColorStop(1,`rgba(${h},${g},${_},0)`),y.fillStyle=b,y.fillRect(0,0,32,32),t.pinpoints[n]=v;let x=document.createElement(`canvas`);x.width=64,x.height=64;let w=x.getContext(`2d`),T=w.createRadialGradient(32,32,0,32,32,32);T.addColorStop(0,`rgba(${h},${g},${_},0.48)`),T.addColorStop(.32,`rgba(${h},${g},${_},0.20)`),T.addColorStop(.68,`rgba(${h},${g},${_},0.05)`),T.addColorStop(1,`rgba(${h},${g},${_},0)`),w.fillStyle=T,w.fillRect(0,0,64,64),t.glows[n]=x;let E=document.createElement(`canvas`);E.width=256,E.height=256;let D=E.getContext(`2d`),O=D.createRadialGradient(128,128,0,128,128,128);O.addColorStop(0,`rgba(${h},${g},${_},0.22)`),O.addColorStop(.32,`rgba(${h},${g},${_},0.13)`),O.addColorStop(.65,`rgba(${h},${g},${_},0.045)`),O.addColorStop(1,`rgba(${h},${g},${_},0)`),D.fillStyle=O,D.fillRect(0,0,256,256),t.nebulas[n]=E}),{dark:e,light:t}}let ee=Array.from({length:260},(e,t)=>{let n=k(`bg:t:${t}`);return{u:k(`bg:u:${t}`),v:k(`bg:v:${t}`),r:n>.93?1.3:n>.68?.8:.45,a:n>.93?.55:n>.68?.28:.14,tint:t%6==0?`165,222,255`:t%9==0?`255,226,178`:`225,238,255`}});function N(e,t,n,r){let i=e.nodes??[],a=new Map,o=new Map;for(let e of i){if(a.set(e.id,e),e.hidden)continue;let t=e.virtualParent&&a.has(e.virtualParent)?e.virtualParent:e.parentId,n=o.get(t)??[];n.push(e),o.set(t,n)}o.clear();for(let e of i){if(e.hidden)continue;let t=e.virtualParent&&a.has(e.virtualParent)?e.virtualParent:e.parentId,n=o.get(t)??[];n.push(e),o.set(t,n)}let s=a.has(t)?t:`root`,c=o.get(s)??[],l=c.filter(e=>e.kind===`directory`||e.kind===`virtual_group`),u=c.filter(e=>e.kind===`file`),d=n?u.filter(e=>e.starRole===`core`):u,f=new Map;for(let e of d)f.set(e.id,e.id);let p=[];for(let e of l){let t=0,r=0,i=0,a=(o.get(e.id)??[]).filter(e=>e.kind===`directory`||e.kind===`virtual_group`).length,s=[],c=[e.id];for(;c.length>0;){let a=c.pop(),l=o.get(a)??[];for(let a of l)if(a.kind===`file`){if(n&&a.starRole!==`core`)continue;t++,a.starRole===`core`&&r++,a.starRole===`waste`&&i++,f.set(a.id,e.id),a.starRole!==`waste`&&s.push(a)}else c.push(a.id)}n&&t===0||(s.sort((e,t)=>t.gravityScore-e.gravityScore),p.push({node:e,fileCount:t,subDirCount:a,coreCount:r,wasteCount:i,topFiles:s.slice(0,2).map(e=>e.displayTitle||e.name)}))}p.sort((e,t)=>t.fileCount-e.fileCount||e.node.name.localeCompare(t.node.name));let m=p.map((e,t)=>{let n=T[t%T.length],r=Math.min(132,Math.max(36,28+Math.log10(e.fileCount+1.5)*27)),i=0,a=0;if(p.length===1&&d.length===0)i=0,a=0;else if(t===0&&p.length>=3)i=0,a=-8;else{let n=p.length>=3?p.length-1:p.length,r=p.length>=3?t-1:t,o=r/Math.max(1,n)*Math.PI*2-Math.PI*.62+(k(e.node.id+`:a`)-.5)*.22,s=p.length>=3?210+r%2*62+Math.floor(r/8)*125:150;i=Math.cos(o)*s*1.15,a=Math.sin(o)*s*.86}let o=Math.min(68,Math.max(10,Math.round(10+Math.log10(e.fileCount+1)*16))),s=(k(e.node.id+`:tilt`)-.5)*Math.PI,c=Math.cos(s),l=Math.sin(s),u=[];for(let t=0;t<o;t++){let i=A(`${e.node.id}:mx:${t}`,`${e.node.id}:mx2:${t}`)*r*.42,a=A(`${e.node.id}:my:${t}`,`${e.node.id}:my2:${t}`)*r*.29,o=r*.88,s=Math.hypot(i,a);s>o&&(i=i/s*o,a=a/s*o);let d=i*c-a*l,f=i*l+a*c,p=k(`${e.node.id}:mt:${t}`);u.push({ox:d,oy:f,r:p>.86?2.4:p>.45?1.5:.95,a:p>.86?.62:p>.45?.36:.2,phase:k(`${e.node.id}:mp:${t}`)*Math.PI*2,tint:p>.9&&e.coreCount>0?`gold`:t%5==0?`white`:n.spectral})}return{id:e.node.id,node:e.node,title:e.node.displayTitle||e.node.name,x:i,y:a,radius:r,color:n.hex,spectral:n.spectral,fileCount:e.fileCount,subDirCount:e.subDirCount,coreCount:e.coreCount,wasteCount:e.wasteCount,revealed:e.node.revealed,topFiles:e.topFiles,motes:u,tilt:s}});for(let e=0;e<48;e++)for(let e=0;e<m.length;e++)for(let t=e+1;t<m.length;t++){let n=m[e],r=m[t],i=r.x-n.x,a=r.y-n.y,o=Math.hypot(i,a)||.01,s=n.radius+r.radius+78;if(o<s){let t=(s-o)*.5,c=i/o,l=a/o;e===0&&m.length>=3?(r.x+=c*t*1.6,r.y+=l*t*1.6):(n.x-=c*t,n.y-=l*t,r.x+=c*t,r.y+=l*t)}}let h=0;for(let e of m)h=Math.max(h,Math.hypot(e.x,e.y)+e.radius);let g=[...d].sort((e,t)=>{let n=e.starRole===`core`?2:e.starRole===`waste`?0:1,r=t.starRole===`core`?2:t.starRole===`waste`?0:1;return n===r?t.gravityScore-e.gravityScore:r-n}),_=[],v=m.length>0;if(g.forEach((e,t)=>{let n=e.starRole===`core`,r=e.starRole===`waste`,i=n||!r&&(t<5||e.gravityScore>=.62),a=0,o=0;if(v){let n=Math.max(155,h+48),i=Math.max(12,Math.floor(2*Math.PI*n/56)),s=Math.floor(t/i),c=t%i/Math.min(i,g.length-s*i)*Math.PI*2-Math.PI*.5+s*.35,l=n+s*56+(r?34:0)+(k(e.id+`:r`)-.5)*14;a=Math.cos(c)*l*1.12,o=Math.sin(c)*l*.88}else if(n){let e=t,n=e*2.3999632-Math.PI/2,r=e===0&&g.length>1?0:58+e*22;a=Math.cos(n)*r,o=Math.sin(n)*r*.88}else{let e=t*2.3999632+.4,n=g.length>160?22:g.length>50?32:46,i=(r?150:75)+Math.sqrt(t+1)*n;a=Math.cos(e)*i*1.12,o=Math.sin(e)*i*.86}let s=j(e),c=n?6.2:i?4.2:r?2.4:3.2,l=n?1:i?.92:r?.45:.84,u=(n?100:r?-20:0)+(i?30:0)+e.gravityScore*45+(e.pinState===`pinned`?25:0);_.push({id:e.id,node:e,x:a,y:o,size:c,spectral:s,alpha:l,phase:k(e.id+`:ph`)*Math.PI*2,isCore:n,isBright:i,isWaste:r,priority:u})}),_.length>1&&_.length<=450){let e=_.length>150?22:34;for(let t=0;t<16;t++){for(let t=0;t<_.length;t++)for(let n=t+1;n<_.length;n++){let r=_[t],i=_[n],a=i.x-r.x,o=i.y-r.y,s=Math.hypot(a,o)||.01;if(s<e){let t=(e-s)*.45,n=a/s,c=o/s;r.x-=n*t,r.y-=c*t,i.x+=n*t,i.y+=c*t}}for(let e of _)for(let t of m){let n=e.x-t.x,r=e.y-t.y,i=Math.hypot(n,r)||.01,a=t.radius+28;i<a&&(e.x=t.x+n/i*a,e.y=t.y+r/i*a)}}}let y=new Map;for(let e of m)y.set(e.id,e);let b=new Map;for(let e of _)b.set(e.id,e);let x=240;for(let e of m)x=Math.max(x,Math.hypot(e.x,e.y)+e.radius+45);for(let e of _)x=Math.max(x,Math.hypot(e.x,e.y)+55);let S=Math.max(300,x+40),C=e=>{let t=y.get(e);if(t)return{x:t.x,y:t.y};let n=b.get(e);return n?{x:n.x,y:n.y}:null},w=new Map;for(let t of e.edges??[]){if(!r.has(t.kind))continue;let e=f.get(t.sourceId),n=f.get(t.targetId);if(!e||!n||e===n)continue;let i=y.has(e)||y.has(n),a=e<n?`${e}|${n}`:`${n}|${e}`,o=w.get(a);if(!o)w.set(a,{fromId:e,toId:n,kind:t.kind,count:1,label:t.label||O[t.kind]||`关联`,bestConf:t.confidence,isAggregate:i});else{o.count++;let e=e=>e===`evolution`?3:e===`reference`?2:1;(e(t.kind)>e(o.kind)||t.confidence>o.bestConf)&&(o.kind=t.kind,o.bestConf=Math.max(o.bestConf,t.confidence))}}let E=[];for(let[e,t]of w.entries()){let n=C(t.fromId),r=C(t.toId);if(!n||!r)continue;let i=r.x-n.x,a=r.y-n.y,o=Math.hypot(i,a)||1,s=Math.min(82,o*.2)*(k(e)>.5?1:-1),c=(n.x+r.x)*.5-a/o*s,l=(n.y+r.y)*.5+i/o*s;E.push({key:e,fromId:t.fromId,toId:t.toId,x1:n.x,y1:n.y,x2:r.x,y2:r.y,cx:c,cy:l,kind:t.kind,count:t.count,label:t.isAggregate?`${O[t.kind]} · ${t.count} 处`:t.label,isAggregate:t.isAggregate,strength:t.count*2+t.bestConf*3+(t.kind===`evolution`?4:0)})}return E.sort((e,t)=>t.strength-e.strength),{isFocusMode:!1,focusCenterId:null,tableRadius:S,galaxies:m,galaxyById:y,stars:_,starById:b,lanes:E}}function P(e,t,n,r){let i=new Map;for(let t of e.nodes??[])i.set(t.id,t);let a=i.get(t);if(!a)return N(e,`root`,!1,r);let o=(e.edges??[]).filter(e=>r.has(e.kind)),s=new Map,c=new Map,l=new Map;s.set(t,0);let u=[];for(let e of o)e.sourceId===t&&i.has(e.targetId)&&!s.has(e.targetId)?(s.set(e.targetId,1),u.push(e.targetId),l.set(e.targetId,e.kind)):e.targetId===t&&i.has(e.sourceId)&&!s.has(e.sourceId)&&(s.set(e.sourceId,1),u.push(e.sourceId),l.set(e.sourceId,e.kind));let d={evolution:0,reference:1,input_for:2,companion:3,similar:4};u.sort((e,t)=>{let n=d[l.get(e)??`reference`]??5,r=d[l.get(t)??`reference`]??5;return n===r?(i.get(t)?.gravityScore??0)-(i.get(e)?.gravityScore??0):n-r});let f=[],p=(e,t,n,r)=>{let i=r===0,a=e.starRole===`core`,o=e.starRole===`waste`;return{id:e.id,node:e,x:t,y:n,size:i?7.4:a?5.8:r===1?4.4:3.4,spectral:i?`gold`:j(e),alpha:i?1:r===1?.96:.82,phase:k(e.id+`:ph`)*Math.PI*2,isCore:i||a,isBright:r<=1,isWaste:o,isFocusCenter:i,hop:r,priority:i?200:r===1?100+e.gravityScore*40:40+e.gravityScore*20}};f.push(p(a,0,0,0));let m=Math.min(280,Math.max(155,115+u.length*11));if(u.forEach((e,t)=>{let n=i.get(e),r=t/Math.max(1,u.length)*Math.PI*2-Math.PI/2,a=m+(u.length>14?t%2==0?-24:26:0),o=Math.cos(r)*a*1.14,s=Math.sin(r)*a*.9;c.set(e,r),f.push(p(n,o,s,1))}),n===2&&u.length>0){let e=[];for(let t of o)if(s.get(t.sourceId)===1&&i.has(t.targetId)&&!s.has(t.targetId)?(s.set(t.targetId,2),e.push({id:t.targetId,viaId:t.sourceId})):s.get(t.targetId)===1&&i.has(t.sourceId)&&!s.has(t.sourceId)&&(s.set(t.sourceId,2),e.push({id:t.sourceId,viaId:t.targetId})),e.length>=48)break;let t=new Map;for(let n of e){let e=t.get(n.viaId)??[];e.push(n.id),t.set(n.viaId,e)}let n=m+152;for(let[e,r]of t.entries()){let t=c.get(e)??0,a=Math.min(.24,1/Math.max(2,r.length));r.forEach((e,o)=>{let s=i.get(e),c=t+(o-(r.length-1)/2)*a,l=n+o%2*28;f.push(p(s,Math.cos(c)*l*1.14,Math.sin(c)*l*.9,2))})}}if(f.length>2)for(let e=0;e<20;e++)for(let e=1;e<f.length;e++)for(let t=e+1;t<f.length;t++){let n=f[e],r=f[t],i=r.x-n.x,a=r.y-n.y,o=Math.hypot(i,a)||.01;if(o<46){let e=(46-o)*.45,t=i/o,s=a/o;n.x-=t*e,n.y-=s*e,r.x+=t*e,r.y+=s*e}}let h=new Map;for(let e of f)h.set(e.id,e);let g=[],_=new Set;for(let e of o){let n=h.get(e.sourceId),r=h.get(e.targetId);if(!n||!r||n.id===r.id)continue;let i=`${n.id}->${r.id}:${e.kind}`;if(_.has(i))continue;_.add(i);let a=r.x-n.x,o=r.y-n.y,s=Math.hypot(a,o)||1,c=_.has(`${r.id}->${n.id}:${e.kind}`)?-1:k(i)>.5?1:-1,l=Math.min(54,s*.14)*c,u=(n.x+r.x)*.5-o/s*l,d=(n.y+r.y)*.5+a/s*l,f=n.id===t||r.id===t;g.push({key:i,fromId:n.id,toId:r.id,x1:n.x,y1:n.y,x2:r.x,y2:r.y,cx:u,cy:d,kind:e.kind,count:1,label:e.label||O[e.kind]||`关联`,isAggregate:!1,strength:(f?20:5)+e.confidence*5})}g.sort((e,t)=>t.strength-e.strength);let v=230;for(let e of f)v=Math.max(v,Math.hypot(e.x,e.y)+64);return{isFocusMode:!0,focusCenterId:t,tableRadius:Math.max(280,v+36),galaxies:[],galaxyById:new Map,stars:f,starById:h,lanes:g}}let te=d.default.forwardRef(function({snapshot:e,currentDirId:t,focusGraphNodeId:n,focusGraphDepth:r,canvasTheme:i=`dark`,selectedIds:a,activeNodeId:o,coreOnly:s,edgeFilter:c,selectMode:l,showLabels:u,zenMode:p,onEnterDir:m,onFocusGraphNode:h,onSelectNode:g,onBoxSelect:_,onSectorsComputed:v,onZoomChange:y},S){let C=(0,d.useRef)(null),T=(0,d.useRef)(null),O=(0,d.useRef)({tx:0,ty:0,scale:.9}),k=(0,d.useRef)(null),A=(0,d.useRef)(0),[j,te]=(0,d.useState)(null),F=(0,d.useRef)(null),I=(0,d.useMemo)(()=>n?P(e,n,r,c):N(e,t,s,c),[e,t,n,r,s,c]),L=(0,d.useRef)(I);L.current=I;let ne=(0,d.useRef)({selectedIds:a,activeNodeId:o,hoveredEntity:j,showLabels:u,zenMode:p,canvasTheme:i});ne.current={selectedIds:a,activeNodeId:o,hoveredEntity:j,showLabels:u,zenMode:p,canvasTheme:i};let re=(0,d.useRef)(-1),R=(0,d.useRef)(y);R.current=y,(0,d.useEffect)(()=>{v&&v(I.galaxies.map(e=>({key:e.id,id:e.id,title:e.title,summary:e.node.summary,kind:e.node.kind===`virtual_group`?`virtual_group`:`directory`,count:e.fileCount,coreCount:e.coreCount,revealed:e.revealed,aiIgnored:!!e.node.aiIgnored,color:e.color,branchId:e.id,topFiles:e.topFiles})))},[I.galaxies,v]);let z=()=>{let e=C.current,t=L.current;if(!e)return{tx:450,ty:320,scale:.85};let n=e.getBoundingClientRect(),r=Math.max(300,n.width),i=Math.max(240,n.height),a=t.tableRadius*2.04;return{scale:Math.min(1.25,Math.max(.28,Math.min((r-84)/a,(i-92)/a))),tx:r*.5,ty:i*.52}};(0,d.useEffect)(()=>{let i=`${e.workspaceId}|${e.stats.totalDirs}|${e.nodes.length}|${t}|${n??``}|${r}|${s}`;if(b===i&&x){O.current={...x},k.current=null,A.current=0,te(null);return}let a=z();O.current={tx:a.tx,ty:a.ty,scale:a.scale*.82},k.current=a,A.current=.55,b=i,x={...a},te(null)},[e.workspaceId,e.stats.totalDirs,e.nodes.length,t,n,r,s]),(0,d.useEffect)(()=>()=>{x={...O.current}},[]);let B=(e,t,n)=>{let r=C.current;if(!r)return;let i=r.getBoundingClientRect();k.current={scale:n,tx:i.width*.5-e*n,ty:i.height*.52-t*n}};(0,d.useImperativeHandle)(S,()=>({resetView(){k.current=z()},zoomBy(e){let t=C.current;if(!t)return;let n=t.getBoundingClientRect(),r=k.current??O.current,i=Math.min(4,Math.max(.22,r.scale*e)),a=n.width*.5,o=n.height*.5,s=(a-r.tx)/r.scale,c=(o-r.ty)/r.scale;k.current={scale:i,tx:a-s*i,ty:o-c*i}},focusNode(e){let t=L.current.starById.get(e);if(t){B(t.x,t.y,Math.max(O.current.scale,1.45));return}let n=L.current.galaxyById.get(e);n&&B(n.x,n.y,Math.max(O.current.scale,1.15))},focusSector(e){let t=L.current.galaxyById.get(e);t&&m(t.id)}}));let V=(e,t)=>{let n=O.current;return{x:(e-n.tx)/n.scale,y:(t-n.ty)/n.scale}},H=(e,t)=>{let{x:n,y:r}=V(e,t),i=O.current,a=L.current,o=null,s=1/0,c=16/i.scale;for(let e of a.stars){let t=Math.hypot(n-e.x,r-e.y);t<=(e.isCore?c*1.45:c)&&t<s&&(s=t,o=e)}if(o)return{kind:`star`,id:o.id};let l=null,u=1/0;for(let e of a.galaxies){let t=Math.hypot(n-e.x,r-e.y),a=Math.max(e.radius*1.08,34/i.scale),o=Math.abs(n-e.x)<=Math.max(e.radius*.9,64/i.scale)&&r>=e.y&&r<=e.y+e.radius+36/i.scale;if(t<=a||o){let n=t/a;n<u&&(u=n,l=e)}}return l?{kind:`galaxy`,id:l.id}:null};(0,d.useEffect)(()=>{T.current||=M();let e=0,t=n=>{e=window.requestAnimationFrame(t);let r=n*.001,i=C.current,a=T.current,o=L.current;if(!i||!a)return;let s=i.getContext(`2d`);if(!s)return;let c=k.current;if(c){let e=O.current,t=.14;e.tx+=(c.tx-e.tx)*t,e.ty+=(c.ty-e.ty)*t,e.scale+=(c.scale-e.scale)*t,Math.abs(e.tx-c.tx)<.4&&Math.abs(e.ty-c.ty)<.4&&Math.abs(e.scale-c.scale)<.0025&&(O.current={...c},k.current=null)}A.current>.005?A.current*=.88:A.current=0;let l=O.current,{selectedIds:u,activeNodeId:d,hoveredEntity:f,showLabels:p,zenMode:m,canvasTheme:h}=ne.current,g=h===`light`,_=g?a.light:a.dark,v=g?D:E,y=typeof window<`u`&&window.getComputedStyle(i).fontFamily||`system-ui, -apple-system, "Segoe UI", sans-serif`,b=Math.min(window.devicePixelRatio||1,2),x=i.getBoundingClientRect(),S=Math.max(1,Math.floor(x.width)),j=Math.max(1,Math.floor(x.height));(i.width!==Math.floor(S*b)||i.height!==Math.floor(j*b))&&(i.width=Math.floor(S*b),i.height=Math.floor(j*b)),s.setTransform(b,0,0,b,0,0);let M=Math.round(l.scale*100);M!==re.current&&(re.current=M,R.current?.(M));let N=s.createRadialGradient(S*.5,j*.5,0,S*.5,j*.5,Math.max(S,j)*.85);g?(N.addColorStop(0,`#fcfdff`),N.addColorStop(.58,`#f3f6fb`),N.addColorStop(1,`#e9eef7`)):(N.addColorStop(0,`#101728`),N.addColorStop(.55,`#0a0d16`),N.addColorStop(1,`#08090e`)),s.fillStyle=N,s.fillRect(0,0,S,j);for(let e=0;e<ee.length;e++){let t=ee[e],n=((t.u*S+l.tx*.03)%S+S)%S,i=((t.v*j+l.ty*.03)%j+j)%j,a=.8+.2*Math.sin(r*1.2+e*2.3);s.fillStyle=g?`rgba(71, 85, 130, ${(t.a*.42*a).toFixed(2)})`:`rgba(${t.tint}, ${(t.a*a).toFixed(2)})`,s.beginPath(),s.arc(n,i,t.r,0,Math.PI*2),s.fill()}s.save(),s.translate(l.tx,l.ty),s.scale(l.scale,l.scale);let P=o.tableRadius;s.save(),s.beginPath(),s.arc(0,0,P,0,Math.PI*2),s.clip(),s.strokeStyle=g?`rgba(59, 89, 245, 0.048)`:`rgba(124, 180, 255, 0.036)`,s.lineWidth=1/l.scale,s.beginPath();for(let e=-Math.ceil(P/64)*64;e<=P;e+=64)s.moveTo(e,-P),s.lineTo(e,P);for(let e=-Math.ceil(P/64)*64;e<=P;e+=64)s.moveTo(-P,e),s.lineTo(P,e);s.stroke();let te=r*.22%(Math.PI*2);s.save(),s.rotate(te);let I=s.createRadialGradient(0,0,0,0,0,P);g?(I.addColorStop(0,`rgba(77, 107, 254, 0.075)`),I.addColorStop(.65,`rgba(77, 107, 254, 0.032)`),I.addColorStop(1,`rgba(77, 107, 254, 0)`)):(I.addColorStop(0,`rgba(116, 178, 255, 0.065)`),I.addColorStop(.65,`rgba(116, 178, 255, 0.03)`),I.addColorStop(1,`rgba(116, 178, 255, 0)`)),s.fillStyle=I,s.beginPath(),s.moveTo(0,0),s.arc(0,0,P,-.45,0),s.closePath(),s.fill(),s.strokeStyle=g?`rgba(77, 107, 254, 0.22)`:`rgba(148, 206, 255, 0.18)`,s.lineWidth=1.2/l.scale,s.beginPath(),s.moveTo(0,0),s.lineTo(P,0),s.stroke(),s.restore();let z=r*.11%1;s.strokeStyle=g?`rgba(77, 107, 254, ${((1-z)*.13).toFixed(3)})`:`rgba(148, 206, 255, ${((1-z)*.1).toFixed(3)})`,s.lineWidth=1.4/l.scale,s.beginPath(),s.arc(0,0,P*z,0,Math.PI*2),s.stroke(),s.restore(),[.22,.46,.72,.94,1].forEach((e,t)=>{s.strokeStyle=g?t===4?`rgba(59, 89, 245, 0.24)`:`rgba(59, 89, 245, 0.11)`:t===4?`rgba(130, 188, 255, 0.24)`:`rgba(124, 180, 255, 0.1)`,s.lineWidth=(t===4?1.3:1)/l.scale,s.beginPath(),s.arc(0,0,P*e,0,Math.PI*2),s.stroke()}),s.strokeStyle=g?`rgba(59, 89, 245, 0.08)`:`rgba(124, 180, 255, 0.075)`,s.lineWidth=1/l.scale,s.beginPath();for(let e=0;e<12;e++){let t=e*Math.PI/6;s.moveTo(Math.cos(t)*P*.16,Math.sin(t)*P*.16),s.lineTo(Math.cos(t)*P,Math.sin(t)*P)}s.stroke(),s.strokeStyle=g?`rgba(59, 89, 245, 0.22)`:`rgba(148, 206, 255, 0.22)`,s.lineWidth=1/l.scale,s.beginPath();for(let e=0;e<360;e+=5){let t=e*Math.PI/180,n=P*(e%30==0?.955:.98);s.moveTo(Math.cos(t)*n,Math.sin(t)*n),s.lineTo(Math.cos(t)*P,Math.sin(t)*P)}s.stroke();let B=f?.id||(o.isFocusMode?null:d)||null,V=o.isFocusMode?o.lanes.length:16,H=B?o.lanes.filter(e=>e.fromId===B||e.toId===B).slice(0,o.isFocusMode?80:32):o.lanes.slice(0,V),U=B?[...o.lanes.slice(0,V).map(e=>({lane:e,hot:e.fromId===B||e.toId===B})),...H.filter(e=>!o.lanes.slice(0,V).includes(e)).map(e=>({lane:e,hot:!0}))]:o.lanes.slice(0,V).map(e=>({lane:e,hot:o.isFocusMode&&(e.fromId===o.focusCenterId||e.toId===o.focusCenterId)}));for(let e=0;e<U.length;e++){let{lane:t,hot:n}=U[e],i=v[t.kind]??(g?`#3b59f5`:`#5ce8ff`),a=B?n?.9:o.isFocusMode?.16:.1:o.isFocusMode?n?.78:.42:t.isAggregate?g?.42:.34:g?.38:.3;if(s.save(),s.strokeStyle=i,s.globalAlpha=a,s.lineWidth=(n?2:t.isAggregate?1.35:1.15)/l.scale,t.kind===`similar`&&s.setLineDash([5/l.scale,5/l.scale]),s.beginPath(),s.moveTo(t.x1,t.y1),s.quadraticCurveTo(t.cx,t.cy,t.x2,t.y2),s.stroke(),o.isFocusMode&&(!B||n)){let e=.86,n=1-e,r=n*n*t.x1+2*n*e*t.cx+e*e*t.x2,o=n*n*t.y1+2*n*e*t.cy+e*e*t.y2,c=2*n*(t.cx-t.x1)+2*e*(t.x2-t.cx),u=2*n*(t.cy-t.y1)+2*e*(t.y2-t.cy),d=Math.atan2(u,c),f=8.5/l.scale;s.setLineDash([]),s.fillStyle=i,s.globalAlpha=Math.min(1,a+.12),s.beginPath(),s.moveTo(r,o),s.lineTo(r-f*Math.cos(d-.42),o-f*Math.sin(d-.42)),s.lineTo(r-f*Math.cos(d+.42),o-f*Math.sin(d+.42)),s.closePath(),s.fill()}if(!B||n){let a=(r*(n?.38:.16)+e*.37%1)%1,o=1-a,c=o*o*t.x1+2*o*a*t.cx+a*a*t.x2,u=o*o*t.y1+2*o*a*t.cy+a*a*t.y2;s.globalAlpha=n?.98:.82,s.fillStyle=g?i:`#ffffff`,s.shadowColor=i,s.shadowBlur=g?6:10,s.beginPath(),s.arc(c,u,(n?2.8:2.1)/l.scale,0,Math.PI*2),s.fill()}s.restore()}o.isFocusMode&&(s.save(),s.strokeStyle=g?`rgba(217, 119, 6, 0.55)`:`rgba(255, 209, 102, 0.55)`,s.lineWidth=1.4/l.scale,s.setLineDash([6/l.scale,5/l.scale]),s.beginPath(),s.arc(0,0,26/l.scale,0,Math.PI*2),s.stroke(),s.setLineDash([]),s.rotate(-r*.45),s.strokeStyle=g?`rgba(59, 89, 245, 0.65)`:`rgba(92, 232, 255, 0.72)`,s.lineWidth=1.6/l.scale,s.beginPath(),s.arc(0,0,34/l.scale,0,Math.PI*.42),s.stroke(),s.beginPath(),s.arc(0,0,34/l.scale,Math.PI,Math.PI*1.42),s.stroke(),s.restore());let W=g?`source-over`:`lighter`;for(let e of o.galaxies){let t=f?.kind===`galaxy`&&f.id===e.id,n=1+.025*Math.sin(r*.9+e.tilt*3),i=e.radius*n,a=g?w[e.spectral]:e.color;s.save(),s.translate(e.x,e.y),s.save(),s.globalCompositeOperation=W,s.rotate(e.tilt+r*.012);let o=_.nebulas[e.spectral];s.globalAlpha=t?g?1:.92:g?.88:.72,s.drawImage(o,-i*1.38,-i*1.02,i*2.76,i*2.04),s.globalAlpha=t?.62:g?.55:.38,s.drawImage(o,-i*.95,-i*1.12,i*2.25,i*1.85),s.globalAlpha=t?.82:g?.65:.52;let c=e.coreCount>0?_.glows.gold:_.glows[e.spectral],u=Math.max(18,i*.42);s.drawImage(c,-u,-u,u*2,u*2),s.restore(),s.save(),s.globalCompositeOperation=W;for(let n=0;n<e.motes.length;n++){let i=e.motes[n],a=.75+.25*Math.sin(r*1.4+i.phase),o=_.pinpoints[i.tint],c=i.r*(g?3:3.4);s.globalAlpha=i.a*a*(t?1.2:g?.78:.92),s.drawImage(o,i.ox-c*.5,i.oy-c*.5,c,c)}if(e.coreCount>0){let t=Math.min(3,e.coreCount);for(let e=0;e<t;e++){let n=e/t*Math.PI*2+.6,a=t===1?0:i*.16,o=Math.cos(n)*a,c=Math.sin(n)*a;s.globalAlpha=.85*(.8+.2*Math.sin(r*2.2+e)),s.drawImage(_.glows.gold,o-18/2,c-18/2,18,18)}}if(s.restore(),s.strokeStyle=a,s.globalAlpha=t?.85:g?.28:.2,s.lineWidth=(t?1.6:1)/l.scale,s.setLineDash([7/l.scale,6/l.scale]),s.beginPath(),s.arc(0,0,i*.98,0,Math.PI*2),s.stroke(),s.setLineDash([]),t){s.save(),s.rotate(r*.9),s.strokeStyle=g?`#3b59f5`:`#ffffff`,s.globalAlpha=.85,s.lineWidth=1.8/l.scale,s.beginPath(),s.arc(0,0,i*1.07,0,Math.PI*.42),s.stroke(),s.beginPath(),s.arc(0,0,i*1.07,Math.PI,Math.PI*1.42),s.stroke(),s.restore(),s.strokeStyle=a,s.globalAlpha=.95,s.lineWidth=1.8/l.scale;for(let e=0;e<4;e++){let t=e*Math.PI/2;s.beginPath(),s.moveTo(Math.cos(t)*i*.92,Math.sin(t)*i*.92),s.lineTo(Math.cos(t)*i*1.13,Math.sin(t)*i*1.13),s.stroke()}}s.restore()}s.save(),s.globalCompositeOperation=W;for(let e of o.stars){let t=u.has(e.id),n=d===e.id,i=f?.kind===`star`&&f.id===e.id,a=.86+.14*Math.sin(r*2.1+e.phase),o=i||n||t?1.35:1;if(e.isCore||e.isBright||i||n){let t=_.glows[e.spectral],n=e.size*(e.isCore?8.5:5.4)*o;s.globalAlpha=(e.isCore?.85:.52)*a,s.drawImage(t,e.x-n/2,e.y-n/2,n,n)}let c=_.pinpoints[e.spectral],p=e.size*4.2*o;if(s.globalAlpha=Math.min(1,e.alpha*a*o),s.drawImage(c,e.x-p/2,e.y-p/2,p,p),e.isCore){let t=e.size*3.8*a*o;s.save(),s.translate(e.x,e.y),s.strokeStyle=g?`rgba(217, 119, 6, 0.92)`:`rgba(255, 240, 195, 0.92)`,s.lineWidth=1.25/l.scale,s.beginPath(),s.moveTo(-t,0),s.lineTo(t,0),s.moveTo(0,-t),s.lineTo(0,t),s.stroke(),s.restore()}}s.restore();let ie=(e,t,n,r,i)=>{let a=n/l.scale,o=a*.48;s.save(),s.translate(e,t),s.rotate(i),s.strokeStyle=r,s.lineWidth=1.5/l.scale;for(let e=0;e<4;e++)s.rotate(Math.PI/2),s.beginPath(),s.moveTo(a,-a+o),s.lineTo(a,-a),s.lineTo(a-o,-a),s.stroke();s.restore()};for(let e of u){let t=o.starById.get(e);t&&ie(t.x,t.y,t.isCore?15:11,g?`#3b59f5`:`#7cc4ff`,0)}if(d){let e=o.starById.get(d);e&&ie(e.x,e.y,e.isCore?18:14,g?`#d97706`:`#e5bf6a`,r*.55)}if(f?.kind===`star`){let e=o.starById.get(f.id);e&&ie(e.x,e.y,15,g?`#3b59f5`:`#7cc4ff`,-r*.8)}if(s.restore(),!m){let e=(e,t)=>({sx:Math.round(e*l.scale+l.tx),sy:Math.round(t*l.scale+l.ty)}),t=[],n=(e,n,r,i)=>{if(r<8||e>S-8||i<8||n>j-8)return!1;for(let a of t)if(!(r<a.x1-5||e>a.x2+5||i<a.y1-4||n>a.y2+4))return!1;return t.push({x1:e,y1:n,x2:r,y2:i}),!0};if(p){for(let t of o.galaxies){let r=e(t.x,t.y+t.radius*.96),i=f?.kind===`galaxy`&&f.id===t.id,a=g?w[t.spectral]:t.color,o=t.node.kind===`virtual_group`?`✦ ${t.title}`:t.title,c=t.node.aiIgnored?`⊘ ${o}`:o,l=c.length>22?`${c.slice(0,21)}…`:c,u=`${t.fileCount}`;s.font=`500 12px ${y}`;let d=Math.ceil(s.measureText(l).width);s.font=`500 11px ui-monospace, Consolas, monospace`;let p=d+Math.ceil(s.measureText(u).width)+26,m=Math.round(r.sx-p/2),h=Math.round(r.sy+14);!i&&!n(m,h-11,m+p,h+11)||(s.save(),s.fillStyle=g?i?`rgba(255, 255, 255, 0.98)`:`rgba(255, 255, 255, 0.88)`:i?`rgba(22, 24, 32, 0.95)`:`rgba(18, 20, 27, 0.78)`,s.strokeStyle=i?a:g?`rgba(15, 23, 42, 0.14)`:`rgba(255, 255, 255, 0.14)`,s.lineWidth=i?1.3:1,s.fillRect(m,h-11,p,22),s.strokeRect(m+.5,h-10.5,p-1,21),s.fillStyle=a,s.fillRect(m,h-11,3,22),s.font=`500 12px ${y}`,s.fillStyle=g?`#18181b`:`#f3f4f6`,s.textAlign=`left`,s.textBaseline=`middle`,s.fillText(l,m+10,h),s.font=`500 11px ui-monospace, Consolas, monospace`,s.fillStyle=a,s.fillText(u,m+16+d,h),s.restore())}let r=o.isFocusMode?80:l.scale>1.35?60:l.scale>.9?28:16,i=[...o.stars].sort((e,t)=>t.priority-e.priority).slice(0,r);for(let r of i){let i=e(r.x,r.y),a=r.node.displayTitle||r.node.name,c=a.length>22?`${a.slice(0,21)}…`:a,l=r.isFocusCenter?`◎ ${c}`:r.node.aiIgnored?`⊘ ${c}`:r.isCore?`★ ${c}`:c;s.font=r.isFocusCenter||r.isCore?`600 12px ${y}`:`400 11.5px ${y}`;let u=Math.ceil(s.measureText(l).width),d=Math.round(i.sx+(r.isFocusCenter?14:10)),f=Math.round(i.sy),p=o.isFocusMode?24:18;if(!(!r.isFocusCenter&&!n(d-2,f-p/2,d+u+6,f+p/2))){if(r.isFocusCenter&&t.push({x1:d-2,y1:f-14,x2:d+u+10,y2:f+14}),s.save(),s.textAlign=`left`,s.textBaseline=`middle`,s.shadowColor=g?`rgba(248, 250, 252, 0.96)`:`rgba(8, 10, 16, 0.96)`,s.shadowBlur=g?4:5,s.fillStyle=g?r.isFocusCenter||r.isCore?`#b45309`:r.isWaste?`#94a3b8`:`#1e293b`:r.isFocusCenter||r.isCore?`#f5d78e`:r.isWaste?`rgba(148, 168, 198, 0.72)`:`rgba(232, 238, 248, 0.92)`,s.fillText(l,d,o.isFocusMode?f-5:f),o.isFocusMode){let e=r.node.relPath.split(`/`),t=e.length>1?e.slice(0,-1).join(`/`):`(根目录)`,n=t.length>26?`…${t.slice(t.length-25)}`:t;s.font=`400 10px ui-monospace, Consolas, monospace`,s.fillStyle=g?`#64748b`:`rgba(148, 163, 184, 0.85)`,s.fillText(n,d,f+9)}s.restore()}}let a=B?H.slice(0,10):o.isFocusMode?o.lanes.filter(e=>e.fromId===o.focusCenterId||e.toId===o.focusCenterId).slice(0,14):[];if(a.length>0)for(let t of a){let r=e(.25*t.x1+.5*t.cx+.25*t.x2,.25*t.y1+.5*t.cy+.25*t.y2);s.font=`500 10.5px ${y}`;let i=Math.ceil(s.measureText(t.label).width)+12,a=Math.round(r.sx-i/2),o=Math.round(r.sy-8);n(a,o-1,a+i,o+17)&&(s.save(),s.fillStyle=g?`rgba(255, 255, 255, 0.94)`:`rgba(20, 22, 29, 0.92)`,s.strokeStyle=v[t.kind]??(g?`#3b59f5`:`#7cc4ff`),s.lineWidth=.9,s.fillRect(a,o,i,16),s.strokeRect(a+.5,o+.5,i-1,15),s.fillStyle=g?`#18181b`:`#f3f4f6`,s.textAlign=`center`,s.textBaseline=`middle`,s.fillText(t.label,r.sx,r.sy),s.restore())}}if(f)if(f.kind===`galaxy`){let t=o.galaxyById.get(f.id);if(t){let n=g?w[t.spectral]:t.color,r=e(t.x,t.y-t.radius*.72),i=[`${t.fileCount} 个文件${t.subDirCount>0?` · ${t.subDirCount} 个子目录`:``}${t.coreCount>0?` · ★ ${t.coreCount} 核心`:``}`];t.topFiles.length>0&&i.push(`代表：${t.topFiles.join(` / `)}`);let a=54+i.length*16,o=Math.round(r.sx-264/2),c=Math.round(r.sy-a-12);o<12&&(o=12),o+264>S-12&&(o=S-264-12),c<54&&(c=Math.round(e(t.x,t.y+t.radius).sy+34)),s.save(),s.fillStyle=g?`rgba(255, 255, 255, 0.97)`:`rgba(24, 25, 31, 0.95)`,s.strokeStyle=g?`rgba(15, 23, 42, 0.14)`:`rgba(255, 255, 255, 0.16)`,s.lineWidth=1,s.fillRect(o,c,264,a),s.strokeRect(o+.5,c+.5,263,a-1),s.fillStyle=n,s.fillRect(o,c,3,a),s.font=`600 12.5px ${y}`,s.fillStyle=g?`#18181b`:`#f3f4f6`,s.textAlign=`left`,s.textBaseline=`top`;let l=t.title.length>22?`${t.title.slice(0,21)}…`:t.title,u=t.node.kind===`virtual_group`?`✦ AI 主题 · `:`📂 `;s.fillText(`${u}${l}`,o+11,c+9),s.font=`400 11.5px ${y}`,s.fillStyle=g?`#52525b`:`#a1a1aa`,i.forEach((e,t)=>{let n=e.length>34?`${e.slice(0,33)}…`:e;s.fillText(n,o+11,c+30+t*16)}),s.font=`500 11px ${y}`,s.fillStyle=g?`#3b59f5`:`#7cc4ff`,s.fillText(`点击进入 →`,o+11,c+a-20),s.restore()}}else{let t=o.starById.get(f.id);if(t){let n=e(t.x,t.y),r=t.node.displayTitle||t.node.name,i=t.node.relPath,a=t.node.starRole===`core`?`★ 核心文件`:t.node.starRole===`waste`?`旧版 / 冗余`:t.node.roleLabel||`普通文件`;s.font=`600 12px ${y}`;let o=s.measureText(r).width;s.font=`400 11px ui-monospace, Consolas, monospace`;let c=s.measureText(i).width,l=Math.round(Math.min(340,Math.max(o+92,c+24,184))),u=Math.round(n.sx+18),d=Math.round(n.sy-25);u+l>S-12&&(u=Math.round(n.sx-l-18)),d<12&&(d=12),d+50>j-12&&(d=j-50-12);let f=t.isCore?g?`#d97706`:`#e5bf6a`:g?`#3b59f5`:`#7cc4ff`;s.save(),s.fillStyle=g?`rgba(255, 255, 255, 0.97)`:`rgba(24, 25, 31, 0.95)`,s.strokeStyle=g?`rgba(15, 23, 42, 0.14)`:`rgba(255, 255, 255, 0.16)`,s.lineWidth=1,s.fillRect(u,d,l,50),s.strokeRect(u+.5,d+.5,l-1,49),s.fillStyle=f,s.fillRect(u,d,3,50),s.font=`600 12px ${y}`,s.fillStyle=g?`#18181b`:`#f3f4f6`,s.textAlign=`left`,s.textBaseline=`top`,s.fillText(r.length>26?`${r.slice(0,25)}…`:r,u+10,d+8),s.font=`500 10.5px ${y}`,s.fillStyle=f,s.textAlign=`right`,s.fillText(a,u+l-10,d+9),s.font=`400 11px ui-monospace, Consolas, monospace`,s.fillStyle=g?`#64748b`:`#a1a1aa`,s.textAlign=`left`,s.fillText(i.length>44?`…${i.slice(i.length-43)}`:i,u+10,d+28),s.restore()}}let r=F.current;if(r&&r.kind===`box`&&r.moved){let e=Math.min(r.startX,r.curX),t=Math.min(r.startY,r.curY),n=Math.abs(r.curX-r.startX),i=Math.abs(r.curY-r.startY);s.save(),s.fillStyle=`rgba(0, 229, 255, 0.12)`,s.strokeStyle=`rgba(0, 229, 255, 0.85)`,s.lineWidth=1.2,s.setLineDash([5,4]),s.fillRect(e,t,n,i),s.strokeRect(e,t,n,i),s.restore()}}if(A.current>.01){let e=A.current,t=Math.max(S,j)*(.55-e*.4);s.save(),s.strokeStyle=`rgba(92, 232, 255, ${(e*.45).toFixed(3)})`,s.lineWidth=2,s.beginPath(),s.arc(S*.5,j*.52,Math.max(10,t),0,Math.PI*2),s.stroke(),s.restore()}};return e=window.requestAnimationFrame(t),()=>window.cancelAnimationFrame(e)},[]);let U=e=>{if(e.button!==0)return;k.current=null;let t=e.currentTarget.getBoundingClientRect(),n=e.clientX-t.left,r=e.clientY-t.top;F.current={kind:l?`box`:`pan`,startX:n,startY:r,origTx:O.current.tx,origTy:O.current.ty,curX:n,curY:r,moved:!1}},W=e=>{let t=e.currentTarget.getBoundingClientRect(),n=e.clientX-t.left,r=e.clientY-t.top,i=F.current;if(i){if(i.curX=n,i.curY=r,Math.hypot(n-i.startX,r-i.startY)>4&&(i.moved=!0),i.kind===`pan`){O.current.tx=i.origTx+(n-i.startX),O.current.ty=i.origTy+(r-i.startY);return}if(i.kind===`box`)return}let a=H(n,r);(a?.id!==j?.id||a?.kind!==j?.kind)&&te(a)},ie=e=>{let t=F.current;if(F.current=null,!t)return;let n=e.currentTarget.getBoundingClientRect(),r=e.clientX-n.left,i=e.clientY-n.top;if(t.kind===`box`&&t.moved){let e=V(Math.min(t.startX,r),Math.min(t.startY,i)),n=V(Math.max(t.startX,r),Math.max(t.startY,i)),a=[];for(let t of L.current.stars)t.x>=e.x&&t.x<=n.x&&t.y>=e.y&&t.y<=n.y&&a.push(t.id);_(a);return}if(!t.moved){let t=H(r,i);if(!t)return;t.kind===`galaxy`?m(t.id):g(t.id,e.shiftKey||e.ctrlKey||e.metaKey)}},ae=e=>{e.preventDefault(),k.current=null;let t=e.currentTarget.getBoundingClientRect(),n=e.clientX-t.left,r=e.clientY-t.top,i=O.current,a=e.deltaY<0?1.13:.88,o=Math.min(4.2,Math.max(.2,i.scale*a)),s=(n-i.tx)/i.scale,c=(r-i.ty)/i.scale;O.current={scale:o,tx:n-s*o,ty:r-c*o}},oe=e=>{let t=e.currentTarget.getBoundingClientRect(),n=H(e.clientX-t.left,e.clientY-t.top);n&&n.kind===`star`&&h&&h(n.id)};return(0,f.jsx)(`div`,{className:`sm-canvas-wrap`,children:(0,f.jsx)(`canvas`,{ref:C,className:`sm-canvas`,style:{cursor:l?`crosshair`:j?`pointer`:void 0},"data-mode":l?`select`:`pan`,onMouseDown:U,onMouseMove:W,onMouseUp:ie,onDoubleClick:oe,onMouseLeave:()=>{F.current=null,te(null)},onWheel:ae})})}),F=null;function I(e){if(!e)return``;let t=new Date(e*1e3);return`${String(t.getMonth()+1).padStart(2,`0`)}-${String(t.getDate()).padStart(2,`0`)} ${String(t.getHours()).padStart(2,`0`)}:${String(t.getMinutes()).padStart(2,`0`)}`}function L(e){if(!e)return``;let t=new Date(e*1e3);return`${t.getFullYear()}-${String(t.getMonth()+1).padStart(2,`0`)}-${String(t.getDate()).padStart(2,`0`)}`}function ne(e){return!e||e<=0?`0 B`:e<1024?`${e} B`:e<1024*1024?`${(e/1024).toFixed(e<10*1024?1:0)} KB`:`${(e/(1024*1024)).toFixed(1)} MB`}function re(){if(typeof window>`u`)return`dark`;let e=document.documentElement,t=document.body,n=(e.getAttribute(`data-theme`)||e.getAttribute(`data-color-scheme`)||t?.getAttribute(`data-theme`)||``).toLowerCase();if(n.includes(`light`))return`light`;if(n.includes(`dark`))return`dark`;if(e.classList.contains(`light`)||t?.classList.contains(`light`))return`light`;if(e.classList.contains(`dark`)||t?.classList.contains(`dark`))return`dark`;for(let n of[t,e]){if(!n)continue;let e=window.getComputedStyle(n).backgroundColor.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);if(e&&(e[4]===void 0?1:Number(e[4]))>.2)return(.299*Number(e[1])+.587*Number(e[2])+.114*Number(e[3]))/255>.55?`light`:`dark`}return`dark`}function R(){let e=(0,d.useRef)(null),t=(0,d.useRef)(null),n=(0,d.useRef)(null),r=(0,d.useRef)(null),[i,a]=(0,d.useState)(null),[o,s]=(0,d.useState)(null),[c,l]=(0,d.useState)(!1),[u,p]=(0,d.useState)(``),[m,h]=(0,d.useState)(()=>F?.snapshot??null),[g,v]=(0,d.useState)(()=>F?.aiGalaxy??null),[b,x]=(0,d.useState)(()=>F?.aiScopes??[]),[S,C]=(0,d.useState)(()=>F?.viewMode??`physical`),[w,T]=(0,d.useState)(!1),[E,D]=(0,d.useState)(null),[O,k]=(0,d.useState)(!1),[A,j]=(0,d.useState)(null),[M,ee]=(0,d.useState)(!1),[N,P]=(0,d.useState)(null),[R,z]=(0,d.useState)(()=>F?.activeNodeId??null),[B,V]=(0,d.useState)(()=>F?.currentDirId??`root`),[H,U]=(0,d.useState)(()=>F?.focusGraphNodeId??null),[W,ie]=(0,d.useState)(()=>F?.focusGraphDepth??1),[ae,oe]=(0,d.useState)(!1),[se,ce]=(0,d.useState)(``),[le,ue]=(0,d.useState)(()=>F?.coreOnly??!1),[de,fe]=(0,d.useState)(()=>F?.showLabels??!0),[pe,me]=(0,d.useState)(!1),[he,ge]=(0,d.useState)(()=>F?.navOpen??!0),[G,_e]=(0,d.useState)(()=>F?.navTab??`core`),[ve,ye]=(0,d.useState)(!0),[be,xe]=(0,d.useState)(``),[Se,Ce]=(0,d.useState)(100),[we,K]=(0,d.useState)(!1),[Te,Ee]=(0,d.useState)(!1),[q,De]=(0,d.useState)(()=>{try{return window.localStorage.getItem(`tianshu_selected_model_v1`)??``}catch{return``}}),[Oe,ke]=(0,d.useState)(!1),[Ae,je]=(0,d.useState)(!1),[Me,Ne]=(0,d.useState)([]),[J,Pe]=(0,d.useState)(()=>new Set(F?.edgeFilter??[`evolution`,`reference`,`input_for`,`companion`,`similar`])),[Fe,Ie]=(0,d.useState)(null),[Le,Re]=(0,d.useState)(()=>re()),[ze,Be]=(0,d.useState)(()=>F?.forceDarkCanvas??!1),Ve=ze?`dark`:Le;(0,d.useEffect)(()=>{F={snapshot:m,aiGalaxy:g,aiScopes:b,viewMode:S,currentDirId:B,activeNodeId:R,focusGraphNodeId:H,focusGraphDepth:W,navOpen:he,navTab:G,showLabels:de,coreOnly:le,forceDarkCanvas:ze,edgeFilter:Array.from(J)}},[m,g,b,S,B,R,H,W,he,G,de,le,ze,J]);let[He,Ue]=(0,d.useState)(``),[We,Ge]=(0,d.useState)(``),Y=e=>{Ie(e),window.setTimeout(()=>{Ie(t=>t===e?null:t)},3200)},Ke=()=>{_.fsPlaces().then(e=>s(e)).catch(()=>{})},qe=()=>{_.status().then(e=>a(e)).catch(()=>{})},Je=(0,d.useMemo)(()=>{if(!q)return;let e=q.indexOf(`::`);if(e<=0)return;let t=q.slice(0,e).trim(),n=q.slice(e+2).trim();return t&&n?{provider:t,model:n}:void 0},[q]),Ye=(0,d.useMemo)(()=>Je?`${Je.provider} / ${Je.model}`:i?.defaultRoute?`自动 (${i.defaultRoute.model})`:i?.llmAvailable&&i.modelRoute?`自动 (${i.modelRoute})`:`本地模式`,[Je,i]),Xe=e=>{De(e);try{e?window.localStorage.setItem(`tianshu_selected_model_v1`,e):window.localStorage.removeItem(`tianshu_selected_model_v1`)}catch{}if(Ee(!1),!e)Y(`已切换为自动跟随 DSH 默认模型`);else{let[,t]=e.split(`::`);Y(`已指定 AI 整理模型：${t||e}`)}};(0,d.useEffect)(()=>{qe(),Ke();let e=e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()===`k`){e.preventDefault(),me(!1),ge(!0),window.requestAnimationFrame(()=>{r.current?.focus(),r.current?.select()});return}e.key===`Escape`&&(K(!1),Ee(!1),ke(!1),xe(e=>e&&``),me(e=>(e||U(null),!1)))};window.addEventListener(`keydown`,e);let i=()=>Re(re());i();let a=new MutationObserver(i);a.observe(document.documentElement,{attributes:!0,attributeFilter:[`class`,`style`,`data-theme`,`data-color-scheme`]}),document.body&&a.observe(document.body,{attributes:!0,attributeFilter:[`class`,`style`,`data-theme`,`data-color-scheme`]});let o=window.matchMedia?.(`(prefers-color-scheme: dark)`);return o?.addEventListener?.(`change`,i),()=>{window.removeEventListener(`keydown`,e),a.disconnect(),o?.removeEventListener?.(`change`,i),t.current?.abort(),n.current?.abort()}},[]);let X=(0,d.useMemo)(()=>S===`ai`&&g?g:m,[S,g,m]),Ze=(0,d.useMemo)(()=>new Set(R?[R]:[]),[R]),Z=(0,d.useMemo)(()=>{let e=new Map;if(X)for(let t of X.nodes??[])e.set(t.id,t);return e},[X]),Q=R?Z.get(R)??null:null;(0,d.useEffect)(()=>{Q&&(Ue(Q.displayTitle||``),Ge(Q.note||``),je(!!Q.note))},[Q]);let Qe=(0,d.useMemo)(()=>{if(!X||B===`root`)return null;let e=new Map;for(let t of X.nodes??[]){let n=t.virtualParent&&Z.has(t.virtualParent)?t.virtualParent:t.parentId;if(!n)continue;let r=e.get(n)??[];r.push(t.id),e.set(n,r)}let t=new Set([B]),n=[B];for(;n.length>0;){let r=n.shift();for(let i of e.get(r)??[])t.has(i)||(t.add(i),n.push(i))}return t},[X,Z,B]),$e=(0,d.useMemo)(()=>{if(!X)return[];let e=(X.coreNodeIds??[]).map(e=>Z.get(e)).filter(e=>!!e);return ve&&Qe?e.filter(e=>Qe.has(e.id)):e},[X,Z,ve,Qe]),et=(0,d.useMemo)(()=>{if(!X)return[];let e=(X.wasteNodeIds??[]).map(e=>Z.get(e)).filter(e=>!!e);return ve&&Qe?e.filter(e=>Qe.has(e.id)):e},[X,Z,ve,Qe]),tt=(0,d.useMemo)(()=>{let e=be.trim().toLowerCase();if(!e||!X)return[];let t=[];for(let n of X.nodes??[]){if(n.hidden||n.id===`root`)continue;let r=(n.displayTitle||n.name).toLowerCase(),i=n.name.toLowerCase(),a=(n.relPath||``).toLowerCase(),o=(n.summary||``).toLowerCase(),s=(n.roleLabel||``).toLowerCase(),c=0;r===e||i===e?c=100:r.includes(e)||i.includes(e)?c=70:o.includes(e)||s.includes(e)?c=45:a.includes(e)&&(c=30),c>0&&(n.starRole===`core`&&(c+=8),n.kind===`directory`&&(c+=5),t.push({node:n,score:c}))}return t.sort((e,t)=>t.score-e.score||t.node.gravityScore-e.node.gravityScore),t.slice(0,30).map(e=>e.node)},[be,X]),nt=(0,d.useMemo)(()=>!X||!Q?[]:(X.edges??[]).filter(e=>e.sourceId===Q.id||e.targetId===Q.id),[X,Q]),rt=(0,d.useMemo)(()=>{let e={evolution:0,reference:0,semantic:0};for(let t of X?.edges??[])t.kind===`evolution`?e.evolution++:t.kind===`reference`?e.reference++:(t.kind===`input_for`||t.kind===`companion`)&&e.semantic++;return e},[X]),it=e=>{Pe(t=>{let n=new Set(t),r=e.every(e=>n.has(e));for(let t of e)r?n.delete(t):n.add(t);return n})},at=(0,d.useMemo)(()=>{let e=0;return de||e++,le&&e++,J.has(`evolution`)||e++,J.has(`reference`)||e++,J.has(`input_for`)||e++,e},[de,le,J]),ot=async(e,t=``)=>{try{let n=await _.getAiGalaxy(e,t);x(n.scopes??[]),v(n.hasGalaxy&&n.snapshot?n.snapshot:null)}catch{x([]),v(null)}},st=async e=>{let n=e.trim();if(!n)return;t.current?.abort();let r=new AbortController;t.current=r,l(!1),K(!1),ke(!1),j(null),T(!0),D({phase:`scanning`,percent:4,scannedFiles:0,scannedDirs:1,currentPath:n,message:`正在连接本地分析引擎…`});try{let e=await _.openWorkspaceStream(n,e=>D(e),r.signal);h(e),v(null),x([]),C(`physical`),V(`root`),U(null),z(null),_e((e.coreNodeIds??[]).length>0?`core`:`dirs`),Ke(),ot(e.workspaceId),Y(`扫描完成（已存为独立存档）：${e.stats.totalFiles} 个文件，${e.stats.coreCount} 个核心`)}catch(e){r.signal.aborted||Y(`扫描失败：${e instanceof Error?e.message:String(e)}`)}finally{T(!1),D(null)}},ct=async e=>{if(!(!e||w)){l(!1),K(!1),ke(!1),j(null),T(!0);try{let t=await _.openCachedArchive(e);h(t),v(null),x([]),C(`physical`),V(`root`),U(null),z(null),_e((t.coreNodeIds??[]).length>0?`core`:`dirs`),Ke(),ot(t.workspaceId),Y(`已从缓存秒开：${t.rootName}（${t.stats.totalFiles} 个文件）`)}catch(e){Y(`读取缓存失败：${e instanceof Error?e.message:String(e)}`)}finally{T(!1)}}},lt=async()=>{if(!m||w)return;t.current?.abort();let e=new AbortController;t.current=e,K(!1),j(null),T(!0),D({phase:`scanning`,percent:4,scannedFiles:0,scannedDirs:1,currentPath:m.rootPath,message:`正在重新扫描当前目录并重建存档…`});try{let t=await _.rebuildWorkspaceStream(m.workspaceId,e=>D(e),e.signal);h(t),U(null),z(null),Ke(),Y(`目录已重建并更新缓存：${t.stats.totalFiles} 个文件`)}catch(t){e.signal.aborted||Y(`重建失败：${t instanceof Error?t.message:String(t)}`)}finally{T(!1),D(null)}},ut=(e=``)=>{K(!1),p(e||m?.rootPath||``),l(!0)},dt=async e=>{if(!(!m||O||M)){k(!0),K(!1),Ee(!1);try{j(await _.planAiGalaxy(m.workspaceId,e))}catch(e){Y(`预检失败：${e instanceof Error?e.message:String(e)}`)}finally{k(!1)}}},ft=async e=>{if(!m||M||e.tier===`red`)return;n.current?.abort();let t=new AbortController;n.current=t,j(null),ee(!0),P({stage:`prepare`,percent:3,completedFiles:e.cachedFiles,totalFiles:e.readableFiles,message:`正在准备文档正文骨架与语义缓存…`});try{let n=await _.buildAiGalaxyStream(m.workspaceId,e.branchId,e=>P(e),Je,t.signal);v(n),C(`ai`),V(`root`),U(null),z(null),_e(`dirs`),ot(m.workspaceId,n.scopeBranchId),Y(`✦ AI 星系已生成：${n.galaxyCount} 个主题星系 · ${n.edges.length} 条联系线（${n.modelUsed}）`)}catch(e){t.signal.aborted?Y(`已取消生成（已读完的文档语义卡片已保存在本地缓存）`):Y(`AI 星系生成失败：${e instanceof Error?e.message:String(e)}`)}finally{ee(!1),P(null)}},pt=e=>{if(e!==S)if(K(!1),Ee(!1),U(null),z(null),e===`ai`){if(!g){dt(xt.id);return}C(`ai`),V(`root`),_e(`dirs`)}else C(`physical`),V(`root`)},mt=t=>{if(!m)return;let n=(m.nodes??[]).find(e=>e.id===t);n&&(C(`physical`),U(null),V(n.parentId||`root`),z(n.id),window.requestAnimationFrame(()=>{window.requestAnimationFrame(()=>{e.current?.focusNode(n.id)})}))},ht=async(e,t=`已保存（后续更新星系会保留你的修改）`)=>{if(!m)return;let n=m,r=g,i=e.pinState??`pinned`,a=t=>{let n=t.nodes.map(t=>t.id===e.nodeId?{...t,displayTitle:e.displayTitle===void 0?t.displayTitle:e.displayTitle,note:e.note===void 0?t.note:e.note,starRole:e.starRole===void 0?t.starRole:e.starRole,roleReason:e.roleReason===void 0?t.roleReason:e.roleReason,aiIgnored:e.aiIgnored===void 0?t.aiIgnored:e.aiIgnored,pinState:i}:t),r=[],a=[];for(let e of n)e.kind===`file`&&!e.hidden&&(e.starRole===`core`?r.push(e.id):e.starRole===`waste`&&a.push(e.id));return{...t,nodes:n,coreNodeIds:r,wasteNodeIds:a,stats:{...t.stats,coreCount:r.length,wasteCount:a.length}}};i!==`none`&&(h(e=>e&&a(e)),v(e=>e&&a(e)));try{let n=await _.patchOverlay({workspaceId:m.workspaceId,...e,pinState:i});if(h(n),i===`none`){let t=(n.nodes??[]).find(t=>t.id===e.nodeId);t&&v(n=>n&&a({...n,nodes:n.nodes.map(n=>n.id===e.nodeId?{...n,pinState:`ai_draft`,starRole:t.starRole,roleReason:t.roleReason}:n)}))}Y(t)}catch(e){h(n),v(r),Y(`保存失败：${e instanceof Error?e.message:String(e)}`)}},$=(0,d.useMemo)(()=>{if(!X)return[];let e=[],t=new Set,n=Z.has(B)?B:`root`;for(;n&&!t.has(n);){t.add(n);let r=Z.get(n);if(!r||(e.push({id:r.id,label:r.id===`root`?S===`ai`&&g?`✦ ${g.scopeName}`:X.rootName:r.displayTitle||r.name}),r.id===`root`))break;n=r.parentId||`root`}return e.length===0&&e.push({id:`root`,label:X.rootName}),e.reverse()},[X,S,g,Z,B]),gt=(0,d.useMemo)(()=>{if(!X)return{subDirs:0,files:0};let e=Z.has(B)?B:`root`,t=0,n=0;for(let r of X.nodes??[])r.hidden||(r.virtualParent&&Z.has(r.virtualParent)?r.virtualParent:r.parentId)===e&&(r.kind===`file`?(!le||r.starRole===`core`)&&n++:t++);return{subDirs:t,files:n}},[X,Z,B,le]),_t=()=>{if($.length<=1)return;let e=$[$.length-2];V(e.id),z(null)},vt=e=>{let t=Z.get(e);!t||t.kind!==`file`||(U(e),z(e))},yt=H?Z.get(H)??null:null,bt=(t,n=!1)=>{let r=Z.get(t);if(!r)return;if(r.kind===`directory`||r.kind===`virtual_group`){U(null),V(r.id),z(null);return}if(n&&H){z(r.id),window.requestAnimationFrame(()=>e.current?.focusNode(r.id));return}U(null);let i=r.virtualParent&&Z.has(r.virtualParent)?r.virtualParent:r.parentId||`root`;i!==B&&V(i),z(r.id),window.requestAnimationFrame(()=>{window.requestAnimationFrame(()=>{e.current?.focusNode(r.id)})})};(0,d.useEffect)(()=>{let e=e=>{if(e.key!==`Backspace`||c||ae||A||H)return;let t=e.target?.tagName;t===`INPUT`||t===`TEXTAREA`||$.length>1&&(e.preventDefault(),_t())};return window.addEventListener(`keydown`,e),()=>window.removeEventListener(`keydown`,e)},[$,c,ae,A,H]);let xt=(0,d.useMemo)(()=>{if(Q?.kind===`directory`)return{id:Q.id,label:Q.displayTitle||Q.name};let e=Z.get(B);return e&&e.id!==`root`?{id:e.id,label:e.displayTitle||e.name}:{id:`root`,label:m?.rootName||`当前目录`}},[Q,B,Z,m]),St=(0,d.useMemo)(()=>$.length<=4?$.map((e,t)=>({id:e.id,label:e.label,isEllipsis:!1,isLast:t===$.length-1})):[{id:$[0].id,label:$[0].label,isEllipsis:!1,isLast:!1},{id:$[$.length-3].id,label:`…`,isEllipsis:!0,isLast:!1},{id:$[$.length-2].id,label:$[$.length-2].label,isEllipsis:!1,isLast:!1},{id:$[$.length-1].id,label:$[$.length-1].label,isEllipsis:!1,isLast:!0}],[$]);return(0,f.jsxs)(`div`,{className:`sm-root ${pe?`is-zen`:``}`,"data-theme":Le,"data-canvas-theme":Ve,onClick:()=>{we&&K(!1),Te&&Ee(!1),Oe&&ke(!1)},children:[!pe&&(0,f.jsxs)(`header`,{className:`sm-topbar`,children:[(0,f.jsxs)(`div`,{className:`sm-top-left`,children:[(0,f.jsxs)(`button`,{type:`button`,className:`sm-brand ${m?`is-clickable`:``}`,onClick:()=>{m&&(h(null),v(null),x([]),C(`physical`),U(null),z(null),xe(``),j(null),Ke())},title:m?`返回首页（查看缓存存档或切换工作区）`:`天枢·星图 — 本地知识库双星图驾驶舱`,children:[(0,f.jsx)(`span`,{className:`sm-brand-dot`}),(0,f.jsx)(`span`,{children:`天枢·星图`})]}),(0,f.jsxs)(`button`,{type:`button`,className:`sm-folder-trigger`,disabled:w,onClick:()=>ut(),title:m?`${m.rootPath}（点击切换本地目录）`:`选择本地文件夹`,children:[(0,f.jsx)(`span`,{className:`sm-sym`,children:`⊞`}),(0,f.jsx)(`b`,{children:w?`扫描中…`:m?m.rootName:`选择文件夹`}),(0,f.jsx)(`span`,{className:`sm-folder-caret`,children:`▾`})]}),m&&(0,f.jsxs)(`div`,{className:`sm-mode-switch`,role:`tablist`,children:[(0,f.jsx)(`button`,{type:`button`,role:`tab`,"aria-selected":S===`physical`,className:S===`physical`?`is-on`:``,onClick:()=>pt(`physical`),title:`第一套图：忠实映射硬盘物理文件夹（0 Token）`,children:`物理目录`}),(0,f.jsxs)(`button`,{type:`button`,role:`tab`,"aria-selected":S===`ai`,className:S===`ai`?`is-on is-ai`:``,onClick:()=>pt(`ai`),title:g?`第二套独立星图：AI 按内容脉络重塑的「${g.scopeName}」(${g.galaxyCount} 星系)`:`点击预检并生成第二套独立并行的 AI 认知星系图`,children:[`✦ AI 星系`,g&&(0,f.jsx)(`i`,{className:`sm-mode-dot`})]})]}),m&&H&&yt?(0,f.jsxs)(`div`,{className:`sm-top-focus-pill`,children:[(0,f.jsx)(`span`,{className:`sm-focus-tag`,children:`◎ 关系聚焦`}),(0,f.jsx)(`span`,{className:`sm-focus-name`,title:yt.relPath,children:yt.displayTitle||yt.name}),(0,f.jsxs)(`div`,{className:`sm-mini-seg`,children:[(0,f.jsx)(`button`,{type:`button`,className:W===1?`is-on`:``,onClick:()=>ie(1),children:`1层`}),(0,f.jsx)(`button`,{type:`button`,className:W===2?`is-on`:``,onClick:()=>ie(2),children:`2层`})]}),(0,f.jsx)(`button`,{type:`button`,className:`sm-btn sm-btn-xs sm-btn-primary`,onClick:()=>U(null),title:`退出关系聚焦，返回目录星盘 (Esc)`,children:`✕ 退出`})]}):m?(0,f.jsxs)(`div`,{className:`sm-top-crumbs`,children:[$.length>1&&(0,f.jsx)(`button`,{type:`button`,className:`sm-icon-btn`,onClick:_t,title:`返回上一级目录 (Backspace)`,children:`←`}),(0,f.jsx)(`div`,{className:`sm-scope-crumbs`,title:$.map(e=>e.label).join(` / `),children:St.map((e,t)=>(0,f.jsxs)(d.default.Fragment,{children:[t>0&&(0,f.jsx)(`span`,{className:`sm-crumb-sep`,children:`›`}),(0,f.jsx)(`button`,{type:`button`,className:`sm-scope-crumb-btn ${e.isLast?`is-current`:``}`,onClick:()=>{V(e.id),z(null)},children:e.label})]},`${e.id}-${t}`))}),(0,f.jsxs)(`span`,{className:`sm-top-count`,children:[gt.subDirs>0?`${gt.subDirs} 星系`:``,gt.subDirs>0&&gt.files>0?` · `:``,gt.files>0?`${gt.files} 文件`:``]}),S===`ai`&&g&&b.length>1&&(0,f.jsx)(`select`,{className:`sm-scope-select`,value:g.scopeBranchId,title:`切换已生成的不同子目录 AI 星系存档`,onChange:e=>{V(`root`),z(null),ot(m.workspaceId,e.target.value)},children:b.map(e=>(0,f.jsxs)(`option`,{value:e.scopeBranchId,children:[e.scopeName,` (`,e.galaxyCount,`星系)`]},e.scopeBranchId))})]}):null]}),m?(0,f.jsxs)(`div`,{className:`sm-top-right`,children:[(0,f.jsxs)(`div`,{className:`sm-popover-anchor`,onClick:e=>e.stopPropagation(),children:[(0,f.jsxs)(`div`,{className:`sm-split-btn`,children:[(0,f.jsx)(`button`,{className:`sm-btn sm-btn-primary sm-split-main`,type:`button`,disabled:O||M||w,onClick:()=>void dt(S===`ai`&&g?g.scopeBranchId:xt.id),title:S===`ai`&&g?`增量更新「${g.scopeName}」的 AI 认知星系（未改文件 0 Token 复用）· 模型：${Ye}`:`为「${xt.label}」生成独立的 AI 认知星系图 · 模型：${Ye}`,children:M?`◌ 生成中…`:O?`检查中…`:S===`ai`?`↻ 更新星系`:`✦ 生成 AI 星系`}),(0,f.jsx)(`button`,{className:`sm-btn sm-btn-primary sm-split-caret`,type:`button`,disabled:O||M||w,onClick:()=>{K(!1),ke(!1),Ee(e=>{let t=!e;return t&&qe(),t})},title:`选择生成 AI 星系使用的模型`,children:`▾`})]}),Te&&(0,f.jsxs)(`div`,{className:`sm-popover sm-model-popover`,children:[(0,f.jsxs)(`div`,{className:`sm-model-head`,children:[(0,f.jsx)(`span`,{className:`sm-pop-title`,children:`AI 星系所用模型`}),(0,f.jsx)(`button`,{type:`button`,className:`sm-link-btn`,onClick:qe,children:`刷新`})]}),(0,f.jsxs)(`div`,{className:`sm-model-list`,children:[(0,f.jsxs)(`button`,{type:`button`,className:`sm-model-item ${q?``:`is-on`}`,onClick:()=>Xe(``),children:[(0,f.jsx)(`span`,{className:`sm-model-check`,children:q?``:`✓`}),(0,f.jsxs)(`span`,{className:`sm-model-body`,children:[(0,f.jsx)(`b`,{children:`跟随 DSH 默认`}),(0,f.jsx)(`small`,{children:i?.defaultRoute?`${i.defaultRoute.provider} / ${i.defaultRoute.model}`:i?.llmAvailable?i.modelRoute:`本地规则`})]})]}),(i?.models??[]).map(e=>{let t=`${e.provider}::${e.model}`,n=q===t;return(0,f.jsxs)(`button`,{type:`button`,className:`sm-model-item ${n?`is-on`:``}`,onClick:()=>Xe(t),children:[(0,f.jsx)(`span`,{className:`sm-model-check`,children:n?`✓`:``}),(0,f.jsxs)(`span`,{className:`sm-model-body`,children:[(0,f.jsx)(`b`,{children:e.model}),(0,f.jsx)(`small`,{children:e.provider})]})]},t)}),(i?.models??[]).length===0&&(0,f.jsx)(`div`,{className:`sm-model-empty`,children:`未读取到宿主模型列表`})]})]})]}),(0,f.jsxs)(`div`,{className:`sm-popover-anchor`,onClick:e=>e.stopPropagation(),children:[(0,f.jsxs)(`button`,{type:`button`,className:`sm-btn ${we||at>0?`sm-btn-active`:``}`,onClick:()=>{Ee(!1),ke(!1),K(e=>!e)},children:[`⚙ 视图`,at>0?` (${at})`:``,` ▾`]}),we&&(0,f.jsxs)(`div`,{className:`sm-popover`,children:[(0,f.jsxs)(`div`,{className:`sm-pop-sec`,children:[(0,f.jsx)(`div`,{className:`sm-pop-title`,children:`画布显示`}),(0,f.jsxs)(`label`,{className:`sm-pop-check`,children:[(0,f.jsx)(`input`,{type:`checkbox`,checked:de,onChange:e=>fe(e.target.checked)}),(0,f.jsx)(`span`,{children:`显示目录与文件文字`})]}),(0,f.jsxs)(`label`,{className:`sm-pop-check`,children:[(0,f.jsx)(`input`,{type:`checkbox`,checked:le,onChange:e=>ue(e.target.checked)}),(0,f.jsx)(`span`,{children:`只看核心文件`})]}),Le===`light`&&(0,f.jsxs)(`label`,{className:`sm-pop-check`,children:[(0,f.jsx)(`input`,{type:`checkbox`,checked:ze,onChange:e=>Be(e.target.checked)}),(0,f.jsx)(`span`,{children:`始终使用深空暗底`})]})]}),(0,f.jsxs)(`div`,{className:`sm-pop-sec`,children:[(0,f.jsx)(`div`,{className:`sm-pop-title`,children:`关系连线筛选`}),(0,f.jsxs)(`div`,{className:`sm-hud-chips`,children:[(0,f.jsxs)(`button`,{type:`button`,className:`sm-hud-chip ${J.has(`evolution`)?`is-on`:``}`,onClick:()=>it([`evolution`]),children:[(0,f.jsx)(`i`,{style:{background:`#ffd166`}}),` 演进 (`,rt.evolution,`)`]}),(0,f.jsxs)(`button`,{type:`button`,className:`sm-hud-chip ${J.has(`reference`)?`is-on`:``}`,onClick:()=>it([`reference`]),children:[(0,f.jsx)(`i`,{style:{background:`#6ce8ff`}}),` 引用 (`,rt.reference,`)`]}),(0,f.jsxs)(`button`,{type:`button`,className:`sm-hud-chip ${J.has(`input_for`)?`is-on`:``}`,onClick:()=>it([`input_for`,`companion`]),children:[(0,f.jsx)(`i`,{style:{background:`#c4a1ff`}}),` 关联 (`,rt.semantic,`)`]})]})]}),(0,f.jsxs)(`div`,{className:`sm-pop-sec`,children:[(0,f.jsx)(`div`,{className:`sm-pop-title`,children:`工作区维护`}),(0,f.jsx)(`button`,{type:`button`,className:`sm-btn sm-btn-xs`,style:{width:`100%`,justifyContent:`flex-start`},disabled:w,onClick:()=>void lt(),children:`↻ 重新扫描当前目录并刷新缓存`})]}),(0,f.jsxs)(`div`,{className:`sm-pop-foot`,children:[(0,f.jsx)(`i`,{className:i?.llmAvailable?`is-online`:``}),(0,f.jsx)(`span`,{children:Ye})]})]})]}),(0,f.jsx)(`button`,{className:`sm-btn sm-btn-magic`,type:`button`,onClick:()=>{K(!1),Ee(!1),ke(!1),me(!0)},title:`隐藏全部界面，纯净欣赏文件星空 (Esc 退出)`,children:`✦ 纯净星空`})]}):(0,f.jsxs)(`div`,{className:`sm-popover-anchor`,onClick:e=>e.stopPropagation(),children:[(0,f.jsxs)(`button`,{type:`button`,className:`sm-btn sm-status-trigger`,onClick:()=>{Ee(e=>{let t=!e;return t&&qe(),t})},title:`选择 AI 星系使用的模型`,children:[(0,f.jsx)(`i`,{className:`sm-status-dot ${i?.llmAvailable?`is-online`:``}`}),(0,f.jsx)(`span`,{children:Ye}),(0,f.jsx)(`span`,{className:`sm-folder-caret`,children:`▾`})]}),Te&&(0,f.jsxs)(`div`,{className:`sm-popover sm-model-popover`,children:[(0,f.jsxs)(`div`,{className:`sm-model-head`,children:[(0,f.jsx)(`span`,{className:`sm-pop-title`,children:`AI 星系所用模型`}),(0,f.jsx)(`button`,{type:`button`,className:`sm-link-btn`,onClick:qe,children:`刷新`})]}),(0,f.jsxs)(`div`,{className:`sm-model-list`,children:[(0,f.jsxs)(`button`,{type:`button`,className:`sm-model-item ${q?``:`is-on`}`,onClick:()=>Xe(``),children:[(0,f.jsx)(`span`,{className:`sm-model-check`,children:q?``:`✓`}),(0,f.jsxs)(`span`,{className:`sm-model-body`,children:[(0,f.jsx)(`b`,{children:`跟随 DSH 默认`}),(0,f.jsx)(`small`,{children:i?.defaultRoute?`${i.defaultRoute.provider} / ${i.defaultRoute.model}`:i?.llmAvailable?i.modelRoute:`本地规则`})]})]}),(i?.models??[]).map(e=>{let t=`${e.provider}::${e.model}`,n=q===t;return(0,f.jsxs)(`button`,{type:`button`,className:`sm-model-item ${n?`is-on`:``}`,onClick:()=>Xe(t),children:[(0,f.jsx)(`span`,{className:`sm-model-check`,children:n?`✓`:``}),(0,f.jsxs)(`span`,{className:`sm-model-body`,children:[(0,f.jsx)(`b`,{children:e.model}),(0,f.jsx)(`small`,{children:e.provider})]})]},t)}),(i?.models??[]).length===0&&(0,f.jsx)(`div`,{className:`sm-model-empty`,children:`未读取到宿主模型列表`})]})]})]})]}),(0,f.jsxs)(`div`,{className:`sm-stage`,children:[m?(0,f.jsxs)(f.Fragment,{children:[(0,f.jsxs)(`div`,{className:`sm-canvas-area`,children:[(0,f.jsx)(te,{ref:e,snapshot:X,currentDirId:B,focusGraphNodeId:H,focusGraphDepth:W,canvasTheme:Ve,selectedIds:Ze,activeNodeId:R,coreOnly:le,edgeFilter:J,selectMode:!1,showLabels:de,zenMode:pe,onSectorsComputed:Ne,onZoomChange:Ce,onEnterDir:e=>{U(null),V(e),z(null)},onFocusGraphNode:e=>vt(e),onSelectNode:e=>{z(e)},onBoxSelect:()=>{}}),pe&&(0,f.jsx)(`button`,{type:`button`,className:`sm-zen-exit`,onClick:()=>me(!1),title:`按 Esc 也可退出`,children:`退出纯净星空`}),!pe&&(he?(0,f.jsxs)(`aside`,{className:`sm-nav`,children:[(0,f.jsxs)(`div`,{className:`sm-nav-tabs`,children:[(0,f.jsxs)(`button`,{type:`button`,className:`sm-nav-tab ${G===`core`?`is-on is-core`:``}`,onClick:()=>_e(`core`),children:[`★ 核心 `,(0,f.jsx)(`em`,{children:$e.length})]}),(0,f.jsxs)(`button`,{type:`button`,className:`sm-nav-tab ${G===`dirs`?`is-on`:``}`,onClick:()=>_e(`dirs`),children:[S===`ai`?`星系`:`目录`,` `,(0,f.jsx)(`em`,{children:Me.length})]}),(0,f.jsxs)(`button`,{type:`button`,className:`sm-nav-tab ${G===`waste`?`is-on`:``}`,onClick:()=>_e(`waste`),children:[`冗余 `,(0,f.jsx)(`em`,{children:et.length})]}),(0,f.jsx)(`button`,{type:`button`,className:`sm-nav-collapse`,onClick:()=>ge(!1),title:`收起导航面板，留出更大星空视野`,children:`‹`})]}),(0,f.jsxs)(`div`,{className:`sm-nav-search`,children:[(0,f.jsx)(`span`,{className:`sm-nav-search-icon`,children:`⌕`}),(0,f.jsx)(`input`,{ref:r,type:`text`,value:be,onChange:e=>xe(e.target.value),placeholder:`搜索文件或星系…`}),be?(0,f.jsx)(`button`,{type:`button`,className:`sm-nav-search-clear`,onClick:()=>xe(``),title:`清空搜索`,children:`✕`}):(0,f.jsx)(`kbd`,{className:`sm-kbd`,children:`Ctrl K`})]}),be.trim()?(0,f.jsxs)(`div`,{className:`sm-nav-body`,children:[(0,f.jsxs)(`div`,{className:`sm-nav-scope-row`,children:[(0,f.jsxs)(`span`,{children:[`搜索结果 (`,tt.length,`)`]}),(0,f.jsx)(`button`,{type:`button`,className:`sm-link-btn`,onClick:()=>xe(``),children:`返回列表`})]}),tt.length===0?(0,f.jsx)(`div`,{className:`sm-hud-empty`,children:`未找到匹配的文件或星系`}):(0,f.jsx)(`div`,{className:`sm-hud-list`,children:tt.map(e=>(0,f.jsxs)(`button`,{type:`button`,className:`sm-nav-item ${R===e.id?`is-active`:``}`,title:e.relPath,onClick:()=>{bt(e.id),xe(``)},children:[(0,f.jsx)(`span`,{className:`sm-nav-star`,children:e.kind===`directory`?`✦`:e.starRole===`core`?`★`:`•`}),(0,f.jsxs)(`div`,{className:`sm-nav-item-text`,children:[(0,f.jsx)(`b`,{children:e.displayTitle||e.name}),(0,f.jsx)(`small`,{children:e.summary||e.relPath})]})]},e.id))})]}):(0,f.jsxs)(`div`,{className:`sm-nav-body`,children:[B!==`root`&&(G===`core`||G===`waste`)&&(0,f.jsxs)(`div`,{className:`sm-nav-scope-row`,children:[(0,f.jsxs)(`span`,{children:[`范围：`,ve?`当前目录`:`全库`]}),(0,f.jsx)(`button`,{type:`button`,className:`sm-link-btn`,onClick:()=>ye(e=>!e),children:ve?`看全库`:`只看当前`})]}),G===`core`&&(0,f.jsx)(f.Fragment,{children:$e.length===0?(0,f.jsx)(`div`,{className:`sm-hud-empty`,children:ve&&B!==`root`?`当前范围内暂无核心文件`:`暂无核心文件`}):(0,f.jsx)(`div`,{className:`sm-hud-list`,children:$e.map(e=>(0,f.jsxs)(`button`,{type:`button`,className:`sm-nav-item ${R===e.id?`is-active`:``}`,title:e.roleReason||e.relPath,onClick:()=>bt(e.id),children:[(0,f.jsx)(`span`,{className:`sm-nav-star`,children:`★`}),(0,f.jsxs)(`div`,{className:`sm-nav-item-text`,children:[(0,f.jsx)(`b`,{children:e.displayTitle||e.name}),(0,f.jsx)(`small`,{children:e.summary||e.roleReason||e.relPath})]})]},e.id))})}),G===`dirs`&&(0,f.jsx)(f.Fragment,{children:Me.length===0?(0,f.jsxs)(`div`,{className:`sm-hud-empty`,children:[S===`ai`?`当前星系内`:`无子目录`,` · `,gt.files,` 个文件`,$.length>1&&(0,f.jsx)(`button`,{type:`button`,className:`sm-btn sm-btn-xs`,style:{marginTop:8,width:`100%`},onClick:_t,children:`← 上一级`})]}):(0,f.jsx)(`div`,{className:`sm-hud-list`,children:Me.map(e=>(0,f.jsxs)(`div`,{className:`sm-dir-row ${e.aiIgnored?`is-ignored`:``}`,children:[(0,f.jsxs)(`button`,{type:`button`,className:`sm-hud-link`,title:e.summary||e.title,onClick:()=>{U(null),V(e.id),z(null)},children:[(0,f.jsx)(`i`,{style:{background:e.color}}),(0,f.jsxs)(`div`,{className:`sm-hud-link-text`,children:[(0,f.jsx)(`span`,{children:e.kind===`virtual_group`?`✦ ${e.title}`:e.title}),S===`ai`&&e.summary&&(0,f.jsx)(`small`,{children:e.summary})]}),(0,f.jsx)(`b`,{children:e.count})]}),S===`physical`&&e.kind===`directory`&&(0,f.jsx)(`button`,{type:`button`,className:`sm-dir-ignore-btn ${e.aiIgnored?`is-on`:``}`,title:e.aiIgnored?`已对 AI 星系忽略（点击恢复参与生成）`:`生成 AI 星系时跳过此目录（物理视图不受影响）`,onClick:t=>{t.stopPropagation();let n=!e.aiIgnored;ht({nodeId:e.id,aiIgnored:n},n?`已标记「${e.title}」为 AI 忽略（物理目录不受影响）`:`已恢复「${e.title}」参与 AI 星系生成`)},children:e.aiIgnored?`已忽略`:`忽略`})]},e.key))})}),G===`waste`&&(0,f.jsx)(f.Fragment,{children:et.length===0?(0,f.jsx)(`div`,{className:`sm-hud-empty`,children:ve&&B!==`root`?`当前范围内暂无冗余文件`:`暂无冗余文件`}):(0,f.jsx)(`div`,{className:`sm-hud-list`,children:et.slice(0,40).map(e=>(0,f.jsxs)(`button`,{type:`button`,className:`sm-hud-waste-item`,title:e.relPath,onClick:()=>bt(e.id),children:[(0,f.jsx)(`span`,{children:e.displayTitle||e.name}),(0,f.jsx)(`small`,{children:e.roleReason||e.relPath})]},e.id))})})]}),!be.trim()&&G===`waste`&&et.length>10&&(0,f.jsx)(`div`,{className:`sm-nav-foot`,children:(0,f.jsxs)(`button`,{type:`button`,className:`sm-btn`,style:{width:`100%`},onClick:()=>oe(!0),children:[`打开完整筛查列表 (`,et.length,`) ›`]})})]}):(0,f.jsxs)(`button`,{type:`button`,className:`sm-nav-pill`,onClick:()=>ge(!0),title:`展开核心/目录/冗余导航`,children:[(0,f.jsx)(`span`,{children:`☰ 导航`}),(0,f.jsxs)(`em`,{children:[`★`,$e.length]}),(0,f.jsxs)(`small`,{children:[Me.length,` 星系`]})]})),!pe&&(0,f.jsxs)(`div`,{className:`sm-dock`,onClick:e=>e.stopPropagation(),children:[Oe&&(0,f.jsxs)(`div`,{className:`sm-legend-pop`,children:[(0,f.jsx)(`div`,{className:`sm-pop-title`,children:`图例与快捷键`}),(0,f.jsxs)(`div`,{className:`sm-legend-dots`,children:[(0,f.jsxs)(`span`,{children:[(0,f.jsx)(`i`,{style:{background:`#ffd479`,boxShadow:`0 0 6px #ffd479`}}),` 核心文件`]}),(0,f.jsxs)(`span`,{children:[(0,f.jsx)(`i`,{style:{background:`#5ce1ff`}}),` 文档`]}),(0,f.jsxs)(`span`,{children:[(0,f.jsx)(`i`,{style:{background:`#84baff`}}),` 代码`]}),(0,f.jsxs)(`span`,{children:[(0,f.jsx)(`i`,{style:{background:`#c29eff`}}),` 配置`]})]}),(0,f.jsxs)(`ul`,{className:`sm-legend-tips`,children:[(0,f.jsxs)(`li`,{children:[(0,f.jsx)(`b`,{children:`单击星云`}),`：进入子目录或主题星系`]}),(0,f.jsxs)(`li`,{children:[(0,f.jsx)(`b`,{children:`单击星点`}),`：查看详情与关联文件`]}),(0,f.jsxs)(`li`,{children:[(0,f.jsx)(`b`,{children:`双击星点`}),`：聚焦它的全部关系网`]}),(0,f.jsxs)(`li`,{children:[(0,f.jsx)(`b`,{children:`Ctrl+K`}),`：快速搜索文件或星系`]}),(0,f.jsxs)(`li`,{children:[(0,f.jsx)(`b`,{children:`Backspace / Esc`}),`：返回上一级 / 退出聚焦`]})]})]}),(0,f.jsxs)(`div`,{className:`sm-dock-group`,children:[(0,f.jsx)(`button`,{type:`button`,className:`sm-dock-btn sm-dock-icon`,onClick:()=>e.current?.zoomBy(.8),title:`缩小画布`,children:`−`}),(0,f.jsxs)(`button`,{type:`button`,className:`sm-dock-btn sm-dock-zoom`,onClick:()=>e.current?.resetView(),title:`点击重置并适配画布视角`,children:[Se,`%`]}),(0,f.jsx)(`button`,{type:`button`,className:`sm-dock-btn sm-dock-icon`,onClick:()=>e.current?.zoomBy(1.25),title:`放大画布`,children:`+`})]}),(0,f.jsx)(`button`,{type:`button`,className:`sm-dock-btn ${Oe?`is-on`:``}`,onClick:()=>{K(!1),ke(e=>!e)},title:`星点图例与快捷键说明`,children:`?`})]})]}),!pe&&Q&&(0,f.jsxs)(`aside`,{className:`sm-inspector`,children:[(0,f.jsxs)(`div`,{className:`sm-inspector-head`,children:[(0,f.jsxs)(`div`,{style:{display:`flex`,alignItems:`center`,justifyContent:`space-between`,gap:8},children:[(0,f.jsxs)(`div`,{className:`sm-inspector-kind`,style:{marginBottom:0},children:[Q.kind===`file`?Q.starRole===`core`?`★ 核心文件`:Q.starRole===`waste`?`旧版 / 冗余`:`普通文件`:`目录分组`,Q.roleLabel?` · ${Q.roleLabel}`:``]}),(0,f.jsx)(`button`,{type:`button`,className:`sm-btn sm-btn-xs`,onClick:()=>z(null),title:`关闭右侧面板`,children:`✕`})]}),(0,f.jsx)(`h3`,{className:`sm-inspector-title`,style:{marginTop:6},children:Q.displayTitle||Q.name}),(0,f.jsxs)(`div`,{className:`sm-inspector-path-row`,children:[(0,f.jsx)(`p`,{className:`sm-inspector-sub`,title:Q.absPath||Q.relPath,children:Q.relPath||Q.name}),(0,f.jsx)(`button`,{type:`button`,className:`sm-link-btn`,onClick:()=>{let e=Q.absPath||Q.relPath||Q.name;navigator.clipboard?.writeText(e),Y(`已复制文件路径`)},title:`复制绝对路径到剪贴板`,children:`复制`})]}),Q.kind===`file`&&(0,f.jsxs)(`div`,{className:`sm-inspector-meta`,children:[(0,f.jsx)(`span`,{children:ne(Q.size)}),Q.modTimeUnix>0&&(0,f.jsxs)(`span`,{children:[`更新于 `,L(Q.modTimeUnix)]}),Q.sector&&(0,f.jsx)(`span`,{children:Q.sector}),S===`ai`&&(0,f.jsx)(`button`,{type:`button`,className:`sm-link-btn`,onClick:()=>mt(Q.id),title:`切换到物理目录视图并高亮此文件`,children:`⌖ 定位到物理目录`})]})]}),(0,f.jsxs)(`div`,{className:`sm-inspector-body`,children:[Q.kind===`file`?H===Q.id?(0,f.jsx)(`button`,{type:`button`,className:`sm-btn sm-btn-active`,style:{width:`100%`},onClick:()=>U(null),children:`✕ 退出聚焦`}):(0,f.jsx)(`button`,{type:`button`,className:`sm-btn sm-btn-magic`,style:{width:`100%`},disabled:nt.length===0,onClick:()=>vt(Q.id),title:nt.length===0?`暂未检测到关联连线，可先点「生成 AI 星系」挖掘语义关联`:`隐藏所有无关节点和目录，仅展开此节点涉及的全部连线`,children:nt.length===0?`◎ 无连线`:`◎ 聚焦关系 (${nt.length})`}):S===`physical`?(0,f.jsx)(`button`,{type:`button`,className:`sm-btn sm-btn-primary`,disabled:O||M,onClick:()=>void dt(Q.id),children:M?`◌ 正在生成…`:`✦ 为此目录生成 AI 星系`}):null,(Q.summary||Q.roleReason||Q.evidence)&&(0,f.jsxs)(`div`,{className:`sm-section`,children:[(0,f.jsx)(`span`,{className:`sm-section-title`,children:`说明`}),(0,f.jsxs)(`div`,{className:`sm-box`,children:[Q.summary&&(0,f.jsx)(`div`,{children:Q.summary}),Q.roleReason&&(0,f.jsxs)(`div`,{style:{marginTop:Q.summary?6:0,color:`var(--sm-amber)`},children:[`判断依据：`,Q.roleReason]}),Q.evidence&&(0,f.jsxs)(`div`,{style:{marginTop:4,color:`var(--sm-text-muted)`,fontSize:11.5},children:[`原文摘录：`,Q.evidence]})]})]}),nt.length>0&&(0,f.jsxs)(`div`,{className:`sm-section`,children:[(0,f.jsxs)(`span`,{className:`sm-section-title`,children:[`关联的文件 (`,nt.length,`)`]}),(0,f.jsx)(`div`,{className:`sm-rel-list`,children:nt.map(e=>{let t=e.sourceId===Q.id,n=t?e.targetId:e.sourceId,r=Z.get(n);return r?(0,f.jsxs)(`button`,{type:`button`,className:`sm-rel-item`,onClick:()=>bt(r.id,!!H),children:[(0,f.jsxs)(`b`,{children:[t?`→ [${e.label}] `:`← [${e.label}] `,r.displayTitle||r.name]}),(0,f.jsx)(`small`,{children:e.reason})]},e.id):null})})]}),(Q.outline&&Q.outline.length>0||Q.excerpt)&&(0,f.jsxs)(`div`,{className:`sm-section`,children:[(0,f.jsx)(`span`,{className:`sm-section-title`,children:`内容预览`}),(0,f.jsxs)(`div`,{className:`sm-box sm-box-muted`,children:[Q.outline&&Q.outline.length>0&&(0,f.jsx)(`div`,{className:`sm-outline-list`,style:{marginBottom:Q.excerpt?8:0},children:Q.outline.slice(0,7).map((e,t)=>(0,f.jsxs)(`div`,{className:`sm-outline-item`,style:{paddingLeft:Math.max(0,(e.level-1)*10)},children:[`• `,e.title]},t))}),Q.excerpt&&(0,f.jsx)(`div`,{children:Q.excerpt})]})]}),Q.versions&&Q.versions.length>0&&(0,f.jsxs)(`div`,{className:`sm-section`,children:[(0,f.jsxs)(`span`,{className:`sm-section-title`,children:[`同系列旧版本 (`,Q.versions.length,`)`]}),(0,f.jsx)(`div`,{className:`sm-rel-list`,children:Q.versions.map(e=>(0,f.jsxs)(`div`,{className:`sm-box sm-box-muted`,children:[(0,f.jsx)(`b`,{style:{color:`var(--sm-text)`},children:e.name}),(0,f.jsx)(`div`,{style:{fontSize:11.5,marginTop:2},children:e.reason})]},e.nodeId))})]}),Q.kind===`file`&&(0,f.jsxs)(`div`,{className:`sm-section`,children:[(0,f.jsxs)(`div`,{style:{display:`flex`,alignItems:`center`,justifyContent:`space-between`,gap:8},children:[(0,f.jsx)(`span`,{className:`sm-section-title`,children:`文件分类`}),Q.pinState===`pinned`&&(0,f.jsx)(`button`,{type:`button`,className:`sm-link-btn`,onClick:()=>void ht({nodeId:Q.id,pinState:`none`},`已恢复系统自动判断`),children:`恢复自动判断`})]}),(0,f.jsxs)(`div`,{className:`sm-segmented`,children:[(0,f.jsx)(`button`,{type:`button`,className:Q.starRole===`core`?`is-active is-core`:``,onClick:()=>{Q.starRole!==`core`&&ht({nodeId:Q.id,starRole:`core`,roleReason:`你手动标记为核心文件`},`已实时标记为核心文件`)},children:Q.starRole===`core`?`✓ ★ 核心`:`★ 设为核心`}),(0,f.jsx)(`button`,{type:`button`,className:Q.starRole===`normal`?`is-active`:``,onClick:()=>{Q.starRole!==`normal`&&ht({nodeId:Q.id,starRole:`normal`,roleReason:`你手动设为普通文件`},`已实时改为普通文件`)},children:Q.starRole===`normal`?`✓ 普通`:`设为普通`}),(0,f.jsx)(`button`,{type:`button`,className:Q.starRole===`waste`?`is-active is-waste`:``,onClick:()=>{Q.starRole!==`waste`&&ht({nodeId:Q.id,starRole:`waste`,roleReason:`你手动归入旧版与冗余`},`已实时移入旧版与冗余`)},children:Q.starRole===`waste`?`✓ 冗余`:`移入冗余`})]})]}),(0,f.jsxs)(`div`,{className:`sm-section`,children:[(0,f.jsxs)(`button`,{type:`button`,className:`sm-note-toggle`,onClick:()=>je(e=>!e),children:[(0,f.jsx)(`span`,{children:`✎ 别名与备注`}),(0,f.jsx)(`span`,{children:Ae?`▾`:`▸`})]}),Ae&&(0,f.jsxs)(`div`,{className:`sm-field-row`,children:[(0,f.jsx)(`input`,{className:`sm-input`,value:He,onChange:e=>Ue(e.target.value),placeholder:`自定义标题`}),(0,f.jsx)(`textarea`,{className:`sm-textarea`,value:We,onChange:e=>Ge(e.target.value),placeholder:`添加备注`}),(0,f.jsx)(`button`,{type:`button`,className:`sm-btn`,onClick:()=>void ht({nodeId:Q.id,displayTitle:He,note:We},`备注已保存`),children:`保存备注`})]})]})]})]})]}):(0,f.jsxs)(`div`,{className:`sm-empty`,children:[(0,f.jsx)(`div`,{className:`sm-empty-code`,children:`TIANSHU`}),(0,f.jsx)(`h2`,{children:`天枢·星图`}),(0,f.jsx)(`p`,{children:`选择本地文件夹，展开物理目录与 AI 认知双星图`}),(0,f.jsx)(`button`,{type:`button`,className:`sm-btn sm-btn-primary sm-btn-lg`,disabled:w,onClick:()=>ut(),children:`⊞ 选择文件夹`}),o&&(o.recent??[]).length>0&&(0,f.jsx)(`div`,{className:`sm-quick-deck`,style:{maxWidth:640},children:(0,f.jsxs)(`div`,{className:`sm-quick-block`,children:[(0,f.jsx)(`div`,{className:`sm-quick-label`,children:`缓存存档`}),(0,f.jsx)(`div`,{className:`sm-quick-cards`,children:(o.recent??[]).slice(0,3).map(e=>(0,f.jsxs)(`button`,{type:`button`,className:`sm-quick-card`,title:e.path,onClick:()=>void ct(e.archiveId),children:[(0,f.jsxs)(`div`,{style:{display:`flex`,alignItems:`center`,justifyContent:`space-between`,gap:6},children:[(0,f.jsx)(`b`,{children:e.name}),(0,f.jsx)(`small`,{style:{color:`var(--sm-cyan)`,fontFamily:`ui-monospace, Consolas, monospace`},children:I(e.lastOpenedAt)})]}),(0,f.jsxs)(`small`,{children:[e.fileCount,` 个文件 · ★ `,e.coreCount,` 核心`]}),(0,f.jsx)(`small`,{style:{color:`var(--sm-text-dim)`,overflow:`hidden`,textOverflow:`ellipsis`,whiteSpace:`nowrap`},children:e.path})]},e.archiveId||`${e.path}-${e.lastOpenedAt}`))})]})})]}),w&&E&&(0,f.jsx)(`div`,{className:`sm-scan-overlay`,children:(0,f.jsxs)(`div`,{className:`sm-scan-card`,children:[(0,f.jsxs)(`div`,{className:`sm-scan-main`,children:[(0,f.jsxs)(`div`,{className:`sm-scan-radar`,children:[(0,f.jsx)(`div`,{className:`sm-scan-ring`}),(0,f.jsx)(`div`,{className:`sm-scan-sweep`}),(0,f.jsxs)(`div`,{className:`sm-scan-pct`,children:[E.percent,`%`]})]}),(0,f.jsxs)(`div`,{className:`sm-scan-info`,children:[(0,f.jsx)(`div`,{className:`sm-scan-code`,children:`正在扫描本地目录`}),(0,f.jsx)(`h3`,{children:E.message}),(0,f.jsx)(`div`,{className:`sm-scan-bar`,children:(0,f.jsx)(`i`,{style:{width:`${Math.max(4,E.percent)}%`}})}),(0,f.jsxs)(`div`,{className:`sm-scan-metrics`,children:[(0,f.jsxs)(`span`,{children:[`已扫描文件 `,(0,f.jsx)(`b`,{children:E.scannedFiles})]}),(0,f.jsxs)(`span`,{children:[`已扫描目录 `,(0,f.jsx)(`b`,{children:E.scannedDirs})]})]}),E.currentPath&&(0,f.jsx)(`div`,{className:`sm-scan-path`,title:E.currentPath,children:E.currentPath})]})]}),(0,f.jsx)(`div`,{className:`sm-scan-foot`,children:(0,f.jsx)(`button`,{type:`button`,className:`sm-btn sm-btn-xs`,onClick:()=>t.current?.abort(),children:`取消`})})]})}),M&&N&&(0,f.jsx)(`div`,{className:`sm-scan-overlay`,children:(0,f.jsxs)(`div`,{className:`sm-scan-card sm-ai-build-card`,children:[(0,f.jsxs)(`div`,{className:`sm-scan-main`,children:[(0,f.jsxs)(`div`,{className:`sm-scan-radar`,children:[(0,f.jsx)(`div`,{className:`sm-scan-ring`}),(0,f.jsx)(`div`,{className:`sm-scan-sweep`}),(0,f.jsxs)(`div`,{className:`sm-scan-pct`,children:[N.percent,`%`]})]}),(0,f.jsxs)(`div`,{className:`sm-scan-info`,children:[(0,f.jsxs)(`div`,{className:`sm-scan-code`,children:[`模型 · `,N.modelUsed||Ye]}),(0,f.jsx)(`h3`,{children:N.message}),(0,f.jsxs)(`div`,{className:`sm-ai-steps`,children:[(0,f.jsx)(`span`,{className:N.stage===`map`?`is-cur`:[`induct`,`assign`,`verify`,`relations`,`commit`,`done`].includes(N.stage)?`is-done`:``,children:`1. 精读`}),(0,f.jsx)(`span`,{className:N.stage===`induct`||N.stage===`assign`?`is-cur`:[`verify`,`relations`,`commit`,`done`].includes(N.stage)?`is-done`:``,children:`2. 归类`}),(0,f.jsx)(`span`,{className:N.stage===`verify`?`is-cur`:[`relations`,`commit`,`done`].includes(N.stage)?`is-done`:``,children:`3. 审计`}),(0,f.jsx)(`span`,{className:N.stage===`relations`||N.stage===`commit`?`is-cur`:N.stage===`done`?`is-done`:``,children:`4. 联系网`})]}),(0,f.jsx)(`div`,{className:`sm-scan-bar`,children:(0,f.jsx)(`i`,{style:{width:`${Math.max(4,N.percent)}%`}})}),(0,f.jsxs)(`div`,{className:`sm-scan-metrics`,children:[(0,f.jsxs)(`span`,{children:[`已理解文档 `,(0,f.jsxs)(`b`,{children:[N.completedFiles,` / `,N.totalFiles]})]}),N.currentGalaxy&&(0,f.jsxs)(`span`,{children:[`当前星系 `,(0,f.jsx)(`b`,{children:N.currentGalaxy})]})]})]})]}),(0,f.jsx)(`div`,{className:`sm-scan-foot`,children:(0,f.jsx)(`button`,{type:`button`,className:`sm-btn sm-btn-xs`,onClick:()=>n.current?.abort(),children:`取消`})})]})}),A&&(0,f.jsx)(`div`,{className:`sm-modal-mask`,onClick:()=>j(null),children:(0,f.jsxs)(`div`,{className:`sm-modal sm-plan-modal`,onClick:e=>e.stopPropagation(),children:[(0,f.jsxs)(`header`,{children:[(0,f.jsxs)(`span`,{children:[`✦ 生成 AI 认知星系 · `,A.branchName]}),(0,f.jsx)(`button`,{type:`button`,className:`sm-btn sm-btn-xs`,onClick:()=>j(null),children:`✕`})]}),(0,f.jsxs)(`div`,{className:`sm-plan-body`,children:[(0,f.jsxs)(`div`,{className:`sm-plan-grid`,children:[(0,f.jsxs)(`div`,{className:`sm-plan-stat`,children:[(0,f.jsx)(`span`,{children:`目录总文件`}),(0,f.jsx)(`b`,{children:A.totalFiles})]}),(0,f.jsxs)(`div`,{className:`sm-plan-stat`,children:[(0,f.jsx)(`span`,{children:`本次需精读`}),(0,f.jsx)(`b`,{children:A.needAnalyzeFiles}),(0,f.jsx)(`small`,{children:A.estimatedBatches>0?`约 ${A.estimatedBatches} 批`:`免重复读`})]}),(0,f.jsxs)(`div`,{className:`sm-plan-stat`,children:[(0,f.jsx)(`span`,{children:`本地缓存复用`}),(0,f.jsx)(`b`,{style:{color:`var(--sm-green)`},children:A.cachedFiles}),(0,f.jsx)(`small`,{children:`0 Token`})]}),(0,f.jsxs)(`div`,{className:`sm-plan-stat`,children:[(0,f.jsx)(`span`,{children:`仅元数据 / 大文档抽样`}),(0,f.jsxs)(`b`,{children:[A.binaryFiles,` / `,A.largeDocFiles]}),(0,f.jsx)(`small`,{children:`不全文传 AI`})]})]}),(0,f.jsxs)(`div`,{className:`sm-plan-tier is-${A.tier}`,children:[(0,f.jsx)(`b`,{children:A.tier===`green`?`✓ 范围适中，可直接生成`:A.tier===`yellow`?`⚠ 文件较多，耗时与 Token 消耗较高`:`✕ 超出单图精析上限，已拦截`}),(0,f.jsx)(`p`,{children:A.tierMessage})]}),(0,f.jsxs)(`div`,{className:`sm-plan-model-row`,children:[(0,f.jsxs)(`span`,{children:[`调用模型：`,(0,f.jsx)(`b`,{children:Ye})]}),(A.ignoredFiles??0)>0&&(0,f.jsxs)(`span`,{className:`sm-plan-ignored-note`,children:[`已忽略 `,A.ignoredFiles,` 个标记路径文件`,A.ignoredPaths&&A.ignoredPaths.length>0?`：${A.ignoredPaths.slice(0,4).join(`、`)}${A.ignoredPaths.length>4?`…`:``}`:``]})]})]}),(0,f.jsxs)(`footer`,{children:[(0,f.jsx)(`button`,{type:`button`,className:`sm-btn`,onClick:()=>j(null),children:`取消`}),A.tier!==`red`&&(0,f.jsx)(`button`,{type:`button`,className:`sm-btn ${A.tier===`yellow`?`sm-btn-warn`:`sm-btn-primary`}`,onClick:()=>void ft(A),children:A.tier===`yellow`?`继续生成`:`开始生成`})]})]})}),Fe&&(0,f.jsx)(`div`,{className:`sm-toast`,children:Fe}),c&&(0,f.jsx)(y,{initialPath:u,activeArchiveId:m?.workspaceId,places:o,onSelect:e=>void st(e),onOpenCached:e=>void ct(e),onClose:()=>l(!1)}),ae&&(0,f.jsx)(`div`,{className:`sm-modal-mask`,onClick:()=>oe(!1),children:(0,f.jsxs)(`div`,{className:`sm-modal`,onClick:e=>e.stopPropagation(),children:[(0,f.jsxs)(`header`,{children:[(0,f.jsxs)(`span`,{children:[`旧版与冗余 (`,et.length,`)`]}),(0,f.jsx)(`button`,{type:`button`,className:`sm-btn sm-btn-xs`,onClick:()=>oe(!1),children:`✕`})]}),(0,f.jsx)(`div`,{style:{padding:`10px 16px`,borderBottom:`1px solid var(--sm-border)`},children:(0,f.jsx)(`input`,{className:`sm-input`,style:{width:`100%`},value:se,onChange:e=>ce(e.target.value),placeholder:`搜索文件名、路径或原因…`})}),(0,f.jsx)(`div`,{className:`sm-waste-list`,children:et.filter(e=>{let t=se.trim().toLowerCase();return t?e.name.toLowerCase().includes(t)||e.relPath.toLowerCase().includes(t)||(e.roleReason||``).toLowerCase().includes(t):!0}).slice(0,120).map(e=>(0,f.jsxs)(`div`,{className:`sm-waste-row`,children:[(0,f.jsxs)(`div`,{className:`sm-waste-meta`,children:[(0,f.jsx)(`b`,{children:e.name}),(0,f.jsx)(`small`,{children:e.relPath}),(0,f.jsx)(`span`,{className:`sm-waste-reason`,children:e.roleReason||`临时或冗余文件`})]}),(0,f.jsxs)(`div`,{style:{display:`flex`,gap:6,flex:`none`},children:[(0,f.jsx)(`button`,{type:`button`,className:`sm-btn sm-btn-xs`,onClick:()=>{oe(!1),bt(e.id)},children:`定位`}),(0,f.jsx)(`button`,{type:`button`,className:`sm-btn sm-btn-xs sm-btn-primary`,onClick:()=>void ht({nodeId:e.id,starRole:`normal`,roleReason:`你手动移回正常文件`},`已把 ${e.name} 移回正常文件`),children:`移回正常`})]})]},e.id))})]})})]})]})}let z=`tianshuDsh`,B=`tianshu-dsh`,V={panel:`天枢·星图`},H={panel:`Tianshu StarMap`};function U({size:e=18}){return(0,f.jsxs)(`svg`,{width:e,height:e,viewBox:`0 0 24 24`,fill:`none`,stroke:`currentColor`,strokeWidth:`1.65`,strokeLinecap:`round`,strokeLinejoin:`round`,"aria-hidden":`true`,children:[(0,f.jsx)(`path`,{d:`M 12 2.8 A 9.2 9.2 0 0 1 20.6 8.8`,opacity:`0.55`}),(0,f.jsx)(`path`,{d:`M 12 21.2 A 9.2 9.2 0 0 1 3.4 15.2`,opacity:`0.55`}),(0,f.jsx)(`path`,{d:`M 20.8 14.5 A 9.2 9.2 0 0 1 15.8 20.4`,strokeDasharray:`1.8 2.4`,opacity:`0.45`}),(0,f.jsx)(`path`,{d:`M 6.2 6.8 L 10.1 10.3 M 17.8 7.6 L 13.9 10.4 M 13.6 13.7 L 17.4 17.2 M 10.2 13.8 L 6.8 17.4`,strokeWidth:`1.35`,opacity:`0.8`}),(0,f.jsx)(`circle`,{cx:`5.2`,cy:`5.8`,r:`1.4`,fill:`currentColor`,stroke:`none`}),(0,f.jsx)(`circle`,{cx:`18.8`,cy:`6.8`,r:`1.6`,fill:`currentColor`,stroke:`none`}),(0,f.jsx)(`circle`,{cx:`18.3`,cy:`18.1`,r:`1.4`,fill:`currentColor`,stroke:`none`}),(0,f.jsx)(`circle`,{cx:`5.8`,cy:`18.2`,r:`1.2`,fill:`currentColor`,stroke:`none`}),(0,f.jsx)(`path`,{d:`M 12 7.6 L 13.1 10.9 L 16.4 12 L 13.1 13.1 L 12 16.4 L 10.9 13.1 L 7.6 12 L 10.9 10.9 Z`,fill:`currentColor`,stroke:`none`})]})}let W=[`slots`,`locale`,`layout`];function ie(e){e.effect(()=>e.locale.register(z,{zh:V,en:H}),`tianshu-dsh: locale`),e.effect(()=>{let e=document.createElement(`style`);return e.dataset.tianshuDsh=`true`,e.textContent=`
.sm-root {
  /* Default: DSH Dark Charcoal Palette (zero neon cyan, zero garish orange!) */
  --sm-bg-shell: #18181b;
  --sm-bg-surface: #1e1f24;
  --sm-bg-elevated: #25262d;
  --sm-bg-subtle: rgba(255, 255, 255, 0.05);
  --sm-bg-hover: rgba(255, 255, 255, 0.09);
  --sm-border: rgba(255, 255, 255, 0.09);
  --sm-border-strong: rgba(255, 255, 255, 0.18);
  --sm-text: #f3f4f6;
  --sm-text-muted: #a1a1aa;
  --sm-text-dim: #71717a;

  /* Brand & Semantic Accents (DeepSeek Indigo-Blue + Champagne Astronomical Gold) */
  --sm-accent: #4d6bfe;
  --sm-accent-hover: #607bff;
  --sm-accent-soft: rgba(77, 107, 254, 0.15);
  --sm-accent-border: rgba(77, 107, 254, 0.45);
  --sm-cyan: #7cc4ff;
  --sm-amber: #e5bf6a;
  --sm-gold: #e5bf6a;
  --sm-green: #22c55e;
  --sm-danger: #f87171;

  /* Floating Dark-Glass Tokens (for overlays floating on top of the deep-space canvas) */
  --sm-glass-bg: rgba(22, 23, 29, 0.84);
  --sm-glass-bg-solid: rgba(24, 25, 31, 0.95);
  --sm-glass-border: rgba(255, 255, 255, 0.11);
  --sm-glass-text: #f3f4f6;
  --sm-glass-muted: #a1a1aa;
  --sm-glass-dim: #71717a;

  position: relative;
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  min-height: 0;
  overflow: hidden;
  color: var(--sm-text);
  background: var(--sm-bg-shell);
  color-scheme: dark;
  font-family: inherit;
  -webkit-font-smoothing: subpixel-antialiased;
  text-rendering: optimizeLegibility;
}

/* DSH Light Mode — Clean Native Neutral Paper Chrome + Embedded Deep-Space Observatory Canvas */
.sm-root[data-theme="light"] {
  --sm-bg-shell: #f6f7f9;
  --sm-bg-surface: #ffffff;
  --sm-bg-elevated: #ffffff;
  --sm-bg-subtle: rgba(15, 23, 42, 0.045);
  --sm-bg-hover: rgba(15, 23, 42, 0.08);
  --sm-border: #e5e7eb;
  --sm-border-strong: #d1d5db;
  --sm-text: #18181b;
  --sm-text-muted: #52525b;
  --sm-text-dim: #71717a;
  --sm-cyan: #3b59f5;
  --sm-amber: #b45309;
  --sm-gold: #b45309;
  --sm-green: #15803d;
  --sm-danger: #dc2626;
  --sm-accent-soft: rgba(77, 107, 254, 0.1);
  --sm-accent-border: rgba(77, 107, 254, 0.35);
  color-scheme: light;
}

.sm-root * {
  box-sizing: border-box;
  scrollbar-width: thin;
  scrollbar-color: rgba(148, 163, 184, 0.3) transparent;
}

.sm-root *::-webkit-scrollbar {
  width: 6px;
  height: 6px;
}

.sm-root *::-webkit-scrollbar-track {
  background: transparent;
}

.sm-root *::-webkit-scrollbar-thumb {
  background: rgba(148, 163, 184, 0.28);
  border-radius: 999px;
}

.sm-root *::-webkit-scrollbar-thumb:hover {
  background: rgba(148, 163, 184, 0.5);
}

.sm-root *::-webkit-scrollbar-corner {
  background: transparent;
}

/* Single Clean 46px Top Cockpit Bar */
.sm-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 46px;
  padding: 0 14px;
  gap: 10px;
  border-bottom: 1px solid var(--sm-border);
  background: var(--sm-bg-surface);
  flex: none;
  z-index: 20;
}

.sm-top-left {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  flex: 1;
}

.sm-top-right {
  display: flex;
  align-items: center;
  gap: 6px;
  flex: none;
}

.sm-brand {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 4px 6px;
  margin-left: -6px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  font-weight: 600;
  font-size: 13px;
  color: var(--sm-text);
  white-space: nowrap;
  cursor: default;
  transition: background 0.14s;
}

.sm-brand.is-clickable {
  cursor: pointer;
}

.sm-brand.is-clickable:hover {
  background: var(--sm-bg-hover);
}

.sm-sym {
  font-size: 12px;
  color: var(--sm-text-muted);
  line-height: 1;
}

.sm-brand-dot {
  width: 7px;
  height: 7px;
  border-radius: 2px;
  background: var(--sm-accent);
  box-shadow: 0 0 8px rgba(77, 107, 254, 0.45);
  transform: rotate(45deg);
}

.sm-input {
  flex: 1;
  min-width: 0;
  height: 32px;
  padding: 0 10px;
  border: 1px solid var(--sm-border);
  border-radius: 6px;
  color: var(--sm-text);
  background: var(--sm-bg-subtle);
  font-size: 12.5px;
  outline: none;
}

.sm-input:focus {
  border-color: var(--sm-accent);
  box-shadow: 0 0 0 2px var(--sm-accent-soft);
}

/* Unified Button System */
.sm-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  height: 30px;
  padding: 0 11px;
  border: 1px solid var(--sm-border);
  border-radius: 6px;
  color: var(--sm-text);
  background: var(--sm-bg-subtle);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
  flex-shrink: 0;
  transition: background 0.14s, border-color 0.14s, color 0.14s, box-shadow 0.14s;
}

.sm-btn:hover:not(:disabled) {
  border-color: var(--sm-border-strong);
  background: var(--sm-bg-hover);
}

.sm-btn:disabled {
  opacity: 0.42;
  cursor: not-allowed;
}

.sm-btn-primary {
  border-color: var(--sm-accent);
  color: #ffffff;
  background: var(--sm-accent);
  font-weight: 500;
}

.sm-btn-primary:hover:not(:disabled) {
  border-color: var(--sm-accent-hover);
  background: var(--sm-accent-hover);
  box-shadow: 0 4px 14px rgba(77, 107, 254, 0.32);
}

.sm-btn-magic {
  border-color: var(--sm-accent-border);
  color: var(--sm-text);
  background: var(--sm-accent-soft);
}

.sm-btn-magic:hover:not(:disabled) {
  border-color: var(--sm-accent);
  background: rgba(77, 107, 254, 0.22);
}

.sm-btn-active {
  border-color: var(--sm-accent);
  color: var(--sm-accent);
  background: var(--sm-accent-soft);
}

.sm-btn-lg {
  height: 38px;
  padding: 0 22px;
  font-size: 13px;
  border-radius: 8px;
}

.sm-btn-xs {
  height: 24px;
  padding: 0 8px;
  font-size: 11px;
  border-radius: 5px;
}

.sm-folder-trigger {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  height: 30px;
  max-width: 240px;
  padding: 0 10px;
  border: 1px solid var(--sm-border);
  border-radius: 6px;
  color: var(--sm-text);
  background: var(--sm-bg-subtle);
  font-size: 12px;
  cursor: pointer;
}

.sm-folder-trigger:hover:not(:disabled) {
  background: var(--sm-bg-hover);
  border-color: var(--sm-border-strong);
}

.sm-folder-trigger b {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 600;
}

.sm-folder-caret {
  color: var(--sm-text-dim);
  font-size: 11px;
}

.sm-top-crumbs {
  display: flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
  padding-left: 8px;
  border-left: 1px solid var(--sm-border);
}

.sm-top-count {
  font-size: 11px;
  color: var(--sm-text-dim);
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  white-space: nowrap;
  margin-left: 4px;
}

.sm-icon-btn {
  width: 24px;
  height: 24px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 1px solid var(--sm-border);
  border-radius: 5px;
  background: var(--sm-bg-subtle);
  color: var(--sm-text-muted);
  font-size: 12px;
  cursor: pointer;
  flex: none;
}

.sm-icon-btn:hover {
  border-color: var(--sm-border-strong);
  color: var(--sm-text);
  background: var(--sm-bg-hover);
}

.sm-scope-crumbs {
  display: flex;
  align-items: center;
  gap: 2px;
  min-width: 0;
  overflow: hidden;
}

.sm-scope-crumb-btn {
  max-width: 148px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  border: 0;
  background: transparent;
  color: var(--sm-text-muted);
  font-size: 12px;
  padding: 3px 6px;
  border-radius: 5px;
  cursor: pointer;
  flex-shrink: 1;
}

.sm-scope-crumb-btn:hover {
  color: var(--sm-text);
  background: var(--sm-bg-hover);
}

.sm-scope-crumb-btn.is-current {
  color: var(--sm-text);
  font-weight: 600;
  flex-shrink: 0;
  max-width: 185px;
}

.sm-crumb-sep {
  color: var(--sm-text-dim);
  font-size: 11px;
}

.sm-top-focus-pill {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  height: 30px;
  padding: 0 6px 0 10px;
  border: 1px solid rgba(229, 191, 106, 0.45);
  border-radius: 6px;
  background: rgba(229, 191, 106, 0.11);
  min-width: 0;
}

.sm-focus-tag {
  font-size: 11.5px;
  font-weight: 600;
  color: var(--sm-amber);
  white-space: nowrap;
}

.sm-focus-name {
  font-size: 12px;
  font-weight: 600;
  color: var(--sm-text);
  max-width: 190px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sm-mini-seg {
  display: inline-flex;
  border: 1px solid var(--sm-border);
  border-radius: 4px;
  overflow: hidden;
}

.sm-mini-seg button {
  height: 20px;
  padding: 0 7px;
  border: 0;
  background: transparent;
  color: var(--sm-text-muted);
  font-size: 10.5px;
  cursor: pointer;
}

.sm-mini-seg button.is-on {
  background: var(--sm-accent);
  color: #ffffff;
  font-weight: 600;
}

.sm-btn-ignored {
  border-color: rgba(248, 113, 113, 0.45);
  color: var(--sm-danger);
  background: rgba(248, 113, 113, 0.1);
}

.sm-btn-ignored:hover:not(:disabled) {
  border-color: rgba(248, 113, 113, 0.7);
  background: rgba(248, 113, 113, 0.16);
}

.sm-dir-row {
  display: flex;
  align-items: center;
  gap: 4px;
}

.sm-dir-row .sm-hud-link {
  flex: 1;
  min-width: 0;
}

.sm-dir-row.is-ignored .sm-hud-link span {
  opacity: 0.65;
  text-decoration: line-through;
}

.sm-dir-ignore-btn {
  flex: none;
  height: 24px;
  padding: 0 7px;
  border: 1px solid rgba(148, 163, 184, 0.22);
  border-radius: 5px;
  background: transparent;
  color: var(--sm-glass-muted);
  font-size: 11px;
  cursor: pointer;
  opacity: 0.78;
  transition: opacity 0.12s, background 0.12s, border-color 0.12s, color 0.12s;
}

.sm-dir-row:hover .sm-dir-ignore-btn {
  opacity: 1;
}

.sm-dir-ignore-btn:hover {
  border-color: rgba(148, 163, 184, 0.45);
  background: rgba(148, 163, 184, 0.14);
  color: var(--sm-glass-text);
}

.sm-dir-ignore-btn.is-on {
  opacity: 1;
  border-color: rgba(220, 38, 38, 0.45);
  background: rgba(220, 38, 38, 0.12);
  color: var(--sm-danger);
  font-size: 11px;
  font-weight: 500;
  padding: 0 6px;
}

.sm-plan-ignored-note {
  font-size: 11.5px;
  color: var(--sm-danger);
}

/* Dual Star-Map Mode Switcher (Physical vs AI Galaxy) */
.sm-mode-switch {
  display: inline-flex;
  align-items: center;
  padding: 2px;
  border: 1px solid var(--sm-border);
  border-radius: 7px;
  background: var(--sm-bg-subtle);
  flex: none;
}

.sm-mode-switch button {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 24px;
  padding: 0 10px;
  border: 0;
  border-radius: 5px;
  background: transparent;
  color: var(--sm-text-muted);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
  transition: background 0.14s, color 0.14s;
}

.sm-mode-switch button:hover {
  color: var(--sm-text);
}

.sm-mode-switch button.is-on {
  background: var(--sm-bg-elevated);
  color: var(--sm-text);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.16);
}

.sm-mode-switch button.is-on.is-ai {
  background: var(--sm-accent-soft);
  color: var(--sm-accent);
}

.sm-mode-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--sm-amber);
  box-shadow: 0 0 6px rgba(229, 191, 106, 0.7);
}

.sm-ai-scope-bar {
  position: absolute;
  top: 14px;
  left: 50%;
  transform: translateX(-50%);
  max-width: min(720px, calc(100% - 340px));
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: 7px 14px;
  border: 1px solid var(--sm-accent-border);
  border-radius: 9px;
  background: var(--sm-overlay-bg);
  backdrop-filter: blur(12px);
  z-index: 15;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.2);
}

.sm-ai-scope-main {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.sm-ai-scope-badge {
  font-size: 11px;
  font-weight: 600;
  color: var(--sm-accent);
  white-space: nowrap;
}

.sm-ai-scope-main b {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--sm-text);
  white-space: nowrap;
}

.sm-ai-scope-desc {
  font-size: 12px;
  color: var(--sm-text-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sm-ai-scope-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: none;
  font-size: 11px;
  color: var(--sm-text-dim);
  white-space: nowrap;
}

.sm-scope-select {
  height: 24px;
  padding: 0 6px;
  border: 1px solid var(--sm-border);
  border-radius: 5px;
  background: var(--sm-bg-subtle);
  color: var(--sm-text);
  font-size: 11.5px;
}

/* Pre-flight Plan Modal & 3-Stage Build Progress */
.sm-plan-modal {
  width: min(520px, 92vw);
}

.sm-plan-body {
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.sm-plan-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.sm-plan-stat {
  padding: 10px 12px;
  border: 1px solid var(--sm-border);
  border-radius: 8px;
  background: var(--sm-bg-subtle);
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.sm-plan-stat span {
  font-size: 11px;
  color: var(--sm-text-dim);
}

.sm-plan-stat b {
  font-size: 18px;
  font-weight: 600;
  color: var(--sm-text);
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
}

.sm-plan-stat small {
  font-size: 11px;
  color: var(--sm-text-muted);
}

.sm-plan-tier {
  padding: 11px 13px;
  border-radius: 8px;
  border: 1px solid var(--sm-border);
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.sm-plan-tier b {
  font-size: 12.5px;
  font-weight: 600;
}

.sm-plan-tier p {
  margin: 0;
  font-size: 12px;
  line-height: 1.5;
  color: var(--sm-text-muted);
}

.sm-plan-tier.is-green {
  border-color: rgba(52, 211, 153, 0.38);
  background: rgba(52, 211, 153, 0.08);
}

.sm-plan-tier.is-green b {
  color: var(--sm-green);
}

.sm-plan-tier.is-yellow {
  border-color: rgba(229, 191, 106, 0.48);
  background: rgba(229, 191, 106, 0.1);
}

.sm-plan-tier.is-yellow b {
  color: var(--sm-amber);
}

.sm-plan-tier.is-red {
  border-color: rgba(248, 113, 113, 0.45);
  background: rgba(248, 113, 113, 0.1);
}

.sm-plan-tier.is-red b {
  color: var(--sm-danger);
}

.sm-plan-model-row {
  display: flex;
  flex-direction: column;
  gap: 3px;
  font-size: 12px;
  color: var(--sm-text-muted);
}

.sm-plan-model-row b {
  color: var(--sm-text);
  font-weight: 500;
}

.sm-plan-model-row small {
  font-size: 11px;
  color: var(--sm-text-dim);
}

.sm-btn-warn {
  border-color: rgba(229, 191, 106, 0.65);
  background: #d99b26;
  color: #111216;
  font-weight: 600;
}

.sm-btn-warn:hover:not(:disabled) {
  background: #e5ad3b;
}

.sm-ai-build-card {
  width: min(560px, 92vw);
}

.sm-ai-steps {
  display: flex;
  align-items: center;
  flex-wrap: nowrap;
  gap: 6px;
  margin: 2px 0 4px;
}

.sm-ai-steps span {
  font-size: 11px;
  color: var(--sm-text-dim);
  padding: 2px 9px;
  border-radius: 99px;
  border: 1px solid var(--sm-border);
  white-space: nowrap;
  flex: none;
}

.sm-ai-steps span.is-cur {
  border-color: var(--sm-accent);
  background: var(--sm-accent-soft);
  color: var(--sm-accent);
  font-weight: 600;
}

.sm-ai-steps span.is-done {
  border-color: rgba(52, 211, 153, 0.4);
  color: var(--sm-green);
}

/* Topbar View & Model Popover */
.sm-split-btn {
  display: inline-flex;
  align-items: center;
}

.sm-split-main {
  border-top-right-radius: 0;
  border-bottom-right-radius: 0;
  padding-right: 9px;
}

.sm-split-caret {
  border-top-left-radius: 0;
  border-bottom-left-radius: 0;
  border-left: 1px solid rgba(255, 255, 255, 0.24);
  padding: 0 7px;
  font-size: 11px;
}

.sm-status-trigger {
  gap: 7px;
  max-width: 240px;
}

.sm-status-trigger > span:nth-child(2) {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sm-status-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--sm-text-dim);
  flex: none;
}

.sm-status-dot.is-online {
  background: var(--sm-green);
  box-shadow: 0 0 6px rgba(52, 211, 153, 0.55);
}

.sm-model-popover {
  width: 276px;
  padding: 10px;
  gap: 8px;
}

.sm-model-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 2px;
}

.sm-model-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
  max-height: 290px;
  overflow-y: auto;
}

.sm-model-item {
  width: 100%;
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 7px 8px;
  border: 1px solid transparent;
  border-radius: 7px;
  background: transparent;
  color: var(--sm-text);
  text-align: left;
  cursor: pointer;
  transition: background 0.12s, border-color 0.12s;
}

.sm-model-item:hover {
  background: var(--sm-bg-hover);
}

.sm-model-item.is-on {
  border-color: var(--sm-accent-border);
  background: var(--sm-accent-soft);
}

.sm-model-check {
  width: 14px;
  flex: none;
  font-size: 12px;
  font-weight: 600;
  color: var(--sm-accent);
  line-height: 1.3;
}

.sm-model-body {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  flex: 1;
}

.sm-model-body b {
  font-size: 12px;
  font-weight: 500;
  color: var(--sm-text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sm-model-body small {
  font-size: 11px;
  color: var(--sm-text-dim);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sm-model-empty {
  padding: 12px 8px;
  font-size: 12px;
  color: var(--sm-text-dim);
  text-align: center;
}

.sm-popover-anchor {
  position: relative;
}

.sm-popover {
  position: absolute;
  top: calc(100% + 8px);
  right: 0;
  width: 248px;
  padding: 12px;
  border: 1px solid var(--sm-border);
  border-radius: 10px;
  background: var(--sm-bg-elevated);
  box-shadow: 0 16px 40px rgba(0, 0, 0, 0.28);
  display: flex;
  flex-direction: column;
  gap: 12px;
  z-index: 50;
}

.sm-pop-sec {
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.sm-pop-title {
  font-size: 11px;
  font-weight: 600;
  color: var(--sm-text-dim);
}

.sm-pop-check {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12.5px;
  color: var(--sm-text);
  cursor: pointer;
  user-select: none;
}

.sm-pop-check input {
  accent-color: var(--sm-accent);
}

.sm-pop-foot {
  display: flex;
  align-items: center;
  gap: 6px;
  padding-top: 9px;
  border-top: 1px solid var(--sm-border);
  font-size: 11px;
  color: var(--sm-text-dim);
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
}

.sm-pop-foot i,
.sm-status-text i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--sm-text-dim);
  flex: none;
}

.sm-pop-foot i.is-online,
.sm-status-text i.is-online {
  background: var(--sm-green);
  box-shadow: 0 0 6px rgba(34, 197, 94, 0.6);
}

.sm-status-text {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  color: var(--sm-text-dim);
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  white-space: nowrap;
}

.sm-hud-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}

.sm-hud-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 8px;
  border: 1px solid var(--sm-border);
  border-radius: 5px;
  background: transparent;
  color: var(--sm-text-dim);
  font-size: 11px;
  cursor: pointer;
}

.sm-hud-chip.is-on {
  color: var(--sm-text);
  border-color: var(--sm-border-strong);
  background: var(--sm-bg-subtle);
}

.sm-hud-chip i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
}

/* Main Stage & Embedded Deep-Space Observatory Viewport */
.sm-stage {
  position: relative;
  flex: 1;
  min-height: 0;
  display: flex;
  overflow: hidden;
  background: var(--sm-bg-shell);
}

/* When Light Mode uses the optional Dark Space canvas, give it a refined 8px observatory frame */
.sm-root[data-theme="light"][data-canvas-theme="dark"]:not(.is-zen) .sm-stage {
  padding: 8px;
  gap: 8px;
}

.sm-canvas-area {
  position: relative;
  flex: 1;
  min-width: 0;
  height: 100%;
  overflow: hidden;
  background: #08090e;
}

.sm-root[data-canvas-theme="light"] .sm-canvas-area {
  background: #f3f6fb;
}

.sm-root[data-theme="light"][data-canvas-theme="dark"]:not(.is-zen) .sm-canvas-area {
  border-radius: 10px;
  border: 1px solid rgba(15, 23, 42, 0.12);
  box-shadow: 0 6px 24px rgba(15, 23, 42, 0.08);
}

.sm-canvas-wrap {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
}

.sm-canvas {
  display: block;
  width: 100%;
  height: 100%;
  cursor: grab;
}

.sm-canvas:active {
  cursor: grabbing;
}

.sm-canvas[data-mode="select"] {
  cursor: crosshair;
}

/* Floating Overlays INSIDE the Deep-Space Canvas (always sleek dark obsidian glass!) */
.sm-nav {
  position: absolute;
  top: 14px;
  left: 14px;
  width: 248px;
  max-height: calc(100% - 88px);
  display: flex;
  flex-direction: column;
  border: 1px solid var(--sm-glass-border);
  border-radius: 10px;
  background: var(--sm-glass-bg);
  backdrop-filter: blur(16px);
  box-shadow: 0 14px 36px rgba(0, 0, 0, 0.45);
  color: var(--sm-glass-text);
  overflow: hidden;
  z-index: 12;
}

.sm-nav-tabs {
  display: flex;
  align-items: stretch;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  background: rgba(255, 255, 255, 0.02);
}

.sm-nav-tab {
  flex: 1;
  height: 34px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  border: 0;
  border-bottom: 2px solid transparent;
  background: transparent;
  color: var(--sm-glass-muted);
  font-size: 11.5px;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
}

.sm-nav-tab em {
  font-style: normal;
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 11px;
  opacity: 0.78;
}

.sm-nav-tab:hover {
  color: #ffffff;
  background: rgba(255, 255, 255, 0.05);
}

.sm-nav-tab.is-on {
  color: #8cb4ff;
  border-bottom-color: #4d6bfe;
  font-weight: 600;
}

.sm-nav-tab.is-on.is-core {
  color: #e8c678;
  border-bottom-color: #e8c678;
}

.sm-nav-collapse {
  width: 28px;
  border: 0;
  border-left: 1px solid rgba(255, 255, 255, 0.08);
  background: transparent;
  color: var(--sm-glass-dim);
  font-size: 15px;
  cursor: pointer;
}

.sm-nav-collapse:hover {
  color: #ffffff;
  background: rgba(255, 255, 255, 0.06);
}

.sm-nav-search {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 9px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  background: rgba(255, 255, 255, 0.02);
}

.sm-nav-search-icon {
  font-size: 13px;
  color: var(--sm-glass-dim);
  line-height: 1;
  flex: none;
}

.sm-nav-search input {
  flex: 1;
  min-width: 0;
  height: 24px;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--sm-glass-text);
  font-size: 12px;
  outline: none;
}

.sm-nav-search input::placeholder {
  color: var(--sm-glass-dim);
}

.sm-nav-search-clear {
  border: 0;
  background: transparent;
  color: var(--sm-glass-dim);
  font-size: 11px;
  cursor: pointer;
  padding: 2px 4px;
}

.sm-nav-search-clear:hover {
  color: var(--sm-glass-text);
}

.sm-kbd {
  flex: none;
  padding: 1px 5px;
  border: 1px solid rgba(148, 163, 184, 0.25);
  border-radius: 4px;
  background: rgba(148, 163, 184, 0.08);
  color: var(--sm-glass-dim);
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 10.5px;
  line-height: 1.4;
}

.sm-nav-scope-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 0 2px 4px;
  font-size: 11px;
  color: var(--sm-glass-muted);
}

.sm-nav-body {
  flex: 1;
  min-height: 0;
  padding: 9px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.sm-nav-foot {
  flex: none;
  padding: 8px 9px;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
  background: rgba(255, 255, 255, 0.02);
}

.sm-root[data-canvas-theme="light"] .sm-nav-foot {
  border-top-color: #e5e7eb;
  background: rgba(248, 250, 252, 0.78);
}

.sm-nav .sm-btn:not(.sm-btn-primary) {
  color: var(--sm-glass-text);
  background: rgba(255, 255, 255, 0.06);
  border-color: rgba(255, 255, 255, 0.12);
}

.sm-nav .sm-btn:not(.sm-btn-primary):hover {
  background: rgba(255, 255, 255, 0.12);
}

.sm-hud-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.sm-nav-item {
  display: flex;
  align-items: flex-start;
  gap: 7px;
  width: 100%;
  padding: 7px 8px;
  border: 1px solid rgba(255, 255, 255, 0.07);
  border-radius: 7px;
  background: rgba(255, 255, 255, 0.03);
  color: var(--sm-glass-text);
  cursor: pointer;
  text-align: left;
  transition: background 0.12s, border-color 0.12s;
}

.sm-nav-item:hover,
.sm-nav-item.is-active {
  border-color: rgba(232, 198, 120, 0.48);
  background: rgba(232, 198, 120, 0.1);
}

.sm-nav-star {
  color: #e8c678;
  font-size: 11px;
  line-height: 1.45;
  flex: none;
}

.sm-nav-item-text {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.sm-nav-item-text b {
  font-size: 12px;
  font-weight: 500;
  color: #f3f4f6;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sm-nav-item-text small {
  font-size: 11px;
  color: var(--sm-glass-dim);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sm-hud-link {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 6px 8px;
  border: 1px solid rgba(255, 255, 255, 0.06);
  border-radius: 6px;
  background: rgba(255, 255, 255, 0.03);
  color: var(--sm-glass-text);
  font-size: 12px;
  cursor: pointer;
  text-align: left;
}

.sm-hud-link:hover,
.sm-hud-link.is-active {
  border-color: rgba(77, 107, 254, 0.55);
  background: rgba(77, 107, 254, 0.14);
}

.sm-hud-link i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  flex: none;
}

.sm-hud-link-text {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 1px;
}

.sm-hud-link span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sm-hud-link-text small {
  font-size: 11px;
  color: var(--sm-glass-dim);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sm-hud-link b {
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 11px;
  color: var(--sm-glass-muted);
  flex: none;
}

.sm-hud-waste-item {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 6px 8px;
  border: 1px solid rgba(255, 255, 255, 0.06);
  border-radius: 6px;
  background: rgba(255, 255, 255, 0.025);
  color: var(--sm-glass-muted);
  font-size: 11.5px;
  cursor: pointer;
  text-align: left;
}

.sm-hud-waste-item:hover {
  border-color: rgba(255, 255, 255, 0.22);
  color: #ffffff;
}

.sm-hud-waste-item span,
.sm-hud-waste-item small {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sm-hud-waste-item small {
  font-size: 11px;
  color: var(--sm-glass-dim);
}

.sm-hud-empty {
  font-size: 11.5px;
  color: var(--sm-glass-dim);
  padding: 6px 4px;
}

.sm-nav-pill {
  position: absolute;
  top: 14px;
  left: 14px;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 32px;
  padding: 0 12px;
  border: 1px solid var(--sm-glass-border);
  border-radius: 999px;
  background: var(--sm-glass-bg);
  backdrop-filter: blur(14px);
  color: var(--sm-glass-text);
  font-size: 12px;
  cursor: pointer;
  z-index: 12;
}

.sm-nav-pill:hover {
  border-color: rgba(255, 255, 255, 0.25);
}

.sm-nav-pill em {
  font-style: normal;
  color: #e8c678;
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 11px;
}

.sm-nav-pill small {
  color: var(--sm-glass-muted);
  font-size: 11px;
}

/* Bottom-Right Compact Map Tool Dock */
.sm-dock {
  position: absolute;
  right: 14px;
  bottom: 14px;
  display: flex;
  align-items: center;
  gap: 6px;
  z-index: 16;
}

.sm-dock-group {
  display: inline-flex;
  border: 1px solid var(--sm-glass-border);
  border-radius: 7px;
  overflow: hidden;
  background: var(--sm-glass-bg);
  backdrop-filter: blur(14px);
}

.sm-dock-group .sm-dock-btn {
  border: 0;
  border-radius: 0;
  border-right: 1px solid rgba(255, 255, 255, 0.08);
}

.sm-dock-group .sm-dock-btn:last-child {
  border-right: 0;
}

.sm-dock-btn {
  height: 30px;
  padding: 0 10px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  border: 1px solid var(--sm-glass-border);
  border-radius: 7px;
  background: var(--sm-glass-bg);
  backdrop-filter: blur(14px);
  color: var(--sm-glass-muted);
  font-size: 11.5px;
  cursor: pointer;
  white-space: nowrap;
}

.sm-dock-btn:hover {
  color: #ffffff;
  border-color: rgba(255, 255, 255, 0.24);
  background: rgba(255, 255, 255, 0.1);
}

.sm-dock-btn.is-on {
  color: #ffffff;
  border-color: rgba(77, 107, 254, 0.65);
  background: rgba(77, 107, 254, 0.28);
  font-weight: 500;
}

.sm-legend-pop {
  position: absolute;
  right: 0;
  bottom: calc(100% + 8px);
  width: 264px;
  padding: 12px 14px;
  border: 1px solid var(--sm-glass-border);
  border-radius: 10px;
  background: var(--sm-glass-bg-solid);
  backdrop-filter: blur(16px);
  box-shadow: 0 16px 38px rgba(0, 0, 0, 0.55);
  color: var(--sm-glass-text);
  display: flex;
  flex-direction: column;
  gap: 9px;
}

.sm-legend-pop .sm-pop-title {
  color: var(--sm-glass-muted);
}

.sm-legend-dots {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px;
  font-size: 11.5px;
  color: var(--sm-glass-text);
}

.sm-legend-dots span {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.sm-legend-dots i {
  width: 7px;
  height: 7px;
  border-radius: 2px;
  transform: rotate(45deg);
  display: inline-block;
}

.sm-legend-tips {
  margin: 0;
  padding: 8px 0 0 14px;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 11px;
  line-height: 1.45;
  color: var(--sm-glass-muted);
}

.sm-legend-tips b {
  color: #ffffff;
  font-weight: 500;
}

.sm-dock-icon {
  width: 28px;
  padding: 0;
  font-size: 14px;
  font-weight: 500;
}

.sm-dock-zoom {
  min-width: 48px;
  padding: 0 7px;
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 11.5px;
}

/* On-Demand Bottom Context Bar (anchored left so it NEVER collides with bottom-right dock!) */
.sm-context-bar {
  position: absolute;
  left: 14px;
  bottom: 14px;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 10px;
  border: 1px solid var(--sm-glass-border);
  border-radius: 9px;
  background: var(--sm-glass-bg-solid);
  backdrop-filter: blur(16px);
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.45);
  color: var(--sm-glass-text);
  z-index: 20;
}

.sm-context-bar .sm-btn:not(.sm-btn-primary) {
  color: var(--sm-glass-text);
  background: rgba(255, 255, 255, 0.07);
  border-color: rgba(255, 255, 255, 0.14);
}

.sm-context-count {
  font-size: 12px;
  color: #8cb4ff;
  font-weight: 600;
  padding: 0 4px;
}

/* AI Report Floating Card */
.sm-ai-report {
  position: absolute;
  top: 16px;
  left: 50%;
  transform: translateX(-50%);
  width: min(460px, calc(100% - 40px));
  padding: 12px 14px;
  border: 1px solid rgba(77, 107, 254, 0.45);
  border-radius: 10px;
  background: var(--sm-glass-bg-solid);
  backdrop-filter: blur(16px);
  box-shadow: 0 14px 38px rgba(0, 0, 0, 0.55);
  color: var(--sm-glass-text);
  z-index: 25;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.sm-ai-report .sm-btn {
  color: var(--sm-glass-text);
  background: rgba(255, 255, 255, 0.08);
  border-color: rgba(255, 255, 255, 0.14);
}

.sm-ai-report-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 13px;
  color: #e8c678;
}

.sm-ai-report-summary {
  margin: 0;
  font-size: 12px;
  line-height: 1.55;
  color: var(--sm-glass-text);
}

.sm-ai-report-tags {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
  font-size: 11px;
  color: var(--sm-glass-muted);
}

.sm-ai-report-tags em {
  font-style: normal;
  padding: 2px 7px;
  border-radius: 4px;
  border: 1px solid rgba(77, 107, 254, 0.4);
  background: rgba(77, 107, 254, 0.16);
  color: #a5c0ff;
}

.sm-ai-report-meta {
  font-size: 10.5px;
  color: var(--sm-glass-dim);
  line-height: 1.5;
}

/* Zen Exit Pill */
.sm-zen-exit {
  position: absolute;
  top: 16px;
  right: 18px;
  height: 28px;
  padding: 0 12px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  border-radius: 999px;
  background: rgba(16, 17, 22, 0.52);
  color: rgba(243, 244, 246, 0.72);
  font-size: 11.5px;
  cursor: pointer;
  backdrop-filter: blur(10px);
  z-index: 30;
  transition: border-color 0.2s, color 0.2s, background 0.2s;
}

.sm-zen-exit:hover {
  border-color: rgba(255, 255, 255, 0.45);
  color: #ffffff;
  background: rgba(24, 25, 31, 0.9);
}

/* Right Native Inspector Drawer (adapts cleanly to BOTH DSH Light & Dark!) */
.sm-inspector {
  width: 332px;
  flex: none;
  height: 100%;
  border-left: 1px solid var(--sm-border);
  background: var(--sm-bg-surface);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  z-index: 8;
}

.sm-root[data-theme="light"][data-canvas-theme="dark"]:not(.is-zen) .sm-inspector {
  border: 1px solid var(--sm-border);
  border-radius: 10px;
}

.sm-inspector-head {
  padding: 14px 16px 12px;
  border-bottom: 1px solid var(--sm-border);
}

.sm-inspector-kind {
  font-size: 11px;
  font-weight: 600;
  color: var(--sm-accent);
}

.sm-inspector-title {
  margin: 0;
  font-size: 14.5px;
  font-weight: 600;
  line-height: 1.35;
  color: var(--sm-text);
  word-break: break-word;
}

.sm-inspector-path-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
  margin-top: 4px;
}

.sm-inspector-sub {
  margin: 0;
  font-size: 11.5px;
  color: var(--sm-text-dim);
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  word-break: break-all;
  flex: 1;
}

.sm-inspector-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 10px;
  margin-top: 8px;
  font-size: 11.5px;
  color: var(--sm-text-muted);
}

.sm-inspector-meta > span {
  padding: 1px 6px;
  border-radius: 4px;
  background: var(--sm-bg-subtle);
  border: 1px solid var(--sm-border);
}

.sm-inspector-body {
  flex: 1;
  overflow-y: auto;
  padding: 14px 16px 24px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.sm-section {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.sm-section-title {
  font-size: 11.5px;
  font-weight: 600;
  color: var(--sm-text-muted);
}

.sm-box {
  padding: 10px 11px;
  border: 1px solid var(--sm-border);
  border-radius: 7px;
  background: var(--sm-bg-subtle);
  font-size: 12px;
  line-height: 1.55;
  color: var(--sm-text);
}

.sm-box-muted {
  color: var(--sm-text-muted);
}

.sm-outline-list,
.sm-rel-list {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.sm-outline-item {
  font-size: 12px;
  color: var(--sm-text-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.sm-rel-item {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 7px 10px;
  border: 1px solid var(--sm-border);
  border-radius: 7px;
  background: var(--sm-bg-subtle);
  cursor: pointer;
  text-align: left;
  color: inherit;
}

.sm-rel-item:hover {
  border-color: var(--sm-accent);
  background: var(--sm-accent-soft);
}

.sm-rel-item b {
  font-size: 12px;
  color: var(--sm-text);
}

.sm-rel-item small {
  font-size: 11px;
  color: var(--sm-text-muted);
}

.sm-action-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px;
}

.sm-segmented {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  border: 1px solid var(--sm-border);
  border-radius: 7px;
  overflow: hidden;
  background: var(--sm-bg-subtle);
}

.sm-segmented button {
  height: 30px;
  border: 0;
  border-right: 1px solid var(--sm-border);
  background: transparent;
  color: var(--sm-text-muted);
  font-size: 11.5px;
  font-weight: 500;
  cursor: pointer;
}

.sm-segmented button:last-child {
  border-right: 0;
}

.sm-segmented button:hover {
  color: var(--sm-text);
  background: var(--sm-bg-hover);
}

.sm-segmented button.is-active {
  color: #ffffff;
  background: var(--sm-accent);
  font-weight: 600;
}

.sm-segmented button.is-active.is-core {
  color: #1c1607;
  background: #e8c678;
}

.sm-segmented button.is-active.is-waste {
  color: #ffffff;
  background: #64748b;
}

.sm-note-toggle {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  padding: 8px 10px;
  border: 1px dashed var(--sm-border-strong);
  border-radius: 7px;
  background: transparent;
  color: var(--sm-text-muted);
  font-size: 11.5px;
  cursor: pointer;
}

.sm-note-toggle:hover {
  border-color: var(--sm-accent);
  color: var(--sm-text);
}

.sm-link-btn {
  border: 0;
  padding: 0;
  background: transparent;
  color: var(--sm-accent);
  font-size: 11px;
  cursor: pointer;
  text-decoration: underline;
  text-underline-offset: 2px;
}

.sm-field-row {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.sm-textarea {
  width: 100%;
  min-height: 56px;
  padding: 7px 9px;
  border: 1px solid var(--sm-border);
  border-radius: 6px;
  background: var(--sm-bg-subtle);
  color: var(--sm-text);
  font-size: 12px;
  font-family: inherit;
  resize: vertical;
  outline: none;
}

.sm-textarea:focus {
  border-color: var(--sm-accent);
}

/* Landing Page (Native Clean DSH Empty State) */
.sm-empty {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  text-align: center;
  padding: 28px;
  color: var(--sm-text-muted);
  background: var(--sm-bg-shell);
}

.sm-empty-code {
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 11px;
  letter-spacing: 0.18em;
  color: var(--sm-accent);
  font-weight: 600;
}

.sm-empty h2 {
  margin: 0;
  font-size: 20px;
  font-weight: 600;
  color: var(--sm-text);
}

.sm-empty p {
  margin: 0;
  max-width: 440px;
  font-size: 13px;
  line-height: 1.6;
}

.sm-quick-deck {
  width: min(640px, 100%);
  margin-top: 14px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  text-align: left;
}

.sm-quick-block {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.sm-quick-label {
  font-size: 11.5px;
  font-weight: 600;
  color: var(--sm-text-dim);
}

.sm-quick-cards {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(185px, 1fr));
  gap: 10px;
}

.sm-quick-card {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 11px 13px;
  border: 1px solid var(--sm-border);
  border-radius: 9px;
  background: var(--sm-bg-surface);
  color: var(--sm-text);
  cursor: pointer;
  text-align: left;
  transition: border-color 0.14s, box-shadow 0.14s, transform 0.14s;
}

.sm-quick-card:hover {
  border-color: var(--sm-accent);
  box-shadow: 0 6px 20px rgba(77, 107, 254, 0.12);
  transform: translateY(-1px);
}

.sm-quick-card b {
  font-size: 13px;
  font-weight: 600;
  color: var(--sm-text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sm-quick-card small {
  font-size: 11px;
  color: var(--sm-text-muted);
}

/* Live Radar Scan Progress Overlay */
.sm-scan-overlay {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(10, 12, 18, 0.62);
  backdrop-filter: blur(8px);
  z-index: 35;
  padding: 20px;
}

.sm-scan-card {
  width: min(520px, 100%);
  display: flex;
  flex-direction: column;
  border: 1px solid var(--sm-border-strong);
  border-radius: 12px;
  background: var(--sm-bg-elevated);
  box-shadow: 0 20px 50px rgba(0, 0, 0, 0.42);
  overflow: hidden;
}

.sm-scan-main {
  display: grid;
  grid-template-columns: 92px minmax(0, 1fr);
  align-items: center;
  gap: 18px;
  padding: 20px 22px 18px;
}

.sm-scan-foot {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  padding: 10px 18px;
  border-top: 1px solid var(--sm-border);
  background: var(--sm-bg-surface);
}

.sm-scan-radar {
  position: relative;
  width: 88px;
  height: 88px;
  display: grid;
  place-items: center;
}

.sm-scan-ring {
  position: absolute;
  inset: 0;
  border: 2px solid rgba(77, 107, 254, 0.18);
  border-top-color: var(--sm-accent);
  border-radius: 50%;
  animation: sm-spin 1.6s linear infinite;
}

.sm-scan-sweep {
  position: absolute;
  inset: 8px;
  border-radius: 50%;
  background: conic-gradient(from 0deg, rgba(77, 107, 254, 0.32) 0deg, transparent 85deg, transparent 360deg);
  animation: sm-spin 1.8s linear infinite;
}

.sm-scan-pct {
  position: relative;
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 18px;
  font-weight: 700;
  color: var(--sm-accent);
}

@keyframes sm-spin {
  to {
    transform: rotate(360deg);
  }
}

.sm-scan-info {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.sm-scan-code {
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 10.5px;
  letter-spacing: 0.1em;
  color: var(--sm-accent);
}

.sm-scan-info h3 {
  margin: 0;
  font-size: 14.5px;
  font-weight: 600;
  color: var(--sm-text);
}

.sm-scan-bar {
  width: 100%;
  height: 4px;
  border-radius: 999px;
  background: var(--sm-bg-hover);
  overflow: hidden;
}

.sm-scan-bar i {
  display: block;
  height: 100%;
  background: linear-gradient(90deg, var(--sm-accent), #8cb4ff);
  transition: width 0.18s ease-out;
}

.sm-scan-metrics {
  display: flex;
  gap: 16px;
  font-size: 11.5px;
  color: var(--sm-text-muted);
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
}

.sm-scan-metrics b {
  color: var(--sm-text);
}

.sm-scan-path {
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 11px;
  color: var(--sm-text-dim);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* Toast & Native Modals */
.sm-toast {
  position: absolute;
  top: 14px;
  left: 50%;
  transform: translateX(-50%);
  padding: 8px 14px;
  border: 1px solid var(--sm-border-strong);
  border-radius: 8px;
  background: var(--sm-bg-elevated);
  color: var(--sm-text);
  font-size: 12px;
  box-shadow: 0 12px 30px rgba(0, 0, 0, 0.32);
  z-index: 35;
}

.sm-modal-mask {
  position: absolute;
  inset: 0;
  background: rgba(9, 10, 15, 0.58);
  backdrop-filter: blur(4px);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 40;
  padding: 20px;
}

.sm-modal,
.sm-picker {
  display: flex;
  flex-direction: column;
  border: 1px solid var(--sm-border-strong);
  border-radius: 12px;
  background: var(--sm-bg-elevated);
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.42);
  overflow: hidden;
}

.sm-modal {
  width: min(680px, 100%);
  max-height: 82%;
}

.sm-modal header,
.sm-picker-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 16px;
  border-bottom: 1px solid var(--sm-border);
  background: var(--sm-bg-surface);
  font-weight: 600;
  font-size: 13.5px;
  color: var(--sm-text);
}

.sm-modal pre {
  margin: 0;
  padding: 14px 16px;
  overflow: auto;
  white-space: pre-wrap;
  word-break: break-word;
  font-size: 12px;
  line-height: 1.6;
  color: var(--sm-text);
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
}

.sm-modal footer {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  padding: 10px 16px;
  border-top: 1px solid var(--sm-border);
  background: var(--sm-bg-surface);
}

.sm-picker-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 16px;
  border-top: 1px solid var(--sm-border);
  background: var(--sm-bg-surface);
}

.sm-picker {
  width: min(780px, 95%);
  height: min(540px, 84vh);
}

.sm-picker-title {
  display: flex;
  align-items: center;
  gap: 8px;
}

.sm-picker-body {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: 205px minmax(0, 1fr);
}

.sm-picker-side {
  border-right: 1px solid var(--sm-border);
  padding: 12px 10px;
  overflow-y: auto;
  background: var(--sm-bg-shell);
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.sm-picker-group {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.sm-picker-group-label {
  padding: 0 8px 4px;
  font-size: 11px;
  font-weight: 600;
  color: var(--sm-text-dim);
}

.sm-picker-side-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  width: 100%;
  padding: 6px 8px;
  border: 1px solid transparent;
  border-radius: 6px;
  background: transparent;
  color: var(--sm-text-muted);
  font-size: 12px;
  cursor: pointer;
  text-align: left;
}

.sm-picker-side-item span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sm-picker-side-item small {
  font-size: 10.5px;
  color: var(--sm-text-dim);
  flex: none;
}

.sm-picker-side-item:hover,
.sm-picker-side-item.is-active {
  color: var(--sm-text);
  background: var(--sm-accent-soft);
  border-color: var(--sm-accent-border);
}

.sm-picker-main {
  min-width: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: var(--sm-bg-surface);
}

.sm-picker-nav {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 9px 12px;
  border-bottom: 1px solid var(--sm-border);
}

.sm-picker-error {
  padding: 8px 12px;
  color: var(--sm-danger);
  font-size: 12px;
  background: rgba(248, 113, 113, 0.1);
}

.sm-picker-list {
  flex: 1;
  overflow-y: auto;
  padding: 8px 10px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.sm-picker-empty {
  margin: auto;
  color: var(--sm-text-dim);
  font-size: 12.5px;
  text-align: center;
  padding: 24px;
}

.sm-picker-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 7px 10px;
  border: 1px solid transparent;
  border-radius: 6px;
  color: var(--sm-text);
  cursor: pointer;
  user-select: none;
}

.sm-picker-row:hover {
  background: var(--sm-bg-subtle);
}

.sm-picker-row.is-selected {
  background: var(--sm-accent-soft);
  border-color: var(--sm-accent-border);
}

.sm-picker-row-name {
  font-size: 12.5px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sm-picker-current {
  flex: 1;
  min-width: 0;
  font-size: 11.5px;
  color: var(--sm-text-muted);
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sm-waste-list {
  flex: 1;
  overflow-y: auto;
  padding: 10px 16px;
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.sm-waste-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 9px 12px;
  border: 1px solid var(--sm-border);
  border-radius: 7px;
  background: var(--sm-bg-subtle);
}

.sm-waste-meta {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.sm-waste-meta b {
  font-size: 12.5px;
  color: var(--sm-text);
}

.sm-waste-meta small {
  font-size: 11px;
  color: var(--sm-text-dim);
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sm-waste-reason {
  font-size: 11px;
  color: var(--sm-amber);
}

/* Light-Mode Celestial Atlas Floating Glass Overlays (crisp translucent white!) */
.sm-root[data-canvas-theme="light"] {
  --sm-glass-bg: rgba(255, 255, 255, 0.86);
  --sm-glass-bg-solid: rgba(255, 255, 255, 0.96);
  --sm-glass-border: rgba(15, 23, 42, 0.11);
  --sm-glass-text: #18181b;
  --sm-glass-muted: #52525b;
  --sm-glass-dim: #71717a;
}

.sm-root[data-canvas-theme="light"] .sm-nav {
  box-shadow: 0 10px 28px rgba(15, 23, 42, 0.08);
}

.sm-picker-hint {
  font-size: 11.5px;
  color: var(--sm-text-dim);
  white-space: nowrap;
}

.sm-root[data-canvas-theme="light"] .sm-nav-search {
  border-bottom-color: #e5e7eb;
  background: rgba(248, 250, 252, 0.65);
}

.sm-root[data-canvas-theme="light"] .sm-nav-tabs {
  border-bottom-color: #e5e7eb;
  background: rgba(248, 250, 252, 0.72);
}

.sm-root[data-canvas-theme="light"] .sm-nav-tab:hover {
  color: #18181b;
  background: rgba(15, 23, 42, 0.04);
}

.sm-root[data-canvas-theme="light"] .sm-nav-tab.is-on {
  color: #3b59f5;
  border-bottom-color: #4d6bfe;
}

.sm-root[data-canvas-theme="light"] .sm-nav-tab.is-on.is-core {
  color: #b45309;
  border-bottom-color: #d97706;
}

.sm-root[data-canvas-theme="light"] .sm-nav-collapse {
  border-left-color: #e5e7eb;
}

.sm-root[data-canvas-theme="light"] .sm-nav-collapse:hover {
  color: #18181b;
  background: rgba(15, 23, 42, 0.05);
}

.sm-root[data-canvas-theme="light"] .sm-nav-item {
  border-color: rgba(15, 23, 42, 0.08);
  background: rgba(248, 250, 252, 0.75);
}

.sm-root[data-canvas-theme="light"] .sm-nav-item:hover,
.sm-root[data-canvas-theme="light"] .sm-nav-item.is-active {
  border-color: rgba(217, 119, 6, 0.45);
  background: rgba(245, 158, 11, 0.1);
}

.sm-root[data-canvas-theme="light"] .sm-nav-star {
  color: #d97706;
}

.sm-root[data-canvas-theme="light"] .sm-nav-item-text b {
  color: #18181b;
}

.sm-root[data-canvas-theme="light"] .sm-hud-link {
  border-color: rgba(15, 23, 42, 0.08);
  background: rgba(248, 250, 252, 0.75);
}

.sm-root[data-canvas-theme="light"] .sm-hud-link:hover {
  border-color: rgba(77, 107, 254, 0.45);
  background: rgba(77, 107, 254, 0.08);
}

.sm-root[data-canvas-theme="light"] .sm-hud-waste-item {
  border-color: rgba(15, 23, 42, 0.08);
  background: rgba(248, 250, 252, 0.75);
}

.sm-root[data-canvas-theme="light"] .sm-hud-waste-item:hover {
  color: #18181b;
  border-color: rgba(15, 23, 42, 0.22);
}

.sm-root[data-canvas-theme="light"] .sm-nav .sm-btn:not(.sm-btn-primary),
.sm-root[data-canvas-theme="light"] .sm-context-bar .sm-btn:not(.sm-btn-primary),
.sm-root[data-canvas-theme="light"] .sm-ai-report .sm-btn {
  color: #18181b;
  background: rgba(15, 23, 42, 0.045);
  border-color: rgba(15, 23, 42, 0.12);
}

.sm-root[data-canvas-theme="light"] .sm-nav-pill {
  box-shadow: 0 6px 20px rgba(15, 23, 42, 0.08);
}

.sm-root[data-canvas-theme="light"] .sm-nav-pill em {
  color: #d97706;
}

.sm-root[data-canvas-theme="light"] .sm-dock-group {
  box-shadow: 0 6px 20px rgba(15, 23, 42, 0.08);
}

.sm-root[data-canvas-theme="light"] .sm-dock-group .sm-dock-btn {
  border-right-color: rgba(15, 23, 42, 0.08);
}

.sm-root[data-canvas-theme="light"] .sm-dock-btn:hover {
  color: #18181b;
  border-color: rgba(15, 23, 42, 0.24);
  background: rgba(255, 255, 255, 0.98);
}

.sm-root[data-canvas-theme="light"] .sm-dock-btn.is-on {
  color: #ffffff;
  border-color: #4d6bfe;
  background: #4d6bfe;
}

.sm-root[data-canvas-theme="light"] .sm-legend-pop {
  box-shadow: 0 14px 36px rgba(15, 23, 42, 0.14);
}

.sm-root[data-canvas-theme="light"] .sm-legend-tips {
  border-top-color: #e5e7eb;
}

.sm-root[data-canvas-theme="light"] .sm-legend-tips b {
  color: #18181b;
}

.sm-root[data-canvas-theme="light"] .sm-context-bar {
  box-shadow: 0 12px 32px rgba(15, 23, 42, 0.12);
}

.sm-root[data-canvas-theme="light"] .sm-context-count {
  color: #3b59f5;
}

.sm-root[data-canvas-theme="light"] .sm-ai-report {
  box-shadow: 0 12px 32px rgba(15, 23, 42, 0.12);
}

.sm-root[data-canvas-theme="light"] .sm-ai-report-head {
  color: #b45309;
}

.sm-root[data-canvas-theme="light"] .sm-ai-report-tags em {
  color: #3b59f5;
  background: rgba(77, 107, 254, 0.1);
}

.sm-root[data-canvas-theme="light"] .sm-zen-exit {
  border-color: rgba(15, 23, 42, 0.16);
  background: rgba(255, 255, 255, 0.85);
  color: #3f3f46;
}

.sm-root[data-canvas-theme="light"] .sm-zen-exit:hover {
  border-color: rgba(15, 23, 42, 0.35);
  color: #18181b;
  background: #ffffff;
}
`,document.head.append(e),()=>e.remove()},`tianshu-dsh: styles`);let t=e.locale.bind(z);e.slots.inject(`main`,()=>e.slots.register({name:`main`,key:B,locale:z,inject:()=>({})},()=>(0,f.jsx)(p,{children:(0,f.jsx)(R,{})}))),e.slots.inject(`sidebar.panellist`,()=>e.slots.register({name:`sidebar.panellist`,id:B,order:25,label:()=>t(`panel`),locale:z},U))}return n.apply=ie,n.inject=W,t.exports}});