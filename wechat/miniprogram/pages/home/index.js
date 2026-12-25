const menu = require('./menu');
const preview = require('./preview');
const env = getApp().env;
const status = ['等接单','正在做','开饭啦','吃好啦'];
const pad = n => ('0'+n).slice(-2);

function describe(row) {
  const time = new Date(row.time);
  const items = row.items.map(i => ({...menu.find(d => d.id === i.id),count:i.count}));
  const action = ['cook','serve','finish',''][row.step];
  const canAct = [true,row.cooking,row.mine,false][row.step];
  return {...row,items,action,canAct,status:status[row.step],
    when:(time.getMonth()+1)+'月'+time.getDate()+'日 '+pad(time.getHours())+':'+pad(time.getMinutes()),
    label:['我来做','喊家人开饭','吃完了',''][row.step]};
}

Page({
  data:{
    demo:!env, joined:false, busy:false, error:'', tab:0, sheet:'', family:[], name:'',
    categories:['全部','主食','轻食','早餐'], category:'全部', menu, counts:{}, selected:[], total:0,
    orders:[], pending:0, message:'', invite:'', incoming:'', nickname:'',
    notes:['少放辣','给我留一份','想和你一起吃'],
    replies:['今天我洗碗！','还是家里的味道好。','辛苦啦，下顿换我。']
  },
  onLoad(query) {
    this.setData({incoming:query.invite || ''});
    if (!env) {
      const info = wx.getAccountInfoSync();
      if (info.miniProgram.envVersion === 'release' || info.miniProgram.envVersion === 'trial') {
        this.setData({unavailable:true});
        return;
      }
      this.load();
    } else {
      wx.hideShareMenu();
      if (wx.getStorageSync('sg-login')) this.login();
    }
  },
  onShow() {
    this.visible = true;
    if (this.data.joined && env) this.load();
  },
  onHide() {
    this.visible = false;
    clearTimeout(this.timer);
  },
  onUnload() { this.onHide(); },
  async onPullDownRefresh() {
    try {
      if (this.data.joined) await this.load();
    } finally { wx.stopPullDownRefresh(); }
  },
  login() {
    try {
      if (!this.cloudReady) {
        wx.cloud.init({env,traceUser:false});
        this.cloudReady = true;
      }
      this.load().then(ok => { if (ok) wx.setStorageSync('sg-login',true); });
    } catch (_) {
      this.setData({error:'请检查微信版本和云开发配置。'});
    }
  },
  poll() {
    clearTimeout(this.timer);
    if (env && this.visible && this.data.joined && this.data.tab === 1 && !this.data.sheet && !this.data.error) {
      this.timer = setTimeout(() => this.load(),20000);
    }
  },
  async load(event={action:'list'}) {
    if (this.data.busy) return false;
    const mutating = event.action !== 'list';
    this.setData({busy:true,error:''});
    try {
      const data = env ? (await wx.cloud.callFunction({name:'kitchen',data:event})).result : preview(event);
      if (data.error) {
        this.setData({error:data.error});
        return false;
      }
      if (!data.joined) {
        this.setData({joined:false,logged:true,sheet:'',orders:[],family:[],name:'',invite:'',tab:0,
          counts:{},total:0,selected:[],nickname:'',message:'',pending:0});
        this.draft = null;
        return true;
      }
      const orders = data.orders.map(describe);
      const pending = orders.filter(row => row.step < 3).length;
      if (!mutating && this.data.joined) {
        const before = this.data.orders;
        const changed = orders.find(o => !before.some(b => b.id === o.id && b.step === o.step));
        if (changed) this.notify(changed.thanks || changed.guest+'的菜单 · '+changed.status);
      }
      this.setData({joined:true,logged:true,name:data.name,family:data.family,orders,pending,incoming:'',
        invite:data.invite || this.data.invite});
      return true;
    } catch (_) {
      this.setData({error:'暂时连不上厨房，请检查网络后刷新。'});
      return false;
    } finally {
      this.setData({busy:false});
      this.poll();
    }
  },
  notify(title) { wx.showToast({title,icon:'none'}); },
  noop() {},
  refresh() { return this.load(); },
  switchTab(e) {
    const tab = Number(e.currentTarget.dataset.tab);
    this.setData({tab});
    wx.pageScrollTo({scrollTop:0,duration:150});
    if (tab) this.load(); else this.poll();
  },
  filter(e) { this.setData({category:e.currentTarget.dataset.type}); },
  adjust(e) {
    const {id,delta} = e.currentTarget.dataset;
    const counts = {...this.data.counts};
    const next = (counts[id] || 0) + Number(delta);
    if (next < 0 || next > 9) return;
    counts[id] = next;
    const selected = menu.filter(d => counts[d.id]).map(d => ({...d,count:counts[d.id]}));
    const total = selected.reduce((sum,d) => sum+d.count,0);
    this.setData({counts,selected,total});
    this.draft = null;
    if (wx.vibrateShort) wx.vibrateShort({type:'light'});
  },
  typeName(e) { this.setData({nickname:e.detail.value}); },
  typeMessage(e) { this.setData({message:e.detail.value}); },
  choose(e) { this.setData({message:e.currentTarget.dataset.phrase}); },
  open(e) {
    const {sheet,id} = e.currentTarget.dataset;
    const update = {sheet,orderId:id || '',invite:''};
    if (sheet !== 'review') update.message = '';
    this.setData(update);
    this.poll();
  },
  close() {
    if (this.data.busy) return;
    this.setData({sheet:'',invite:'',error:''});
    this.poll();
  },
  async enter() {
    const {incoming,nickname} = this.data;
    if (!nickname.trim()) return this.notify('家里人怎么叫你？');
    await this.load({action:incoming?'join':'create',invite:incoming,name:nickname.trim()});
  },
  discardInvite() { this.setData({incoming:'',error:''}); },
  async inviteFamily() { await this.load({action:'invite'}); },
  onShareAppMessage(e) {
    const invite = e.from === 'button' && this.data.invite;
    return {title:invite?'来我家的食光餐桌，一起点菜吧':'食光 · 今天想吃什么？',
      path:'/pages/home/index'+(invite?'?invite='+invite:'')};
  },
  leave() {
    wx.showModal({title:'退出家庭？',content:'未完成的点菜单会撤回，你正在做的菜会交还家人。已完成的留言留给家人，最后一人退出后清空。',
      confirmText:'退出',success:res => { if (res.confirm) this.load({action:'leave'}); }});
  },
  async submit() {
    const {selected,message} = this.data;
    if (!selected.length) return;
    const items = selected.map(({id,count}) => ({id,count}));
    const note = message.trim();
    if (!this.draft || this.draft.note !== note) {
      this.draft = {action:'order',items,note,id:Date.now().toString(36)+Math.random().toString(36).slice(2,12)};
    }
    if (!await this.load(this.draft)) return;
    this.draft = null;
    this.setData({counts:{},selected:[],total:0,tab:1,sheet:'',message:''});
    this.notify(env?'菜单已送到厨房':'已保存在本机');
    wx.pageScrollTo({scrollTop:0,duration:150});
    this.poll();
  },
  async advance(e) {
    const {id,action} = e.currentTarget.dataset;
    const row = this.data.orders.find(o => o.id === id);
    if (!row) return this.notify('请刷新菜单。');
    const request = {id,action,step:row.step};
    if (action === 'finish') request.thanks = this.data.message.trim();
    if (!await this.load(request)) return;
    this.close();
    this.notify({cook:'开火啦！',serve:'开饭啦！',finish:request.thanks?'留言已保存':'吃得开心。',cancel:'菜单已撤回'}[action]);
  }
});
