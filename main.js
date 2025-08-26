import {
    openDB,
    addProject,
    getProjects,
    deleteProject,
    addEntry,
    getEntries,
    updateEntry,
    deleteEntry,
    addExpense,
    getExpenses,
    updateExpense,
    deleteExpense,
    addOutbound,
    getOutbounds,
    updateOutbound,
    deleteOutbound
} from './db.js';

let currentProjectId = null;
let currentProjectName = null;
let currentDate = null;


document.addEventListener('DOMContentLoaded', async () => {
    await openDB();
    setupEventListeners();
    showProjectListPage();
});

// Expose functions to global scope for HTML onclick events
window.editEntryRecord = editEntryRecord;
window.editExpenseRecord = editExpenseRecord;
window.deleteRecord = deleteRecord;
window.deleteDateRecords = deleteDateRecords;
window.showDailyDetailsPage = showDailyDetailsPage;
window.showOutboundModal = showOutboundModal;
window.editOutboundRecord = editOutboundRecord;

function setupEventListeners() {
    // Page navigation
    document.getElementById('new-project-btn').addEventListener('click', handleNewProject);
    document.getElementById('statistics-btn').addEventListener('click', showStatisticsPage);
    // Unified back button
    document.getElementById('back-btn').addEventListener('click', handleBackButton);

    // FAB buttons on Daily Details Page
    document.getElementById('add-entry-btn').addEventListener('click', () => {
        loadEntryFormMemory();
        showModal('add-entry-modal');
    });
    document.getElementById('add-expense-btn').addEventListener('click', () => {
        showModal('add-expense-modal');
    });

    // Add by Date on Project Page
    document.getElementById('add-by-date-btn').addEventListener('click', () => {
        const selectedDate = document.getElementById('add-by-date-input').value;
        if (selectedDate) {
            showDailyDetailsPage(selectedDate);
        } else {
            alert('请选择一个日期');
        }
    });

    // Modal forms
    document.getElementById('add-entry-form').addEventListener('submit', handleEntryFormSubmit);
    document.getElementById('add-expense-form').addEventListener('submit', handleExpenseFormSubmit);
    document.getElementById('add-outbound-form').addEventListener('submit', handleOutboundFormSubmit);

    // Modal cancel buttons
    document.querySelectorAll('.cancel-btn').forEach(btn => {
        btn.addEventListener('click', () => hideModal(btn.closest('.modal').id));
    });
}

// --- Page Rendering ---

function handleBackButton() {
    const currentPage = document.querySelector('main > div:not(.hidden)');
    if (currentPage.id === 'project-page') {
        showProjectListPage();
    } else if (currentPage.id === 'daily-details-page') {
        showProjectPage(currentProjectId, currentProjectName);
    } else if (currentPage.id === 'statistics-page') {
        showProjectListPage();
    }
}

async function showProjectListPage() {
    navigateTo('project-list-page');
    document.getElementById('main-title').textContent = '📋 项目管理中心';
    document.getElementById('back-btn').classList.add('hidden');
    const projects = await getProjects();
    const projectList = document.getElementById('project-list');
    projectList.innerHTML = '';

    if (projects.length === 0) {
        projectList.innerHTML = `
            <div style="text-align: center; padding: 40px; color: #999;">
                <div style="font-size: 48px; margin-bottom: 16px;">📦</div>
                <h3>暂无项目</h3>
                <p>点击下方按钮创建您的第一个项目</p>
            </div>
        `;
        return;
    }

    for (const project of projects) {
        const entries = await getEntries(project.id);
        const expenses = await getExpenses(project.id);
        const outbounds = await getOutbounds(project.id);

        // Get unique product names for this project
        const productNames = [...new Set(entries.map(entry => entry.itemName).filter(name => name))];
        
        const totalItems = entries.reduce((sum, entry) => sum + Number(entry.count), 0);
        const totalWeight = entries.reduce((sum, entry) => sum + Number(entry.totalWeight), 0);
        const totalAmount = entries.reduce((sum, entry) => sum + Number(entry.totalAmount), 0);
        const totalExpense = expenses.reduce((sum, expense) => sum + Number(expense.amount), 0);
        
        // Calculate outbound totals
        const outboundItems = outbounds.reduce((sum, outbound) => sum + Number(outbound.count), 0);
        const outboundWeight = outbounds.reduce((sum, outbound) => sum + Number(outbound.totalWeight), 0);
        const outboundAmount = outbounds.reduce((sum, outbound) => sum + Number(outbound.totalAmount), 0);
        
        // Calculate current stock
        const currentItems = totalItems - outboundItems;
        const currentWeight = totalWeight - outboundWeight;
        // 当库存件数为0时，库存价值也应该为0
        const currentValue = currentItems <= 0 ? 0 : totalAmount - outboundAmount;
        
        // Check if project has outbound records
        const hasOutbounds = outbounds.length > 0;
        
        // Calculate profit/loss
        const netProfit = outboundAmount - totalExpense;
        const profitClass = netProfit >= 0 ? 'profit-positive' : 'profit-negative';
        const profitIcon = netProfit >= 0 ? '📈' : '📉';
        
        // Get latest activity date
        const allDates = [...entries.map(e => e.date), ...expenses.map(e => e.date), ...outbounds.map(o => o.date)];
        const latestDate = allDates.length > 0 ? new Date(Math.max(...allDates.map(d => new Date(d)))).toLocaleDateString('zh-CN') : '无记录';

        const li = document.createElement('li');
        // Add different class based on whether project has outbounds
        li.className = hasOutbounds ? 'project-with-outbound' : 'project-entry-only';
        li.innerHTML = `
            <div class="project-content">
                <div class="project-header">
                    <h3>${hasOutbounds ? '🔄' : '📦'} ${project.name}</h3>
                    <span class="project-status">${hasOutbounds ? '已出库' : '仅入库'}</span>
                </div>
                
                <div class="project-product-filter">
                    <label for="project-product-${project.id}">🎯 选择品名：</label>
                    <select id="project-product-${project.id}" class="project-product-select" data-project-id="${project.id}">
                        <option value="all">全部品名</option>
                        ${productNames.map(name => `<option value="${name}">${name}</option>`).join('')}
                    </select>
                </div>
                
                <div class="project-stats">
                    <div class="stat-group">
                        <div class="stat-item">
                            <span class="stat-label">📦 入库</span>
                            <span class="stat-value">${totalItems.toLocaleString()}件 / ${Math.trunc(totalWeight)}斤</span>
<span class="stat-amount">${Math.trunc(totalAmount).toLocaleString()}元</span>
                        </div>
                        
                        ${hasOutbounds ? `
                        <div class="stat-item">
                            <span class="stat-label">📤 出库</span>
                            <span class="stat-value">${outboundItems.toLocaleString()}件 / ${Math.trunc(outboundWeight)}斤</span>
<span class="stat-amount">${Math.trunc(outboundAmount).toLocaleString()}元</span>
                        </div>
                        ` : ''}
                        
                        <div class="stat-item">
                            <span class="stat-label">📊 当前库存</span>
                            <span class="stat-value">${currentItems.toLocaleString()}件 / ${Math.trunc(currentWeight)}斤</span>
<span class="stat-amount">${Math.trunc(currentValue).toLocaleString()}元</span>
                        </div>
                        
                        <div class="stat-item">
                            <span class="stat-label">💰 总支出</span>
                            <span class="stat-amount">${Math.trunc(totalExpense).toLocaleString()}元</span>
                        </div>
                        
                        ${hasOutbounds ? `
                        <div class="stat-item ${profitClass}">
                            <span class="stat-label">${profitIcon} 净收益</span>
                            <span class="stat-amount">${Math.trunc(netProfit).toLocaleString()}元</span>
                        </div>
                        ` : ''}
                    </div>
                    
                    <div class="project-meta">
                        <span class="last-activity">🕒 最近活动: ${latestDate}</span>
                    </div>
                </div>
            </div>
            <div class="project-controls">
                <button class="delete-project-btn" data-project-id="${project.id}" title="删除项目">🗑️</button>
            </div>
        `;
        
        // Add click event for project content (not the delete button)
        const projectContent = li.querySelector('.project-content');
        projectContent.addEventListener('click', (e) => {
            // 检查点击的是否是品名选择器或其子元素
            if (e.target.closest('.project-product-filter')) {
                return; // 如果是品名选择器区域，不执行跳转
            }
            showProjectPage(project.id, project.name);
        });
        
        // Add click event for delete button
        const deleteBtn = li.querySelector('.delete-project-btn');
        deleteBtn.addEventListener('click', (e) => {
            e.stopPropagation(); // Prevent project click event
            handleDeleteProject(project.id, project.name);
        });
        
        // Add change event for product filter
        const productSelect = li.querySelector('.project-product-select');
        
        // 恢复之前保存的品名选择状态
        const savedSelection = localStorage.getItem(`project-product-${project.id}`);
        if (savedSelection && savedSelection !== 'all') {
            // 检查保存的选项是否仍然存在于当前的选项中
            const optionExists = Array.from(productSelect.options).some(option => option.value === savedSelection);
            if (optionExists) {
                productSelect.value = savedSelection;
                // 立即更新实时库存统计以反映保存的选择
                updateRealTimeInventory(savedSelection, project.id);
            }
        }
        
        productSelect.addEventListener('change', (e) => {
            e.stopPropagation(); // Prevent project click event
            const selectedProduct = e.target.value;
            const projectId = e.target.dataset.projectId;
            
            // 保存品名选择状态到localStorage
            localStorage.setItem(`project-product-${projectId}`, selectedProduct);
            
            updateRealTimeInventory(selectedProduct, projectId);
        });
        
        // 阻止品名选择器区域的点击事件冒泡
        const productFilter = li.querySelector('.project-product-filter');
        productFilter.addEventListener('click', (e) => {
            e.stopPropagation(); // 阻止事件冒泡到项目卡片
        });
        
        projectList.appendChild(li);
    }
}

