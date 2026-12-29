/* Account controls for the authenticated RADAR terminal. */
(() => {
  'use strict';
  const base = ['localhost','127.0.0.1'].includes(location.hostname)
    ? '' : 'https://radar.72-56-38-62.sslip.io';
  let account=null, data=null, failure=false, queue=Promise.resolve(), busy=false;
  const esc = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  async function request(body) {
    const response=await fetch(base+'/api/profile',{method:body?'POST':'GET',cache:'no-store',
      headers:{Authorization:'tma '+(tg?.initData||''),...(body?{'Content-Type':'application/json'}:{})},
      ...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(20000)});
    if(!response.ok)throw Object.assign(Error('profile_failed'),{status:response.status});
    return response.json();
  }
  async function load(){
    failure=false;
    try{data=await request();state.favorites=new Set(data.favorites);}
    catch(e){failure=true;}
    if(state.page==='profile'&&!state.sheet)render(false);
  }
  function save(body){
    const task=queue.then(()=>request(body)).then(result=>{
      data=result;state.favorites=new Set(data.favorites);return result;
    });
    queue=task.catch(()=>{});
    return task;
  }
  window.addEventListener('radar:session',e=>{
    account=e.detail;
    if(account?.user)load();
  });
  window.addEventListener('radar:opened',e=>{
    if(!(account?.subscription||account?.free_access)||!data)return;
    save({op:'recent',id:e.detail}).catch(()=>{});
  });
  const planName = id => ({1:'VIP 1 · Start',2:'VIP 2 · Pro',3:'VIP 3 · Elite'}[id]||'MVP');
  const originalProfile=profile;
  profile=function(){
    if(!account)return originalProfile();
    const user=account.user, full=[user.first_name,user.last_name].filter(Boolean).join(' ')||'Пользователь Telegram';
    let photo='';
    try{const u=new URL(user.photo_url);if(u.protocol==='https:')photo=u.href;}catch(e){}
    const avatar=photo?'<img class="profile-avatar" alt="" style="object-fit:cover" src="'+esc(photo)+'">':
      '<div class="profile-avatar">'+esc(full.slice(0,1).toUpperCase())+'</div>';
    const access=account.is_admin?'Администратор':account.free_access?'Бесплатный доступ':planName(account.subscription);
    return header()+pageHead('Профиль','Аккаунт и настройки терминала.')+
      '<div class="card row">'+avatar+'<div class="grow"><h3>'+esc(full)+'</h3><div class="small muted">'+
      (user.username?'@'+esc(user.username)+' · ':'')+'Telegram подтверждён</div></div></div>'+
      sec('Подписка')+'<div class="card plan-panel"><div class="row between"><h3>'+esc(access)+'</h3>'+
      tag('Активен','green')+'</div><p class="small muted" style="margin:8px 0 14px">'+
      (account.is_admin?'Административный доступ':account.free_access?'Все возможности открыты · подписка не требуется':'MVP-доступ без оплаты · срок окончания не задан')+
      (data?.access&&!account.is_admin&&!account.free_access?'<br>Активирован '+fmtDay(data.access.activated_at*1000):'')+
      '</p>'+action('Возможности доступа','profileAccess','secondary')+
      (!account.is_admin&&!account.free_access?action('Изменить тариф MVP','sheet:subscription','secondary'):'')+'</div>'+
      sec('Мой терминал')+'<div class="card settings-list">'+
      setting('bookmark','Избранное',data?data.favorites.length+' сохранено':'Загрузка','profileList:favorites')+
      setting('clock','Недавние просмотры','Последние открытые сигналы','profileList:recent')+
      setting('bell','Уведомления',data?([data.preferences.signals,data.preferences.updates,data.preferences.digest].some(Boolean)?'Есть включённые уведомления':'Все уведомления выключены'):'Настройки доставки','profileNotifications')+
      setting('theme','Оформление',state.theme==='dark'?'Тёмная тема':'Светлая тема','profileTheme')+'</div>'+
      sec('Поддержка')+'<div class="card settings-list">'+
      setting('support','Помощь','Ответы и обращение','profileHelp')+
      setting('clock','История доступа','Активации и смены тарифа','profileHistory')+'</div>'+
      (failure?'<div class="note">Не удалось загрузить настройки. '+action('Повторить','profileRetry','secondary')+'</div>':'');
  };
  function accessSheet(){
    openSheet('profileAccess',titleSheet('Возможности доступа')+
      '<div class="card"><h3>'+esc(account.is_admin?'Администратор':account.free_access?'Бесплатный доступ':planName(account.subscription))+'</h3>'+
      '<p class="small muted" style="margin-top:8px">MVP-доступ без оплаты. Продление пока недоступно.</p></div>'+
      '<div class="stack" style="margin-top:12px">'+['Просмотр сигналов и уровней','Графики MEXC','Сопровождение и статистика','Уведомления о новых сигналах',
      account.is_admin||account.free_access||account.subscription===3?'Полный архив':account.subscription===2?'Архив за 7 дней':'Архив за 24 часа'].map(t=>'<div class="rule row">'+ic('check')+'<span>'+t+'</span></div>').join('')+'</div>',
      action('История доступа','profileHistory','secondary')+action('Закрыть','close'));
  }
  subscriptionSheet=function(){
    openSheet('subscription',titleSheet('Тариф MVP')+
      '<p class="small muted" style="margin-bottom:12px">Тарифы отличаются глубиной архива сигналов. В период MVP смена тарифа бесплатна.</p>'+
      planCards(state.plan),action('Применить тариф','activate'));
  };
  function historySheet(){
    if(!data)return unavailable();
    const rows=data.history.map(h=>'<div class="payment-line"><b>'+esc(planName(h.plan))+'</b><span class="small muted">'+fmtDay(h.at*1000)+'</span></div>').join('');
    openSheet('profileHistory',titleSheet('История доступа')+'<div class="card">'+(rows||'<p class="muted">Записей пока нет.</p>')+'</div>',action('Закрыть','close'));
  }
  function unavailable(){
    openSheet('profileError',titleSheet('Настройки')+'<div class="note">Не удалось загрузить данные профиля.</div>',
      action('Повторить','profileRetry')+action('Закрыть','close','secondary'));
  }
  function listSheet(kind){
    if(!data)return unavailable();
    const ids=data[kind]||[], title=kind==='favorites'?'Избранное':'Недавние просмотры';
    const rows=ids.map(id=>{
      const s=getSignal(id);
      return '<button class="setting" data-action="engineDetail:'+id.slice(7)+'"><span class="grow"><b>'+
        esc(s?s.coin+'/USDT · '+s.side:id)+'</b><span class="setting-sub">'+(s?esc(s.tf):'Сигнал недоступен')+'</span></span>'+ic('chevron','arrow')+'</button>';
    }).join('');
    openSheet('profileList',titleSheet(title)+(rows?'<div class="card settings-list">'+rows+'</div>':
      '<div class="card empty">'+ic('bookmark')+'<h3>Пока пусто</h3><p class="small muted">'+
      (kind==='favorites'?'Сохраните сигнал в его карточке.':'Откройте карточку сигнала, чтобы она появилась здесь.')+'</p></div>'),
      (kind==='recent'&&ids.length?action('Очистить','profileClearRecent','secondary'):'')+action('Закрыть','close'));
  }
  let draft=null;
  function notificationsSheet(){
    if(!data)return unavailable();
    if(state.sheet!=='profileNotifications')draft={...data.preferences};
    const opts=(key,values)=>values.map(([v,label])=>option(label,'profilePref:'+key+':'+v,draft[key]===v)).join('');
    openSheet('profileNotifications',titleSheet('Уведомления')+
      '<p class="small muted">Новые сигналы доставляются в личный чат после запуска бота.</p>'+
      '<div class="card settings-list" style="margin:12px 0">'+
      [['signals','Новые сигналы','Публикации движка'],['updates','Сопровождение','Цели, стоп и закрытие'],['digest','Дневной отчёт','Сводка по всем направлениям за сутки UTC']].map(([key,title,sub])=>
        '<button class="setting" data-action="profileToggle:'+key+'" aria-pressed="'+draft[key]+'"><span class="grow"><b>'+title+'</b><span class="setting-sub">'+sub+'</span></span><span class="toggle '+(draft[key]?'on':'')+'"></span></button>').join('')+'</div>'+
      '<div class="group-label">Направление</div><div class="stack">'+opts('sides',[['all','Все'],['LONG','Лонг'],['SHORT','Шорт']])+'</div>'+
      '<div class="group-label">Таймфрейм</div><div class="stack">'+opts('timeframe',[['all','Все'],['15m','15 минут']])+'</div>'+
      '<p class="small muted" style="margin-top:12px">'+
      (data.telegram?.status==='started'?'Бот запускался. Последняя отметка · '+fmtDay(data.telegram.at*1000):
        data.telegram?.status==='blocked'?'Telegram отклонил доставку. Откройте бота и нажмите /start.':'Запуск бота пока не подтверждён.')+
      ' <a class="textbtn" href="https://t.me/tradingaiii_bot" target="_blank" rel="noopener">Открыть бота</a></p>',
      action('Сохранить','profileSavePrefs'));
  }
  function themeOptions(){
    const auto=localStorage.getItem('radar-theme-mode')==='auto';
    openSheet('profileTheme',titleSheet('Оформление')+'<div class="stack">'+
      option('Как в Telegram','profileThemeMode:auto',auto)+
      option('Тёмная тема','profileThemeMode:dark',!auto&&state.theme==='dark')+
      option('Светлая тема','profileThemeMode:light',!auto&&state.theme==='light')+'</div>',action('Готово','close'));
  }
  function helpSheet(){
    openSheet('profileHelp',titleSheet('Помощь')+
      '<div class="stack"><div class="rule"><h3>Как работают сигналы?</h3><p class="small muted">Движок публикует уровни и события сопровождения. RADAR не открывает сделки на бирже.</p></div>'+
      '<div class="rule"><h3>Почему нет уведомлений?</h3><p class="small muted">Начните диалог с ботом и проверьте настройки доставки в профиле.</p></div>'+
      '<div class="rule"><h3>Что означает MVP?</h3><p class="small muted">Доступ активируется бесплатно. Оплата пока не подключена.</p></div></div>',
      action('Написать в поддержку','profileSupport')+action('Закрыть','close','secondary'));
  }
  function supportForm(){
    openSheet('profileSupport',titleSheet('Обращение в поддержку')+
      '<label for="support-message" class="small">Опишите проблему</label>'+
      '<textarea id="support-message" rows="5" maxlength="2000" style="display:block;width:100%;margin-top:8px;padding:12px;border:1px solid var(--line);border-radius:12px;background:var(--panel2);color:var(--text);font:inherit"></textarea>'+
      '<p id="support-status" role="status" class="small muted">Вместе с сообщением будет передан ваш Telegram ID.</p>',
      action('Отправить','profileSendSupport'));
  }
  const previousAction=handleAction;
  handleAction=function(name){
    const [cmd,v,k]=name.split(':');
    switch(cmd){
      case 'profileRetry': load();return;
      case 'profileAccess':accessSheet();return;
      case 'profileHistory':historySheet();return;
      case 'profileList':listSheet(v);return;
      case 'profileClearRecent':
        openSheet('profileClearRecent',titleSheet('Очистить просмотры?')+
          '<p class="small muted">История просмотров будет удалена с сервера.</p>',
          action('Очистить','profileConfirmClear')+action('Отмена','close','secondary'));return;
      case 'profileConfirmClear':
        if(busy)return;busy=true;
        save({op:'clearRecent'}).then(()=>{toast('История очищена');closeSheet();})
          .catch(()=>toast('Не удалось очистить историю')).finally(()=>busy=false);return;
      case 'profileNotifications':notificationsSheet();return;
      case 'profileToggle':draft[v]=!draft[v];notificationsSheet();return;
      case 'profilePref':draft[v]=k;notificationsSheet();return;
      case 'profileSavePrefs':
        if(busy)return;busy=true;
        save({op:'preferences',value:draft}).then(()=>{toast('Настройки сохранены');closeSheet();render(false);})
          .catch(()=>toast('Не удалось сохранить настройки')).finally(()=>busy=false);return;
      case 'profileTheme':themeOptions();return;
      case 'profileThemeMode':{
        try{localStorage.setItem('radar-theme-mode',v);
          if(v==='auto')localStorage.removeItem('radar-theme');else localStorage.setItem('radar-theme',v);
        }catch(e){}
        state.theme=v==='auto'?(tg?.initData?tg.colorScheme:(matchMedia('(prefers-color-scheme: light)').matches?'light':'dark')):v;
        document.documentElement.dataset.theme=state.theme;render(false);themeOptions();return;
      }
      case 'profileHelp':helpSheet();return;
      case 'profileSupport':supportForm();return;
      case 'profileSendSupport':{
        const input=document.querySelector('#support-message'), status=document.querySelector('#support-status');
        const message=input?.value.trim();
        if(!message||message.length<10){if(status)status.textContent='Введите хотя бы 10 символов.';input?.focus();return;}
        if(busy)return;busy=true;
        request({op:'support',message}).then(()=>{if(status?.isConnected){status.textContent='Обращение отправлено.';input.value='';}toast('Обращение отправлено');})
          .catch(e=>{if(status?.isConnected)status.textContent=e.status===429?'Повторное обращение можно отправить через минуту.':'Не удалось отправить. Попробуйте позже.';}).finally(()=>busy=false);return;
      }
      case 'profileFavorite':{
        if(busy)return;
        if(!data){toast('Профиль ещё не загружен');return;}
        const id='engine-'+v, enabled=!state.favorites.has(id);busy=true;
        save({op:'favorite',id,enabled}).then(()=>{
          const button=document.querySelector('[data-action="profileFavorite:'+v+'"]');
          if(button)button.textContent=enabled?'Сохранён':'Сохранить';
          toast(enabled?'Добавлено в избранное':'Удалено из избранного');
        }).catch(()=>toast('Не удалось сохранить сигнал')).finally(()=>busy=false);return;
      }
    }
    return previousAction(name);
  };
  // Follow Telegram's theme changes only while automatic mode is selected.
  try{
    if(localStorage.getItem('radar-theme-mode')==='auto'){
      localStorage.removeItem('radar-theme');
    }
    tg?.onEvent?.('themeChanged',()=>{
      if(localStorage.getItem('radar-theme-mode')==='auto'){
        state.theme=tg.colorScheme==='light'?'light':'dark';
        document.documentElement.dataset.theme=state.theme;render(false);
      }
    });
  }catch(e){}
})();
