/**
 * 库存管理系统 - 自动备份脚本
 * 提供定时自动备份功能
 * 版本：1.0
 * 创建日期：2024-01-27
 */

class AutoBackupManager {
    constructor() {
        this.BACKUP_KEY = 'inventory_backups';
        this.AUTO_BACKUP_CONFIG_KEY = 'auto_backup_config';
        this.backupInterval = null;
        this.isEnabled = false;
        
        // 默认配置
        this.defaultConfig = {
            enabled: false,
            interval: 24, // 小时
            maxBackups: 10,
            lastBackup: null,
            backupOnClose: true,
            backupOnDataChange: false
        };
        
        this.init();
    }
    
    /**
     * 初始化自动备份管理器
     */
    init() {
        this.loadConfig();
        this.setupEventListeners();
        
        if (this.config.enabled) {
            this.startAutoBackup();
        }
        
        console.log('自动备份管理器已初始化', this.config);
    }
    
    /**
     * 加载配置
     */
    loadConfig() {
        try {
            const savedConfig = localStorage.getItem(this.AUTO_BACKUP_CONFIG_KEY);
            this.config = savedConfig ? 
                { ...this.defaultConfig, ...JSON.parse(savedConfig) } : 
                { ...this.defaultConfig };
        } catch (error) {
            console.error('加载自动备份配置失败:', error);
            this.config = { ...this.defaultConfig };
        }
    }
    
    /**
     * 保存配置
     */
    saveConfig() {
        try {
            localStorage.setItem(this.AUTO_BACKUP_CONFIG_KEY, JSON.stringify(this.config));
        } catch (error) {
            console.error('保存自动备份配置失败:', error);
        }
    }
    
    /**
     * 设置事件监听器
     */
    setupEventListeners() {
        // 页面关闭时备份
        if (this.config.backupOnClose) {
            window.addEventListener('beforeunload', () => {
                this.createBackup('页面关闭时自动备份');
            });
        }
        
        // 数据变化时备份（如果启用）
        if (this.config.backupOnDataChange) {
            this.setupDataChangeListener();
        }
    }
    
    /**
     * 设置数据变化监听器
     */
    setupDataChangeListener() {
        // 监听数据库操作
        const originalMethods = ['addProject', 'addEntry', 'addOutbound', 'addExpense'];
        
        originalMethods.forEach(method => {
            if (window[method]) {
                const original = window[method];
                window[method] = async (...args) => {
                    const result = await original.apply(this, args);
                    this.onDataChange(`${method}操作`);
                    return result;
                };
            }
        });
    }
    
    /**
     * 数据变化时的处理
     */
    onDataChange(operation) {
        if (!this.config.backupOnDataChange) return;
        
        // 防抖：避免频繁备份
        clearTimeout(this.dataChangeTimeout);
        this.dataChangeTimeout = setTimeout(() => {
            this.createBackup(`数据变化自动备份 - ${operation}`);
        }, 5000); // 5秒后执行
    }
    
    /**
     * 启动自动备份
     */
    startAutoBackup() {
        if (this.backupInterval) {
            clearInterval(this.backupInterval);
        }
        
        const intervalMs = this.config.interval * 60 * 60 * 1000; // 转换为毫秒
        
        this.backupInterval = setInterval(() => {
            this.createBackup('定时自动备份');
        }, intervalMs);
        
        this.isEnabled = true;
        console.log(`自动备份已启动，间隔：${this.config.interval}小时`);
        
        // 检查是否需要立即备份
        this.checkImmediateBackup();
    }
    
    /**
     * 停止自动备份
     */
    stopAutoBackup() {
        if (this.backupInterval) {
            clearInterval(this.backupInterval);
            this.backupInterval = null;
        }
        
        this.isEnabled = false;
        console.log('自动备份已停止');
    }
    
    /**
     * 检查是否需要立即备份
     */
    checkImmediateBackup() {
        if (!this.config.lastBackup) {
            this.createBackup('首次自动备份');
            return;
        }
        
        const lastBackupTime = new Date(this.config.lastBackup);
        const now = new Date();
        const hoursSinceLastBackup = (now - lastBackupTime) / (1000 * 60 * 60);
        
        if (hoursSinceLastBackup >= this.config.interval) {
            this.createBackup('补充自动备份');
        }
    }
    