async function showProjectPage(projectId, projectName) {
    currentProjectId = projectId;
    currentProjectName = projectName;
    navigateTo('project-page');

    document.getElementById('project-name').textContent = projectName;
    document.getElementById('main-title').textContent = projectName;
    document.getElementById('back-btn').classList.remove('hidden');
    document.getElementById('back-btn').textContent = '← 返回项目列表';

    const entries = await getEntries(projectId);
    const expenses = await getExpenses(projectId);
    const outbounds = await getOutbounds(projectId);

    // Project summary
    const totalItems = entries.reduce((sum, entry) => sum + Number(entry.count), 0);
    const totalWeight = entries.reduce((sum, entry) => sum + Number(entry.totalWeight), 0);
    const totalAmount = entries.reduce((sum, entry) => sum + Number(entry.totalAmount), 0);
    
    // Calculate outbound totals
    const totalOutboundItems = outbounds.reduce((sum, outbound) => sum + Number(outbound.count), 0);
    const totalOutboundWeight = outbounds.reduce((sum, outbound) => sum + Number(outbound.totalWeight), 0);
    const totalOutboundAmount = outbounds.reduce((sum, outbound) => sum + Number(outbound.totalAmount), 0);
    
    // Calculate current stock
    const currentStockItems = totalItems - totalOutboundItems;
    const currentStockWeight = totalWeight - totalOutboundWeight;
    // 当库存件数为0时，库存价值也应该为0
    const currentStockValue = currentStockItems <= 0 ? 0 : totalAmount - totalOutboundAmount;
    
    const expenseByType = expenses.reduce((acc, expense) => {
        acc[expense.category] = (acc[expense.category] || 0) + Number(expense.amount);
        return acc;
    }, {});
    const totalExpense = Object.values(expenseByType).reduce((sum, amount) => sum + amount, 0);

    document.getElementById('project-summary').innerHTML = `
        <div class="summary-section">
            <h3>📦 入库汇总</h3>
            <p>累计件数: <span class="summary-value">${totalItems.toLocaleString()}</span></p>
            <p>累计斤数: <span class="summary-value">${Math.trunc(totalWeight)}</span></p>
<p>累计入库金额: <span class="summary-value">${Math.trunc(totalAmount).toLocaleString()}元</span></p>
        </div>
        
        <div class="summary-section">
            <h3>📤 出库汇总</h3>
            <p>累计出库件数: <span class="summary-value">${totalOutboundItems.toLocaleString()}</span></p>
            <p>累计出库斤数: <span class="summary-value">${Math.trunc(totalOutboundWeight)}</span></p>
<p>累计出库金额: <span class="summary-value">${Math.trunc(totalOutboundAmount).toLocaleString()}元</span></p>
        </div>
        
        <div class="summary-section current-stock">
            <h3>📊 当前库存</h3>
            <p>库存件数: <strong>${currentStockItems.toLocaleString()}</strong></p>
            <p>库存斤数: <strong>${Math.trunc(currentStockWeight)}</strong></p>
<p>库存价值: <strong>${Math.trunc(currentStockValue).toLocaleString()}元</strong></p>
            <button onclick="showOutboundModal()" class="btn-primary">➕ 添加出库记录</button>
        </div>
        
        <div class="summary-section">
            <h3>💰 费用汇总</h3>
            <p>👷 人工费: <span class="summary-value">${Math.trunc(expenseByType['人工费'] || 0).toLocaleString()}元</span></p>
<p>📋 代办费: <span class="summary-value">${Math.trunc(expenseByType['代办费'] || 0).toLocaleString()}元</span></p>
<p>🚛 装车费: <span class="summary-value">${Math.trunc(expenseByType['装车费'] || 0).toLocaleString()}元</span></p>
<p>🍽️ 吃饭费用: <span class="summary-value">${Math.trunc(expenseByType['吃饭费用'] || 0).toLocaleString()}元</span></p>
<p>⛽ 加油费用: <span class="summary-value">${Math.trunc(expenseByType['加油费用'] || 0).toLocaleString()}元</span></p>
<p>🚗 车费: <span class="summary-value">${Math.trunc(expenseByType['车费'] || 0).toLocaleString()}元</span></p>
<p>📦 包装费用: <span class="summary-value">${Math.trunc(expenseByType['包装费用'] || 0).toLocaleString()}元</span></p>
<p><strong>总支出: ${Math.trunc(totalExpense).toLocaleString()}元</strong></p>
        </div>
    `;

    // Group records by date
    const recordsByDate = {};
    [...entries, ...expenses, ...outbounds].forEach(record => {
        const date = record.date;
        if (!recordsByDate[date]) {
            recordsByDate[date] = { entries: [], expenses: [], outbounds: [] };
        }
        if (record.itemName && !record.hasOwnProperty('isOutbound')) { // It's an entry
            recordsByDate[date].entries.push(record);
        } else if (record.itemName && record.hasOwnProperty('isOutbound')) { // It's an outbound
            recordsByDate[date].outbounds.push(record);
        } else { // It's an expense
            recordsByDate[date].expenses.push(record);
        }
    });

    const dateList = document.getElementById('date-list');
    dateList.innerHTML = '';
    const sortedDates = Object.keys(recordsByDate).sort((a, b) => new Date(b) - new Date(a));

    for (const date of sortedDates) {
        const dayRecords = recordsByDate[date];
        const dayTotalItems = dayRecords.entries.reduce((sum, entry) => sum + Number(entry.count), 0);
        const dayTotalWeight = dayRecords.entries.reduce((sum, entry) => sum + Number(entry.totalWeight), 0);
        const dayTotalAmount = dayRecords.entries.reduce((sum, entry) => sum + Number(entry.totalAmount), 0);
        const dayTotalExpense = dayRecords.expenses.reduce((sum, expense) => sum + Number(expense.amount), 0);
        
        const dayOutboundItems = dayRecords.outbounds.reduce((sum, outbound) => sum + Number(outbound.count), 0);
        const dayOutboundWeight = dayRecords.outbounds.reduce((sum, outbound) => sum + Number(outbound.totalWeight), 0);
        const dayOutboundAmount = dayRecords.outbounds.reduce((sum, outbound) => sum + Number(outbound.totalAmount), 0);

        const li = document.createElement('li');
        li.innerHTML = `
            <div class="date-item-content" onclick="showDailyDetailsPage('${date}')">
                <h4>${date}</h4>
                <p>入库: ${dayTotalItems}件, ${Math.trunc(dayTotalWeight)}斤, ${Math.trunc(dayTotalAmount)}元</p>
                <p>出库: ${dayOutboundItems}件, ${Math.trunc(dayOutboundWeight)}斤, ${Math.trunc(dayOutboundAmount)}元</p>
                <p>支出: ${Math.trunc(dayTotalExpense)}元</p>
            </div>
            <button class="delete-date-btn" onclick="deleteDateRecords('${date}')" style="background: #ff4444; color: white; border: none; padding: 5px 10px; border-radius: 3px; cursor: pointer; margin-left: 10px;">删除</button>
        `;
        dateList.appendChild(li);
    }
}

