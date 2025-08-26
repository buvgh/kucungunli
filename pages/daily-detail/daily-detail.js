// pages/daily-detail/daily-detail.js
const app = getApp()

Page({
  data: {
    projectId: '',
    projectName: '',
    date: '',
    entries: [],
    outbounds: [],
    expenses: [],
    entryAmount: 0,
    outboundAmount: 0,
    expenseAmount: 0,
    dailyProfit: 0
  },

  onLoad(options) {
    const { projectId, projectName, date } = options
    this.setData({
      projectId,
      projectName: decodeURIComponent(projectName),
      date
    })
    this.loadDailyData()
  },

  onShow() {
    this.loadDailyData()
  },

  onPullDownRefresh() {
    this.loadDailyData()
    wx.stopPullDownRefresh()
  },

  // 加载当日数据
  loadDailyData() {
    const { projectId, date } = this.data
    
    // 获取当日入库记录
    const allEntries = app.getFromStorage('entries')
    const entries = allEntries.filter(entry => 
      entry.projectId === projectId && entry.date === date
    ).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))

    // 获取当日出库记录
    const allOutbounds = app.getFromStorage('outbounds')
    const outbounds = allOutbounds.filter(outbound => 
      outbound.projectId === projectId && outbound.date === date
    ).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))

    // 获取当日费用记录
    const allExpenses = app.getFromStorage('expenses')
    const expenses = allExpenses.filter(expense => 
      expense.projectId === projectId && expense.date === date
    ).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))

    // 计算汇总数据
    const entryAmount = entries.reduce((sum, entry) => sum + parseFloat(entry.amount || 0), 0)
    const outboundAmount = outbounds.reduce((sum, outbound) => sum + parseFloat(outbound.amount || 0), 0)
    const expenseAmount = expenses.reduce((sum, expense) => sum + parseFloat(expense.amount || 0), 0)
    const dailyProfit = outboundAmount - expenseAmount

    this.setData({
      entries,
      outbounds,
      expenses,
      entryAmount: Math.trunc(entryAmount),
      outboundAmount: Math.trunc(outboundAmount),
      expenseAmount: Math.trunc(expenseAmount),
      dailyProfit: Math.trunc(dailyProfit)
    })
  }
})