'use strict';
const cloud = require('wx-server-sdk');
const {kitchen, KitchenError} = require('./service');
cloud.init({env:cloud.DYNAMIC_CURRENT_ENV, throwOnNotFound:false});
const db = cloud.database({throwOnNotFound:false});

exports.main = async event => {
  const {OPENID, APPID} = cloud.getWXContext();
  if (!OPENID || !APPID || APPID !== process.env.WECHAT_APPID) return {error:'请从已关联的微信小程序进入。'};
  try {
    return await db.runTransaction(tx => kitchen(tx, OPENID, event));
  } catch (error) {
    return {error:error instanceof KitchenError ? error.message : '暂时无法更新，请刷新后重试。'};
  }
};