async function showDailyDetailsPage(date) {
    currentDate = date;
    navigateTo('daily-details-page');

    // Format date for display
    const dateObj = new Date(date);
    const formattedDate = dateObj.toLocaleDateString('zh-CN', {
        year: 'numeric',
        month: 'long',
        day: 'numeric'
    });
    document.getElementById('date-header').textContent = formattedDate;
    document.getElementById('main-title').textContent = formattedDate;
    document.getElementById('back-btn').classList.remove('hidden');
    document.getElementById('back-btn').textContent = '← 返回项目首页';

    const entries = await getEntries(currentProjectId, date);
    const expenses = await getExpenses(currentProjectId, date);
    const outbounds = await getOutbounds(currentProjectId, date);

    // Daily summary
    const dayTotalItems = entries.reduce((sum, entry) => sum + Number(entry.count), 0);
    const dayTotalWeight = entries.reduce((sum, entry) => sum + Number(entry.totalWeight), 0);
    const dayTotalAmount = entries.reduce((sum, entry) => sum + Number(entry.totalAmount), 0);
    
    const dayOutboundItems = outbounds.reduce((sum, outbound) => sum + Number(outbound.count), 0);
    const dayOutboundWeight = outbounds.reduce((sum, outbound) => sum + Number(outbound.totalWeight), 0);
    const dayOutboundAmount = outbounds.reduce((sum, outbound) => sum + Number(outbound.totalAmount), 0);
    
    const expenseByType = expenses.reduce((acc, expense) => {
        acc[expense.category] = (acc[expense.category] || 0) + Number(expense.amount);
        return acc;
    }, {});
    const dayTotalExpense = Object.values(expenseByType).reduce((sum, amount) => sum + amount, 0);

    // Build expense details for summary
    let expenseDetails = '';
    if (expenses.length > 0) {
        // Group expenses by category for better display
        const categoryIcons = {
            '人工费': '👷',
            '代办费': '📋',
            '装车费': '🚛',
            '吃饭费用': '🍽️',
            '加油费用': '⛽',
            '车费': '🚗',
            '包装费用': '📦'
        };
        
        const expenseByCategory = expenses.reduce((acc, expense) => {
            if (!acc[expense.category]) {
                acc[expense.category] = [];
            }
            acc[expense.category].push(expense);
            return acc;
        }, {});
        
        expenseDetails = Object.entries(expenseByCategory).map(([category, categoryExpenses]) => {
            const icon = categoryIcons[category] || '💰';
            const categoryTotal = categoryExpenses.reduce((sum, exp) => sum + Number(exp.amount), 0);
            const details = categoryExpenses.map(exp => 
                exp.remarks ? `<small style="color: #666; font-style: italic;">  └ ${exp.remarks}</small>` : ''
            ).filter(detail => detail).join('<br>');
            
            return `<p>${icon} ${category}: <span class="summary-value">${Math.trunc(categoryTotal).toLocaleString()}元</span>${details ? '<br>' + details : ''}</p>`;
        }).join('');
    } else {
        expenseDetails = '<p style="color: #999; font-style: italic;">📝 无费用记录</p>';
    }

    document.getElementById('daily-summary').innerHTML = `
        <div class="summary-section">
            <h3>📦 当日入库</h3>
            <p>总件数: <span class="summary-value">${dayTotalItems.toLocaleString()}</span></p>
            <p>总斤数: <span class="summary-value">${Math.trunc(dayTotalWeight)}</span></p>
<p>总入库金额: <span class="summary-value">${Math.trunc(dayTotalAmount).toLocaleString()}元</span></p>
        </div>
        
        <div class="summary-section">
            <h3>📤 当日出库</h3>
            <p>总件数: <span class="summary-value">${dayOutboundItems.toLocaleString()}</span></p>
            <p>总斤数: <span class="summary-value">${Math.trunc(dayOutboundWeight)}</span></p>
<p>总出库金额: <span class="summary-value">${Math.trunc(dayOutboundAmount).toLocaleString()}元</span></p>
        </div>
        
        <div class="summary-section">
            <h3>💰 当日费用</h3>
            ${expenseDetails}
            <p style="margin-top: 15px; padding-top: 15px; border-top: 2px solid #eee;"><strong>总支出: ${Math.trunc(dayTotalExpense).toLocaleString()}元</strong></p>
        </div>
    `;

    // Entry records list
    const entryRecordsList = document.getElementById('entry-records-list');
    entryRecordsList.innerHTML = '';

    if (entries.length === 0) {
        entryRecordsList.innerHTML = '<p>无入库记录</p>';
    } else {
        entries.forEach(entry => {
            const li = document.createElement('li');
            li.innerHTML = `
                <strong>${entry.itemName}</strong><br>
                件数: ${entry.count}, 单件重量: ${entry.weight}斤, 单价: ${entry.price}元/斤<br>
                总斤数: ${Math.trunc(entry.totalWeight)}, 总金额: ${Math.trunc(entry.totalAmount)}元<br>
                姓名: ${entry.personName || ''}, 身份证号: ${entry.idCard || ''}, 电话: ${entry.phone || ''}<br>
                备注: ${entry.remarks || ''}<br>
                <small style="color: #666;">ID: ${entry.id}</small><br>
                <div class="record-actions" style="margin-top: 10px;">
                    <button class="edit-btn" onclick="editEntryRecord(${entry.id})" style="background: #FFC107; color: white; border: none; padding: 5px 10px; margin-right: 5px; border-radius: 3px; cursor: pointer;">✏️ 修改</button>
                    <button class="delete-btn" onclick="deleteRecord(${entry.id}, 'entry')" style="background: #f44336; color: white; border: none; padding: 5px 10px; border-radius: 3px; cursor: pointer;">🗑️ 删除</button>
                </div>
            `;
            entryRecordsList.appendChild(li);
        });
    }

    // Expense records list
    const expenseRecordsList = document.getElementById('expense-records-list');
    expenseRecordsList.innerHTML = '';

    if (expenses.length === 0) {
        expenseRecordsList.innerHTML = '<p>无费用记录</p>';
    } else {
        expenses.forEach(expense => {
            const li = document.createElement('li');
            li.className = 'expense-record-card';
            
            li.innerHTML = `
                <div class="expense-header">
                    <strong>${expense.category}:</strong> ${Math.trunc(expense.amount)}元
                </div>
                ${expense.remarks ? `<div class="expense-remarks">备注: ${expense.remarks}</div>` : ''}
                <div class="record-actions" style="margin-top: 10px;">
                    <button class="edit-btn" onclick="editExpenseRecord(${expense.id})" style="background: #FFC107; color: white; border: none; padding: 5px 10px; margin-right: 5px; border-radius: 3px; cursor: pointer;">✏️ 修改</button>
                    <button class="delete-btn" onclick="deleteRecord(${expense.id}, 'expense')" style="background: #f44336; color: white; border: none; padding: 5px 10px; border-radius: 3px; cursor: pointer;">🗑️ 删除</button>
                </div>
            `;
            expenseRecordsList.appendChild(li);
        });
    }

    // Outbound records list
    const outboundRecordsList = document.getElementById('outbound-records-list');
    outboundRecordsList.innerHTML = '';

    if (outbounds.length === 0) {
        outboundRecordsList.innerHTML = '<p>无出库记录</p>';
    } else {
        outbounds.forEach(outbound => {
            const li = document.createElement('li');
            li.innerHTML = `
                <strong>${outbound.itemName}</strong><br>
                件数: ${outbound.count}, 单件重量: ${outbound.weight}斤, 单价: ${outbound.price}元/斤<br>
                总斤数: ${Math.trunc(outbound.totalWeight)}, 总金额: ${Math.trunc(outbound.totalAmount)}元<br>
                买方: ${outbound.buyer || ''}, 电话: ${outbound.buyerPhone || ''}<br>
                备注: ${outbound.remarks || ''}<br>
                <small style="color: #666;">ID: ${outbound.id}</small><br>
                <div class="record-actions" style="margin-top: 10px;">
                    <button class="edit-btn" onclick="editOutboundRecord(${outbound.id})" style="background: #FFC107; color: white; border: none; padding: 5px 10px; margin-right: 5px; border-radius: 3px; cursor: pointer;">✏️ 修改</button>
                    <button class="delete-btn" onclick="deleteRecord(${outbound.id}, 'outbound')" style="background: #f44336; color: white; border: none; padding: 5px 10px; border-radius: 3px; cursor: pointer;">🗑️ 删除</button>
                </div>
            `;
            outboundRecordsList.appendChild(li);
        });
    }
}

// 切换费用类别展开/收起状态
function toggleExpenseCategory(categoryId) {
    const expenseItems = document.getElementById(categoryId);
    const toggleIcon = document.getElementById(categoryId + '-icon');
    
    if (expenseItems.style.display === 'none') {
        expenseItems.style.display = 'block';
        toggleIcon.textContent = '▲';
    } else {
        expenseItems.style.display = 'none';
        toggleIcon.textContent = '▼';
    }
}

// 将函数暴露到全局作用域
window.toggleExpenseCategory = toggleExpenseCategory;


// --- Event Handlers & Data Logic ---

function handleNewProject() {
    // Create a custom input dialog since prompt() is not supported
    const dialog = document.createElement('div');
    dialog.style.position = 'fixed';
    dialog.style.top = '50%';
    dialog.style.left = '50%';
    dialog.style.transform = 'translate(-50%, -50%)';
    dialog.style.backgroundColor = 'white';
    dialog.style.border = '2px solid #ccc';
    dialog.style.borderRadius = '8px';
    dialog.style.padding = '20px';
    dialog.style.boxShadow = '0 4px 8px rgba(0,0,0,0.3)';
    dialog.style.zIndex = '1000';
    dialog.style.minWidth = '300px';
    
    const overlay = document.createElement('div');
    overlay.style.position = 'fixed';
    overlay.style.top = '0';
    overlay.style.left = '0';
    overlay.style.width = '100%';
    overlay.style.height = '100%';
    overlay.style.backgroundColor = 'rgba(0,0,0,0.5)';
    overlay.style.zIndex = '999';
    
    const title = document.createElement('h3');
    title.textContent = '创建新项目';
    title.style.margin = '0 0 15px 0';
    title.style.color = '#333';
    
    const input = document.createElement('input');
    input.type = 'text';
    input.placeholder = '请输入项目名称';
    input.style.width = '100%';
    input.style.padding = '10px';
    input.style.border = '1px solid #ccc';
    input.style.borderRadius = '4px';
    input.style.fontSize = '16px';
    input.style.marginBottom = '15px';
    input.style.boxSizing = 'border-box';
    
    const buttonContainer = document.createElement('div');
    buttonContainer.style.textAlign = 'right';
    
    const cancelBtn = document.createElement('button');
    cancelBtn.textContent = '取消';
    cancelBtn.style.padding = '8px 16px';
    cancelBtn.style.marginRight = '10px';
    cancelBtn.style.border = '1px solid #ccc';
    cancelBtn.style.borderRadius = '4px';
    cancelBtn.style.backgroundColor = '#f5f5f5';
    cancelBtn.style.cursor = 'pointer';
    
    const confirmBtn = document.createElement('button');
    confirmBtn.textContent = '确定';
    confirmBtn.style.padding = '8px 16px';
    confirmBtn.style.border = 'none';
    confirmBtn.style.borderRadius = '4px';
    confirmBtn.style.backgroundColor = '#007bff';
    confirmBtn.style.color = 'white';
    confirmBtn.style.cursor = 'pointer';
    
    function closeDialog() {
        document.body.removeChild(overlay);
        document.body.removeChild(dialog);
    }
    
    cancelBtn.addEventListener('click', closeDialog);
    overlay.addEventListener('click', closeDialog);
    
    confirmBtn.addEventListener('click', () => {
        const projectName = input.value.trim();
        if (projectName !== '') {
            closeDialog();
            addProject(projectName).then(() => {
                showProjectListPage();
            }).catch(error => {
                console.error('Error adding project:', error);
                alert('创建项目失败: ' + error.message);
            });
        } else {
            alert('请输入项目名称');
            input.focus();
        }
    });
    
    input.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            confirmBtn.click();
        } else if (e.key === 'Escape') {
            closeDialog();
        }
    });
    
    buttonContainer.appendChild(cancelBtn);
    buttonContainer.appendChild(confirmBtn);
    
    dialog.appendChild(title);
    dialog.appendChild(input);
    dialog.appendChild(buttonContainer);
    
    document.body.appendChild(overlay);
    document.body.appendChild(dialog);
    
    input.focus();
}

async function handleDeleteProject(projectId, projectName) {
    if (confirm(`确定要删除项目 "${projectName}" 吗？\n\n注意：这将删除该项目下的所有入库记录和费用记录，此操作不可撤销！`)) {
        try {
            await deleteProject(projectId);
            alert('项目删除成功！');
            showProjectListPage(); // Refresh the project list
        } catch (error) {
            console.error('Error deleting project:', error);
            alert('删除项目失败: ' + error.message);
        }
    }
}

async function handleEntryFormSubmit(event) {
    event.preventDefault();
    const form = event.target;
    const entryId = form.elements['entry-id'].value; // Check for an ID

    const count = parseFloat(form.elements['item-count'].value) || 0;
    const weight = parseFloat(form.elements['item-weight'].value) || 0;
    const price = parseFloat(form.elements['item-price'].value) || 0;

    if (!currentDate) {
        alert('请先选择一个日期页面');
        return;
    }

    const recordData = {
        projectId: currentProjectId,
        date: currentDate,
        itemName: form.elements['item-name'].value,
        count: count,
        weight: weight,
        price: price,
        totalWeight: count * weight,
        totalAmount: count * weight * price,
        remarks: form.elements['item-remarks'].value,
        personName: form.elements['item-name-person'].value,
        idCard: form.elements['item-id-card'].value,
        phone: form.elements['item-phone'].value
    };

    // Save form data to memory for new entries
    if (!entryId) {
        saveEntryFormMemory({
            itemName: recordData.itemName,
            weight: weight,
            price: price,
            personName: recordData.personName,
            idCard: recordData.idCard,
            phone: recordData.phone
        });
    }

    try {
        if (entryId) {
            recordData.id = parseInt(entryId, 10);
            await updateEntry(recordData);
            console.log('Entry updated:', recordData);
        } else {
            const newId = await addEntry(recordData);
            console.log('New entry added with ID:', newId);
        }

        hideModal('add-entry-modal');
        showDailyDetailsPage(currentDate);
    } catch (error) {
        console.error('Error saving entry:', error);
        alert('保存失败: ' + error.message);
    }
}

