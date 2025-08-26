// pages/projects/projects.js
const app = getApp()

Page({
  data: {
    projects: [],
    totalProjects: 0,
    totalWeight: 0,
    totalAmount: 0,
    totalExpense: 0,
    showModal: false,
    modalTitle: '新建项目',
    projectName: '',
    editingProjectId: null
  },

  onLoad() {
    this.loadProjects()
    this.calculateSummary()
  },

  onShow() {
    this.loadProjects()
    this.calculateSummary()
  },

  // 加载项目列表
  loadProjects() {
    const projects = app.getFromStorage('projects')
    this.setData({
      projects: projects,
      totalProjects: projects.length
    })
  },

  // 计算汇总数据
  calculateSummary() {
    const entries = app.getFromStorage('entries')
    const expenses = app.getFromStorage('expenses')
    const outbounds = app.getFromStorage('outbounds')

    // 计算总入库
    let totalWeight = 0
    let totalAmount = 0
    entries.forEach(entry => {
      totalWeight += parseFloat(entry.weight || 0)
      totalAmount += parseFloat(entry.amount || 0)
    })

    // 计算总出库
    outbounds.forEach(outbound => {
      totalWeight -= parseFloat(outbound.weight || 0)
      totalAmount -= parseFloat(outbound.amount || 0)
    })

    // 计算总支出
    let totalExpense = 0
    expenses.forEach(expense => {
      totalExpense += parseFloat(expense.amount || 0)
    })

    this.setData({
      totalWeight: Math.trunc(totalWeight),
      totalAmount: Math.trunc(totalAmount),
      totalExpense: Math.trunc(totalExpense)
    })
  },

  // 显示新建项目模态框
  showAddProjectModal() {
    this.setData({
      showModal: true,
      modalTitle: '新建项目',
      projectName: '',
      editingProjectId: null
    })
  },

  // 隐藏模态框
  hideModal() {
    this.setData({
      showModal: false,
      projectName: '',
      editingProjectId: null
    })
  },

  // 阻止事件冒泡
  stopPropagation() {
    // 阻止点击模态框内容时关闭模态框
  },

  // 项目名称输入
  onProjectNameInput(e) {
    this.setData({
      projectName: e.detail.value
    })
  },

  // 保存项目
  saveProject() {
    const { projectName, editingProjectId } = this.data
    
    if (!projectName.trim()) {
      wx.showToast({
        title: '请输入项目名称',
        icon: 'none'
      })
      return
    }

    const projects = app.getFromStorage('projects')
    
    if (editingProjectId) {
      // 编辑项目
      const index = projects.findIndex(p => p.id === editingProjectId)
      if (index !== -1) {
        projects[index].name = projectName.trim()
        projects[index].updatedAt = new Date().toLocaleString()
      }
    } else {
      // 新建项目
      const newProject = {
        id: Date.now().toString(),
        name: projectName.trim(),
        createdAt: new Date().toLocaleString(),
        updatedAt: new Date().toLocaleString()
      }
      projects.push(newProject)
    }

    app.saveToStorage('projects', projects)
    this.loadProjects()
    this.hideModal()
    
    wx.showToast({
      title: editingProjectId ? '项目更新成功' : '项目创建成功',
      icon: 'success'
    })
  },

  // 编辑项目
  editProject(e) {
    e.stopPropagation()
    const { id, name } = e.currentTarget.dataset
    this.setData({
      showModal: true,
      modalTitle: '编辑项目',
      projectName: name,
      editingProjectId: id
    })
  },

  // 删除项目
  deleteProject(e) {
    e.stopPropagation()
    const { id, name } = e.currentTarget.dataset
    
    wx.showModal({
      title: '确认删除',
      content: `确定要删除项目"${name}"吗？删除后相关数据将无法恢复。`,
      success: (res) => {
        if (res.confirm) {
          const projects = app.getFromStorage('projects')
          const filteredProjects = projects.filter(p => p.id !== id)
          
          // 同时删除相关的条目、费用和出库记录
          const entries = app.getFromStorage('entries').filter(e => e.projectId !== id)
          const expenses = app.getFromStorage('expenses').filter(e => e.projectId !== id)
          const outbounds = app.getFromStorage('outbounds').filter(o => o.projectId !== id)
          
          app.saveToStorage('projects', filteredProjects)
          app.saveToStorage('entries', entries)
          app.saveToStorage('expenses', expenses)
          app.saveToStorage('outbounds', outbounds)
          
          this.loadProjects()
          this.calculateSummary()
          
          wx.showToast({
            title: '删除成功',
            icon: 'success'
          })
        }
      }
    })
  },

  // 进入项目详情
  goToProject(e) {
    const { id, name } = e.currentTarget.dataset
    wx.navigateTo({
      url: `/pages/project-detail/project-detail?id=${id}&name=${encodeURIComponent(name)}`
    })
  }
})