// node --test tests/wechat.test.js · 内存模拟事务和微信身份，不访问云端
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {kitchen,KitchenError} = require('../wechat/cloudfunctions/kitchen/service');
const menu = require('../wechat/miniprogram/pages/home/menu');

test('页面注册配置与入口文件齐全', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const project = require('../wechat/project.config.json');
  const root = path.resolve(__dirname, '../wechat', project.miniprogramRoot);
  const {pages} = require(path.join(root,'app.json'));
  assert.ok(pages.includes('pages/home/index'));
  for (const page of pages) {
    const entry = path.join(root,page);
    JSON.parse(fs.readFileSync(entry+'.json','utf8'));
    for (const ext of ['.js','.wxml','.wxss']) assert.ok(fs.existsSync(entry+ext),page+ext);
  }
});

function household() {
  const store = new Map();
  return (user, action, fields={}) => kitchen({
    collection:() => ({doc:key => ({
      get:async () => ({data:structuredClone(store.get(key))}),
      set:async ({data}) => store.set(key,structuredClone(data)),
      remove:async () => store.delete(key)
    })})
  },user,{...fields,action});
}
const order = {id:'example12345',items:[{id:'rice',count:2}],note:'少放辣'};
test('邀请限用一次，不能越户读取，退出即失去访问权', async () => {
  const call = household();
  await call('a','create',{name:'小禾'});
  const first = await call('a','invite');
  const {invite} = await call('a','invite');
  await assert.rejects(call('b','join',{invite:first.invite,name:'阿秋'}),KitchenError);
  await call('b','join',{invite,name:'阿秋'});
  await assert.rejects(call('c','join',{invite,name:'访客'}),KitchenError);
  await call('c','create',{name:'小禾'});
  await call('a','order',order);
  assert.deepEqual((await call('c','list',{openid:'a',room:invite.slice(0,24)})).orders,[]);
  const view = await call('b','list');
  assert.equal(view.orders.length,1);
  assert.ok(!('author' in view.orders[0]) && !view.invite);
  await call('b','cook',{...order,step:0});
  await call('b','leave');
  assert.equal((await call('b','list')).joined,false);
  assert.equal((await call('a','list')).orders[0].step,0);
  await assert.rejects(call('b','order',order),KitchenError);
});

test('点单幂等、接单互斥、开饭与感谢按角色限制', async () => {
  const call = household();
  await call('a','create',{name:'小禾'});
  const {invite} = await call('a','invite');
  await call('b','join',{name:'阿秋',invite});
  const ticket = {...order,items:menu.map(({id})=>({id,count:1}))};
  await call('a','order',ticket);
  assert.equal((await call('a','order',ticket)).orders.length,1);
  await assert.rejects(call('b','cancel',{...ticket,step:0}),KitchenError);
  await call('b','cook',{...ticket,step:0});
  await assert.rejects(call('a','cook',{...ticket,step:0}),KitchenError);
  await assert.rejects(call('a','serve',{...ticket,step:1}),KitchenError);
  await call('b','serve',{...ticket,step:1});
  await assert.rejects(call('b','finish',{...ticket,step:2,thanks:''}),KitchenError);
  await call('a','finish',{...ticket,step:2,thanks:'我洗碗！'});
  const row = (await call('b','list')).orders[0];
  assert.equal(row.thanks,'我洗碗！');
  assert.equal(row.cook,'阿秋');
  await assert.rejects(call('a','order',{...order,items:[{id:'rice',count:-1}]}),KitchenError);
});

test('请求提交后断网，原菜单重试仅一单，云端错误不写演示数据', async () => {
  const call = household();
  await call('a','create',{name:'小禾'});
  let page, lost=true;
  global.getApp = () => ({env:'test'});
  global.Page = obj => { page=obj; };
  global.wx = {
    cloud:{callFunction:async ({data})=>{
      const result=await call('a',data.action,data);
      if (lost) { lost=false; throw Error('offline'); }
      return {result};
    }},
    pageScrollTo:()=>{}, showToast:()=>{}
  };
  require('../wechat/miniprogram/pages/home/index');
  page.setData = changes => Object.assign(page.data,changes);
  page.adjust({currentTarget:{dataset:{id:'rice',delta:1}}});
  await page.submit();
  assert.ok(page.data.error);
  assert.equal(page.data.total,1);
  await page.submit();
  assert.equal(page.data.orders.length,1);
  assert.equal(page.data.total,0);
  assert.equal(page.data.orders[0].items[0].name,'金黄蔬菜蛋炒饭');
});