async function handleExpenseFormSubmit(event) {
    event.preventDefault();
    const form = event.target;
    const expenseId = form.elements['expense-id'].value;
    const date = currentDate;

    if (!date) {
        alert('请选择一个日期');
        return;
    }

    if (expenseId) {
        // If we have an ID, it means we are editing a single expense category.
        const allExpenses = await getExpenses(currentProjectId, date);
        const originalRecord = allExpenses.find(exp => exp.id === parseInt(expenseId, 10));
        const category = originalRecord.category;
        let amount = 0;
        let remarks = '';

        if (category === '人工费') {
            amount = form.elements['labor-cost'].value;
            remarks = form.elements['labor-remarks'].value;
        } else if (category === '代办费') {
            amount = form.elements['agency-cost'].value;
            remarks = form.elements['agency-remarks'].value;
        } else if (category === '装车费') {
            amount = form.elements['loading-cost'].value;
            remarks = form.elements['loading-remarks'].value;
        } else if (category === '吃饭费用') {
            amount = form.elements['meal-cost'].value;
            remarks = form.elements['meal-remarks'].value;
        } else if (category === '加油费用') {
            amount = form.elements['fuel-cost'].value;
            remarks = form.elements['fuel-remarks'].value;
        } else if (category === '车费') {
            amount = form.elements['transport-cost'].value;
            remarks = form.elements['transport-remarks'].value;
        } else if (category === '包装费用') {
            amount = form.elements['packaging-cost'].value;
            remarks = form.elements['packaging-remarks'].value;
        }

        if (amount && Number(amount) > 0) {
            const updatedExpense = {
                id: parseInt(expenseId, 10),
                projectId: currentProjectId,
                date: date,
                category: category,
                amount: Number(amount),
                remarks: remarks || ''
            };
            await updateExpense(updatedExpense);
        } else {
            // If amount is 0 or empty, delete the record
            await deleteExpense(parseInt(expenseId, 10));
        }
    } else {
        // Adding new records
        const expenseCategories = [
            { category: '人工费', amount: form.elements['labor-cost'].value, remarks: form.elements['labor-remarks'].value },
            { category: '代办费', amount: form.elements['agency-cost'].value, remarks: form.elements['agency-remarks'].value },
            { category: '装车费', amount: form.elements['loading-cost'].value, remarks: form.elements['loading-remarks'].value },
            { category: '吃饭费用', amount: form.elements['meal-cost'].value, remarks: form.elements['meal-remarks'].value },
            { category: '加油费用', amount: form.elements['fuel-cost'].value, remarks: form.elements['fuel-remarks'].value },
            { category: '车费', amount: form.elements['transport-cost'].value, remarks: form.elements['transport-remarks'].value },
            { category: '包装费用', amount: form.elements['packaging-cost'].value, remarks: form.elements['packaging-remarks'].value }
        ];



        for (const expenseData of expenseCategories) {
            if (expenseData.amount && Number(expenseData.amount) > 0) {
                const newExpense = {
                    projectId: currentProjectId,
                    date: date,
                    category: expenseData.category,
                    amount: Number(expenseData.amount),
                    remarks: expenseData.remarks || ''
                };
                await addExpense(newExpense);
            }
        }
    }

    hideModal('add-expense-modal');
    showDailyDetailsPage(date);
}

// addContextMenu函数已被移除，现在使用直接的按钮方式

async function editEntryRecord(entryId) {
    console.log('editEntryRecord called with ID:', entryId);
    try {
        // Get all entries for current project and date
        const entries = await getEntries(currentProjectId, currentDate);
        const record = entries.find(entry => entry.id === entryId);
        
        if (!record) {
            alert('找不到要编辑的记录');
            return;
        }
        
        const form = document.getElementById('add-entry-form');
        form.reset();
        
        form.elements['entry-id'].value = record.id;
        form.elements['item-name'].value = record.itemName;
        form.elements['item-count'].value = record.count;
        form.elements['item-weight'].value = record.weight;
        form.elements['item-price'].value = record.price;
        form.elements['item-remarks'].value = record.remarks || '';
        form.elements['item-name-person'].value = record.personName || '';
        form.elements['item-id-card'].value = record.idCard || '';
        form.elements['item-phone'].value = record.phone || '';
        console.log('Entry form populated, showing modal');
        showModal('add-entry-modal');
    } catch (error) {
        console.error('Error in editEntryRecord:', error);
        alert('编辑失败: ' + error.message);
    }
}

async function editExpenseRecord(expenseId) {
    console.log('editExpenseRecord called with ID:', expenseId);
    try {
        // Get all expenses for current project and date
        const expenses = await getExpenses(currentProjectId, currentDate);
        const record = expenses.find(expense => expense.id === expenseId);
        
        if (!record) {
            alert('找不到要编辑的记录');
            return;
        }
        
        const form = document.getElementById('add-expense-form');
        form.reset();
        
        form.elements['expense-id'].value = record.id;
        
        // Clear all fields first
        form.elements['labor-cost'].value = '';
        form.elements['labor-remarks'].value = '';
        form.elements['agency-cost'].value = '';
        form.elements['agency-remarks'].value = '';
        form.elements['loading-cost'].value = '';
        form.elements['loading-remarks'].value = '';
        form.elements['meal-cost'].value = '';
        form.elements['meal-remarks'].value = '';
        form.elements['fuel-cost'].value = '';
        form.elements['fuel-remarks'].value = '';
        form.elements['transport-cost'].value = '';
        form.elements['transport-remarks'].value = '';
        form.elements['packaging-cost'].value = '';
        form.elements['packaging-remarks'].value = '';
        
        // Populate the specific category field
        if (record.category === '人工费') {
            form.elements['labor-cost'].value = record.amount;
            form.elements['labor-remarks'].value = record.remarks || '';
        } else if (record.category === '代办费') {
            form.elements['agency-cost'].value = record.amount;
            form.elements['agency-remarks'].value = record.remarks || '';
        } else if (record.category === '装车费') {
            form.elements['loading-cost'].value = record.amount;
            form.elements['loading-remarks'].value = record.remarks || '';
        } else if (record.category === '吃饭费用') {
            form.elements['meal-cost'].value = record.amount;
            form.elements['meal-remarks'].value = record.remarks || '';
        } else if (record.category === '加油费用') {
            form.elements['fuel-cost'].value = record.amount;
            form.elements['fuel-remarks'].value = record.remarks || '';
        } else if (record.category === '车费') {
            form.elements['transport-cost'].value = record.amount;
            form.elements['transport-remarks'].value = record.remarks || '';
        } else if (record.category === '包装费用') {
            form.elements['packaging-cost'].value = record.amount;
            form.elements['packaging-remarks'].value = record.remarks || '';
        }
        
        console.log('Expense form populated, showing modal');
        showModal('add-expense-modal');
    } catch (error) {
        console.error('Error in editExpenseRecord:', error);
        alert('编辑失败: ' + error.message);
    }
}

async function deleteRecord(id, type) {
    console.log('deleteRecord called with:', { id, type, currentDate });
    console.log('ID type:', typeof id, 'ID value:', id);
    
    if (confirm('确定要删除这条记录吗?')) {
        try {
            // Convert id to number if it's a string
            const numericId = typeof id === 'string' ? parseInt(id, 10) : id;
            console.log('Converted ID:', numericId, 'type:', typeof numericId);
            
            if (type === 'entry') {
                console.log('Deleting entry with id:', numericId);
                await deleteEntry(numericId);
                console.log('Entry deleted successfully');
            } else if (type === 'expense') {
                console.log('Deleting expense with id:', numericId);
                await deleteExpense(numericId);
                console.log('Expense deleted successfully');
            } else if (type === 'outbound') {
                console.log('Deleting outbound with id:', numericId);
                await deleteOutbound(numericId);
                console.log('Outbound deleted successfully');
            }
            console.log('Refreshing page with date:', currentDate);
            showDailyDetailsPage(currentDate);
        } catch (error) {
            console.error('Error deleting record:', error);
            alert('删除失败: ' + error.message);
        }
    }
}

async function deleteDateRecords(date) {
    console.log('deleteDateRecords called with date:', date);
    
    if (confirm(`确定要删除 ${date} 的所有记录吗？此操作不可撤销。`)) {
        try {
            // Get all entries, expenses and outbounds for this date
            const entries = await getEntries(currentProjectId, date);
            const expenses = await getExpenses(currentProjectId, date);
            const outbounds = await getOutbounds(currentProjectId, date);
            
            console.log(`Found ${entries.length} entries, ${expenses.length} expenses and ${outbounds.length} outbounds for date ${date}`);
            
            // Delete all entries for this date
            for (const entry of entries) {
                await deleteEntry(entry.id);
                console.log('Deleted entry:', entry.id);
            }
            
            // Delete all expenses for this date
            for (const expense of expenses) {
                await deleteExpense(expense.id);
                console.log('Deleted expense:', expense.id);
            }
            
            // Delete all outbounds for this date
            for (const outbound of outbounds) {
                await deleteOutbound(outbound.id);
                console.log('Deleted outbound:', outbound.id);
            }
            
            console.log(`Successfully deleted all records for date ${date}`);
            alert(`已成功删除 ${date} 的所有记录`);
            
            // Refresh the project page
            showProjectPage(currentProjectId, currentProjectName);
        } catch (error) {
            console.error('Error deleting date records:', error);
            alert('删除失败: ' + error.message);
        }
    }
}


// --- UI Helpers ---

function navigateTo(pageId) {
    document.querySelectorAll('main > div').forEach(page => {
        page.classList.add('hidden');
    });
    document.getElementById(pageId).classList.remove('hidden');
}

function showModal(modalId) {
    document.getElementById(modalId).classList.remove('hidden');
    
    // Load form memory data when showing modals
    if (modalId === 'add-entry-modal') {
        loadEntryFormMemory();

    } else if (modalId === 'add-outbound-modal') {
        loadOutboundFormMemory();
    }
}