    /**
     * 创建备份
     */
    async createBackup(reason = '手动备份') {
        try {
            // 动态导入数据库模块
            const { openDB, getProjects, getEntries, getOutbounds, getExpenses } = 
                await import('./db.js');
            
            await openDB();
            
            const projects = await getProjects();
            let allEntries = [];
            let allOutbounds = [];
            let allExpenses = [];
            
            for (const project of projects) {
                const entries = await getEntries(project.id);
                const outbounds = await getOutbounds(project.id);
                const expenses = await getExpenses(project.id);
                
                allEntries = allEntries.concat(entries);
                allOutbounds = allOutbounds.concat(outbounds);
                allExpenses = allExpenses.concat(expenses);
            }
            
            const backupData = {
                id: Date.now().toString(),
                date: new Date().toISOString(),
                reason: reason,
                automatic: true,
                projects,
                entries: allEntries,
                outbounds: allOutbounds,
                expenses: allExpenses,
                summary: {
                    projects: projects.length,
                    entries: allEntries.length,
                    outbounds: allOutbounds.length,
                    expenses: allExpenses.length
                }
            };
            
            // 保存到localStorage
            const existingBackups = JSON.parse(localStorage.getItem(this.BACKUP_KEY) || '[]');
            existingBackups.unshift(backupData);
            
            // 只保留指定数量的备份
            if (existingBackups.length > this.config.maxBackups) {
                existingBackups.splice(this.config.maxBackups);
            }
            
            localStorage.setItem(this.BACKUP_KEY, JSON.stringify(existingBackups));
            
            // 更新最后备份时间
            this.config.lastBackup = new Date().toISOString();
            this.saveConfig();
            
            console.log(`自动备份完成: ${reason}`, {
                时间: new Date().toLocaleString('zh-CN'),
                项目: projects.length,
                入库: allEntries.length,
                出库: allOutbounds.length,
                费用: allExpenses.length
            });
            
            // 触发备份完成事件
            this.onBackupComplete(backupData);
            
            return backupData;
            
        } catch (error) {
            console.error('自动备份失败:', error);
            this.onBackupError(error);
            throw error;
        }
    }
    
    /**
     * 备份完成回调
     */
    onBackupComplete(backupData) {
        // 可以在这里添加通知逻辑
        if (window.showNotification) {
            window.showNotification('自动备份完成', {
                body: `已备份 ${backupData.summary.projects} 个项目的数据`,
                icon: '/icon-192.svg'
            });
        }
        
        // 触发自定义事件
        window.dispatchEvent(new CustomEvent('autoBackupComplete', {
            detail: backupData
        }));
    }
    
    /**
     * 备份错误回调
     */
    onBackupError(error) {
        console.error('自动备份错误:', error);
        
        if (window.showNotification) {
            window.showNotification('自动备份失败', {
                body: error.message,
                icon: '/icon-192.svg'
            });
        }
        
        // 触发自定义事件
        window.dispatchEvent(new CustomEvent('autoBackupError', {
            detail: error
        }));
    }
    
    /**
     * 更新配置
     */
    updateConfig(newConfig) {
        const oldEnabled = this.config.enabled;
        const oldInterval = this.config.interval;
        
        this.config = { ...this.config, ...newConfig };
        this.saveConfig();
        
        // 如果启用状态或间隔发生变化，重新启动自动备份
        if (this.config.enabled !== oldEnabled || this.config.interval !== oldInterval) {
            if (this.config.enabled) {
                this.startAutoBackup();
            } else {
                this.stopAutoBackup();
            }
        }
        
        console.log('自动备份配置已更新:', this.config);
    }
    
    /**
     * 获取当前配置
     */
    getConfig() {
        return { ...this.config };
    }
    
    /**
     * 获取备份状态
     */
    getStatus() {
        return {
            enabled: this.isEnabled,
            lastBackup: this.config.lastBackup,
            nextBackup: this.getNextBackupTime(),
            interval: this.config.interval,
            maxBackups: this.config.maxBackups
        };
    }
    
    /**
     * 获取下次备份时间
     */
    getNextBackupTime() {
        if (!this.config.enabled || !this.config.lastBackup) {
            return null;
        }
        
        const lastBackup = new Date(this.config.lastBackup);
        const nextBackup = new Date(lastBackup.getTime() + this.config.interval * 60 * 60 * 1000);
        return nextBackup.toISOString();
    }
    
    /**
     * 手动触发备份
     */
    async triggerBackup(reason = '手动触发') {
        return await this.createBackup(reason);
    }
    
    /**
     * 清理过期备份
     */
    cleanupOldBackups() {
        try {
            const backups = JSON.parse(localStorage.getItem(this.BACKUP_KEY) || '[]');
            const cleanedBackups = backups.slice(0, this.config.maxBackups);
            
            localStorage.setItem(this.BACKUP_KEY, JSON.stringify(cleanedBackups));
            
            const removedCount = backups.length - cleanedBackups.length;
            if (removedCount > 0) {
                console.log(`已清理 ${removedCount} 个过期备份`);
            }
            
            return removedCount;
        } catch (error) {
            console.error('清理备份失败:', error);
            return 0;
        }
    }
}

// 创建全局实例
window.autoBackupManager = new AutoBackupManager();

// 导出类和实例
export { AutoBackupManager };
export default window.autoBackupManager;

// 提供便捷的全局方法
window.enableAutoBackup = (interval = 24) => {
    window.autoBackupManager.updateConfig({ enabled: true, interval });
};

window.disableAutoBackup = () => {
    window.autoBackupManager.updateConfig({ enabled: false });
};

window.triggerManualBackup = (reason) => {
    return window.autoBackupManager.triggerBackup(reason);
};

window.getBackupStatus = () => {
    return window.autoBackupManager.getStatus();
};

console.log('自动备份脚本已加载');