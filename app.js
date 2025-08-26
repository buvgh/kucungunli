// app.js
App({
  onLaunch() {
    // 展示本地存储能力
    const logs = wx.getStorageSync('logs') || []
    logs.unshift(Date.now())
    wx.setStorageSync('logs', logs)

    // 登录
    wx.login({
      success: res => {
        // 发送 res.code 到后台换取 openId, sessionKey, unionId
      }
    })
  },
  globalData: {
    userInfo: null,
    projects: [],
    entries: [],
    expenses: [],
    outbounds: []
  },

  // 初始化数据库
  initDatabase() {
    try {
      const projects = wx.getStorageSync('projects') || []
      const entries = wx.getStorageSync('entries') || []
      const expenses = wx.getStorageSync('expenses') || []
      const outbounds = wx.getStorageSync('outbounds') || []
      
      this.globalData.projects = projects
      this.globalData.entries = entries
      this.globalData.expenses = expenses
      this.globalData.outbounds = outbounds
    } catch (e) {
      console.error('初始化数据库失败:', e)
    }
  },

  // 保存数据到本地存储
  saveToStorage(key, data) {
    try {
      wx.setStorageSync(key, data)
      this.globalData[key] = data
    } catch (e) {
      console.error('保存数据失败:', e)
    }
  },

  // 从本地存储获取数据
  getFromStorage(key) {
    try {
      return wx.getStorageSync(key) || []
    } catch (e) {
      console.error('获取数据失败:', e)
      return []
    }
  }
})