function hideModal(modalId) {
    const modal = document.getElementById(modalId);
    modal.classList.add('hidden');
    const form = modal.querySelector('form');
    form.reset();
    
    // Clear hidden ID fields
    if (modalId === 'add-entry-modal') {
        form.elements['entry-id'].value = '';
    } else if (modalId === 'add-expense-modal') {
        form.elements['expense-id'].value = '';
    }
}

// Entry Form Memory Functions
function saveEntryFormMemory(data) {
    localStorage.setItem('entryFormMemory', JSON.stringify(data));
}

function loadEntryFormMemory() {
    // Only load memory if not editing an existing record
    const form = document.getElementById('add-entry-form');
    if (form.elements['entry-id'].value) return;
    
    const savedData = localStorage.getItem('entryFormMemory');
    if (savedData) {
        try {
            const data = JSON.parse(savedData);
            const form = document.getElementById('add-entry-form');
            
            if (data.itemName) form.elements['item-name'].value = data.itemName;
            if (data.weight) form.elements['item-weight'].value = data.weight;
            if (data.price) form.elements['item-price'].value = data.price;
            if (data.personName) form.elements['item-name-person'].value = data.personName;
            if (data.idCard) form.elements['item-id-card'].value = data.idCard;
            if (data.phone) form.elements['item-phone'].value = data.phone;
        } catch (e) {
            console.error('Failed to load entry form memory:', e);
        }
    }
}

function clearEntryFormMemory() {
    localStorage.removeItem('entryFormMemory');
}



// Outbound Form Memory Functions
function saveOutboundFormMemory(data) {
    localStorage.setItem('outboundFormMemory', JSON.stringify(data));
}

function loadOutboundFormMemory() {
    // Only load memory if not editing an existing record
    const form = document.getElementById('add-outbound-form');
    if (form.elements['outbound-id'].value) return;
    
    const savedData = localStorage.getItem('outboundFormMemory');
    if (savedData) {
        try {
            const data = JSON.parse(savedData);
            if (data.itemName) form.elements['outbound-item-name'].value = data.itemName;
            if (data.weight) form.elements['outbound-weight'].value = data.weight;
            if (data.price) form.elements['outbound-price'].value = data.price;
            if (data.buyer) form.elements['outbound-buyer'].value = data.buyer;
            if (data.buyerPhone) form.elements['outbound-buyer-phone'].value = data.buyerPhone;
            if (data.remarks) form.elements['outbound-remarks'].value = data.remarks;
        } catch (error) {
            console.error('Error loading outbound form memory:', error);
        }
    }
}

function clearOutboundFormMemory() {
    localStorage.removeItem('outboundFormMemory');
}

// --- Outbound Functions ---

function showOutboundModal() {
    // Clear form
    document.getElementById('add-outbound-form').reset();
    document.getElementById('outbound-id').value = '';
    
    // Set default date to today
    const today = new Date().toISOString().split('T')[0];
    document.getElementById('outbound-date').value = today;
    
    // Reset manual input flags
    const weightInput = document.getElementById('outbound-weight');
    const priceInput = document.getElementById('outbound-price');
    weightInput.dataset.manualInput = 'false';
    priceInput.dataset.manualInput = 'false';
    
    // Add event listeners
    const itemNameInput = document.getElementById('outbound-item-name');
    itemNameInput.removeEventListener('input', handleOutboundItemNameChange);
    itemNameInput.addEventListener('input', handleOutboundItemNameChange);
    
    // Track manual input for weight and price
    weightInput.removeEventListener('input', handleManualWeightInput);
    weightInput.addEventListener('input', handleManualWeightInput);
    priceInput.removeEventListener('input', handleManualPriceInput);
    priceInput.addEventListener('input', handleManualPriceInput);
    
    showModal('add-outbound-modal');
}

// Track manual input for weight
function handleManualWeightInput(event) {
    event.target.dataset.manualInput = 'true';
}

// Track manual input for price
function handleManualPriceInput(event) {
    event.target.dataset.manualInput = 'true';
}

// Function to handle item name change and auto-fill weight and price
async function handleOutboundItemNameChange(event) {
    const itemName = event.target.value.trim();
    const weightInput = document.getElementById('outbound-weight');
    const priceInput = document.getElementById('outbound-price');
    
    // Only auto-fill if not manually entered and fields are empty
    const weightManualInput = weightInput.dataset.manualInput === 'true';
    const priceManualInput = priceInput.dataset.manualInput === 'true';
    
    if (itemName && (!weightInput.value || !weightManualInput) && (!priceInput.value || !priceManualInput)) {
        try {
            // 只搜索当前项目下的入库记录
            const entries = await getEntries(currentProjectId);
            
            // 在当前项目的入库记录中查找匹配的物品名称
            const matchingEntry = entries
                .filter(entry => {
                    // 确保只在当前项目的数据中搜索
                    return entry.projectId === currentProjectId && 
                           entry.itemName && 
                           entry.itemName.toLowerCase().includes(itemName.toLowerCase());
                })
                .sort((a, b) => new Date(b.date) - new Date(a.date))[0];
            
            if (matchingEntry) {
                console.log(`找到匹配的入库记录: ${matchingEntry.itemName} (项目ID: ${matchingEntry.projectId})`);
                
                // Auto-fill weight if not manually entered
                if (!weightManualInput) {
                    weightInput.value = matchingEntry.weight;
                    weightInput.style.backgroundColor = '#e8f5e8';
                    setTimeout(() => {
                        weightInput.style.backgroundColor = '';
                    }, 2000);
                }
                
                // Auto-fill price if not manually entered
                if (!priceManualInput) {
                    priceInput.value = matchingEntry.price;
                    priceInput.style.backgroundColor = '#e8f5e8';
                    setTimeout(() => {
                        priceInput.style.backgroundColor = '';
                    }, 2000);
                }
            } else {
                console.log(`在当前项目(ID: ${currentProjectId})中未找到匹配的物品名称: ${itemName}`);
            }
        } catch (error) {
            console.error('Error fetching entries for auto-fill:', error);
        }
    }
}

async function handleOutboundFormSubmit(event) {
    event.preventDefault();
    
    const outboundId = document.getElementById('outbound-id').value;
    const date = document.getElementById('outbound-date').value || new Date().toISOString().split('T')[0];
    const itemName = document.getElementById('outbound-item-name').value || '未指定物品';
    const count = parseFloat(document.getElementById('outbound-count').value);
    const weight = parseFloat(document.getElementById('outbound-weight').value) || 0;
    const price = parseFloat(document.getElementById('outbound-price').value) || 0;
    const buyer = document.getElementById('outbound-buyer').value;
    const buyerPhone = document.getElementById('outbound-buyer-phone').value;
    const remarks = document.getElementById('outbound-remarks').value;
    
    // 验证必填字段
    if (!count || count <= 0) {
        alert('请输入有效的出库件数');
        return;
    }
    
    const totalWeight = count * weight;
    const totalAmount = totalWeight * price;
    
    const outboundData = {
        projectId: currentProjectId,
        date,
        itemName,
        count,
        weight,
        price,
        totalWeight,
        totalAmount,
        buyer,
        buyerPhone,
        remarks,
        isOutbound: true
    };
    
    try {
        if (outboundId) {
            // Update existing outbound
            outboundData.id = parseInt(outboundId);
            await updateOutbound(outboundData);
        } else {
            // Add new outbound
            await addOutbound(outboundData);
            // Save form memory for new records only
            saveOutboundFormMemory({
                itemName,
                weight,
                price,
                buyer,
                buyerPhone,
                remarks
            });
        }
        
        hideModal('add-outbound-modal');
        
        // 强制刷新当前页面数据
        console.log('出库记录保存成功，开始刷新页面数据');
        console.log('currentDate:', currentDate);
        console.log('currentProjectId:', currentProjectId);
        
        // 直接刷新，不依赖页面检测
        if (currentDate) {
            console.log('刷新每日详情页面');
            showDailyDetailsPage(currentDate);
        } else if (currentProjectId) {
            console.log('刷新项目主页');
            showProjectPage(currentProjectId, currentProjectName);
        } else {
            console.log('无法确定当前页面，刷新项目列表');
            showProjectListPage();
        }
    } catch (error) {
        console.error('Error saving outbound record:', error);
        alert('保存出库记录时出错');
    }
}

async function editOutboundRecord(outboundId) {
    try {
        const outbounds = await getOutbounds(currentProjectId);
        const outbound = outbounds.find(o => o.id === outboundId);
        
        if (outbound) {
            document.getElementById('outbound-id').value = outbound.id;
            document.getElementById('outbound-date').value = outbound.date;
            document.getElementById('outbound-item-name').value = outbound.itemName;
            document.getElementById('outbound-count').value = outbound.count;
            document.getElementById('outbound-weight').value = outbound.weight;
            document.getElementById('outbound-price').value = outbound.price;
            document.getElementById('outbound-buyer').value = outbound.buyer || '';
            document.getElementById('outbound-buyer-phone').value = outbound.buyerPhone || '';
            document.getElementById('outbound-remarks').value = outbound.remarks || '';
            
            // Set manual input flags to true since these are existing values
            const weightInput = document.getElementById('outbound-weight');
            const priceInput = document.getElementById('outbound-price');
            weightInput.dataset.manualInput = 'true';
            priceInput.dataset.manualInput = 'true';
            
            // Add event listeners for editing mode
            const itemNameInput = document.getElementById('outbound-item-name');
            itemNameInput.removeEventListener('input', handleOutboundItemNameChange);
            itemNameInput.addEventListener('input', handleOutboundItemNameChange);
            
            // Track manual input for weight and price
            weightInput.removeEventListener('input', handleManualWeightInput);
            weightInput.addEventListener('input', handleManualWeightInput);
            priceInput.removeEventListener('input', handleManualPriceInput);
            priceInput.addEventListener('input', handleManualPriceInput);
            
            showModal('add-outbound-modal');
        }
    } catch (error) {
        console.error('Error loading outbound record:', error);
        alert('加载出库记录失败');
    }
}

// --- 统计页面功能 ---

async function showStatisticsPage() {
    navigateTo('statistics-page');
    document.getElementById('main-title').textContent = '📊 统计报表';
    document.getElementById('back-btn').classList.remove('hidden');
    
    await calculateAndDisplayStatistics();
}

