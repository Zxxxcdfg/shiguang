'use strict';
// All writes to a family and its membership are committed together.
const {randomBytes, createHash} = require('node:crypto');
const menu = new Set(['salmon','rice','egg','chicken','bowl','fruit','tomato','veggie']);
const randomId = () => randomBytes(12).toString('hex');
const fingerprint = value => createHash('sha256').update(value).digest('hex').slice(0,32);
class KitchenError extends Error {}
function check(condition, message) {
  if (!condition) throw new KitchenError(message);
}
function text(value, limit, required=false) {
  check(typeof value === 'string' && value.length <= limit && (!required || value.trim()), '请检查称呼或留言。');
  return value.trim();
}
function lines(items) {
  check(Array.isArray(items) && items.length && items.length <= menu.size, '先选一道菜吧。');
  const seen = new Set();
  return items.map(item => {
    check(menu.has(item?.id) && !seen.has(item.id) && Number.isInteger(item.count) &&
      item.count > 0 && item.count <= 9, '请核对菜品和份数。');
    seen.add(item.id);
    return {id:item.id, count:item.count};
  });
}

function changeOrder(room, who, event) {
  const {action, id} = event;
  check(typeof id === 'string' && /^[a-z0-9]{12,48}$/.test(id), '菜单编号无效。');
  const row = room.orders.find(o => o.id === id);
  if (action === 'order') {
    const items = lines(event.items), note=text(event.note,80);
    if (row) {
      check(row.author === who && JSON.stringify(row.items) === JSON.stringify(items) &&
        row.note === note, '菜单已变更，请刷新。');
      return;
    }
    check(room.orders.filter(o => o.step < 3).length < 16, '先把手上的菜做完吧。');
    room.orders.unshift({id, author:who, guest:room.members[who], items, note, step:0, time:Date.now()});
    return;
  }
  check(row && row.step === event.step, '家人已更新菜单，请刷新。');
  if (action === 'cancel' && row.step === 0 && row.author === who) {
    row.step = 4;
  } else if (action === 'cook' && row.step === 0) {
    row.chef = who;
    row.cook = room.members[who];
    row.step = 1;
  } else if (action === 'serve' && row.step === 1 && row.chef === who) {
    row.step = 2;
  } else if (action === 'finish' && row.step === 2 && row.author === who) {
    row.thanks = text(event.thanks,80);
    row.step = 3;
  } else {
    throw new KitchenError('这个操作需要相应的点菜人或掌勺人。');
  }
  let recent = 0;
  room.orders = room.orders.filter(o => o.step < 3 || ++recent <= 24);
}

async function kitchen(tx, openid, event) {
  const {action} = event;
  const who = fingerprint(openid);
  const docs = tx.collection('sg_kitchen');
  const user = docs.doc(who);
  let key = (await user.get()).data?.room;
  if (!key && action === 'list') return {joined:false};
  const entering = action === 'create' || action === 'join';
  if (entering) {
    check(!key, '你已加入家庭，请先退出原来的家庭。');
    if (action === 'create') key = randomId();
    else {
      check(typeof event.invite === 'string' && /^[a-f0-9]{48}$/.test(event.invite), '邀请无效。');
      key = event.invite.slice(0,24);
    }
  }
  check(key, '请先加入家庭。');
  const ref = docs.doc(key);
  const stored = (await ref.get()).data;
  let room = stored && {members:stored.members, orders:stored.orders, invitation:stored.invitation || null};
  let invite;
  if (entering) {
    const name = text(event.name,12,true);
    if (action === 'create') {
      check(!stored, '请再试一次。');
      room = {members:{}, orders:[], invitation:null};
    } else {
      check(room?.invitation && room.invitation.until > Date.now() &&
        room.invitation.hash === fingerprint(event.invite), '邀请已失效，请家人重新邀请。');
      check(Object.keys(room.members).length < 12, '餐桌已满。');
      check(!Object.values(room.members).includes(name), '这个称呼已有人用，换一个吧。');
      room.invitation = null;
    }
    room.members[who] = name;
    await user.set({data:{room:key}});
  } else {
    check(room?.members[who], '你已退出这个家庭。');
    if (action === 'leave') {
      delete room.members[who];
      room.invitation = null;
      room.orders = room.orders.filter(o => o.author !== who || o.step === 3);
      for (const row of room.orders) {
        if (row.chef === who && row.step === 1) {
          delete row.chef; delete row.cook; row.step = 0;
        }
      }
      await user.remove();
      if (Object.keys(room.members).length) await ref.set({data:room});
      else await ref.remove();
      return {joined:false};
    }
    if (action === 'invite') {
      invite = key + randomId();
      room.invitation = {hash:fingerprint(invite), until:Date.now()+600000};
    } else if (action !== 'list') changeOrder(room, who, event);
  }
  if (action !== 'list') await ref.set({data:room});
  return {joined:true, name:room.members[who], family:Object.values(room.members), invite,
    orders:room.orders.filter(o => o.step !== 4).map(({author,chef,...row}) =>
      ({...row, mine:who===author, cooking:who===chef}))};
}
module.exports = {kitchen, KitchenError};
