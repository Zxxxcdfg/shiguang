// 无云环境时仅在开发版演示，绝不接管云端失败的请求。
module.exports = function preview(event) {
  let orders = wx.getStorageSync('sg-preview') || [];
  const row = orders.find(item => item.id === event.id);
  if (event.action === 'order' && !row) {
    orders.unshift({...event, time:Date.now(), guest:'我', mine:true, step:0});
  } else if (row && row.step === event.step) {
    if (event.action === 'cancel') orders = orders.filter(o => o !== row);
    if (event.action === 'cook') Object.assign(row,{step:1,cook:'我',cooking:true});
    if (event.action === 'serve') row.step = 2;
    if (event.action === 'finish') Object.assign(row,{step:3,thanks:event.thanks});
  }
  orders = orders.slice(0,40);
  wx.setStorageSync('sg-preview', orders);
  return {joined:true, name:'我', family:['我'], orders};
};