async function calculateAndDisplayStatistics() {
    try {
        const projects = await getProjects();
        
        let totalEntryCount = 0;
        let totalEntryWeight = 0;
        let totalEntryAmount = 0;
        let totalOutboundCount = 0;
        let totalOutboundWeight = 0;
        let totalOutboundAmount = 0;
        let totalExpenses = 0;
        
        const priceCategories = new Map();
        const weightCategories = new Map();
        const nameCategories = new Map();
        const projectStats = [];
        const allExpenseDetails = [];
        const allEntries = [];
        const allOutbounds = [];
        const productNames = new Set();
        
        for (const project of projects) {
            const entries = await getEntries(project.id);
            const outbounds = await getOutbounds(project.id);
            const expenses = await getExpenses(project.id);
            
            let projectEntryCount = 0;
            let projectEntryWeight = 0;
            let projectEntryAmount = 0;
            let projectOutboundCount = 0;
            let projectOutboundWeight = 0;
            let projectOutboundAmount = 0;
            let projectExpenses = 0;
            
            // 统计入库数据
            entries.forEach(entry => {
                const count = parseInt(entry.count) || 0;
                const weight = parseFloat(entry.weight) || 0;
                const price = parseFloat(entry.price) || 0;
                const totalWeight = count * weight;
                // 使用count * weight * price计算金额
                const amount = Math.trunc(count * weight * price);
                
                // 收集所有入库记录和品名，添加项目名称
                allEntries.push({
                    ...entry,
                    projectName: project.name
                });
                productNames.add(entry.itemName || '未命名');
                
                projectEntryCount += count;
                projectEntryWeight += totalWeight;
                projectEntryAmount += amount;
                
                totalEntryCount += count;
                totalEntryWeight += totalWeight;
                totalEntryAmount += amount;
                
                // 价格分类统计
                const priceKey = price.toString();
                if (priceCategories.has(priceKey)) {
                    priceCategories.set(priceKey, priceCategories.get(priceKey) + count);
                } else {
                    priceCategories.set(priceKey, count);
                }
                
                // 重量分类统计（按单件重量分类）
                const weightKey = weight.toString();
                if (weightCategories.has(weightKey)) {
                    const existing = weightCategories.get(weightKey);
                    weightCategories.set(weightKey, {
                        count: existing.count + count,
                        totalWeight: existing.totalWeight + totalWeight,
                        totalAmount: existing.totalAmount + amount
                    });
                } else {
                    weightCategories.set(weightKey, {
                        count: count,
                        totalWeight: totalWeight,
                        totalAmount: amount
                    });
                }
                
                // 名称分类统计
                const nameKey = entry.itemName || '未命名';
                if (nameCategories.has(nameKey)) {
                    const existing = nameCategories.get(nameKey);
                    nameCategories.set(nameKey, {
                        count: existing.count + count,
                        totalWeight: existing.totalWeight + totalWeight,
                        totalAmount: existing.totalAmount + amount
                    });
                } else {
                    nameCategories.set(nameKey, {
                        count: count,
                        totalWeight: totalWeight,
                        totalAmount: amount
                    });
                }
            });
            
            // 统计出库数据
            outbounds.forEach(outbound => {
                const count = parseInt(outbound.count) || 0;
                const weight = parseFloat(outbound.weight) || 0;
                const price = parseFloat(outbound.price) || 0;
                const totalWeight = count * weight;
                // 使用count * weight * price计算金额
                const amount = Math.trunc(count * weight * price);
                
                // 收集所有出库记录和品名，添加项目名称
                allOutbounds.push({
                    ...outbound,
                    projectName: project.name
                });
                productNames.add(outbound.itemName || '未命名');
                
                projectOutboundCount += count;
                projectOutboundWeight += totalWeight;
                projectOutboundAmount += amount;
                
                totalOutboundCount += count;
                totalOutboundWeight += totalWeight;
                totalOutboundAmount += amount;
            });
            
            // 统计费用数据
            expenses.forEach(expense => {
                const amount = parseFloat(expense.amount) || 0;
                projectExpenses += amount;
                totalExpenses += amount;
                
                // 收集费用明细
                allExpenseDetails.push({
                    projectId: project.id,
                    projectName: project.name,
                    date: expense.date,
                    category: expense.category,
                    amount: amount,
                    remarks: expense.remarks || ''
                });
            });
            
            projectStats.push({
                name: project.name,
                entryCount: projectEntryCount,
                entryWeight: projectEntryWeight,
                entryAmount: projectEntryAmount,
                outboundCount: projectOutboundCount,
                outboundWeight: projectOutboundWeight,
                outboundAmount: projectOutboundAmount,
                expenses: projectExpenses
            });
        }
        
        // 显示统计数据
        await displayStatistics({
            totalEntryCount,
            totalEntryWeight,
            totalEntryAmount,
            totalOutboundCount,
            totalOutboundWeight,
            totalOutboundAmount,
            totalExpenses,
            priceCategories,
            weightCategories,
            nameCategories,
            projectStats,
            allExpenseDetails,
            allEntries,
            allOutbounds,
            productNames
        });
        
    } catch (error) {
        console.error('Error calculating statistics:', error);
        alert('计算统计数据失败');
    }
}

async function displayStatistics(stats) {
    // 初始化全局品名选择器
    initializeGlobalProductFilter(stats.productNames);
    
    // 计算并显示统计数据
    await updateStatisticsDisplay(stats);
    
    // 设置全局品名过滤器事件监听器
    setupGlobalProductFilterListener(stats);
}

function initializeGlobalProductFilter(productNames) {
    const globalFilter = document.getElementById('global-product-filter');
    
    // 清空现有选项（保留"全部品名"选项）
    globalFilter.innerHTML = '<option value="all">全部品名</option>';
    
    // 添加品名选项
    const sortedNames = Array.from(productNames).sort();
    sortedNames.forEach(name => {
        const option = document.createElement('option');
        option.value = name;
        option.textContent = name;
        globalFilter.appendChild(option);
    });
}

function setupGlobalProductFilterListener(stats) {
    const globalFilter = document.getElementById('global-product-filter');
    
    globalFilter.addEventListener('change', async () => {
        await updateStatisticsDisplay(stats);
        // 同时更新实时库存统计
        const selectedProduct = globalFilter.value;
        await updateInventoryStats(selectedProduct);
    });
}

