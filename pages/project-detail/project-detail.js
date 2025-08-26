// pages/project-detail/project-detail.js
const app = getApp()

Page({
  data: {
    projectId: '',
    projectName: '',
    totalItems: 0,
    totalWeight: 0,
    totalAmount: 0,
    outboundItems: 0,
    outboundWeight: 0,
    outboundAmount: 0,
    currentItems: 0,
    currentWeight: 0,
    currentValue: 0,
    totalExpense: 0,
    netProfit: 0,
    dates: [],
    
    // 模态框状态
    showEntryModal: false,
    showExpenseModal: false,
    showOutboundModal: false,
    
    // 表单数据
    entryForm: {
      itemName: '',
      weight: '',
      price: '',
      amount: '',
      notes: ''
    },
    expenseForm: {
      type: '运费',
      amount: '',
      notes: ''
    },
    outboundForm: {
      itemName: '',
      weight: '',
      price: '',
      amount: '',
      notes: ''
    },
    
    // 费用类型
    expenseTypes: ['运费', '人工费', '包装费用', '其他费用'],
    expenseTypeIndex: 0
  },

  onLoad(options) {
    const { id, name } = options
    this.setData({
      projectId: id,
      projectName: decodeURIComponent(name)
    })
    this.loadProjectData()
  },

  onShow() {
    this.loadProjectData()
  },

  // 加载项目数据
  loadProjectData() {
    this.calculateStats()
    this.loadDates()
  },

  // 计算统计数据
  calculateStats() {
    const { projectId } = this.data
    const entries = app.getFromStorage('entries').filter(e => e.projectId === projectId)
    const expenses = app.getFromStorage('expenses').filter(e => e.projectId === projectId)
    const outbounds = app.getFromStorage('outbounds').filter(o => o.projectId === projectId)

    // 计算入库统计
    let totalWeight = 0
    let totalAmount = 0
    let totalItems = 0
    entries.forEach(entry => {
      totalWeight += parseFloat(entry.weight || 0)
      totalAmount += parseFloat(entry.amount || 0)
      totalItems += parseFloat(entry.count || 0)
    })

    // 计算出库统计
    let outboundWeight = 0
    let outboundAmount = 0
    let outboundItems = 0
    outbounds.forEach(outbound => {
      outboundWeight += parseFloat(outbound.weight || 0)
      outboundAmount += parseFloat(outbound.amount || 0)
      outboundItems += parseFloat(outbound.count || 0)
    })

    // 计算当前库存
    const currentItems = totalItems - outboundItems
    const currentWeight = totalWeight - outboundWeight
    // 当库存件数为0时，库存价值也应该为0
    const currentValue = currentItems <= 0 ? 0 : totalAmount - outboundAmount

    // 计算总支出
    let totalExpense = 0
    expenses.forEach(expense => {
      totalExpense += parseFloat(expense.amount || 0)
    })

    // 计算净收益
    const netProfit = outboundAmount - totalExpense

    this.setData({
      totalItems: Math.trunc(totalItems),
      totalWeight: Math.trunc(totalWeight),
      totalAmount: Math.trunc(totalAmount),
      outboundItems: Math.trunc(outboundItems),
      outboundWeight: Math.trunc(outboundWeight),
      outboundAmount: Math.trunc(outboundAmount),
      currentItems: Math.trunc(currentItems),
      currentWeight: Math.trunc(currentWeight),
      currentValue: Math.trunc(currentValue),
      totalExpense: Math.trunc(totalExpense),
      netProfit: Math.trunc(netProfit)
    })
  },

  // 加载日期列表
  loadDates() {
    const { projectId } = this.data
    const entries = app.getFromStorage('entries').filter(e => e.projectId === projectId)
    const expenses = app.getFromStorage('expenses').filter(e => e.projectId === projectId)
    const outbounds = app.getFromStorage('outbounds').filter(o => o.projectId === projectId)

    const dateMap = new Map()

    // 统计入库记录
    entries.forEach(entry => {
      const date = entry.date
      if (!dateMap.has(date)) {
        dateMap.set(date, { date, entryCount: 0, expenseCount: 0, outboundCount: 0 })
      }
      dateMap.get(date).entryCount++
    })

    // 统计费用记录
    expenses.forEach(expense => {
      const date = expense.date
      if (!dateMap.has(date)) {
        dateMap.set(date, { date, entryCount: 0, expenseCount: 0, outboundCount: 0 })
      }
      dateMap.get(date).expenseCount++
    })

    // 统计出库记录
    outbounds.forEach(outbound => {
      const date = outbound.date
      if (!dateMap.has(date)) {
        dateMap.set(date, { date, entryCount: 0, expenseCount: 0, outboundCount: 0 })
      }
      dateMap.get(date).outboundCount++
    })

    const dates = Array.from(dateMap.values()).sort((a, b) => new Date(b.date) - new Date(a.date))
    this.setData({ dates })
  },

  // 显示入库模态框
  showEntryModal() {
    this.setData({
      showEntryModal: true,
      entryForm: {
        itemName: '',
        weight: '',
        price: '',
        amount: '',
        notes: ''
      }
    })
  },

  // 隐藏入库模态框
  hideEntryModal() {
    this.setData({ showEntryModal: false })
  },

  // 入库表单输入
  onEntryInput(e) {
    const { field } = e.currentTarget.dataset
    const { value } = e.detail
    const entryForm = { ...this.data.entryForm }
    entryForm[field] = value

    // 自动计算总金额
    if (field === 'weight' || field === 'price') {
      const weight = parseFloat(entryForm.weight || 0)
      const price = parseFloat(entryForm.price || 0)
      if (weight && price) {
        entryForm.amount = Math.trunc(weight * price).toString()
      }
    }

    this.setData({ entryForm })
  },

  // 保存入库记录
  saveEntry() {
    const { entryForm, projectId } = this.data
    
    if (!entryForm.itemName.trim()) {
      wx.showToast({ title: '请输入品名', icon: 'none' })
      return
    }
    if (!entryForm.weight) {
      wx.showToast({ title: '请输入斤数', icon: 'none' })
      return
    }
    if (!entryForm.amount) {
      wx.showToast({ title: '请输入总金额', icon: 'none' })
      return
    }

    const entries = app.getFromStorage('entries')
    const newEntry = {
      id: Date.now().toString(),
      projectId,
      itemName: entryForm.itemName.trim(),
      weight: parseFloat(entryForm.weight),
      price: parseFloat(entryForm.price || 0),
      amount: parseFloat(entryForm.amount),
      notes: entryForm.notes.trim(),
      date: new Date().toLocaleDateString(),
      createdAt: new Date().toLocaleString()
    }

    entries.push(newEntry)
    app.saveToStorage('entries', entries)
    
    this.hideEntryModal()
    this.loadProjectData()
    
    wx.showToast({ title: '入库记录添加成功', icon: 'success' })
  },

  // 显示费用模态框
  showExpenseModal() {
    this.setData({
      showExpenseModal: true,
      expenseForm: {
        type: '运费',
        amount: '',
        notes: ''
      },
      expenseTypeIndex: 0
    })
  },

  // 隐藏费用模态框
  hideExpenseModal() {
    this.setData({ showExpenseModal: false })
  },

  // 费用类型选择
  onExpenseTypeChange(e) {
    const index = parseInt(e.detail.value)
    const expenseForm = { ...this.data.expenseForm }
    expenseForm.type = this.data.expenseTypes[index]
    this.setData({
      expenseTypeIndex: index,
      expenseForm
    })
  },

  // 费用表单输入
  onExpenseInput(e) {
    const { field } = e.currentTarget.dataset
    const { value } = e.detail
    const expenseForm = { ...this.data.expenseForm }
    expenseForm[field] = value
    this.setData({ expenseForm })
  },

  // 保存费用记录
  saveExpense() {
    const { expenseForm, projectId } = this.data
    
    if (!expenseForm.amount) {
      wx.showToast({ title: '请输入金额', icon: 'none' })
      return
    }

    const expenses = app.getFromStorage('expenses')
    const newExpense = {
      id: Date.now().toString(),
      projectId,
      type: expenseForm.type,
      amount: parseFloat(expenseForm.amount),
      notes: expenseForm.notes.trim(),
      date: new Date().toLocaleDateString(),
      createdAt: new Date().toLocaleString()
    }

    expenses.push(newExpense)
    app.saveToStorage('expenses', expenses)
    
    this.hideExpenseModal()
    this.loadProjectData()
    
    wx.showToast({ title: '费用记录添加成功', icon: 'success' })
  },

  // 显示出库模态框
  showOutboundModal() {
    this.setData({
      showOutboundModal: true,
      outboundForm: {
        itemName: '',
        weight: '',
        price: '',
        amount: '',
        notes: ''
      }
    })
  },

  // 隐藏出库模态框
  hideOutboundModal() {
    this.setData({ showOutboundModal: false })
  },

  // 出库表单输入
  onOutboundInput(e) {
    const { field } = e.currentTarget.dataset
    const { value } = e.detail
    const outboundForm = { ...this.data.outboundForm }
    outboundForm[field] = value

    // 自动计算总金额
    if (field === 'weight' || field === 'price') {
      const weight = parseFloat(outboundForm.weight || 0)
      const price = parseFloat(outboundForm.price || 0)
      if (weight && price) {
        outboundForm.amount = Math.trunc(weight * price).toString()
      }
    }

    this.setData({ outboundForm })
  },

  // 保存出库记录
  saveOutbound() {
    const { outboundForm, projectId } = this.data
    
    if (!outboundForm.itemName.trim()) {
      wx.showToast({ title: '请输入品名', icon: 'none' })
      return
    }
    if (!outboundForm.weight) {
      wx.showToast({ title: '请输入斤数', icon: 'none' })
      return
    }
    if (!outboundForm.amount) {
      wx.showToast({ title: '请输入总金额', icon: 'none' })
      return
    }

    const outbounds = app.getFromStorage('outbounds')
    const newOutbound = {
      id: Date.now().toString(),
      projectId,
      itemName: outboundForm.itemName.trim(),
      weight: parseFloat(outboundForm.weight),
      price: parseFloat(outboundForm.price || 0),
      amount: parseFloat(outboundForm.amount),
      notes: outboundForm.notes.trim(),
      date: new Date().toLocaleDateString(),
      createdAt: new Date().toLocaleString()
    }

    outbounds.push(newOutbound)
    app.saveToStorage('outbounds', outbounds)
    
    this.hideOutboundModal()
    this.loadProjectData()
    
    wx.showToast({ title: '出库记录添加成功', icon: 'success' })
  },

  // 阻止事件冒泡
  stopPropagation() {
    // 阻止点击模态框内容时关闭模态框
  },

  // 进入日期详情
  goToDateDetail(e) {
    const { date } = e.currentTarget.dataset
    const { projectId, projectName } = this.data
    wx.navigateTo({
      url: `/pages/daily-detail/daily-detail?projectId=${projectId}&projectName=${encodeURIComponent(projectName)}&date=${date}`
    })
  }
})