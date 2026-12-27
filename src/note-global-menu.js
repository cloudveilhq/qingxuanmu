// Organize existing commands without changing their handlers or editor state.
(()=>{
 const root=el('app-popover');
 const hidden=document.createElement('div');hidden.hidden=true;for(const n of root.querySelectorAll('[data-clipboard],#group,#ungroup,#delete-selection'))hidden.append(n);
 const existing={};for(const id of ['board-rename','board-export','board-export-png','board-export-document','board-reopen','board-import','mindmap-menu','board-export-mindmap','desktop-tags-entry','settings'])existing[id]=el(id);
 const unit=el('canvas-unit'),unitLabel=unit.parentElement;root.replaceChildren(hidden);
 function submenu(label,id){const p=NoteMenus.submenu(NoteMenus.group(root,label),label);p.id=id;p.classList.add('global-command-menu');p.previousElementSibling.setAttribute('aria-controls',id);p.previousElementSibling.onpointerenter=null;p.previousElementSibling.onpointerdown=e=>e.preventDefault();return p;}
 function command(host,label,fn,id){const b=NoteMenus.item(host,label,fn);if(id)b.id=id;return b;}
 function old(host,id){const b=existing[id];host.append(b);b.addEventListener('click',()=>NoteMenus.close(root));return b;}
 const board=submenu('画布','global-board-menu');command(board,'新建画布',()=>el('board-new').click());old(board,'board-reopen');old(board,'board-rename');const close=command(board,'关闭当前标签',()=>NoteUI.closeTab(activeId));old(board,'board-import');old(board,'board-export');old(board,'board-export-png');old(board,'board-export-document');

 hidden.append(unitLabel);const viewMenu=submenu('视图','global-view-menu');for(const [label,id] of [['查看全部内容','home'],['放大','zoom-in'],['缩小','zoom-out'],['原尺寸 100%','zoom-reset']])command(viewMenu,label,()=>{if(id==='zoom-reset'){window.NoteView.manualNavigation();view.zoom=1;applyView();changed();}else el(id).click();});
 const history=submenu('编辑','global-edit-menu');for(const [label,id] of [['选择工具','select'],['撤销','undo'],['重做','redo']])command(history,label,()=>id==='select'?setTool('select'):el(id).click());const windowMenu=submenu('窗口','global-window-menu');for(const [label,id] of [['最大化／还原','maximize'],['收起','hide'],['关闭…','close']])command(windowMenu,label,()=>el(id).click());
 const map=submenu('思维导图','global-map-menu');const child=command(map,'创建子节点',()=>NoteMindMap.create([...selected][0]));const sibling=command(map,'创建同级节点',()=>NoteMindMap.create([...selected][0],true));const settings=command(map,'节点设置…',()=>NoteUI.expandAt());const expand=command(map,'展开整张导图',()=>NoteMindMap.expandMap());old(map,'mindmap-menu');old(map,'board-export-mindmap');
 old(root,'desktop-tags-entry');old(root,'settings');
 const help=document.createElement('dialog');help.className='global-help';help.setAttribute('aria-labelledby','help-title');help.innerHTML=window.HelpCopy;document.body.append(help);help.querySelectorAll('[data-help=close]').forEach(button=>button.onclick=()=>help.close());help.querySelector('[data-help=replay]').onclick=()=>{help.close();window.NoteGuide?.replay();};help.addEventListener('keydown',event=>{if(event.key!=='Escape')return;event.preventDefault();event.stopPropagation();help.close();},true);help.addEventListener('click',event=>{const link=event.target.closest('a[href^="#"]');if(!link||!help.contains(link))return;const target=help.querySelector(link.getAttribute('href'));if(!target)return;event.preventDefault();target.scrollIntoView({block:'start'});});command(root,'帮助与操作速查…',()=>help.showModal(),'global-help');command(root,'退出轻悬幕',()=>window.noteApi.quit(),'global-quit');
 const body=help.querySelector('.help-body');
 for(const heading of [...body.querySelectorAll(':scope > h3')]){const section=document.createElement('section');section.className='help-card';body.insertBefore(section,heading);let node=heading;while(node){const next=node.nextElementSibling;section.append(node);if(!next||next.matches('h3'))break;node=next;}}
 const toc=[...help.querySelectorAll('.help-toc a')];
 function currentSection(id){for(const link of toc)link.classList.toggle('is-current',link.hash==='#'+id);}
 currentSection('help-s1');
 help.querySelector('.help-toc').addEventListener('click',event=>{const link=event.target.closest('a');if(link)currentSection(link.hash.slice(1));});
 body.addEventListener('scroll',()=>{const top=body.getBoundingClientRect().top;const headings=[...body.querySelectorAll('h3')].filter(h=>!h.closest('.help-card').hidden);const current=headings.find(h=>h.getBoundingClientRect().bottom>=top)||headings.at(-1);if(current)currentSection(current.id);},{passive:true});
 const search=document.createElement('input');search.type='search';search.className='help-search';search.placeholder='搜索操作';search.setAttribute('aria-label','搜索操作');help.querySelector('h2').after(search);const empty=document.createElement('p');empty.className='help-empty';empty.hidden=true;empty.textContent='没有找到相关操作';help.querySelector('.help-body').prepend(empty);
 function clearMarks(root){for(const mark of [...root.querySelectorAll('mark')]){const text=document.createTextNode(mark.textContent);mark.replaceWith(text);text.parentNode.normalize();}}
 function highlight(node,query){const hits=[];const walker=document.createTreeWalker(node,NodeFilter.SHOW_TEXT);while(walker.nextNode())if(walker.currentNode.nodeValue.includes(query))hits.push(walker.currentNode);for(const text of hits){const value=text.nodeValue,frag=document.createDocumentFragment();let i=0;while(i<value.length){const at=value.indexOf(query,i);if(at<0){frag.append(value.slice(i));break;}if(at>i)frag.append(value.slice(i,at));const mark=document.createElement('mark');mark.textContent=query;frag.append(mark);i=at+query.length;}text.replaceWith(frag);}}
 search.addEventListener('input',()=>{
  const q=search.value.trim();clearMarks(body);
  for(const li of body.querySelectorAll('li'))li.hidden=!!q&&!li.textContent.includes(q);
  for(const keys of body.querySelectorAll('.help-keys'))keys.hidden=!!q&&!keys.textContent.includes(q);
  for(const section of body.querySelectorAll('.help-card')){section.hidden=!!q&&![...section.querySelectorAll('li,.help-keys')].some(n=>!n.hidden);if(q&&!section.hidden)highlight(section,q);}
  empty.hidden=!q||[...body.querySelectorAll('.help-card')].some(n=>!n.hidden);
  body.scrollTop=0;
 });

 NoteMenus.decorate(root);
 root.addEventListener('beforetoggle',event=>{if(event.newState!=='open')return;const ids=[...selected],b=ids.length===1?blocks.find(x=>x.id===ids[0]):null,found=b&&NoteMindMap.member(b.id);for(const n of [child,sibling,settings,expand,existing['mindmap-menu'],existing['board-export-mindmap']])n.title='请先选中适用的文字或导图节点';child.disabled=locked||!b;sibling.disabled=locked||!found||found.node.parentId===null;settings.disabled=locked||!found;expand.disabled=locked||!found;existing['mindmap-menu'].disabled=locked||!found;existing['board-export-mindmap'].disabled=locked||!found;close.disabled=locked||NoteUI.empty;});
})();