async function updateStatisticsDisplay(stats) {
    const selectedProduct = document.getElementById('global-product-filter').value;
    
    // 计算过滤后的入库统计
    const filteredEntries = selectedProduct === 'all' 
        ? stats.allEntries 
        : stats.allEntries.filter(entry => (entry.itemName || '未命名') === selectedProduct);
    
    let filteredEntryCount = 0;
    let filteredEntryWeight = 0;
    let filteredEntryAmount = 0;
    
    filteredEntries.forEach(entry => {
        const count = parseInt(entry.count) || 0;
        const weight = parseFloat(entry.weight) || 0;
        const price = parseFloat(entry.price) || 0;
        const totalWeight = count * weight;
        // 使用count * weight * price计算金额
        const entryAmount = Math.trunc(count * weight * price);
        
        filteredEntryCount += count;
        filteredEntryWeight += totalWeight;
        filteredEntryAmount += entryAmount;
    });
    
    // 计算过滤后的出库统计
    const filteredOutbounds = selectedProduct === 'all' 
        ? stats.allOutbounds 
        : stats.allOutbounds.filter(outbound => (outbound.itemName || '未命名') === selectedProduct);
    
    let filteredOutboundCount = 0;
    let filteredOutboundWeight = 0;
    let filteredOutboundAmount = 0;
    
    filteredOutbounds.forEach(outbound => {
        const count = parseInt(outbound.count) || 0;
        const weight = parseFloat(outbound.weight) || 0;
        const price = parseFloat(outbound.price) || 0;
        const totalWeight = count * weight;
        // 使用count * weight * price计算金额
        const outboundAmount = Math.trunc(count * weight * price);
        
        filteredOutboundCount += count;
        filteredOutboundWeight += totalWeight;
        filteredOutboundAmount += outboundAmount;
    });
    
    // 更新显示
    document.getElementById('total-entry-count').textContent = filteredEntryCount;
    document.getElementById('total-entry-weight').textContent = filteredEntryWeight.toFixed(2);
    document.getElementById('total-entry-amount').textContent = filteredEntryAmount.toFixed(2);
    
    document.getElementById('total-outbound-count').textContent = filteredOutboundCount;
    document.getElementById('total-outbound-weight').textContent = filteredOutboundWeight.toFixed(2);
    // 当库存件数为零时，出库金额也显示为零
    const displayOutboundAmount = filteredEntryCount > 0 ? filteredOutboundAmount : 0;
    document.getElementById('total-outbound-amount').textContent = displayOutboundAmount.toFixed(2);
    
    // 计算实时库存 - 先按品名分组计算，再汇总
    const inventoryByProductForTotal = new Map();
    
    // 统计入库数据（记录入库的总重量和总价值，用于计算平均价格）
    filteredEntries.forEach(entry => {
        const productName = entry.itemName || '未命名';
        const count = parseInt(entry.count) || 0;
        const weight = parseFloat(entry.weight) || 0;
        const price = parseFloat(entry.price) || 0;
        const totalWeight = count * weight;
        // 使用count * weight * price计算金额
        const amount = Math.trunc(count * weight * price);
        
        if (!inventoryByProductForTotal.has(productName)) {
            inventoryByProductForTotal.set(productName, {
                entryCount: 0,
                entryWeight: 0,
                entryValue: 0,
                outboundCount: 0,
                outboundWeight: 0
            });
        }
        
        const product = inventoryByProductForTotal.get(productName);
        product.entryCount += count;
        product.entryWeight += totalWeight;
        product.entryValue += amount;
    });
    
    // 减去出库数据（只减去数量和重量，不减去价值）
    filteredOutbounds.forEach(outbound => {
        const productName = outbound.itemName || '未命名';
        const count = parseInt(outbound.count) || 0;
        const weight = parseFloat(outbound.weight) || 0;
        const totalWeight = count * weight;
        
        if (inventoryByProductForTotal.has(productName)) {
            const product = inventoryByProductForTotal.get(productName);
            product.outboundCount += count;
            product.outboundWeight += totalWeight;
        }
    });
    

    
    // 计算过滤后的费用统计（直接根据选定品名过滤）
    const filteredExpenses = selectedProduct === 'all' 
        ? stats.allExpenseDetails 
        : stats.allExpenseDetails.filter(expense => {
            // 查找该项目是否有选定品名的入库或出库记录
            const hasSelectedProduct = stats.allEntries.some(entry => 
                entry.projectName === expense.projectName && (entry.itemName || '未命名') === selectedProduct
            ) || stats.allOutbounds.some(outbound => 
                outbound.projectName === expense.projectName && (outbound.itemName || '未命名') === selectedProduct
            );
            return hasSelectedProduct;
        });
    
    const filteredTotalExpenses = filteredExpenses.reduce((sum, expense) => sum + expense.amount, 0);
    
    // 费用统计
    document.getElementById('total-expenses').textContent = filteredTotalExpenses.toFixed(2);
    
    // 费用明细展示
    const expenseDetailsContainer = document.getElementById('expense-details-stats');
    expenseDetailsContainer.innerHTML = '';
    
    if (filteredExpenses.length === 0) {
        expenseDetailsContainer.innerHTML = '<div style="text-align: center; color: #999; padding: 20px;">暂无费用记录</div>';
    } else {
        // 按类别分组费用
        const expenseByCategory = filteredExpenses.reduce((acc, expense) => {
            if (!acc[expense.category]) {
                acc[expense.category] = [];
            }
            acc[expense.category].push(expense);
            return acc;
        }, {});
        
        // 费用类别图标
        const categoryIcons = {
            '人工费': '👷',
            '代办费': '📋',
            '装车费': '🚛',
            '吃饭费用': '🍽️',
            '加油费用': '⛽',
            '车费': '🚗',
            '包装费用': '📦'
        };
        
        Object.entries(expenseByCategory).forEach(([category, expenses]) => {
            // 按日期排序费用记录（最新日期在前）
            const sortedExpenses = expenses.sort((a, b) => new Date(b.date) - new Date(a.date));
            
            const categoryTotal = sortedExpenses.reduce((sum, exp) => sum + exp.amount, 0);
            const icon = categoryIcons[category] || '💰';
            
            const categorySection = document.createElement('div');
            categorySection.className = 'expense-category-section';
            const categoryId = `expense-category-${category.replace(/\s+/g, '-')}`;
            categorySection.innerHTML = `
                <div class="expense-category-header" onclick="toggleExpenseCategory('${categoryId}')">
                    <div class="expense-category-title">
                        <h4>${icon} ${category}</h4>
                        <span class="category-total">总计: ¥${categoryTotal.toFixed(2)}</span>
                    </div>
                    <span class="expense-toggle-icon" id="${categoryId}-icon">▼</span>
                </div>
                <div class="expense-items" id="${categoryId}" style="display: none;">
                    ${sortedExpenses.map(expense => `
                        <div class="expense-item">
                            <div class="expense-item-info">
                                <span class="expense-project">${expense.projectName}</span>
                                <span class="expense-date">${expense.date}</span>
                                <span class="expense-amount">¥${expense.amount.toFixed(2)}</span>
                            </div>
                            ${expense.remarks ? `<div class="expense-remarks">${expense.remarks}</div>` : ''}
                        </div>
                    `).join('')}
                </div>
            `;
            expenseDetailsContainer.appendChild(categorySection);
        });
    }
    
    // 价格分类统计（过滤后，只统计入库数据）
    const filteredPriceCategories = new Map();
    
    // 根据选定品名过滤入库数据
    const priceFilteredEntries = selectedProduct === 'all' 
        ? filteredEntries 
        : filteredEntries.filter(item => (item.itemName || '未命名') === selectedProduct);
    
    priceFilteredEntries.forEach(item => {
        const price = parseFloat(item.price) || 0;
        const count = parseInt(item.count) || 0;
        if (price > 0) {
            const priceKey = price.toString();
            filteredPriceCategories.set(priceKey, (filteredPriceCategories.get(priceKey) || 0) + count);
        }
    });
    
    const priceCategoryContainer = document.getElementById('price-category-stats');
    priceCategoryContainer.innerHTML = '';
    
    if (filteredPriceCategories.size === 0) {
        priceCategoryContainer.innerHTML = '<div style="text-align: center; color: #999; padding: 20px;">暂无价格分类数据</div>';
        // 清空图表
        const chartCanvas = document.getElementById('price-chart');
        if (window.priceChart) {
            window.priceChart.destroy();
        }
    } else {
        // 按价格排序
        const sortedPrices = Array.from(filteredPriceCategories.entries())
            .sort((a, b) => parseFloat(a[0]) - parseFloat(b[0]));
        
        // 绘制价格曲线图
        const chartCanvas = document.getElementById('price-chart');
        const ctx = chartCanvas.getContext('2d');
        
        // 销毁之前的图表实例
        if (window.priceChart) {
            window.priceChart.destroy();
        }
        
        // 准备图表数据
        const labels = sortedPrices.map(([price]) => `¥${parseFloat(price).toFixed(2)}`);
        const data = sortedPrices.map(([, count]) => count);
        
        // 创建新的图表
        window.priceChart = new Chart(ctx, {
            type: 'line',
            data: {
                labels: labels,
                datasets: [{
                    label: '商品件数',
                    data: data,
                    borderColor: '#2563eb',
                    backgroundColor: 'rgba(37, 99, 235, 0.1)',
                    borderWidth: 2,
                    fill: true,
                    tension: 0.4,
                    pointBackgroundColor: '#2563eb',
                    pointBorderColor: '#ffffff',
                    pointBorderWidth: 2,
                    pointRadius: 5
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    title: {
                        display: true,
                        text: '价格分布曲线图',
                        font: {
                            size: 16,
                            weight: 'bold'
                        }
                    },
                    legend: {
                        display: true,
                        position: 'top'
                    }
                },
                scales: {
                    x: {
                        title: {
                            display: true,
                            text: '价格 (元/斤)'
                        },
                        grid: {
                            display: true,
                            color: 'rgba(0, 0, 0, 0.1)'
                        }
                    },
                    y: {
                        title: {
                            display: true,
                            text: '商品件数'
                        },
                        beginAtZero: true,
                        grid: {
                            display: true,
                            color: 'rgba(0, 0, 0, 0.1)'
                        }
                    }
                },
                interaction: {
                    intersect: false,
                    mode: 'index'
                }
            }
        });
        
        sortedPrices.forEach(([price, count]) => {
            const priceItem = document.createElement('div');
            priceItem.className = 'price-category-item';
            priceItem.innerHTML = `
                <div class="price-category-price">¥${parseFloat(price).toFixed(2)}/斤</div>
                <div class="price-category-count">${count} 件</div>
            `;
            priceCategoryContainer.appendChild(priceItem);
        });
    }
    
    // 重量分类统计（过滤后，只统计入库数据）
    const filteredWeightCategories = new Map();
    
    // 根据选定品名过滤入库数据
    const weightFilteredEntries = selectedProduct === 'all' 
        ? filteredEntries 
        : filteredEntries.filter(item => (item.itemName || '未命名') === selectedProduct);
    
    weightFilteredEntries.forEach(item => {
        const weight = parseFloat(item.weight) || 0;
        const count = parseInt(item.count) || 0;
        const price = parseFloat(item.price) || 0;
        if (weight > 0) {
            const weightKey = weight.toString();
            const totalWeight = count * weight;
            // 使用count * weight * price计算金额
            const totalAmount = Math.trunc(count * weight * price);
            
            if (!filteredWeightCategories.has(weightKey)) {
                filteredWeightCategories.set(weightKey, {
                    count: 0,
                    totalWeight: 0,
                    totalAmount: 0
                });
            }
            
            const data = filteredWeightCategories.get(weightKey);
            data.count += count;
            data.totalWeight += totalWeight;
            data.totalAmount += totalAmount;
        }
    });
    
    const weightCategoryContainer = document.getElementById('weight-category-stats');
    weightCategoryContainer.innerHTML = '';
    
    if (filteredWeightCategories.size === 0) {
        weightCategoryContainer.innerHTML = '<div style="text-align: center; color: #999; padding: 20px;">暂无重量分类数据</div>';
    } else {
        // 按重量排序
        const sortedWeights = Array.from(filteredWeightCategories.entries())
            .sort((a, b) => parseFloat(a[0]) - parseFloat(b[0]));
        
        sortedWeights.forEach(([weight, data]) => {
            const weightItem = document.createElement('div');
            weightItem.className = 'weight-category-item';
            weightItem.innerHTML = `
                <div class="weight-category-header">
                    <h4>⚖️ ${parseFloat(weight).toFixed(2)}斤/件</h4>
                </div>
                <div class="weight-category-details">
                    <div class="weight-stat">件数: ${data.count}件</div>
                    <div class="weight-stat">总重量: ${data.totalWeight.toFixed(2)}斤</div>
                    <div class="weight-stat">总金额: ¥${data.totalAmount.toFixed(2)}</div>
                </div>
            `;
            weightCategoryContainer.appendChild(weightItem);
        });
    }
    
    // 名称分类统计（过滤后，只统计入库数据）
    const filteredNameCategories = new Map();
    
    // 根据选定品名过滤入库数据
    const nameFilteredEntries = selectedProduct === 'all' 
        ? filteredEntries 
        : filteredEntries.filter(item => (item.itemName || '未命名') === selectedProduct);
    
    nameFilteredEntries.forEach(item => {
        const name = item.itemName || '未命名';
        const count = parseInt(item.count) || 0;
        const weight = parseFloat(item.weight) || 0;
        const price = parseFloat(item.price) || 0;
        const totalWeight = count * weight;
        // 使用count * weight * price计算金额
        const totalAmount = Math.trunc(count * weight * price);
        
        if (!filteredNameCategories.has(name)) {
            filteredNameCategories.set(name, {
                count: 0,
                totalWeight: 0,
                totalAmount: 0
            });
        }
        
        const data = filteredNameCategories.get(name);
        data.count += count;
        data.totalWeight += totalWeight;
        data.totalAmount += totalAmount;
    });
    
    const nameCategoryContainer = document.getElementById('name-category-stats');
    nameCategoryContainer.innerHTML = '';
    
    if (filteredNameCategories.size === 0) {
        nameCategoryContainer.innerHTML = '<div style="text-align: center; color: #999; padding: 20px;">暂无名称分类数据</div>';
    } else {
        // 按名称排序
        const sortedNames = Array.from(filteredNameCategories.entries())
            .sort((a, b) => a[0].localeCompare(b[0]));
        
        sortedNames.forEach(([name, data]) => {
            const nameItem = document.createElement('div');
            nameItem.className = 'name-category-item';
            nameItem.innerHTML = `
                <div class="name-category-header">
                    <h4>📝 ${name}</h4>
                </div>
                <div class="name-category-details">
                    <div class="name-stat">件数: ${data.count}件</div>
                    <div class="name-stat">总重量: ${data.totalWeight.toFixed(2)}斤</div>
                    <div class="name-stat">总金额: ¥${data.totalAmount.toFixed(2)}</div>
                </div>
            `;
            nameCategoryContainer.appendChild(nameItem);
        });
    }
    
    // 项目明细统计（过滤后）
    const filteredProjectStats = new Map();
    
    // 统计过滤后的入库数据
    filteredEntries.forEach(entry => {
        const projectId = entry.projectId;
        const projectName = entry.projectName || '未知项目';
        const count = parseInt(entry.count) || 0;
        const weight = parseFloat(entry.weight) || 0;
        const price = parseFloat(entry.price) || 0;
        const totalWeight = count * weight;
        // 使用count * weight * price计算金额
        const amount = Math.trunc(count * weight * price);
        
        if (!filteredProjectStats.has(projectId)) {
            filteredProjectStats.set(projectId, {
                name: projectName,
                entryCount: 0,
                outboundCount: 0,
                entryWeight: 0,
                outboundWeight: 0,
                entryAmount: 0,
                outboundAmount: 0,
                expenses: 0
            });
        }
        
        const project = filteredProjectStats.get(projectId);
        project.entryCount += count;
        project.entryWeight += totalWeight;
        project.entryAmount += amount;
    });
    
    // 统计过滤后的出库数据
    filteredOutbounds.forEach(outbound => {
        const projectId = outbound.projectId;
        const projectName = outbound.projectName || '未知项目';
        const count = parseInt(outbound.count) || 0;
        const weight = parseFloat(outbound.weight) || 0;
        const price = parseFloat(outbound.price) || 0;
        const totalWeight = count * weight;
        // 使用count * weight * price计算金额
        const amount = Math.trunc(count * weight * price);
        
        if (!filteredProjectStats.has(projectId)) {
            filteredProjectStats.set(projectId, {
                name: projectName,
                entryCount: 0,
                outboundCount: 0,
                entryWeight: 0,
                outboundWeight: 0,
                entryAmount: 0,
                outboundAmount: 0,
                expenses: 0
            });
        }
        
        const project = filteredProjectStats.get(projectId);
        project.outboundCount += count;
        project.outboundWeight += totalWeight;
        project.outboundAmount += amount;
    });
    
    // 统计过滤后的费用数据
    filteredExpenses.forEach(expense => {
        const projectId = expense.projectId;
        if (filteredProjectStats.has(projectId)) {
            filteredProjectStats.get(projectId).expenses += expense.amount;
        }
    });
    
    const projectStatsContainer = document.getElementById('project-details-stats');
    projectStatsContainer.innerHTML = '';
    
    if (filteredProjectStats.size === 0) {
        projectStatsContainer.innerHTML = '<div style="text-align: center; color: #999; padding: 20px;">暂无项目数据</div>';
    } else {
        Array.from(filteredProjectStats.values()).forEach(project => {
            const projectItem = document.createElement('div');
            projectItem.className = 'project-stat-item';
            projectItem.innerHTML = `
                <div class="project-stat-name">${project.name}</div>
                <div class="project-stat-details">
                    <div>入库: ${project.entryCount}件</div>
                    <div>出库: ${project.outboundCount}件</div>
                    <div>入库重量: ${project.entryWeight.toFixed(2)}斤</div>
                    <div>出库重量: ${project.outboundWeight.toFixed(2)}斤</div>
                    <div>入库金额: ¥${project.entryAmount.toFixed(2)}</div>
                    <div>出库金额: ¥${project.outboundAmount.toFixed(2)}</div>
                    <div>费用总计: ¥${project.expenses.toFixed(2)}</div>
                </div>
            `;
            projectStatsContainer.appendChild(projectItem);
        });
    }
    
    // 实时库存统计
    await updateInventoryStats(selectedProduct);
}

// 实时库存统计函数
async function updateInventoryStats(selectedProduct = 'all') {
    try {
        // 获取所有项目数据
        const projects = await getProjects();
        let allEntries = [];
        let allOutbounds = [];
        
        // 收集所有项目的入库和出库数据
        for (const project of projects) {
            const entries = await getEntries(project.id);
            const outbounds = await getOutbounds(project.id);
            allEntries = allEntries.concat(entries);
            allOutbounds = allOutbounds.concat(outbounds);
        }
        
        // 根据选定品名过滤数据
        const filteredEntries = selectedProduct === 'all' 
            ? allEntries 
            : allEntries.filter(item => (item.itemName || '未命名') === selectedProduct);
        
        const filteredOutbounds = selectedProduct === 'all' 
            ? allOutbounds 
            : allOutbounds.filter(item => (item.itemName || '未命名') === selectedProduct);
    
    // 按品名分组计算库存
    const inventoryByProduct = new Map();
    
    // 统计入库数据
    filteredEntries.forEach(entry => {
        const productName = entry.itemName || '未命名';
        const count = parseInt(entry.count) || 0;
        const weight = parseFloat(entry.weight) || 0;
        const price = parseFloat(entry.price) || 0;
        const totalWeight = count * weight;
        // 使用count * weight * price计算金额
        const totalAmount = Math.trunc(count * weight * price);
        
        if (!inventoryByProduct.has(productName)) {
            inventoryByProduct.set(productName, {
                entryCount: 0,
                entryWeight: 0,
                entryAmount: 0,
                outboundCount: 0,
                outboundWeight: 0,
                outboundAmount: 0
            });
        }
        
        const product = inventoryByProduct.get(productName);
        product.entryCount += count;
        product.entryWeight += totalWeight;
        product.entryAmount += totalAmount;
    });
    
    // 统计出库数据
    filteredOutbounds.forEach(outbound => {
        const productName = outbound.itemName || '未命名';
        const count = parseInt(outbound.count) || 0;
        const weight = parseFloat(outbound.weight) || 0;
        const price = parseFloat(outbound.price) || 0;
        const totalWeight = count * weight;
        // 使用count * weight * price计算金额
        const totalAmount = Math.trunc(count * weight * price);
        
        if (!inventoryByProduct.has(productName)) {
            inventoryByProduct.set(productName, {
                entryCount: 0,
                entryWeight: 0,
                entryAmount: 0,
                outboundCount: 0,
                outboundWeight: 0,
                outboundAmount: 0
            });
        }
        
        const product = inventoryByProduct.get(productName);
        product.outboundCount += count;
        product.outboundWeight += totalWeight;
        product.outboundAmount += totalAmount;
    });
    
    // 计算当前库存
    let totalInventoryCount = 0;
    let totalInventoryWeight = 0;
    let totalInventoryValue = 0;
    
    const inventoryDetails = [];
    
    inventoryByProduct.forEach((product, productName) => {
        const currentCount = product.entryCount - product.outboundCount;
        const currentWeight = product.entryWeight - product.outboundWeight;
        // 当件数清零后，金额自动全部出库（库存价值为0）
        const currentValue = currentCount <= 0 ? 0 : product.entryAmount - product.outboundAmount;
        
        // 只显示有库存的商品
        if (currentCount > 0) {
            totalInventoryCount += currentCount;
            totalInventoryWeight += currentWeight;
            totalInventoryValue += currentValue;
            
            inventoryDetails.push({
                name: productName,
                count: currentCount,
                weight: currentWeight,
                value: currentValue
            });
        }
    });
    
    // 更新库存统计卡片
    document.getElementById('current-inventory-count').textContent = totalInventoryCount;
    document.getElementById('current-inventory-weight').textContent = totalInventoryWeight.toFixed(2);
    document.getElementById('current-inventory-value').textContent = totalInventoryValue.toLocaleString('zh-CN', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });
    
        // 显示库存明细
        displayInventoryDetails(inventoryDetails);
        
    } catch (error) {
        console.error('Error updating inventory stats:', error);
        // 显示错误状态
        document.getElementById('current-inventory-count').textContent = '计算失败';
        document.getElementById('current-inventory-weight').textContent = '计算失败';
        document.getElementById('current-inventory-value').textContent = '计算失败';
        
        const container = document.getElementById('inventory-details');
        container.innerHTML = '<div style="text-align: center; color: #f44336; padding: 20px;">计算统计失败，请刷新页面重试</div>';
    }
}

// 根据项目卡片选择的品名更新实时库存统计
async function updateRealTimeInventory(selectedProduct, projectId) {
    try {
        // 如果选择了特定品名，则更新全局品名过滤器并刷新统计
        if (selectedProduct && selectedProduct !== 'all') {
            const globalFilter = document.getElementById('global-product-filter');
            if (globalFilter) {
                globalFilter.value = selectedProduct;
                // 触发全局统计更新
                await updateInventoryStats(selectedProduct);
            }
        } else {
            // 如果选择"全部品名"，则重置全局过滤器
            const globalFilter = document.getElementById('global-product-filter');
            if (globalFilter) {
                globalFilter.value = 'all';
                await updateInventoryStats('all');
            }
        }
    } catch (error) {
        console.error('Error updating real-time inventory:', error);
    }
    
    // 可选：滚动到实时库存统计区域
    const inventorySection = document.querySelector('.stats-section');
    if (inventorySection) {
        inventorySection.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
}

// 显示库存明细
function displayInventoryDetails(inventoryDetails) {
    const container = document.getElementById('inventory-details');
    
    if (inventoryDetails.length === 0) {
        container.innerHTML = '<div style="text-align: center; color: #999; padding: 20px;">暂无库存</div>';
        return;
    }
    
    // 按品名排序
    inventoryDetails.sort((a, b) => a.name.localeCompare(b.name));
    
    let html = `
        <div class="inventory-header">
            <div class="inventory-col">品名</div>
            <div class="inventory-col">件数</div>
            <div class="inventory-col">重量(斤)</div>
            <div class="inventory-col">价值(元)</div>
        </div>
    `;
    
    inventoryDetails.forEach(product => {
        html += `
            <div class="inventory-row">
                <div class="inventory-col product-name">${product.name}</div>
                <div class="inventory-col">${product.count}</div>
                <div class="inventory-col">${product.weight.toFixed(2)}</div>
                <div class="inventory-col">${product.value.toLocaleString('zh-CN', {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2
                })}</div>
            </div>
        `;
    });
    
    container.innerHTML = html;
}